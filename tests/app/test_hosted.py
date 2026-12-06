"""The hosted set-up (Vercel + Supabase) on this machine: the mock Supabase REST API and two app
servers sharing it. First-run /setup, demo data load and remove, the sign-in and PIN limits
(counted in the database, shared by both servers), client addresses on Vercel, and the published
demo passwords being refused."""
import threading
import pytest
from hosted import Hosted, TOKEN, OWNER


@pytest.fixture(scope='module')
def h():
    x = Hosted(servers=2)
    yield x
    x.stop()


def parallel(fns):
    out = [None] * len(fns)
    def run(i):
        out[i] = fns[i]()
    th = [threading.Thread(target=run, args=(i,)) for i in range(len(fns))]
    [t.start() for t in th]; [t.join() for t in th]
    return out


def test_1_new_site_asks_for_setup_and_refuses_bad_tokens_and_demo_passwords(h):
    c = h.client(ip='198.51.100.1')
    assert c.get('/api/auth/me').json == {'signedIn': False, 'setupNeeded': True}
    r = c.post('/api/setup', {'token': TOKEN, 'name': 'X', 'email': 'x@example.test', 'password': 'Owner-demo-2026'})
    assert r.status == 400 and 'published' in r.json['error']
    for wrong in ['', 'x', TOKEN[:-1], TOKEN + 'x', TOKEN.upper(), ' ' + TOKEN, 'é' * 40]:
        r = c.post('/api/setup', {'token': wrong or ' ', 'name': 'X', 'email': 'x@example.test', 'password': 'Long-enough-pass-1'})
        assert r.status in (400, 403, 429), (wrong, r.status)
    assert not [u for u in h.rows('users')], 'nothing was created'


def test_2_setup_token_guesses_are_limited_per_address_even_in_parallel(h):
    c = h.client(ip='198.51.100.2')
    rs = parallel([lambda i=i: c.post('/api/setup', {'token': 'guess-number-%02d-xxxxxx' % i, 'name': 'X', 'email': 'x@example.test', 'password': 'Long-enough-pass-1'}) for i in range(20)])
    codes = [r.status for r in rs]
    assert codes.count(403) <= 6 and codes.count(429) >= 14, codes
    # the right code from that address is refused while it waits; another address may still set up later
    assert c.post('/api/setup', {'token': TOKEN, 'name': 'X', 'email': 'x@example.test', 'password': 'Long-enough-pass-1'}).status == 429


def test_3_two_people_setting_up_at_once_make_one_owner(h):
    fns = [lambda i=i: h.client(i % 2, ip='198.51.100.%d' % (20 + i)).post('/api/setup', {'token': TOKEN, 'name': 'Owner %d' % i, 'email': 'owner%d@hosted.example.test' % i, 'password': 'Long-enough-pass-%d' % i}) for i in range(10)]
    codes = sorted(r.status for r in parallel(fns))
    assert codes.count(200) + codes.count(201) == 1 and codes.count(409) == 9, codes
    owners = [r for r in h.rows('users') if r['data']['role'] == 'owner']
    assert len(owners) == 1 and len(h.rows('locations')) == 2
    h.owner_email = owners[0]['data']['email']
    h.owner_pw = 'Long-enough-pass-' + h.owner_email.split('owner')[1].split('@')[0]


def test_4_setup_is_closed_once_an_owner_exists(h):
    c = h.client(1, ip='198.51.100.77')
    r = c.post('/api/setup', {'token': TOKEN, 'name': 'Late', 'email': 'late@example.test', 'password': 'Long-enough-pass-9'})
    assert r.status == 409 and r.json['details']['code'] == 'already_set_up'
    assert c.get('/api/auth/me').json['setupNeeded'] is False
    assert len([r for r in h.rows('users') if r['data']['role'] == 'owner']) == 1


def owner(h, server=0, ip='198.51.100.200'):
    return h.login(h.owner_email, h.owner_pw, server, ip)


def test_5_published_demo_passwords_are_refused_for_new_accounts_and_sign_in(h):
    o = owner(h)
    r = o.post('/api/users', {'name': 'Sup', 'email': 'sup.rh@hosted.example.test', 'role': 'admin', 'locationIds': ['rh'], 'password': 'Super-demo-2026'})
    assert r.status == 400
    r = o.post('/api/users', {'name': 'Sup', 'email': 'sup.rh@hosted.example.test', 'role': 'admin', 'locationIds': ['rh']})
    assert r.status == 201
    h.sup_temp = r.json['temporaryPassword']
    s = h.client(1, ip='198.51.100.201')
    assert s.post('/api/auth/login', {'email': 'sup.rh@hosted.example.test', 'password': h.sup_temp}).status == 200
    assert s.post('/api/auth/password', {'currentPassword': h.sup_temp, 'newPassword': 'Super-demo-2026'}).status == 400
    assert s.post('/api/auth/password', {'currentPassword': h.sup_temp, 'newPassword': 'Hosted-sup-password-1'}).status == 200


def test_6_only_the_owner_loads_or_removes_demo_data(h):
    s = h.login('sup.rh@hosted.example.test', 'Hosted-sup-password-1', 1, '198.51.100.202')
    assert s.post('/api/setup/demo', {'action': 'load'}).status == 403
    assert h.client().post('/api/setup/demo', {'action': 'load'}).status == 401
    o = owner(h)
    r = o.post('/api/setup/demo', {'action': 'load'})
    assert r.status == 200 and r.json['children'] > 100
    assert o.post('/api/setup/demo', {'action': 'load'}).status == 409


def test_7_REGRESSION_removing_demo_data_never_touches_real_records(h):
    """Removing demo children deleted a contact that was also linked to a real child."""
    o = owner(h)
    demo_kid = [c['id'] for c in o.get('/api/children?location=rh&room=rh-t1').json][0]
    real = o.post('/api/children', {'locationId': 'rh', 'firstName': 'Real', 'lastName': 'Child', 'dateOfBirth': '2024-06-01', 'enrollment': {'roomId': 'rh-t1', 'startDate': '2026-11-01'}}).json
    shared = o.post('/api/contacts', {'childIds': [demo_kid, real['id']], 'firstName': 'Shared', 'lastName': 'Parent', 'isGuardian': True}).json
    own = o.post('/api/contacts', {'childIds': [real['id']], 'firstName': 'Own', 'lastName': 'Parent'}).json
    assert o.post('/api/attendance/check-in', {'childIds': [real['id'], demo_kid]}).json['ok']
    e = o.post('/api/entries', {'childIds': [real['id']], 'type': 'note', 'data': {'kind': 'general', 'text': 'real note'}}).json[0]
    jpeg = __import__('base64').b64encode(b'\xff\xd8\xff\xe0' + b'\x00' * 600 + b'\xff\xd9').decode()
    for cid in (demo_kid, real['id']):      # phase 3: demo children's photos go with them, real ones stay
        assert o.put('/api/children/%s/photo' % cid, {'data': jpeg}).status == 200
    before_rooms = len(h.rows('rooms'))
    r = o.post('/api/setup/demo', {'action': 'remove'})
    assert r.status == 200
    ids = {x['id'] for x in h.rows()}
    assert {real['id'], own['id'], shared['id'], e['id'], '2026-11-23_' + real['id']} <= ids
    assert [x for x in h.rows('contacts') if x['id'] == shared['id']][0]['data']['childIds'] == [real['id']]
    assert not [x for x in h.rows('children') if x['data'].get('demo')]
    assert demo_kid not in ids and '2026-11-23_' + demo_kid not in ids
    assert [x['id'] for x in h.rows('childPhotos')] == [real['id']]
    assert len(h.rows('rooms')) == before_rooms and [u for u in h.rows('users')]
    # real children now present: demo data cannot be loaded on top of them
    assert o.post('/api/setup/demo', {'action': 'load'}).status == 409


def test_8_client_address_comes_from_vercel_header_and_cannot_be_spoofed(h):
    email = 'nobody-%d@example.test'
    for i in range(31):     # 31 different accounts from one address, each with a different made-up X-Forwarded-For
        h.client(i % 2, ip='192.0.2.99', spoof='10.0.0.%d' % i).post('/api/auth/login', {'email': email % i, 'password': 'whatever-123'})
    r = h.client(0, ip='192.0.2.99', spoof='10.9.9.9').post('/api/auth/login', {'email': h.owner_email, 'password': h.owner_pw})
    assert r.status == 429, 'the address limit applies whatever X-Forwarded-For says'
    assert owner(h, 1, '192.0.2.100').get('/api/auth/me').json['signedIn'] is True, 'other addresses are unaffected'
    keys = [x['data']['key'] for x in h.rows('throttle')]
    assert '192.0.2.99' in keys and not any(k.startswith('10.') for k in keys)


def test_9_REGRESSION_a_burst_of_parallel_guesses_gets_only_the_free_attempts(h):
    """The limits were checked before any failure was saved, so 30 guesses sent at once were all checked."""
    target = 'sup.rh@hosted.example.test'
    rs = parallel([lambda i=i: h.client(i % 2, ip='192.0.2.150').post('/api/auth/login', {'email': target, 'password': 'guess-%02d-xxxxxxx' % i}) for i in range(30)])
    codes = [r.status for r in rs]
    assert codes.count(401) <= 5 and codes.count(429) >= 25, codes


def test_10_counters_are_shared_by_both_servers_and_waits_grow(h):
    ip, target = '192.0.2.160', 'sup.rh@hosted.example.test'
    codes = [h.client(i % 2, ip=ip).post('/api/auth/login', {'email': target, 'password': 'wrong-%d-xxxxxxxx' % i}).status for i in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429
    h.advance(1.1)
    assert h.client(1, ip=ip).post('/api/auth/login', {'email': target, 'password': 'wrong-again-xxxxx'}).status == 401
    r = h.client(0, ip=ip).post('/api/auth/login', {'email': target, 'password': 'Hosted-sup-password-1'})
    assert r.status == 429 and int(r.headers['retry-after']) > 60, 'the second wait is longer'
    h.advance(2.1)
    assert h.client(0, ip=ip).post('/api/auth/login', {'email': target, 'password': 'Hosted-sup-password-1'}).status == 200
    h.set_time('2026-11-23 10:00')


def test_11_REGRESSION_an_attack_on_the_owner_account_does_not_keep_the_owner_out(h):
    """Ten or more failures from anywhere blocked the account for everyone, renewed by every further failure."""
    known = owner(h, 0, '198.51.100.210')            # the owner's usual browser
    for i in range(16):
        h.client(i % 2, ip='203.0.113.%d' % (50 + i)).post('/api/auth/login', {'email': h.owner_email, 'password': 'attack-%02d-xxxxxxx' % i})
    fresh = h.client(1, ip='198.51.100.211').post('/api/auth/login', {'email': h.owner_email, 'password': h.owner_pw})
    assert fresh.status == 429, 'a browser never used before still waits (at most 2 minutes)'
    again = h.client(1, ip='198.51.100.212'); again.cookies = {k: v for k, v in known.cookies.items() if 'known' in k}
    r = again.post('/api/auth/login', {'email': h.owner_email, 'password': h.owner_pw})
    assert r.status == 200, 'the owner signs in from their usual browser, even from a new address'
    assert any(a['subjectId'] == [u for u in h.rows('users') if u['data']['role'] == 'owner'][0]['id'] for a in [x['data'] for x in h.rows('securityAlerts')])


def test_12_pin_guesses_are_limited_across_servers_and_in_parallel(h):
    o = owner(h)
    d = o.post('/api/devices', {'locationId': 'rh', 'username': 'rh-hosted-tab', 'name': 'Tab', 'roomIds': ['rh-t1']}).json
    t = o.post('/api/users', {'name': 'Teacher', 'email': 'teacher@hosted.example.test', 'role': 'teacher', 'locationIds': ['rh'], 'roomIds': ['rh-t1']}).json
    assert o.put('/api/users/%s/pin' % t['user']['id'], {'pin': '5831'}).status == 200
    a = h.client(0, ip='192.0.2.170'); assert a.post('/api/auth/device-login', {'username': 'rh-hosted-tab', 'password': d['password']}).status == 200
    b = h.client(1, ip='192.0.2.170'); b.cookies = dict(a.cookies)
    rs = parallel([lambda i=i: (a if i % 2 else b).post('/api/auth/pin-unlock', {'userId': t['user']['id'], 'pin': '%04d' % (6000 + i)}) for i in range(30)])
    codes = [r.status for r in rs]
    assert codes.count(401) <= 5 and codes.count(429) >= 25, codes
    assert a.post('/api/auth/pin-unlock', {'userId': t['user']['id'], 'pin': '5831'}).status == 429, 'locked on both servers'


def test_13_stale_edit_from_another_server_is_refused(h):
    o1, o2 = owner(h, 0), owner(h, 1, '198.51.100.230')
    kid = [c for c in o1.get('/api/children?location=rh').json if c['firstName'] == 'Real'][0]
    rev = kid.get('rev', 0)
    assert o2.patch('/api/children/' + kid['id'], {'notes': 'from server B', 'rev': rev}).status == 200
    r = o1.patch('/api/children/' + kid['id'], {'notes': 'from server A', 'rev': rev})
    assert r.status == 409 and r.json['details']['code'] == 'stale'
    assert o1.get('/api/children/' + kid['id']).json['notes'] == 'from server B'


def test_14_parallel_writes_through_both_servers_lose_nothing(h):
    o1, o2 = owner(h, 0), owner(h, 1, '198.51.100.231')
    kid = [c for c in o1.get('/api/children?location=rh').json if c['firstName'] == 'Real'][0]['id']
    nap = o1.post('/api/entries', {'childIds': [kid], 'type': 'nap', 'data': {'start': '12:00'}}).json[0]['id']
    rs = parallel([lambda i=i: (o1 if i % 2 else o2).post('/api/entries/%s/sleep-check' % nap, {'time': '12:%02d' % (10 + i)}) for i in range(24)])
    assert all(r.status == 200 for r in rs), [r.status for r in rs]
    e = [x for x in h.rows('entries') if x['id'] == nap][0]['data']
    assert len(e['checks']) == 24


def test_15_no_server_errors_logged(h):
    for i in range(2):
        assert 'API error' not in h.app_log(i), h.app_log(i)[-2000:]


def run_node(args, env, timeout=10):
    import subprocess, os
    from conftest import APP
    e = dict(os.environ); [e.pop(k, None) for k in ('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SESSION_SECRET', 'SETUP_TOKEN', 'VERCEL', 'NODE_ENV', 'STORAGE', 'DATA_DIR')]
    e.update(env)
    try:
        return subprocess.run(['node'] + [str(APP / a) for a in args], env=e, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as x:
        return x


@pytest.mark.parametrize('env', [{'VERCEL': '1'}, {'NODE_ENV': 'production'}, {'SUPABASE_URL': 'http://127.0.0.1:1', 'SUPABASE_SERVICE_ROLE_KEY': 'k'}], ids=['vercel', 'production', 'supabase'])
def test_seed_with_published_passwords_never_runs_on_a_hosted_site(env, tmp_path):
    r = run_node(['seed.js', '--reset'], dict(env, DATA_DIR=str(tmp_path)))
    assert r.returncode != 0 and not list(tmp_path.glob('users.json'))


@pytest.mark.parametrize('env,why', [({'NODE_ENV': 'production', 'SESSION_SECRET': 'x' * 64}, 'database'), ({'VERCEL': '1', 'SUPABASE_URL': 'http://127.0.0.1:1', 'SUPABASE_SERVICE_ROLE_KEY': 'k'}, 'SESSION_SECRET'),
                                     ({'VERCEL': '1', 'SUPABASE_URL': 'http://127.0.0.1:1', 'SUPABASE_SERVICE_ROLE_KEY': 'k', 'SESSION_SECRET': 'short'}, '32')], ids=['no-database', 'no-secret', 'short-secret'])
def test_hosted_server_refuses_to_start_misconfigured(env, why, tmp_path):
    r = run_node(['server.js'], dict(env, PORT='0', DATA_DIR=str(tmp_path)), timeout=6)
    assert getattr(r, 'returncode', None) not in (None, 0), 'it started'
    assert why in (r.stdout + r.stderr)


def test_setup_is_off_without_a_long_enough_token():
    x = Hosted(servers=1, env={'SETUP_TOKEN': 'short-token'})
    try:
        r = x.client().post('/api/setup', {'token': 'short-token', 'name': 'X', 'email': 'x@example.test', 'password': 'Long-enough-pass-1'})
        assert r.status == 503 and r.json['details']['code'] == 'setup_disabled'
    finally:
        x.stop()
