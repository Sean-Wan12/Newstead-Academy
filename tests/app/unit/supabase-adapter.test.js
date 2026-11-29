/* The Supabase storage adapter (app/lib/storage/supabase.js) against the mock PostgREST
   (app/dev/mock-postgrest.js): every interface method, paging past 1,000 rows, filters with awkward
   values, optimistic concurrency from two adapters at once, stale edits, and the service key only
   ever going to SUPABASE_URL. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..', '..', '..');
const APP = process.env.NA_APP || path.join(ROOT, 'app');
const { createSupabaseStore } = require(path.join(APP, 'lib', 'storage', 'supabase.js'));
const KEY = 'unit-test-service-key';

function freePort() { return new Promise(r => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }); }
async function waitPort(port) {
  for (let i = 0; i < 100; i++) {
    const ok = await new Promise(r => { const q = http.get({ host: '127.0.0.1', port, path: '/' }, res => { res.resume(); r(true); }); q.on('error', () => r(false)); });
    if (ok) return; await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('mock did not start');
}

let mock, url;
test.before(async () => {
  const port = await freePort();
  mock = spawn('node', [path.join(APP, 'dev', 'mock-postgrest.js'), '--port', String(port), '--key', KEY], { stdio: 'ignore' });
  url = 'http://127.0.0.1:' + port;
  await waitPort(port);
});
test.after(() => { if (mock) mock.kill(); });
const store = () => createSupabaseStore({ url, key: KEY });

test('get, insert, put, update, delete, list and query behave like the JSON store', async () => {
  const s = store();
  assert.equal(await s.get('things', 'a'), null);
  assert.deepEqual(await s.insert('things', { id: 'a', n: 1, tag: 'x' }), { id: 'a', n: 1, tag: 'x' });
  assert.equal(await s.insert('things', { id: 'a', n: 2 }), null, 'insert never replaces');
  assert.deepEqual(await s.get('things', 'a'), { id: 'a', n: 1, tag: 'x' });
  await s.put('things', { id: 'a', n: 3, tag: 'x' });
  await s.put('things', { id: 'b', n: 4, tag: 'y', out: null });
  assert.equal((await s.get('things', 'a')).n, 3);
  assert.deepEqual((await s.update('things', 'a', r => { r.n += 1; })).n, 4);
  assert.equal(await s.update('things', 'missing', r => { r.n = 1; }), null);
  assert.deepEqual((await s.list('things')).map(r => r.id), ['a', 'b']);
  assert.deepEqual((await s.query('things', { tag: 'y' })).map(r => r.id), ['b']);
  assert.deepEqual((await s.query('things', { out: null })).map(r => r.id), ['b'], 'null matches a stored null, not a missing field');
  assert.deepEqual((await s.query('things', { tag: 'x' }, r => r.n > 3)).map(r => r.id), ['a']);
  assert.deepEqual((await s.query('things', r => r.n === 4)).map(r => r.id).sort(), ['a', 'b']);
  assert.equal(await s.delete('things', 'a'), true);
  assert.equal(await s.delete('things', 'a'), false);
  assert.deepEqual((await s.getMany('things', ['b', 'b', 'zz'])).map(r => r.id), ['b']);
  assert.equal((await s.list('other')).length, 0, 'collections are separate');
});

test('list and query page past 1,000 rows', async () => {
  const s = store();
  const n = 2345;
  for (let i = 0; i < n; i += 50) await Promise.all(Array.from({ length: Math.min(50, n - i) }, (_, j) => s.put('many', { id: 'r' + String(i + j).padStart(5, '0'), even: (i + j) % 2 === 0 })));
  const all = await s.list('many');
  assert.equal(all.length, n);
  assert.equal(new Set(all.map(r => r.id)).size, n);
  assert.equal((await s.query('many', { even: true })).length, Math.ceil(n / 2));
  const ids = all.map(r => r.id).slice(0, 250);
  assert.equal((await s.getMany('many', ids)).length, 250);
});

const AWKWARD = ['plain', 'with "double" quotes', "it's", 'a,b,c', '(paren)', 'x)y(z', 'back\\slash', 'é ü 中文 😀', 'null', 'true', '1', '', ' spaced ', '100%', 'a&b=c', '#hash', 'plus+sign', 'semi;colon', 'in.(x,y)', 'eq.trap', 'L'.repeat(5000)];

test('equality filters and ids with awkward values find exactly the right records', async () => {
  const s = store();
  const recs = AWKWARD.map((v, i) => ({ id: 'w' + i, v }));
  recs.push({ id: 'bool', v: true }, { id: 'num', v: 1 }, { id: 'nul', v: null });
  for (const r of recs) await s.put('weird', r);
  for (const want of AWKWARD.concat([true, 1, null])) {
    const got = (await s.query('weird', { v: want })).map(r => r.id).sort();
    const exp = recs.filter(r => r.v === want).map(r => r.id).sort();
    assert.deepEqual(got, exp, JSON.stringify(want).slice(0, 40));
  }
  const ids = ['a:b|c@d.e', 'q"uote', 'com,ma', '(p)', 'sp ace', 'é😀', 'back\\slash', 'pct%25'];
  for (const id of ids) await s.put('ids', { id });
  for (const id of ids) assert.equal((await s.get('ids', id)).id, id, id);
  assert.deepEqual((await s.getMany('ids', ids)).map(r => r.id).sort(), ids.slice().sort());
  assert.equal(await s.update('ids', 'q"uote', r => { r.x = 1; }).then(r => r.x), 1);
  assert.equal(await s.delete('ids', 'com,ma'), true);
  assert.equal(await s.get('ids', 'com,ma'), null);
  assert.equal(await s.get('ids', 'com'), null);
});

test('two adapters updating one record at once never lose an update', async () => {
  const a = store(), b = store();
  await a.put('counter', { id: 'c', n: 0, log: [] });
  let refused = 0;
  await Promise.all(Array.from({ length: 40 }, (_, i) => (i % 2 ? a : b).update('counter', 'c', r => { r.n += 1; r.log.push(i); }).catch(e => { if (e.status === 409) refused++; else throw e; })));
  const r = await a.get('counter', 'c');
  assert.equal(r.n + refused, 40, 'every update either landed or was reported');
  assert.equal(r.log.length, r.n);
  assert.equal(new Set(r.log).size, r.n);
});

test('a stale edit (rev from before someone else saved) is refused with code stale', async () => {
  const s = store();
  const { setStore } = require(path.join(APP, 'lib', 'storage', 'index.js'));
  setStore(s);
  const { change } = require(path.join(APP, 'lib', 'records.js'));
  await s.put('children', { id: 'k1', notes: 'first', rev: 3 });
  await change('children', 'k1', r => { r.notes = 'mine'; }, { rev: 3 });
  await assert.rejects(change('children', 'k1', r => { r.notes = 'theirs'; }, { rev: 3 }), e => e.status === 409 && e.details.code === 'stale');
  assert.equal((await s.get('children', 'k1')).notes, 'mine');
});

test('the service key is only ever sent to SUPABASE_URL', async () => {
  const seen = [];
  const s = createSupabaseStore({ url, key: KEY, fetch: (u, o) => { seen.push([u, o.headers]); return fetch(u, o); } });
  await s.put('k', { id: 'x' }); await s.get('k', 'x'); await s.list('k'); await s.query('k', { id: 'x' }); await s.update('k', 'x', r => { r.y = 1; }); await s.getMany('k', ['x']); await s.insert('k', { id: 'y' }); await s.delete('k', 'x');
  assert.ok(seen.length >= 8);
  for (const [u, h] of seen) { assert.ok(u.startsWith(url + '/rest/v1/records?'), u); assert.equal(h.apikey, KEY); }
  assert.throws(() => createSupabaseStore({ url: 'http://db.example.com', key: KEY }), /https/);
  assert.throws(() => createSupabaseStore({ url: 'ftp://x', key: KEY }), /project URL/);
  assert.throws(() => createSupabaseStore({ url, key: '' }), /missing/);
});

test('REGRESSION a redirect from the database URL does not carry the service key to another host', async () => {
  const leaked = [];
  const other = http.createServer((req, res) => { leaked.push(req.headers.apikey || req.headers.authorization || null); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('[]'); });
  await new Promise(r => other.listen(0, '127.0.0.1', r));
  const redir = http.createServer((req, res) => { res.writeHead(307, { Location: 'http://127.0.0.1:' + other.address().port + req.url }); res.end(); });
  await new Promise(r => redir.listen(0, '127.0.0.1', r));
  const s = createSupabaseStore({ url: 'http://127.0.0.1:' + redir.address().port, key: 'eyJsecret-legacy-key' });
  let err = null;
  try { await s.get('k', 'x'); } catch (e) { err = e; }
  other.close(); redir.close();
  assert.deepEqual(leaked.filter(Boolean), [], 'the key reached another host');
  assert.ok(err, 'the request fails instead of following the redirect');
});

test('an unreachable database gives a clear 503, not a crash', async () => {
  const s = createSupabaseStore({ url: 'http://127.0.0.1:9', key: KEY, timeoutMs: 2000 });
  await assert.rejects(s.get('k', 'x'), e => e.status === 503 && e.details.code === 'db_unreachable');
});
