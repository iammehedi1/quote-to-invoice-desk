import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, balance, exportRows, seed } from './project.mjs';

function issued() {
  const state = seed();
  apply(state, 'line', { description: 'Fabrication', qty: 2, price: '49.99' });
  apply(state, 'line', { description: 'Delivery', qty: 1, price: '20.02' });
  apply(state, 'issue', { client: 'Juniper', discount: '20.00' });
  return state;
}
test('acceptance and single invoice protect a frozen issued quote', () => {
  const state = issued();
  const id = 'QT-001';
  assert.equal(state.quotes[0].total, 10000);
  assert.throws(() => apply(state, 'invoice', { id }), /accepted/);
  apply(state, 'accept', { id });
  apply(state, 'invoice', { id });
  assert.throws(() => apply(state, 'invoice', { id }), /once/);
});
test('partial payments export exact active balance', () => {
  const state = issued();
  const id = 'QT-001';
  apply(state, 'accept', { id });
  apply(state, 'invoice', { id });
  apply(state, 'pay', { id, amount: '35.01' });
  assert.equal(balance(state.quotes[0]), 6499);
  assert.throws(() => apply(state, 'pay', { id, amount: '65.00' }), /outstanding/);
  apply(state, 'pay', { id, amount: '64.99' });
  assert.deepEqual(exportRows(state, { id }).rows.at(-1), ['Balance', '0.00']);
});
