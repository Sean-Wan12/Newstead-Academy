/* Sessions in signed cookies.
   The cookie holds a random token plus an HMAC-SHA256 signature of it (key from lib/secret.js).
   The server keeps a session record keyed by the SHA-256 of the token, so a copy of the
   database alone cannot be used to sign in, and logging out or revoking really ends it.
   Cookies are HttpOnly, SameSite=Strict, Path=/, and Secure in production.
   Two kinds: 'user' (a person signed in with email and password) and 'device'
   (a shared classroom tablet signed in with the classroom login). */
'use strict';
const crypto = require('crypto');
const { getStore } = require('./storage');
const { sessionSecret } = require('./secret');
const { parseCookies } = require('./http');

const SECURE = require('./env').isProduction() || process.env.COOKIE_SECURE === '1';   // always on Vercel (https only)
const COOKIE = SECURE ? '__Host-na_sid' : 'na_sid';
const LIFETIME = { user: 12 * 3600e3, device: 30 * 24 * 3600e3 };   // absolute
const IDLE = { user: 4 * 3600e3, device: 7 * 24 * 3600e3 };          // since last request
const COLL = 'sessions';

const b64url = b => b.toString('base64url');
const sign = token => b64url(crypto.createHmac('sha256', sessionSecret()).update(token).digest());
const keyOf = token => crypto.createHash('sha256').update(token).digest('hex');

/* Adds a Set-Cookie header, keeping any set earlier in the same response */
function addCookie(res, c) { const prev = res.getHeader('Set-Cookie'); res.setHeader('Set-Cookie', [].concat(prev || [], c)); }

function cookieHeader(value, maxAgeSec) {
  return [COOKIE + '=' + value, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=' + maxAgeSec].concat(SECURE ? ['Secure'] : []).join('; ');
}

async function createSession(res, kind, subjectId, extra) {
  const token = b64url(crypto.randomBytes(32)), now = Date.now();
  const rec = Object.assign({ id: keyOf(token), kind, subjectId, createdAt: now, lastSeenAt: now, expiresAt: now + LIFETIME[kind] }, extra || {});
  await getStore().put(COLL, rec);
  addCookie(res, cookieHeader(token + '.' + sign(token), Math.floor(LIFETIME[kind] / 1000)));
  return rec;
}

/* Returns the session record for this request, or null. Expired sessions are removed. */
async function loadSession(req) {
  const raw = parseCookies(req)[COOKIE];
  if (!raw || raw.length > 200) return null;
  const dot = raw.lastIndexOf('.'); if (dot < 1) return null;
  const token = raw.slice(0, dot), sig = Buffer.from(raw.slice(dot + 1)), good = Buffer.from(sign(token));
  if (sig.length !== good.length || !crypto.timingSafeEqual(sig, good)) return null;
  const store = getStore(), rec = await store.get(COLL, keyOf(token));
  if (!rec) return null;
  const now = Date.now();
  if (now > rec.expiresAt || now - rec.lastSeenAt > IDLE[rec.kind]) { await store.delete(COLL, rec.id); return null; }
  if (now - rec.lastSeenAt > 60e3) { rec.lastSeenAt = now; await store.update(COLL, rec.id, r => { r.lastSeenAt = Math.max(r.lastSeenAt, now); }); }
  return rec;
}

/* Saves who is recording on a tablet. Only those two fields are written, onto the stored copy, so
   another request on the same session at the same moment cannot undo the change (or this one theirs). */
/* "This browser signed in to this account before": a signed cookie set at each successful sign-in.
   Sign-in from a known browser skips the per-account wait (lib/login-policy.js), so an attack on an
   account from elsewhere cannot keep its real owner out. It is only an HMAC of the account name, sent
   only to /api/auth, and cannot be made without the session secret. */
const KNOWN = SECURE ? '__Secure-na_known' : 'na_known';
const knownValue = account => b64url(crypto.createHmac('sha256', sessionSecret()).update('known-browser|' + account).digest());
function knownBrowser(req, account) {
  const v = parseCookies(req)[KNOWN], want = knownValue(account);
  return typeof v === 'string' && v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(want));
}
function rememberBrowser(res, account) {
  const c = [KNOWN + '=' + knownValue(account), 'Path=/api/auth', 'HttpOnly', 'SameSite=Strict', 'Max-Age=' + 180 * 86400].concat(SECURE ? ['Secure'] : []).join('; ');
  addCookie(res, c);
}

async function saveSession(rec) {
  return getStore().update(COLL, rec.id, r => { r.actingUserId = rec.actingUserId; r.actingUntil = rec.actingUntil; });
}

async function destroySession(req, res, rec) {
  if (rec) await getStore().delete(COLL, rec.id);
  addCookie(res, cookieHeader('', 0));
}

/* End every session of a user or device (password reset, deactivation, revoked tablet) */
async function destroySessionsFor(kind, subjectId) {
  const store = getStore(), list = await store.query(COLL, { kind, subjectId });
  for (const s of list) await store.delete(COLL, s.id);
  return list.length;
}
/* Also stop a user acting on any classroom tablet */
async function clearActingUser(userId) {
  const store = getStore(), list = await store.query(COLL, { actingUserId: userId });
  for (const s of list) await store.update(COLL, s.id, r => { if (r.actingUserId === userId) { r.actingUserId = null; r.actingUntil = 0; } });
}

async function purgeExpired() {
  const store = getStore(), now = Date.now();
  const old = await store.query(COLL, s => now > s.expiresAt || now - s.lastSeenAt > IDLE[s.kind]);
  for (const s of old) await store.delete(COLL, s.id);
}

module.exports = { knownBrowser, rememberBrowser, createSession, loadSession, saveSession, destroySession, destroySessionsFor, clearActingUser, purgeExpired, COOKIE };
