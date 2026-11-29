/* How long someone must wait after failed sign-ins, PINs and password checks (GitHub issue #6).
   A fixed 15-minute lock on an account let anyone who knew the owner's email keep them locked out.
   Now the wait grows with each failure and is counted separately:
     - per account AND address ("pair"): grows from 1 minute up to 15 minutes. This slows the person
       guessing, from their own address, without touching anyone else.
     - per account, from any address: starts only after 10 failures and never exceeds 2 minutes, so
       the real person, from their own address, is at most briefly delayed even during an attack.
     - per address, for any account: starts after 30 failures, up to an hour, against one machine
       trying many accounts.
   The first few failures cost nothing. A correct password clears the pair and account counters.
   Repeated failures on a real account raise an alert for the owner (dashboard and activity log). */
'use strict';
const { createLimiter } = require('./rate-limit');
const { getStore } = require('./storage');

const MIN = 60e3;
/* No wait for the first `free` failures, then `firstMs`, doubling each time, up to `capMs` */
const growing = (free, firstMs, capMs) => n => (n <= free ? 0 : Math.min(capMs, firstMs * 2 ** (n - free - 1)));

const loginPair = createLimiter('login-pair', { delay: growing(4, MIN, 15 * MIN), forgetMs: 24 * 60 * MIN });
const loginAccount = createLimiter('login-account', { delay: growing(10, 10e3, 2 * MIN), forgetMs: 60 * MIN });
const loginIp = createLimiter('login-ip', { delay: growing(30, MIN, 60 * MIN), forgetMs: 15 * MIN });
// A correct PIN does not clear the tablet's count (see auth.js), so a teacher cannot keep guessing someone else's
const pinDevice = createLimiter('pin-device', { delay: growing(4, MIN, 15 * MIN), forgetMs: 60 * MIN });
// First-run setup token guesses, per address
const setupIp = createLimiter('setup-ip', { delay: growing(5, MIN, 60 * MIN), forgetMs: 24 * 60 * MIN });

const ALERT_AFTER = 10;

/* Starts a password check: counts it against the address, the account and the pair BEFORE the
   password is checked, so parallel requests cannot slip past the limits (each limiter counts
   atomically). Returns { wait } (seconds, nothing counted) or { wait: 0, attempt }.
   opts.countIp: false inside a signed-in session. opts.trusted: this browser signed in to the account
   before (a signed cookie), so the per-account wait is skipped: someone attacking the account from
   elsewhere cannot keep its owner out. The address and pair limits still apply. */
async function beginAttempt(account, ip, opts) {
  const o = opts || {}, steps = [], taken = [];
  if (o.countIp !== false) steps.push([loginIp, ip]);
  if (!o.trusted) steps.push([loginAccount, account]);
  steps.push([loginPair, account + '|' + ip]);
  let accountFailures = 0;
  for (const [lim, key] of steps) {
    const r = await lim.take(key);
    if (r.wait) {
      for (const [l2, k2] of taken) await l2.undo(k2);
      // Report the longest wait of all the limits, not just the first one hit, so "try again in" is true
      let wait = r.wait;
      for (const [l2, k2] of steps) if (l2 !== lim) wait = Math.max(wait, await l2.retryAfter(k2));
      return { wait };
    }
    taken.push([lim, key]);
    if (lim === loginAccount) accountFailures = r.failures;
  }
  return { wait: 0, attempt: { account, ip, taken, accountFailures } };
}
/* The password was wrong: the attempt stays counted; a real account that keeps failing raises an alert */
async function attemptFailed(attempt) {
  if (attempt.accountFailures >= ALERT_AFTER) await raiseAlert(attempt.account, attempt.ip, attempt.accountFailures);
}
/* The password was right: clear the account and pair counters, and take back the address's count */
async function attemptSucceeded(attempt) {
  await loginPair.reset(attempt.account + '|' + attempt.ip);
  await loginAccount.reset(attempt.account);
  for (const [lim, key] of attempt.taken) if (lim === loginIp) await lim.undo(key);
}

/* Seconds to wait before this account may be tried from this address, or 0 */
async function loginWait(account, ip) {
  return Math.max(await loginIp.retryAfter(ip), await loginAccount.retryAfter(account), await loginPair.retryAfter(account + '|' + ip));
}
/* Password checks inside a signed-in session (change password, set PIN): the account counters only */
async function passwordCheckWait(account, ip) {
  return Math.max(await loginAccount.retryAfter(account), await loginPair.retryAfter(account + '|' + ip));
}

/* Records a failed attempt. countIp: false for checks made inside a signed-in session. */
async function loginFailed(account, ip, opts) {
  if (!opts || opts.countIp !== false) await loginIp.fail(ip);
  await loginPair.fail(account + '|' + ip);
  const n = await loginAccount.fail(account);
  if (n >= ALERT_AFTER) await raiseAlert(account, ip, n);
}
async function loginSucceeded(account, ip) {
  await loginPair.reset(account + '|' + ip);
  await loginAccount.reset(account);
}

/* An alert for the owner when a real account keeps failing. account looks like "user:<email>" or "device:<username>". */
async function raiseAlert(account, ip, failures) {
  const store = getStore(), [kind, name] = [account.slice(0, account.indexOf(':')), account.slice(account.indexOf(':') + 1)];
  const coll = kind === 'device' ? 'devices' : 'users', field = kind === 'device' ? 'username' : 'email';
  const rec = (await store.query(coll, { [field]: name }, r => !r.deleted))[0];
  if (!rec) return;                       // no alert (and no record) for addresses that are not accounts
  const id = 'login-' + kind + '-' + rec.id, now = new Date().toISOString();
  const patch = a => { a.failures = failures; a.lastAt = now; a.lastIp = String(ip).slice(0, 64); a.acknowledged = false; };
  const updated = await store.update('securityAlerts', id, patch);
  if (!updated) {
    const fresh = { id, kind: 'login_failures', accountKind: kind, subjectId: rec.id, subjectName: rec.name, locationId: rec.locationId || (rec.locationIds || [])[0] || null, firstAt: now };
    patch(fresh);
    if (!(await store.insert('securityAlerts', fresh))) await store.update('securityAlerts', id, patch);
    await store.put('audit', { id: 'alert-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: now, actorId: null, actorName: 'Security', via: null,
      action: 'login_failures_alert', collection: coll, recordId: rec.id, summary: failures + ' failed sign-ins for ' + rec.name, locationId: fresh.locationId });
  }
}

module.exports = { beginAttempt, attemptFailed, attemptSucceeded, loginWait, passwordCheckWait, loginFailed, loginSucceeded, pinDevice, setupIp, growing, ALERT_AFTER };
