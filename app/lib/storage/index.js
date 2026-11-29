/* Picks the storage adapter from the environment:
   - SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set: the Supabase database (lib/storage/supabase.js)
   - otherwise, and not in production: JSON files in app/.data (or DATA_DIR) on this machine
   - in production (NODE_ENV=production or on Vercel) with no database configured: refuse to start,
     so a hosted site can never quietly keep children's records in a temporary folder.
   STORAGE=json forces JSON files during local development even when Supabase variables are set. */
'use strict';
const path = require('path');
const { createJsonFileStore } = require('./json-file');
const { createSupabaseStore } = require('./supabase');
const { supabaseConfigured, isProduction } = require('../env');

let store = null;

function getStore() {
  if (store) return store;
  if (process.env.STORAGE === 'json' && !isProduction()) {
    store = createJsonFileStore(process.env.DATA_DIR || path.join(__dirname, '..', '..', '.data'));
  } else if (supabaseConfigured()) {
    store = createSupabaseStore({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY, table: process.env.SUPABASE_TABLE || 'records' });
  } else if (isProduction()) {
    throw new Error('No database is configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see "Deploying" in app/README.md). ' +
      'JSON-file storage is for local development only.');
  } else if (process.env.STORAGE && process.env.STORAGE !== 'json') {
    throw new Error('Unknown STORAGE value: ' + process.env.STORAGE);
  } else {
    store = createJsonFileStore(process.env.DATA_DIR || path.join(__dirname, '..', '..', '.data'));
  }
  return store;
}

/* For tests: use a given store object instead */
function setStore(s) { store = s; }

module.exports = { getStore, setStore };
