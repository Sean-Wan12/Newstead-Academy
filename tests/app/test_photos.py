"""Child profile photos (phase 3): who may add, replace, remove and see them; type checks by the
file's first bytes; the size limit; private caching; the activity log; removal with the child; and a
real upload in Chrome, where the page crops and shrinks the picture before sending it."""
import base64, math, os, struct, tempfile, zlib
import pytest
from playwright.sync_api import sync_playwright
from conftest import PW, TABLET_PW

b64 = lambda raw: base64.b64encode(raw).decode()
# Small made-up files with a whole image structure (end marker, IHDR/IEND, RIFF size), as the server now checks
JPEG = b'\xff\xd8\xff\xe0' + b'\x00' * 2000 + b'\xff\xd9'
PNG = b'\x89PNG\r\n\x1a\n' + struct.pack('>I', 13) + b'IHDR' + b'\x00' * 600 + b'\x00\x00\x00\x00IEND\xaeB`\x82'
WEBP = b'RIFF' + struct.pack('<I', 4 + 4 + 600) + b'WEBPVP8 ' + b'\x00' * 600


def make_png(path, w, h):
    """A made-up picture (a sun on a gradient, no person), written with the standard library"""
    def px(x, y):
        if math.hypot(x - w / 2, y - h / 2) < min(w, h) / 3:
            return (250, 200, 80)
        return (int(120 + 100 * x / w), int(200 - 60 * y / h), (x * 7 + y * 13) % 256)
    raw = b''.join(b'\x00' + bytes(c for x in range(w) for c in px(x, y)) for y in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))


def jpeg_size(data):
    """Width and height from a JPEG's start-of-frame marker"""
    i = 2
    while i < len(data):
        if data[i] != 0xFF:
            i += 1; continue
        marker, length = data[i + 1], struct.unpack('>H', data[i + 2:i + 4])[0]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack('>HH', data[i + 5:i + 9]); return w, h
        i += 2 + length
    return None


@pytest.fixture(scope='module')
def kids(srv, ids):
    return {'t1': ids['kids']['rh-t1'][0], 't1b': ids['kids']['rh-t1'][1], 'p1': ids['kids']['rh-p1'][0], 'mk': ids['kids']['mk-i1'][0]}


def test_types_are_checked_by_content_and_size_is_limited(srv, kids):
    t = srv.user('teacher'); url = '/api/children/%s/photo' % kids['t1']
    for raw in (JPEG, PNG, WEBP):
        r = t.put(url, {'data': b64(raw)}); assert r.status == 200 and r.json['hasPhoto'], r
    for raw in (b'GIF89a' + b'\x00' * 600, b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' + b' ' * 300, b'%PDF-1.4' + b'\x00' * 600, b'\x00' * 800):
        assert t.put(url, {'data': b64(raw)}).status == 415
    assert t.put(url, {'data': b64(b'\xff\xd8\xff' + b'\x00' * (201 * 1024))}).status == 413
    assert t.put(url, {'data': 'not base64!!'}).status == 400
    assert t.put(url, {'data': b64(b'\xff\xd8\xff')}).status == 400       # too short to be a picture
    assert t.put(url, {}).status == 400
    # a data: URL prefix is accepted, and the type stored is the real one, not the one claimed
    assert t.put(url, {'data': 'data:image/png;base64,' + b64(JPEG)}).json['mime'] == 'image/jpeg'


def test_served_privately_with_its_own_type_and_revision(srv, kids):
    t = srv.user('teacher'); cid = kids['t1']
    t.put('/api/children/%s/photo' % cid, {'data': b64(JPEG)})
    c = t.get('/api/children/' + cid).json
    r = t.get('/api/children/%s/photo?v=%d' % (cid, c['photoRev']))
    assert r.status == 200 and r.headers['content-type'] == 'image/jpeg'
    assert r.headers['cache-control'] == 'private, max-age=86400' and r.headers['x-content-type-options'] == 'nosniff'
    assert "default-src 'self'" in r.headers['content-security-policy']
    assert t.get('/api/children/%s/photo?v=0' % cid).headers['cache-control'] == 'private, no-store'   # an old revision is never cached
    assert t.get('/api/children/%s/photo' % cid).headers['cache-control'] == 'private, no-store'


def test_replacing_a_photo_bumps_photo_rev_but_not_the_profile_rev(srv, kids):
    s = srv.user('sup_rh'); cid = kids['t1b']
    before = s.get('/api/children/' + cid).json
    r1 = s.put('/api/children/%s/photo' % cid, {'data': b64(JPEG)}).json
    r2 = s.put('/api/children/%s/photo' % cid, {'data': b64(PNG)}).json
    after = s.get('/api/children/' + cid).json
    assert r2['photoRev'] == r1['photoRev'] + 1 and after['hasPhoto'] and after['photoRev'] == r2['photoRev']
    assert after.get('rev', 0) == before.get('rev', 0)          # an open "Edit profile" form is not made stale
    assert s.patch('/api/children/' + cid, {'notes': 'still fine', 'rev': before.get('rev', 0)}).status == 200


def test_who_may_change_and_see_photos(srv, kids):
    jpeg = {'data': b64(JPEG)}
    tablet = srv.tablet('rh-toddler-1')
    r = tablet.put('/api/children/%s/photo' % kids['t1'], jpeg)
    assert r.status == 403 and r.json['details']['code'] == 'pin_required'
    assert tablet.get('/api/children/%s/photo' % kids['t1']).status == 200          # seeing it needs no PIN
    with_pin = srv.tablet('rh-toddler-1', 'u-t-rh-t1', '2580')
    assert with_pin.put('/api/children/%s/photo' % kids['t1'], jpeg).status == 200
    assert with_pin.put('/api/children/%s/photo' % kids['p1'], jpeg).status == 403   # not this tablet's room
    assert srv.user('teacher').delete('/api/children/%s/photo' % kids['p1']).status == 403
    assert srv.user('floater').put('/api/children/%s/photo' % kids['p1'], jpeg).status == 200
    assert srv.user('sup_rh').put('/api/children/%s/photo' % kids['mk'], jpeg).status == 403
    assert srv.user('sup_mk').put('/api/children/%s/photo' % kids['mk'], jpeg).status == 200
    assert srv.user('teacher').get('/api/children/%s/photo' % kids['mk']).status == 403
    assert srv.client().get('/api/children/%s/photo' % kids['t1']).status == 401


def test_changes_are_in_the_activity_log_with_who(srv, kids):
    t = srv.user('assistant'); cid = kids['t1']
    t.put('/api/children/%s/photo' % cid, {'data': b64(JPEG)})
    t.delete('/api/children/%s/photo' % cid)
    assert t.get('/api/children/%s/photo' % cid).status == 404
    log = [a for a in srv.user('owner').get('/api/audit?location=rh&limit=500').json if a['recordId'] == cid and a['action'].startswith('photo_')]
    assert log[0]['action'] == 'photo_removed' and log[0]['actorId'] == 'u-t-rh-t1b'
    assert log[1]['action'] in ('photo_added', 'photo_replaced') and log[1]['actorName'].startswith('Demo Assistant')
    tab = srv.tablet('rh-toddler-1', 'u-t-rh-t1', '2580')
    tab.put('/api/children/%s/photo' % cid, {'data': b64(JPEG)})
    a = [a for a in srv.user('owner').get('/api/audit?location=rh&limit=500').json if a['recordId'] == cid][0]
    assert a['actorId'] == 'u-t-rh-t1' and a['via'] == 'd-rh-t1'      # the person, and the tablet they used


def test_removing_a_child_removes_the_photo(srv, kids):
    s = srv.user('sup_rh')
    c = s.post('/api/children', {'locationId': 'rh', 'firstName': 'Photo', 'lastName': 'Gone', 'dateOfBirth': '2024-03-01', 'enrollment': {'roomId': 'rh-t1', 'startDate': '2026-11-01'}}).json
    assert s.put('/api/children/%s/photo' % c['id'], {'data': b64(JPEG)}).status == 200
    assert s.delete('/api/children/' + c['id']).status == 200
    assert s.get('/api/children/%s/photo' % c['id']).status == 404
    if srv.data and os.path.isdir(srv.data) and os.path.exists(os.path.join(srv.data, 'childPhotos.json')):
        with open(os.path.join(srv.data, 'childPhotos.json')) as f:
            assert c['id'] not in f.read()


def test_upload_in_the_browser_is_cropped_and_shrunk(srv, kids):
    tmp = tempfile.mkdtemp(); pic = os.path.join(tmp, 'wide.png'); make_png(pic, 1200, 700)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = b.new_context(viewport={'width': 1024, 'height': 768}).new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(srv.base + '/login'); pg.click('#tab-device'); pg.fill('#username', 'rh-toddler-1'); pg.fill('#devpass', TABLET_PW); pg.click('#deviceForm [type=submit]')
        pg.wait_for_url('**/teacher**'); pg.wait_for_selector('.card')
        card = pg.locator('.card[data-card="%s"]' % kids['t1b'])
        card.locator('[data-open]').click(); pg.wait_for_selector('.timeline [data-photo=file]')
        assert pg.locator('.timeline [data-photo=camera]').count() == 1
        with pg.expect_file_chooser() as fc:
            pg.click('.timeline [data-photo=file]')
        assert fc.value.element.get_attribute('accept') == 'image/*'
        fc.value.set_files(pic)
        pg.wait_for_selector('.photo-preview [data-save]'); pg.click('.photo-preview [data-save]')
        # a tablet asks for a PIN first, then saves
        pg.wait_for_selector('.keypad, .staff-pick')
        if pg.locator('.staff-pick').count(): pg.click('[data-user="u-t-rh-t1"]')
        for k in '2580': pg.click('[data-k="%s"]' % k)
        pg.wait_for_selector('.timeline .avatar.lg img')
        pg.click('.timeline footer [data-close]')
        pg.wait_for_selector('.card[data-card="%s"] .avatar img' % kids['t1b'])
        assert errors == []
        b.close()
    import urllib.request      # the picture's bytes, unchanged (the test client decodes text)
    o = srv.user('owner')
    req = urllib.request.Request(srv.base + '/api/children/%s/photo' % kids['t1b'], headers={'Cookie': '; '.join('%s=%s' % kv for kv in o.cookies.items())})
    raw = urllib.request.urlopen(req).read()
    assert raw[:3] == b'\xff\xd8\xff' and len(raw) < 80 * 1024 and jpeg_size(raw) == (320, 320)
