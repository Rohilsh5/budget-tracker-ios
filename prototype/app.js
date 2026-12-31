/* Screens and storage. All the statement and savings maths lives in money.js. */
{
  'use strict';

  const M = globalThis.Money;
  const KEY = 'budget-tracker-v2';
  const MAX_FILE = 5 * 1024 * 1024;
  const $ = (id) => document.getElementById(id);

  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

  let state = load();
  let tab = 'home';
  let search = '';
  let filter = '';
  let shown = 60;

  function sample() {
    const s = M.readStatement(globalThis.sampleStatement(today, M.addDays));
    return M.cleanState({ sample: true, transactions: s.transactions, balance: s.balance, saving: 20000 });
  }

  function load() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) {
        const clean = M.cleanState(JSON.parse(saved));
        if (clean.transactions.length && !clean.sample) return clean;
      }
    } catch { /* storage blocked or unreadable: show the sample */ }
    return sample();
  }

  function save() {
    if (state.sample) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      notice("This is showing, but it couldn't be saved on this device.");
    }
  }

  function notice(text) {
    $('notice').textContent = text;
    $('notice').hidden = !text;
  }

  // Statement text only ever goes in through textContent, so a description
  // containing markup is shown as plain text instead of being run.
  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }

  const day = (date, options) => new Date(date + 'T00:00:00').toLocaleDateString('en-AU', options || { day: 'numeric', month: 'short' });
  const amount = (cents) => el('span', cents > 0 ? 'num in' : 'num', (cents > 0 ? '+' : '') + M.format(cents));
  const badge = (name) => {
    const b = el('span', 'dot', name.charAt(0));
    b.setAttribute('aria-hidden', 'true');
    return b;
  };
  const line = (name, detail, right) => el('li', '', badge(name), el('div', 't', el('b', '', name), el('small', '', detail)), right);
  const section = (title, ...children) => el('section', '', el('h2', '', title), ...children);

  function openTab(name) {
    tab = name;
    notice('');
    render();
    scrollTo(0, 0);
  }

  function shortcuts() {
    const actions = [
      ['Search activity', () => openTab('activity')],
      ['See my bills', () => openTab('bills')],
      ['Find savings', () => openTab('save')],
      ['Add a statement', () => $('upload').scrollIntoView()],
    ];
    const box = el('div', 'shortcuts', ...actions.map(([name, action]) => {
      const button = el('button', '', name);
      button.type = 'button';
      button.addEventListener('click', action);
      return button;
    }));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Shortcuts');
    return box;
  }

  function home(list) {
    const asOf = M.latest(list);
    const view = [];
    const hero = el('div', 'hero');
    const text = el('div');
    const card = el('div', 'card', el('span', 'chip'));

    if (state.balance) {
      const s = M.safeToSpend(list, state.balance.cents, state.saving);
      const end = s.pay ? 'payday on ' + day(s.until, { weekday: 'long', day: 'numeric', month: 'long' }) : 'the end of the month';
      text.append(
        el('h1', '', 'Safe to spend today'),
        el('p', 'huge', M.format(s.perDay, s.perDay >= 100000)),
        el('p', 'soft', s.free < 0
          ? 'Your bills and savings are ' + M.format(0 - s.free) + ' more than your balance until ' + end + '.'
          : 'Each day until ' + end + ', with your bills and savings already set aside.'));
      card.append(el('div', '', el('small', '', 'Everyday account'), el('b', '', M.format(state.balance.cents)), el('small', '', 'As of ' + day(state.balance.date))));
      hero.append(text, card);
      const working = [['Balance', state.balance.cents], ['Bills before then', 0 - s.bills], ['Savings set aside', 0 - state.saving], ['Left to spend over ' + s.days + (s.days === 1 ? ' day' : ' days'), s.free]];
      const sum = el('ul', 'sum', ...working.map(([name, cents]) => el('li', '', el('span', 't', name), el('span', 'num', M.format(cents)))));
      const bills = s.upcoming.length
        ? el('ul', 'rows', ...s.upcoming.slice(0, 5).map((b) => line(b.merchant, day(b.date, { weekday: 'short', day: 'numeric', month: 'short' }), amount(0 - b.cents))))
        : el('p', 'soft', 'No regular bills found before then.');
      view.push(hero, el('div', 'two', section('How it adds up', sum), section('Coming up', bills)));
    } else {
      const input = el('input');
      input.id = 'balance';
      input.inputMode = 'decimal';
      input.placeholder = '1,250.00';
      input.addEventListener('change', () => {
        const cents = M.parseMoney(input.value);
        if (cents === null) return notice('Enter your balance like 1250 or 1,250.00.');
        notice('');
        state.balance = { cents, date: asOf };
        save();
        render();
      });
      const label = el('label', 'field', "What's your balance now?", input);
      label.htmlFor = 'balance';
      hero.append(el('div', '', el('h1', '', 'One more number'), el('p', 'soft', "Your statement didn't include a balance, so I need it to work out what's safe to spend."), label));
      view.push(hero);
    }

    view.splice(1, 0, shortcuts()); // straight after the balance

    const spend = Object.entries(M.spendByCategory(list, M.addDays(asOf, -29), asOf)).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
    const top = spend.length ? spend[0][1] : 1;
    const bars = spend.slice(0, 6).map(([name, cents]) => {
      const bar = el('i');
      bar.style.setProperty('--w', Math.max(1, (cents / top) * 100) + '%');
      return el('div', 'bar', el('span', '', name), el('span', 'num', M.format(cents)), bar);
    });
    const recent = el('ul', 'rows', ...list.slice(0, 6).map((t) => line(t.merchant, t.category + ', ' + day(t.date), amount(t.cents))));
    view.push(el('div', 'two', section('Last 30 days', ...bars), section('Recent', recent)));

    const flow = M.cashFlow(list, M.addDays(asOf, -29), asOf);
    const flowRows = [['Money in', flow.moneyIn], ['Money out', 0 - flow.moneyOut], ['Left over', flow.left]];
    view.push(section('Money in and out', el('p', 'soft', 'Last 30 days, not counting transfers.'), el('ul', 'sum', ...flowRows.map(([name, cents]) =>
      el('li', '', el('span', 't', name), el('span', 'num', M.format(cents)))))));
    return view;
  }

  function picker(t) {
    const select = el('select', '', ...M.CATEGORIES.map((c) => new Option(c, c, false, c === t.category)));
    select.setAttribute('aria-label', 'Category for ' + t.merchant);
    select.addEventListener('change', () => {
      state.choices[t.merchant] = select.value;
      save();
      notice(t.merchant + ' will always be ' + select.value + ' from now on.');
      render();
    });
    return select;
  }

  function results(list) {
    const words = search.trim().toLowerCase();
    const found = list.filter((t) => (!filter || t.category === filter) && (!words || (t.merchant + ' ' + t.desc).toLowerCase().includes(words)));
    const out = [];
    let date = '';
    let rows;
    for (const t of found.slice(0, shown)) {
      if (t.date !== date) {
        date = t.date;
        rows = el('ul', 'rows');
        out.push(el('p', 'day', day(date, { weekday: 'long', day: 'numeric', month: 'long' })), rows);
      }
      rows.append(el('li', '', badge(t.merchant), el('div', 't', el('b', '', t.merchant), picker(t)), amount(t.cents)));
    }
    if (!found.length) out.push(el('p', 'day', 'Nothing matches that.'));
    if (found.length > shown) {
      const more = el('button', 'link', 'Show more');
      more.type = 'button';
      more.addEventListener('click', () => { shown += 100; render(); });
      out.push(more);
    }
    return out;
  }

  function activity(list) {
    const box = el('div', '', ...results(list));
    const input = el('input');
    input.id = 'search';
    input.type = 'search';
    input.placeholder = 'Search';
    input.value = search;
    input.setAttribute('aria-label', 'Search transactions');
    const select = el('select', '', new Option('All categories', ''), ...M.CATEGORIES.map((c) => new Option(c, c, false, c === filter)));
    select.id = 'filter';
    select.setAttribute('aria-label', 'Filter by category');
    const update = () => { search = input.value; filter = select.value; shown = 60; box.replaceChildren(...results(list)); };
    input.addEventListener('input', update);
    select.addEventListener('change', update);
    return [el('h1', '', 'Activity'), el('p', 'soft', 'Sorted into categories for you. Change one and every visit to that place follows.'), el('div', 'tools', input, select), box];
  }

  function bills(list) {
    const all = M.recurring(list, M.latest(list));
    const row = (r) => {
      const item = line(r.merchant, M.format(r.cents) + ' ' + r.label + ', next ' + day(r.next), el('span', 'num', M.format(r.yearly, true), el('small', '', 'a year')));
      if (r.rise) item.children[1].append(el('span', 'rise', 'Up from ' + M.format(r.rise.from)));
      return item;
    };
    const subs = all.filter((r) => r.category === 'Subscriptions');
    const rest = all.filter((r) => r.category !== 'Subscriptions');
    const total = subs.reduce((s, r) => s + r.yearly, 0);
    const view = [el('h1', '', 'Subscriptions cost you'), el('p', 'huge', M.format(total, true)), el('p', 'soft', 'a year, found from charges that repeat on your statements.')];
    if (subs.length) view.push(section('Subscriptions', el('ul', 'rows', ...subs.map(row))));
    if (rest.length) view.push(section('Regular bills', el('ul', 'rows', ...rest.map(row))));
    if (!all.length) view.push(section('Nothing found yet', el('p', 'soft', 'A charge needs to appear at least three times. Try adding three or more months of statements.')));
    return view;
  }

  function saving(list) {
    const tips = M.savingTips(list);
    const total = tips.reduce((s, t) => s + t.cents, 0);
    const input = el('input');
    input.id = 'saving';
    input.inputMode = 'decimal';
    input.value = (state.saving / 100).toFixed(2);
    input.addEventListener('change', () => {
      const cents = M.parseMoney(input.value || '0');
      if (cents === null || cents < 0) return notice('Enter an amount like 200 or 200.00.');
      notice('Saved. Your safe to spend amount now allows for it.');
      state.saving = cents;
      save();
      render();
    });
    const label = el('label', 'field', 'Set aside before next payday', input);
    label.htmlFor = 'saving';
    return [
      el('h1', '', 'You could save up to'), el('p', 'huge', M.format(total, true)),
      el('p', 'soft', tips.length ? 'a month, worked out from your own spending.' : 'Nothing stands out yet. More months of statements will help.'),
      el('section', '', ...tips.map((t) => el('div', 'tip', el('h3', '', t.title), el('span', 'num', M.format(t.cents), el('small', '', ' / month')), el('p', '', t.body)))),
      section('Your savings', el('p', 'soft', 'This comes off your balance before the app tells you what is safe to spend.'), label),
      el('p', 'day', 'These are general ideas based on your transactions, not financial advice.'),
    ];
  }

  function render() {
    const list = M.applyChoices(state.transactions, state.choices);
    const views = { home, activity, bills, save: saving };
    $('view').replaceChildren(...views[tab](list));
    for (const name of Object.keys(views)) {
      if (name === tab) $('tab-' + name).setAttribute('aria-current', 'page');
      else $('tab-' + name).removeAttribute('aria-current');
    }
    $('sample').hidden = !state.sample;
    $('reset').hidden = state.sample;
    $('confirm').hidden = true;
  }

  async function addFiles(files) {
    let next = state.sample ? { ...state, sample: false, transactions: [], balance: null, saving: 0, choices: {} } : state;
    const messages = [];
    let added = 0;
    for (const file of files) {
      if (!/\.csv$/i.test(file.name)) { messages.push(file.name + ": only CSV files work for now. Your bank's export page should offer CSV."); continue; }
      if (file.size > MAX_FILE) { messages.push(file.name + ': that file is over 5 MB.'); continue; }
      const s = M.readStatement(await file.text());
      if (s.error) { messages.push(file.name + ': ' + s.error); continue; }
      const merged = M.merge(next.transactions, s.transactions);
      const newer = s.balance && (!next.balance || s.balance.date >= next.balance.date);
      next = { ...next, transactions: merged.all, balance: newer ? s.balance : next.balance };
      added += merged.added;
      const repeats = s.transactions.length - merged.added;
      messages.push('Added ' + merged.added + ' transactions' + (repeats ? ', left out ' + repeats + ' already here' : '') +
        (s.skipped ? ", couldn't read " + s.skipped + (s.skipped === 1 ? ' row' : ' rows') : '') + '.');
    }
    if (added) { state = next; save(); tab = 'home'; }
    render();
    notice(messages.join(' '));
    scrollTo(0, 0);
  }

  for (const name of ['home', 'activity', 'bills', 'save']) {
    $('tab-' + name).addEventListener('click', () => openTab(name));
  }
  $('file').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; addFiles(files); });
  const drop = $('upload');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); addFiles([...e.dataTransfer.files]); });
  $('reset').addEventListener('click', () => { $('confirm').hidden = false; });
  $('reset-no').addEventListener('click', () => { $('confirm').hidden = true; });
  $('reset-yes').addEventListener('click', () => {
    try { localStorage.removeItem(KEY); } catch { /* nothing was saved */ }
    state = sample();
    render();
    notice('Your data has been deleted from this device.');
  });

  render();
}
