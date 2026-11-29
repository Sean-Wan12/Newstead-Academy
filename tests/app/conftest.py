"""Starts the app (app/server.js) on a free port with its own seeded data folder and a
controllable clock. Every module gets a fresh server, so rate limits and data changes do not
leak between test files. All data is the app's own fake demo seed."""
import os, pathlib, socket, subprocess, sys, tempfile, time, shutil
from datetime import datetime
from zoneinfo import ZoneInfo
import pytest

sys.path.insert(0, os.path.dirname(__file__))
from client import Client

ROOT = pathlib.Path(__file__).resolve().parents[2]
APP = pathlib.Path(os.environ.get('NA_APP', ROOT / 'app'))
CLOCK = pathlib.Path(__file__).parent / 'fake_clock.js'
TZ = ZoneInfo('America/Toronto')
START = '2026-11-23 10:00'     # a Monday

PW = {'owner': ('owner@demo.newstead.test', 'Owner-demo-2026'), 'sup_rh': ('super.rh@demo.newstead.test', 'Super-demo-2026'),
      'sup_mk': ('super.mk@demo.newstead.test', 'Super-demo-2026'), 'teacher': ('teacher.rh.t1@demo.newstead.test', 'Teacher-demo-2026'),
      'assistant': ('teacher.rh.t1b@demo.newstead.test', 'Teacher-demo-2026'), 'floater': ('teacher.rh.float@demo.newstead.test', 'Teacher-demo-2026'),
      'teacher_mk': ('teacher.mk.i1@demo.newstead.test', 'Teacher-demo-2026'), 'teacher_p1': ('teacher.rh.p1@demo.newstead.test', 'Teacher-demo-2026')}
TABLET_PW = 'Tablet-demo-2026'

# NA_STORE=supabase runs every app test against the mock Supabase REST API (app/dev/mock-postgrest.js)
# instead of JSON files. The data is the same seed; because a site using Supabase refuses the
# passwords published in the README, the seeded accounts get these test passwords instead.
SUPABASE = os.environ.get('NA_STORE') == 'supabase'
HOSTED_PW = {'Owner-demo-2026': 'Owner-qa-pass-2026x', 'Super-demo-2026': 'Super-qa-pass-2026x', 'Teacher-demo-2026': 'Teacher-qa-pass-2026x', 'Tablet-demo-2026': 'Tablet-qa-pass-2026x'}
if SUPABASE:
    PW = {k: (e, HOSTED_PW[p]) for k, (e, p) in PW.items()}
    TABLET_PW = HOSTED_PW[TABLET_PW]
MOCK_KEY = 'suite-service-key-0123456789'


def ms(s):
    return int(datetime.strptime(s, '%Y-%m-%d %H:%M').replace(tzinfo=TZ).timestamp() * 1000)


class Server:
    def __init__(self, start=START, quiet=False):
        self.dir = tempfile.mkdtemp(prefix='na-app-test-')
        self.clock = os.path.join(self.dir, 'clock')
        self.data = os.path.join(self.dir, 'data')
        self.set_time(start)
        self.env = dict(os.environ, DATA_DIR=self.data, FAKE_CLOCK_FILE=self.clock, HOST='127.0.0.1')
        self.env.pop('NODE_ENV', None)
        args = ['node', '-r', str(CLOCK), str(APP / 'seed.js'), '--reset'] + (['--quiet-day'] if quiet else [])
        subprocess.run(args, env=self.env, check=True, capture_output=True)
        self.mock = None
        if SUPABASE:
            self._to_mock()
        self.start()

    def _to_mock(self):
        """Moves the seeded JSON files into a mock Supabase database and points the server at it"""
        import json, glob
        hashes = json.loads(subprocess.run(['node', '-e', "const {hashSecret}=require(process.argv[1]);Promise.all(JSON.parse(process.argv[2]).map(hashSecret)).then(h=>console.log(JSON.stringify(h)))",
                                            str(APP / 'lib' / 'passwords.js'), json.dumps(list(HOSTED_PW.values()))], capture_output=True, text=True, check=True).stdout)
        by_role = {'owner': hashes[0], 'admin': hashes[1], 'teacher': hashes[2]}
        rows = []
        for f in glob.glob(os.path.join(self.data, '*.json')):
            coll = os.path.basename(f)[:-5]
            with open(f) as fh:
                for rid, rec in json.load(fh).items():
                    if coll == 'users':
                        rec['passwordHash'] = by_role[rec['role']]
                    if coll == 'devices':
                        rec['passwordHash'] = hashes[3]
                    rows.append({'collection': coll, 'id': rid, 'data': rec, 'version': 1, 'updated_at': '2026-11-23T00:00:00Z'})
        mock_file = os.path.join(self.dir, 'mock.json')
        with open(mock_file, 'w') as fh:
            json.dump(rows, fh)
        s = socket.socket(); s.bind(('127.0.0.1', 0)); mport = s.getsockname()[1]; s.close()
        self.mock_log = open(os.path.join(self.dir, 'mock.log'), 'w')
        self.mock = subprocess.Popen(['node', str(APP / 'dev' / 'mock-postgrest.js'), '--port', str(mport), '--key', MOCK_KEY, '--file', mock_file], stdout=self.mock_log, stderr=subprocess.STDOUT)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', mport), timeout=0.2).close(); break
            except OSError:
                time.sleep(0.05)
        self.env.update(SUPABASE_URL='http://127.0.0.1:%d' % mport, SUPABASE_SERVICE_ROLE_KEY=MOCK_KEY, SESSION_SECRET='s' * 64)
        shutil.rmtree(self.data, ignore_errors=True)

    def set_time(self, s):
        """Move the server's clock to s ('YYYY-MM-DD HH:MM', Toronto)"""
        with open(self.clock, 'w') as f:
            f.write(str(ms(s) - int(time.time() * 1000)))
        time.sleep(0.05)

    def advance(self, minutes):
        with open(self.clock) as f:
            off = int(f.read())
        with open(self.clock, 'w') as f:
            f.write(str(off + int(minutes * 60000)))
        time.sleep(0.05)

    def start(self):
        if not getattr(self, 'port', None):
            s = socket.socket(); s.bind(('127.0.0.1', 0)); self.port = s.getsockname()[1]; s.close()
        self.env['PORT'] = str(self.port)
        self.log = open(os.path.join(self.dir, 'server.log'), 'w')
        self.proc = subprocess.Popen(['node', '-r', str(CLOCK), str(APP / 'server.js')], env=self.env, stdout=self.log, stderr=subprocess.STDOUT)
        self.base = 'http://127.0.0.1:%d' % self.port
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', self.port), timeout=0.2).close(); return
            except OSError:
                time.sleep(0.05)
        raise RuntimeError('server did not start')

    def stop(self, sig=None):
        if self.proc and self.proc.poll() is None:
            if sig:
                self.proc.send_signal(sig)
            else:
                self.proc.terminate()
            try:
                self.proc.wait(5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
        self.log.close()

    def restart(self):
        self.stop(); self.start()

    def server_log(self):
        with open(os.path.join(self.dir, 'server.log')) as f:
            return f.read()

    def cleanup(self):
        self.stop()
        if self.mock and self.mock.poll() is None:
            self.mock.terminate(); self.mock.wait(5); self.mock_log.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    # --- signing in ---
    def client(self, **kw):
        return Client(self.base, **kw)

    def user(self, who):
        c = self.client(); email, pw = PW[who]
        r = c.post('/api/auth/login', {'email': email, 'password': pw})
        assert r.status == 200, (who, r)
        return c

    def tablet(self, username='rh-toddler-1', pin_user=None, pin=None):
        c = self.client()
        r = c.post('/api/auth/device-login', {'username': username, 'password': TABLET_PW})
        assert r.status == 200, r
        if pin_user:
            r = c.post('/api/auth/pin-unlock', {'userId': pin_user, 'pin': pin})
            assert r.status == 200, r
        return c


@pytest.fixture(scope='module')
def srv():
    s = Server()
    yield s
    s.cleanup()


@pytest.fixture(scope='module')
def ids(srv):
    """Ids from the seed: children by room, other records"""
    o = srv.user('owner')
    kids = {}
    for loc in ('rh', 'mk'):
        for c in o.get('/api/children?location=%s&status=active' % loc).json:
            if c['roomId']:
                kids.setdefault(c['roomId'], []).append(c['id'])
    return {'kids': kids}
