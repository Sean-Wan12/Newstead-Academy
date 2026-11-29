/* Failed-attempt counters for sign-in, PIN and password checks (GitHub issue #7).
   Kept in storage (collection "throttle"), not in server memory, so a restart does not clear them
   and every serverless instance sees the same counts.
   A limiter is created with a policy (lib/login-policy.js):
     delay(failures) -> milliseconds to wait after that many failures in a row
     forgetMs        -> a key with no failure for this long starts again from zero
   Each record: { id, limiter, key, failures, lastFailAt, blockedUntil }. */
'use strict';
const { getStore } = require('./storage');

const COLL = 'throttle';

function createLimiter(name, policy) {
  const idOf = key => name + ':' + key;
  const forgotten = (r, now) => now - r.lastFailAt > policy.forgetMs && now >= (r.blockedUntil || 0);
  return {
    name,
    /* Seconds until the key may try again, or 0 if it may try now */
    async retryAfter(key) {
      const r = await getStore().get(COLL, idOf(key)), now = Date.now();
      if (!r || forgotten(r, now) || !(r.blockedUntil > now)) return 0;
      return Math.ceil((r.blockedUntil - now) / 1000);
    },
    /* Records one more failure; returns the failure count */
    async fail(key) {
      const store = getStore(), id = idOf(key), now = Date.now();
      const apply = r => {
        if (forgotten(r, now)) r.failures = 0;
        r.failures += 1; r.lastFailAt = now;
        const d = policy.delay(r.failures);
        r.blockedUntil = d > 0 ? now + d : 0;     // no wait recorded for the free attempts
      };
      let rec = await store.update(COLL, id, apply);
      if (!rec) {
        const fresh = { id, limiter: name, key: String(key).slice(0, 200), failures: 0, lastFailAt: 0, blockedUntil: 0 };
        apply(fresh);
        rec = (await store.insert(COLL, fresh)) || await store.update(COLL, id, apply);   // someone else created it first
      }
      return rec.failures;
    },
    /* Checks and counts in one atomic step (before the password or PIN is checked): returns
       { wait } with the seconds to wait while blocked (nothing counted), or { wait: 0, failures }
       after counting this attempt. Counting first means a burst of parallel requests cannot all get
       past the check before the first failure is saved: only the free attempts go through. */
    async take(key) {
      const store = getStore(), id = idOf(key);
      let wait = 0;
      const apply = r => {
        const now = Date.now(); wait = 0;
        if (forgotten(r, now)) { r.failures = 0; r.blockedUntil = 0; }
        if (r.blockedUntil > now) { wait = Math.ceil((r.blockedUntil - now) / 1000); return; }
        r.failures += 1; r.lastFailAt = now;
        const d = policy.delay(r.failures);
        r.blockedUntil = d > 0 ? now + d : 0;
      };
      let rec;
      try {
        rec = await store.update(COLL, id, apply);
        if (!rec) {
          const fresh = { id, limiter: name, key: String(key).slice(0, 200), failures: 0, lastFailAt: 0, blockedUntil: 0 };
          apply(fresh);
          rec = (await store.insert(COLL, fresh)) || await store.update(COLL, id, apply);
        }
      } catch (e) {
        // Many attempts on one key at the same instant (a burst): refuse this one instead of letting it through
        if (e && e.status === 409) return { wait: 1 };
        throw e;
      }
      return wait ? { wait } : { wait: 0, failures: rec.failures };
    },
    /* Takes back one counted attempt (it turned out to be a correct password) */
    async undo(key) {
      await getStore().update(COLL, idOf(key), r => { r.failures = Math.max(0, r.failures - 1); if (policy.delay(r.failures) === 0) r.blockedUntil = 0; });
    },
    async reset(key) { await getStore().delete(COLL, idOf(key)); }
  };
}

/* Removes counters nobody has failed on for a day (called now and then) */
async function purgeThrottle(maxAgeMs) {
  const store = getStore(), now = Date.now(), age = maxAgeMs || 24 * 3600e3;
  const old = await store.query(COLL, {}, r => now - r.lastFailAt > age && now >= (r.blockedUntil || 0));
  for (const r of old) await store.delete(COLL, r.id);
}

module.exports = { createLimiter, purgeThrottle };
