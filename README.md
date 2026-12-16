# quote-to-invoice-desk

Kiln Quotes: a browser-only quote-to-cash desk for a fabrication workshop. Build an itemized quote, apply a discount and sales tax, record acceptance, convert it to one invoice, and track partial payments to a zero balance. All data is synthetic.

[![CI](https://github.com/iammehedi1/quote-to-invoice-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/iammehedi1/quote-to-invoice-desk/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/iammehedi1/quote-to-invoice-desk)](https://github.com/iammehedi1/quote-to-invoice-desk/releases) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Live demo:** https://iammehedi1.github.io/quote-to-invoice-desk/

![Invoice INV-001: three lines, $25.00 discount, 8.875% sales tax of $27.03, $331.63 total, $150.00 paid, $181.63 balance](docs/screenshot.webp)

## Why it exists

Small shops lose money between the quote and the payment: an invoice that does not match the quote the client accepted, tax computed on the wrong base or rounded per line, the same quote invoiced twice, or a payment recorded that is larger than what is owed. This demo keeps those rules in one tested module that the page runs unchanged.

## Quick start

```sh
git clone https://github.com/iammehedi1/quote-to-invoice-desk.git
cd quote-to-invoice-desk
npm test          # 18 tests, no dependencies to install
npm start         # serves on http://127.0.0.1:11702
```

Node 22+ for the tests, Python 3 for the static server. Use the browser print dialog for a paper copy of an invoice.

## Example output

`npm run sample` replays a fixed session through `project.mjs` and writes [`docs/sample-session.txt`](docs/sample-session.txt) and [`docs/sample-invoice.csv`](docs/sample-invoice.csv). CI regenerates both and fails on any difference.

```text
error issue   {"client":"Juniper Workshop","discount":"0.00","tax":"8.25"}   Add at least one line to issue a quote.
ok    issue   {"client":"Juniper Workshop","discount":"25.00","tax":"8.875"} QT-001 issued to Juniper Workshop.
error invoice {"id":"QT-001"}                                                An accepted quote can be invoiced once.
ok    invoice {"id":"QT-001"}                                                INV-001 created.
ok    pay     {"id":"QT-001","amount":"150.00"}                              Payment recorded. Amount due $181.63.
error pay     {"id":"QT-001","amount":"200.00"}                              Payment exceeds the outstanding balance.

Steel bracket, laser cut                   12              18.40             220.80
Powder coat, matte black                   12               6.15              73.80
Delivery                                    1              35.00              35.00
Discount                                25.00
Sales tax rate                         8.875%
Sales tax                               27.03
Invoice total                          331.63
```

## How it works

```mermaid
stateDiagram-v2
  [*] --> Draft: add / remove lines
  Draft --> Issued: issue (client, discount, tax rate) - lines snapshotted
  Issued --> Accepted: record acceptance
  Accepted --> Invoiced: create invoice (once, QT-n -> INV-n)
  Invoiced --> Invoiced: record payment (<= balance)
  Invoiced --> [*]: balance 0
```

- `project.mjs` holds the rules; the page (`app.mjs`), the tests and `scripts/sample.mjs` all import it.
- **Integer cents, integer tax rate.** Money is cents; the tax rate is stored in thousandths of a percent (8.875% is `8875`), so tax is `Math.round(taxable x rate / 100000)` with one rounding step.
- **Tax on the document, not per line.** Tax is charged on the subtotal after discount and rounded once, which is how most sales-tax regimes expect an invoice total to be built. Per-line rounding can drift by a cent per line.
- **Snapshots.** Issuing copies the draft lines into the quote, so later draft edits cannot change an issued quote or its invoice.
- **Validate, then mutate**, and the page commits each action to a `structuredClone` only on success.

## Business rules

| Rule | Behaviour | Test |
|---|---|---|
| Lines | Description 1-90 chars, qty 1-10,000, price with at most 2 decimals | `draft validation...` |
| Discount | Must leave a positive taxable amount | `draft validation...` |
| Sales tax | 0-25% with up to 3 decimals, on the discounted subtotal, rounded half-up once | `tax is charged on the discounted subtotal...`, `tax rate parsing...` |
| Lifecycle | Issued -> Accepted -> Invoiced; each step once, in order | `acceptance and single invoice...` |
| Payments | Only on an invoice; never above the balance; partial payments allowed | `partial payments export exact active balance` |
| CSV | Lines, discount, tax rate, tax, total, paid and balance | `invoice CSV lists...` |
| Property | 300 seeded random quotes: total = lines - discount + tax, tax within half a cent of exact, balance never negative | `property: random line sets...` |

## Tests and compatibility

| Check | Where | Version |
|---|---|---|
| `npm run coverage` (node:test, 18 tests incl. shared `ui.mjs` parser/CSV tests and error-display tests) | local and CI | Node 22 (CI), Node 24 (local) |
| `npm run sample` + `git diff --exit-code docs/` | CI | Node 22 |
| Browser: 1440x900 and 390x844, tab order, focus ring, 44px targets, contrast, quote-to-payment flow | local and published Pages URL | Playwright Chromium |
| `impeccable detect` design lint | local and published Pages URL | |

## Compared with real tools

QuickBooks, Xero, FreshBooks and Invoice Ninja handle tax jurisdictions, multiple rates per line, credit notes, sending, reminders and payment collection. Use them for real invoicing. This repo shows the core quote-to-invoice rules in one readable, tested file.

## Limits

- One user, one browser, `localStorage`. Nothing is emailed or charged.
- One tax rate per document, no tax-exempt lines, no currency other than USD.
- No credit notes or voids: an invoice can only be paid down.

## Related demos

- [wholesale-order-desk](https://github.com/iammehedi1/wholesale-order-desk): case-pack ordering with volume tiers and stock reservation.
- [returns-credit-console](https://github.com/iammehedi1/returns-credit-console): returns inspection and store credit at the price paid.
- [payout-reconciliation-desk](https://github.com/iammehedi1/payout-reconciliation-desk): matching processor payouts to the orders and refunds behind them.

## License

MIT. Fonts are under the SIL Open Font License; see `fonts/`.
