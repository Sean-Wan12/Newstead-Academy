"""Colours (phase 4): WCAG AA contrast for every visible text in the app (home and sign-in, setup,
every admin section, dialogs, toasts, the teacher panel and the PIN pad), and no near-black
backgrounds. The hero sits on a gradient, so its text is checked against every colour stop."""
import pathlib, re
import pytest
from playwright.sync_api import sync_playwright
from conftest import PW, TABLET_PW

SCAN = (pathlib.Path(__file__).parents[1] / 'shared' / 'contrast.js').read_text()
ADMIN_VIEWS = ['dashboard', 'children', 'attendance', 'entries', 'rooms', 'forecast', 'staff', 'activity', 'account']


@pytest.fixture(scope='module')
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        yield b
        b.close()


def scan(pg, where):
    pg.wait_for_load_state('networkidle'); pg.wait_for_timeout(300)
    r = pg.evaluate(SCAN)
    assert r['fails'] == [], where
    assert r['dark'] == [], where


@pytest.mark.parametrize('w', [390, 1280])
def test_home_admin_and_dialogs_meet_aa(browser, srv, w):
    pg = browser.new_context(viewport={'width': w, 'height': 900}).new_page()
    pg.goto(srv.base + '/'); scan(pg, 'home')
    for tab in ['#tab-device', '#tab-parent', '#tab-staff']:
        pg.click(tab); scan(pg, 'home ' + tab)
    pg.fill('#email', 'nobody@example.test'); pg.fill('#password', 'wrong-password-1'); pg.click('#staffForm [type=submit]'); pg.wait_for_timeout(500)
    scan(pg, 'sign-in error')
    pg.fill('#email', PW['owner'][0]); pg.fill('#password', PW['owner'][1]); pg.click('#staffForm [type=submit]'); pg.wait_for_url('**/admin**')
    for v in ADMIN_VIEWS:
        pg.goto(srv.base + '/admin#' + v); scan(pg, 'admin #' + v)
    pg.goto(srv.base + '/admin#children'); pg.wait_for_load_state('networkidle')
    pg.locator('[data-child]').first.click(); scan(pg, 'child dialog')
    pg.click('dialog#modal [data-edit]'); scan(pg, 'edit form')
    pg.keyboard.press('Escape')
    pg.evaluate("import('/js/shared/ui.js').then(m => m.toast('Saved'))"); scan(pg, 'toast')
    pg.evaluate("import('/js/shared/ui.js').then(m => m.toast('That did not save', true))"); scan(pg, 'error toast')
    pg.context.close()


def test_teacher_panel_pin_pad_and_setup_meet_aa(browser, srv):
    pg = browser.new_context(viewport={'width': 820, 'height': 1180}).new_page()
    pg.goto(srv.base + '/'); pg.click('#tab-device'); pg.fill('#username', 'rh-toddler-1'); pg.fill('#devpass', TABLET_PW)
    pg.click('#deviceForm [type=submit]'); pg.wait_for_url('**/teacher'); scan(pg, 'teacher panel')
    pg.locator('#cards [data-one="check-in"]').first.click(); scan(pg, 'PIN pad')
    pg.goto(srv.base + '/setup'); scan(pg, 'setup')
    pg.context.close()


def test_hero_text_on_its_gradient_meets_aa(browser, srv):
    pg = browser.new_context(viewport={'width': 1280, 'height': 900}).new_page()
    pg.goto(srv.base + '/')
    stops = pg.evaluate("""() => { const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      return [v('--brand-tint'), v('--bg'), v('--accent-soft')]; }""")
    texts = pg.evaluate("""() => Array.from(document.querySelectorAll('.hero-text *')).filter(e => e.childNodes.length && Array.from(e.childNodes).some(n => n.nodeType === 3 && n.textContent.trim()))
      .map(e => ({ t: e.tagName, color: getComputedStyle(e).color, size: parseFloat(getComputedStyle(e).fontSize), bg: getComputedStyle(e).backgroundColor }))""")
    hexrgb = lambda h: tuple(int(h.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))
    rgb = lambda s: tuple(int(x) for x in re.findall(r'\d+', s)[:3])
    lin = lambda v: (v / 255) / 12.92 if v / 255 <= 0.03928 else ((v / 255 + 0.055) / 1.055) ** 2.4
    lum = lambda c: 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
    ratio = lambda a, b: (max(lum(a), lum(b)) + 0.05) / (min(lum(a), lum(b)) + 0.05)
    assert texts and stops
    for x in texts:
        if 'rgba(0, 0, 0, 0)' not in x['bg']:
            continue                      # has its own background: covered by the page scan
        need = 3 if x['size'] >= 24 else 4.5
        for s in stops:
            assert ratio(rgb(x['color']), hexrgb(s)) >= need, (x['t'], x['color'], s)
    pg.context.close()
