"""Home and sign-in page (phase 4): no redirect after sign-in leaves the site, the strict security
policy produces no console violations on any page, the tablet sign-in still works, and keyboard focus
is visible on every link, tab and button."""
from urllib.parse import quote
import pytest
from playwright.sync_api import sync_playwright
from conftest import PW, TABLET_PW


@pytest.fixture(scope='module')
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        yield b
        b.close()


@pytest.mark.parametrize('nxt,want', [('//evil.example/', '/admin'), ('https://evil.example', '/admin'), ('/admin@evil.example', '/admin'), ('/\\evil.example', '/admin'),
                                      ('javascript:alert(1)', '/admin'), ('/admin#x/../../y', '/admin'), ('/teacher%2F..%2F..', '/admin'), ('/admin#children', '/admin#children')])
def test_next_never_leaves_the_site(browser, srv, nxt, want):
    ctx = browser.new_context(); pg = ctx.new_page()
    pg.goto(srv.base + '/login?next=' + quote(nxt, safe=''))
    pg.fill('#email', PW['owner'][0]); pg.fill('#password', PW['owner'][1]); pg.click('#staffForm [type=submit]')
    pg.wait_for_url('**/admin**'); pg.wait_for_timeout(200)
    assert pg.url == srv.base + want
    ctx.close()


def test_teacher_is_not_sent_to_the_admin_panel_by_next(browser, srv):
    ctx = browser.new_context(); pg = ctx.new_page()
    pg.goto(srv.base + '/login?next=/admin%23staff')
    pg.fill('#email', PW['teacher'][0]); pg.fill('#password', PW['teacher'][1]); pg.click('#staffForm [type=submit]')
    pg.wait_for_url('**/teacher'); ctx.close()


def test_no_security_policy_violations_and_tablet_sign_in_works(browser, srv):
    ctx = browser.new_context(); pg = ctx.new_page(); bad = []
    pg.on('console', lambda m: bad.append(m.text) if 'Content Security Policy' in m.text or 'Refused to' in m.text else None)
    pg.on('pageerror', lambda e: bad.append(str(e)))
    for path in ['/', '/login', '/login.html', '/setup', '/index.html']:
        pg.goto(srv.base + path); pg.wait_for_load_state('networkidle')
    assert pg.url.endswith('/index.html') and bad == []
    pg.goto(srv.base + '/login'); pg.click('#tab-device'); pg.fill('#username', 'rh-toddler-1'); pg.fill('#devpass', TABLET_PW)
    pg.click('#deviceForm [type=submit]'); pg.wait_for_url('**/teacher'); pg.wait_for_load_state('networkidle')
    pg.goto(srv.base + '/admin#dashboard'); pg.wait_for_load_state('networkidle')
    assert '/teacher' in pg.url, 'a tablet is sent back to its panel'
    assert bad == []
    ctx.close()


FOCUS = """() => { const el = document.activeElement; if (!el || el === document.body) return null; const cs = getComputedStyle(el);
  return { tag: el.tagName, id: el.id, ok: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none') }; }"""


@pytest.mark.parametrize('w', [390, 1440])
def test_keyboard_focus_is_visible_on_the_home_page(browser, srv, w):
    pg = browser.new_context(viewport={'width': w, 'height': 900}).new_page()
    pg.goto(srv.base + '/'); pg.wait_for_load_state('networkidle')
    missing, seen = set(), 0
    for _ in range(30):
        pg.keyboard.press('Tab')
        f = pg.evaluate(FOCUS)
        if f:
            seen += 1
            if not f['ok']:
                missing.add('%s#%s' % (f['tag'], f['id']))
    assert seen >= 8 and missing == set()
    pg.context.close()
