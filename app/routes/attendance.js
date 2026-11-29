/* Child attendance: one record per child per day, id "<date>_<childId>".
   status: 'in' (checked in), 'out' (checked out), 'absent'. No record means not arrived yet.
   Every change records who did it and when; corrections keep a history with a reason.
   GET   /api/attendance?location=&date=&room=   records for a day (teachers/tablets: their rooms)
   POST  /api/attendance/check-in    { childIds, time?, date?, person? }   person = who dropped off
   POST  /api/attendance/check-out   { childIds, time?, date?, person? }   person = who picked up
   POST  /api/attendance/absent      { childIds, reason, note?, date? }
   POST  /api/attendance/undo        { childId, date? }   steps back one: out -> in, in/absent -> not arrived
   PATCH /api/attendance/:id         correct times, status or reason; needs { reason } */
'use strict';
const { getStore } = require('../lib/storage');
const { fail } = require('../lib/http');
const { check } = require('../lib/validate');
const { todayISO, nowHM, inRange } = require('../lib/dates');
const { ABSENT_REASONS } = require('../lib/entry-types');
const { requireLocation, canUseRoom, isAdminFor, actorFor, requireRoom } = require('../lib/permissions');
const { mustGet, change, changeOrCreate, requireChildAccess, audit, displayName } = require('../lib/records');
const { STAFF, checkDateAllowed, checkReadDate } = require('./_util');

const recId = (date, childId) => date + '_' + childId;
const BULK = { childIds: { type: 'array', of: { type: 'id' }, min: 1, max: 60, unique: true, required: true, label: 'Children' }, date: { type: 'date' }, time: { type: 'time' } };

async function list({ p, query }) {
  const v = check(query, { location: { type: 'id', required: true }, date: { type: 'date' }, room: { type: 'id' } });
  requireLocation(p, v.location);
  const date = v.date || todayISO(), store = getStore();
  checkReadDate(p, v.location, date);
  if (v.room) requireRoom(p, await mustGet('rooms', v.room, 'Room'));
  const rooms = Object.fromEntries((await store.query('rooms', { locationId: v.location })).map(r => [r.id, r]));
  // The room a child is placed in on that date wins over the room stored at check-in, so a child
  // moved to another room from today shows in the new room's list
  const placedIn = {};
  (await store.query('enrollments', { locationId: v.location }, e => !e.deleted && inRange(date, e.startDate, e.endDate)))
    .sort((a, b) => a.startDate.localeCompare(b.startDate)).forEach(e => { placedIn[e.childId] = e.roomId; });
  const roomOf = a => placedIn[a.childId] || a.roomId;
  return store.query('attendance', { locationId: v.location, date }, a => (!v.room || roomOf(a) === v.room) && (isAdminFor(p, v.location) || canUseRoom(p, rooms[roomOf(a)])));
}

/* Runs mutate(record) for each child the principal may record for, collecting per-child results.
   Each record changes atomically (GitHub issue #8): mutate sees the latest stored copy, so two
   tablets acting on one child at the same moment cannot undo each other, and the second gets a
   clear message (for example "already checked in") instead of silently overwriting.
   create: true lets a missing record be created (check-in, absent); otherwise there must be one. */
async function eachChild(p, ids, date, create, mutate) {
  const results = [];
  for (const id of ids) {
    try {
      const child = await mustGet('children', id, 'Child');
      checkDateAllowed(p, child.locationId, date);
      const en = await requireChildAccess(p, child, date);
      if (!en) fail(400, displayName(child) + ' has no room placement on ' + date);
      const fn = rec => mutate(rec, child, en);
      const rec = create ? await changeOrCreate('attendance', recId(date, id), () => blank(child, en, date), fn)
        : await change('attendance', recId(date, id), fn, { what: 'Attendance record' }).catch(e => { if (e.status === 404) fail(409, displayName(child) + ' is not checked in'); throw e; });
      results.push({ childId: id, ok: true, record: rec });
    } catch (e) {
      if (!e.status) throw e;
      if (e.status === 403 && e.details && e.details.code === 'pin_required') throw e;
      results.push({ childId: id, ok: false, error: e.message });
    }
  }
  return { results, ok: results.every(r => r.ok) };
}

const blank = (child, en, date) => ({ id: recId(date, child.id), childId: child.id, locationId: child.locationId, roomId: en.roomId, date, status: null, checkIn: null, checkOut: null, absent: null, history: [] });
const stamp = (who, time, person) => ({ time, by: who, at: new Date().toISOString(), person: person || '' });

async function checkIn({ p, body }) {
  const v = check(body, Object.assign({ person: { type: 'string', max: 80, label: 'Dropped off by' } }, BULK));
  const who = actorFor(p), date = v.date || todayISO(), time = v.time || nowHM();
  return eachChild(p, v.childIds, date, true, (rec, child, en) => {
    if (rec.status === 'in') fail(409, displayName(child) + ' is already checked in');
    if (rec.status === 'out') fail(409, displayName(child) + ' was already checked out today. Undo the check-out instead.');
    rec.status = 'in'; rec.checkIn = stamp(who, time, v.person); rec.absent = null; rec.roomId = en.roomId;
  });
}

async function checkOut({ p, body }) {
  const v = check(body, Object.assign({ person: { type: 'string', max: 80, label: 'Picked up by' } }, BULK));
  const who = actorFor(p), date = v.date || todayISO(), time = v.time || nowHM();
  return eachChild(p, v.childIds, date, false, (rec, child) => {
    if (rec.status !== 'in') fail(409, displayName(child) + (rec.status === 'out' ? ' was already checked out' : ' is not checked in'));
    if (time < rec.checkIn.time) fail(400, 'Check-out time is before the check-in time (' + rec.checkIn.time + ')');
    rec.status = 'out'; rec.checkOut = stamp(who, time, v.person);
  });
}

async function absent({ p, body }) {
  const v = check(body, Object.assign({ reason: { type: 'enum', values: ABSENT_REASONS, required: true, label: 'Reason' }, note: { type: 'string', max: 300 } }, BULK));
  const who = actorFor(p), date = v.date || todayISO();
  return eachChild(p, v.childIds, date, true, (rec, child) => {
    if (rec.status === 'in' || rec.status === 'out') fail(409, displayName(child) + ' was checked in today, so cannot be marked absent');
    rec.status = 'absent'; rec.absent = { reason: v.reason, note: v.note || '', by: who, at: new Date().toISOString() };
  });
}

async function undo({ p, body }) {
  const v = check(body, { childId: { type: 'id', required: true }, date: { type: 'date' } });
  const who = actorFor(p), date = v.date || todayISO();
  const child = await mustGet('children', v.childId, 'Child');
  checkDateAllowed(p, child.locationId, date);
  await requireChildAccess(p, child, date);
  const nothing = () => fail(409, 'Nothing to undo');
  return change('attendance', recId(date, child.id), rec => {
    if (!rec.status) nothing();
    const before = rec.status;
    rec.history.push({ at: new Date().toISOString(), by: who, change: 'undo ' + before, before: { status: rec.status, checkIn: rec.checkIn, checkOut: rec.checkOut, absent: rec.absent } });
    if (before === 'out') { rec.status = 'in'; rec.checkOut = null; }
    else { rec.status = null; rec.checkIn = null; rec.absent = null; }
  }).catch(e => { if (e.status === 404) nothing(); throw e; });
}

async function correct({ p, params, body }) {
  const store = getStore(), first = await store.get('attendance', params.id);
  if (!first) fail(404, 'Attendance record not found');
  const child = await mustGet('children', first.childId, 'Child');
  checkDateAllowed(p, first.locationId, first.date);
  await requireChildAccess(p, child, first.date);
  const v = check(body, {
    reason: { type: 'string', max: 300, required: true, label: 'Reason for the correction' },
    status: { type: 'enum', values: ['in', 'out', 'absent', 'none'] },
    checkInTime: { type: 'time', nullable: true }, checkOutTime: { type: 'time', nullable: true },
    droppedOffBy: { type: 'string', max: 80 }, pickedUpBy: { type: 'string', max: 80 },
    absentReason: { type: 'enum', values: ABSENT_REASONS }, absentNote: { type: 'string', max: 300 },
    rev: { type: 'int', min: 0 }
  }, { partial: true });
  if (!v.reason) fail(400, 'Give a reason for the correction');
  const who = actorFor(p);
  const rec = await change('attendance', params.id, r => {
    const before = { status: r.status, checkIn: r.checkIn, checkOut: r.checkOut, absent: r.absent };
    const status = v.status === 'none' ? null : (v.status || r.status);
    if (status === 'in' || status === 'out') {
      const inT = v.checkInTime !== undefined ? v.checkInTime : r.checkIn && r.checkIn.time;
      if (!inT) fail(400, 'A check-in time is needed');
      r.checkIn = Object.assign({}, r.checkIn || stamp(who, inT), { time: inT, person: v.droppedOffBy != null ? v.droppedOffBy : (r.checkIn && r.checkIn.person) || '' });
      if (status === 'out') {
        const outT = v.checkOutTime !== undefined ? v.checkOutTime : r.checkOut && r.checkOut.time;
        if (!outT) fail(400, 'A check-out time is needed');
        if (outT < inT) fail(400, 'Check-out time is before check-in time');
        r.checkOut = Object.assign({}, r.checkOut || stamp(who, outT), { time: outT, person: v.pickedUpBy != null ? v.pickedUpBy : (r.checkOut && r.checkOut.person) || '' });
      } else r.checkOut = null;
      r.absent = null;
    } else if (status === 'absent') {
      r.checkIn = null; r.checkOut = null;
      r.absent = Object.assign({}, r.absent || { by: who, at: new Date().toISOString() }, { reason: v.absentReason || (r.absent && r.absent.reason) || 'no_reason', note: v.absentNote != null ? v.absentNote : (r.absent && r.absent.note) || '' });
    } else { r.checkIn = null; r.checkOut = null; r.absent = null; }
    r.status = status;
    r.history.push({ at: new Date().toISOString(), by: who, change: 'correction', reason: v.reason, before });
  }, { what: 'Attendance record', rev: v.rev });
  await audit(who, 'correct', 'attendance', rec.id, 'Corrected attendance: ' + v.reason, rec.locationId);
  return rec;
}

module.exports = { routes: [
  { method: 'GET', path: '/api/attendance', roles: STAFF, handler: list },
  { method: 'POST', path: '/api/attendance/check-in', roles: STAFF, handler: checkIn },
  { method: 'POST', path: '/api/attendance/check-out', roles: STAFF, handler: checkOut },
  { method: 'POST', path: '/api/attendance/absent', roles: STAFF, handler: absent },
  { method: 'POST', path: '/api/attendance/undo', roles: STAFF, handler: undo },
  { method: 'PATCH', path: '/api/attendance/:id', roles: STAFF, handler: correct }
] };
