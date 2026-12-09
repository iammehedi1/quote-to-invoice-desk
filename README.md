# Kiln Quotes

An itemized quote, acceptance, invoice and payment workflow for a fictional fabrication shop. All records stay in this browser. Money is stored in integer cents and issued quotes retain price snapshots.

[Open the demo](https://iammehedi1.github.io/quote-to-invoice-desk/) · [CI runs](https://github.com/iammehedi1/quote-to-invoice-desk/actions)

Try a $50.00 fabrication line and $20.00 delivery line. Apply a $5.00 discount, issue and accept the quote, create the invoice and make a $30.00 payment. Reload to see the $35.00 balance, then inspect the invoice CSV.

Use `npm test` for domain tests and `npm start` with Python 3 to serve locally at `http://localhost:8000`. Acceptance and payment actions record synthetic events. Use the browser print dialog for a print-friendly view.
