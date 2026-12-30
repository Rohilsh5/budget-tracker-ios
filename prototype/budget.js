/*
 * Budget calculations. No DOM access, so every rule here can be unit tested
 * and ported to Swift later.
 *
 * Money is always held as whole cents. Floating point dollars drift
 * (0.1 + 0.2 !== 0.3), which is not acceptable in a budget.
 */
(function (root) {
  'use strict';

  const CATEGORIES = ['Groceries', 'Transport', 'Eating out', 'Bills', 'Fun', 'Other'];
  const MAX_CENTS = 100000000; // $1,000,000.00
  const MAX_NOTE = 60;

  /** Turns "$1,234.50" into 123450. Returns null for anything that isn't a positive amount. */
  function parseAmount(text) {
    const clean = String(text).trim().replace(/^\$\s*/, '');
    if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(clean)) return null;
    const [dollars, cents = ''] = clean.replace(/,/g, '').split('.');
    const total = Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
    return total > 0 && total <= MAX_CENTS ? total : null;
  }

  function formatCents(cents) {
    return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(cents / 100);
  }

  /** Checks for a real calendar date in YYYY-MM-DD form. */
  function isDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }

  /** Moves a "YYYY-MM" month forwards or backwards. */
  function shiftMonth(month, by) {
    const [y, m] = month.split('-').map(Number);
    const index = y * 12 + (m - 1) + by;
    return Math.floor(index / 12) + '-' + String((index % 12) + 1).padStart(2, '0');
  }

  function isTransaction(t) {
    return Boolean(t) && typeof t === 'object' &&
      typeof t.id === 'string' && t.id.length > 0 &&
      Number.isInteger(t.cents) && t.cents > 0 && t.cents <= MAX_CENTS &&
      isDate(t.date) &&
      typeof t.note === 'string' && t.note.length <= MAX_NOTE &&
      (t.type === 'income' || (t.type === 'expense' && CATEGORIES.includes(t.category)));
  }

  /** Treats saved data as untrusted: keeps valid records and drops the rest. */
  function cleanState(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const saved = source.budgets && typeof source.budgets === 'object' ? source.budgets : {};
    const budgets = {};
    for (const name of CATEGORIES) {
      const value = saved[name];
      budgets[name] = Number.isInteger(value) && value >= 0 && value <= MAX_CENTS ? value : 0;
    }
    return {
      sample: source.sample === true,
      budgets,
      transactions: Array.isArray(source.transactions) ? source.transactions.filter(isTransaction) : [],
    };
  }

  function forMonth(transactions, month) {
    return transactions.filter((t) => t.date.startsWith(month + '-'));
  }

  function totals(transactions) {
    let income = 0;
    let spent = 0;
    for (const t of transactions) {
      if (t.type === 'income') income += t.cents;
      else spent += t.cents;
    }
    return { income, spent, net: income - spent };
  }

  /** One row per category: what was spent, the limit, and whether it's over. */
  function categoryReport(transactions, budgets) {
    return CATEGORIES.map((name) => {
      const spent = transactions
        .filter((t) => t.type === 'expense' && t.category === name)
        .reduce((sum, t) => sum + t.cents, 0);
      const budget = budgets[name] || 0;
      return {
        name,
        spent,
        budget,
        left: budget - spent,
        percent: budget ? Math.round((spent / budget) * 100) : 0,
        over: budget > 0 && spent > budget,
      };
    });
  }

  /** Income and spending for the months ending at `month`, oldest first. */
  function history(transactions, month, count) {
    return Array.from({ length: count }, (_, i) => {
      const key = shiftMonth(month, i - count + 1);
      return { month: key, ...totals(forMonth(transactions, key)) };
    });
  }

  const api = {
    CATEGORIES, MAX_NOTE, parseAmount, formatCents, isDate, shiftMonth,
    isTransaction, cleanState, forMonth, totals, categoryReport, history,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Budget = api;
})(globalThis);
