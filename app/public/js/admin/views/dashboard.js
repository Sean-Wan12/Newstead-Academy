/* Dashboard: today's (or a chosen day's) attendance and Ontario ratio status per room,
   with totals, unreviewed incidents and capacity warnings. Also shifts that were closed at
   midnight because nobody left the room (enter the real time), and, for the owner, accounts with
   repeated failed sign-ins. Refreshes every 10 seconds when nothing is being edited. */
import { api } from '../../shared/api.js';
import { html, set, on } from '../../shared/dom.js';
import { fmtDate, fmtTime, fmtStamp } from '../../shared/format.js';
import { openForm, toast } from '../../shared/ui.js';

const LEVEL = { ok: ['ok', 'In ratio'], short: ['bad', 'Out of ratio'], over: ['bad', 'Over capacity'], empty: ['', 'No children in'], unknown: ['warn', 'No age group'] };

export async function render(el, ctx) {
  let date = ctx.meta.today, last = {};
  const draw = async quiet => {
    const d = await api.get('/api/dashboard', { location: ctx.loc.id, date });
    if (ctx.unchanged('dashboard', d) && quiet) return;
    last = d;
    const t = d.totals;
    set(el, html`<div class="head-row"><h1>Dashboard · ${ctx.loc.name}</h1>
        <label class="inline">Day <input type="date" id="dashDate" value="${date}"></label></div>
      ${(d.securityAlerts || []).map(a => html`<p class="form-error" role="status"><b>Security:</b> ${a.failures} failed sign-in attempts for ${a.accountKind === 'device' ? 'the classroom login ' : ''}${a.subjectName}, the last on ${fmtStamp(a.lastAt)}. Their wait between attempts grows, and they can still sign in from their own device. If this was not them, issue a new password under Staff and logins.</p>`)}
      ${(d.shiftsToReview || []).length ? html`<div class="panel"><h2>Shifts closed automatically at midnight</h2><p class="muted small">Nobody left the room on these days. Each was closed at 11:59 pm: enter the real time.</p>
        <table class="list"><tbody>${d.shiftsToReview.map(s => html`<tr><td>${s.userName}</td><td>${ctx.roomName(s.roomId)}</td><td>${fmtDate(s.date, true)}</td><td>in ${fmtTime(s.in)}</td>
        <td class="num"><button type="button" class="btn sm primary" data-fixshift="${s.id}">Enter the real time</button></td></tr>`)}</tbody></table></div>` : ''}
      <p class="muted">${fmtDate(date, true)}${date === ctx.meta.today ? ' (today)' : ''}. Ratios use O. Reg. 137/15 for each room's licensed age group.</p>
      <div class="tiles">
        <div class="tile"><span>Scheduled</span><b>${t.scheduled}</b><small>of ${t.placed} placed</small></div>
        <div class="tile ok"><span>Checked in</span><b>${t.in}</b><small>in the centre now</small></div>
        <div class="tile"><span>Not arrived</span><b>${t.notArrived}</b><small>scheduled, no record</small></div>
        <div class="tile warn"><span>Absent</span><b>${t.absent}</b></div>
        <div class="tile"><span>Checked out</span><b>${t.out}</b></div>
        <div class="tile ${t.roomsShort ? 'bad' : 'ok'}"><span>Rooms out of ratio</span><b>${t.roomsShort}</b><small>${t.staffIn} staff in rooms</small></div>
        <a class="tile ${d.unreviewedIncidents ? 'bad' : ''}" href="#entries/incidents"><span>Incidents to review</span><b>${d.unreviewedIncidents}</b></a>
      </div>
      <table class="list"><thead><tr><th>Room</th><th>Licence</th><th class="num">Placed / operating / licensed</th><th class="num">In</th><th class="num">Absent</th><th class="num">Not arrived</th><th class="num">Out</th><th>Staff in room</th><th>Ratio</th></tr></thead>
      <tbody>${d.rooms.map(r => { const [cls, txt] = LEVEL[r.ratio.level] || ['', r.ratio.level]; return html`<tr>
        <td><b>${r.room.name}</b>${r.room.placeholder ? html` <span class="pill warn" title="Capacity not confirmed from the licence">placeholder</span>` : ''}</td>
        <td>${r.room.ageGroup}${r.room.runsAs !== r.room.ageGroup ? html`<br><span class="muted small">runs as ${r.room.runsAs}</span>` : ''}</td>
        <td class="num">${r.capacity.placed} / ${r.capacity.operating} / ${r.capacity.licensed}${r.capacity.overLicensed ? html`<br><span class="pill bad">over licensed capacity</span>` : ''}</td>
        <td class="num"><b>${r.counts.in}</b></td><td class="num">${r.counts.absent}</td><td class="num">${r.counts.notArrived}</td><td class="num">${r.counts.out}</td>
        <td>${r.staff.length} of ${r.ratio.needed} needed<br><span class="muted small">${r.staff.map(s => s.name).join(', ')}</span></td>
        <td><span class="pill ${cls}">${txt}</span><br><span class="muted small">${r.ratio.ratioText}${r.ratio.level === 'short' ? ' · ' + r.ratio.text : ''}</span></td></tr>`; })}</tbody></table>
      ${d.rooms.length ? '' : html`<p class="empty">No rooms yet. <a href="#rooms">Add the rooms from the licence.</a></p>`}`);
    el.querySelector('#dashDate').addEventListener('change', e => { if (e.target.value) { date = e.target.value; draw(); } });
  };
  on(el, 'click', '[data-fixshift]', (e, b) => {
    const s = (last.shiftsToReview || []).find(x => x.id === b.dataset.fixshift); if (!s) return;
    openForm({ title: 'Real time ' + s.userName + ' left ' + (ctx.roomName(s.roomId) || 'the room'), intro: fmtDate(s.date, true) + ', in at ' + fmtTime(s.in) + '.',
      fields: [{ k: 'out', label: 'Left at', type: 'time', required: true }, { k: 'reason', label: 'Note', required: true, max: 300, placeholder: 'Forgot to leave the room on the tablet' }],
      values: { reason: 'Forgot to leave the room on the tablet' },
      onSubmit: async v => { await api.patch('/api/staff-attendance/' + s.id, { out: v.out, reason: v.reason, rev: s.rev }); toast('Shift corrected'); draw(); } });
  });
  // The refresh starts now, not after the first draw, so it never waits on a slow first load
  ctx.live(() => draw(true), 10000);
  await draw();
}
