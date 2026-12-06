/* Child profile photos. Staff only: nothing here is parent-facing.
   GET    /api/children/:id/photo   the image, for anyone who may read that child (same check as
                                    GET /api/children/:id). ?v=<photoRev> lets the browser keep it in a
                                    private cache until the photo changes.
   PUT    /api/children/:id/photo   { data: base64 } JPEG, PNG or WebP, checked by its first bytes,
                                    at most 200 KB. Supervisors: any child at their location.
                                    Educators and PIN-unlocked tablets: children in their room(s) today.
   DELETE /api/children/:id/photo   same people as PUT.
   The image is stored in its own collection (childPhotos, id = child id), not in the child record, so
   lists stay small. The child keeps hasPhoto and photoRev (a counter for cache-busting). Every change
   is in the activity log with who made it. The browser crops and shrinks photos to about 320 x 320
   before upload (public/js/shared/photo.js), so a typical photo is 20 to 60 KB. */
'use strict';
const { getStore } = require('../lib/storage');
const { fail } = require('../lib/http');
const { check } = require('../lib/validate');
const { todayISO } = require('../lib/dates');
const { requireLocation, actorFor } = require('../lib/permissions');
const { mustGet, requireChildAccess, audit, displayName } = require('../lib/records');
const { STAFF } = require('./_util');

const COLL = 'childPhotos';
const MAX_BYTES = 200 * 1024;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/* The real type, from the file's first bytes; the name or a claimed type is never trusted */
function sniff(buf) {
  if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf.length >= 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png';
  if (buf.length >= 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/* The file must also be whole: a JPEG ends with its end-of-image marker, a PNG starts with IHDR and
   ends with IEND, a WebP's RIFF size matches. This refuses cut-off uploads and files with something
   else (a page, a script) stuck after or inside the image header. Photos from the app's own upload
   (canvas, photo.js) always pass. */
function complete(buf, mime) {
  if (mime === 'image/jpeg') return buf[buf.length - 2] === 0xFF && buf[buf.length - 1] === 0xD9;
  if (mime === 'image/png') return buf.slice(12, 16).toString('latin1') === 'IHDR' && buf.slice(-8, -4).toString('latin1') === 'IEND';
  if (mime === 'image/webp') return buf.readUInt32LE(4) + 8 === buf.length && /^VP8[ LX]$/.test(buf.slice(12, 16).toString('latin1'));
  return false;
}

/* Who may see (and so change) this child's photo: the same rule as reading the child today */
async function childFor(p, id) {
  const c = await mustGet('children', id, 'Child');
  requireLocation(p, c.locationId);
  await requireChildAccess(p, c, todayISO());
  return c;
}

async function get({ p, params, query, res }) {
  const c = await childFor(p, params.id);
  const photo = c.hasPhoto ? await getStore().get(COLL, c.id) : null;
  if (!photo) fail(404, 'No photo');
  const buf = Buffer.from(photo.data, 'base64');
  // A revisioned URL may be kept privately for a day; anything else is fetched fresh every time
  const revisioned = query.v != null && String(query.v) === String(c.photoRev || 0);
  res.writeHead(200, {
    'Content-Type': photo.mime, 'Content-Length': buf.length,
    'Cache-Control': revisioned ? 'private, max-age=86400' : 'private, no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline; filename="photo"',
    'Cross-Origin-Resource-Policy': 'same-origin'
  });
  res.end(buf);
}

async function put({ p, params, body }) {
  const c = await childFor(p, params.id);
  const who = actorFor(p);                          // a tablet needs a PIN first
  const v = check(body, { data: { type: 'string', required: true, max: 300000, label: 'Photo' } });
  const b64 = v.data.replace(/^data:image\/[a-z]+;base64,/, '').replace(/\s+/g, '');
  if (!b64 || b64.length % 4 !== 0 || !BASE64_RE.test(b64)) fail(400, 'The photo could not be read. Try another picture.');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_BYTES) fail(413, 'That photo is too large (over 200 KB). It should be made smaller before upload.');
  if (buf.length < 100) fail(400, 'The photo could not be read. Try another picture.');
  const mime = sniff(buf);
  if (!mime) fail(415, 'Only JPEG, PNG or WebP photos can be used.');
  if (!complete(buf, mime)) fail(400, 'The photo could not be read. Try another picture.');
  const now = new Date().toISOString(), store = getStore();
  await store.put(COLL, { id: c.id, childId: c.id, locationId: c.locationId, mime, bytes: buf.length, data: buf.toString('base64'), updatedAt: now, updatedBy: who, demo: !!c.demo });
  // Only the photo fields change, onto the latest copy; the child's rev is left alone so an open profile form is not made stale
  const saved = await store.update('children', c.id, r => { r.hasPhoto = true; r.photoRev = (r.photoRev || 0) + 1; r.photoUpdatedAt = now; });
  await audit(who, c.hasPhoto ? 'photo_replaced' : 'photo_added', 'children', c.id, (c.hasPhoto ? 'Replaced' : 'Added') + ' the photo of ' + displayName(c), c.locationId);
  return { ok: true, hasPhoto: true, photoRev: saved.photoRev, bytes: buf.length, mime };
}

async function remove({ p, params }) {
  const c = await childFor(p, params.id);
  const who = actorFor(p);
  const store = getStore(), had = await store.delete(COLL, c.id);
  const saved = await store.update('children', c.id, r => { r.hasPhoto = false; r.photoRev = (r.photoRev || 0) + 1; r.photoUpdatedAt = new Date().toISOString(); });
  if (had || c.hasPhoto) await audit(who, 'photo_removed', 'children', c.id, 'Removed the photo of ' + displayName(c), c.locationId);
  return { ok: true, hasPhoto: false, photoRev: saved.photoRev };
}

/* Deletes a child's photo record (used when the child record is removed, or demo data is removed) */
async function deletePhoto(childId) { return getStore().delete(COLL, childId); }

module.exports = { sniff, complete, deletePhoto, COLL, routes: [
  { method: 'GET', path: '/api/children/:id/photo', roles: STAFF, handler: get },
  { method: 'PUT', path: '/api/children/:id/photo', roles: STAFF, maxBody: 400 * 1024, handler: put },
  { method: 'DELETE', path: '/api/children/:id/photo', roles: STAFF, handler: remove }
] };
