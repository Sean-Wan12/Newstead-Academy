/* app/api/index.js, the one Vercel function, under simulated Vercel requests: the rewritten path
   (?__path=), query strings, a body Vercel already parsed (object, string, Buffer, or a getter
   that throws), large bodies, HEAD and OPTIONS. Also reads vercel.json and .vercelignore. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Readable } = require('stream');
const ROOT = path.join(__dirname, '..', '..', '..');
const APP = process.env.NA_APP || path.join(ROOT, 'app');
process.env.STORAGE = 'json';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'na-vercel-'));
for (const k of ['VERCEL', 'VERCEL_ENV', 'NODE_ENV', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k];
const handler = require(path.join(APP, 'api', 'index.js'));
const { getStore } = require(path.join(APP, 'lib', 'storage', 'index.js'));
const { hashSecret } = require(path.join(APP, 'lib', 'passwords.js'));

function req({ url, method = 'GET', headers = {}, body, raw, parsed, throwing }) {
  const r = Readable.from(raw === undefined ? [] : [Buffer.from(raw)]);
  r.url = url; r.method = method; r.socket = { remoteAddress: '127.0.0.1' };
  r.headers = Object.assign({ host: 'app.example.test', origin: 'http://app.example.test' }, headers);
  if (parsed !== undefined || throwing) {
    // Vercel's helpers already read the stream
    r.resume(); r.complete = true; Object.defineProperty(r, 'readableEnded', { value: true });
    Object.defineProperty(r, 'body', { get() { if (throwing) throw new Error('Invalid JSON'); return parsed; } });
  }
  return r;
}
function res() {
  const h = {};
  return { headers: h, statusCode: 0, headersSent: false, text: '',
    setHeader(k, v) { h[k.toLowerCase()] = v; }, getHeader(k) { return h[k.toLowerCase()]; },
    writeHead(s, extra) { this.statusCode = s; Object.entries(extra || {}).forEach(([k, v]) => { h[k.toLowerCase()] = v; }); this.headersSent = true; },
    end(t) { this.text = t || ''; this.done = true; },
    json() { return this.text ? JSON.parse(this.text) : null; } };
}
async function call(o) { const q = req(o), s = res(); await handler(q, s); return { q, s, body: s.json() }; }

test.after(() => fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }));
test.before(async () => {
  const store = getStore();
  await store.put('locations', { id: 'rh', name: 'Richmond Hill' });
  await store.put('users', { id: 'u1', email: 'owner@example.test', name: 'Owner', role: 'owner', active: true, locationIds: [], roomIds: [], passwordHash: await hashSecret('Correct-password-1') });
});

test('the rewritten path and the query string reach the right route', async () => {
  const a = await call({ url: '/api/index?__path=auth/me&x=1' });
  assert.equal(a.s.statusCode, 200); assert.equal(a.body.signedIn, false);
  assert.equal(a.q.url, '/api/auth/me?x=1');
  const b = await call({ url: '/api/index?__path=rooms&location=rh' });
  assert.equal(b.q.url, '/api/rooms?location=rh'); assert.equal(b.s.statusCode, 401);
  const c = await call({ url: '/api/auth/me' });
  assert.equal(c.s.statusCode, 200, 'a request that was not rewritten still works');
  const d = await call({ url: '/api/index?__path=..%2F..%2Fserver.js' });
  assert.equal(d.s.statusCode, 404);
  assert.equal(d.s.headers['content-type'].split(';')[0], 'application/json');
  assert.equal(d.s.headers['x-content-type-options'], 'nosniff');
});

test('a body Vercel already parsed is used, in every form', async () => {
  const login = { email: 'owner@example.test', password: 'Correct-password-1' };
  const json = { 'content-type': 'application/json' };
  for (const parsed of [login, JSON.stringify(login), Buffer.from(JSON.stringify(login))]) {
    const r = await call({ url: '/api/index?__path=auth/login', method: 'POST', headers: json, parsed });
    assert.equal(r.s.statusCode, 200, typeof parsed);
    assert.match(String(r.s.headers['set-cookie']), /na_sid=/);
  }
  const bad = await call({ url: '/api/index?__path=auth/login', method: 'POST', headers: json, throwing: true });
  assert.equal(bad.s.statusCode, 400);
  const plain = await call({ url: '/api/index?__path=auth/login', method: 'POST', headers: { 'content-type': 'text/plain' }, parsed: JSON.stringify(login) });
  assert.equal(plain.s.statusCode, 415);
  const big = await call({ url: '/api/index?__path=auth/login', method: 'POST', headers: json, parsed: { email: 'x@example.test', password: 'p', pad: 'x'.repeat(200000) } });
  assert.equal(big.s.statusCode, 413);
  const streamed = await call({ url: '/api/index?__path=auth/login', method: 'POST', headers: json, raw: JSON.stringify(login) });
  assert.equal(streamed.s.statusCode, 200, 'a body still in the stream is read by the router');
  const empty = await call({ url: '/api/index?__path=auth/logout', method: 'POST', headers: json, parsed: null });
  assert.equal(empty.s.statusCode, 200);
});

test('cross-site posts are refused through the function too', async () => {
  const r = await call({ url: '/api/index?__path=auth/logout', method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, parsed: {} });
  assert.equal(r.s.statusCode, 403);
});

test('HEAD and OPTIONS get a JSON 405, not a crash', async () => {
  for (const method of ['HEAD', 'OPTIONS']) {
    const r = await call({ url: '/api/index?__path=auth/me', method });
    assert.equal(r.s.statusCode, 405, method);
  }
});

test('vercel.json and .vercelignore', () => {
  const v = JSON.parse(fs.readFileSync(path.join(APP, 'vercel.json'), 'utf8'));
  assert.equal(v.outputDirectory, 'public');
  assert.deepEqual(Object.keys(v.functions), ['api/index.js']);
  assert.deepEqual(v.regions, ['yul1']);
  const rw = Object.fromEntries(v.rewrites.map(r => [r.source, r.destination]));
  assert.equal(rw['/api/:path*'], '/api/index?__path=:path*');
  for (const p of ['admin', 'teacher', 'setup']) assert.equal(rw['/' + p], '/' + p + '.html');
  assert.equal(rw['/login'], '/index.html');   // the home page is also the sign-in page (phase 3)
  for (const slot of ['hero', 'gallery-1', 'gallery-2', 'gallery-3']) assert.equal(rw['/img/' + slot + '.jpg'], '/img/placeholders/' + slot + '.svg');
  const all = Object.fromEntries(v.headers.find(h => h.source === '/(.*)').headers.map(h => [h.key, h.value]));
  assert.match(all['Strict-Transport-Security'], /max-age=\d{7,}/);
  assert.equal(all['X-Frame-Options'], 'DENY'); assert.equal(all['X-Content-Type-Options'], 'nosniff');
  assert.ok(all['Content-Security-Policy'].includes("default-src 'self'") && !all['Content-Security-Policy'].includes('unsafe'));
  for (const f of fs.readdirSync(path.join(APP, 'public'), { recursive: true })) {
    const p = path.join(APP, 'public', String(f));
    if (fs.statSync(p).isFile()) assert.ok(!/SUPABASE_SERVICE_ROLE_KEY|sb_secret_|SESSION_SECRET=|Owner-demo-2026/.test(fs.readFileSync(p, 'utf8')), String(f));
  }
  const ignore = fs.readFileSync(path.join(APP, '.vercelignore'), 'utf8').split('\n').map(s => s.trim());
  for (const x of ['.data/', 'dev/', 'seed.js', '.env']) assert.ok(ignore.includes(x), x);
});
