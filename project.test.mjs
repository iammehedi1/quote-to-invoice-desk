import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, balance, exportRows, formatRate, paid, seed, subtotal, tax, taxRate, validate, view } from './project.mjs';
import { prng } from './prng.mjs';

function issued(extra = {}) {
  const state = seed();
  apply(state, 'line', { description: 'Fabrication', qty: 2, price: '49.99' });
  apply(state, 'line', { description: 'Delivery', qty: 1, price: '20.02' });
  apply(state, 'issue', { client: 'Juniper', discount: '20.00', ...extra });
  return state;
}
const invoiced = extra => {
  const state = issued(extra);
  apply(state, 'accept', { id: 'QT-001' });
  apply(state, 'invoice', { id: 'QT-001' });
  return state;
};

test('acceptance and single invoice protect a frozen issued quote', () => {
  const state = issued();
  const id = 'QT-001';
  assert.equal(state.quotes[0].total, 10000);
  assert.throws(() => apply(state, 'invoice', { id }), /accepted/);
  assert.throws(() => apply(state, 'pay', { id, amount: '1.00' }), /invoice before/);
  apply(state, 'accept', { id });
  assert.throws(() => apply(state, 'accept', { id }), /issued quote/);
  apply(state, 'invoice', { id });
  assert.throws(() => apply(state, 'invoice', { id }), /once/);
  assert.equal(state.quotes[0].invoice, 'INV-001');
});

test('issuing snapshots the lines and clears the draft', () => {
  const state = issued();
  assert.deepEqual(state.draft, []);
  state.quotes[0].lines[0].price = 1; // the draft can no longer reach the issued copy
  apply(state, 'line', { description: 'Rework', qty: 1, price: '5.00' });
  assert.equal(state.quotes[0].total, 10000);
});

test('partial payments export exact active balance', () => {
  const state = invoiced();
  const id = 'QT-001';
  apply(state, 'pay', { id, amount: '35.01' });
  assert.equal(balance(state.quotes[0]), 6499);
  assert.throws(() => apply(state, 'pay', { id, amount: '65.00' }), /outstanding/);
  apply(state, 'pay', { id, amount: '64.99' });
  assert.deepEqual(exportRows(state, { id }).rows.at(-1), ['Balance', '0.00']);
  assert.throws(() => apply(state, 'pay', { id, amount: '0.01' }), /outstanding/);
});

test('tax is charged on the discounted subtotal and rounded half-up once', () => {
  // $100.00 taxable at 8.25% = $8.25 exactly
  assert.equal(invoiced({ tax: '8.25' }).quotes[0].total, 10825);
  // $100.00 at 8.875% = 887.5 cents -> 888
  const state = invoiced({ tax: '8.875' });
  assert.equal(state.quotes[0].tax, 888);
  assert.equal(state.quotes[0].total, 10888);
  assert.equal(tax(1, 50000 / 2), 0); // 0.25 cent rounds down
  assert.equal(tax(2, 25000), 1); // 0.5 cent rounds up
  assert.equal(tax(0, 8250), 0);
});

test('tax rate parsing accepts 0 to 25% with up to three decimals', () => {
  assert.equal(taxRate('0'), 0);
  assert.equal(taxRate('7.5'), 7500);
  assert.equal(taxRate('25'), 25000);
  for (const bad of ['25.001', '-1', '8.2501', 'abc', '', '1e2']) assert.throws(() => taxRate(bad), /tax/, bad);
  assert.equal(formatRate(8875), '8.875%');
  assert.equal(formatRate(7500), '7.5%');
});

test('invoice CSV lists lines, discount, tax, total, paid and balance', () => {
  const state = invoiced({ tax: '8.875' });
  apply(state, 'pay', { id: 'QT-001', amount: '50.00' });
  const rows = exportRows(state, { id: 'QT-001' }).rows;
  assert.deepEqual(rows.slice(2, 4), [['Fabrication', 2, '49.99', '99.98'], ['Delivery', 1, '20.02', '20.02']]);
  assert.deepEqual(rows.slice(4), [['Discount', '20.00'], ['Sales tax rate', '8.875%'], ['Sales tax', '8.88'], ['Invoice total', '108.88'], ['Paid', '50.00'], ['Balance', '58.88']]);
  assert.throws(() => exportRows(issued(), { id: 'QT-001' }), /Create the invoice/);
});

test('draft validation: text, quantity, price, discount and line removal', () => {
  const state = seed();
  assert.throws(() => apply(state, 'issue', { client: 'A', discount: '0' }), /at least one line/);
  assert.throws(() => apply(state, 'line', { description: ' ', qty: 1, price: '1.00' }), /line description/);
  assert.throws(() => apply(state, 'line', { description: 'x', qty: 10001, price: '1.00' }), /whole number/);
  assert.throws(() => apply(state, 'line', { description: 'x', qty: 1, price: '1.005' }), /two decimal/);
  apply(state, 'line', { description: 'Plate', qty: 3, price: '10.00' });
  assert.throws(() => apply(state, 'issue', { client: 'A', discount: '30.00', tax: '0' }), /positive quote total/);
  assert.throws(() => apply(state, 'remove', { id: 2 }), /Line number/);
  apply(state, 'remove', { id: 1 });
  assert.deepEqual(state.draft, []);
});

test('view escapes client and line text', () => {
  const state = seed();
  apply(state, 'line', { description: '<img src=x onerror=alert(1)>', qty: 1, price: '1.00' });
  apply(state, 'issue', { client: '<b>Evil</b>', discount: '0', tax: '0' });
  const html = view(state);
  assert.ok(!html.includes('<img src=x') && !html.includes('<b>Evil'));
});

test('property: random line sets and payments keep total = lines - discount + tax and never overpay', () => {
  for (let run = 1; run <= 300; run++) {
    const random = prng(run);
    const state = seed();
    const n = 1 + Math.floor(random() * 6);
    for (let i = 0; i < n; i++) {
      const price = 1 + Math.floor(random() * 500000);
      apply(state, 'line', { description: `Line ${i}`, qty: 1 + Math.floor(random() * 50), price: (price / 100).toFixed(2) });
    }
    const sub = subtotal(state.draft);
    const discount = Math.floor(random() * (sub - 1));
    const rate = Math.floor(random() * 25001);
    apply(state, 'issue', { client: 'C', discount: (discount / 100).toFixed(2), tax: (rate / 1000).toFixed(3) });
    const quote = state.quotes[0];
    assert.equal(quote.total, sub - discount + tax(sub - discount, rate));
    assert.ok(Math.abs(quote.tax * 100000 - (sub - discount) * rate) <= 50000, `run ${run}: tax off by more than half a cent`);
    apply(state, 'accept', { id: quote.id });
    apply(state, 'invoice', { id: quote.id });
    for (let p = 0; p < 8; p++) {
      const amount = 1 + Math.floor(random() * quote.total);
      try { apply(state, 'pay', { id: quote.id, amount: (amount / 100).toFixed(2) }); }
      catch (error) { assert.match(error.message, /outstanding/); }
      assert.ok(balance(quote) >= 0 && paid(quote) <= quote.total);
    }
  }
});

test('validation reports every invalid field separately', () => {
  const state = seed();
  const lineErrors = validate(state, 'line', { description: '', qty: '0', price: '' });
  assert.deepEqual(lineErrors.map(item => item.field), ['description', 'qty', 'price']);
  assert.deepEqual(validate(state, 'line', { description: 'Steel bracket', qty: 12, price: '18.40' }), []);
  const issueErrors = validate(state, 'issue', { client: '', discount: '0.00', tax: '' });
  assert.deepEqual(issueErrors.map(item => item.field), [undefined, 'client', 'tax']);
  apply(state, 'line', { description: 'Steel bracket', qty: 1, price: '1.00' });
  assert.deepEqual(validate(state, 'issue', { client: 'Juniper Workshop', discount: '2.00', tax: '8.875' }), [{ field: 'discount', message: 'The discount must leave a positive quote total.' }]);
});

test('empty draft issue validation does not report a discount error', () => {
  assert.deepEqual(validate(seed(), 'issue', { client: 'Juniper Workshop', discount: '0.00', tax: '8.25' }),
    [{ message: 'Add at least one line to issue a quote.' }]);
});

test('tax rounds large taxable totals exactly', () => {
  const state = seed();
  apply(state, 'line', { description: 'Large fabrication run', qty: 9000, price: '9999999.99' });
  apply(state, 'line', { description: 'Balance line', qty: 1, price: '90.02' });
  apply(state, 'issue', { client: 'Juniper Workshop', discount: '0', tax: '24.999' });
  const quote = state.quotes[0];
  assert.equal(quote.total - quote.tax, 9000000000002);
  assert.equal(quote.tax, 2249910000000);
  assert.equal(quote.total, 11249910000002);
});

test('view escapes a stored line quantity that is not numeric', () => {
  const state = seed();
  apply(state, 'line', { description: 'Plate', qty: 1, price: '1.00' });
  state.draft[0].qty = '<img src=x onerror=alert(1)>';
  const html = view(state);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});
