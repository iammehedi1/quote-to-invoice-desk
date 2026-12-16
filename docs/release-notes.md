# Release notes

## v1.1.1 - 2026-12-17

- Audit fixes across `project.mjs`, `ui.mjs` and `app.mjs` with regression tests; test count 18 to 24.
- Checks run locally (macOS, Node 24.24.0):
  - `npm test`: 24 tests pass.
  - `npm run coverage`: 24 tests pass; line coverage `project.mjs` 90.83%, `ui.mjs` 95.06%.
  - `npm run sample && git diff --exit-code docs/sample-session.txt docs/sample-invoice.csv`: output matches the committed files.
  - `node --check` on all root modules, `scripts/sample.mjs` and the test files: no errors.
- Not verified locally: GitHub Actions CI, browser/Playwright checks, `impeccable detect`, and the published Pages URL.

## v1.1.0 - 2026-12-16

- Tested commit: `93c1c68`. The commit that adds this file only changes docs and the Pages artifact name; CI runs on it as well.
- CI run: https://github.com/iammehedi1/quote-to-invoice-desk/actions/runs/49775853467 (test: success, pages: success)
- Pages: https://iammehedi1.github.io/quote-to-invoice-desk/ (deployed from GitHub Actions; previously the legacy branch build)

### Checks run locally (macOS, Node 23)

- `npm run coverage`: 16 tests pass; line coverage project.mjs 90.77%, ui.mjs 90.00%.
- `npm run sample`: regenerates the files under `docs/sample-*`.
- Playwright Chromium against `npm start` (127.0.0.1:11702) at 1440x900 and 390x844: no console errors, no horizontal scroll, no interactive target under 44px, no text under WCAG AA contrast (computed per element), visible focus on every tab stop, and a scripted flow: empty issue error inline, two lines, discount and 8.875% tax ($10.21 on $115.00), accept, invoice, overpayment blocked inline with aria-invalid, $30.00 payment, reload shows $95.21 due, CSV download named INV-001.csv, reset.
- `impeccable detect` on the local page: clean.

### Checks run in CI (ubuntu-latest, Node 22)

- `npm run coverage`
- `npm run sample && git diff --exit-code docs/`
- Pages artifact contains only the app files (tests, scripts and docs are not published; `project.test.mjs` returns 404).

### Published URL verification

- `curl` 200 for the page, CSS, modules and fonts.
- The same Playwright checks and scripted flow against the published URL: all passed.
- `impeccable detect https://iammehedi1.github.io/quote-to-invoice-desk/`: clean.

### Not covered

- Browsers other than Chromium; no screen reader run (names and roles checked through the DOM only).
