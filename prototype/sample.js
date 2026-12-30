/* A made-up statement. It goes through the same reader as a real one. */
(function (root) {
  'use strict';

  function sampleStatement(today, addDays) {
    const rows = [];
    const add = (ago, amount, desc) => rows.push({ date: addDays(today, 0 - ago), amount, desc });
    for (let ago = 9; ago < 120; ago += 14) add(ago, 2150, 'SALARY BRIGHTSIDE PTY LTD');
    const monthly = (ago, desc, now, old) => {
      for (let i = 0; i < 4; i++) add(ago + [0, 30, 61, 91][i], 0 - (i > 1 && old ? old : now), desc);
    };
    monthly(27, 'DIRECT DEBIT STREAMBOX', 20.99, 16.99);
    monthly(12, 'DIRECT DEBIT STREAMLY PLUS', 13.99);
    monthly(28, 'DIRECT DEBIT CORNER GYM', 64, 58);
    monthly(20, 'DIRECT DEBIT NORTHLINE INTERNET', 79);
    monthly(6, 'DIRECT DEBIT NORTHLINE MOBILE', 39);
    for (let ago = 13; ago < 120; ago += 14) add(ago, -760, 'DIRECT DEBIT HARBOUR REAL ESTATE RENT');
    for (let ago = 3, i = 0; ago < 120; ago += 7, i++) add(ago, 0 - (84 + ((i * 37) % 29) + 0.45), 'WOOLWORTHS 1234 SYDNEY NSW AU');
    for (let ago = 1, i = 0; ago < 120; ago += ago < 30 ? 2 : 6, i++) add(ago, 0 - (5.5 + (i % 3) * 1.8), 'SQ *LANEWAY COFFEE SYDNEY NSW');
    [[4, 46.2], [10, 38.9], [18, 52.5], [24, 61], [47, 35], [78, 41.5]].forEach(([a, n]) => add(a, 0 - n, 'UBER *EATS SYDNEY'));
    for (let ago = 5; ago < 120; ago += 10) add(ago, -40, 'TRANSPORTFORNSW TAP SYDNEY');
    [[8, 119], [15, 64.95], [41, 72], [75, 58]].forEach(([a, n]) => add(a, 0 - n, 'KMART 1022 SYDNEY NSW'));
    [[11, 24.5], [52, 24.5]].forEach(([a, n]) => add(a, 0 - n, 'CITY CINEMAS SYDNEY'));
    add(16, -22.4, 'CORNER PHARMACY SYDNEY');
    add(14, -5, 'MONTHLY FEE');
    add(0, -18.6, 'LITTLE THAI KITCHEN SYDNEY');
    rows.sort((a, b) => b.date.localeCompare(a.date));
    let balance = 1684.35;
    const lines = rows.map((r) => {
      const line = [r.date, r.amount.toFixed(2), '"' + r.desc + '"', balance.toFixed(2)].join(',');
      balance -= r.amount;
      return line;
    });
    return ['Date,Amount,Description,Balance', ...lines].join('\n');
  }

  root.sampleStatement = sampleStatement;
  if (typeof module !== 'undefined' && module.exports) module.exports = sampleStatement;
})(globalThis);
