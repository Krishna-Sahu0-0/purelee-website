# Static site smoke checks

From the repository root, with Python 3.10+ and Node.js installed:

```sh
python -m pip install playwright==1.66.0
python -m playwright install chromium
python .github/smoke/web.py
node --test tests/coverage.test.js tests/scheduling.test.js
```

With Chrome already installed, use `python .github/smoke/web.py --channel chrome`. The browser harness uses Playwright, the same test tool used for the storefront release checks. A successful run exits with status 0 and prints the tested routes, scenarios and time fixtures.

The 100-case matrix combines the 10 audited routes, including a nested 404, with the nine requested viewport sizes and an extra 320×480 viewport. It checks the header and content bounds, actual foreground hit targets, keyboard reachability of the last shop category, canonical URLs, Product JSON-LD, and the public contact links. It also checks the three wordmarks, both gallery views and their full-size links, and the filter kit preview. Cart tests use local storage only. The date cases use fixed times in Kolkata and Los Angeles.

The harness fulfills requests from the checked-out files and intercepts all other traffic. Every non-GET request fails the run. External fonts, charts and SDK requests are blocked. The matrix checks local icons. Keyboard tests exercise navigation dismissal, search, wishlist and back to top with the icon script blocked. Service, contact, callback and order tests intercept WhatsApp links and check the prefilled text without sending messages. Synthetic SDK responses cover bad credentials, connection errors, no devices and unavailable device reads. A simulated purifier checks all six filter rows, keyboard expansion, matching replacement links, offline recovery and the UV lock indicator. The auth fixture dispatches the local submit handler with empty fields, so it needs zero accounts, credentials or personal data. The harness verifies client behavior in Chromium. Run production smoke checks separately with read-only requests. Keep this harness in the dot-prefixed `.github` directory so it stays out of the Pages publication.
