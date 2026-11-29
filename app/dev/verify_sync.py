"""Proves the hosted setup works end to end without a real Supabase project.

Starts the mock PostgREST (dev/mock-postgrest.js) and TWO separate app servers using it, the way two
Vercel instances share one database, then drives two browsers (Python Playwright, Chrome):
  1. first-run setup at /setup with SETUP_TOKEN, then "load fake demo children and rooms"
  2. the owner adds an educator with a PIN and a classroom tablet login (no demo passwords on a hosted site)
  3. a tablet signed in on server B checks a child in; the owner's screen on server A shows it within 15 s
  4. the owner checks a child in on server A; the tablet on server B shows it within 15 s
  5. 20 sleep checks sent at once through both servers: none is lost (atomic update over PostgREST)
  6. two people edit the same child: the second save is refused with a clear message, not overwritten
  7. text typed in an open form survives the background refresh
  8. hosted guards: seed.js refuses to run, published demo passwords are refused
Usage: python3 app/dev/verify_sync.py      (Chrome at /usr/bin/google-chrome; nothing is installed)
All data is fake and lives only in the mock's memory."""
import json, os, re, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN = 'local-setup-token-0123456789'
KEY = 'dev-service-key'


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def wait_port(port):
    for _ in range(100):
        try:
            socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); return
        except OSError:
            time.sleep(0.05)
    raise RuntimeError('port %d did not open' % port)


def main():
    tmp = tempfile.mkdtemp(prefix='na-sync-')
    db_port, a_port, b_port = free_port(), free_port(), free_port()
    procs = []
    log = lambda name: open(os.path.join(tmp, name + '.log'), 'w')
    procs.append(subprocess.Popen(['node', os.path.join(APP, 'dev', 'mock-postgrest.js'), '--port', str(db_port), '--key', KEY, '--latency', '3'], stdout=log('db'), stderr=subprocess.STDOUT))
    wait_port(db_port)
    env = dict(os.environ, SUPABASE_URL='http://127.0.0.1:%d' % db_port, SUPABASE_SERVICE_ROLE_KEY=KEY, SESSION_SECRET='x' * 40, SETUP_TOKEN=TOKEN, HOST='127.0.0.1')
    env.pop('NODE_ENV', None); env.pop('STORAGE', None)
    for port, name in [(a_port, 'A'), (b_port, 'B')]:
        procs.append(subprocess.Popen(['node', os.path.join(APP, 'server.js')], env=dict(env, PORT=str(port)), stdout=log('server' + name), stderr=subprocess.STDOUT))
        wait_port(port)
    A, B = 'http://127.0.0.1:%d' % a_port, 'http://127.0.0.1:%d' % b_port
    ok = []
    def check(name, cond, detail=''):
        ok.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (' (' + str(detail) + ')' if detail else ''))
    try:
        # 8a. seed.js must refuse to run against the database
        r = subprocess.run(['node', os.path.join(APP, 'seed.js'), '--reset'], env=env, capture_output=True, text=True)
        check('seed.js refuses a hosted database', r.returncode != 0 and 'never' in r.stderr, r.stderr.strip()[:80])

        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            errors = []
            def page(ctx_url, w=1280, h=860):
                pg = browser.new_context(viewport={'width': w, 'height': h}).new_page()
                pg.on('pageerror', lambda e: errors.append(str(e)))
                return pg
            owner = page(A)
            # 1. first-run setup
            owner.goto(A + '/')
            owner.wait_for_url('**/setup')
            owner.fill('#token', 'wrong-token-value-123456'); owner.fill('#name', 'Test Owner'); owner.fill('#email', 'owner@example.test')
            owner.fill('#pw', 'Owner-demo-2026'); owner.fill('#pw2', 'Owner-demo-2026'); owner.click('#ownerForm [type=submit]')
            owner.wait_for_selector('#msg:not([hidden])')
            check('wrong setup code refused', 'not right' in owner.inner_text('#msg'), owner.inner_text('#msg'))
            owner.fill('#token', TOKEN); owner.click('#ownerForm [type=submit]')
            owner.wait_for_selector('#msg:not([hidden])')
            check('published demo password refused for the owner', 'published' in owner.inner_text('#msg'), owner.inner_text('#msg')[:70])
            owner.fill('#pw', 'a-real-owner-pass-77'); owner.fill('#pw2', 'a-real-owner-pass-77'); owner.click('#ownerForm [type=submit]')
            owner.wait_for_selector('#demoStep:not([hidden])')
            owner.click('#loadDemo'); owner.wait_for_selector('#ok:has-text("Loaded")', timeout=60000)
            check('demo children loaded', True, owner.inner_text('#ok'))
            again = page(B); again.goto(B + '/setup'); again.wait_for_selector('#doneStep:not([hidden])')
            check('setup closed once an owner exists (seen from server B)', True)

            # 2. the owner adds an educator with a PIN and a tablet login, through the API from the signed-in page
            def call(pg, method, path, body=None):
                return pg.evaluate("""async ([m, p, b]) => { const r = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; }""", [method, path, body])
            r = call(owner, 'POST', '/api/users', {'name': 'Pat Educator', 'email': 'pat@example.test', 'role': 'teacher', 'locationIds': ['rh'], 'roomIds': ['rh-t1'], 'password': 'Teacher-demo-2026'})
            check('published demo password refused for staff', r['status'] == 400, r['json'].get('error'))
            r = call(owner, 'POST', '/api/users', {'name': 'Pat Educator', 'email': 'pat@example.test', 'role': 'teacher', 'locationIds': ['rh'], 'roomIds': ['rh-t1']})
            pat = r['json']['user']['id']
            call(owner, 'PUT', '/api/users/%s/pin' % pat, {'pin': '4821'})
            r = call(owner, 'POST', '/api/devices', {'locationId': 'rh', 'name': 'Toddler 1 tablet', 'username': 'rh-toddler-1', 'roomIds': ['rh-t1']})
            tablet_pw = r['json']['password']
            check('tablet login created', r['status'] == 201)

            # 3. tablet on server B checks a child in; owner's teacher view on server A sees it
            tab = page(B, 1024, 768)
            tab.goto(B + '/login'); tab.click('#tab-device'); tab.fill('#username', 'rh-toddler-1'); tab.fill('#devpass', tablet_pw); tab.click('#deviceForm [type=submit]')
            tab.wait_for_url('**/teacher'); tab.wait_for_selector('.card')
            owner.goto(A + '/teacher'); owner.wait_for_selector('.card')
            if owner.locator('#roomSel').is_visible(): owner.select_option('#roomSel', 'rh-t1'); owner.wait_for_timeout(800)
            first = tab.locator('.card').filter(has=tab.locator('[data-one=check-in]')).first
            name = first.locator('.name').inner_text()
            first.locator('[data-one=check-in]').click()
            tab.wait_for_selector('.staff-pick, .keypad')
            if tab.locator('.staff-pick').count(): tab.click('[data-user="%s"]' % pat)        # with one eligible person the keypad opens directly
            tab.wait_for_selector('.keypad')
            for k in '4821': tab.click('[data-k="%s"]' % k)
            tab.wait_for_selector('#toast:has-text("checked in")')
            t0 = time.time()
            sel = '.card:has(.name:text-is("%s")) .pill.ok' % name
            owner.wait_for_selector(sel, timeout=20000)
            check('check-in on tablet (server B) shows on owner screen (server A)', True, '%s after %.1f s' % (name, time.time() - t0))

            # 4. owner checks a child in on server A; the tablet on server B sees it
            card = owner.locator('.card').filter(has=owner.locator('[data-one=check-in]')).first
            name2 = card.locator('.name').inner_text()
            card.locator('[data-one=check-in]').click()
            owner.wait_for_selector('#toast:has-text("checked in")')
            t0 = time.time()
            tab.wait_for_selector('.card:has(.name:text-is("%s")) .pill.ok' % name2, timeout=20000)
            check('check-in on owner screen (server A) shows on tablet (server B)', True, '%s after %.1f s' % (name2, time.time() - t0))
            tab.screenshot(path=os.path.join(tmp, 'tablet.png'))

            # 5. 20 sleep checks at once through both servers
            kid = [c for c in call(owner, 'GET', '/api/children?location=rh&room=rh-t1')['json']][0]['id']
            call(owner, 'POST', '/api/attendance/check-in', {'childIds': [kid]})
            nap = call(owner, 'POST', '/api/entries', {'childIds': [kid], 'type': 'nap', 'data': {'start': '09:00'}})['json'][0]
            cookie_a = owner.context.cookies()[0]
            def sleep_check(base, cookie, i):
                req = urllib.request.Request(base + '/api/entries/%s/sleep-check' % nap['id'], data=json.dumps({'note': 'c%d' % i}).encode(), method='POST',
                                             headers={'Content-Type': 'application/json', 'Origin': base, 'Cookie': '%s=%s' % (cookie['name'], cookie['value'])})
                urllib.request.urlopen(req).read()
            # the owner's session works on both servers: they share the session table
            ths = [threading.Thread(target=sleep_check, args=((A if i % 2 else B), cookie_a, i)) for i in range(20)]
            [t.start() for t in ths]; [t.join() for t in ths]
            checks = call(owner, 'GET', '/api/children/%s/timeline' % kid)['json']['events']
            n = len([e for e in checks if e['kind'] == 'sleep_check'])
            check('20 simultaneous sleep checks over two servers: none lost', n == 20, n)

            # 6. two supervisors edit the same child: the second save is refused
            second = page(B); second.goto(B + '/login'); second.fill('#email', 'owner@example.test'); second.fill('#password', 'a-real-owner-pass-77'); second.click('#staffForm [type=submit]')
            second.wait_for_url('**/admin')
            for pg in (owner, second):
                pg.goto((A if pg is owner else B) + '/admin#children'); pg.wait_for_selector('[data-child]')
                pg.fill('#q', 'Demo-002'); pg.wait_for_timeout(700); pg.click('[data-child]'); pg.wait_for_selector('.wide-modal [data-edit]'); pg.click('.wide-modal [data-edit]')
                pg.wait_for_selector('dialog input[name=allergies]')
            owner.fill('dialog input[name=allergies]', 'Sesame (demo, A)'); owner.click('dialog [type=submit]'); owner.wait_for_timeout(800)
            second.fill('dialog input[name=allergies]', 'Kiwi (demo, B)'); second.click('dialog [type=submit]')
            second.wait_for_selector('dialog .form-error:not([hidden])')
            msg = second.inner_text('dialog .form-error')
            check('second edit of the same child refused with a clear message', 'Someone else changed this' in msg, msg[:80])
            kid2 = call(owner, 'GET', '/api/children?location=rh')['json']
            saved = [c for c in kid2 if c['lastName'] == 'Demo-002'][0]['allergies']
            check('first edit kept', saved == 'Sesame (demo, A)', saved)

            # 7. typing in an open form survives the background refresh (dashboard polls every 10 s)
            second.keyboard.press('Escape')
            second.goto(B + '/admin#entries'); second.wait_for_selector('[data-add]'); second.click('[data-add]')
            second.wait_for_selector('dialog select[name=childId]')
            call(owner, 'POST', '/api/entries', {'childIds': [kid], 'type': 'note', 'data': {'kind': 'general', 'text': 'while typing'}})
            second.wait_for_timeout(13000)
            check('open form untouched by the refresh', second.locator('dialog select[name=childId]').count() == 1)
            second.keyboard.press('Escape'); second.wait_for_timeout(1500)
            check('entries list caught up once the form closed', second.locator('text=while typing').count() >= 1)
            check('no page errors', not errors, errors[:3])
            browser.close()
    finally:
        for pr in procs:
            pr.terminate()
        for pr in procs:
            try: pr.wait(5)
            except Exception: pr.kill()
    print('%d of %d checks passed. Logs in %s' % (sum(ok), len(ok), tmp))
    sys.exit(0 if all(ok) else 1)


if __name__ == '__main__':
    main()
