/* Daily entries: meals, sleep, diaper/toilet, activities, notes, health checks, incidents.
   One record per child; a group entry for several children creates one record each with a
   shared groupId. Entries are never hard-deleted: delete marks them deleted with who and when.
   GET    /api/entries?location=&date=&room=&child=&type=   (teachers/tablets: their rooms)
   POST   /api/entries                { childIds, type, data, date?, time? }
   PATCH  /api/entries/:id            { time?, data? }  (teachers: today, their rooms)
   DELETE /api/entries/:id
   POST   /api/entries/nap-end        { childIds, time? }  ends each child's open sleep entry
   POST   /api/entries/:id/sleep-check { time?, note? }   records a check on a sleeping child
   POST   /api/entries/:id/review     admin: mark an incident reviewed { note? } */
'use strict';
const { getStore } = require('../lib/storage');
const { fail } = require('../lib/http');
const { check } = require('../lib/validate');
const { todayISO, nowHM } = require('../lib/dates');
const { ENTRY_TYPES, TYPE_KEYS } = require('../lib/entry-types');
const { requireLocation, requireRoom, canUseRoom, isAdminFor, actorFor, requireAdmin } = require('../lib/permissions');
const { newId, mustGet, change, requireChildAccess, audit, displayName } = require('../lib/records');
const { STAFF, ADMINS, created, checkDateAllowed } = require('./_util');

function checkData(type, data, partial) {
  const def = ENTRY_TYPES[type];
  const v = check(data || {}, def.fields, { partial });
  if (type === 'nap' && v.end && v.start && v.end < v.start) fail(400, 'Woke up time is before fell asleep time');
  return v;
}

async function list({ p, query }) {
  const v = check(query, { location: { type: 'id', required: true }, date: { type: 'date' }, from: { type: 'date' }, to: { type: 'date' },
    room: { type: 'id' }, child: { type: 'id' }, type: { type: 'enum', values: TYPE_KEYS }, unreviewed: { type: 'bool' } });
  requireLocation(p, v.location);
  const store = getStore();
  const from = v.date || v.from || todayISO(), to = v.date || v.to || from;
  if (to < from) fail(400, 'to is before from');
  if (v.room) requireRoom(p, await mustGet('rooms', v.room, 'Room'));
  const admin = isAdminFor(p, v.location);
  if (!admin && (from !== todayISO() || to !== todayISO())) fail(403, 'Teachers can see today\'s entries. Ask a supervisor for earlier days.');
  const rooms = Object.fromEntries((await store.query('rooms', { locationId: v.location })).map(r => [r.id, r]));
  const where = Object.assign({ locationId: v.location }, from === to ? { date: from } : {}, v.child ? { childId: v.child } : {});
  const out = await store.query('entries', where, e => !e.deleted && e.date >= from && e.date <= to &&
    (!v.room || e.roomId === v.room) && (!v.child || e.childId === v.child) && (!v.type || e.type === v.type) &&
    (!v.unreviewed || (e.type === 'incident' && !e.review)) && (admin || canUseRoom(p, rooms[e.roomId])));
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt));
}

async function create({ p, body }) {
  const v = check(body, {
    childIds: { type: 'array', of: { type: 'id' }, min: 1, max: 60, unique: true, required: true, label: 'Children' },
    type: { type: 'enum', values: TYPE_KEYS, required: true, label: 'Type' },
    date: { type: 'date' }, time: { type: 'time' }, data: { type: 'object', schema: {}, label: 'Details' }
  });
  const data = checkData(v.type, body.data);
  const who = actorFor(p), date = v.date || todayISO(), time = v.time || (v.type === 'nap' ? data.start : null) || nowHM();
  const store = getStore(), groupId = v.childIds.length > 1 ? newId() : null, made = [];
  // Check every child first, so a group entry is all-or-nothing
  const placed = [];
  for (const id of v.childIds) {
    const child = await mustGet('children', id, 'Child');
    checkDateAllowed(p, child.locationId, date);
    const en = await requireChildAccess(p, child, date);
    if (!en) fail(400, displayName(child) + ' has no room placement on ' + date);
    if (v.type === 'nap' && !data.end) {
      const open = await store.query('entries', { childId: id, date, type: 'nap' }, e => !e.deleted && !e.data.end);
      if (open.length) fail(409, displayName(child) + ' already has a sleep in progress');
    }
    const room = await mustGet('rooms', en.roomId, 'Room'), only = ENTRY_TYPES[v.type].onlyFor;
    if (only && !only.includes(room.ageGroup)) fail(400, ENTRY_TYPES[v.type].label + ' entries are for ' + only.join(', ').toLowerCase() + ' rooms only');
    placed.push({ child, en });
  }
  for (const { child, en } of placed) {
    const e = { id: newId(), type: v.type, childId: child.id, roomId: en.roomId, locationId: child.locationId, date, time, data: Object.assign({}, data), groupId,
      createdBy: who, createdAt: new Date().toISOString(), checks: v.type === 'nap' ? [] : undefined };
    await store.put('entries', e);
    made.push(e);
  }
  if (v.type === 'incident') await audit(who, 'create', 'entries', made[0].id, 'Incident recorded for ' + made.length + ' child(ren)', made[0].locationId);
  return created(made);
}

async function loadForWrite(p, id) {
  const e = await mustGet('entries', id, 'Entry');
  const child = await mustGet('children', e.childId, 'Child');
  checkDateAllowed(p, e.locationId, e.date);
  if (!isAdminFor(p, e.locationId)) requireRoom(p, await mustGet('rooms', e.roomId, 'Room'));
  await requireChildAccess(p, child, e.date);
  return e;
}

/* Edits, deletes, wake-ups, sleep checks and reviews all change the stored entry atomically
   (GitHub issue #8). An edit form sends the entry's rev; if someone saved the entry after the
   form was opened, the edit is refused with a clear message instead of overwriting theirs. */
async function update({ p, params, body }) {
  const first = await loadForWrite(p, params.id), who = actorFor(p);
  const v = check(body, { time: { type: 'time' }, data: { type: 'object', schema: {} }, rev: { type: 'int', min: 0 } }, { partial: true });
  return change('entries', first.id, e => {
    const before = { time: e.time, data: e.data };   // kept, so an edited incident report still shows what it said first
    if (body.data) e.data = checkData(e.type, Object.assign({}, e.data, body.data));
    if (v.time) e.time = v.time;
    (e.edits = e.edits || []).push({ at: new Date().toISOString(), by: who, before });
    e.updatedBy = who; e.updatedAt = new Date().toISOString();
  }, { what: 'Entry', rev: v.rev });
}

async function remove({ p, params }) {
  const first = await loadForWrite(p, params.id), who = actorFor(p);
  await change('entries', first.id, e => { e.deleted = true; e.deletedBy = who; e.deletedAt = new Date().toISOString(); }, { what: 'Entry' });
  await audit(who, 'delete', 'entries', first.id, 'Deleted ' + first.type + ' entry', first.locationId);
  return { ok: true };
}

async function napEnd({ p, body }) {
  const v = check(body, { childIds: { type: 'array', of: { type: 'id' }, min: 1, max: 60, unique: true, required: true }, time: { type: 'time' } });
  const who = actorFor(p), date = todayISO(), time = v.time || nowHM(), store = getStore(), results = [];
  for (const id of v.childIds) {
    const open = (await store.query('entries', { childId: id, date, type: 'nap' }, e => !e.deleted && !e.data.end))[0];
    if (!open) { results.push({ childId: id, ok: false, error: 'No sleep in progress' }); continue; }
    await loadForWrite(p, open.id);          // not allowed for this child: the whole request is refused, as before
    try {
      const e = await change('entries', open.id, x => {
        if (x.data.end) fail(409, 'Someone already recorded this child waking up at ' + x.data.end);
        if (time < x.data.start) fail(400, 'Woke up time is before fell asleep time');
        x.data.end = time; x.updatedBy = who; x.updatedAt = new Date().toISOString();
      }, { what: 'Entry' });
      results.push({ childId: id, ok: true, record: e });
    } catch (e) {
      if (!e.status) throw e;
      if (e.status === 403 && e.details && e.details.code === 'pin_required') throw e;
      results.push({ childId: id, ok: false, error: e.message });
    }
  }
  return { results, ok: results.every(r => r.ok) };
}

async function sleepCheck({ p, params, body }) {
  const first = await loadForWrite(p, params.id), who = actorFor(p);
  if (first.type !== 'nap') fail(400, 'Sleep checks are for sleep entries');
  const v = check(body, { time: { type: 'time' }, note: { type: 'string', max: 200 } });
  const at = new Date().toISOString(), time = v.time || nowHM();
  return change('entries', first.id, e => { (e.checks = e.checks || []).push({ time, note: v.note || '', by: who, at }); }, { what: 'Entry' });
}

async function review({ p, params, body }) {
  const first = await mustGet('entries', params.id, 'Entry');
  requireAdmin(p, first.locationId);
  if (first.type !== 'incident') fail(400, 'Only incidents are reviewed');
  const v = check(body, { note: { type: 'text', max: 1000 } });
  const by = actorFor(p), at = new Date().toISOString();
  const e = await change('entries', first.id, x => {
    if (x.review) fail(409, 'This incident was already reviewed by ' + x.review.by.name);
    x.review = { by, at, note: v.note || '' };
  }, { what: 'Entry' });
  await audit(p.actor, 'review', 'entries', e.id, 'Reviewed incident', e.locationId);
  return e;
}

module.exports = { routes: [
  { method: 'GET', path: '/api/entries', roles: STAFF, handler: list },
  { method: 'POST', path: '/api/entries', roles: STAFF, handler: create },
  { method: 'POST', path: '/api/entries/nap-end', roles: STAFF, handler: napEnd },
  { method: 'PATCH', path: '/api/entries/:id', roles: STAFF, handler: update },
  { method: 'DELETE', path: '/api/entries/:id', roles: STAFF, handler: remove },
  { method: 'POST', path: '/api/entries/:id/sleep-check', roles: STAFF, handler: sleepCheck },
  { method: 'POST', path: '/api/entries/:id/review', roles: ADMINS, handler: review }
] };
