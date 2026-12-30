/* Made-up transactions so the app opens with something to look at. */
(function (root) {
  'use strict';

  function sampleState(thisMonth, today, shiftMonth) {
    const transactions = [];
    const add = (month, day, type, dollars, category, note) => {
      const date = month + '-' + String(day).padStart(2, '0');
      if (date > today) return; // never show sample spending in the future
      transactions.push({
        id: 'sample-' + transactions.length, type, cents: Math.round(dollars * 100), category, note, date,
      });
    };
    const wobble = [0.86, 1.08, 0.94, 1.21, 0.9, 1];
    wobble.forEach((w, i) => {
      const m = shiftMonth(thisMonth, i - 5);
      add(m, 1, 'income', 2400, '', 'Pay');
      add(m, 1, 'expense', 65, 'Bills', 'Phone plan');
      add(m, 2, 'expense', 92.4 * w, 'Groceries', 'Weekly shop');
      add(m, 3, 'expense', 50, 'Transport', 'Train card top up');
      add(m, 5, 'expense', 38.5 * w, 'Eating out', 'Dinner with friends');
      add(m, 8, 'expense', 17.99, 'Fun', 'Streaming');
      add(m, 9, 'expense', 104.15 * w, 'Groceries', 'Weekly shop');
      add(m, 12, 'expense', 210 * w, 'Bills', 'Electricity');
      add(m, 15, 'income', 2400, '', 'Pay');
      add(m, 16, 'expense', 88.7 * w, 'Groceries', 'Weekly shop');
      add(m, 17, 'expense', 71.2 * w, 'Transport', 'Fuel');
      add(m, 20, 'expense', 126 * w, 'Eating out', 'Birthday dinner');
      add(m, 22, 'expense', 60 * w, 'Fun', 'Concert ticket');
      add(m, 24, 'expense', 97.3 * w, 'Groceries', 'Weekly shop');
      add(m, 27, 'expense', 45 * w, 'Other', 'Gift');
    });
    return {
      sample: true,
      budgets: { Groceries: 45000, Transport: 16000, 'Eating out': 15000, Bills: 32000, Fun: 12000, Other: 8000 },
      transactions,
    };
  }

  root.sampleState = sampleState;
})(globalThis);
