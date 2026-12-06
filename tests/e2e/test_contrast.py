"""Colours (phase 4): every visible text on every page meets WCAG AA contrast, and no page keeps a
near-black background (the old dark top bar, search and toast)."""
import pathlib, pytest
from conftest import ROUTES, MK_ROOMS, MK_ROSTER

SCAN = (pathlib.Path(__file__).parents[1] / 'shared' / 'contrast.js').read_text()


def scan(app, where):
    app.page.wait_for_timeout(150)
    r = app.page.evaluate(SCAN)
    assert r['fails'] == [], where
    assert r['dark'] == [], where


@pytest.mark.parametrize('width', [1280, 390])
def test_every_route_meets_aa_contrast(app, width):
    app.open('dashboard', width=width, local={**MK_ROOMS, **MK_ROSTER})
    for r in ROUTES:
        app.go(r); scan(app, '#%s at %d' % (r, width))
    app.page.select_option('#locSel', 'mk'); app.page.wait_for_timeout(300)
    for r in ['dashboard', 'checkin', 'rosters']:
        app.go(r); scan(app, 'mk #%s' % r)


SEARCHABLE = {'loc/rh/waitlist/w1': {'child': 'Qa Waiting', 'status': 'Waiting', 'parent': 'Qa Parent'},
              'loc/rh/staff/s1': {'name': 'Qa Staff', 'role': 'RECE', 'active': True},
              'loc/rh/events/e1': {'title': 'Qa Event', 'type': 'Event', 'date': '2026-11-30'},
              'loc/rh/messages/m1': {'subject': 'Qa Message', 'body': 'x', 'to': 'all', 'toLabel': 'All families', 'at': 1},
              'loc/rh/contacts/c1': {'g1name': 'Qa Guardian', 'kid': 1}}


def test_REGRESSION_toasts_search_and_forms_meet_aa_contrast(app):
    """The search result type labels (white on blue, gold, orange, green, red) were below 4.5 to 1."""
    app.open('waitlist', local=SEARCHABLE)
    app.page.click('[data-act="wl-add"] >> nth=0'); scan(app, 'form')
    app.page.click('#mForm [type=submit]'); scan(app, 'form with error')
    app.page.keyboard.press('Escape')
    app.page.evaluate("toast('Saved')"); scan(app, 'toast')
    app.page.evaluate("toast('That change was not saved.', true)"); scan(app, 'error toast')
    for q in ['qa', 'a']:
        app.page.fill('#q', ''); app.page.click('#q'); app.page.keyboard.type(q); app.page.wait_for_timeout(200)
        scan(app, 'search results for ' + q)
    types = set(app.page.eval_on_selector_all('#qres .qt', 'e => e.map(x => x.textContent)'))
    app.page.fill('#q', ''); app.page.keyboard.type('qa'); app.page.wait_for_timeout(200)
    types |= set(app.page.eval_on_selector_all('#qres .qt', 'e => e.map(x => x.textContent)'))
    assert {'Waitlist', 'Staff', 'Event', 'Message', 'Contact', 'Child'} <= types, types
