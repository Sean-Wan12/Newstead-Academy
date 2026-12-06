"""Attacks on child photos: files that only look like images, wrong people, size tricks, headers."""
import base64, struct, zlib
import pytest

b64 = lambda raw: base64.b64encode(raw).decode()


def png(w=4, h=4):
    raw = b''.join(b'\x00' + b'\xff\x80\x00' * w for _ in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'') + b'' * 0


GOOD_PNG = png(40, 40)
SCRIPT = b'<html><body><script>window.x=1</script></body></html>' * 4


@pytest.fixture(scope='module')
def kid(srv, ids):
    return ids['kids']['rh-t1'][0]


@pytest.mark.parametrize('raw', [
    b'\xff\xd8\xff\xe0' + SCRIPT,                                   # JPEG header, then a web page
    b'\xff\xd8\xff\xe0' + b'\x00' * 300,                            # cut off: no end-of-image marker
    GOOD_PNG[:-12] + b'\x00' * 120,                                  # PNG with no IEND
    b'\x89PNG\r\n\x1a\n' + SCRIPT,                                  # PNG signature, then a web page
    b'RIFF\x00\x00\x00\x00WEBP' + SCRIPT,                            # WebP header with a wrong size, then a page
    b'<svg xmlns="http://www.w3.org/2000/svg" onload="x()">' + b' ' * 200 + b'</svg>',
    b'GIF89a' + b'\x00' * 200, b'%PDF-1.4' + b'\x00' * 200,
], ids=['jpeg-html-polyglot', 'truncated-jpeg', 'png-no-iend', 'png-html', 'webp-bad-size', 'svg', 'gif', 'pdf'])
def test_REGRESSION_files_that_only_start_like_an_image_are_refused(srv, kid, raw):
    """Only the first bytes were checked: a JPEG header followed by a web page, or a cut-off file, was stored."""
    o = srv.user('owner')
    before = o.get('/api/children/' + kid).json.get('photoRev', 0)
    r = o.put('/api/children/%s/photo' % kid, {'data': b64(raw)})
    assert r.status in (400, 415), r.status
    assert o.get('/api/children/' + kid).json.get('photoRev', 0) == before


def test_a_real_image_is_accepted_and_served_safely(srv, kid):
    o = srv.user('owner')
    r = o.put('/api/children/%s/photo' % kid, {'data': 'data:image/png;base64,' + b64(GOOD_PNG)})
    assert r.status == 200 and r.json['mime'] == 'image/png'
    g = o.get('/api/children/%s/photo' % kid)
    assert g.status == 200 and g.headers['content-type'] == 'image/png'
    assert g.headers['x-content-type-options'] == 'nosniff' and g.headers['cross-origin-resource-policy'] == 'same-origin'
    assert 'no-store' in g.headers['cache-control'] and g.headers['cache-control'].startswith('private')
    assert "default-src 'self'" in g.headers['content-security-policy']
    v = o.get('/api/children/%s/photo?v=%d' % (kid, r.json['photoRev']))
    assert v.headers['cache-control'] == 'private, max-age=86400'
    assert o.get('/api/children/%s/photo?v=999' % kid).headers['cache-control'].endswith('no-store')


@pytest.mark.parametrize('data', ['data:text/html;base64,' + b64(GOOD_PNG), '!!!!' + b64(GOOD_PNG), b64(GOOD_PNG)[:-1], 'not base64 at all', ''])
def test_junk_base64_is_refused(srv, kid, data):
    assert srv.user('owner').put('/api/children/%s/photo' % kid, {'data': data}).status == 400


def test_size_limits_hold_and_apply_to_the_photo_route_only(srv, kid):
    o = srv.user('owner')
    big = b'\xff\xd8\xff\xe0' + b'\x00' * 210000 + b'\xff\xd9'
    assert o.put('/api/children/%s/photo' % kid, {'data': b64(big)}).status == 413
    pad = o.request('PUT', '/api/children/%s/photo' % kid, raw=b'{"data":"' + b64(GOOD_PNG).encode() + b' ' * 380000 + b'"}', headers={'Content-Type': 'application/json'})
    assert pad.status in (200, 400, 413) and (pad.status != 200 or pad.json['bytes'] == len(GOOD_PNG)), 'padding never adds to what is stored'
    assert o.request('PUT', '/api/children/%s/photo' % kid, raw=b'{"data":"' + b'A' * 500000 + b'"}', headers={'Content-Type': 'application/json'}).status == 413
    assert o.request('PATCH', '/api/children/' + kid, raw=b'{"notes":"' + b'x' * 150000 + b'"}', headers={'Content-Type': 'application/json'}).status == 413, 'other routes keep 100 KB'


def test_who_may_not_touch_a_photo(srv, kid, ids):
    other_room, mk = ids['kids']['rh-p1'][0], ids['kids']['mk-i1'][0]
    t = srv.user('teacher')
    assert t.put('/api/children/%s/photo' % other_room, {'data': b64(GOOD_PNG)}).status == 403
    assert t.put('/api/children/%s/photo' % mk, {'data': b64(GOOD_PNG)}).status == 403
    assert t.delete('/api/children/%s/photo' % other_room).status == 403
    assert srv.user('sup_mk').put('/api/children/%s/photo' % kid, {'data': b64(GOOD_PNG)}).status == 403
    assert srv.user('sup_mk').get('/api/children/%s/photo' % kid).status == 403
    tab = srv.tablet('rh-toddler-1')
    r = tab.put('/api/children/%s/photo' % kid, {'data': b64(GOOD_PNG)})
    assert r.status == 403 and r.json['details']['code'] == 'pin_required'
    assert tab.delete('/api/children/%s/photo' % kid).status == 403
    assert srv.client().get('/api/children/%s/photo' % kid).status == 401
    assert srv.user('owner').get('/api/children/does-not-exist/photo').status == 404
