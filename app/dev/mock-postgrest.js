/* A small stand-in for Supabase's REST API (PostgREST), for local testing only. It covers exactly
   what lib/storage/supabase.js sends, behaves like PostgREST and the trigger in db/schema.sql, and
   refuses anything else with a 400, so an adapter bug shows up here instead of on the real site.
     node app/dev/mock-postgrest.js [--port 54321] [--key dev-service-key] [--file path.json] [--latency 0]
   Then run the app against it:
     SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=dev-service-key SESSION_SECRET=<32+ chars> node app/server.js
   Supported on /rest/v1/records:
     GET    filters collection=eq, id=eq / id=in.("a","b"), version=eq, data->>field=eq.x / is.null, id=not.is.null;
            select=data | data,version | id | version; order=id.asc; limit; offset
     POST   insert (409 with code 23505 on a duplicate key) or upsert with Prefer: resolution=merge-duplicates
     PATCH  body { data } on the filtered rows; bumps version (the trigger); Prefer: return=representation
     DELETE filtered rows; Prefer: return=representation
   Requests without the right apikey get 401. Data lives in memory (and in --file if given). */
'use strict';
const http = require('http');
const fs = require('fs');

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const PORT = +arg('port', process.env.MOCK_PORT || 54321), KEY = arg('key', process.env.MOCK_KEY || 'dev-service-key');
const FILE = arg('file', null), LATENCY = +arg('latency', 0);

const rows = new Map();       // "collection\u0000id" -> { collection, id, data, version, updated_at }
const k = (c, id) => c + '\u0000' + id;
if (FILE && fs.existsSync(FILE)) for (const r of JSON.parse(fs.readFileSync(FILE, 'utf8'))) rows.set(k(r.collection, r.id), r);
let saveTimer = null;
const save = () => { if (!FILE) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFileSync(FILE, JSON.stringify(Array.from(rows.values()))), 50); };

class Bad extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

/* Parse "in.("a","b")" into ["a","b"] */
function parseIn(v) {
  const m = v.match(/^in\.\((.*)\)$/s); if (!m) throw new Bad(400, 'PGRST100', 'bad in() list');
  const out = []; const re = /"((?:[^"\\]|\\.)*)"|([^,]+)/g; let x;
  while ((x = re.exec(m[1]))) out.push(x[1] !== undefined ? x[1].replace(/\\(.)/g, '$1') : x[2]);
  return out;
}
/* Turns the query string into a row test, plus select/order/limit/offset */
function parse(search) {
  const tests = [], opts = { select: null, limit: Infinity, offset: 0, order: null };
  for (const [key, val] of new URLSearchParams(search)) {
    if (key === 'select') { opts.select = val.split(','); continue; }
    if (key === 'limit') { opts.limit = +val; continue; }
    if (key === 'offset') { opts.offset = +val; continue; }
    if (key === 'order') { if (val !== 'id.asc') throw new Bad(400, 'PGRST100', 'unsupported order ' + val); opts.order = val; continue; }
    if (key === 'on_conflict') { if (val !== 'collection,id') throw new Bad(400, 'PGRST100', 'unsupported on_conflict'); continue; }
    let get;
    if (key === 'collection' || key === 'id') get = r => r[key];
    else if (key === 'version') get = r => String(r.version);
    else if (/^data->>[A-Za-z][A-Za-z0-9_]*$/.test(key)) {
      const f = key.slice(7);
      get = r => { const v = r.data[f]; return v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v); };
    } else throw new Bad(400, 'PGRST100', 'unsupported column ' + key);
    if (val.startsWith('eq.')) { const want = val.slice(3); tests.push(r => get(r) === want); }
    else if (val === 'is.null') tests.push(r => get(r) == null);
    else if (val === 'not.is.null') tests.push(r => get(r) != null);
    else if (val.startsWith('in.')) { const set = new Set(parseIn(val)); tests.push(r => set.has(get(r))); }
    else throw new Bad(400, 'PGRST100', 'unsupported operator in ' + key + '=' + val);
  }
  return { test: r => tests.every(t => t(r)), opts };
}
function shape(r, select) {
  if (!select) return { collection: r.collection, id: r.id, data: r.data, version: r.version, updated_at: r.updated_at };
  const o = {}; for (const c of select) { if (!['collection', 'id', 'data', 'version', 'updated_at'].includes(c)) throw new Bad(400, 'PGRST100', 'bad select ' + c); o[c] = r[c]; }
  return o;
}
const clone = v => JSON.parse(JSON.stringify(v));

function handle(req, body) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname !== '/rest/v1/records') throw new Bad(404, 'PGRST205', 'no such table');
  if (req.headers.apikey !== KEY) throw new Bad(401, 'PGRST301', 'invalid api key');
  if (req.headers.authorization && req.headers.authorization !== 'Bearer ' + KEY) throw new Bad(401, 'PGRST301', 'invalid bearer');
  const prefer = String(req.headers.prefer || ''), wantRows = prefer.includes('return=representation');
  const { test, opts } = parse(url.search);
  const pick = () => { let list = Array.from(rows.values()).filter(test); if (opts.order) list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); return list; };
  if (req.method === 'GET') return [200, pick().slice(opts.offset, opts.offset + opts.limit).map(r => shape(clone(r), opts.select))];
  if (req.method === 'POST') {
    const list = Array.isArray(body) ? body : [body], upsert = prefer.includes('resolution=merge-duplicates'), now = new Date().toISOString();
    for (const b of list) if (typeof b.collection !== 'string' || typeof b.id !== 'string' || !b.data || typeof b.data !== 'object') throw new Bad(400, '23502', 'null value in a required column');
    if (!upsert) for (const b of list) if (rows.has(k(b.collection, b.id))) throw new Bad(409, '23505', 'duplicate key value violates unique constraint "records_pkey"');
    const out = list.map(b => {
      const cur = rows.get(k(b.collection, b.id));
      const r = cur ? Object.assign(cur, { data: clone(b.data), version: cur.version + 1, updated_at: now }) : { collection: b.collection, id: b.id, data: clone(b.data), version: 1, updated_at: now };
      rows.set(k(b.collection, b.id), r); return r;
    });
    save();
    return [201, wantRows ? out.map(r => shape(clone(r), opts.select)) : null];
  }
  if (req.method === 'PATCH') {
    if (!body || typeof body !== 'object' || !body.data || Object.keys(body).some(x => x !== 'data')) throw new Bad(400, 'PGRST100', 'PATCH supports { data } only');
    const hit = pick(), now = new Date().toISOString();
    hit.forEach(r => { r.data = clone(body.data); r.version += 1; r.updated_at = now; });
    if (hit.length) save();
    return [200, wantRows ? hit.map(r => shape(clone(r), opts.select)) : null];
  }
  if (req.method === 'DELETE') {
    const hit = pick();
    hit.forEach(r => rows.delete(k(r.collection, r.id)));
    if (hit.length) save();
    return [200, wantRows ? hit.map(r => shape(clone(r), opts.select)) : null];
  }
  throw new Bad(405, 'PGRST000', 'method not allowed');
}

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => setTimeout(() => {
    let status, out;
    try {
      const text = Buffer.concat(chunks).toString('utf8');
      [status, out] = handle(req, text ? JSON.parse(text) : undefined);
    } catch (e) {
      status = e.status || 500; out = { code: e.code || 'XX000', message: e.message, details: null, hint: null };
    }
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(out == null ? '' : JSON.stringify(out));
  }, LATENCY));
});
server.listen(PORT, '127.0.0.1', () => console.log('Mock PostgREST on http://127.0.0.1:' + PORT + ' (apikey ' + KEY + ', ' + rows.size + ' rows)'));
process.on('SIGTERM', () => { if (FILE) fs.writeFileSync(FILE, JSON.stringify(Array.from(rows.values()))); process.exit(0); });
