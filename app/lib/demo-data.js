/* FAKE demo rooms and children, shared by seed.js (local development) and the first-run setup's
   "load demo children and rooms" button (hosted test sites). Every name is invented
   ("Clover Demo-014"), phones use the fictional 555-01xx range, emails use example.test.
   Nothing is copied from admin/data or any export. Richmond Hill's rooms are its real licensed
   rooms and capacities; Markham's are placeholders until its licence details are entered.
   No staff accounts or passwords are made here: seed.js adds local-only demo staff itself, and on
   a hosted site the owner creates real staff logins in the admin panel. */
'use strict';
const { RH_ROOMS, MK_PLACEHOLDER_ROOMS } = require('./locations');
const { addDays } = require('./dates');

const FIRST = ['Acorn', 'Bramble', 'Clover', 'Dune', 'Ember', 'Fable', 'Gale', 'Hazel', 'Indigo', 'Juniper', 'Kestrel', 'Lark', 'Moss', 'Nimbus', 'Opal', 'Pebble', 'Quill', 'Rowan', 'Sorrel', 'Thistle', 'Umber', 'Vale', 'Wren', 'Yarrow', 'Zephyr', 'Aster', 'Briar', 'Cobble', 'Dandelion', 'Fennel'];
const pad = (n, w) => String(n).padStart(w, '0');

/* Deterministic random numbers, so the same seed always gives the same demo data */
function createRng(seed) {
  let s = seed == null ? 20261123 : seed, idn = 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  return {
    rnd,
    pick: a => a[Math.floor(rnd() * a.length)],
    int: (a, b) => a + Math.floor(rnd() * (b - a + 1)),
    id: prefix => prefix + pad(++idn, 5)
  };
}

/* The rooms for both locations: { rh: [...], mk: [...] } */
function demoRooms(now) {
  const rooms = { rh: [], mk: [] };
  let sort = 0;
  for (const [loc, list] of [['rh', RH_ROOMS], ['mk', MK_PLACEHOLDER_ROOMS]]) {
    for (const r of list) rooms[loc].push(Object.assign({ id: loc + '-' + r.code.toLowerCase(), locationId: loc, operatingCapacity: r.licensedCapacity, mixedAgeApproved: loc === 'rh', archived: false, sort: ++sort, createdAt: now }, r));
  }
  return rooms;
}

/* Age in months for a new child placed in a room of this kind */
function ageRange(room) {
  if (room.ageGroup === 'Infant') return [5, 17];
  if (room.ageGroup === 'Toddler') return [18, 29];
  if (room.runsAs === 'Kindergarten' && room.ageGroup === 'Preschool') return [45, 58];
  if (room.ageGroup === 'Kindergarten') return [50, 68];
  return [30, 46];
}

/* Writes children, room placements and guardians for the given rooms. Returns [{ child, room, en }]
   for the children placed today. opts.mark: extra fields for every record (e.g. { demo: true }). */
async function writeDemoChildren(store, { rooms, today, now, rng, mark }) {
  const { rnd, pick, int, id } = rng, m = r => Object.assign(r, mark || {});
  const dobForAge = months => {
    const [y, mo] = today.split('-').map(Number), idx = (y * 12 + mo - 1) - months;
    return Math.floor(idx / 12) + '-' + pad(idx % 12 + 1, 2) + '-' + pad(int(1, 28), 2);
  };
  let childN = 0;
  const allKids = [];
  for (const loc of ['rh', 'mk']) {
    for (const r of rooms[loc] || []) {
      const n = Math.max(1, Math.round(r.licensedCapacity * (loc === 'rh' ? 0.6 + rnd() * 0.3 : 0.5 + rnd() * 0.3)));
      for (let i = 0; i < n; i++) {
        childN++;
        const [lo, hi] = ageRange(r), age = int(lo, hi);
        const child = m({ id: id('c'), locationId: loc, firstName: pick(FIRST), lastName: 'Demo-' + pad(childN, 3), preferredName: '', dateOfBirth: dobForAge(age), status: 'active',
          allergies: rnd() < 0.12 ? pick(['Peanuts (demo)', 'Dairy (demo)', 'Eggs (demo)']) : '', medicalNotes: '', dietaryNotes: rnd() < 0.08 ? 'Vegetarian (demo)' : '', notes: '', photoPermission: rnd() < 0.8, createdAt: now });
        await store.put('children', child);
        const part = rnd() < 0.15;
        const en = m({ id: id('e'), childId: child.id, roomId: r.id, locationId: loc, startDate: addDays(today, -int(20, 300)), endDate: null, days: part ? ['mon', 'wed', 'fri'] : ['mon', 'tue', 'wed', 'thu', 'fri'], notes: '', createdAt: now });
        await store.put('enrollments', en);
        allKids.push({ child, room: r, en });
        const g = m({ id: id('g'), locationId: loc, childIds: [child.id], firstName: pick(['Demo', 'Sample', 'Test']), lastName: 'Parent-' + pad(childN, 3), relationship: pick(['Parent', 'Mother', 'Father', 'Guardian']),
          phone: '(555) 01' + pad(childN % 100, 2) + '-' + pad(int(0, 9999), 4), email: 'guardian' + pad(childN, 3) + '@example.test', isGuardian: true, authorizedPickup: true, emergencyContact: true, notes: '', createdAt: now });
        await store.put('contacts', g);
        if (rnd() < 0.4) await store.put('contacts', m({ id: id('g'), locationId: loc, childIds: [child.id], firstName: 'Demo', lastName: 'Grandparent-' + pad(childN, 3), relationship: 'Grandparent', phone: '(555) 0199-' + pad(int(0, 9999), 4), email: null, isGuardian: false, authorizedPickup: true, emergencyContact: true, notes: '', createdAt: now }));
      }
    }
  }
  // A few upcoming starts and one booked room move, so the forecast has plans
  for (let i = 0; i < 4 && (rooms.rh || []).length >= 3; i++) {
    childN++;
    const r = rooms.rh[i % 3];
    const c = m({ id: id('c'), locationId: 'rh', firstName: pick(FIRST), lastName: 'Demo-' + pad(childN, 3), preferredName: '', dateOfBirth: dobForAge(int(16, 20)), status: 'upcoming', allergies: '', medicalNotes: '', dietaryNotes: '', notes: 'Upcoming start (demo)', photoPermission: true, createdAt: now });
    await store.put('children', c);
    await store.put('enrollments', m({ id: id('e'), childId: c.id, roomId: r.id, locationId: 'rh', startDate: addDays(today, 30 * (i + 1)), endDate: null, days: ['mon', 'tue', 'wed', 'thu', 'fri'], notes: '', createdAt: now }));
  }
  // One child with a booked leaving date (shows in the forecast)
  const w = allKids.find(k => k.room.code === 'P3' && k.room.locationId === 'rh');
  if (w) { w.en.endDate = addDays(today, 45); await store.put('enrollments', w.en); }
  return allKids;
}

module.exports = { FIRST, createRng, demoRooms, writeDemoChildren, ageRange };
