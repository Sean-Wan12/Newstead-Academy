/* The home page's sign-in card (/ and /login show the same page): staff email and password, the
   classroom tablet login, a "Parents: coming soon" tab, and the forced password change after a
   temporary password. People already signed in go straight to their panel; a brand-new site
   (no owner yet) goes to /setup. */
import { api, logout } from './shared/api.js';

const $ = id => document.getElementById(id);
const msg = m => { $('msg').textContent = m || ''; $('msg').hidden = !m; };
const TABS = [['staff', 'tab-staff', 'staffForm', 'email'], ['device', 'tab-device', 'deviceForm', 'username'], ['parent', 'tab-parent', 'parentPanel', 'parentPanel']];

/* Only same-site paths are followed after sign-in */
function nextUrl(role) {
  const n = new URLSearchParams(location.search).get('next');
  const home = role === 'owner' || role === 'admin' ? '/admin' : '/teacher';
  if (n && /^\/(admin|teacher)(\.html)?(#[\w/-]*)?$/.test(n)) {
    if ((role === 'teacher' || role === 'device') && n.startsWith('/admin')) return home;
    return n;
  }
  return home;
}

/* focus: move the keyboard to the first field (not on page load, so phones are not scrolled to it) */
function showTab(which, focus) {
  for (const [name, tab, panel] of TABS) {
    const on = name === which;
    $(tab).setAttribute('aria-selected', String(on)); $(tab).tabIndex = on ? 0 : -1; $(panel).hidden = !on;
  }
  $('changeForm').hidden = true;
  msg('');
  if (focus) $(TABS.find(t => t[0] === which)[3]).focus();
  if (which !== 'parent') { try { localStorage.setItem('na-login-tab', which); } catch (e) { /* private mode */ } }
}
function showChange() {
  TABS.forEach(([, , panel]) => { $(panel).hidden = true; });
  document.querySelector('.tabs').hidden = true; $('changeForm').hidden = false; $('cur').focus();
}

async function submitWith(form, fn) {
  msg('');
  if (!form.checkValidity()) { msg('Fill in both fields.'); form.querySelector(':invalid').focus(); return; }
  const btn = form.querySelector('[type=submit]'); btn.disabled = true;
  try { await fn(); } catch (e) { msg(e.message); } finally { btn.disabled = false; }
}

TABS.forEach(([name, tab]) => $(tab).addEventListener('click', () => showTab(name, true)));
document.querySelector('.tabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const i = TABS.findIndex(([, tab]) => $(tab).getAttribute('aria-selected') === 'true');
  const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
  showTab(next[0]); $(next[1]).focus();
});

$('staffForm').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async () => {
  const r = await api.post('/api/auth/login', { email: $('email').value, password: $('password').value });
  if (r.mustChangePassword) { $('cur').value = $('password').value; showChange(); $('np').focus(); return; }
  location.href = nextUrl(r.user.role);
}); });

$('deviceForm').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async () => {
  await api.post('/api/auth/device-login', { username: $('username').value.trim(), password: $('devpass').value });
  location.href = '/teacher';
}); });

$('changeForm').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async () => {
  if ($('np').value !== $('np2').value) throw new Error('The two new passwords do not match.');
  await api.post('/api/auth/password', { currentPassword: $('cur').value, newPassword: $('np').value });
  const me = await api.get('/api/auth/me');
  location.href = nextUrl(me.role);
}); });
$('cancelChange').addEventListener('click', () => logout());

/* Already signed in? Go straight on (unless a password change is due). New site? Set it up. */
(async () => {
  let tab = 'staff';
  try { tab = localStorage.getItem('na-login-tab') || 'staff'; } catch (e) { /* ignore */ }
  showTab(tab === 'device' ? 'device' : 'staff', location.pathname === '/login' || location.hash === '#signin');
  let me = null;
  try { me = await api.get('/api/auth/me'); } catch (e) { /* show the page */ }
  if (me && !me.signedIn && me.setupNeeded) {
    if (location.pathname === '/') { location.replace('/setup'); return; }
    $('setupNote').hidden = false;
  }
  if (me && me.signedIn) {
    if (me.mustChangePassword) return showChange();
    if (new URLSearchParams(location.search).get('change') !== '1') { location.replace(nextUrl(me.role)); return; }
  }
})();
