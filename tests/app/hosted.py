"""The hosted set-up on this machine: the mock Supabase REST API (app/dev/mock-postgrest.js) and one
or more app servers sharing it, the way Vercel instances share one database. Servers run as on
Vercel (VERCEL=1, so client addresses come from x-vercel-forwarded-for) with the test clock."""
import json, os, socket, subprocess, tempfile, time, shutil, pathlib
from conftest import APP, CLOCK, ms, START
from client import Client

KEY = 'test-service-key-0123456789'
TOKEN = 'qa-setup-token-0123456789abcdef'
SECRET = 'a' * 64
OWNER = ('owner@hosted.example.test', 'Hosted-owner-password-1')


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def wait_port(port):
    for _ in range(200):
        try:
            socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); return
        except OSError:
            time.sleep(0.05)
    raise RuntimeError('port %d did not open' % port)


class Hosted:
    def __init__(self, servers=2, start=START, env=None, mock_file=None):
        self.dir = tempfile.mkdtemp(prefix='na-hosted-test-')
        self.clock = os.path.join(self.dir, 'clock'); self.set_time(start)
        self.procs, self.logs = [], []
        self.db_port = free_port()
        args = ['node', str(APP / 'dev' / 'mock-postgrest.js'), '--port', str(self.db_port), '--key', KEY] + (['--file', mock_file] if mock_file else [])
        self._spawn(args, 'mock', dict(os.environ))
        wait_port(self.db_port)
        self.db = 'http://127.0.0.1:%d' % self.db_port
        self.env = dict(os.environ, SUPABASE_URL=self.db, SUPABASE_SERVICE_ROLE_KEY=KEY, SESSION_SECRET=SECRET, SETUP_TOKEN=TOKEN,
                        VERCEL='1', FAKE_CLOCK_FILE=self.clock, HOST='127.0.0.1')
        for k in ('NODE_ENV', 'TRUST_PROXY', 'DATA_DIR', 'STORAGE', 'APP_ORIGIN'):
            self.env.pop(k, None)
        self.env.update(env or {})
        self.ports = []
        for i in range(servers):
            port = free_port(); self.ports.append(port)
            self._spawn(['node', '-r', str(CLOCK), str(APP / 'server.js')], 'app%d' % i, dict(self.env, PORT=str(port)))
        for p in self.ports:
            wait_port(p)
        self.bases = ['http://127.0.0.1:%d' % p for p in self.ports]

    def _spawn(self, args, name, env):
        log = open(os.path.join(self.dir, name + '.log'), 'w'); self.logs.append(log)
        self.procs.append(subprocess.Popen(args, env=env, stdout=log, stderr=subprocess.STDOUT))

    def set_time(self, s):
        with open(self.clock, 'w') as f:
            f.write(str(ms(s) - int(time.time() * 1000)))
        time.sleep(0.05)

    def advance(self, minutes):
        with open(self.clock) as f:
            off = int(f.read())
        with open(self.clock, 'w') as f:
            f.write(str(off + int(minutes * 60000)))
        time.sleep(0.05)

    def client(self, server=0, ip='203.0.113.10', spoof=None):
        h = {'x-vercel-forwarded-for': ip}
        if spoof:
            h['x-forwarded-for'] = spoof
        return Client(self.bases[server], headers=h)

    def login(self, email, password, server=0, ip='203.0.113.10'):
        c = self.client(server, ip)
        r = c.post('/api/auth/login', {'email': email, 'password': password})
        assert r.status == 200, r
        return c

    def setup_owner(self):
        c = self.client()
        r = c.post('/api/setup', {'token': TOKEN, 'name': 'Hosted Owner', 'email': OWNER[0], 'password': OWNER[1]})
        assert r.status in (200, 201), r
        return c

    def rows(self, collection=None):
        """Everything in the mock database, read straight from it"""
        import urllib.request
        q = '?select=collection,id,data,version' + ('&collection=eq.' + collection if collection else '') + '&order=id.asc&limit=100000'
        req = urllib.request.Request(self.db + '/rest/v1/records' + q, headers={'apikey': KEY})
        return json.loads(urllib.request.urlopen(req).read())

    def app_log(self, i=0):
        with open(os.path.join(self.dir, 'app%d.log' % i)) as f:
            return f.read()

    def stop(self):
        for p in self.procs:
            if p.poll() is None:
                p.terminate()
        for p in self.procs:
            try:
                p.wait(5)
            except subprocess.TimeoutExpired:
                p.kill()
        for l in self.logs:
            l.close()
        shutil.rmtree(self.dir, ignore_errors=True)
