/* First-run setup page: create the owner with the SETUP_TOKEN code, then optionally load fake
   demo children and rooms for testing. Shown only while the site has no owner, or to the owner. */
import { api } from './shared/api.js';

const $ = id => document.getElementById(id);
const msg = m => { $('msg').textContent = m || ''; $('msg').hidden = !m; };
const ok = m => { $('ok').textContent = m || ''; };
const show = which => { ['ownerForm', 'demoStep', 'doneStep'].forEach(id => { $(id).hidden = id !== which; }); $('loading').hidden = true; };

async function busy(btn, fn) {
  msg(''); ok(''); btn.disabled = true;
  try { await fn(); } catch (e) { msg(e.message); } finally { btn.disabled = false; }
}

$('ownerForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (!f.checkValidity()) { msg('Fill in every field. The password needs at least 10 characters.'); f.querySelector(':invalid').focus(); return; }
  if ($('pw').value !== $('pw2').value) { msg('The two passwords do not match.'); $('pw2').focus(); return; }
  busy(f.querySelector('[type=submit]'), async () => {
    await api.post('/api/setup', { token: $('token').value, name: $('name').value, email: $('email').value, password: $('pw').value });
    show('demoStep'); ok('Owner account created. You are signed in.');
    $('loadDemo').focus();
  });
});

$('loadDemo').addEventListener('click', e => busy(e.target, async () => {
  const r = await api.post('/api/setup/demo', { action: 'load' });
  ok('Loaded ' + r.children + ' fake children in ' + r.rooms + ' rooms.');
}));
$('removeDemo').addEventListener('click', e => busy(e.target, async () => {
  if (!confirm('Remove every demo child, with their attendance and entries? Rooms and staff stay.')) return;
  const r = await api.post('/api/setup/demo', { action: 'remove' });
  ok('Removed ' + r.children + ' demo children.');
}));

(async () => {
  let me = null;
  try { me = await api.get('/api/auth/me'); } catch (e) { msg(e.message); }
  if (!me) return;
  if (!me.signedIn && me.setupNeeded) { show('ownerForm'); $('token').focus(); }
  else if (me.signedIn && me.role === 'owner') show('demoStep');
  else show('doneStep');
})();
