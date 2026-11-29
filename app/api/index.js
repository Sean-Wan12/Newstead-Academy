/* The one Vercel serverless function. vercel.json rewrites every /api/* request here, and this
   hands it to the same router the dev server uses (api/_router.js). Nothing else in api/ is a
   function: _router.js starts with an underscore, and the handlers live in routes/.
   Two things differ from the dev server and are smoothed over here:
   - after a rewrite the original path may arrive as ?__path=..., so the URL is rebuilt
   - Vercel's Node helpers may have read the body already; if so, it is passed on as raw bytes */
'use strict';
const { handleApi } = require('./_router');

function restoreUrl(req) {
  const u = new URL(req.url, 'http://localhost');
  const p = u.searchParams.get('__path');
  if (p == null) return;
  u.searchParams.delete('__path');
  const qs = u.searchParams.toString();
  req.url = '/api/' + String(p).replace(/^\/+/, '') + (qs ? '?' + qs : '');
}

function keepBody(req) {
  if (!req.readableEnded && !req.complete) return;            // stream not read yet: the router reads it
  let b;
  try { b = req.body; } catch (e) { req._naRawBody = Buffer.from('{not json'); return; }
  if (b == null) req._naRawBody = Buffer.alloc(0);
  else if (Buffer.isBuffer(b)) req._naRawBody = b;
  else if (typeof b === 'string') req._naRawBody = Buffer.from(b, 'utf8');
  else req._naRawBody = Buffer.from(JSON.stringify(b), 'utf8');
}

module.exports = async function handler(req, res) {
  restoreUrl(req);
  keepBody(req);
  await handleApi(req, res);
};
