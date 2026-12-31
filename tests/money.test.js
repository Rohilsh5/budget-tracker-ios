'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../prototype/money.js');
const sampleStatement = require('../prototype/sample.js');

const row = (date, cents, desc) => ({ date, cents, desc, ...M.identify(desc, cents) });

test('dates: Australian styles, day first', () => {
  assert.equal(M.parseDate('05/12/2026'), '2026-12-05');
  assert.equal(M.parseDate('5 Dec 26'), '2026-12-05');
  assert.equal(M.parseDate('2026-12-05'), '2026-12-05');
  assert.equal(M.parseDate('31/02/2026'), null);
  assert.equal(M.parseDate('hello'), null);
});

test('money: signs, brackets, commas and DR/CR', () => {
  assert.equal(M.parseMoney('-$1,234.50'), -123450);
  assert.equal(M.parseMoney('(12.00)'), -1200);
  assert.equal(M.parseMoney('45.1 DR'), -4510);
  assert.equal(M.parseMoney('+3.99'), 399);
  for (const bad of ['', 'abc', '1.234', '1,2', '.', '-']) assert.equal(M.parseMoney(bad), null, bad);
});

test('months clamp to the last day', () => {
  assert.equal(M.addMonth('2027-01-31'), '2027-02-28');
  assert.equal(M.addMonth('2026-12-15'), '2027-01-15');
});

test('statement with no header row', () => {
  const s = M.readStatement('31/12/2026,"-12.50","COLES 0456 SYDNEY NSW, AU","+900.10"\n30/12/2026,"+50.00","Transfer from Sam","+912.60"');
  assert.equal(s.transactions.length, 2);
  assert.equal(s.transactions[0].cents, -1250);
  assert.equal(s.transactions[0].merchant, 'Coles');
  assert.deepEqual(s.balance, { cents: 90010, date: '2026-12-31' });
});

test('statement with separate debit and credit columns, oldest first', () => {
  const s = M.readStatement('Bank Account,Date,Narrative,Debit Amount,Credit Amount,Balance\r\n1,01/12/2026,SALARY ACME,,2000.00,2100.00\r\n1,02/12/2026,"SQ *BEAN CAFE",6.50,,2093.50\r\n1,bad,row,1,,1');
  assert.deepEqual(s.transactions.map((t) => [t.cents, t.category]), [[200000, 'Income'], [-650, 'Eating out']]);
  assert.equal(s.balance.cents, 209350);
  assert.equal(s.skipped, 1);
});

test('files that are not statements give a clear error', () => {
  assert.ok(M.readStatement('').error);
  assert.ok(M.readStatement('name,colour\nSam,blue').error);
});

test('overlapping statements do not double up, but real repeats are kept', () => {
  const coffee = row('2026-12-01', -500, 'BEAN CAFE');
  const result = M.merge([coffee, coffee], [coffee, coffee, coffee, row('2026-12-02', -500, 'BEAN CAFE')]);
  assert.equal(result.added, 2);
  assert.equal(result.all.length, 4);
});

test('merchant names lose card numbers and locations', () => {
  assert.equal(M.cleanMerchant('VISA DEBIT PURCHASE CARD 1234 BEAN CAFE NEWTOWN NSW AUS'), 'Bean Cafe Newtown');
  assert.equal(M.cleanMerchant('CORNER STORE Value Date: 01/12/2026'), 'Corner Store');
});

test('refunds reduce spending and transfers are left out', () => {
  const list = [row('2026-12-01', -5000, 'KMART 1'), row('2026-12-02', 2000, 'KMART 1'), row('2026-12-02', -90000, 'TRANSFER TO SAVINGS')];
  const spend = M.spendByCategory(list, '2026-12-01', '2026-12-31');
  assert.equal(spend.Shopping, 3000);
  assert.equal(Object.values(spend).reduce((a, b) => a + b), 3000);
});

test('price rises are found, varying bills are not called price rises', () => {
  const list = [
    ...['09', '10', '11', '12'].map((m, i) => row('2026-' + m + '-05', i < 2 ? -1000 : -1200, 'STREAMBOX')),
    ...['09', '10', '11', '12'].map((m, i) => row('2026-' + m + '-09', -8000 - i * 300, 'CITY ENERGY')),
  ];
  const found = M.recurring(list, '2026-12-20');
  const box = found.find((r) => r.merchant === 'Streambox');
  assert.deepEqual(box.rise, { from: 1000, yearly: 2400 });
  assert.equal(box.next, '2027-01-05');
  assert.equal(found.find((r) => r.merchant === 'City Energy').rise, null);
});

test('a cancelled subscription drops off', () => {
  const list = ['05', '06', '07'].map((m) => row('2026-' + m + '-05', -1000, 'STREAMBOX'));
  assert.equal(M.recurring(list, '2026-12-20').length, 0);
});

test('safe to spend takes off bills and savings due before payday', () => {
  const list = [
    ...['2026-11-20', '2026-12-04', '2026-12-18'].map((d) => row(d, 200000, 'SALARY ACME')),
    ...['2026-09-25', '2026-10-25', '2026-11-25'].map((d) => row(d, -5000, 'CORNER GYM')),
    row('2026-12-22', -1000, 'BEAN CAFE'),
  ];
  const s = M.safeToSpend(list, 65000, 10000);
  assert.equal(s.until, '2027-01-01');
  assert.equal(s.days, 10);
  assert.equal(s.bills, 5000);
  assert.equal(s.perDay, 5000);
  assert.equal(M.safeToSpend(list, 1000, 10000).perDay, 0);
});

test('a chosen category applies to every visit', () => {
  const list = M.applyChoices([row('2026-12-01', -100, 'MYSTERY SHOP'), row('2026-12-02', -100, 'MYSTERY SHOP')], { 'Mystery Shop': 'Fun' });
  assert.ok(list.every((t) => t.category === 'Fun'));
});

test('corrupt saved data is dropped', () => {
  const s = M.cleanState({
    transactions: [row('2026-12-01', -100, 'OK SHOP'), null, { date: 'x' }, { ...row('2026-12-01', -100, 'A'), category: 'Hacked' }],
    choices: { A: 'Nope', B: 'Fun' }, balance: { cents: 'lots' }, saving: -4,
  });
  assert.equal(s.transactions.length, 1);
  assert.deepEqual(s.choices, { B: 'Fun' });
  assert.equal(s.balance, null);
  assert.equal(s.saving, 0);
});

test('the sample statement exercises every feature', () => {
  for (const today of ['2026-12-31', '2027-03-01']) {
    const s = M.readStatement(sampleStatement(today, M.addDays));
    assert.equal(s.skipped, 0);
    assert.equal(s.transactions.filter((t) => t.category === 'Other').length, 0);
    const safe = M.safeToSpend(s.transactions, s.balance.cents, 20000);
    assert.ok(safe.pay && safe.perDay > 0 && safe.upcoming.length > 0);
    assert.equal(M.recurring(s.transactions, today).filter((r) => r.rise).length, 2);
    assert.ok(M.savingTips(s.transactions).length >= 5);
  }
});

test('cash flow: ignores transfers, other dates, and counts refunds as less spending', () => {
  const list = [
    row('2026-11-30', -9900, 'COLES 0456'),
    row('2026-12-01', 200000, 'SALARY ACME'),
    row('2026-12-02', -5000, 'COLES 0456'),
    row('2026-12-03', 1000, 'COLES 0456'),
    row('2026-12-04', -10000, 'TRANSFER TO SAVINGS'),
  ];
  assert.deepEqual(M.cashFlow(list, '2026-12-01', '2026-12-31'), { moneyIn: 200000, moneyOut: 4000, left: 196000 });
});
