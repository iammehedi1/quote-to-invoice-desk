import { badge, button, cell, cents, field, form, get, money, requiredText, requireThat, serial, summary, table, whole } from './ui.mjs';

export const slug = 'quote-to-invoice-desk';

export function seed() {
  return { draft: [], quotes: [], next: 1 };
}

export const subtotal = lines => lines.reduce((sum, line) => sum + line.price * line.qty, 0);
export const paid = quote => quote.payments.reduce((sum, value) => sum + value, 0);
export const balance = quote => quote.total - paid(quote);

// Tax rate is held in thousandths of a percent (8.875% -> 8875) so it stays an integer.
export function taxRate(value) {
  const text = String(value ?? '').trim();
  requireThat(/^\d{1,2}(\.\d{1,3})?$/.test(text), 'Enter the sales tax rate as a percentage with up to three decimals.');
  const [whole, fraction = ''] = text.split('.');
  const rate = Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));
  requireThat(rate <= 25000, 'Sales tax cannot exceed 25%.');
  return rate;
}

// Tax is charged on the discounted subtotal and rounded half-up once, on the document total.
export const tax = (taxable, rate) => Math.round(taxable * rate / 100000);
export const formatRate = rate => `${(rate / 1000).toFixed(3).replace(/\.?0+$/, '')}%`;

export function apply(state, action, input) {
  if (action === 'open-draft') {
    state.activeQuote = '';
    return 'Draft quote opened.';
  }
  if (action === 'open-quote') {
    const quote = get(state.quotes, input.id, 'quote');
    state.activeQuote = quote.id;
    return `Opened ${quote.invoice || quote.id}.`;
  }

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
    const rate = taxRate(input.tax ?? '0');
    const taxable = subtotal(state.draft) - discount;
    requireThat(taxable > 0, 'The discount must leave a positive quote total.');
    const taxAmount = tax(taxable, rate);
    const total = taxable + taxAmount;
    const id = serial('QT', state.next++);
    state.quotes.unshift({ id, client, discount, rate, tax: taxAmount, total, lines: structuredClone(state.draft),
      state: 'Issued', invoice: '', payments: [] });
    state.draft = [];
    state.activeQuote = id;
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
  const chosen = state.activeQuote ? state.quotes.find(quote=>quote.id===state.activeQuote) : null;
  const lines = chosen?.lines ?? state.draft;
  const ref = chosen ? chosen.invoice || chosen.id : 'Draft';
  const due = chosen?.invoice ? balance(chosen) : null;
  const status = chosen ? (chosen.invoice ? due ? `${money(due)} due` : 'Paid in full' : chosen.state) : 'Draft quote';
  return `<div class="files"><nav aria-label="Quote files"><h2>Fabrication files</h2>${button('open-draft','New draft','','new-draft')}
    <ul>${state.quotes.map(q=>`<li class="${q.id===chosen?.id?'selected':''}">${button('open-quote',q.invoice||q.id,q.id)}<span>${cell(q.client)}</span></li>`).join('')}</ul>
    </nav><article class="document"><header class="doc-header"><div><h1 tabindex="-1">${chosen?.invoice?'Invoice':'Quote'}</h1><p>Independent fabrication workshop</p></div>
      <div class="reference"><strong>${cell(ref)}</strong><span>${cell(status)}</span></div></header>
      ${chosen?`<div class="customer"><small>Prepared for</small><strong>${cell(chosen.client)}</strong></div>`:''}
      ${table(['Description','Qty','Unit price','Line amount',...(chosen?[]:['Edit'])],lines.map((line,index)=>[
        cell(line.description),line.qty,money(line.price),money(line.qty*line.price),...(chosen?[]:[button('remove','Remove',index+1)]),
      ]),'Add a line to start this quote.')}
      ${!chosen?form('line',[field('description','Line description'),field('qty','Quantity',{type:'number',min:1,value:1}),
        field('price','Unit price (USD)',{type:'number',min:.01,step:.01})],'Add line'):''}
      <div class="document-total">${summary(chosen?[
        ['Subtotal',money(subtotal(lines))],['Discount',money(-chosen.discount)],
        ...(chosen.rate?[[`Sales tax ${formatRate(chosen.rate)}`,money(chosen.tax)]]:[]), [chosen.invoice?'Invoice total':'Quote total',money(chosen.total)],
        ...(chosen.invoice?[['Paid',money(paid(chosen))],['Balance',money(due)]]:[]),
      ]:[['Draft subtotal',money(subtotal(lines))]])}</div>
      ${!chosen?`<section class="doc-signature"><h2>Issue quote</h2>${form('issue',[field('client','Client name',{value:'Juniper Workshop'}),
        field('discount','Discount (USD)',{type:'number',value:'0.00',min:0,step:.01}),
        field('tax','Sales tax (%)',{type:'number',value:'8.25',min:0,max:25,step:.001,hint:'Charged on the subtotal after discount'})],'Issue quote')}</section>`
        :chosen.state==='Issued'?`<section class="doc-signature"><h2>Acceptance</h2><p>Record that the client accepted this exact quote.</p>${button('accept','Record acceptance',chosen.id,'primary')}</section>`
        :chosen.state==='Accepted'?`<section class="doc-signature"><h2>Accepted quote</h2>${button('invoice','Create invoice',chosen.id,'primary')}</section>`
        :`<section class="doc-signature"><h2>Payment ledger</h2>
          ${table(['Entry','Amount'],chosen.payments.map((amount,i)=>[`Payment ${i+1}`,money(amount)]),'No payments recorded.')}
          ${due?form('pay',[field('amount','Payment amount',{type:'number',min:.01,step:.01})],'Record payment',chosen.id):''}
          <div class="toolbar">${button('export','Invoice CSV',chosen.id)}${button('print','Print invoice')}</div></section>`}
    </article></div>`;
}

export function exportRows(state, input) {
  const quote = get(state.quotes, input.id, 'invoice');
  requireThat(quote.invoice, 'Create the invoice before downloading.');
  const dollars = value => (value / 100).toFixed(2);
  return { name: quote.invoice, rows: [
    ['Invoice', quote.invoice, 'Client', quote.client],
    ['Description', 'Qty', 'Unit price (USD)', 'Line amount (USD)'],
    ...quote.lines.map(line => [line.description, line.qty, dollars(line.price), dollars(line.qty * line.price)]),
    ['Discount', dollars(quote.discount)], ['Sales tax rate', formatRate(quote.rate ?? 0)], ['Sales tax', dollars(quote.tax ?? 0)], ['Invoice total', dollars(quote.total)],
    ['Paid', dollars(paid(quote))], ['Balance', dollars(balance(quote))],
  ] };
}
