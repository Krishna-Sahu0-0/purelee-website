"""Browser smoke checks for the checked-out static site, using intercepted fixtures."""
import argparse
import json
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
ORIGIN = "https://purelee.test"
NESTED = "/smoke/deep/missing/"
PRODUCT = "/product.html?slug=purelee-elegant-501-mirror-black"
COMPARE = "/compare.html?ids=pl-501-mirror-black,pl-aqua-4070-copper"
PAGES = (
    "/", "/shop.html", PRODUCT, COMPARE, "/checkout.html", "/services.html",
    "/quiz.html", "/contact.html", "/smart-purifier.html", NESTED,
)
SIZES = (
    (320, 480), (320, 568), (390, 640), (560, 660), (768, 768), (900, 768),
    (901, 768), (1024, 768), (1366, 768), (1440, 900),
)
FIXTURE_CONFIG = """
window.PURELEE_SUPABASE_CONFIG = {
  url: 'https://smoke-fixture.supabase.co',
  anonKey: 'sb_publishable_synthetic_smoke_fixture'
};
"""
# This object exists only in the browser harness. No account, credentials or device IDs are used.
SDK_FIXTURE = """
window.supabase = {
  createClient() {
    const signedIn = ['empty', 'permission', 'network', 'filters'].includes(window.fixture);
    const session = signedIn ? {user: {id: 'fixture-user'}} : null;
    let latest = {device_id: 'fixture', last_seen_at: new Date(Date.now() - 3600000).toISOString()};
    return {
      auth: {
        getSession: async () => ({data: {session}}),
        onAuthStateChange() {},
        async signInWithPassword() {
          if (window.fixture === 'auth-network') throw new TypeError('Fixture offline');
          return {error: {code: 'invalid_credentials', status: 400}};
        }
      },
      channel() {
        return {
          on(event, {table}, notify) {
            if (table === 'telemetry_latest') window.reportReadings = values => {
              latest = {...latest, ...values, last_seen_at: new Date().toISOString()};
              notify({new: latest});
            };
            return this;
          },
          subscribe(notify) { notify('SUBSCRIBED'); }
        };
      },
      removeChannel() {},
      from(table) {
        if (table !== 'customer_devices' && window.fixture !== 'filters') throw new Error('Unexpected fixture table');
        return {
          select() { return this; },
          eq() { return this; },
          gte() { return this; },
          limit() { return this; },
          maybeSingle() { return this; },
          order() { return this; },
          async abortSignal() {
            if (window.fixture === 'network') throw new TypeError('Fixture offline');
            if (window.fixture === 'permission') return {error: {code: '42501'}};
            if (window.fixture === 'filters') {
              if (table === 'customer_devices') return {data: [{device_id: 'fixture', device_name: 'Kitchen RO'}]};
              if (table === 'telemetry_latest') return {data: latest};
            }
            return {data: []};
          }
        };
      }
    };
  }
};
"""

# Match each route's stable, customer-visible content.
LANDMARKS = {
    "/": "#hero", "/shop.html": "[data-shop-card]", PRODUCT: "#pl-pdp-title",
    COMPARE: "#compare-specifications", "/checkout.html": "[data-checkout-empty]",
    "/services.html": "[data-srv-date-list]",
    "/quiz.html": "#pl-quiz-question-1", "/contact.html": "main h1",
    "/smart-purifier.html": "#main-content", NESTED: "main h1",
}

HIT_TEST = """el => {
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return {hit: el.contains(hit), width: r.width, height: r.height,
    left: r.left, right: r.right, viewport: innerWidth,
    obstruction: hit?.className?.baseVal ?? hit?.className};
}"""


def target(control):
    bounds = control.evaluate(HIT_TEST)
    assert bounds["hit"] and bounds["width"] > 0 and bounds["height"] > 0, bounds
    assert bounds["left"] >= -1 and bounds["right"] <= bounds["viewport"] + 1, bounds


def isolated_page(browser, width, height, *, zone="Asia/Kolkata", instant=None,
                  fixture=None):
    context = browser.new_context(
        viewport={"width": width, "height": height},
        timezone_id=zone, reduced_motion="reduce", service_workers="block",
    )
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    missing_assets = []
    writes = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        request = route.request
        url = urlsplit(request.url)
        if request.method != "GET":
            writes.append(request.method)
            route.abort()
        elif request.is_navigation_request() and url.path == NESTED and url.hostname == "purelee.test":
            route.fulfill(status=404, path=ROOT / "404.html")
        elif url.scheme != "https" or url.netloc != "purelee.test":
            route.abort()
        elif url.path == "/assets/js/supabase-config.js":
            route.fulfill(body=FIXTURE_CONFIG, content_type="text/javascript")
        else:
            path = (ROOT / unquote(url.path.lstrip("/") or "index.html")).resolve()
            public = path.parent == ROOT or ROOT / "assets" in path.parents
            if public and path.is_file() and not path.name.startswith("."):
                route.fulfill(path=path)
            else:
                if request.resource_type in ("script", "stylesheet", "image"):
                    missing_assets.append(url.path)
                route.abort()

    context.route("**/*", serve)
    if fixture:
        context.add_init_script("window.fixture = " + json.dumps(fixture) + ";\n" + SDK_FIXTURE)
    if instant:
        page.clock.set_fixed_time(datetime.fromisoformat(instant))
    return page, context, errors, missing_assets, writes


def icon_fallbacks(page):
    selectors = (
        ".pl-header [data-pl-search-trigger] i",
        ".pl-header [data-pl-wishlist-trigger] i",
        ".pl-header [data-pl-cart-trigger] i",
        ".pl-menu-toggle i",
        ".pl-drawer-close i",
        "[data-pl-back-top] i",
    )
    for selector in selectors:
        icon = page.locator(selector).first
        content = icon.evaluate("el => getComputedStyle(el, '::before').content")
        assert content not in ("none", "normal", '""'), (selector, "blank without the icon CDN")
        if icon.is_visible():
            assert icon.evaluate("""el => {
              const icon = el.getBoundingClientRect();
              const button = el.closest('button').getBoundingClientRect();
              return icon.width > 0 && icon.left >= button.left && icon.right <= button.right;
            }"""), (selector, "icon clipping")


def navigation_checks(page, path):
    page.route("**/assets/js/icons.js", lambda route: route.abort())
    page.goto(ORIGIN + path)
    icon_fallbacks(page)
    menu = page.locator(".pl-menu-toggle")
    if menu.is_visible():
        menu.press("Enter")
        close = page.locator(".pl-drawer-close")
        expect(close).to_be_focused()
        target(close)
        page.keyboard.press("Escape")
        expect(menu).to_be_focused()
    wishlist = page.locator(".pl-header [data-pl-wishlist-trigger]").first
    wishlist.press("Enter")
    close = page.locator("[data-wl-close]")
    expect(close).to_be_focused()
    target(close)
    page.keyboard.press("Escape")
    expect(wishlist).to_be_focused()
    page.locator(".pl-header [data-pl-search-trigger]").first.press("Enter")
    expect(page.locator("#shopSearchInput")).to_be_focused()
    assert urlsplit(page.url).path == "/shop.html"
    page.evaluate("window.scrollTo(0, 1000)")
    back_top = page.locator("[data-pl-back-top]")
    expect(back_top).to_have_attribute("aria-hidden", "false")
    target(back_top)
    back_top.press("Enter")
    page.wait_for_function("scrollY === 0")


def layout(page, path):
    response = page.goto(ORIGIN + path)
    assert response.status == (404 if path == NESTED else 200)
    expect(page.locator(LANDMARKS[path]).first).to_be_visible()
    page.evaluate("document.fonts.ready")
    menu = page.locator('.pl-header button[aria-controls="pl-drawer"]')
    # Compare the child bounds as well as the root scroll width. Overflow can be clipped.
    assert page.evaluate("""() => {
      const nodes = [...document.querySelectorAll(
        '.pl-header-inner, .pl-header-actions, main, main > section, .pl-mobile-bar > *, .pl-footer-container')];
      return document.documentElement.scrollWidth <= innerWidth + 1 && nodes.every(el => {
        const r = el.getBoundingClientRect();
        return !r.width || (r.left >= -1 && r.right <= innerWidth + 1);
      });
    }"""), (path, "horizontal clipping")
    cart = page.locator(".pl-header [data-pl-cart-trigger]").first
    target(cart)
    assert page.locator("i[data-lucide]").count() == 0, (path, "unrendered icon")
    expect(page.locator(".pl-header [data-pl-cart-trigger] svg")).to_be_visible()
    expect(cart).to_have_accessible_name("Open cart")
    assert page.evaluate("""() => {
      const logos = [...document.querySelectorAll('img.pl-wordmark')];
      return logos.length === 3 && logos.every(i => i.complete && i.naturalWidth);
    }"""), (path, "missing brand artwork")
    if page.viewport_size["width"] < 1024:
        expect(menu).to_be_visible()
    else:
        expect(menu).to_be_hidden()
    if menu.is_visible():
        target(menu)
    assert page.evaluate("""() => {
      const phone = [...document.querySelectorAll('a[href^="tel:"]')];
      const chats = [...document.links].filter(a => a.hostname === 'wa.me');
      return chats.length >= 5 && chats.every(a => a.pathname === '/919040643642' &&
        new URL(a.href).searchParams.get('text')?.startsWith('Hi PureLee,')) &&
        phone.length && phone.every(a => a.getAttribute('href') === 'tel:+919040643642') &&
        document.body.textContent.includes('Srikakulam, Andhra Pradesh');
    }"""), (path, "contact information")
    data = page.evaluate("""() => [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map(el => JSON.parse(el.textContent))""")
    if path == PRODUCT:
        schema = json.loads(page.locator("#productJsonLd").text_content())
        assert schema["@type"] == "Product" and schema["offers"]["priceCurrency"] == "INR"
        assert schema["offers"]["url"] == "https://purelee.in" + PRODUCT
    canonical = page.locator('link[rel="canonical"]')
    if path != NESTED:
        expected = path if path == PRODUCT else path.split("?")[0]
        expect(canonical).to_have_attribute("href", "https://purelee.in" + expected)
        assert data, path
    else:
        home = page.get_by_role("link", name="Back to Home")
        expect(home).to_have_attribute("href", "/index.html")
        assert page.evaluate("""() => [...document.querySelectorAll('a[href], script[src], link[href]')]
          .map(el => new URL(el.href || el.src))
          .filter(url => url.origin === location.origin)
          .every(url => url.pathname === location.pathname ||
            !url.pathname.startsWith('/smoke/deep/'))"""), "Nested 404 resolves links into the missing directory"
    if path == "/":
        location = page.locator(".pl-announcement-location")
        expect(location).to_be_visible()
        expect(location).to_have_text("Srikakulam, Andhra Pradesh")
        for control in page.locator(".pl-announcement :is(a, button)").all():
            target(control)
        for index in (1, 0):
            tab = page.locator(f"#pl-hero-tab-{index}")
            tab.click()
            expect(tab).to_have_attribute("aria-selected", "true")
            photo = page.locator(f"#pl-hero-panel-{index} img")
            expect(photo).to_be_visible()
            assert photo.evaluate("""img => img.naturalWidth && getComputedStyle(img).objectFit === 'contain' &&
              img.clientWidth <= img.parentElement.clientWidth + 1 &&
              img.clientHeight <= img.parentElement.clientHeight + 1 &&
              img.src === document.querySelector('.pl-hero-full').href"""), "Gallery photo clipped or mismatched"
    if path == "/services.html":
        page.locator('[data-srv-filter="bundle"]').click()
        expect(page.locator(".pl-srv-spare-card:visible")).to_have_count(1)
        page.locator('[data-srv-quick-view]:visible').click()
        expect(page.locator(".pl-qv-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator(".pl-qv-dialog")).to_be_hidden()
    if path == "/shop.html":
        rail = page.locator("[data-shop-categories]")
        tabs = rail.locator("[data-category]")
        tabs.first.press("End")
        expect(tabs.last).to_be_focused()
        target(tabs.last)
        assert rail.evaluate("""e => {
          if (e.scrollWidth <= e.clientWidth + 1) return true;
          const last = e.lastElementChild.getBoundingClientRect();
          return ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) &&
            last.right <= e.getBoundingClientRect().right + 1;
        }"""), "The final category is clipped or the rail cannot scroll"


def cart_checks(page):
    page.goto(ORIGIN + "/checkout.html")
    expect(page.locator("[data-checkout-empty]")).to_be_visible()
    opener = page.locator(".pl-header [data-pl-cart-trigger]").first
    opener.press("Enter")
    close = page.locator("[data-pl-cart-close]")
    expect(close).to_be_focused()
    target(close)
    expect(page.locator(".pl-cart-empty")).to_be_visible()
    page.keyboard.press("Escape")
    expect(opener).to_be_focused()
    page.goto(ORIGIN + "/shop.html")
    add = page.locator('[data-add-to-cart="pl-501-mirror-black"]').first
    add.press("Enter")
    opener.press("Enter")
    expect(page.locator("[data-pl-cart-items-count]")).to_have_text("(1 item)")
    target(close)
    page.keyboard.press("Escape")
    expect(opener).to_be_focused()
    page.goto(ORIGIN + "/checkout.html")
    expect(page.locator("[data-checkout-empty]")).to_be_hidden()
    expect(page.locator("[data-checkout-form]")).to_be_visible()


def portal_checks(page, fixture):
    page.goto(ORIGIN + "/smart-purifier.html")
    if fixture is None:
        expect(page.get_by_text("The sign-in software could not load.", exact=False)).to_be_visible()
        expect(page.get_by_role("button", name="Reload portal")).to_be_visible()
    elif fixture.startswith("auth-"):
        expect(page.locator("#authSection")).to_be_visible()
        password = page.locator("#authPassword")
        for mode in ("tabSignIn", "tabSignUp"):
            page.locator("#" + mode).click()
            expect(password).to_have_attribute("type", "password")
            password.fill("sample only")
            toggle = page.get_by_role("button", name="Show password")
            toggle.scroll_into_view_if_needed()
            toggle.press("Enter")
            expect(password).to_have_attribute("type", "text")
            expect(password).to_have_value("sample only")
            page.get_by_role("button", name="Hide password").click()
            expect(password).to_have_attribute("type", "password")
            toggle.click()
            password.fill("")
        page.locator("#tabSignIn").click()
        expect(password).to_have_attribute("type", "password")
        # Invoke the local handler with empty fields. The stub never invokes fetch.
        page.locator("#authForm").dispatch_event("submit")
        message = "incorrect" if fixture == "auth-invalid" else "failed or timed out"
        expect(page.locator("#authMsg")).to_contain_text(message)
        expect(page.locator("#authSubmitBtn")).to_be_enabled()
        expect(page.locator("#dashboardSection")).to_be_hidden()
    else:
        expect(page.locator("#dashboardSection")).to_be_visible()
        status = page.locator("[data-device-status]")
        if fixture == "empty":
            expect(status).to_have_text("No purifiers connected.")
            expect(page.locator("#emptyDeviceState")).to_be_visible()
            expect(page.locator("#openClaimBtn")).to_be_visible()
        else:
            expect(status).to_contain_text("purifier list is unavailable")
            expect(page.locator("#emptyDeviceState")).to_be_hidden()
            expect(page.locator("#openClaimBtn")).to_be_hidden()
        expect(page.locator("#deviceContent")).to_be_hidden()


def filter_checks(page):
    page.goto(ORIGIN + "/smart-purifier.html")
    panel = page.get_by_role("region", name="6-Stage Filter Health")
    rows = panel.locator("details")
    expect(rows).to_have_count(6)
    expect(panel.get_by_role("status")).to_contain_text("No recent heartbeat")
    expect(panel.locator(".sp-filter-reading")).to_have_text(["—"] * 6)
    page.evaluate("""reportReadings({
      pump_running: true, pre_remaining_l: 2300, sediment_rem_l: 600, pre_carbon_rem_l: 0,
      pre_carbon_expired: true, post_carbon_rem_l: 6500, uf_rem_l: 3250, uv_remaining_l: 5800
    })""")
    expect(panel.get_by_role("status")).to_be_empty()
    expect(panel.locator(".sp-filter-reading small")).to_have_text(
        ["66% left", "Low · 10%", "Due · 0%", "100% left", "50% left", "83% left"])
    expect(panel.locator("#preRem")).to_have_text("2,300 L")
    assert rows.evaluate_all("""rows => rows.every((row, index) => {
      const bar = row.querySelector('.sp-bar-track').getBoundingClientRect();
      const reading = row.querySelector('.sp-filter-reading').getBoundingClientRect();
      const name = row.querySelector('strong').getBoundingClientRect();
      const slug = new URL(row.querySelector('a').href).searchParams.get('slug');
      return !row.open && row.offsetHeight >= 44 && row.offsetHeight <= 62 &&
        row.scrollWidth <= row.clientWidth && name.right <= bar.left &&
        bar.width >= 48 && bar.right <= reading.left &&
        window.PureLeeCatalog.getBySlug(slug)?.specs.filterStage === index + 1;
    })"""), "Clipped filter row or wrong replacement"
    for row in rows.all():
        summary = row.locator("summary")
        summary.press("Enter")
        expect(row.get_by_role("link", name="Order replacement", exact=False)).to_be_visible()
        summary.press("Space")
        expect(row.locator("a")).to_be_hidden()
    page.evaluate("window.dispatchEvent(new Event('offline'))")
    expect(panel.get_by_role("status")).to_contain_text("paused")
    expect(panel.locator(".sp-filter-reading")).to_have_text(["—"] * 6)
    expect(panel.locator(".bar-warn, .bar-bad")).to_have_count(0)
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(panel.locator("#preRem")).to_have_text("2,300 L")
    page.evaluate("reportReadings({pre_remaining_l: 3500, uv_remaining_l: 0, uv_due: true})")
    expect(panel.locator("#prePct")).to_have_text("100% left")
    expect(panel.locator("#uvPct")).to_have_text("Due · 0%")
    expect(page.locator("#hwLedIndicator")).to_have_attribute("data-led-state", "solid")


def service_requests(page):
    # Capture the handoff entirely in this tab. Never open WhatsApp with fixture data.
    page.add_init_script("window.open = url => { window.chat = new URL(url); }")
    page.goto(ORIGIN + "/")
    page.locator(".pl-service-book").first.click()
    form = page.locator("[data-pl-service-form]")
    button = form.get_by_role("button", name="Continue to WhatsApp")
    button.click()
    assert not page.evaluate("Boolean(window.chat)")
    form.locator('[name="area"]').fill("Area A & B")
    form.locator('[name="purifier"]').fill("Aqua 4070 + UV")
    button.click()
    message = page.evaluate("chat.searchParams.get('text')")
    assert page.evaluate("chat.origin + chat.pathname") == "https://wa.me/919040643642"
    assert all(value in message for value in ("Installation", "Area A & B", "4070 + UV", "Flexible"))
    page.keyboard.press("Escape")

    page.goto(ORIGIN + "/services.html")
    page.locator("[data-srv-select-service]").first.click()
    page.locator(".pl-srv-submit").click()
    assert not page.evaluate("Boolean(window.chat)")
    page.locator("[data-srv-brand]").first.click()
    page.locator("[data-srv-symptom]").first.click()
    for field, value in (("name", "Test"), ("phone", "9000000000"), ("pincode", "532001"),
                         ("address", "Test street #1 & 2")):
        page.locator("#pl-srv-" + field).fill(value)
    page.locator("[data-srv-date]:enabled").last.click()
    page.locator("[data-srv-time]").first.click()
    page.locator(".pl-srv-submit").click()
    assert page.evaluate("chat.origin + chat.pathname") == "https://wa.me/919040643642"
    message = page.evaluate("chat.searchParams.get('text')")
    assert all(value in message for value in ("Installation", "Low Water Flow", "Brand: PureLee",
               "Test street #1 & 2", "532001", "9000000000", "IST", "Preferred visit:"))


def contact_checks(page):
    page.add_init_script("window.open = url => { window.chat = new URL(url); }")
    page.goto(ORIGIN + "/contact.html?topic=service")
    page.locator(".pl-contact-submit").click()
    assert not page.evaluate("Boolean(window.chat)")
    for field, value in (("name", "Test Person"), ("mobile", "9000000000"), ("pincode", "532001"),
                         ("model", "Aqua 4070"), ("message", "Help with A+B & #1")):
        page.locator("#pl-contact-" + field).fill(value)
    page.locator(".pl-contact-submit").click()
    assert page.evaluate("chat.origin + chat.pathname") == "https://wa.me/919040643642"
    text = page.evaluate("chat.searchParams.get('text')")
    assert all(item in text for item in ("RO Repair", "Help with A+B & #1", "Aqua 4070", "532001"))
    page.evaluate("window.chat = null")
    form = page.locator("[data-pl-callback-form]")
    form.locator('[name="callbackName"]').fill("Test Person")
    form.locator('[name="callbackPhone"]').fill("9000000000")
    form.locator("button").click()
    assert page.evaluate("chat.searchParams.get('text').includes('9000000000')")
    assert "Test Person" in page.evaluate("chat.searchParams.get('text')")


def checkout_message(page):
    page.add_init_script("window.open = url => { window.chat = new URL(url); }")
    page.goto(ORIGIN + "/shop.html")
    page.locator('[data-add-to-cart="pl-aqua-4070-copper"]').first.press("Enter")
    page.goto(ORIGIN + "/checkout.html")
    for field, value in (("name", "Test Person"), ("phone", "9000000000"), ("pincode", "532001"),
                         ("email", "test@example.org"), ("address", "Private Street 103"),
                         ("city", "Srikakulam"), ("state", "Andhra Pradesh")):
        page.locator("#pl-checkout-" + field).fill(value)
    page.locator("[data-checkout-next]").first.click()
    page.locator("[data-checkout-date]:enabled").last.click()
    page.locator("[data-checkout-time]").first.click()
    page.locator("[data-checkout-source]").first.click()
    page.locator("#pl-checkout-notes").fill("Private notes")
    page.locator("[data-checkout-next]").last.click()
    page.locator('[name="pl-checkout-payment"]').first.check()
    page.locator("[data-checkout-confirm]").click()
    assert not page.evaluate("Boolean(window.chat)")
    page.locator("[data-chat-request]").click()
    assert page.evaluate("chat.origin + chat.pathname") == "https://wa.me/919040643642"
    message = page.evaluate("chat.searchParams.get('text')")
    assert "4070" in message and "532001" in message and "Preferred time" in message
    assert not any(value in message for value in ("Private", "9000000000", "Test Person", "test@example.org"))


def dates(page, day, ended):
    page.goto(ORIGIN + "/services.html")
    first = page.locator("[data-srv-date-list] button").first
    expect(first).to_have_attribute("data-srv-date", day)
    if ended:
        expect(first).to_be_disabled()
        expect(first).to_contain_text("Ended")
    else:
        expect(first).to_be_enabled()


def run(browser, width, height, check, *args, **kwargs):
    page, context, errors, missing, writes = isolated_page(browser, width, height, **kwargs)
    try:
        check(page, *args)
        assert not errors and not missing and not writes, (errors, missing, writes)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", help="Use an installed Chromium channel such as chrome")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=args.channel, args=["--host-resolver-rules=MAP * ~NOTFOUND"],
        )
        for width, height in SIZES:
            for path in PAGES:
                print(f"{width}×{height} {path}", flush=True)
                run(browser, width, height, layout, path)
        for width, height in ((320, 568), (390, 640), (1024, 768)):
            run(browser, width, height, service_requests)
            run(browser, width, height, contact_checks)
            run(browser, width, height, checkout_message)
            run(browser, width, height, cart_checks)
            for fixture in (None, "auth-invalid", "auth-network", "empty", "permission", "network"):
                run(browser, width, height, portal_checks, fixture, fixture=fixture)
            run(browser, width, height, filter_checks, fixture="filters")
            print(f"{width}×{height} cart and seven portal scenarios passed", flush=True)
        for width, height, path in ((320, 480, "/"), (390, 640, NESTED), (1024, 768, "/")):
            run(browser, width, height, navigation_checks, path)
            print(f"{width}×{height} keyboard navigation without icon script passed", flush=True)
        for zone in ("Asia/Kolkata", "America/Los_Angeles"):
            for instant, day, ended in (
                ("2026-12-12T15:30:00Z", "2026-12-12", True),
                ("2026-12-12T19:30:00Z", "2026-12-13", False),
            ):
                run(browser, 390, 640, dates, day, ended, zone=zone, instant=instant)
                print(f"{zone} at {instant} date controls passed", flush=True)
        browser.close()
    print("100 route/viewport checks, nine messaging scenarios, 24 cart/portal scenarios, three keyboard scenarios and four time fixtures passed.")


if __name__ == "__main__":
    main()
