"""The home page (phase 3): / and /login show the same welcoming page with the sign-in card.
Checked at phone, tablet and desktop widths: no sideways scrolling, every picture loads and has alt
text, the three sign-in choices (Parents is "coming soon"), keyboard tabs, signed-in people go straight
to their panel, and an image slot is replaced as soon as the owner adds a real file."""
import os, shutil, socket, subprocess, tempfile, time, urllib.request
import pytest
from playwright.sync_api import sync_playwright
from conftest import APP, PW


@pytest.fixture(scope='module')
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        yield b
        b.close()


def open_page(browser, url, w):
    pg = browser.new_context(viewport={'width': w, 'height': 900}).new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.wait_for_load_state('networkidle')
    return pg, errors


@pytest.mark.parametrize('w', [390, 820, 1440])
def test_home_page_at_each_width(browser, srv, w):
    pg, errors = open_page(browser, srv.base + '/', w)
    assert pg.url.rstrip('/') == srv.base          # signed out: the home page stays
    assert pg.inner_text('h1') == 'Welcome to Newstead Academy'
    text = pg.inner_text('body')
    assert '13085 Yonge St, Units 12 and 22' in text and '120 South Town Centre Blvd' in text
    assert pg.evaluate('document.documentElement.scrollWidth') <= w
    pg.evaluate('document.querySelectorAll("img[loading=lazy]").forEach(i => i.loading = "eager")')
    pg.wait_for_timeout(600)          # (wait_for_function would need eval, which the page's security policy blocks)
    imgs = pg.evaluate('Array.from(document.images).map(i => ({ src: i.getAttribute("src"), ok: i.complete && i.naturalWidth > 0, alt: i.getAttribute("alt") }))')
    assert {i['src'] for i in imgs} >= {'/img/logo.svg', '/img/hero.jpg', '/img/gallery-1.jpg', '/img/gallery-2.jpg', '/img/gallery-3.jpg'}
    assert all(i['ok'] for i in imgs), imgs
    assert all(i['alt'] is not None for i in imgs) and all(i['alt'] for i in imgs if i['src'] != '/img/logo.svg')
    assert pg.is_visible('#staffForm') and pg.is_visible('#email')
    assert errors == []


def test_sign_in_choices_and_keyboard(browser, srv):
    pg, errors = open_page(browser, srv.base + '/login', 1280)
    assert pg.evaluate('document.activeElement.id') == 'email'            # /login puts the cursor in the form
    tabs = pg.locator('[role=tab]')
    assert tabs.count() == 3 and 'Parents' in tabs.nth(2).inner_text()
    pg.click('#tab-parent')
    assert pg.is_visible('#parentPanel') and 'Coming soon' in pg.inner_text('#parentPanel') and not pg.is_visible('#staffForm')
    pg.focus('#tab-parent'); pg.keyboard.press('ArrowRight')               # wraps round to Staff
    assert pg.get_attribute('#tab-staff', 'aria-selected') == 'true' and pg.is_visible('#staffForm')
    pg.keyboard.press('ArrowRight')
    assert pg.is_visible('#deviceForm')
    assert errors == []
    pg2, _ = open_page(browser, srv.base + '/', 1280)
    assert pg2.evaluate('document.activeElement.tagName') == 'BODY'        # the home page does not jump to the form


def test_signed_in_people_go_straight_to_their_panel(browser, srv):
    pg, _ = open_page(browser, srv.base + '/', 1280)
    pg.fill('#email', PW['teacher'][0]); pg.fill('#password', PW['teacher'][1]); pg.click('#staffForm [type=submit]')
    pg.wait_for_url('**/teacher**')
    pg.goto(srv.base + '/'); pg.wait_for_url('**/teacher**')
    pg.goto(srv.base + '/login'); pg.wait_for_url('**/teacher**')
    assert urllib.request.urlopen(srv.base + '/login.html').read().find(b'url=/login') > 0   # the old address still leads here


def test_image_slot_uses_the_placeholder_until_a_real_file_is_added(tmp_path):
    copy = tmp_path / 'app'
    shutil.copytree(APP, copy, ignore=shutil.ignore_patterns('.data', 'node_modules'))
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    env = dict(os.environ, PORT=str(port), HOST='127.0.0.1', DATA_DIR=str(tmp_path / 'data')); env.pop('NODE_ENV', None)
    for k in ('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'STORAGE', 'VERCEL'): env.pop(k, None)
    proc = subprocess.Popen(['node', str(copy / 'server.js')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', port), 0.2).close(); break
            except OSError:
                time.sleep(0.05)
        url = 'http://127.0.0.1:%d/img/hero.jpg' % port
        r = urllib.request.urlopen(url)
        assert r.status == 200 and r.headers['content-type'] == 'image/svg+xml'      # the built-in illustration
        real = b'\xff\xd8\xff\xe0' + b'\x00' * 100
        (copy / 'public' / 'img' / 'hero.jpg').write_bytes(real)
        r = urllib.request.urlopen(url)
        assert r.headers['content-type'] == 'image/jpeg' and r.read() == real          # the owner's file wins
        with pytest.raises(urllib.error.HTTPError):
            urllib.request.urlopen('http://127.0.0.1:%d/img/other.jpg' % port)          # only the named slots fall back
    finally:
        proc.terminate(); proc.wait(5)
