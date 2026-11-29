"""Two browsers on two app servers sharing the mock Supabase database: changes made through one
server appear on the other after a refresh; a refresh never wipes what someone is typing; an edit
made after someone else saved shows the 'someone else changed this' message and keeps the typing."""
from datetime import datetime
import pytest
from playwright.sync_api import sync_playwright
from conftest import TZ, START
from hosted import Hosted, TOKEN, OWNER

SUP = ('sup.sync@hosted.example.test', 'Hosted-sup-password-2')


@pytest.fixture(scope='module')
def h():
    x = Hosted(servers=2)
    o = x.setup_owner()
    assert o.post('/api/setup/demo', {'action': 'load'}).status == 200
    temp = o.post('/api/users', {'name': 'Sync Supervisor', 'email': SUP[0], 'role': 'admin', 'locationIds': ['rh']}).json['temporaryPassword']
    s = x.client(1)
    s.post('/api/auth/login', {'email': SUP[0], 'password': temp})
    assert s.post('/api/auth/password', {'currentPassword': temp, 'newPassword': SUP[1]}).status == 200
    x.api_owner, x.api_sup = o, s
    yield x
    x.stop()


@pytest.fixture(scope='module')
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        yield b
        b.close()


def open_admin(browser, base, email, pw):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='America/Toronto')
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.clock.install(time=datetime.strptime(START, '%Y-%m-%d %H:%M').replace(tzinfo=TZ))
    pg.goto(base + '/login'); pg.fill('#email', email); pg.fill('#password', pw); pg.click('#staffForm [type=submit]')
    pg.wait_for_url('**/admin**'); pg.wait_for_load_state('networkidle')
    pg.evaluate("localStorage.setItem('na-admin-loc', 'rh')")
    return ctx, pg, errors


def tick(pg, seconds=20):
    pg.clock.run_for(seconds * 1000); pg.wait_for_timeout(600); pg.wait_for_load_state('networkidle')


def test_a_change_on_one_server_shows_on_the_other(h, browser):
    ctx, pg, errors = open_admin(browser, h.bases[1], *SUP)
    pg.goto(h.bases[1] + '/admin#attendance'); pg.wait_for_load_state('networkidle')
    kid = [c for c in h.api_owner.get('/api/children?location=rh&room=rh-t1').json][0]
    assert h.api_owner.post('/api/attendance/check-in', {'childIds': [kid['id']], 'time': '08:15'}).json['ok']
    tick(pg)
    assert '8:15' in pg.inner_text('#view')
    assert errors == []
    ctx.close()


def test_refresh_never_wipes_typing_in_a_filter_or_a_form(h, browser):
    ctx, pg, errors = open_admin(browser, h.bases[0], *OWNER)
    pg.goto(h.bases[0] + '/admin#children'); pg.wait_for_load_state('networkidle')
    pg.fill('#q', 'Demo-0'); pg.focus('#q')
    h.api_sup.post('/api/children', {'locationId': 'rh', 'firstName': 'Arrived', 'lastName': 'Meanwhile', 'dateOfBirth': '2024-06-01'})
    tick(pg)
    assert pg.input_value('#q') == 'Demo-0' and pg.evaluate("document.activeElement.id") == 'q'
    kid = h.api_owner.get('/api/children?location=rh&room=rh-t2').json[0]
    pg.fill('#q', ''); pg.wait_for_timeout(600)
    pg.locator('[data-child="%s"]' % kid['id']).click(); pg.wait_for_selector('dialog#modal[open]')
    pg.click('dialog#modal [data-edit]'); pg.wait_for_timeout(300)
    notes = pg.locator('dialog#modal textarea').first
    notes.fill('typed by the owner, not saved yet')
    # meanwhile a supervisor on the other server saves the same child
    cur = h.api_sup.get('/api/children/' + kid['id']).json
    assert h.api_sup.patch('/api/children/' + kid['id'], {'notes': 'saved by the supervisor', 'rev': cur.get('rev', 0)}).status == 200
    tick(pg)
    assert notes.input_value() == 'typed by the owner, not saved yet', 'refresh did not touch the open form'
    pg.click('dialog#modal [type=submit]'); pg.wait_for_timeout(800)
    err = pg.inner_text('dialog#modal .form-error')
    assert 'Someone else changed' in err
    assert notes.input_value() == 'typed by the owner, not saved yet', 'the typing is still there to copy'
    assert h.api_sup.get('/api/children/' + kid['id']).json['notes'] == 'saved by the supervisor'
    assert errors == []
    ctx.close()
