/* Screen updates and storage. All the maths lives in budget.js. */
{
  'use strict';

  const B = globalThis.Budget;
  const KEY = 'budget-tracker-v1';
  const $ = (id) => document.getElementById(id);

  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, '0')).join('-');

  let state = load();
  let month = today.slice(0, 7);
  let removed = null;
  let toastTimer;

  function load() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) return B.cleanState(JSON.parse(saved));
    } catch { /* storage blocked or unreadable: fall through to the sample */ }
    return B.cleanState(globalThis.sampleState(today.slice(0, 7), today, B.shiftMonth));
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      toast("Couldn't save. Your browser is blocking storage.", false);
    }
  }

  // Text always goes in through textContent, never innerHTML, so a note
  // containing markup is shown as plain text instead of being run.
  function el(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function monthName(key, options) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-AU', options);
  }

  function track(percent) {
    const bar = el('div', '', 'track');
    const fill = el('i');
    fill.style.width = Math.min(percent, 100) + '%';
    bar.append(fill);
    return bar;
  }

  function renderSummary(items) {
    const t = B.totals(items);
    const budget = Object.values(state.budgets).reduce((a, b) => a + b, 0);
    const left = budget - t.spent;
    $('month').textContent = monthName(month, { month: 'long', year: 'numeric' });
    $('headline-label').textContent = !budget ? 'Spent this month'
      : (left < 0 ? 'Over' : 'Left from') + ' your ' + B.formatCents(budget) + ' budget';
    $('headline').textContent = B.formatCents(budget ? Math.abs(left) : t.spent);
    $('total-track').classList.toggle('over', budget > 0 && left < 0);
    $('total-track').firstElementChild.style.width = (budget ? Math.min(100, (t.spent / budget) * 100) : 0) + '%';
    $('income').textContent = B.formatCents(t.income);
    $('spent').textContent = B.formatCents(t.spent);
    $('net').textContent = B.formatCents(t.net);
  }

  function renderBudgets(items) {
    $('budgets').replaceChildren(...B.categoryReport(items, state.budgets).map((r) => {
      const row = el('div', '', r.over ? 'row over' : 'row');
      const text = el('div');
      const status = !r.budget ? B.formatCents(r.spent) + ' spent, no budget set'
        : B.formatCents(r.spent) + ' spent, ' + B.formatCents(Math.abs(r.left)) + (r.over ? ' over' : ' left');
      text.append(el('b', r.name), el('small', status));
      const input = el('input');
      input.id = 'budget-' + r.name.toLowerCase().replace(' ', '-');
      input.inputMode = 'decimal';
      input.value = r.budget ? (r.budget / 100).toFixed(2) : '';
      input.placeholder = 'Budget';
      input.setAttribute('aria-label', r.name + ' monthly budget');
      input.addEventListener('change', () => {
        const blank = /^\$?\s*0*(\.0*)?$/.test(input.value.trim());
        const cents = blank ? 0 : B.parseAmount(input.value);
        if (cents === null) toast('Enter a budget like 250 or 250.00.', false);
        else { state.budgets[r.name] = cents; save(); }
        render();
      });
      row.append(text, input, track(r.percent));
      return row;
    }));
  }

  function renderChart() {
    const months = B.history(state.transactions, month, 6);
    const top = Math.max(1, ...months.flatMap((m) => [m.income, m.spent]));
    $('chart').replaceChildren(...months.map((m) => {
      const column = el('div');
      const bars = el('div', '', 'bars');
      for (const value of [m.income, m.spent]) {
        const bar = el('i');
        bar.style.height = (value / top) * 100 + '%';
        bars.append(bar);
      }
      bars.setAttribute('role', 'img');
      bars.setAttribute('aria-label', monthName(m.month, { month: 'long' }) + ': ' +
        B.formatCents(m.income) + ' in, ' + B.formatCents(m.spent) + ' out');
      const label = el('p', monthName(m.month, { month: 'short' }));
      label.append(el('small', '$' + Math.round(m.spent / 100).toLocaleString('en-AU')));
      column.append(bars, label);
      return column;
    }));
  }

  function renderList(items) {
    if (!items.length) {
      $('list').replaceChildren(el('li', 'Nothing recorded for this month yet.', 'empty'));
      return;
    }
    const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
    $('list').replaceChildren(...sorted.map((t) => {
      const name = t.type === 'income' ? 'Income' : t.category;
      const [y, m, d] = t.date.split('-').map(Number);
      const day = new Date(y, m - 1, d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
      const li = el('li');
      const text = el('div');
      text.append(el('b', t.note || name), el('small', t.note ? name + ', ' + day : day));
      const button = el('button', '×');
      button.type = 'button';
      button.setAttribute('aria-label', 'Delete ' + (t.note || name) + ', ' + B.formatCents(t.cents));
      button.addEventListener('click', () => {
        removed = t;
        state.transactions = state.transactions.filter((x) => x.id !== t.id);
        save();
        render();
        toast('Transaction deleted', true);
      });
      li.append(text, el('span', (t.type === 'income' ? '+' : '−') + B.formatCents(t.cents), 'sum ' + t.type), button);
      return li;
    }));
  }

  function render() {
    const items = B.forMonth(state.transactions, month);
    $('sample').hidden = !state.sample;
    renderSummary(items);
    renderBudgets(items);
    renderChart();
    renderList(items);
  }

  function toast(message, canUndo) {
    clearTimeout(toastTimer);
    $('toast').firstElementChild.textContent = message;
    $('undo').hidden = !canUndo;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
  }

  for (const name of B.CATEGORIES) $('category').append(el('option', name));
  $('date').value = today;
  $('prev').addEventListener('click', () => { month = B.shiftMonth(month, -1); render(); });
  $('next').addEventListener('click', () => { month = B.shiftMonth(month, 1); render(); });
  $('clear').addEventListener('click', () => { state = B.cleanState({}); save(); render(); });
  $('undo').addEventListener('click', () => {
    if (removed) state.transactions.push(removed);
    removed = null;
    $('toast').hidden = true;
    save();
    render();
  });
  for (const id of ['type-expense', 'type-income']) {
    $(id).addEventListener('change', () => { $('category-field').hidden = $('type-income').checked; });
  }

  $('add').addEventListener('submit', (event) => {
    event.preventDefault();
    const income = $('type-income').checked;
    const transaction = {
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      type: income ? 'income' : 'expense',
      cents: B.parseAmount($('amount').value),
      category: income ? '' : $('category').value,
      note: $('note').value.trim(),
      date: $('date').value,
    };
    if (transaction.cents === null) {
      $('error').textContent = 'Enter an amount like 12 or 12.50.';
      $('amount').focus();
      return;
    }
    if (!B.isTransaction(transaction)) {
      $('error').textContent = 'Choose a valid date.';
      $('date').focus();
      return;
    }
    $('error').textContent = '';
    state.transactions.push(transaction);
    month = transaction.date.slice(0, 7);
    save();
    render();
    $('amount').value = '';
    $('note').value = '';
    toast('Transaction added', false);
  });

  render();
}
