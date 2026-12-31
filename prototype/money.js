/*
 * Statement reading, categorising and savings maths. No screen code, so every
 * rule can be unit tested and ported to Swift later.
 *
 * Money is whole cents: negative is money out, positive is money in.
 * Dates are "YYYY-MM-DD" strings.
 */
(function (root) {
  'use strict';

  const SPENDING = ['Groceries', 'Eating out', 'Transport', 'Home and bills', 'Subscriptions', 'Shopping', 'Health', 'Fun', 'Fees', 'Other'];
  const CATEGORIES = [...SPENDING, 'Income', 'Transfers'];
  const MAX_ROWS = 20000;

  /* ---------- dates ---------- */
  const dayNumber = (date) => Date.parse(date + 'T00:00:00Z') / 86400000;
  const fromDay = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const addDays = (date, n) => fromDay(dayNumber(date) + n);
  const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);

  function makeDate(y, m, d) {
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
  }

  function addMonth(date) {
    const [y, m, d] = date.split('-').map(Number);
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
  }

  /** Reads the date styles Australian banks export. Day always comes before month. */
  function parseDate(text) {
    const s = String(text).trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) return makeDate(+m[1], +m[2], +m[3]);
    const year = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s);
    if (m) return makeDate(year(m[3]), +m[2], +m[1]);
    m = /^(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ -](\d{4}|\d{2})$/.exec(s);
    if (m) {
      const month = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase());
      return month >= 0 && month % 3 === 0 ? makeDate(year(m[3]), month / 3 + 1, +m[1]) : null;
    }
    return null;
  }

  /* ---------- amounts ---------- */
  /** Turns "-$1,234.50", "(12.00)" or "45.10 DR" into signed cents, or null. */
  function parseMoney(text) {
    const s = String(text).trim().toUpperCase();
    const m = /^(\()?([+-])?\s*\$?\s*([+-])?(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d{1,2}))?\)?\s*(CR|DR)?$/.exec(s);
    if (!m || (!m[4] && !m[5])) return null;
    const cents = Number((m[4] || '0').replace(/,/g, '')) * 100 + Number((m[5] || '').padEnd(2, '0'));
    return m[1] || m[2] === '-' || m[3] === '-' || m[6] === 'DR' ? 0 - cents : cents;
  }

  function format(cents, whole) {
    const digits = whole ? 0 : 2;
    return new Intl.NumberFormat('en-AU', {
      style: 'currency', currency: 'AUD', minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(cents / 100);
  }

  /* ---------- merchants and categories ---------- */
  // [pattern, category, tidy name]. First match wins.
  const RULES = [
    [/\b(SALARY|PAYROLL|WAGES)\b/, 'Income'],
    [/\b(TRANSFER|TFR|OSKO|PAYID|CREDIT CARD PAYMENT)\b/, 'Transfers'],
    [/\b(ATM FEE|ACCOUNT FEE|MONTHLY FEE|OVERDRAWN|INTEREST CHARGED|INTERNATIONAL TRANSACTION FEE|LATE FEE)\b/, 'Fees'],
    [/WOOLWORTHS|WOOLIES/, 'Groceries', 'Woolworths'], [/\bCOLES\b/, 'Groceries', 'Coles'],
    [/\bALDI\b/, 'Groceries', 'ALDI'], [/\bIGA\b/, 'Groceries', 'IGA'],
    [/\b(GROCER|SUPERMARKET|BUTCHER|BAKERY|FRUIT)/, 'Groceries'],
    [/UBER ?\*? ?EATS/, 'Eating out', 'Uber Eats'], [/DOORDASH/, 'Eating out', 'DoorDash'], [/MENULOG/, 'Eating out', 'Menulog'],
    [/MCDONALD/, 'Eating out', "McDonald's"], [/\bKFC\b/, 'Eating out', 'KFC'], [/GUZMAN/, 'Eating out', 'Guzman y Gomez'],
    [/\b(CAFE|COFFEE|ESPRESSO|RESTAURANT|PIZZA|SUSHI|BURGER|THAI|KEBAB|BISTRO|NOODLE)/, 'Eating out'],
    [/\bUBER\b/, 'Transport', 'Uber'], [/TRANSPORT ?FOR ?NSW|TFNSW|\bOPAL\b/, 'Transport', 'Transport for NSW'],
    [/\bAMPOL\b/, 'Transport', 'Ampol'], [/\bBP\b/, 'Transport', 'BP'], [/7-?ELEVEN/, 'Transport', '7-Eleven'], [/LINKT/, 'Transport', 'Linkt'],
    [/\b(SHELL|CALTEX|FUEL|PETROL|PARKING|TOLL|TAXI|DIDI)\b/, 'Transport'],
    [/NETFLIX/, 'Subscriptions', 'Netflix'], [/SPOTIFY/, 'Subscriptions', 'Spotify'], [/DISNEY/, 'Subscriptions', 'Disney+'],
    [/\bSTAN\b/, 'Subscriptions', 'Stan'], [/\bBINGE\b/, 'Subscriptions', 'Binge'], [/APPLE\.COM/, 'Subscriptions', 'Apple services'],
    [/YOUTUBE/, 'Subscriptions', 'YouTube'], [/AMAZON PRIME/, 'Subscriptions', 'Amazon Prime'],
    [/\b(STREAM\w*|SUBSCRIPTION|MEMBERSHIP|GYM|FITNESS|CLOUD STORAGE)\b/, 'Subscriptions'],
    [/\b(RENT|REAL ESTATE|STRATA|MORTGAGE|HOME LOAN|ELECTRICITY|ENERGY|WATER|INTERNET|BROADBAND|MOBILE|INSURANCE|COUNCIL)\b|TELSTRA|OPTUS|VODAFONE|\bAGL\b/, 'Home and bills'],
    [/CHEMIST|PHARMACY|MEDICAL|DENTAL|PRICELINE/, 'Health'],
    [/BUNNINGS/, 'Shopping', 'Bunnings'], [/KMART/, 'Shopping', 'Kmart'], [/JB ?HI/, 'Shopping', 'JB Hi-Fi'], [/AMAZON/, 'Shopping', 'Amazon'],
    [/\b(TARGET|BIG W|MYER|UNIQLO|IKEA|EBAY|CLOTHING|BOOKS)\b/, 'Shopping'],
    [/\b(CINEMA|CINEMAS|TICKETEK|TICKETMASTER|STEAM|BAR|HOTEL|BOWLING|PLAYSTATION)\b/, 'Fun'],
  ];
  const STREAMING = /NETFLIX|DISNEY|\bSTAN\b|\bBINGE\b|STREAM/i;

  const titleCase = (s) => s.toLowerCase().replace(/(^|[\s&/-])([a-z])/g, (x, a, b) => a + b.toUpperCase());

  /** Strips card numbers, dates and locations so the same shop always groups together. */
  function cleanMerchant(desc) {
    const s = desc.toUpperCase()
      .replace(/VALUE DATE:?.*$/, '')
      .replace(/^(VISA DEBIT PURCHASE|VISA PURCHASE|DEBIT CARD PURCHASE|EFTPOS PURCHASE|EFTPOS|RECURRING PAYMENT|DIRECT DEBIT|DIRECT CREDIT|PURCHASE)\b/, '')
      .replace(/\b(PAYPAL|SQ|ZLR) ?\*/, '')
      .replace(/\bCARD\s*(NO\.?|ENDING)?\s*X*\d+/g, '')
      .replace(/\bX{2,}\d+\b/g, '')
      .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, '')
      .replace(/#?\b\d{4,}\b/g, '')
      .replace(/(\S)\s+(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b.*$/, '$1')
      .replace(/\s+AUS?$/, '')
      .replace(/\s+/g, ' ').trim();
    return titleCase(s || desc.trim()).slice(0, 60);
  }

  function identify(desc, cents) {
    const upper = desc.toUpperCase();
    const rule = RULES.find(([pattern]) => pattern.test(upper));
    const merchant = (rule && rule[2]) || cleanMerchant(desc);
    if (!rule) return { merchant, category: cents > 0 ? 'Income' : 'Other' };
    // "Income" wording on money going out is not income.
    if (rule[1] === 'Income' && cents < 0) return { merchant, category: 'Other' };
    return { merchant, category: rule[1] };
  }

  /* ---------- CSV ---------- */
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const source = text.replace(/^\uFEFF/, '');
    const endRow = () => {
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
      row = [];
      cell = '';
    };
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (quoted) {
        if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') endRow();
      else if (c !== '\r') cell += c;
    }
    endRow();
    return rows;
  }

  /** Works out which column is which, from the header or from the data itself. */
  function findColumns(rows) {
    const header = rows[0].map((c) => c.toLowerCase());
    if (!rows[0].some((c) => parseDate(c))) {
      const find = (pattern) => header.findIndex((h) => pattern.test(h));
      const columns = {
        start: 1,
        date: find(/date/),
        amount: find(/^(transaction )?(amount|value)\b/),
        debit: find(/debit|withdrawal|money out|paid out/),
        credit: find(/credit|deposit|money in|paid in/),
        balance: find(/balance/),
        desc: find(/narrative|description|details|merchant|payee|memo|reference/),
      };
      const hasAmount = columns.amount >= 0 || (columns.debit >= 0 && columns.credit >= 0);
      return columns.date >= 0 && columns.desc >= 0 && hasAmount ? columns : null;
    }
    const first = rows[0];
    const date = first.findIndex((c) => parseDate(c));
    const numbers = first.map((c, i) => (i !== date && parseMoney(c) !== null ? i : -1)).filter((i) => i >= 0);
    const words = first.map((c, i) => (i !== date && /[a-z]{2}/i.test(c) && parseMoney(c) === null ? i : -1)).filter((i) => i >= 0);
    if (!numbers.length || !words.length) return null;
    return { start: 0, date, amount: numbers[0], debit: -1, credit: -1, balance: numbers.length > 1 ? numbers[numbers.length - 1] : -1, desc: words[0] };
  }

  /** Reads a statement. Returns { transactions, balance, skipped } or { error }. */
  function readStatement(text) {
    const rows = parseCsv(text);
    if (!rows.length) return { error: 'That file is empty.' };
    if (rows.length > MAX_ROWS) return { error: 'That file is too long. Export a shorter date range.' };
    const col = findColumns(rows);
    if (!col) return { error: "I couldn't find a date, description and amount in that file. Check it's a transaction export from your bank." };
    const transactions = [];
    const balances = [];
    let skipped = 0;
    for (const r of rows.slice(col.start)) {
      const date = parseDate(r[col.date] || '');
      const desc = (r[col.desc] || '').slice(0, 200);
      let cents;
      if (col.amount >= 0) cents = parseMoney(r[col.amount] || '');
      else {
        const out = parseMoney(r[col.debit] || '');
        const into = parseMoney(r[col.credit] || '');
        cents = out ? 0 - Math.abs(out) : into === null ? null : Math.abs(into);
      }
      if (!date || !desc || !cents) { skipped++; continue; }
      transactions.push({ date, desc, cents, ...identify(desc, cents) });
      const balance = col.balance >= 0 ? parseMoney(r[col.balance] || '') : null;
      balances.push(balance);
    }
    if (!transactions.length) return { error: "I couldn't read any transactions in that file." };
    // Banks export newest first or oldest first, so check before taking the closing balance.
    const newestFirst = transactions[0].date >= transactions[transactions.length - 1].date;
    const at = newestFirst ? 0 : transactions.length - 1;
    const balance = balances[at] === null ? null : { cents: balances[at], date: transactions[at].date };
    return { transactions, balance, skipped };
  }

  /** Adds new rows without doubling up when two statements overlap. */
  function merge(existing, incoming) {
    const key = (t) => t.date + '|' + t.cents + '|' + t.desc;
    const have = new Map();
    for (const t of existing) have.set(key(t), (have.get(key(t)) || 0) + 1);
    const added = [];
    for (const t of incoming) {
      const left = have.get(key(t)) || 0;
      if (left) have.set(key(t), left - 1);
      else added.push(t);
    }
    return { all: [...existing, ...added].sort((a, b) => b.date.localeCompare(a.date)), added: added.length };
  }

  const applyChoices = (transactions, choices) => transactions.map((t) =>
    (Object.hasOwn(choices, t.merchant) ? { ...t, category: choices[t.merchant] } : t));

  /* ---------- analysis ---------- */
  const isSpending = (t) => SPENDING.includes(t.category);
  const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const latest = (transactions) => transactions.reduce((d, t) => (t.date > d ? t.date : d), '');

  /** Spending per category for from <= date <= to. Refunds reduce the total. */
  function spendByCategory(transactions, from, to) {
    const result = Object.fromEntries(SPENDING.map((c) => [c, 0]));
    for (const t of transactions) if (isSpending(t) && t.date >= from && t.date <= to) result[t.category] -= t.cents;
    return result;
  }

  /** Money in, money out and what's left. Transfers are ignored. */
  function cashFlow(transactions, from, to) {
    let moneyIn = 0;
    let moneyOut = 0;
    for (const t of transactions) {
      if (t.date < from || t.date > to) continue;
      if (t.category === 'Income') moneyIn += t.cents;
      else if (isSpending(t)) moneyOut -= t.cents;
    }
    return { moneyIn, moneyOut, left: moneyIn - moneyOut };
  }

  const CADENCES = [
    { days: 7, slack: 1, perYear: 52, label: 'weekly' },
    { days: 14, slack: 2, perYear: 26, label: 'fortnightly' },
    { days: 30, slack: 4, perYear: 12, label: 'monthly' },
    { days: 91, slack: 7, perYear: 4, label: 'quarterly' },
  ];

  function groupBy(list, name) {
    const groups = new Map();
    for (const t of list) groups.set(t[name], [...(groups.get(t[name]) || []), t]);
    return groups;
  }

  function schedule(items, asOf) {
    const list = [...items].sort((a, b) => a.date.localeCompare(b.date));
    if (list.length < 3) return null;
    const gaps = list.slice(1).map((t, i) => daysBetween(list[i].date, t.date));
    const cadence = CADENCES.find((c) => gaps.every((g) => Math.abs(g - c.days) <= c.slack));
    if (!cadence) return null;
    const last = list[list.length - 1];
    if (daysBetween(last.date, asOf) > cadence.days * 1.5) return null; // it has stopped
    const step = (d) => (cadence.days === 30 ? addMonth(d) : addDays(d, cadence.days));
    let next = step(last.date);
    while (next <= asOf) next = step(next);
    return { list, last, cadence, next, step };
  }

  /** Finds repeat charges, their yearly cost, and any price rise. */
  function recurring(transactions, asOf) {
    const found = [];
    const wanted = transactions.filter((t) => t.cents < 0 && ['Subscriptions', 'Home and bills', 'Health', 'Fun', 'Other'].includes(t.category));
    for (const [merchant, items] of groupBy(wanted, 'merchant')) {
      const s = schedule(items, asOf);
      if (!s) continue;
      const amounts = s.list.map((t) => 0 - t.cents);
      const mid = median(amounts);
      if (amounts.some((a) => Math.abs(a - mid) > mid * 0.4)) continue;
      const now = amounts[amounts.length - 1];
      const levels = [...new Set(amounts)];
      // A price rise is one clean step up. Bills that vary every time don't count.
      const rose = levels.length === 2 && levels[1] === now && now > levels[0] &&
        amounts.lastIndexOf(levels[0]) < amounts.indexOf(now);
      found.push({
        merchant, category: s.last.category, cents: now, label: s.cadence.label, next: s.next, step: s.step,
        yearly: now * s.cadence.perYear, streaming: STREAMING.test(merchant),
        rise: rose ? { from: levels[0], yearly: (now - levels[0]) * s.cadence.perYear } : null,
      });
    }
    return found.sort((a, b) => b.yearly - a.yearly);
  }

  function payday(transactions, asOf) {
    let best = null;
    for (const [merchant, items] of groupBy(transactions.filter((t) => t.category === 'Income' && t.cents > 0), 'merchant')) {
      const s = schedule(items, asOf);
      if (!s) continue;
      const cents = median(s.list.map((t) => t.cents));
      const yearly = cents * s.cadence.perYear;
      if (!best || yearly > best.yearly) best = { merchant, cents, yearly, next: s.next, label: s.cadence.label };
    }
    return best;
  }

  /** What's left per day after upcoming bills and savings, until the next pay. */
  function safeToSpend(transactions, balance, saving) {
    const asOf = latest(transactions);
    const pay = payday(transactions, asOf);
    const until = pay ? pay.next : addMonth(asOf.slice(0, 8) + '01');
    const days = Math.max(1, daysBetween(asOf, until));
    const upcoming = [];
    for (const r of recurring(transactions, asOf)) {
      for (let d = r.next; d < until; d = r.step(d)) upcoming.push({ merchant: r.merchant, cents: r.cents, date: d });
    }
    upcoming.sort((a, b) => a.date.localeCompare(b.date));
    const bills = upcoming.reduce((sum, b) => sum + b.cents, 0);
    const free = balance - bills - saving;
    return { asOf, pay, until, days, upcoming, bills, free, perDay: Math.max(0, Math.floor(free / days)) };
  }

  /** Savings ideas. Each saving is worked out from the person's own transactions. */
  function savingTips(transactions) {
    const asOf = latest(transactions);
    if (!asOf) return [];
    const tips = [];
    const from = addDays(asOf, -29);
    const recent = transactions.filter((t) => t.date >= from && t.cents < 0);
    const repeats = recurring(transactions, asOf);

    for (const r of repeats.filter((x) => x.rise)) {
      tips.push({
        title: r.merchant + ' put its price up',
        body: 'It went from ' + format(r.rise.from) + ' to ' + format(r.cents) + ' ' + r.label + '. Ask for the old price, move to a cheaper plan, or cancel.',
        cents: Math.round(r.rise.yearly / 12),
      });
    }

    const streams = repeats.filter((r) => r.streaming).sort((a, b) => a.yearly - b.yearly);
    if (streams.length > 1) {
      tips.push({
        title: 'You pay for ' + streams.length + ' streaming services',
        body: 'Keep one at a time and swap when you run out of things to watch. Pausing ' + streams[0].merchant + ' alone saves this much.',
        cents: Math.round(streams[0].yearly / 12),
      });
    }

    // Compare the last 30 days with the 60 before, when there's enough history.
    const first = transactions.reduce((d, t) => (t.date < d ? t.date : d), asOf);
    const frequent = new Set();
    for (const [merchant, items] of groupBy(recent.filter((t) => t.category === 'Eating out'), 'merchant')) {
      if (items.length < 8) continue;
      frequent.add('Eating out');
      const total = items.reduce((s, t) => s - t.cents, 0);
      tips.push({
        title: merchant + ', ' + items.length + ' times in 30 days',
        body: 'That came to ' + format(total) + '. Skipping one visit in three would save this much.',
        cents: Math.round(total / 3),
      });
    }
    if (first <= addDays(asOf, -89)) {
      const now = spendByCategory(transactions, from, asOf);
      const before = spendByCategory(transactions, addDays(asOf, -89), addDays(asOf, -30));
      for (const c of ['Groceries', 'Eating out', 'Transport', 'Shopping', 'Fun']) {
        const usual = Math.round(before[c] / 2);
        const extra = now[c] - usual;
        if (frequent.has(c) || usual <= 0 || extra < 2000 || extra < usual * 0.15) continue;
        tips.push({
          title: c + ' is higher than usual',
          body: 'You spent ' + format(now[c]) + ' in the last 30 days. Your usual is about ' + format(usual) + '. Getting back to it saves this much.',
          cents: extra,
        });
      }
    }

    const fees = recent.filter((t) => t.category === 'Fees').reduce((s, t) => s - t.cents, 0);
    if (fees > 0) {
      tips.push({
        title: 'You paid bank fees',
        body: 'Fees cost you ' + format(fees) + ' in the last 30 days. Ask your bank to waive them, or look at an account without them.',
        cents: fees,
      });
    }
    return tips.sort((a, b) => b.cents - a.cents);
  }

  /** Treats saved data as untrusted: keeps valid records and drops the rest. */
  function cleanState(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && parseDate(d) === d;
    const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
    const ok = (t) => Boolean(t) && isDate(t.date) && Number.isSafeInteger(t.cents) && t.cents !== 0 &&
      text(t.desc, 200) && text(t.merchant, 200) && CATEGORIES.includes(t.category);
    const choices = {};
    for (const [k, v] of Object.entries(s.choices && typeof s.choices === 'object' ? s.choices : {})) {
      if (CATEGORIES.includes(v) && k !== '__proto__') choices[k] = v;
    }
    const b = s.balance;
    return {
      sample: s.sample === true,
      transactions: Array.isArray(s.transactions) ? s.transactions.filter(ok).slice(0, MAX_ROWS) : [],
      choices,
      balance: b && Number.isSafeInteger(b.cents) && isDate(b.date) ? { cents: b.cents, date: b.date } : null,
      saving: Number.isSafeInteger(s.saving) && s.saving >= 0 ? s.saving : 0,
    };
  }

  const api = {
    SPENDING, CATEGORIES, parseDate, parseMoney, format, addDays, addMonth, daysBetween, cleanMerchant, identify,
    parseCsv, readStatement, merge, applyChoices, latest, spendByCategory, cashFlow, recurring, payday, safeToSpend, savingTips, cleanState,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Money = api;
})(globalThis);
