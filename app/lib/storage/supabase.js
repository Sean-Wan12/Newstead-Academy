/* Supabase (Postgres) storage adapter, reached only from server code over Supabase's REST API
   (PostgREST) with plain fetch. Same interface as json-file.js (see the list at the top there).
   Every record is one row of the table in app/db/schema.sql:
     records(collection text, id text, data jsonb, version bigint, updated_at timestamptz)
   A database trigger adds 1 to version on every update, so update() can write "only if the row
   is still at the version I read" (optimistic concurrency) and retry when someone else got there first.
   Equality filters in query() run in the database (data->>field=eq.value). The key is the
   service_role (or sb_secret_) key: it bypasses row level security, so it must stay on the server. */
'use strict';
const { HttpError } = require('../http');

const FIELD_RE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const PAGE = 1000;              // Supabase returns at most 1000 rows per request by default
const UPDATE_ATTEMPTS = 6;

function createSupabaseStore(opts) {
  const url = String(opts.url || '').replace(/\/+$/, ''), key = String(opts.key || ''), table = opts.table || 'records';
  const doFetch = opts.fetch || globalThis.fetch;
  if (!/^https?:\/\//.test(url)) throw new Error('SUPABASE_URL must be the project URL, like https://abcd.supabase.co');
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing');
  if (/^https?:\/\/(?!localhost|127\.0\.0\.1)/.test(url) && !url.startsWith('https://')) throw new Error('SUPABASE_URL must use https');
  const base = url + '/rest/v1/' + table;
  // New secret keys (sb_secret_...) go in the apikey header only; legacy service_role keys are JWTs
  // (they start with eyJ) and also go in Authorization
  const auth = key.startsWith('eyJ') ? { apikey: key, Authorization: 'Bearer ' + key } : { apikey: key };

  async function call(method, qs, { body, prefer } = {}) {
    const headers = Object.assign({ Accept: 'application/json' }, auth);
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    let res;
    try {
      // redirect: 'error': a redirect would send the service key on to wherever it points
      res = await doFetch(base + '?' + qs, { method, headers, redirect: 'error', body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(opts.timeoutMs || 15000) });
    } catch (e) {
      throw new HttpError(503, 'The database could not be reached. Try again in a moment.', { code: 'db_unreachable' });
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) {
      const err = new Error('Database request failed (' + res.status + '): ' + ((data && (data.message || data.code)) || text.slice(0, 200)));
      err.status = res.status; err.pgCode = data && data.code;
      throw err;
    }
    return data;
  }

  const enc = encodeURIComponent;
  const coll = c => { if (!/^[a-z][a-zA-Z0-9_-]{0,40}$/.test(c)) throw new Error('Bad collection name: ' + c); return 'collection=eq.' + enc(c); };
  const quote = v => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

  /* { locationId: 'rh', out: null, active: true } -> &data->>locationId=eq.rh&data->>out=is.null&data->>active=eq.true */
  function eqFilters(where) {
    let qs = '';
    for (const [k, v] of Object.entries(where || {})) {
      if (!FIELD_RE.test(k)) throw new Error('Bad field name in query: ' + k);
      if (v === undefined) continue;
      const f = '&data->>' + k + '=';
      if (v === null) qs += f + 'is.null';
      else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') qs += f + 'eq.' + enc(String(v));
      else throw new Error('query() equality values must be text, numbers, booleans or null (' + k + ')');
    }
    return qs;
  }
  /* Exactly what json-file does, so both adapters give the same answer (->> compares text) */
  const sameAsJson = (r, where) => Object.keys(where || {}).every(k => r[k] === where[k]);

  async function rows(qs) {
    const out = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await call('GET', qs + '&order=id.asc&limit=' + PAGE + '&offset=' + offset);
      out.push(...page);
      if (page.length < PAGE) return out;
    }
  }

  return {
    name: 'supabase',
    async get(c, id) {
      const r = await call('GET', coll(c) + '&id=eq.' + enc(String(id)) + '&select=data&limit=1');
      return r.length ? r[0].data : null;
    },
    async getMany(c, ids) {
      const uniq = Array.from(new Set(ids.map(String))), out = [];
      for (let i = 0; i < uniq.length; i += 100) {
        const part = uniq.slice(i, i + 100);
        const r = await call('GET', coll(c) + '&id=in.(' + enc(part.map(quote).join(',')) + ')&select=data');
        out.push(...r.map(x => x.data));
      }
      return out;
    },
    async list(c) { return (await rows(coll(c) + '&select=data')).map(x => x.data); },
    async query(c, where, filter) {
      if (typeof where === 'function') return (await this.list(c)).filter(where);
      const all = (await rows(coll(c) + eqFilters(where) + '&select=data')).map(x => x.data);
      return all.filter(r => sameAsJson(r, where) && (!filter || filter(r)));
    },
    async put(c, record) {
      if (!record || !record.id) throw new Error('put() needs a record with an id');
      await call('POST', 'on_conflict=collection,id', { body: [{ collection: c, id: String(record.id), data: record }], prefer: 'resolution=merge-duplicates,return=minimal' });
      return JSON.parse(JSON.stringify(record));
    },
    async insert(c, record) {
      if (!record || !record.id) throw new Error('insert() needs a record with an id');
      try {
        await call('POST', 'select=id', { body: [{ collection: c, id: String(record.id), data: record }], prefer: 'return=minimal' });
      } catch (e) {
        if (e.status === 409 || e.pgCode === '23505') return null;      // that id already exists
        throw e;
      }
      return JSON.parse(JSON.stringify(record));
    },
    async update(c, id, fn) {
      const where = coll(c) + '&id=eq.' + enc(String(id));
      for (let attempt = 0; attempt < UPDATE_ATTEMPTS; attempt++) {
        const cur = await call('GET', where + '&select=data,version&limit=1');
        if (!cur.length) return null;
        const next = JSON.parse(JSON.stringify(cur[0].data));
        fn(next);
        const done = await call('PATCH', where + '&version=eq.' + cur[0].version + '&select=version', { body: { data: next }, prefer: 'return=representation' });
        if (done.length === 1) return next;
        // Someone else saved this record between our read and write: wait a little and redo the change on their version
        await new Promise(r => setTimeout(r, 15 + Math.random() * 60 * (attempt + 1)));
      }
      throw new HttpError(409, 'Someone else changed this at the same moment, so your change was not saved. Please try again.', { code: 'conflict' });
    },
    async delete(c, id) {
      const r = await call('DELETE', coll(c) + '&id=eq.' + enc(String(id)) + '&select=id', { prefer: 'return=representation' });
      return r.length > 0;
    },
    async clearAll() { await call('DELETE', 'id=not.is.null', { prefer: 'return=minimal' }); }
  };
}

module.exports = { createSupabaseStore };
