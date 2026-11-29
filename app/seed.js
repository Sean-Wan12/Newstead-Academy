/* Creates FAKE demo data for local development: node app/seed.js [--reset] [--quiet-day]
   Every child, guardian and staff name here is invented ("Clover Demo-014"); phone numbers use
   the fictional 555-01xx range and emails use example.test. Nothing is copied from admin/data
   or any export. Richmond Hill uses its real licensed room list and capacities; Markham's rooms
   are placeholders until its licence details are entered.
   --reset      wipe app/.data first (required if data already exists)
   --quiet-day  do not create today's sample attendance, staff shifts and entries */
'use strict';
const { getStore } = require('./lib/storage');
const { hashSecret } = require('./lib/passwords');
const { LOCATIONS } = require('./lib/locations');
const { todayISO, weekdayKey } = require('./lib/dates');
const { isHosted } = require('./lib/env');
const { createRng, demoRooms, writeDemoChildren } = require('./lib/demo-data');

// The demo logins below are published in the README of a public repository, so this script must
// never touch a hosted site: hosted sites start from /setup with the SETUP_TOKEN instead
if (isHosted() || (process.env.STORAGE && process.env.STORAGE !== 'json')) {
  console.error('seed.js only runs against local JSON storage, never a hosted site or the Supabase database. Use /setup on a hosted site.'); process.exit(1);
}

// Deterministic random numbers so every seed gives the same demo data
const rng = createRng(20261123);
const { rnd, pick, int, id } = rng;
const pad = (n, w) => String(n).padStart(w, '0');

const DEMO = {
  owner: { email: 'owner@demo.newstead.test', password: 'Owner-demo-2026', name: 'Demo Owner' },
  admins: [
    { email: 'super.rh@demo.newstead.test', password: 'Super-demo-2026', name: 'Demo Supervisor (Richmond Hill)', loc: 'rh' },
    { email: 'super.mk@demo.newstead.test', password: 'Super-demo-2026', name: 'Demo Supervisor (Markham)', loc: 'mk' }
  ],
  teacherPassword: 'Teacher-demo-2026',
  devicePassword: 'Tablet-demo-2026'
};

async function main() {
  const store = getStore(), reset = process.argv.includes('--reset'), quiet = process.argv.includes('--quiet-day');
  const existing = await store.list('users');
  if (existing.length && !reset) { console.error('Demo data already exists. Run with --reset to wipe app/.data and start again.'); process.exit(1); }
  if (reset) await store.clearAll();
  const today = todayISO(), now = new Date().toISOString();

  for (const [i, l] of LOCATIONS.entries()) await store.put('locations', Object.assign({ createdAt: now, sort: i + 1 }, l));

  const rooms = demoRooms(now);
  for (const loc of ['rh', 'mk']) for (const room of rooms[loc]) await store.put('rooms', room);

  // Accounts
  const users = [];
  const addUser = async (u, pw) => { const rec = Object.assign({ active: true, mustChangePassword: false, createdAt: now, pinHash: null, locationIds: [], roomIds: [] }, u, { passwordHash: await hashSecret(pw) }); await store.put('users', rec); users.push(rec); return rec; };
  await addUser({ id: 'u-owner', email: DEMO.owner.email, name: DEMO.owner.name, role: 'owner', title: 'Owner' }, DEMO.owner.password);
  for (const a of DEMO.admins) await addUser({ id: 'u-super-' + a.loc, email: a.email, name: a.name, role: 'admin', title: 'Supervisor', locationIds: [a.loc], pinHash: await hashSecret(a.loc === 'rh' ? '7391' : '7392') }, a.password);
  const teachers = [], assistants = [];
  let pinN = 2580;
  for (const loc of ['rh', 'mk']) {
    for (const r of rooms[loc]) {
      const code = r.code.toLowerCase(), pin = String(pinN++);
      const t = await addUser({ id: 'u-t-' + loc + '-' + code, email: 'teacher.' + loc + '.' + code + '@demo.newstead.test', name: 'Demo Teacher ' + r.name + (loc === 'mk' ? ' (MK)' : ''), role: 'teacher', title: 'RECE',
        locationIds: [loc], roomIds: [r.id], pinHash: await hashSecret(pin) }, DEMO.teacherPassword);
      teachers.push({ user: t, room: r, pin });
      // A second educator per room, so the ratio check has someone to count
      const pin2 = String(+pin + 100);
      const t2 = await addUser({ id: 'u-t-' + loc + '-' + code + 'b', email: 'teacher.' + loc + '.' + code + 'b@demo.newstead.test', name: 'Demo Assistant ' + r.name + (loc === 'mk' ? ' (MK)' : ''), role: 'teacher', title: 'Educator',
        locationIds: [loc], roomIds: [r.id], pinHash: await hashSecret(pin2) }, DEMO.teacherPassword);
      assistants.push({ user: t2, room: r, pin: pin2 });
    }
  }
  // A floater who covers two rooms
  const floater = await addUser({ id: 'u-t-rh-float', email: 'teacher.rh.float@demo.newstead.test', name: 'Demo Floater (Richmond Hill)', role: 'teacher', title: 'Educator', locationIds: ['rh'], roomIds: ['rh-p1', 'rh-p2'], pinHash: await hashSecret('2468') }, DEMO.teacherPassword);

  // Classroom tablet logins: one per room, like Lillio's classroom logins
  const devices = [];
  for (const loc of ['rh', 'mk']) for (const r of rooms[loc]) {
    const d = { id: 'd-' + r.id, locationId: loc, name: r.name + ' tablet', username: loc + '-' + r.name.toLowerCase().replace(/\s+/g, '-'), roomIds: [r.id], active: true, createdAt: now, passwordHash: await hashSecret(DEMO.devicePassword) };
    await store.put('devices', d); devices.push(d);
  }

  // Children, placements and guardians (lib/demo-data.js, shared with the hosted setup page)
  const allKids = await writeDemoChildren(store, { rooms, today, now, rng });

  // Today's sample activity
  if (!quiet && !['sat', 'sun'].includes(weekdayKey(today))) {
    const t = (h, m) => pad(h, 2) + ':' + pad(m, 2);
    for (const { child, room, en } of allKids) {
      if (!en.days.includes(weekdayKey(today))) continue;
      const roll = rnd(), teacher = teachers.find(x => x.room.id === room.id).user, by = { id: teacher.id, name: teacher.name };
      if (roll < 0.08) {
        await store.put('attendance', { id: today + '_' + child.id, childId: child.id, locationId: child.locationId, roomId: room.id, date: today, status: 'absent', checkIn: null, checkOut: null, absent: { reason: pick(['sick', 'vacation', 'no_reason']), note: '', by, at: now }, history: [] });
      } else if (roll < 0.8) {
        const inT = t(7 + int(0, 1), int(0, 59));
        await store.put('attendance', { id: today + '_' + child.id, childId: child.id, locationId: child.locationId, roomId: room.id, date: today, status: 'in', checkIn: { time: inT, by, at: now, person: 'Demo parent' }, checkOut: null, absent: null, history: [] });
        if (rnd() < 0.5) await store.put('entries', { id: id('n'), type: 'meal', childId: child.id, roomId: room.id, locationId: child.locationId, date: today, time: '09:30', data: { meal: 'am_snack', amount: pick(['all', 'most', 'some']), items: 'Apple slices and crackers (demo)' }, groupId: null, createdBy: by, createdAt: now });
      }
    }
    // Staff in rooms: most rooms have enough, a couple are short so the dashboard shows both
    // Lead educators are all in; assistants are in except in Toddler 2 and Preschool 3, which show as short
    for (const { user, room } of teachers.concat(assistants.filter(a => !['rh-t2', 'rh-p3'].includes(a.room.id)))) {
      await store.put('staffShifts', { id: id('s'), userId: user.id, userName: user.name, locationId: room.locationId, roomId: room.id, date: today, in: '07:00', out: null, inBy: { id: user.id, name: user.name }, createdAt: now });
    }
    await store.put('staffShifts', { id: id('s'), userId: floater.id, userName: floater.name, locationId: 'rh', roomId: 'rh-p1', date: today, in: '08:00', out: null, inBy: { id: floater.id, name: floater.name }, createdAt: now });
    const inc = allKids.find(x => x.room.id === 'rh-t1');
    if (inc) await store.put('entries', { id: id('n'), type: 'incident', childId: inc.child.id, roomId: 'rh-t1', locationId: 'rh', date: today, time: '10:15', data: { kind: 'injury', description: 'Demo: bumped knee on the slide. No swelling.', actionTaken: 'Ice pack for 5 minutes (demo).', parentNotified: false, notifiedAt: null }, groupId: null, createdBy: { id: 'u-t-rh-t1', name: 'Demo Teacher Toddler 1' }, createdAt: now });
  }

  console.log('Seeded demo data in app/.data for ' + today + ': ' + allKids.length + ' children, ' + users.length + ' staff accounts, ' + devices.length + ' classroom tablets.');
  console.log('Owner:       ' + DEMO.owner.email + ' / ' + DEMO.owner.password);
  DEMO.admins.forEach(a => console.log('Supervisor:  ' + a.email + ' / ' + a.password));
  console.log('Teachers:    teacher.<loc>.<room code>@demo.newstead.test / ' + DEMO.teacherPassword + '   e.g. teacher.rh.t1@demo.newstead.test (PIN ' + teachers[0].pin + ')');
  console.log('Tablets:     ' + devices[0].username + ', ' + devices[3].username + ', ... / ' + DEMO.devicePassword);
  console.log('Teacher PINs: ' + teachers.map(x => x.room.id + '=' + x.pin).join(' ') + ' floater=2468; supervisors rh=7391 mk=7392');
  console.log('Assistant PINs (emails end in "b@"): ' + assistants.map(x => x.room.id + '=' + x.pin).join(' '));
}

main().catch(e => { console.error(e); process.exit(1); });
