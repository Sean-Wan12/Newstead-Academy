/* JSON-file storage adapter for local development.
   Each collection is one file in app/.data/<collection>.json holding { id: record }.
   Files are cached in memory, and writes go to a temporary file that is renamed into
   place, one write at a time per collection. Single process only: do not use this
   in production or with more than one server process.

   The storage interface (the Supabase adapter implements the same):
     get(coll, id)              -> record or null
     getMany(coll, ids)         -> [records] for the ids that exist
     list(coll)                 -> [records]
     query(coll, where, filter) -> [records]; where: { field: value } equality (done by the database
                                   on Supabase), filter: optional function applied afterwards.
                                   Passing a function as where still works (it loads the collection).
     put(coll, record)          -> record (insert or replace by record.id)
     insert(coll, record)       -> record, or null if that id already exists (nothing is changed)
     update(coll, id, fn)       -> fn(record) edits a copy of the current record in place and the
                                   result is saved atomically; null if it does not exist. fn may run
                                   more than once on Supabase (a retry after a concurrent change), so
                                   it must only change the record, nothing outside it. If fn throws,
                                   nothing is saved and the error is passed on.
     delete(coll, id)           -> true if something was removed
     clearAll()                 -> removes everything (seed.js only) */
'use strict';
const fs = require('fs');
const path = require('path');

const NAME_RE = /^[a-z][a-zA-Z0-9_-]{0,40}$/;

/* The same matching rule the Supabase adapter uses: every field equal */
const matches = (r, where) => Object.keys(where || {}).every(k => r[k] === where[k]);

function createJsonFileStore(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const cache = new Map();      // collection -> Map(id -> record)
  const queues = new Map();     // collection -> Promise of the last write

  function file(coll) {
    if (!NAME_RE.test(coll)) throw new Error('Bad collection name: ' + coll);
    return path.join(dir, coll + '.json');
  }
  function load(coll) {
    if (cache.has(coll)) return cache.get(coll);
    let obj = {};
    try { obj = JSON.parse(fs.readFileSync(file(coll), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const m = new Map(Object.entries(obj));
    cache.set(coll, m);
    return m;
  }
  function persist(coll) {
    const prev = queues.get(coll) || Promise.resolve();
    const next = prev.then(async () => {
      const target = file(coll), tmp = target + '.' + process.pid + '.tmp';
      const data = JSON.stringify(Object.fromEntries(load(coll)), null, 1);
      await fs.promises.writeFile(tmp, data, { mode: 0o600 });
      await fs.promises.rename(tmp, target);
    });
    queues.set(coll, next.catch(() => {}));
    return next;
  }
  const clone = r => (r == null ? null : JSON.parse(JSON.stringify(r)));

  return {
    name: 'json-file',
    async get(coll, id) { return clone(load(coll).get(String(id))); },
    async getMany(coll, ids) { const m = load(coll); return ids.map(id => m.get(String(id))).filter(Boolean).map(clone); },
    async list(coll) { return Array.from(load(coll).values()).map(clone); },
    async query(coll, where, filter) {
      const test = typeof where === 'function' ? where : r => matches(r, where) && (!filter || filter(r));
      return Array.from(load(coll).values()).filter(test).map(clone);
    },
    async put(coll, record) {
      if (!record || !record.id) throw new Error('put() needs a record with an id');
      load(coll).set(String(record.id), clone(record));
      await persist(coll);
      return clone(record);
    },
    async insert(coll, record) {
      if (!record || !record.id) throw new Error('insert() needs a record with an id');
      const m = load(coll);
      if (m.has(String(record.id))) return null;
      m.set(String(record.id), clone(record));
      await persist(coll);
      return clone(record);
    },
    /* Nothing else runs between the read and the write, so slow work (password hashing) done before
       the call can no longer overwrite a change made meanwhile (for example, deactivating an account). */
    async update(coll, id, fn) {
      const m = load(coll), cur = m.get(String(id));
      if (!cur) return null;
      const next = clone(cur); fn(next);
      m.set(String(id), clone(next));
      await persist(coll);
      return clone(next);
    },
    async delete(coll, id) {
      const had = load(coll).delete(String(id));
      if (had) await persist(coll);
      return had;
    },
    /* Used by seed.js only */
    async clearAll() {
      cache.clear();
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) fs.unlinkSync(path.join(dir, f));
    }
  };
}

module.exports = { createJsonFileStore, matches };
