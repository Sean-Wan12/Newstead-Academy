/* Staff in rooms: who is counted toward a room's ratio right now.
   A shift record { userId, roomId, date, in, out } is opened by clock-in and closed by clock-out;
   clocking in to another room closes the open shift first (a room switch).
   GET  /api/staff-attendance?location=&date=   shifts for a day (teachers/tablets: their rooms)
   POST /api/staff-attendance/clock-in   { roomId, userId?, time? }  userId: admins may clock in someone else
   POST /api/staff-attendance/clock-out  { userId?, time? }
   PATCH /api/staff-attendance/:id       admin: correct a shift's times { in?, out?, reason } and clear
                                         the "closed at midnight" flag (lib/shifts.js, GitHub issue #9)
   On a tablet, the person is the staff member who entered their PIN. */
'use strict';
const { getStore } = require('../lib/storage');
const { fail } = require('../lib/http');
const { check } = require('../lib/validate');
const { todayISO, nowHM } = require('../lib/dates');
const { requireLocation, requireRoom, canUseRoom, isAdminFor, actorFor, deny } = require('../lib/permissions');
const { newId, mustGet, change, audit } = require('../lib/records');
const { closeStaleShifts } = require('../lib/shifts');
const { STAFF, ADMINS, checkDateAllowed, checkReadDate } = require('./_util');

async function list({ p, query }) {
  const v = check(query, { location: { type: 'id', required: true }, date: { type: 'date' } });
  requireLocation(p, v.location);
  const store = getStore(), date = v.date || todayISO();
  checkReadDate(p, v.location, date);
  await closeStaleShifts({ locationId: v.location });
  const rooms = Object.fromEntries((await store.query('rooms', { locationId: v.location })).map(r => [r.id, r]));
  return store.query('staffShifts', { locationId: v.location, date }, s => isAdminFor(p, v.location) || canUseRoom(p, rooms[s.roomId]));
}

/* Who is being clocked: yourself, the PIN-verified person on a tablet, or (admins) anyone at the location */
async function subject(p, userId, locationId) {
  const who = actorFor(p);
  if (!userId || userId === who.id) return { who, user: await mustGet('users', who.id, 'Account') };
  if (!isAdminFor(p, locationId)) deny('You can only clock yourself in or out');
  const user = await mustGet('users', userId, 'Account');
  if (user.role !== 'owner' && !(user.locationIds || []).includes(locationId)) fail(400, user.name + ' does not work at this location');
  return { who, user };
}

async function openShift(userId, date) {
  await closeStaleShifts({ userId });
  return (await getStore().query('staffShifts', { userId, date, out: null }))[0] || null;
}
/* Closes a shift atomically; refuses if someone else closed it a moment ago */
const closeShift = (id, time, who) => change('staffShifts', id, x => {
  if (x.out) fail(409, x.userName + ' already left the room at ' + x.out);
  if (time < x.in) fail(400, 'Clock-out time is before clock-in time');
  x.out = time; x.outBy = who;
}, { what: 'Shift' });

async function clockIn({ p, body }) {
  const v = check(body, { roomId: { type: 'id', required: true }, userId: { type: 'id' }, time: { type: 'time' } });
  const room = await mustGet('rooms', v.roomId, 'Room');
  requireRoom(p, room);
  const date = todayISO(), time = v.time || nowHM();
  checkDateAllowed(p, room.locationId, date);
  const { who, user } = await subject(p, v.userId, room.locationId);
  if (user.role === 'teacher' && !(user.roomIds || []).includes(room.id) && !isAdminFor(p, room.locationId) && p.kind !== 'device') deny('You are not assigned to that room');
  const store = getStore(), open = await openShift(user.id, date);
  if (open && open.roomId === room.id) fail(409, user.name + ' is already in ' + room.name);
  if (open) await closeShift(open.id, time, who);
  const s = { id: newId(), userId: user.id, userName: user.name, locationId: room.locationId, roomId: room.id, date, in: time, out: null, inBy: who, createdAt: new Date().toISOString() };
  await store.put('staffShifts', s);
  await audit(who, 'clock_in', 'staffShifts', s.id, user.name + ' in ' + room.name + ' at ' + time, room.locationId);
  return s;
}

async function clockOut({ p, body }) {
  const v = check(body, { userId: { type: 'id' }, time: { type: 'time' }, locationId: { type: 'id' } });
  const date = todayISO(), time = v.time || nowHM();
  const target = v.userId || actorFor(p).id;
  const open = await openShift(target, date);
  if (!open) fail(409, 'Not clocked in to a room');
  const room = await mustGet('rooms', open.roomId, 'Room');
  const { who } = await subject(p, v.userId, room.locationId);
  const done = await closeShift(open.id, time, who);
  await audit(who, 'clock_out', 'staffShifts', open.id, open.userName + ' out of ' + room.name + ' at ' + time, room.locationId);
  return done;
}

async function correctShift({ p, params, body }) {
  const first = await mustGet('staffShifts', params.id, 'Shift');
  if (!isAdminFor(p, first.locationId)) deny('Only a supervisor can correct shift times');
  const v = check(body, { in: { type: 'time' }, out: { type: 'time', nullable: true }, reason: { type: 'string', max: 300, required: true, label: 'Reason' }, rev: { type: 'int', min: 0 } });
  const who = actorFor(p);
  const s = await change('staffShifts', first.id, x => {
    const before = { in: x.in, out: x.out };
    if (v.in) x.in = v.in;
    if (v.out !== undefined) x.out = v.out;
    if (x.out && x.out < x.in) fail(400, 'Clock-out time is before clock-in time');
    x.needsReview = false;
    (x.history = x.history || []).push({ at: new Date().toISOString(), by: who, reason: v.reason, before });
  }, { what: 'Shift', rev: v.rev });
  await audit(who, 'correct', 'staffShifts', s.id, 'Corrected ' + s.userName + "'s shift on " + s.date + ': ' + v.reason, s.locationId);
  return s;
}

module.exports = { routes: [
  { method: 'GET', path: '/api/staff-attendance', roles: STAFF, handler: list },
  { method: 'POST', path: '/api/staff-attendance/clock-in', roles: STAFF, handler: clockIn },
  { method: 'POST', path: '/api/staff-attendance/clock-out', roles: STAFF, handler: clockOut },
  { method: 'PATCH', path: '/api/staff-attendance/:id', roles: ADMINS, handler: correctShift }
] };
