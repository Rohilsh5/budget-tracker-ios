'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../prototype/budget.js');

const expense = (over = {}) => ({
  id: 'a', type: 'expense', cents: 1000, category: 'Groceries', note: '', date: '2026-12-05', ...over,
});

test('amounts become whole cents', () => {
  assert.equal(B.parseAmount('12'), 1200);
  assert.equal(B.parseAmount('12.5'), 1250);
  assert.equal(B.parseAmount(' $1,234.50 '), 123450);
  assert.equal(B.parseAmount('19.99'), 1999);
});

test('bad amounts are rejected', () => {
  for (const bad of ['', '0', '-5', '1.234', '1,23', '1e5', 'abc', '12abc', '99999999']) {
    assert.equal(B.parseAmount(bad), null, bad);
  }
});

test('impossible dates are rejected', () => {
  assert.equal(B.isDate('2028-02-29'), true);
  assert.equal(B.isDate('2026-02-29'), false);
  assert.equal(B.isDate('2026-13-01'), false);
  assert.equal(B.isDate('5/12/2026'), false);
});

test('months roll over at the end of a year', () => {
  assert.equal(B.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(B.shiftMonth('2027-01', -1), '2026-12');
  assert.equal(B.shiftMonth('2026-03', -5), '2025-10');
});

test('totals separate income from spending without rounding drift', () => {
  const list = [expense({ cents: 10 }), expense({ cents: 20 }), expense({ type: 'income', category: '', cents: 100 })];
  assert.deepEqual(B.totals(list), { income: 100, spent: 30, net: 70 });
});

test('a category is over only once spending passes its budget', () => {
  const at = B.categoryReport([expense({ cents: 5000 })], { Groceries: 5000 })[0];
  const past = B.categoryReport([expense({ cents: 5001 })], { Groceries: 5000 })[0];
  assert.equal(at.over, false);
  assert.equal(at.percent, 100);
  assert.equal(past.over, true);
  assert.equal(past.left, -1);
});

test('history covers the right months, oldest first', () => {
  const result = B.history([expense({ date: '2026-11-30' }), expense()], '2027-01', 3);
  assert.deepEqual(result.map((r) => [r.month, r.spent]), [['2026-11', 1000], ['2026-12', 1000], ['2027-01', 0]]);
});

test('tampered or corrupt saved data is dropped', () => {
  const state = B.cleanState({
    budgets: { Groceries: -1, Bills: 2000, Unknown: 5 },
    transactions: [
      expense(), null, 'text',
      expense({ cents: 1.5 }), expense({ cents: -4 }), expense({ category: 'Hacked' }),
      expense({ date: 'yesterday' }), expense({ note: 'x'.repeat(61) }),
    ],
  });
  assert.equal(state.transactions.length, 1);
  assert.equal(state.budgets.Groceries, 0);
  assert.equal(state.budgets.Bills, 2000);
  assert.equal('Unknown' in state.budgets, false);
  assert.deepEqual(B.cleanState(null).transactions, []);
});
