/* First-run setup for a hosted site, in place of seed.js and its published demo passwords.
   POST /api/setup        public, only while no owner exists: { token, name, email, password }
                          token must equal the SETUP_TOKEN environment variable. Creates the two
                          locations and the owner account, and signs the owner in.
   POST /api/setup/demo   owner: { action: 'load' | 'remove' } loads FAKE demo rooms and children for
                          testing (lib/demo-data.js), or removes the demo children again. No staff
                          accounts are made: the owner adds staff and tablet logins in the admin panel.
   GET /api/auth/me tells a signed-out browser whether setup is still needed (setupNeeded). */
'use strict';
const crypto = require('crypto');
const { getStore } = require('../lib/storage');
const { fail, clientIp } = require('../lib/http');
const { check } = require('../lib/validate');
const { hashSecret, passwordProblem } = require('../lib/passwords');
const { createSession, destroySession } = require('../lib/sessions');
const { setupIp } = require('../lib/login-policy');
const { requireOwner } = require('../lib/permissions');
const { LOCATIONS } = require('../lib/locations');
const { todayISO } = require('../lib/dates');
const { createRng, demoRooms, writeDemoChildren } = require('../lib/demo-data');
const { newId, audit, publicUser } = require('../lib/records');

const MIN_TOKEN = 16;

async function ownerExists() {
  return (await getStore().query('users', { role: 'owner' }, u => !u.deleted)).length > 0;
}

function tokenMatches(given) {
  const want = process.env.SETUP_TOKEN || '';
  const a = crypto.createHash('sha256').update(String(given || '')).digest(), b = crypto.createHash('sha256').update(want).digest();
  return want.length >= MIN_TOKEN && crypto.timingSafeEqual(a, b);
}

async function setupOwner({ req, res, body, session }) {
  if (!process.env.SETUP_TOKEN || process.env.SETUP_TOKEN.length < MIN_TOKEN) {
    fail(503, 'Setup is turned off on this server. Set the SETUP_TOKEN environment variable (at least ' + MIN_TOKEN + ' characters) and try again.', { code: 'setup_disabled' });
  }
  const ip = clientIp(req), { wait } = await setupIp.take(ip);   // counted before the code is checked (parallel guesses)
  if (wait) fail(429, 'Too many attempts. Try again in ' + Math.ceil(wait / 60) + ' minute(s).', { retryAfter: wait });
  if (await ownerExists()) fail(409, 'This site is already set up. Sign in instead.', { code: 'already_set_up' });
  const v = check(body, {
    token: { type: 'string', required: true, max: 200, label: 'Setup code' },
    name: { type: 'string', required: true, max: 80, label: 'Your name' },
    email: { type: 'email', required: true, label: 'Email' },
    password: { type: 'string', required: true, max: 200, label: 'Password' }
  });
  if (!tokenMatches(body.token)) fail(403, 'That setup code is not right');
  const problem = passwordProblem(body.password); if (problem) fail(400, problem);
  const store = getStore(), now = new Date().toISOString();
  // Only one setup can win, even if two people submit at the same moment
  if (!(await store.insert('settings', { id: 'setup', ownerEmail: v.email, at: now }))) fail(409, 'This site is already set up. Sign in instead.', { code: 'already_set_up' });
  for (const [i, l] of LOCATIONS.entries()) await store.insert('locations', Object.assign({ createdAt: now, sort: i + 1 }, l));
  const owner = { id: 'u-' + newId(), email: v.email, name: v.name, role: 'owner', title: 'Owner', locationIds: [], roomIds: [], active: true, mustChangePassword: false,
    pinHash: null, passwordHash: await hashSecret(body.password), createdAt: now, createdBy: { id: 'setup', name: 'First-run setup' } };
  await store.put('users', owner);
  await setupIp.reset(ip);
  if (session) await destroySession(req, res, session);
  await createSession(res, 'user', owner.id);
  await audit({ id: owner.id, name: owner.name }, 'setup', 'users', owner.id, 'Set up the site and created the owner account', null);
  return { user: publicUser(owner) };
}

async function demo({ p, body }) {
  requireOwner(p);
  const v = check(body, { action: { type: 'enum', values: ['load', 'remove'], required: true } });
  const store = getStore(), now = new Date().toISOString();
  const children = await store.list('children');
  if (v.action === 'load') {
    if (children.some(c => !c.demo && !c.deleted)) fail(409, 'Real children are already entered on this site, so demo children are not added. Demo data is for an empty test site only.');
    if (children.some(c => c.demo)) fail(409, 'Demo children are already loaded.');
    const all = demoRooms(now), rooms = { rh: [], mk: [] };
    for (const loc of ['rh', 'mk']) {
      const existing = await store.query('rooms', { locationId: loc }, r => !r.archived);
      if (existing.length) { rooms[loc] = existing; continue; }          // keep rooms the owner already entered
      for (const r of all[loc]) { await store.insert('rooms', r); rooms[loc].push(r); }
    }
    // A different id range from seed.js, so demo records never collide with anything made later
    const rng = createRng(Date.now() % 100000);
    const base = rng.id, tag = newId().slice(0, 6);
    rng.id = prefix => base(prefix + 'demo' + tag + '-');
    const kids = await writeDemoChildren(store, { rooms, today: todayISO(), now, rng, mark: { demo: true } });
    await audit(p.actor, 'demo_loaded', 'children', null, 'Loaded ' + kids.length + ' fake demo children', null);
    return { ok: true, children: kids.length, rooms: rooms.rh.length + rooms.mk.length };
  }
  // Remove: demo children with their placements, contacts, attendance and entries. Rooms stay.
  const demoIds = new Set(children.filter(c => c.demo).map(c => c.id));
  if (!demoIds.size) fail(409, 'There are no demo children to remove.');
  let removed = 0;
  for (const coll of ['enrollments', 'contacts', 'attendance', 'entries']) {
    const recs = await store.query(coll, {}, r => r.demo || demoIds.has(r.childId) || (r.childIds || []).some(id => demoIds.has(id)));
    for (const r of recs) {
      // A contact shared with a real child (a sibling added later) stays, linked to the real child only
      const real = (r.childIds || []).filter(id => !demoIds.has(id));
      if (coll === 'contacts' && real.length) { await store.update(coll, r.id, x => { x.childIds = (x.childIds || []).filter(id => !demoIds.has(id)); delete x.demo; x.rev = (x.rev || 0) + 1; }); continue; }
      await store.delete(coll, r.id); removed++;
    }
  }
  for (const id of demoIds) { await store.delete('childPhotos', id); await store.delete('children', id); removed++; }   // with their photos
  await audit(p.actor, 'demo_removed', 'children', null, 'Removed ' + demoIds.size + ' fake demo children and ' + (removed - demoIds.size) + ' related records', null);
  return { ok: true, children: demoIds.size };
}

module.exports = { ownerExists, routes: [
  { method: 'POST', path: '/api/setup', public: true, handler: setupOwner },
  { method: 'POST', path: '/api/setup/demo', roles: ['owner'], handler: demo }
] };
