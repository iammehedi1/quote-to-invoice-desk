import { badge, button, cell, cents, field, form, get, money, requiredText, requireThat, serial, summary, table, whole } from './ui.mjs';

export const slug = 'quote-to-invoice-desk';

export function seed() {
  return { draft: [], quotes: [], next: 1 };
}

export const subtotal = lines => lines.reduce((sum, line) => sum + line.price * line.qty, 0);
export const paid = quote => quote.payments.reduce((sum, value) => sum + value, 0);
export const balance = quote => quote.total - paid(quote);

export function apply(state, action, input) {
  if (action === 'line') {
    const description = requiredText(input.description, 'Line description', 90);
    const qty = whole(input.qty, 'Quantity', 1, 10000);
    const price = cents(input.price, 'Unit price');
    state.draft.push({ description, qty, price });
    return 'Line added to the draft.';
  }
  if (action === 'remove') {
    const index = whole(input.id, 'Line number', 1, state.draft.length) - 1;
    state.draft.splice(index, 1);
    return 'Line removed.';
  }
  if (action === 'issue') {
    requireThat(state.draft.length > 0, 'Add at least one line to issue a quote.');
    const client = requiredText(input.client, 'Client name', 80);
    const discount = cents(input.discount, 'Discount', 0);
    const total = subtotal(state.draft) - discount;
    requireThat(total > 0, 'The discount must leave a positive quote total.');
    const id = serial('QT', state.next++);
    state.quotes.unshift({ id, client, discount, total, lines: structuredClone(state.draft),
      state: 'Issued', invoice: '', payments: [] });
    state.draft = [];
    return `${id} issued to ${client}.`;
  }

  const quote = get(state.quotes, input.id, 'quote');
  if (action === 'accept') {
    requireThat(quote.state === 'Issued', 'Only an issued quote can be accepted.');
    quote.state = 'Accepted';
    return `${quote.id} accepted.`;
  }
  if (action === 'invoice') {
    requireThat(quote.state === 'Accepted' && !quote.invoice, 'An accepted quote can be invoiced once.');
    quote.invoice = quote.id.replace('QT', 'INV');
    quote.state = 'Invoiced';
    return `${quote.invoice} created.`;
  }
  requireThat(action === 'pay' && quote.invoice, 'Create an invoice before recording payments.');
  const value = cents(input.amount, 'Payment amount');
  requireThat(value <= balance(quote), 'Payment exceeds the outstanding balance.');
  quote.payments.push(value);
  return `Payment recorded. Amount due ${money(balance(quote))}.`;
}

export function view(state) {
  const invoices = state.quotes.filter(quote => quote.invoice);
  return {
    facts: [['Quotes issued', state.quotes.length], ['Open invoices', invoices.filter(q => balance(q)).length],
      ['Outstanding', money(invoices.reduce((sum, q) => sum + balance(q), 0))]],
    panels: [
      { title: 'Itemized draft', hint: 'Add each material, fabrication task or delivery line separately.',
        content: table(['Description', 'Qty', 'Unit', 'Amount', ''], state.draft.map((line, index) => [
          cell(line.description), line.qty, money(line.price), money(line.qty * line.price), button('remove', 'Remove', index + 1),
        ]), 'Add a line to start.') + form('line', [
          field('description', 'Line description'), field('qty', 'Quantity', { type: 'number', value: 1, min: 1 }),
          field('price', 'Unit price (USD)', { type: 'number', min: 0.01, step: 0.01 }),
        ], 'Add line') },
      { title: 'Issue quote', hint: 'The quote locks the item prices and discount.',
        content: summary([['Draft subtotal', money(subtotal(state.draft))]]) + form('issue', [
          field('client', 'Client name', { value: 'Juniper Workshop' }),
          field('discount', 'Discount (USD)', { type: 'number', value: '0.00', min: 0, step: 0.01 }),
        ], 'Issue quote') },
      { title: 'Quotes and invoices', wide: true, content: table(['Reference', 'Client', 'Total', 'Paid', 'Status', 'Next action'], state.quotes.map(q => [
        cell(q.invoice || q.id), cell(q.client), money(q.total), money(paid(q)),
        badge(q.invoice ? (balance(q) ? `${money(balance(q))} due` : 'Paid in full') : q.state),
        q.state === 'Issued' ? button('accept', 'Record acceptance', q.id) : q.state === 'Accepted' ? button('invoice', 'Create invoice', q.id)
          : `${balance(q) ? form('pay', [field('amount', 'Payment amount', {type:'number',min:.01,step:.01})], 'Record payment', q.id) : ''}${button('export', 'Invoice CSV', q.id)}`,
      ])) },
    ],
  };
}

export function exportRows(state, input) {
  const quote = get(state.quotes, input.id, 'invoice');
  requireThat(quote.invoice, 'Create the invoice before downloading.');
  const dollars = value => (value / 100).toFixed(2);
  return { name: quote.invoice, rows: [
    ['Invoice', quote.invoice, 'Client', quote.client],
    ['Description', 'Qty', 'Unit price (USD)', 'Line amount (USD)'],
    ...quote.lines.map(line => [line.description, line.qty, dollars(line.price), dollars(line.qty * line.price)]),
    ['Discount', dollars(quote.discount)], ['Invoice total', dollars(quote.total)],
    ['Paid', dollars(paid(quote))], ['Balance', dollars(balance(quote))],
  ] };
}
