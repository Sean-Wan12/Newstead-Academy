/* Staff shifts left open past midnight (GitHub issue #9).
   If someone forgets to leave a room, their shift used to stay open on the old date forever.
   Any open shift from an earlier day (Toronto time) is now closed at 23:59 of its own day and
   flagged for a supervisor to enter the real time. There is no timer to rely on (serverless), so
   this runs whenever shifts are read or changed: the staff list, clock-in and clock-out, the dashboard
   and a room's live status. The close is atomic and only applies to a shift that is still open. */
'use strict';
const { getStore } = require('./storage');
const { todayISO } = require('./dates');

const CLOSE_AT = '23:59';

/* where: { locationId } or { userId }. Returns the shifts it closed. */
async function closeStaleShifts(where) {
  const store = getStore(), today = todayISO(), closed = [];
  const stale = await store.query('staffShifts', Object.assign({ out: null }, where), s => s.date < today);
  for (const s of stale) {
    const done = await store.update('staffShifts', s.id, x => {
      if (x.out) return;                           // someone closed it meanwhile
      x.out = CLOSE_AT; x.autoClosed = true; x.needsReview = true; x.autoClosedAt = new Date().toISOString();
      x.outBy = { id: 'system', name: 'Closed automatically at midnight' };
      x.rev = (x.rev || 0) + 1;
    });
    if (done && done.autoClosed && done.autoClosedAt && !s.out) {
      closed.push(done);
      await store.put('audit', { id: 'shift-' + s.id, at: done.autoClosedAt, actorId: 'system', actorName: 'System', via: null, action: 'shift_auto_closed',
        collection: 'staffShifts', recordId: s.id, summary: s.userName + "'s shift on " + s.date + ' was still open at midnight; closed at ' + CLOSE_AT + '. Enter the real time.', locationId: s.locationId });
    }
  }
  return closed;
}

/* Shifts closed automatically that a supervisor has not yet checked */
async function shiftsToReview(locationId) {
  return getStore().query('staffShifts', { locationId, needsReview: true });
}

module.exports = { closeStaleShifts, shiftsToReview, CLOSE_AT };
