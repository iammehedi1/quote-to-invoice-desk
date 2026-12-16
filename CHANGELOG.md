# Changelog

## 1.1.1 - 2026-12-16

- Validation reports every invalid field through `validate` in `project.mjs`, and `apply` uses the same checks. Every invalid field gets `aria-invalid="true"` and馥 an `aria-describedby` pointing at its own message; valid fields lose stale attributes. The error summary is placed inside the form or action container and receives focus.
- Tests: added per-field validation tests and an `app.test.mjs` DOM-stub test (18 tests total). Local `npm run coverage` and `npm run sample` pass; CI, browser and published URL checks are not run yet.

## 1.1.0 - 2026-12-16

- Sales tax: rate field (0-25%, up to 3 decimals) charged on the discounted subtotal and rounded once; shown on the quote/invoice and exported in the CSV.
- Discount shown as a negative amount; numeric table columns right-aligned.
- Errors appear next to the form that caused them with `aria-invalid`, as well as in the status toast.
- Removed the one-sided stripe on the selected file; file buttons, header link and all controls are 44px targets; background moved off the generic warm grey; synthetic-data note and "Reset demo data".
- Tests: 2 to 16, including a seeded 300-quote property test and shared `ui.mjs` tests.
- `scripts/sample.mjs` writes `docs/sample-session.txt` and `docs/sample-invoice.csv`; CI fails if they drift.
- CI: one workflow with cancel-in-progress; Pages deployed from Actions with only the app files; artifact named per run attempt. MIT LICENSE added.

## 1.0.0 - 2026-12-09

- First public version: draft lines, discount, issue, accept, single invoice, partial payments, CSV and print.
