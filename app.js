/* Wallet: money manager for ₹ (India) and £ (UK).
   All data lives on this device (localStorage). Backups go to iCloud Drive as a file you save. */
(function () {
'use strict';

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const icon = window.icon;
const sum = (arr, f = x => x.amt) => arr.reduce((a, x) => a + f(x), 0);
const pad = n => String(n).padStart(2, '0');
// Works out amounts typed as sums: 120+45, 3*250, 1200-10% (10% off), 50% (half).
function calc(s) {
  const src = String(s == null ? '' : s).replace(/[,\s£₹]/g, '').replace(/[×xX]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!src) return 0;
  const tk = src.match(/\d*\.?\d+|[-+*/%()]/g);
  if (!tk || tk.join('') !== src) return NaN;
  let i = 0;
  const peek = () => tk[i];
  const factor = () => {
    const t = tk[i++];
    if (t === '-') return -factor();
    if (t === '+') return factor();
    if (t === '(') { const v = expr(); if (tk[i] === ')') i++; return v; }
    const v = parseFloat(t);
    if (!isFinite(v)) throw new Error('bad');
    return v;
  };
  const term = () => {
    let v = factor(), pct = false;
    if (peek() === '%') { i++; pct = true; }
    while (peek() === '*' || peek() === '/') {
      const op = tk[i++];
      let r = factor();
      if (peek() === '%') { i++; r = r / 100; }
      if (pct) { v = v / 100; pct = false; }
      v = op === '*' ? v * r : v / r;
    }
    return { v, pct };
  };
  const expr = () => {
    const first = term();
    let v = first.pct ? first.v / 100 : first.v;
    while (peek() === '+' || peek() === '-') {
      const op = tk[i++], r = term();
      const rv = r.pct ? v * r.v / 100 : r.v;
      v = op === '+' ? v + rv : v - rv;
    }
    return v;
  };
  try { const v = expr(); return i === tk.length && isFinite(v) ? Math.round(v * 100) / 100 : NaN; } catch (e) { return NaN; }
}
const isSum = s => /\d\s*[-+*/×÷%−x]/.test(String(s || '')) || /%/.test(String(s || ''));
const parseNum = s => { const v = calc(s); return isFinite(v) ? v : 0; };
const plain = v => (Math.round(v * 100) / 100).toString();

const CUR = {
  INR: { code: 'INR', sym: '₹', country: 'India', fmt: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 }),
    fmt2: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
  GBP: { code: 'GBP', sym: '£', country: 'UK', fmt: new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }) }
};
const CURS = ['INR', 'GBP'];
const accVar = c => c === 'INR' ? 'var(--inr)' : 'var(--gbp)';
function money(v, cur, sign) {
  const a = Math.round(Math.abs(v) * 100) / 100;
  const s = (cur === 'INR' && a % 1 !== 0 ? CUR.INR.fmt2 : CUR[cur].fmt).format(a);
  if (v < -0.004) return '−' + s;
  if (sign && v > 0.004) return '+' + s;
  return s;
}

// Money as HTML: the pence/paise part is smaller and lighter.
function moneyHTML(v, cur, sign) {
  const t = money(v, cur, sign);
  const m = t.match(/^(.*?)(\.\d{1,2})$/);
  return m ? esc(m[1]) + '<small class="dec">' + m[2] + '</small>' : esc(t);
}
const COLORS = { blue: '#1D4ED8', orange: '#C2410C', green: '#067647', purple: '#6941C6', pink: '#C11574', teal: '#0E7090' };
const TRAVEL = 'Travel';
const TRAVEL_ICON = 'pin';
const tint = c => 'color-mix(in srgb, ' + c + ' 15%, transparent)';
const PALETTE = ['#1D4ED8', '#EA580C', '#059669', '#7C3AED', '#DB2777', '#0891B2', '#CA8A04', '#64748B'];

// dates are stored as 'YYYY-MM-DD' in local time
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ds(new Date());
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const monthStart = s => s.slice(0, 8) + '01';
const addMonths = (s, n) => { const d = pd(monthStart(s)); d.setMonth(d.getMonth() + n); return ds(d); };
const weekStart = s => { const d = pd(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return ds(d); };
const daysInMonth = s => { const d = pd(s); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
const dayNum = s => Number(s.slice(8, 10));
function shortDate(s) {
  const t = today();
  if (s === t) return 'Today';
  if (s === addDays(t, -1)) return 'Yesterday';
  if (s === addDays(t, 1)) return 'Tomorrow';
  const d = pd(s);
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-GB', opts);
}
const monthName = (s, style = 'long') => pd(s).toLocaleDateString('en-GB', { month: style });
const dueWhen = s => { const x = shortDate(s); return x === 'Today' || x === 'Tomorrow' ? x.toLowerCase() : 'on ' + x; };
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));

// ---------- data ----------
const KEY = 'wallet.v1';
let storageOK = true;
let db = load();

function seed() {
  const cats = [];
  const exp = [
    ['House', 'house', 'blue'], ['Groceries', 'cart', 'green'], ['Restaurant', 'food', 'orange'],
    ['Outing', 'ticket', 'purple'], ['Shopping', 'bag', 'pink'],
    ['Tube', 'tube', 'teal', TRAVEL], ['Bus', 'bus', 'teal', TRAVEL], ['Coach', 'coach', 'teal', TRAVEL], ['Train', 'train', 'teal', TRAVEL],
    ['Bills', 'bill', 'orange'], ['Temple', 'temple', 'orange'], ['Sports', 'sports', 'green'], ['Trip', 'suitcase', 'purple']
  ];
  exp.forEach((c, i) => cats.push({ id: uid(), name: c[0], icon: c[1], color: c[2], kind: 'expense', scope: 'both', group: c[3] || null, order: i }));
  [['Salary', 'cash', 'green'], ['Interest', 'percent', 'blue'], ['Refund', 'refund', 'teal'], ['Gift received', 'gift', 'pink'], ['Other income', 'plus', 'blue']]
    .forEach((c, i) => cats.push({ id: uid(), name: c[0], icon: c[1], color: c[2], kind: 'income', scope: 'both', group: null, order: 100 + i }));
  const accounts = [
    ['Current A/c', 'GBP', 'bank'], ['Savings A/c', 'GBP', 'bank'], ['Cash', 'GBP', 'cash'], ['Credit card', 'GBP', 'credit'],
    ['Savings A/c', 'INR', 'bank'], ['Salary A/c', 'INR', 'bank'], ['Cash', 'INR', 'cash'], ['Credit card', 'INR', 'credit']
  ].map((a, i) => ({ id: uid(), name: a[0], cur: a[1], type: a[2], opening: 0, limit: 0, dueDay: 0, order: i }));
  return {
    version: 1, accounts, cats, txns: [], budgets: [], bills: [], goals: [], favs: [],
    settings: { home: 'GBP', rate: 0, rateTime: 0, rateManual: false, lastBackup: 0, theme: 'system', created: Date.now() }
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalise(JSON.parse(raw));
  } catch (e) { storageOK = false; }
  const fresh = normalise(seed());
  try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch (e) { storageOK = false; }
  return fresh;
}

// Money sent from the UK to India counts as £ spending under a category ("Sent home" by default)
function ensureSendHome(d) {
  let c = d.cats.find(x => x.sendHome) || d.cats.find(x => x.kind === 'expense' && x.name === 'Sent home');
  if (!c) {
    c = { id: uid(), name: 'Sent home', icon: 'send', color: 'teal', kind: 'expense', scope: 'GBP', group: null, order: 50, sendHome: true };
    d.cats.push(c);
  } else c.sendHome = true;
  if (d.settings && !d.settings.sendV2) {
    d.txns.forEach(t => { if (t.kind === 'transferOut' && t.cur === 'GBP' && t.peerCur === 'INR' && t.tid) { t.kind = 'expense'; t.cat = c.id; } });
    d.settings.sendV2 = true;
  }
}
function normalise(d) {
  const base = seed();
  d.accounts = Array.isArray(d.accounts) ? d.accounts : base.accounts;
  d.cats = Array.isArray(d.cats) ? d.cats : base.cats;
  d.txns = Array.isArray(d.txns) ? d.txns : [];
  d.budgets = Array.isArray(d.budgets) ? d.budgets : [];
  d.bills = Array.isArray(d.bills) ? d.bills : [];
  d.goals = Array.isArray(d.goals) ? d.goals : [];
  d.favs = Array.isArray(d.favs) ? d.favs : [];
  ensureSendHome(d);
  d.goals.forEach(g => { if (g.initial == null) { g.initial = Number(g.saved) || 0; } delete g.saved; delete g.log; });
  d.settings = Object.assign({}, base.settings, d.settings || {});
  d.version = 1;
  return d;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); storageOK = true; }
  catch (e) { storageOK = false; toast('Could not save. Your phone may be out of space.'); }
}

const acc = id => db.accounts.find(a => a.id === id);
const cat = id => db.cats.find(c => c.id === id);
const accountsOf = cur => db.accounts.filter(a => a.cur === cur).sort((a, b) => a.order - b.order);
// goalIn = money moved from an account into a savings goal; goalOut = taken back out to an account
const signed = t => (t.kind === 'income' || t.kind === 'transferIn' || t.kind === 'goalOut' || t.kind === 'adjustIn') ? t.amt : -t.amt;
function balances() {
  const m = {};
  db.accounts.forEach(a => { m[a.id] = Number(a.opening) || 0; });
  db.txns.forEach(t => { if (t.acc in m) m[t.acc] += signed(t); });
  return m;
}
const budgetKey = c => c ? (c.group || c.name) : 'Other';
const scopeOK = (c, cur) => c.scope === 'both' || c.scope === cur;
const isTransfer = t => t.kind === 'transferIn' || t.kind === 'transferOut';
const isGoalTx = t => t.kind === 'goalIn' || t.kind === 'goalOut';
// adjustIn / adjustOut = balance corrected by hand in Edit account (not income or spending)
const isAdjust = t => t.kind === 'adjustIn' || t.kind === 'adjustOut';
const noEdit = t => isTransfer(t) || isGoalTx(t);
const isSend = t => t.kind === 'expense' && !!t.tid;
const noRepeat = t => noEdit(t) || isAdjust(t) || !!t.tid;
const sendHomeCat = () => db.cats.find(c => c.sendHome) || null;
const goalOf = t => db.goals.find(g => g.id === t.goal);

function txTitle(t) {
  if (isAdjust(t)) return 'Balance adjustment';
  if (isGoalTx(t)) { const g = goalOf(t); const n = g ? g.name : 'a deleted goal'; return (t.kind === 'goalIn' ? 'To ' : 'From ') + n; }
  if (t.kind === 'transferOut') return t.peerAcc ? 'To ' + t.peerAcc : 'Transfer';
  if (t.kind === 'transferIn') return t.peerAcc ? 'From ' + t.peerAcc : 'Transfer';
  const c = cat(t.cat);
  return c ? c.name : (t.note || (t.kind === 'income' ? 'Income' : 'Expense'));
}
function txSub(t) {
  const c = cat(t.cat), a = acc(t.acc), parts = [];
  if (isGoalTx(t)) parts.push('Savings goal');
  if (isSend(t)) parts.push('Sent to India');
  if (c && c.group) parts.push(c.group);
  parts.push(shortDate(t.date));
  if (a) parts.push(a.name);
  if ((c || isGoalTx(t) || isTransfer(t) || isAdjust(t)) && t.note && t.note !== 'Balance adjustment') parts.push(t.note);
  return parts.join(' · ');
}
function txIcon(t) {
  if (isAdjust(t)) return { name: 'edit', color: 'var(--mut)' };
  if (isGoalTx(t)) { const g = goalOf(t); return { name: g ? g.icon || 'piggy' : 'piggy', color: g ? COLORS[g.color] || COLORS.green : COLORS.green }; }
  if (isTransfer(t)) return { name: 'transfer', color: accVar(t.cur) };
  const c = cat(t.cat);
  if (!c) return { name: t.kind === 'income' ? 'income' : 'tag', color: accVar(t.cur) };
  return { name: c.icon, color: COLORS[c.color] || COLORS.blue };
}

function slices(expenses) {
  const groups = {};
  expenses.forEach(t => { const c = cat(t.cat); const k = budgetKey(c); (groups[k] = groups[k] || []).push(t); });
  return Object.keys(groups).map(k => {
    const items = groups[k];
    const first = cat(items[0].cat);
    const isGroup = !!(first && first.group);
    let children = [];
    if (isGroup) {
      const sub = {};
      items.forEach(t => { const c = cat(t.cat); const n = c ? c.name : 'Other'; (sub[n] = sub[n] || { name: n, icon: c ? c.icon : 'tag', amt: 0 }).amt += t.amt; });
      children = Object.values(sub).sort((a, b) => b.amt - a.amt);
    }
    const color = isGroup ? 'var(--travel)' : first ? (COLORS[first.color] || COLORS.blue) : 'var(--mut)';
    return { key: k, name: k, icon: isGroup ? TRAVEL_ICON : (first ? first.icon : 'tag'), color, amt: sum(items), children };
  }).sort((a, b) => b.amt - a.amt);
}

// ---------- recurring bills ----------
function dueIn(bill, monthDate) {
  const ms = monthStart(monthDate);
  return ms.slice(0, 8) + pad(Math.min(Math.max(bill.day, 1), daysInMonth(ms)));
}
function nextDue(bill, from = today()) {
  const d = dueIn(bill, from);
  return d >= from ? d : dueIn(bill, addMonths(from, 1));
}
// A bill can be paid a day before or after its due date (b.off = -1, 0 or 1).
// b.last is the due date of the last cycle that was paid or added.
const payDate = (b, due) => addDays(due, Number(b.off) || 0);
function nextCycle(b) {
  const t = today(), start = b.start || t, after = b.last || '';
  let m = addMonths(t, -1);
  for (let i = 0; i < 4; i++, m = addMonths(m, 1)) {
    const due = dueIn(b, m);
    if (due <= after) continue;
    const pay = payDate(b, due);
    if (pay < start) continue;
    if (b.auto && pay < t) continue;
    if (!b.auto && pay < addDays(t, -7)) continue;
    return { due, pay, overdue: !b.auto && pay < t };
  }
  const due = dueIn(b, addMonths(t, 2));
  return { due, pay: payDate(b, due), overdue: false };
}
const offLabel = o => o < 0 ? 'Paid the day before' : o > 0 ? 'Paid the day after' : 'Paid on the due date';
function postDueBills() {
  const t = today();
  let added = 0;
  db.bills.forEach(b => {
    if (!b.auto) return;
    const start = b.start || t;
    let m = monthStart(b.last || addMonths(start, -1));
    for (let i = 0; i < 26; i++) {
      const due = dueIn(b, m);
      const pay = payDate(b, due);
      if (pay > t) break;
      if (due > (b.last || '') && pay >= start) {
        db.txns.push({ id: uid(), amt: b.amt, cur: b.cur, kind: 'expense', date: pay, note: b.name, acc: b.acc, cat: b.cat, rec: b.id });
        b.last = due;
        added++;
      }
      m = addMonths(m, 1);
    }
  });
  if (added) { save(); }
  return added;
}

// ---------- budget alerts (in-app) ----------
// Pay period: from payday to the day before the next payday (or the calendar month if no payday is set)
const payday = () => Number(db.settings.payday) || 0;
function periodStart(d) {
  d = d || today();
  const p = payday();
  if (!p) return monthStart(d);
  const here = dueIn({ day: p }, d);
  return here <= d ? here : dueIn({ day: p }, addMonths(d, -1));
}
function periodEnd(d) {
  const st = periodStart(d);
  return payday() ? dueIn({ day: payday() }, addMonths(st, 1)) : addMonths(st, 1);
}
const daysBetween = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const periodShort = () => payday() ? 'since ' + shortDate(periodStart()) : monthName(today(), 'short');
const periodLong = () => payday() ? 'Since payday, ' + shortDate(periodStart()) : monthName(today());

function checkBudgets(catId, cur, added) {
  const ms = periodStart();
  const month = db.txns.filter(t => t.kind === 'expense' && t.cur === cur && t.date >= ms);
  const c = cat(catId);
  const keys = ['__overall__'];
  if (c) keys.push(budgetKey(c));
  for (const k of keys) {
    const b = db.budgets.find(x => x.key === k && x.cur === cur);
    if (!b || !(b.limit > 0)) continue;
    const spent = k === '__overall__' ? sum(month) : sum(month.filter(t => budgetKey(cat(t.cat)) === k));
    const before = spent - added;
    const name = k === '__overall__' ? 'Monthly ' + CUR[cur].sym + ' budget' : k + ' budget';
    if (before < b.limit && spent >= b.limit) { toast(name + ' used up: ' + money(spent, cur) + ' of ' + money(b.limit, cur), 5000); return; }
    if (before < b.limit * 0.8 && spent >= b.limit * 0.8) { toast(name + ' at 80%: ' + money(b.limit - spent, cur) + ' left', 5000); return; }
  }
}

// ---------- exchange rate ----------
let rateLoading = false, rateError = '', rateAttempt = 0;
async function refreshRate(force) {
  const s = db.settings;
  if (rateLoading) return;
  if (!force && s.rateTime && Date.now() - s.rateTime < 6 * 3600 * 1000) return;
  if (!force && Date.now() - rateAttempt < 5 * 60 * 1000) return;
  rateAttempt = Date.now();
  const status = () => { const el = $('#rate-status'); if (el) el.textContent = rateLoading ? 'Updating…' : rateError; };
  if (!navigator.onLine) { rateError = 'Offline. Using your last rate.'; status(); return; }
  rateLoading = true; rateError = ''; status();
  let ok = false;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/GBP', { cache: 'no-store' });
    const j = await r.json();
    const v = j && j.rates && j.rates.INR;
    if (!(v > 0)) throw new Error('bad');
    s.rate = v; s.rateTime = Date.now(); s.rateManual = false; save(); ok = true;
  } catch (e) { rateError = "Couldn't update the rate. Check your connection, or type a rate."; }
  rateLoading = false;
  if (ok && !sheetStack.length && ['converter', 'more', 'send'].includes(current().s)) render();
  else status();
}

// ---------- navigation ----------
let nav = [{ s: 'home' }];
const current = () => nav[nav.length - 1];
let navDir = '';
function go(s, p) { nav.push(Object.assign({ s }, p || {})); navDir = 'fwd'; render(); window.scrollTo(0, 0); }
function back() { if (nav.length > 1) nav.pop(); navDir = 'back'; render(); }
function setTab(t) { nav = [{ s: t }]; navDir = 'fade'; render(); window.scrollTo(0, 0); }

const ui = {
  statsCur: null, statsPeriod: 'month', statsOffset: 0,
  budgetCur: null, billFilter: 'all', catKind: 'expense',
  txSearch: '', txCur: null,
  txf: { range: 'all', from: '', to: '', cat: '', acc: '', type: '', open: false },
  reportCur: null, cal: { m: null, day: null }, calCur: null,
  conv: { gbpFirst: true, amt: '100' },
  send: { from: null, to: null, sent: '', fee: '', recv: '', date: null, note: '' }
};

function render() {
  applyTheme();
  const top = current();
  const fn = SCREENS[top.s] || SCREENS.home;
  const view = $('#view');
  view.innerHTML = fn(top);
  view.classList.remove('in-fwd', 'in-back', 'in-fade');
  if (navDir) { void view.offsetWidth; view.classList.add('in-' + navDir); navDir = ''; }
  const root = ['home', 'accounts', 'stats', 'more'].includes(nav[0].s) ? nav[0].s : 'home';
  document.querySelectorAll('#tabs button').forEach(b => {
    if (b.dataset.t === root) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const slot = $('#fab-slot');
  slot.innerHTML = '';
  const fab = view.querySelector('.fab');
  if (fab) slot.appendChild(fab);
  hydrateIcons(document);
  runCounters();
  if (fn.after) fn.after(top);
}
// Count-up for big figures when the value changes (e.g. switching ₹/£)
const lastCount = {};
function runCounters() {
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-count]').forEach(el => {
    const key = el.dataset.count, to = Number(el.dataset.v), cur = el.dataset.cur;
    const prev = lastCount[key];
    lastCount[key] = { v: to, cur };
    if (reduce || !prev || prev.v === to) return;
    const from = prev.cur === cur ? prev.v : 0;
    const t0 = performance.now(), dur = 500;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      if (!el.isConnected) return;
      if (k < 1) { el.textContent = money(from + (to - from) * e, cur); requestAnimationFrame(step); }
      else el.innerHTML = moneyHTML(to, cur);
    };
    requestAnimationFrame(step);
  });
}
function hydrateIcons(root) {
  root.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
}
const BRANDS = { ink: ['Classic', null], blue: ['Blue', '#1D4ED8'], saffron: ['Saffron', '#C2410C'], green: ['Green', '#067647'], purple: ['Purple', '#6941C6'] };
function applyTheme() {
  const t = db.settings.theme;
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
  const b = BRANDS[db.settings.brand] ? db.settings.brand : 'ink';
  root.dataset.brand = b;
  const link = document.querySelector('link[rel=apple-touch-icon]');
  const want = b === 'ink' ? 'apple-touch-icon.png' : 'apple-touch-icon-' + b + '.png';
  if (link && !link.href.endsWith(want)) link.setAttribute('href', want);
}

// ---------- building blocks ----------
const header = (title, opts = {}) =>
  '<div class="top">' +
  (opts.back ? '<button class="round" data-a="back" aria-label="Back">' + icon('back') + '</button>' : '') +
  (opts.back ? '<h2>' + esc(title) + '</h2>' : '<h1>' + esc(title) + '</h1>') +
  (opts.right || (opts.back ? '<span class="ghost"></span>' : '')) + '</div>';

const curSeg = (value, action, extra = '') =>
  '<div class="seg" role="group" aria-label="Currency">' +
  CURS.map(c => '<button type="button" class="' + c.toLowerCase() + '" data-a="' + action + '" data-v="' + c + '" ' + extra + ' aria-pressed="' + (value === c) + '">' + CUR[c].sym + ' ' + CUR[c].country + ' · ' + c + '</button>').join('') +
  '</div>';

const icoTile = (name, color, sm) => '<span class="ico' + (sm ? ' sm' : '') + '" style="color:' + color + ';background:' + tint(color) + '">' + icon(name) + '</span>';
const barHTML = (pct, color, thick) => '<div class="bar' + (thick ? ' thick' : '') + '"><i style="width:' + Math.max(0, Math.min(100, pct * 100)).toFixed(1) + '%;background:' + color + '"></i></div>';

function txRow(t) {
  const ic = txIcon(t);
  const v = signed(t);
  return '<div class="swipe"><div class="swipe-acts">' +
    (noEdit(t) ? '' : '<button class="sa-edit" data-a="edit-tx" data-id="' + t.id + '">' + icon('edit') + 'Edit</button>') +
    (noRepeat(t) ? '' : '<button class="sa-rep" data-a="repeat-tx" data-id="' + t.id + '">' + icon('repeat') + 'Repeat</button>') +
    '<button class="sa-del" data-a="del-tx" data-id="' + t.id + '">' + icon('trash') + 'Delete</button></div>' +
    '<button class="item swipe-front" data-a="edit-tx" data-id="' + t.id + '">' + icoTile(ic.name, ic.color) +
    '<span class="col"><span class="t">' + esc(txTitle(t)) + '</span><span class="s">' + esc(txSub(t)) + '</span></span>' +
    '<span class="amt num ' + (v > 0 ? 'pos' : '') + '">' + moneyHTML(v, t.cur, true) + '</span></button></div>';
}

// ---------- screens ----------
const SCREENS = {};

SCREENS.home = function () {
  const cur = db.settings.home;
  const t = today(), ms = periodStart(t), ws = weekStart(t);
  const bal = balances();
  const accs = accountsOf(cur);
  const txs = db.txns.filter(x => x.cur === cur).sort((a, b) => b.date.localeCompare(a.date) || 0);
  const exp = txs.filter(x => x.kind === 'expense');
  const spent = (from, to) => sum(exp.filter(x => x.date >= from && (!to || x.date < to)));
  const monthExp = exp.filter(x => x.date >= ms);
  const monthSpent = sum(monthExp);
  const monthIncome = sum(txs.filter(x => x.kind === 'income' && x.date >= ms));
  const cash = accs.filter(x => x.type !== 'credit');
  const cards = accs.filter(x => x.type === 'credit');
  const total = cash.reduce((a, x) => a + bal[x.id], 0);
  const cardsBal = cards.reduce((a, x) => a + bal[x.id], 0);
  const net = total + cardsBal;

  const todaySpent = spent(t);
  const daysBefore = Math.max(1, dayNum(t) - 1);
  const avg = spent(ms, t) / daysBefore;
  const week = spent(ws);
  const lastWeek = spent(addDays(ws, -7), addDays(t, -6));
  const lms = periodStart(addDays(ms, -1));
  const lastMonthSoFar = spent(lms, addDays(lms, daysBetween(ms, t) + 1));
  const trend = (v, c, label) => {
    if (!(c > 0)) return '<span class="tiny mut">—</span>';
    const ch = (v - c) / c * 100;
    return '<span class="tiny semi ' + (ch > 0 ? 'neg' : 'pos') + '">' + (ch > 0 ? '+' : '−') + Math.round(Math.abs(ch)) + '% ' + label + '</span>';
  };
  const overall = db.budgets.find(b => b.key === '__overall__' && b.cur === cur);
  const left = daysBetween(t, periodEnd(t)) - 1;

  let budgetBlock;
  if (overall && overall.limit > 0) {
    const over = monthSpent > overall.limit;
    budgetBlock = '<div class="sec" style="gap:6px"><div class="between small"><span class="mut">' + (payday() ? 'Budget this pay period' : 'Monthly budget') + '</span><span class="num semi">' + money(monthSpent, cur) + ' of ' + money(overall.limit, cur) + '</span></div>' +
      barHTML(monthSpent / overall.limit, over ? 'var(--neg)' : accVar(cur), true) +
      '<span class="tiny ' + (over ? 'neg' : 'mut') + '">' + (over ? 'Over by ' + money(monthSpent - overall.limit, cur) : money(overall.limit - monthSpent, cur) + ' left · ' + left + ' day' + (left === 1 ? '' : 's') + ' to go') + '</span></div>';
  } else {
    budgetBlock = '<button class="link" style="text-align:left" data-a="go" data-s="budgets">+ Set a monthly budget</button>';
  }

  // banners
  const banners = [];
  if (!storageOK) banners.push(['alert', 'Safari is blocking storage, so nothing will be saved. Turn off Private Browsing and add Wallet to your Home Screen.', 'warn', '']);
  const noData = db.txns.length === 0 && db.accounts.every(a => !a.opening);
  if (noData) banners.push(['bank', 'Start by typing today\'s balance in each account.', '', 'tab" data-t="accounts']);
  const lb = db.settings.lastBackup;
  if (db.txns.length >= 5 && (!lb || Date.now() - lb > 7 * 864e5)) banners.push(['cloud', lb ? 'Last backup was ' + Math.floor((Date.now() - lb) / 864e5) + ' days ago. Back up to iCloud Drive.' : 'Back up to iCloud Drive so you never lose your data.', 'warn', 'backup']);
  db.bills.filter(b => b.cur === cur).forEach(b => {
    const c = nextCycle(b);
    if (c.pay > addDays(t, 3)) return;
    const text = c.overdue ? b.name + ' ' + money(b.amt, cur) + ' was due ' + shortDate(c.pay) + '. Tap to mark paid.'
      : b.name + ' ' + money(b.amt, cur) + ' due ' + dueWhen(c.pay) + (b.auto ? ' · added automatically. Paid already? Tap.' : '. Tap to mark paid.');
    const hk = 'bill:' + b.id + ':' + c.due;
    if ((db.settings.hidden || {})[hk]) return;
    banners.push(['bell', text, c.overdue ? 'warn' : '', 'pay-bill" data-id="' + b.id, hk]);
  });
  accs.filter(a => a.type === 'credit' && a.dueDay > 0 && -bal[a.id] > 0.004).forEach(a => {
    const fake = { day: a.dueDay };
    const nd = nextDue(fake);
    const hk = 'card:' + a.id + ':' + nd;
    if (nd <= addDays(t, 3) && !(db.settings.hidden || {})[hk]) banners.push(['card', a.name + ' payment due ' + dueWhen(nd) + ': ' + money(-bal[a.id], cur) + ' owed. Tap to pay.', 'warn', 'pay-card" data-id="' + a.id, hk]);
  });
  const mk = 'check:' + t.slice(0, 7);
  if (db.txns.length >= 5 && db.settings.lastCheck !== t.slice(0, 7) && !(db.settings.hidden || {})[mk])
    banners.push(['bank', 'Monthly check: do your balances match your bank apps? Tap to check them in one go.', '', 'balance-check', mk]);
  const bannerHTML = banners.map(b => {
    if (b[4]) return '<div class="banner ' + b[2] + ' has-x"><button class="bmain" data-a="' + b[3] + '">' + icon(b[0]) + '<span class="small">' + esc(b[1]) + '</span></button>' +
      '<button class="bx" data-a="banner-x" data-k="' + esc(b[4]) + '" aria-label="Dismiss this reminder">' + icon('close') + '</button></div>';
    const tag = b[3] ? 'button data-a="' + b[3] + '"' : 'div';
    return '<' + tag + ' class="banner ' + b[2] + '" style="text-align:left;width:100%">' + icon(b[0]) + '<span class="small">' + esc(b[1]) + '</span></' + (b[3] ? 'button' : 'div') + '>';
  }).join('');

  const top3 = monthExp.slice().sort((a, b) => b.amt - a.amt).slice(0, 3);
  const sl = slices(monthExp).slice(0, 5);
  const largest = sl.length ? sl[0].amt : 1;

  return '<div class="stack" style="--acc:' + accVar(cur) + '">' +
    '<div class="top"><div class="col" style="gap:0"><span class="small mut">' + esc(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) + '</span><h1>' + greeting() + '</h1></div>' +
    '<button class="round" data-a="go" data-s="transactions" aria-label="Search transactions">' + icon('search') + '</button></div>' +
    curSeg(cur, 'home-cur') +
    bannerHTML +
    '<section class="hero ' + cur + '" data-sym="' + CUR[cur].sym + '"><div><div class="small" style="opacity:.9">Money in accounts · ' + cur + '</div><div class="big num" data-count="hero" data-v="' + total + '" data-cur="' + cur + '">' + moneyHTML(total, cur) + '</div>' +
    (goalsTotal(cur) > 0 ? '<button class="small" data-a="go" data-s="goals" style="border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:12px;padding:4px 10px;margin-top:6px">+ ' + moneyHTML(goalsTotal(cur), cur) + ' set aside in goals</button>' : '') + '</div>' +
    '<div class="pair"><div><span class="tiny">Income · ' + periodShort() + '</span><span class="num">' + moneyHTML(monthIncome, cur) + '</span></div>' +
    '<div><span class="tiny">Spent · ' + periodShort() + '</span><span class="num">' + moneyHTML(monthSpent, cur) + '</span></div></div></section>' +
    safeCard(cur, bal, total) + quickAdd(cur) +
    reportBanner(cur) + goalsCard(cur) +

    '<section class="card sec"><div class="between"><h3>Expenses</h3><button class="link" data-a="tab" data-t="stats">Stats</button></div>' +
    '<div class="tiles">' +
    '<div class="tile"><span class="tiny mut">Today</span><span class="num">' + moneyHTML(todaySpent, cur) + '</span>' + trend(todaySpent, avg, 'vs avg') + '</div>' +
    '<div class="tile"><span class="tiny mut">This week</span><span class="num">' + moneyHTML(week, cur) + '</span>' + trend(week, lastWeek, 'vs last') + '</div>' +
    '<div class="tile"><span class="tiny mut">' + (payday() ? 'Since payday' : 'This month') + '</span><span class="num">' + moneyHTML(monthSpent, cur) + '</span>' + trend(monthSpent, lastMonthSoFar, payday() ? 'vs last' : 'vs ' + monthName(lms, 'short')) + '</div>' +
    '</div>' + budgetBlock + '</section>' +
    (cards.length ? '<section class="card sec"><div class="between"><h3>Net balance</h3><span class="num bold ' + (net < 0 ? 'neg' : '') + '" style="font-size:20px">' + moneyHTML(net, cur) + '</span></div>' +
      '<div class="sec" style="gap:8px"><div class="between small"><span class="mut">Money in accounts</span><span class="num semi">' + moneyHTML(total, cur) + '</span></div>' +
      cards.map(c => { const v = bal[c.id]; return '<button class="between small" style="border:0;background:none;padding:0;width:100%;color:inherit" data-a="go" data-s="account" data-id="' + c.id + '"><span class="mut">' + esc(c.name) + (v > 0.004 ? ' (in credit)' : ' owed') + '</span><span class="num semi ' + (v < -0.004 ? 'neg' : v > 0.004 ? 'pos' : '') + '">' + moneyHTML(v, cur, true) + '</span></button>'; }).join('') +
      '<span class="tiny mut">What you\'d have left after paying off your cards.</span></div></section>' : '') +

    '<section class="card sec" style="gap:4px"><div class="between" style="padding-bottom:6px"><h3>Top expenses</h3><span class="small mut">' + esc(periodLong()) + '</span></div>' +
    (top3.length ? top3.map((x, i) => {
      const ic = txIcon(x);
      return '<button class="item" data-a="edit-tx" data-id="' + x.id + '"><span class="num bold" style="width:18px;color:var(--acc)">' + (i + 1) + '</span>' + icoTile(ic.name, ic.color) +
        '<span class="col"><span class="t">' + esc(x.note || txTitle(x)) + '</span><span class="s">' + esc(shortDate(x.date) + (acc(x.acc) ? ' · ' + acc(x.acc).name : '')) + '</span></span><span class="amt num bold">' + moneyHTML(x.amt, cur) + '</span></button>';
    }).join('') : '<p class="empty">No expenses yet ' + (payday() ? 'this pay period' : 'this month') + '.</p>') + '</section>' +

    '<section class="sec"><div class="between"><h3>Accounts &amp; cards</h3><button class="link" data-a="tab" data-t="accounts">See all</button></div><div class="strip">' +
    accs.map(a => {
      const v = bal[a.id];
      return '<button class="acct" data-a="go" data-s="account" data-id="' + a.id + '">' + icoTile(a.type === 'credit' ? 'card' : a.type === 'cash' ? 'cash' : 'bank', v < 0 ? 'var(--neg)' : accVar(cur), true) +
        '<span><span class="small mut" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(a.name) + '</span><span class="num ' + (v < 0 ? 'neg' : '') + '">' + moneyHTML(v, cur) + '</span></span></button>';
    }).join('') + '</div></section>' +

    '<section class="card sec"><div class="between"><h3>Spending by category</h3><span class="small mut">' + esc(periodLong()) + '</span></div>' +
    (sl.length ? sl.map(s => '<button class="row" style="border:0;background:none;padding:0;text-align:left;width:100%" data-a="home-cat" data-k="' + esc(s.key) + '">' + icoTile(s.icon, s.color, true) + '<span class="grow sec" style="gap:6px"><span class="between small"><span class="semi">' + esc(s.name) + '</span><span class="num semi">' + moneyHTML(s.amt, cur) + '</span></span>' + barHTML(s.amt / largest, s.color) + '</span></button>').join('')
      : '<p class="empty">Add an expense to see where your money goes.</p>') + '</section>' +

    '<section class="sec"><div class="between"><h3>Recent transactions</h3><button class="link" data-a="go" data-s="transactions">See all</button></div>' +
    '<div class="card tight list">' + (txs.length ? txs.slice(0, 6).map(txRow).join('') : '<p class="empty">Nothing yet. Tap + to add your first transaction.</p>') + '</div></section>' +
    '</div>' +
    '<button class="fab" data-a="add-tx" aria-label="Add transaction">' + icon('plus') + '</button>';
};

SCREENS.accounts = function () {
  const bal = balances();
  return '<div class="stack">' +
    header('Accounts & cards', { right: '<button class="round dark" data-a="account-form" aria-label="Add account">' + icon('plus') + '</button>' }) +
    CURS.map(cur => {
      const list = accountsOf(cur);
      const net = list.reduce((a, x) => a + bal[x.id], 0);
      return '<section class="sec"><div class="between"><h3>' + CUR[cur].sym + ' ' + CUR[cur].country + ' · ' + cur + '</h3><span class="num semi small" style="color:' + accVar(cur) + '">Net ' + money(net, cur) + '</span></div>' +
        '<div class="card tight list">' + (list.length ? list.map(a => {
          const v = bal[a.id];
          const owed = Math.max(0, -v);
          let sub = a.type === 'bank' ? 'Bank account' : a.type === 'cash' ? 'Cash' : 'Credit card';
          if (a.type === 'credit') {
            const p = [];
            if (a.dueDay) p.push('Due on the ' + ordinal(a.dueDay));
            if (a.limit) p.push('limit ' + money(a.limit, cur));
            if (p.length) sub = p.join(' · ');
          }
          return '<button class="item" data-a="go" data-s="account" data-id="' + a.id + '" style="flex-wrap:wrap">' +
            icoTile(a.type === 'credit' ? 'card' : a.type === 'cash' ? 'cash' : 'bank', a.type === 'credit' ? 'var(--ink)' : accVar(cur)) +
            '<span class="col"><span class="t">' + esc(a.name) + '</span><span class="s">' + esc(sub) + '</span></span>' +
            '<span style="text-align:right"><span class="amt num ' + (a.type === 'credit' && v > 0.004 ? 'pos' : '') + '" style="display:block">' + money(a.type === 'credit' ? (v > 0.004 ? v : owed) : v, cur) + '</span>' + (a.type === 'credit' ? '<span class="tiny mut">' + (v > 0.004 ? 'in credit' : 'owed') + '</span>' : '') + '</span>' +
            (a.type === 'credit' && a.limit ? '<span style="flex-basis:100%">' + barHTML(owed / a.limit, owed / a.limit > 0.8 ? 'var(--neg)' : accVar(cur)) + '</span>' : '') +
            '</button>';
        }).join('') : '<p class="empty">No ' + CUR[cur].sym + ' accounts yet.</p>') + '</div></section>';
    }).join('') +
    '<p class="note">Tap an account to see its transactions or change its balance.</p></div>';
};

SCREENS.account = function (p) {
  const a = acc(p.id);
  if (!a) { nav.pop(); return SCREENS[current().s](current()); }
  const v = balances()[a.id];
  const owed = Math.max(0, -v);
  const txs = db.txns.filter(t => t.acc === a.id).sort((x, y) => y.date.localeCompare(x.date));
  return '<div class="stack">' +
    header(a.name, { back: true, right: '<button class="round" data-a="account-form" data-id="' + a.id + '" aria-label="Edit account">' + icon('edit') + '</button>' }) +
    '<section class="card sec" style="gap:6px"><span class="small mut">' + (a.type === 'credit' ? (v > 0.004 ? 'In credit (you paid extra)' : 'Outstanding') : 'Balance') + '</span>' +
    '<span class="num bold ' + (a.type === 'credit' && v > 0.004 ? 'pos' : '') + '" style="font-size:34px">' + moneyHTML(a.type === 'credit' ? (v > 0.004 ? v : owed) : v, a.cur) + '</span>' +
    (a.type === 'credit' && a.limit ? barHTML(owed / a.limit, accVar(a.cur)) + '<span class="tiny mut">' + money(owed, a.cur) + ' used of ' + money(a.limit, a.cur) + ' limit</span>' +
      '<span class="small semi">' + money(a.limit + v, a.cur) + ' available to spend' + (v > 0.004 ? ' (limit + ' + money(v, a.cur) + ' extra)' : '') + '</span>' : '') +
    (a.type === 'credit' && a.dueDay ? '<span class="tiny mut">Payment due on the ' + ordinal(a.dueDay) + '</span>' : '') +
    (a.type === 'credit' ? '<button class="btn" style="margin-top:10px" data-a="pay-card" data-id="' + a.id + '">' + (owed > 0.004 ? 'Pay bill now' : 'Make a payment') + '</button>' : '') +
    '</section>' +
    '<section class="sec"><h3>Transactions</h3><div class="card tight list">' + (txs.length ? txs.map(txRow).join('') : '<p class="empty">No transactions yet.</p>') + '</div></section></div>';
};

function statsRange(o) {
  const period = ui.statsPeriod, t = today();
  if (period === 'week') { const s = addDays(weekStart(t), 7 * o); return [s, addDays(s, 7)]; }
  if (period === 'month') { const s = addMonths(t, o); return [s, addMonths(s, 1)]; }
  const y = Number(t.slice(0, 4)) + o; return [y + '-01-01', (y + 1) + '-01-01'];
}
function statsLabel(s, e) {
  const period = ui.statsPeriod;
  return period === 'week' ? shortDate(s) + ' – ' + shortDate(addDays(e, -1)) : period === 'month' ? pd(s).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : s.slice(0, 4);
}
SCREENS.stats = function () {
  const cur = ui.statsCur || db.settings.home;
  const period = ui.statsPeriod, off = ui.statsOffset;
  const range = statsRange;
  const [s, e] = range(off);
  const txs = db.txns.filter(x => x.cur === cur);
  const inR = (x, a, b) => x.date >= a && x.date < b;
  const exp = txs.filter(x => x.kind === 'expense' && inR(x, s, e));
  const spent = sum(exp), income = sum(txs.filter(x => x.kind === 'income' && inR(x, s, e)));
  const saved = income - spent;
  const label = statsLabel(s, e);
  const buckets = [];
  for (let i = 5; i >= 0; i--) {
    const [a, b] = range(off - i);
    const v = sum(txs.filter(x => x.kind === 'expense' && inR(x, a, b)));
    buckets.push({ v, on: i === 0, l: period === 'week' ? pd(a).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : period === 'month' ? monthName(a, 'short') : a.slice(0, 4) });
  }
  const maxB = Math.max(1, ...buckets.map(b => b.v));
  const compact = v => v >= 1e5 ? (v / 1e5).toFixed(1).replace(/\.0$/, '') + 'L' : v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : Math.round(v).toString();
  const sl = slices(exp);
  const C = 2 * Math.PI * 64;
  let accA = 0;
  const seenC = {};
  sl.forEach(x => { const n = seenC[x.color] = (seenC[x.color] || 0) + 1; x.shade = n === 1 ? x.color : 'color-mix(in srgb, ' + x.color + ' ' + Math.max(35, 100 - (n - 1) * 30) + '%, var(--card))'; });
  const arcs = sl.map((x, i) => {
    const len = spent > 0 ? x.amt / spent * C : 0;
    const gap = sl.length > 1 ? Math.min(1.5, len / 2) : 0;
    const arc = '<circle cx="90" cy="90" r="64" fill="none" style="stroke:' + x.shade + '" stroke-width="24" stroke-dasharray="' + Math.max(0, len - gap).toFixed(2) + ' ' + (C - len + gap).toFixed(2) + '" stroke-dashoffset="' + (-accA).toFixed(2) + '"/>';
    accA += len;
    return arc;
  }).join('');

  return '<div class="stack" style="--acc:' + accVar(cur) + '">' + header('Stats') +
    curSeg(cur, 'stats-cur') +
    '<div class="seg" role="group" aria-label="Period">' + ['week', 'month', 'year'].map(pp => '<button data-a="stats-period" data-v="' + pp + '" aria-pressed="' + (period === pp) + '">' + pp[0].toUpperCase() + pp.slice(1) + '</button>').join('') + '</div>' +
    '<div class="row"><button class="round" data-a="stats-off" data-v="-1" aria-label="Previous">' + icon('back') + '</button><span class="grow bold" style="text-align:center">' + esc(label) + '</span>' +
    '<button class="round" data-a="stats-off" data-v="1" aria-label="Next" ' + (off >= 0 ? 'disabled style="opacity:.3"' : '') + '>' + icon('chev') + '</button></div>' +
    '<div class="tiles">' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Spent</span><span class="num">' + money(spent, cur) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Income</span><span class="num">' + money(income, cur) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Saved</span><span class="num ' + (saved < 0 ? 'neg' : '') + '">' + money(saved, cur) + '</span>' + (income > 0 ? '<span class="tiny mut">' + Math.round(saved / income * 100) + '% of income</span>' : '') + '</div></div>' +
    '<div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))"><button class="btn line" style="min-height:48px" data-a="go" data-s="calendar">' + icon('calendar') + ' Calendar</button><button class="btn line" style="min-height:48px" data-a="report-open" data-m="' + monthStart(addMonths(today(), -1)) + '">' + icon('report') + ' Monthly report</button></div>' +
    '<section class="card sec"><h3>Spending trend</h3><div class="trend">' +
    buckets.map(b => '<div><span class="tiny mut num">' + (b.v ? compact(b.v) : '') + '</span><div class="b' + (b.on ? ' on' : '') + '" style="height:' + Math.max(2, b.v / maxB * 120).toFixed(0) + 'px"></div><span class="tiny ' + (b.on ? 'bold' : 'mut') + '">' + esc(b.l) + '</span></div>').join('') +
    '</div></section>' +
    '<section class="card sec"><h3>By category</h3>' +
    (sl.length ? '<div class="donut"><svg viewBox="0 0 180 180" role="img" aria-label="Spending split by category">' + arcs + '</svg><div class="mid"><span class="tiny mut">Total</span><span class="num bold">' + money(spent, cur) + '</span></div></div>' +
      '<div class="legend">' + sl.map((x, i) =>
        '<button class="row legend-row" data-a="stats-cat" data-k="' + esc(x.key) + '"><span class="dot" style="background:' + x.shade + '"></span><span class="grow semi">' + esc(x.name) + '</span><span class="mut" style="width:44px;text-align:right">' + Math.round(x.amt / spent * 100) + '%</span><span class="num semi" style="min-width:86px;text-align:right">' + money(x.amt, cur) + '</span>' + icon('chev', 'chev') + '</button>' +
        x.children.map(c => '<button class="row legend-row small mut" style="padding-left:22px" data-a="stats-cat" data-k="' + esc(x.key) + '" data-c="' + esc(c.name) + '">' + icon(c.icon) + '<span class="grow">' + esc(c.name) + '</span><span class="num">' + money(c.amt, cur) + '</span>' + icon('chev', 'chev') + '</button>').join('')
      ).join('') + '</div>'
      : '<p class="empty">No expenses in this ' + period + '.</p>') +
    (sl.length ? '<p class="note">Tap a category to see its transactions.</p>' : '') +
    '</section></div>';
};

SCREENS['cat-tx'] = function (p) {
  const cur = ui.statsCur || db.settings.home;
  const [s, e] = statsRange(ui.statsOffset);
  const inKey = t => budgetKey(cat(t.cat)) === p.k;
  const all = db.txns.filter(t => t.kind === 'expense' && t.cur === cur && t.date >= s && t.date < e && inKey(t));
  const modes = [...new Set(all.map(t => { const c = cat(t.cat); return c && c.group ? c.name : null; }).filter(Boolean))];
  const list = (p.c ? all.filter(t => { const c = cat(t.cat); return c && c.name === p.c; }) : all).sort((a, b) => b.date.localeCompare(a.date));
  const total = sum(list);
  const first = all.length ? cat(all[0].cat) : null;
  const ic = first && first.group ? TRAVEL_ICON : (first ? first.icon : 'tag');
  const days = {};
  list.forEach(t => { (days[t.date] = days[t.date] || []).push(t); });
  const biggest = list.slice().sort((a, b) => b.amt - a.amt)[0];
  return '<div class="stack" style="--acc:' + accVar(cur) + '">' + header(p.k, { back: true }) +
    '<section class="hero ' + cur + '" style="gap:14px"><div class="row">' + '<span class="ico" style="background:rgba(255,255,255,.18);color:#fff">' + icon(ic) + '</span>' +
    '<span class="col"><span class="small" style="opacity:.9">' + esc((p.c ? p.c + ' · ' : '') + statsLabel(s, e)) + '</span><span class="big num">' + money(total, cur) + '</span></span></div>' +
    '<div class="pair"><div><span class="tiny">Transactions</span><span class="num">' + list.length + '</span></div><div><span class="tiny">Average</span><span class="num">' + money(list.length ? total / list.length : 0, cur) + '</span></div></div></section>' +
    (modes.length > 1 || p.c ? '<div class="chips"><button class="chip trv" data-a="cat-tx-mode" data-k="' + esc(p.k) + '" data-c="" aria-pressed="' + !p.c + '">All</button>' +
      modes.map(m => '<button class="chip trv" data-a="cat-tx-mode" data-k="' + esc(p.k) + '" data-c="' + esc(m) + '" aria-pressed="' + (p.c === m) + '">' + esc(m) + '</button>').join('') + '</div>' : '') +
    (biggest && list.length > 1 ? '<p class="small mut" style="margin:0">Biggest: ' + esc((biggest.note || txTitle(biggest)) + ' · ' + money(biggest.amt, cur) + ' on ' + shortDate(biggest.date)) + '</p>' : '') +
    (list.length ? Object.keys(days).sort().reverse().map(d =>
      '<section class="sec" style="gap:8px"><h3 class="small mut">' + esc(pd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' })) + '</h3><div class="card tight list">' + days[d].map(txRow).join('') + '</div></section>').join('')
      : '<p class="empty" style="text-align:center">No transactions here any more.</p>') +
    '</div>';
};

SCREENS.more = function () {
  const s = db.settings;
  const row = (ic, title, value, action, extra) => '<button class="item" data-a="' + action + '" ' + (extra || '') + '><span class="ico sm" style="background:var(--soft)">' + icon(ic) + '</span><span class="col"><span class="t" style="font-weight:500">' + title + '</span></span>' + (value ? '<span class="small mut">' + esc(value) + '</span>' : '') + icon('chev', 'chev') + '</button>';
  const lb = s.lastBackup ? new Date(s.lastBackup).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never';
  return '<div class="stack">' + header('More') +
    '<button class="dark-card" data-a="go" data-s="converter" style="border:0;text-align:left;display:flex;flex-direction:column;gap:6px">' +
    '<span class="between"><span class="semi">Currency converter</span><span class="tiny mut">' + (s.rate ? (s.rateManual ? 'Your rate' : 'Live rate') : 'Tap to load') + '</span></span>' +
    '<span class="num bold" style="font-size:24px">' + (s.rate ? '£1 = ₹' + s.rate.toFixed(2) : '£ ↔ ₹') + '</span></button>' +
    '<section class="sec"><h3 class="small mut" style="margin-left:4px">MONEY</h3><div class="card tight list">' +
    row('grid', 'Categories', db.cats.length, 'go', 'data-s="categories"') +
    row('pie', 'Budgets', '₹ & £', 'go', 'data-s="budgets"') +
    row('repeat', 'Recurring bills', db.bills.filter(b => b.auto).length + ' active', 'go', 'data-s="bills"') +
    row('send', 'Send money home', '£ → ₹', 'go', 'data-s="send"') +
    row('target', 'Savings goals', db.goals.length ? db.goals.length + ' goal' + (db.goals.length === 1 ? '' : 's') : '', 'go', 'data-s="goals"') +
    '</div></section>' +
    '<section class="sec"><h3 class="small mut" style="margin-left:4px">INSIGHTS</h3><div class="card tight list">' +
    row('report', 'Monthly report', monthName(addMonths(today(), -1)), 'report-open', 'data-m="' + monthStart(addMonths(today(), -1)) + '"') +
    row('calendar', 'Spending calendar', '', 'go', 'data-s="calendar"') +
    row('repeat', 'Coming up (next 30 days)', '', 'go', 'data-s="upcoming"') +
    row('bank', 'Check balances', s.lastCheck === today().slice(0, 7) ? 'Done this month' : '', 'balance-check') +
    row('sparkle', 'Quick add buttons', db.favs.length ? String(db.favs.length) : '', 'go', 'data-s="favs"') +
    '</div></section>' +
    '<section class="sec"><h3 class="small mut" style="margin-left:4px">YOUR DATA (ON THIS PHONE)</h3><div class="card tight list">' +
    row('cloud', 'Back up to iCloud Drive', 'Last: ' + lb, 'backup') +
    row('upload', 'Restore from a backup', '', 'restore') +
    row('download', 'Export to CSV', '', 'export-csv') +
    row('search', 'Search transactions', db.txns.length, 'go', 'data-s="transactions"') +
    '</div><p class="note">Your data is stored only on this iPhone. Back up regularly and save the file to iCloud Drive.</p></section>' +
    '<section class="sec"><h3 class="small mut" style="margin-left:4px">APP</h3><div class="card tight list">' +
    '<div class="item"><span class="ico sm" style="background:var(--soft)">' + icon('calendar') + '</span><span class="col"><span class="t" style="font-weight:500">Payday</span><span class="s">Budgets and spending run from payday to payday</span></span>' +
    '<select id="set-payday" class="inp" style="width:auto;min-height:40px" aria-label="Payday"><option value="0">1st (calendar month)</option>' + Array.from({ length: 30 }, (_, i) => i + 2).map(d => '<option value="' + d + '"' + (payday() === d ? ' selected' : '') + '>' + ordinal(d) + '</option>').join('') + '</select></div>' +
    '<div class="item"><span class="ico sm" style="background:var(--soft)">' + icon('globe') + '</span><span class="col"><span class="t" style="font-weight:500">Home currency</span></span>' +
    '<div class="chips">' + CURS.map(c => '<button class="chip ' + c.toLowerCase() + '" data-a="home-cur" data-v="' + c + '" aria-pressed="' + (s.home === c) + '">' + CUR[c].sym + ' ' + c + '</button>').join('') + '</div></div>' +
    '<div class="item"><span class="ico sm" style="background:var(--soft)">' + icon('moon') + '</span><span class="col"><span class="t" style="font-weight:500">Appearance</span></span>' +
    '<div class="chips">' + [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(x => '<button class="chip" data-a="theme" data-v="' + x[0] + '" aria-pressed="' + (s.theme === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="item" style="flex-wrap:wrap"><span class="ico sm" style="background:var(--soft)">' + icon('sparkle') + '</span><span class="col"><span class="t" style="font-weight:500">App colour</span><span class="s">Buttons, tabs and the Home Screen icon</span></span>' +
    '<div class="swatches" style="flex-basis:100%;padding-left:46px">' + Object.keys(BRANDS).map(k => '<button data-a="brand" data-v="' + k + '" aria-label="' + BRANDS[k][0] + '" aria-pressed="' + ((s.brand || 'ink') === k) + '" style="border-color:' + ((s.brand || 'ink') === k ? 'var(--ink)' : 'transparent') + '"><span style="background:' + (BRANDS[k][1] || 'var(--ink)') + '"></span></button>').join('') + '</div></div>' +
    '</div></section>' +
    '<button class="btn danger" data-a="erase">Erase all data on this phone</button></div>';
};

SCREENS.converter = function () {
  const s = db.settings, c = ui.conv;
  const rate = s.rate;
  const from = c.gbpFirst ? 'GBP' : 'INR', to = c.gbpFirst ? 'INR' : 'GBP';
  const amt = parseNum(c.amt);
  const res = rate > 0 ? (c.gbpFirst ? amt * rate : amt / rate) : null;
  const bal = balances();
  const inr = db.accounts.filter(a => a.cur === 'INR').reduce((x, a) => x + bal[a.id], 0);
  const gbp = db.accounts.filter(a => a.cur === 'GBP').reduce((x, a) => x + bal[a.id], 0);
  const worth = rate > 0 ? inr + gbp * rate : null;
  const quick = c.gbpFirst ? [10, 50, 100, 500] : [1000, 5000, 10000, 50000];
  const status = rateLoading ? 'Updating…' : rateError ? rateError : s.rateTime ? (s.rateManual ? 'Your rate' : 'Live rate') + ' · ' + new Date(s.rateTime).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Type a rate or tap Refresh';
  const box = (cu, inner) => '<div style="background:' + tint(accVar(cu)) + ';border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:4px"><span class="tiny bold" style="color:' + accVar(cu) + '">' + (cu === 'GBP' ? 'BRITISH POUND · GBP' : 'INDIAN RUPEE · INR') + '</span>' + inner + '</div>';
  return '<div class="stack">' + header('Converter', { back: true }) +
    '<section class="card sec" style="position:relative;padding:14px;gap:10px">' +
    box(from, '<label class="row" style="gap:4px"><b class="num" style="font-size:28px;color:' + accVar(from) + '">' + CUR[from].sym + '</b><input id="conv-amt" class="num" inputmode="decimal" aria-label="Amount in ' + from + '" value="' + esc(c.amt) + '" style="border:0;background:transparent;outline:none;font-size:32px;font-weight:700;width:100%;color:var(--ink)"></label>') +
    box(to, '<span class="num bold" id="conv-res" style="font-size:32px">' + (res == null ? '—' : money(res, to)) + '</span>') +
    '<button class="round dark" data-a="conv-swap" aria-label="Swap currencies" style="position:absolute;right:28px;top:50%;margin-top:-22px;border:4px solid var(--card)">' + icon('swap') + '</button></section>' +
    '<div class="tiles" style="grid-template-columns:repeat(4,minmax(0,1fr))">' + quick.map(v => '<button class="chip" style="justify-content:center;border-radius:14px;min-height:44px" data-a="conv-quick" data-v="' + v + '">' + money(v, from) + '</button>').join('') + '</div>' +
    '<section class="card sec"><div class="row"><span class="semi grow">£1 =</span><b style="color:var(--inr)">₹</b><input id="conv-rate" class="inp num" inputmode="decimal" aria-label="Rupees per pound" style="width:120px;text-align:right;font-weight:700" value="' + (rate ? rate.toFixed(2) : '') + '" placeholder="Rate"></div>' +
    '<div class="between"><span class="tiny mut" id="rate-status">' + esc(status) + '</span><button class="link" data-a="rate-refresh">Refresh</button></div>' +
    '<a class="tiny mut" href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates by Exchange Rate API</a></section>' +
    '<section class="dark-card sec"><div class="between"><h3>Total net worth</h3><span class="tiny mut">Both wallets</span></div>' +
    '<div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="sub"><span class="tiny mut">In rupees</span><div class="num bold" id="worth-inr">' + (worth == null ? '—' : money(worth, 'INR')) + '</div></div>' +
    '<div class="sub"><span class="tiny mut">In pounds</span><div class="num bold" id="worth-gbp">' + (worth == null ? '—' : money(worth / rate, 'GBP')) + '</div></div></div>' +
    '<span class="tiny mut">' + money(inr, 'INR') + ' in India + ' + money(gbp, 'GBP') + ' in the UK</span></section></div>';
};
SCREENS.converter.after = () => { refreshRate(false); };

SCREENS.budgets = function () {
  const cur = ui.budgetCur || db.settings.home;
  const ms = periodStart();
  const month = db.txns.filter(t => t.kind === 'expense' && t.cur === cur && t.date >= ms);
  const bud = k => db.budgets.find(b => b.key === k && b.cur === cur);
  const cats = db.cats.filter(c => c.kind === 'expense' && scopeOK(c, cur)).sort((a, b) => a.order - b.order);
  const rows = cats.filter(c => !c.group).map(c => ({ key: c.name, name: c.name, icon: c.icon, spent: sum(month.filter(t => budgetKey(cat(t.cat)) === c.name)), b: bud(c.name), children: [] }));
  const modes = cats.filter(c => c.group === TRAVEL);
  if (modes.length) {
    const children = modes.map(m => ({ name: m.name, icon: m.icon, amt: sum(month.filter(t => t.cat === m.id)) }));
    rows.push({ key: TRAVEL, name: TRAVEL, icon: TRAVEL_ICON, spent: sum(children, x => x.amt), b: bud(TRAVEL), children });
  }
  const prog = r => r.b && r.b.limit > 0 ? r.spent / r.b.limit : 0;
  rows.sort((a, b) => (b.b ? 1 : 0) - (a.b ? 1 : 0) || prog(b) - prog(a));
  const total = sum(month), ov = bud('__overall__');
  const p = ov && ov.limit > 0 ? total / ov.limit : 0;
  const C = 2 * Math.PI * 38;
  return '<div class="stack" style="--acc:' + accVar(cur) + '">' + header('Budgets', { back: true }) + curSeg(cur, 'budget-cur') +
    '<button class="hero ' + cur + '" data-a="budget-form" data-k="__overall__" data-n="Monthly budget" style="border:0;text-align:left;flex-direction:row;align-items:center">' +
    '<svg width="92" height="92" viewBox="0 0 96 96" aria-hidden="true" style="flex:none"><circle cx="48" cy="48" r="38" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="12"/><circle cx="48" cy="48" r="38" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (C * Math.min(p, 1)).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 48 48)"/><text x="48" y="54" text-anchor="middle" fill="#fff" font-size="18" font-weight="700">' + (ov ? Math.round(p * 100) + '%' : '—') + '</text></svg>' +
    '<span style="display:flex;flex-direction:column;gap:4px"><span class="small" style="opacity:.9">' + (payday() ? 'Budget since ' + shortDate(ms) : monthName(ms) + ' budget') + '</span><span class="num bold" style="font-size:24px">' + money(total, cur) + '</span><span class="small" style="opacity:.9">' +
    (ov ? (total > ov.limit ? 'Over by ' + money(total - ov.limit, cur) : 'of ' + money(ov.limit, cur) + ' · ' + money(ov.limit - total, cur) + ' left') : 'Tap to set a monthly budget') + '</span></span></button>' +
    '<div class="card tight list">' + rows.map(r => {
      const lim = r.b ? r.b.limit : 0;
      const pr = prog(r), over = r.b && r.spent > lim, warn = pr >= 0.9;
      const note = r.b ? (over ? 'Over by ' + money(r.spent - lim, cur) : pr >= 0.999 ? 'Fully used' : warn ? 'Almost used · ' + money(lim - r.spent, cur) + ' left' : money(lim - r.spent, cur) + ' left') : (r.spent > 0 ? 'No budget · ' + money(r.spent, cur) + ' spent' : 'No budget');
      return '<button class="item" data-a="budget-form" data-k="' + esc(r.key) + '" data-n="' + esc(r.name) + '" style="flex-direction:column;align-items:stretch;gap:8px">' +
        '<span class="row">' + icoTile(r.icon, accVar(cur), true) + '<span class="col"><span class="t">' + esc(r.name) + '</span><span class="tiny semi ' + (over ? 'neg' : warn ? 'warn' : 'mut') + '">' + esc(note) + '</span></span>' +
        (r.b ? '<span class="num small semi">' + money(r.spent, cur) + ' / ' + money(lim, cur) + '</span>' : '<span class="small semi" style="color:var(--acc)">Set</span>') + '</span>' +
        (r.b ? barHTML(pr, over ? 'var(--neg)' : warn ? 'var(--warn)' : accVar(cur)) : '') +
        (r.children.length ? '<span class="mini">' + r.children.map(c => '<span style="background:var(--soft);border-radius:12px;padding:8px 4px;display:flex;flex-direction:column;align-items:center;gap:3px">' + icon(c.icon) + '<span class="tiny mut">' + esc(c.name) + '</span><span class="num bold tiny">' + money(c.amt, cur) + '</span></span>').join('') + '</span>' : '') +
        '</button>';
    }).join('') + '</div><p class="note">Tap a category to set its monthly budget. You get an alert at 80% and 100%.</p></div>';
};

SCREENS.bills = function () {
  const f = ui.billFilter;
  const t = today();
  const list = db.bills.filter(b => f === 'all' || b.cur === f).map(b => { const c = nextCycle(b); return { b, nd: c.pay, c }; }).sort((a, b) => a.nd.localeCompare(b.nd));
  const cut = addDays(t, 7);
  const rowB = ({ b, nd, c: cy }) => {
    const c = cat(b.cat), a = acc(b.acc);
    const when = cy.overdue ? 'Overdue · was due ' + shortDate(cy.pay) : shortDate(nd) + (Number(b.off) ? ' (due ' + shortDate(cy.due) + ')' : '');
    return '<div class="item" style="flex-wrap:wrap"><button class="row grow" style="border:0;background:none;text-align:left;padding:0" data-a="bill-form" data-id="' + b.id + '">' + icoTile(c ? c.icon : 'repeat', accVar(b.cur)) +
      '<span class="col"><span class="t">' + esc(b.name) + '</span><span class="s ' + (cy.overdue ? 'neg' : '') + '">' + esc(when + (a ? ' · ' + a.name : '')) + '</span></span>' +
      '<span class="amt num bold">' + money(b.amt, b.cur) + '</span></button>' +
      '<span class="row" style="flex-basis:100%;justify-content:space-between;padding-left:52px;gap:12px"><span class="tiny mut" style="flex:1;min-width:0">' + (b.auto ? 'Auto' : 'Manual') + ' · ' + ({ '-1': 'day before', '0': 'on due date', '1': 'day after' }[String(Number(b.off) || 0)]) + '</span>' +
      '<span class="row" style="gap:10px;flex:none"><button class="chip" style="min-height:36px;flex:none" data-a="pay-bill" data-id="' + b.id + '">' + icon('check') + 'Mark paid</button>' +
      '<button class="switch" role="switch" aria-checked="' + !!b.auto + '" aria-label="Add ' + esc(b.name) + ' automatically" data-a="bill-auto" data-id="' + b.id + '"></button></span></span></div>';
  };
  const soon = list.filter(x => x.nd < cut), later = list.filter(x => x.nd >= cut);
  return '<div class="stack">' + header('Recurring bills', { back: true, right: '<button class="round dark" data-a="bill-form" aria-label="Add bill">' + icon('plus') + '</button>' }) +
    '<div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + CURS.map(c => {
      const due = db.bills.filter(b => b.cur === c && nextCycle(b).pay < addDays(t, 30));
      return '<div class="tile" style="background:var(--card)"><span class="tiny bold" style="color:' + accVar(c) + '">' + CUR[c].sym + ' next 30 days</span><span class="num" style="font-size:20px">' + money(sum(due), c) + '</span><span class="tiny mut">' + due.length + ' bill' + (due.length === 1 ? '' : 's') + '</span></div>';
    }).join('') + '</div>' +
    '<div class="chips">' + [['all', 'All'], ['INR', '₹ INR'], ['GBP', '£ GBP']].map(x => '<button class="chip" data-a="bill-filter" data-v="' + x[0] + '" aria-pressed="' + (f === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
    (soon.length ? '<section class="sec"><h3 class="small mut">NEXT 7 DAYS</h3><div class="card tight list">' + soon.map(rowB).join('') + '</div></section>' : '') +
    (later.length ? '<section class="sec"><h3 class="small mut">LATER</h3><div class="card tight list">' + later.map(rowB).join('') + '</div></section>' : '') +
    (!list.length ? '<div class="card"><p class="empty" style="padding:0">Add rent, phone, council tax, subscriptions or anything else you pay every month.</p></div>' : '') +
    '<p class="note">Switch on to add the payment automatically. Paid early or late? Tap Mark paid and choose the day. Bills due within 3 days also show on Home.</p></div>';
};

SCREENS.send = function () {
  const f = ui.send;
  const gbpAcc = accountsOf('GBP').filter(a => a.type !== 'credit');
  const inrAcc = accountsOf('INR').filter(a => a.type !== 'credit');
  if (!f.from || !acc(f.from)) f.from = gbpAcc[0] && gbpAcc[0].id;
  if (!f.to || !acc(f.to)) f.to = inrAcc[0] && inrAcc[0].id;
  if (!f.date) f.date = today();
  if (!f.cat || !cat(f.cat)) f.cat = (cat(db.settings.sendCat) && db.settings.sendCat) || (sendHomeCat() || {}).id || null;
  const hist = db.txns.filter(t => (t.kind === 'transferOut' || isSend(t)) && t.cur === 'GBP' && t.peerCur === 'INR').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const chips = (list, sel, field) => '<div class="chips">' + list.map(a => '<button class="chip" data-a="send-acc" data-f="' + field + '" data-id="' + a.id + '" aria-pressed="' + (sel === a.id) + '">' + icon(a.type === 'cash' ? 'cash' : 'bank') + esc(a.name) + '</button>').join('') + '</div>';
  const moneyIn = (id, cu, val, label, size) => '<label class="f">' + label + '<span class="money"><b class="num" style="color:' + accVar(cu) + ';font-size:' + size + 'px">' + CUR[cu].sym + '</b><input id="' + id + '" class="num" inputmode="decimal" value="' + esc(val) + '" placeholder="0" style="font-size:' + size + 'px"></span></label>';
  return '<div class="stack">' + header('Send money home', { back: true }) +
    '<section class="card sec" style="gap:14px"><span class="tiny bold" style="color:var(--gbp)">FROM · UK £</span>' + chips(gbpAcc, f.from, 'from') +
    moneyIn('send-sent', 'GBP', f.sent, 'You send', 24) + moneyIn('send-fee', 'GBP', f.fee, 'Transfer fee', 18) +
    '<div class="row"><span class="grow" style="height:1px;background:var(--line)"></span><span class="round dark" style="width:36px;height:36px">' + icon('down') + '</span><span class="grow" style="height:1px;background:var(--line)"></span></div>' +
    '<span class="tiny bold" style="color:var(--inr)">TO · INDIA ₹</span>' + chips(inrAcc, f.to, 'to') +
    moneyIn('send-recv', 'INR', f.recv, 'Amount received', 24) + '</section>' +
    '<section class="sec"><h3>Category</h3>' + sendCatChips(f.cat, 'send-cat') + '</section>' +
    '<section class="dark-card"><div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><span class="tiny mut">Rate you got</span><div class="num bold" id="send-rate"></div><span class="tiny mut" id="send-market"></span></div>' +
    '<div><span class="tiny mut">Total cost</span><div class="num bold" id="send-cost"></div></div></div></section>' +
    '<div class="fields"><div><span>Date</span><input type="date" id="send-date" value="' + esc(f.date) + '"></div><div><span>Note</span><input id="send-note" placeholder="e.g. Wise, bank name" value="' + esc(f.note) + '"></div></div>' +
    '<button class="btn" id="send-save" data-a="send-save">Save</button>' +
    '<p class="note">The £ amount (plus the fee) is saved as spending under its category, so it shows in your UK budgets and stats. The ₹ amount is added to your Indian account.</p>' +
    (hist.length ? '<section class="sec"><h3 class="small mut">PAST TRANSFERS</h3><div class="card tight list">' + hist.map(h => {
      const sent = h.amt - (h.fee || 0);
      const hc = cat(h.cat);
      return '<button class="item" data-a="edit-tx" data-id="' + h.id + '"><span class="col"><span class="t num">' + money(sent, 'GBP') + ' → ' + money(h.peerAmt, 'INR') + '</span><span class="s">' + esc(shortDate(h.date) + (hc ? ' · ' + hc.name : '') + ' · rate ' + (sent > 0 ? (h.peerAmt / sent).toFixed(2) : '—') + (h.fee ? ' · fee ' + money(h.fee, 'GBP') : '')) + '</span></span>' + icon('chev', 'chev') + '</button>';
    }).join('') + '</div></section>' : '') + '</div>';
};
SCREENS.send.after = () => updateSend();
function updateSend() {
  const f = ui.send;
  const sent = parseNum(f.sent), fee = parseNum(f.fee), recv = parseNum(f.recv);
  const r = $('#send-rate'); if (!r) return;
  r.textContent = sent > 0 && recv > 0 ? '£1 = ₹' + (recv / sent).toFixed(2) : '—';
  $('#send-market').textContent = db.settings.rate ? 'Market ₹' + db.settings.rate.toFixed(2) : '';
  $('#send-cost').textContent = money(sent + fee, 'GBP');
  $('#send-save').disabled = !(f.from && f.to && sent > 0 && recv > 0);
}

SCREENS.categories = function () {
  const k = ui.catKind;
  const top = db.cats.filter(c => c.kind === k && !c.group).sort((a, b) => a.order - b.order);
  const travel = db.cats.filter(c => c.group === TRAVEL).sort((a, b) => a.order - b.order);
  const scopeLabel = s => s === 'both' ? '₹ & £' : s === 'INR' ? '₹ only' : '£ only';
  return '<div class="stack">' + header('Categories', { back: true, right: '<button class="round dark" data-a="cat-form" aria-label="Add category">' + icon('plus') + '</button>' }) +
    '<div class="seg">' + [['expense', 'Expense'], ['income', 'Income']].map(x => '<button data-a="cat-kind" data-v="' + x[0] + '" aria-pressed="' + (k === x[0]) + '">' + x[1] + ' categories</button>').join('') + '</div>' +
    '<div class="cats three">' + top.map(c => '<button class="cat" data-a="cat-form" data-id="' + c.id + '">' + icoTile(c.icon, COLORS[c.color]) + '<span>' + esc(c.name) + '</span><span class="tiny mut" style="font-weight:400">' + scopeLabel(c.scope) + '</span></button>').join('') +
    '<button class="cat new" data-a="cat-form">' + icon('plus') + '<span>Add new</span></button></div>' +
    (k === 'expense' ? '<section class="card sec"><div class="row">' + icoTile(TRAVEL_ICON, 'var(--travel)') + '<span class="col"><span class="bold">Travel</span><span class="tiny mut">Group · one budget for all</span></span></div>' +
      '<div class="cats">' + travel.map(c => '<button class="cat" style="background:var(--soft);min-height:72px;color:inherit" data-a="cat-form" data-id="' + c.id + '"><span style="color:' + COLORS[c.color] + '">' + icon(c.icon) + '</span><span>' + esc(c.name) + '</span></button>').join('') +
      '<button class="cat new" style="min-height:72px" data-a="cat-form" data-g="1">' + icon('plus') + '<span>Add</span></button></div></section>' : '') +
    '</div>';
};

function txfCount() { const f = ui.txf; return (f.range !== 'all' ? 1 : 0) + (f.cat ? 1 : 0) + (f.acc ? 1 : 0) + (f.type ? 1 : 0); }
function txfRange() {
  const f = ui.txf, t = today();
  switch (f.range) {
    case 'this': return [monthStart(t), addMonths(t, 1)];
    case 'last': return [addMonths(t, -1), monthStart(t)];
    case '3m': return [addMonths(t, -2), addMonths(t, 1)];
    case 'year': return [t.slice(0, 4) + '-01-01', (Number(t.slice(0, 4)) + 1) + '-01-01'];
    case 'custom': return [f.from || '0000-01-01', f.to ? addDays(f.to, 1) : '9999-12-31'];
    default: return ['0000-01-01', '9999-12-31'];
  }
}
SCREENS.transactions = function () {
  const f = ui.txf, n = txfCount();
  const cats = db.cats.filter(c => !c.group).sort((a, b) => (a.kind === b.kind ? a.order - b.order : a.kind === 'expense' ? -1 : 1));
  const modes = db.cats.filter(c => c.group === TRAVEL).sort((a, b) => a.order - b.order);
  const opt = (v, label, sel) => '<option value="' + esc(v) + '"' + (sel === v ? ' selected' : '') + '>' + esc(label) + '</option>';
  return '<div class="stack">' + header('Transactions', { back: true }) +
    '<input class="inp" id="tx-search" type="search" placeholder="Search category, note, account or amount" value="' + esc(ui.txSearch) + '" aria-label="Search transactions">' +
    '<div class="row" style="justify-content:space-between;flex-wrap:wrap"><div class="chips">' + [[null, 'All'], ['INR', '₹ INR'], ['GBP', '£ GBP']].map(x => '<button class="chip ' + (x[0] ? x[0].toLowerCase() : '') + '" data-a="tx-cur" data-v="' + (x[0] || '') + '" aria-pressed="' + (ui.txCur === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
    '<button class="chip" data-a="txf-toggle" aria-expanded="' + f.open + '" aria-pressed="' + (n > 0) + '">' + icon('filter') + 'Filters' + (n ? ' · ' + n : '') + '</button></div>' +
    (f.open ? '<section class="card sec">' +
      '<div class="sec" style="gap:8px"><span class="small semi">When</span><div class="chips">' + [['all', 'All time'], ['this', 'This month'], ['last', 'Last month'], ['3m', 'Last 3 months'], ['year', 'This year'], ['custom', 'Pick dates']].map(x => '<button class="chip" data-a="txf-range" data-v="' + x[0] + '" aria-pressed="' + (f.range === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
      (f.range === 'custom' ? '<div class="fields"><div><span>From</span><input type="date" id="txf-from" value="' + esc(f.from) + '"></div><div><span>To</span><input type="date" id="txf-to" value="' + esc(f.to) + '"></div></div>' : '') + '</div>' +
      '<div class="fields">' +
      '<div><span>Category</span><select id="txf-cat">' + opt('', 'All', f.cat) + (modes.length ? opt('g:' + TRAVEL, 'Travel (all)', f.cat) + modes.map(m => opt('c:' + m.id, 'Travel · ' + m.name, f.cat)).join('') : '') + cats.map(c => opt('c:' + c.id, c.name + (c.kind === 'income' ? ' (income)' : ''), f.cat)).join('') + '</select></div>' +
      '<div><span>Account</span><select id="txf-acc">' + opt('', 'All', f.acc) + db.accounts.slice().sort((a, b) => a.order - b.order).map(a => opt(a.id, CUR[a.cur].sym + ' ' + a.name, f.acc)).join('') + '</select></div>' +
      '<div><span>Type</span><select id="txf-type">' + opt('', 'All', f.type) + opt('expense', 'Expenses', f.type) + opt('income', 'Income', f.type) + opt('transfer', 'Transfers', f.type) + opt('savings', 'Savings goals', f.type) + opt('adjust', 'Balance adjustments', f.type) + '</select></div>' +
      '</div>' + (n ? '<button class="btn danger" style="min-height:40px" data-a="txf-clear">Clear filters</button>' : '') + '</section>' : '') +
    '<div id="tx-list" class="stack"></div></div>';
};
SCREENS.transactions.after = () => drawTxList();
function drawTxList() {
  const q = ui.txSearch.trim().toLowerCase();
  const f = ui.txf, [rs, re] = txfRange();
  const list = db.txns.filter(t => {
    if (ui.txCur && t.cur !== ui.txCur) return false;
    if (t.date < rs || t.date >= re) return false;
    if (f.acc && t.acc !== f.acc) return false;
    if (f.type && (f.type === 'transfer' ? !isTransfer(t) : f.type === 'savings' ? !isGoalTx(t) : f.type === 'adjust' ? !isAdjust(t) : t.kind !== f.type)) return false;
    if (f.cat) { const c = cat(t.cat); if (f.cat.startsWith('g:') ? !(c && c.group === f.cat.slice(2)) : t.cat !== f.cat.slice(2)) return false; }
    if (!q) return true;
    const c = cat(t.cat), a = acc(t.acc);
    return [txTitle(t), t.note, c && c.group, a && a.name, plain(t.amt)].some(v => v && String(v).toLowerCase().includes(q));
  }).sort((a, b) => b.date.localeCompare(a.date));
  const days = {};
  list.forEach(t => { (days[t.date] = days[t.date] || []).push(t); });
  const el = $('#tx-list');
  const filtered = q || txfCount() > 0;
  const summary = filtered && list.length ? '<div class="card sec" style="gap:6px;padding:14px 16px"><span class="small semi">' + list.length + ' transaction' + (list.length === 1 ? '' : 's') + '</span>' +
    CURS.filter(c => list.some(t => t.cur === c)).map(c => { const e = sum(list.filter(t => t.cur === c && t.kind === 'expense')), i = sum(list.filter(t => t.cur === c && t.kind === 'income')); return '<span class="small"><span class="mut">' + CUR[c].sym + ' spent</span> <span class="num semi">' + moneyHTML(e, c) + '</span>' + (i ? ' <span class="mut">· income</span> <span class="num semi pos">' + moneyHTML(i, c) + '</span>' : '') + '</span>'; }).join('') + '</div>' : '';
  el.innerHTML = summary + (list.length ? Object.keys(days).sort().reverse().map(d =>
    '<section class="sec" style="gap:8px"><h3 class="small mut">' + esc(pd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</h3><div class="card tight list">' + days[d].map(txRow).join('') + '</div></section>').join('')
    : '<p class="empty" style="text-align:center">' + (q ? 'No matches for “' + esc(ui.txSearch) + '”.' : txfCount() ? 'Nothing matches these filters.' : 'No transactions yet.') + '</p>');
}


// ---------- greeting, report banner, goals card ----------
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function reportBanner() {
  const t = today();
  if (dayNum(t) > 7) return '';
  const pm = monthStart(addMonths(t, -1));
  if (db.settings.reportSeen === pm) return '';
  if (!db.txns.some(x => x.kind === 'expense' && x.date >= pm && x.date < monthStart(t))) return '';
  return '<button class="banner report-banner" data-a="report-open" data-m="' + pm + '" style="text-align:left;width:100%">' + icon('report') +
    '<span class="col"><span class="semi">Your ' + monthName(pm) + ' report is ready</span><span class="tiny mut">See where your money went last month</span></span>' + icon('chev', 'chev') + '</button>';
}
function goalSaved(g) {
  return (Number(g.initial) || 0) + db.txns.filter(t => t.goal === g.id).reduce((a, t) => a + (t.kind === 'goalIn' ? t.amt : t.kind === 'goalOut' ? -t.amt : 0), 0);
}
const goalsTotal = cur => db.goals.filter(g => g.cur === cur).reduce((a, g) => a + goalSaved(g), 0);
function goalProgress(g) { return g.target > 0 ? Math.max(0, Math.min(1, goalSaved(g) / g.target)) : 0; }
function goalsCard(cur) {
  const gs = db.goals.filter(g => g.cur === cur).slice(0, 3);
  if (!gs.length) return '';
  return '<section class="card sec"><div class="between"><h3>Savings goals</h3><button class="link" data-a="go" data-s="goals">See all</button></div>' +
    gs.map(g => { const col = COLORS[g.color] || COLORS.green; return '<button class="row" data-a="go" data-s="goal" data-id="' + g.id + '" style="border:0;background:none;padding:0;text-align:left;width:100%">' + icoTile(g.icon || 'piggy', col, true) +
      '<span class="grow sec" style="gap:6px"><span class="between small"><span class="semi">' + esc(g.name) + '</span><span class="num mut">' + moneyHTML(goalSaved(g), cur) + ' / ' + moneyHTML(g.target, cur) + '</span></span>' + barHTML(goalProgress(g), col) + '</span></button>'; }).join('') + '</section>';
}

// ---------- monthly report ----------
function monthStats(cur, ms) {
  const me = addMonths(ms, 1);
  const tx = db.txns.filter(t => t.cur === cur && t.date >= ms && t.date < me);
  const exp = tx.filter(t => t.kind === 'expense');
  return { exp, spent: sum(exp), income: sum(tx.filter(t => t.kind === 'income')), sl: slices(exp) };
}
SCREENS.report = function (p) {
  const cur = ui.reportCur || db.settings.home;
  const ms = p.m || monthStart(addMonths(today(), -1));
  const A = monthStats(cur, ms), B = monthStats(cur, addMonths(ms, -1));
  const isCurrent = ms === monthStart(today());
  const days = isCurrent ? dayNum(today()) : daysInMonth(ms);
  const spendDays = new Set(A.exp.map(t => t.date)).size;
  const change = B.spent > 0 ? (A.spent - B.spent) / B.spent * 100 : null;
  const saved = A.income - A.spent;
  const biggest = A.exp.slice().sort((a, b) => b.amt - a.amt)[0];
  const prev = {}; B.sl.forEach(x => { prev[x.key] = x.amt; });
  const name = monthName(ms), prevName = monthName(addMonths(ms, -1));
  let headline;
  if (!A.exp.length) headline = 'No ' + CUR[cur].sym + ' spending recorded in ' + name + (isCurrent ? ' yet.' : '.');
  else if (change === null) headline = 'You spent ' + money(A.spent, cur) + ' in ' + name + (isCurrent ? ' so far.' : '.');
  else headline = 'You spent ' + money(A.spent, cur) + ' in ' + name + (isCurrent ? ' so far' : '') + ', ' + Math.round(Math.abs(change)) + '% ' + (change > 0 ? 'more' : 'less') + ' than ' + prevName + '.';
  const largest = A.sl.length ? A.sl[0].amt : 1;
  const buds = db.budgets.filter(b => b.cur === cur && b.limit > 0).map(b => {
    const sp = b.key === '__overall__' ? A.spent : sum(A.exp.filter(t => budgetKey(cat(t.cat)) === b.key));
    return { name: b.key === '__overall__' ? 'Monthly budget' : b.key, sp, limit: b.limit };
  });
  const canNext = ms < monthStart(today());
  return '<div class="stack" style="--acc:' + accVar(cur) + '">' + header('Monthly report', { back: true }) +
    curSeg(cur, 'report-cur') +
    '<div class="row"><button class="round" data-a="report-month" data-v="-1" aria-label="Previous month">' + icon('back') + '</button><span class="grow bold" style="text-align:center">' + esc(pd(ms).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })) + '</span>' +
    '<button class="round" data-a="report-month" data-v="1" aria-label="Next month" ' + (canNext ? '' : 'disabled style="opacity:.3"') + '>' + icon('chev') + '</button></div>' +
    '<section class="hero ' + cur + '" data-sym="' + CUR[cur].sym + '"><p style="margin:0;font-size:20px;font-weight:700;line-height:1.3;text-wrap:balance">' + esc(headline) + '</p>' +
    '<div class="pair"><div><span class="tiny">Income</span><span class="num">' + moneyHTML(A.income, cur) + '</span></div><div><span class="tiny">' + (saved >= 0 ? 'Saved' : 'Overspent') + '</span><span class="num">' + moneyHTML(Math.abs(saved), cur) + '</span></div></div></section>' +
    '<div class="tiles">' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Per day</span><span class="num">' + moneyHTML(A.spent / Math.max(1, days), cur) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">No-spend days</span><span class="num">' + Math.max(0, days - spendDays) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Transactions</span><span class="num">' + A.exp.length + '</span></div></div>' +
    (A.sl.length ? '<section class="card sec"><h3>Where it went</h3>' + A.sl.slice(0, 6).map(x => {
      const pv = prev[x.key] || 0, ch = pv > 0 ? (x.amt - pv) / pv * 100 : null;
      return '<button class="row" style="border:0;background:none;padding:0;text-align:left;width:100%" data-a="report-cat" data-k="' + esc(x.key) + '" data-m="' + ms + '">' + icoTile(x.icon, x.color, true) +
        '<span class="grow sec" style="gap:6px"><span class="between small"><span class="semi">' + esc(x.name) + '</span><span class="num semi">' + moneyHTML(x.amt, cur) + '</span></span>' + barHTML(x.amt / largest, x.color) +
        '<span class="tiny ' + (ch === null ? 'mut' : ch > 0 ? 'neg' : 'pos') + '">' + (ch === null ? 'New this month' : (ch > 0 ? '+' : '−') + Math.round(Math.abs(ch)) + '% vs ' + monthName(addMonths(ms, -1), 'short')) + '</span></span></button>';
    }).join('') + '</section>' : '') +
    (biggest ? '<section class="card sec"><h3>Biggest expense</h3>' + '<div class="list">' + txRow(biggest) + '</div></section>' : '') +
    (buds.length ? '<section class="card sec"><h3>Budgets</h3>' + buds.map(b => { const over = b.sp > b.limit; return '<div class="sec" style="gap:6px"><div class="between small"><span class="semi">' + esc(b.name) + '</span><span class="num ' + (over ? 'neg' : 'pos') + ' semi">' + (over ? 'Over by ' + money(b.sp - b.limit, cur) : 'Under by ' + money(b.limit - b.sp, cur)) + '</span></div>' + barHTML(b.sp / b.limit, over ? 'var(--neg)' : 'var(--pos)') + '</div>'; }).join('') + '</section>' : '') +
    '</div>';
};

// ---------- savings goals ----------
function goalPace(g) {
  const left = Math.max(0, g.target - goalSaved(g));
  if (!g.by || left <= 0) return '';
  const months = Math.max(1, (pd(g.by).getFullYear() - new Date().getFullYear()) * 12 + pd(g.by).getMonth() - new Date().getMonth());
  return money(left / months, g.cur) + '/month to reach it by ' + shortDate(g.by);
}
function goalCardHTML(g, compact) {
  const col = COLORS[g.color] || COLORS.green, pr = goalProgress(g), saved = goalSaved(g), left = Math.max(0, g.target - saved);
  const pace = goalPace(g);
  return '<section class="card sec" style="gap:14px">' +
    '<' + (compact ? 'button data-a="go" data-s="goal" data-id="' + g.id + '"' : 'div') + ' class="row" style="border:0;background:none;padding:0;text-align:left;width:100%">' +
    '<span class="ico" style="width:48px;height:48px;border-radius:14px;color:' + col + ';background:' + tint(col) + '">' + icon(g.icon || 'piggy') + '</span>' +
    '<span class="col"><span class="bold">' + esc(g.name) + '</span><span class="small mut">' + (g.by ? 'By ' + shortDate(g.by) : 'No end date') + '</span></span>' +
    '<span class="num bold" style="font-size:20px;color:' + col + '">' + Math.round(pr * 100) + '%</span>' + (compact ? icon('chev', 'chev') : '') + '</' + (compact ? 'button' : 'div') + '>' +
    '<div class="sec" style="gap:6px">' + barHTML(pr, col, true) + '<div class="between small"><span class="num semi">' + moneyHTML(saved, g.cur) + ' saved</span><span class="num mut">of ' + moneyHTML(g.target, g.cur) + '</span></div>' +
    '<span class="tiny ' + (left > 0 ? 'mut' : 'pos semi') + '">' + (left > 0 ? esc(money(left, g.cur) + ' to go' + (pace ? ' · ' + pace : '')) : 'Goal reached! Well done.') + '</span></div>' +
    '<div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))"><button class="btn" style="min-height:44px;font-size:15px" data-a="goal-money" data-id="' + g.id + '" data-dir="1">Add money</button><button class="btn line" style="min-height:44px;font-size:15px" data-a="goal-money" data-id="' + g.id + '" data-dir="-1" ' + (saved > 0.004 ? '' : 'disabled') + '>Take out</button></div></section>';
}
SCREENS.goals = function () {
  const gs = db.goals;
  return '<div class="stack">' + header('Savings goals', { back: true, right: '<button class="round dark" data-a="goal-form" aria-label="Add goal">' + icon('plus') + '</button>' }) +
    (gs.length ? gs.map(g => goalCardHTML(g, true)).join('') : '<section class="card sec" style="align-items:center;text-align:center;padding:28px 20px">' + '<span class="ico" style="width:64px;height:64px;border-radius:20px;color:var(--pos);background:' + tint('#067647') + '">' + icon('piggy') + '</span>' +
      '<h3>Save for something</h3><p class="mut small" style="margin:0">A trip to India, a new phone, an emergency fund. Set a target and move money into it from your accounts.</p><button class="btn" data-a="goal-form">Create a goal</button></section>') +
    '<p class="note">Adding money moves it out of the account you choose and into the goal, so the account balance goes down. Taking money out puts it back. Neither counts as spending.</p></div>';
};
SCREENS.goal = function (p) {
  const g = db.goals.find(x => x.id === p.id);
  if (!g) { nav.pop(); return SCREENS[current().s](current()); }
  const hist = db.txns.filter(t => t.goal === g.id).sort((a, b) => b.date.localeCompare(a.date) || 0);
  const added = sum(hist.filter(t => t.kind === 'goalIn')), taken = sum(hist.filter(t => t.kind === 'goalOut'));
  const rows = hist.map(t => {
    const a = acc(t.acc), inn = t.kind === 'goalIn';
    return '<div class="swipe"><div class="swipe-acts"><button class="sa-del" data-a="del-tx" data-id="' + t.id + '">' + icon('trash') + 'Delete</button></div>' +
      '<div class="item swipe-front">' + '<span class="ico" style="background:' + tint(inn ? '#067647' : '#B42318') + ';color:' + (inn ? 'var(--pos)' : 'var(--neg)') + '">' + icon(inn ? 'income' : 'down') + '</span>' +
      '<span class="col"><span class="t">' + (inn ? 'Added from ' : 'Taken out to ') + esc(a ? a.name : 'an account') + '</span><span class="s">' + esc(pd(t.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + (t.note ? ' · ' + t.note : '')) + '</span></span>' +
      '<span class="amt num ' + (inn ? 'pos' : 'neg') + '">' + (inn ? '+' : '−') + moneyHTML(t.amt, g.cur) + '</span></div></div>';
  }).join('');
  const init = Number(g.initial) || 0;
  return '<div class="stack">' + header(g.name, { back: true, right: '<button class="round" data-a="goal-form" data-id="' + g.id + '" aria-label="Edit goal">' + icon('edit') + '</button>' }) +
    goalCardHTML(g, false) +
    '<div class="tiles"><div class="tile" style="background:var(--card)"><span class="tiny mut">Added</span><span class="num pos">' + moneyHTML(added, g.cur) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Taken out</span><span class="num">' + moneyHTML(taken, g.cur) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Entries</span><span class="num">' + hist.length + '</span></div></div>' +
    '<section class="sec"><h3>History</h3><div class="card tight list">' + rows +
    (init > 0 ? '<div class="item"><span class="ico" style="background:var(--soft)">' + icon('piggy') + '</span><span class="col"><span class="t">Saved before tracking</span><span class="s">Not taken from an account</span></span><span class="amt num">' + moneyHTML(init, g.cur) + '</span></div>' : '') +
    (!rows && !init ? '<p class="empty">Nothing yet. Tap Add money to move money into this goal.</p>' : '') +
    '</div>' + (rows ? '<p class="note">Swipe left on an entry to delete it. The money goes back to its account.</p>' : '') + '</section></div>';
};
const GOAL_ICONS = ['piggy', 'plane', 'house', 'car', 'gift', 'school', 'heart', 'phone', 'suitcase', 'temple', 'medical', 'sparkle'];
function goalSheet(g) {
  const f = g ? { name: g.name, cur: g.cur, target: plain(g.target), initial: g.initial ? plain(g.initial) : '', by: g.by || '', icon: g.icon || 'piggy', color: g.color || 'green' }
    : { name: '', cur: db.settings.home, target: '', initial: '', by: '', icon: 'piggy', color: 'green' };
  const sheet = {
    title: g ? 'Edit goal' : 'New savings goal', f,
    valid: () => f.name.trim().length > 0 && parseNum(f.target) > 0,
    html: () => {
      const col = COLORS[f.color];
      return sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
        '<div class="row"><span class="ico" style="width:56px;height:56px;border-radius:16px;color:' + col + ';background:' + tint(col) + '">' + icon(f.icon) + '</span>' +
        '<label class="f grow">Name<input class="inp" id="gl-name" value="' + esc(f.name) + '" placeholder="e.g. Trip to India"></label></div>' +
        (g && db.txns.some(t => t.goal === g.id) ? '<span class="tiny mut">' + CUR[f.cur].sym + ' ' + f.cur + ' goal. The currency can\'t change once money has been added.</span>' :
        '<div class="chips">' + CURS.map(c => '<button class="chip ' + c.toLowerCase() + '" data-a="gl-cur" data-v="' + c + '" aria-pressed="' + (f.cur === c) + '">' + CUR[c].sym + ' ' + c + '</button>').join('') + '</div>') +
        '<label class="f">Target<span class="money"><b class="num" style="color:' + accVar(f.cur) + '">' + CUR[f.cur].sym + '</b><input id="gl-target" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.target) + '"></span></label>' +
        '<label class="f">Saved before tracking (optional)<span class="money"><b class="num" style="color:' + accVar(f.cur) + '">' + CUR[f.cur].sym + '</b><input id="gl-saved" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.initial) + '"></span><span class="tiny mut">Money you\'d already put aside. It isn\'t taken from any account.</span></label>' +
        '<div class="fields"><div><span>Reach it by (optional)</span><input type="date" id="gl-by" value="' + esc(f.by) + '"></div></div>' +
        '<div class="sec"><span class="small semi">Icon</span><div class="icons">' + GOAL_ICONS.map(n => '<button data-a="gl-icon" data-v="' + n + '" aria-label="' + n + '" aria-pressed="' + (f.icon === n) + '" style="' + (f.icon === n ? 'color:' + col + ';background:' + tint(col) : '') + '">' + icon(n) + '</button>').join('') + '</div></div>' +
        '<div class="sec"><span class="small semi">Colour</span><div class="swatches">' + Object.keys(COLORS).map(k => '<button data-a="gl-color" data-v="' + k + '" aria-label="' + k + '" aria-pressed="' + (f.color === k) + '" style="border-color:' + (f.color === k ? COLORS[k] : 'transparent') + '"><span style="background:' + COLORS[k] + '"></span></button>').join('') + '</div></div>' +
        (g ? '<button class="btn danger" data-a="gl-delete">Delete goal</button>' : '') + '</div>';
    },
    after: () => { if (!g) { const i = $('#gl-name'); if (i && !f.name) i.focus({ preventScroll: true }); } },
    save: () => {
      if (!sheet.valid()) return;
      const target = g || { id: uid(), created: today() };
      Object.assign(target, { name: f.name.trim(), cur: f.cur, target: parseNum(f.target), initial: Math.max(0, parseNum(f.initial)), by: f.by || '', icon: f.icon, color: f.color });
      if (!g) db.goals.push(target);
      save(); closeSheet();
    },
    remove: () => {
      const moved = db.txns.filter(t => t.goal === g.id);
      confirmBox('Delete ' + g.name + '?', moved.length ? 'Its history (' + moved.length + ' entr' + (moved.length === 1 ? 'y' : 'ies') + ') is removed too, so the money moved into it goes back to the accounts it came from.' : 'This removes the goal.', 'Delete goal', () => {
        db.txns = db.txns.filter(t => t.goal !== g.id);
        db.goals = db.goals.filter(x => x !== g); save(); sheetStack = []; hideSheetNow();
        if (current().s === 'goal') nav.pop();
        render();
      });
    }
  };
  openSheet(sheet);
}
function goalMoneySheet(g, dir) {
  const bal = balances();
  const pool = db.accounts.filter(a => a.cur === g.cur && a.type !== 'credit').sort((a, b) => a.order - b.order);
  const f = { amt: '', date: today(), acc: (pool.slice().sort((a, b) => bal[b.id] - bal[a.id])[0] || {}).id, note: '' };
  const saved = goalSaved(g);
  const sheet = {
    title: (dir > 0 ? 'Add to ' : 'Take from ') + g.name, f,
    valid: () => parseNum(f.amt) > 0 && !!f.acc && !!f.date && (dir > 0 || parseNum(f.amt) <= saved + 0.004),
    html: () => sheetBar(sheet.title, dir > 0 ? 'Add' : 'Take out', sheet.valid()) + '<div class="stack">' +
      '<p class="mut" style="margin:0">' + esc(money(saved, g.cur) + ' saved of ' + money(g.target, g.cur) + '.') + '</p>' +
      '<label class="money"><b class="num" style="color:' + accVar(g.cur) + '">' + CUR[g.cur].sym + '</b><input id="gm-amt" class="num" inputmode="decimal" placeholder="0" aria-label="Amount"></label>' +
      (dir > 0 && g.target > saved ? '<div class="chips"><button class="chip" data-a="gm-fill" data-v="' + plain(g.target - saved) + '">Rest of it · ' + money(g.target - saved, g.cur) + '</button></div>' : '') +
      (dir < 0 && saved > 0 ? '<div class="chips"><button class="chip" data-a="gm-fill" data-v="' + plain(saved) + '">All of it · ' + money(saved, g.cur) + '</button></div>' : '') +
      '<div class="sec"><span class="small mut">' + (dir > 0 ? 'Money comes from' : 'Put the money back into') + '</span><div class="chips">' +
      pool.map(a => '<button class="chip" data-a="gm-acc" data-id="' + a.id + '" aria-pressed="' + (f.acc === a.id) + '">' + icon(a.type === 'cash' ? 'cash' : 'bank') + esc(a.name) + ' · ' + money(bal[a.id], a.cur) + '</button>').join('') + '</div></div>' +
      '<div class="fields"><div><span>Date</span><input type="date" id="gm-date" value="' + esc(f.date) + '"></div><div><span>Note</span><input id="gm-note" placeholder="Optional, e.g. bonus" value="' + esc(f.note) + '"></div></div>' +
      '<p class="note" style="text-align:left">' + (dir > 0 ? 'The account balance goes down and this goal goes up. It isn\'t counted as spending.' : 'This goal goes down and the account balance goes up.') + '</p></div>',
    after: () => { const i = $('#gm-amt'); if (i) { i.value = f.amt; if (!f.amt) i.focus({ preventScroll: true }); } },
    save: () => {
      if (!sheet.valid()) return;
      const amt = parseNum(f.amt);
      const before = goalSaved(g);
      db.txns.push({ id: uid(), amt, cur: g.cur, kind: dir > 0 ? 'goalIn' : 'goalOut', date: f.date, note: f.note.trim(), acc: f.acc, cat: null, goal: g.id });
      save(); closeSheet();
      const after = goalSaved(g);
      if (before < g.target && after >= g.target) toast('You reached your ' + g.name + ' goal. Well done!', 4000);
      else toast((dir > 0 ? 'Added to ' : 'Taken from ') + g.name);
    }
  };
  openSheet(sheet);
}

// ---------- spending calendar ----------
SCREENS.calendar = function () {
  const cur = ui.calCur || db.settings.home;
  const ms = ui.cal.m || monthStart(today());
  const me = addMonths(ms, 1);
  const tx = db.txns.filter(t => t.cur === cur && t.date >= ms && t.date < me);
  const exp = tx.filter(t => t.kind === 'expense');
  const byDay = {};
  exp.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + t.amt; });
  const max = Math.max(0, ...Object.values(byDay));
  const n = daysInMonth(ms), lead = (pd(ms).getDay() + 6) % 7, t = today();
  const sel = ui.cal.day && ui.cal.day >= ms && ui.cal.day < me ? ui.cal.day : (t >= ms && t < me ? t : null);
  const compact = v => v >= 1e5 ? (v / 1e5).toFixed(1).replace(/\.0$/, '') + 'L' : v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : (v < 10 && v % 1 ? v.toFixed(1) : Math.round(v).toString());
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const ds2 = ms.slice(0, 8) + pad(d), v = byDay[ds2] || 0;
    const pct = v > 0 && max > 0 ? Math.round(18 + 72 * (v / max)) : 0;
    const strong = pct > 55;
    cells += '<button class="cal-day' + (ds2 === sel ? ' sel' : '') + (ds2 === t ? ' today' : '') + (ds2 > t ? ' future' : '') + '" data-a="cal-day" data-d="' + ds2 + '" aria-label="' + esc(shortDate(ds2) + (v ? ', ' + money(v, cur) + ' spent' : ', nothing spent')) + '" style="' + (pct ? 'background:color-mix(in srgb, ' + accVar(cur) + ' ' + pct + '%, var(--card));' + (strong ? 'color:#fff;' : '') : '') + '">' +
      '<span class="cd">' + d + '</span><span class="cv num">' + (v ? CUR[cur].sym + compact(v) : '') + '</span></button>';
  }
  const days = (ms === monthStart(t)) ? dayNum(t) : (ms > t ? 0 : n);
  const noSpend = Math.max(0, days - Object.keys(byDay).filter(d => d <= t).length);
  const topDay = Object.keys(byDay).sort((a, b) => byDay[b] - byDay[a])[0];
  const dayTx = sel ? tx.filter(x => x.date === sel) : [];
  return '<div class="stack" style="--acc:' + accVar(cur) + '">' + header('Spending calendar', { back: true }) + curSeg(cur, 'cal-cur') +
    '<div class="row"><button class="round" data-a="cal-month" data-v="-1" aria-label="Previous month">' + icon('back') + '</button><span class="grow bold" style="text-align:center">' + esc(pd(ms).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })) + '</span>' +
    '<button class="round" data-a="cal-month" data-v="1" aria-label="Next month" ' + (ms >= monthStart(t) ? 'disabled style="opacity:.3"' : '') + '>' + icon('chev') + '</button></div>' +
    '<div class="tiles"><div class="tile" style="background:var(--card)"><span class="tiny mut">Spent</span><span class="num">' + moneyHTML(sum(exp), cur) + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">No-spend days</span><span class="num">' + noSpend + '</span></div>' +
    '<div class="tile" style="background:var(--card)"><span class="tiny mut">Biggest day</span><span class="num">' + (topDay ? esc(pd(topDay).getDate() + ' ' + monthName(topDay, 'short')) : '—') + '</span></div></div>' +
    '<section class="card" style="padding:12px"><div class="cal-head">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<span>' + x + '</span>').join('') + '</div><div class="cal-grid">' + cells + '</div>' +
    '<div class="cal-key"><span class="tiny mut">Less</span><i style="background:color-mix(in srgb, ' + accVar(cur) + ' 18%, var(--card))"></i><i style="background:color-mix(in srgb, ' + accVar(cur) + ' 50%, var(--card))"></i><i style="background:color-mix(in srgb, ' + accVar(cur) + ' 90%, var(--card))"></i><span class="tiny mut">More</span></div></section>' +
    (sel ? '<section class="sec"><div class="between"><h3>' + esc(pd(sel).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) + '</h3><span class="num semi small">' + moneyHTML(byDay[sel] || 0, cur) + '</span></div>' +
      '<div class="card tight list">' + (dayTx.length ? dayTx.map(txRow).join('') : '<p class="empty">' + (sel > t ? 'This day hasn\'t happened yet.' : 'Nothing spent. Nice!') + '</p>') + '</div></section>' : '') +
    '</div>';
};

// ---------- safe to spend ----------
function safeData(cur, bal, total) {
  const t = today(), end = periodEnd(t);
  const items = [];
  db.bills.filter(b => b.cur === cur).forEach(b => {
    let c = nextCycle(b), guard = 0;
    while (c.pay < end && guard++ < 3) {
      if (c.pay >= t || c.overdue) items.push({ name: b.name, amt: b.amt, date: c.pay, kind: 'bill' });
      const nb = Object.assign({}, b, { last: c.due });
      c = nextCycle(nb);
      if (c.due <= nb.last) break;
    }
  });
  accountsOf(cur).filter(a => a.type === 'credit' && a.dueDay > 0 && -bal[a.id] > 0.004).forEach(a => {
    const nd = nextDue({ day: a.dueDay });
    if (nd < end) items.push({ name: a.name + ' payment', amt: -bal[a.id], date: nd, kind: 'card' });
  });
  db.goals.filter(g => g.cur === cur && g.by && g.by > t).forEach(g => {
    const left = Math.max(0, g.target - goalSaved(g));
    if (left <= 0) return;
    const months = Math.max(1, (pd(g.by).getFullYear() - pd(t).getFullYear()) * 12 + pd(g.by).getMonth() - pd(t).getMonth());
    const already = sum(db.txns.filter(x => x.goal === g.id && x.date >= periodStart(t)), x => x.kind === 'goalIn' ? x.amt : -x.amt);
    const need = Math.max(0, left / months - Math.max(0, already));
    if (need > 0.004) items.push({ name: 'Save for ' + g.name, amt: need, date: end, kind: 'goal' });
  });
  const committed = sum(items);
  const safe = total - committed;
  const days = Math.max(1, daysBetween(t, end));
  return { items: items.sort((a, b) => a.date.localeCompare(b.date)), committed, safe, days, end };
}
function safeCard(cur, bal, total) {
  if (!db.accounts.some(a => a.cur === cur && Number(a.opening)) && !db.txns.some(x => x.cur === cur)) return '';
  const d = safeData(cur, bal, total);
  return '<section class="card sec safe" style="gap:10px"><div class="between"><h3>Safe to spend</h3><span class="tiny mut">' + esc(payday() ? 'until payday, ' + shortDate(d.end) : 'until ' + shortDate(addDays(d.end, -1))) + '</span></div>' +
    '<div class="between" style="align-items:flex-end"><span class="num bold ' + (d.safe < 0 ? 'neg' : '') + '" style="font-size:30px;line-height:1.1">' + moneyHTML(d.safe, cur) + '</span>' +
    (d.safe > 0 ? '<span class="small mut num">' + moneyHTML(d.safe / d.days, cur) + ' a day for ' + d.days + ' day' + (d.days === 1 ? '' : 's') + '</span>' : '<span class="small neg semi">More is due than you have</span>') + '</div>' +
    '<details><summary class="small mut">' + (d.items.length ? money(total, cur) + ' in accounts minus ' + money(d.committed, cur) + ' already promised' : 'Nothing else due before ' + shortDate(d.end) + '. Tap for details') + '</summary>' +
    '<div class="sec" style="gap:6px;margin-top:8px">' + (d.items.length ? d.items.map(x => '<div class="between small"><span>' + esc(x.name) + ' <span class="mut">· ' + esc(x.kind === 'goal' ? 'this period' : shortDate(x.date)) + '</span></span><span class="num semi">−' + moneyHTML(x.amt, cur) + '</span></div>').join('') : '') +
    '<p class="tiny mut" style="margin:4px 0 0">Money in your bank and cash accounts, minus bills, card payments and goal savings due before ' + (payday() ? 'your next payday' : 'the end of the month') + '.' + (payday() ? '' : ' Set your payday in More.') + '</p>' +
    '<button class="link" style="text-align:left" data-a="go" data-s="upcoming">See everything coming up</button></div></details></section>';
}

// ---------- quick add buttons ----------
function favLabel(f) { const c = cat(f.cat); return f.note || (c ? c.name : 'Expense'); }
function quickAdd(cur) {
  const fs = db.favs.filter(f => f.cur === cur);
  return '<section class="sec" style="gap:8px"><div class="between"><h3>Quick add</h3><button class="link" data-a="go" data-s="favs">' + (fs.length ? 'Edit' : 'How it works') + '</button></div>' +
    '<div class="strip quick">' + fs.map(f => { const c = cat(f.cat); const col = c ? COLORS[c.color] || COLORS.blue : 'var(--mut)';
      return '<button class="qa" data-a="fav-use" data-id="' + f.id + '"><span class="ico sm" style="color:' + col + ';background:' + tint(col) + '">' + icon(c ? c.icon : 'tag') + '</span><span class="col" style="gap:0"><span class="small semi" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px">' + esc(favLabel(f)) + '</span><span class="num tiny mut">' + (f.kind === 'income' ? '+' : '') + moneyHTML(f.amt, f.cur) + '</span></span></button>'; }).join('') +
    '<button class="qa add" data-a="add-tx-fav" aria-label="New quick add button">' + icon('plus') + '<span class="small semi">New</span></button></div></section>';
}
SCREENS.favs = function () {
  const fs = db.favs;
  return '<div class="stack">' + header('Quick add buttons', { back: true }) +
    '<p class="mut" style="margin:0">One tap on Home saves the transaction for today. Make one by switching on "Save as a Quick add button" when you add a transaction, or tap New.</p>' +
    '<div class="card tight list">' + (fs.length ? fs.map((f, i) => { const c = cat(f.cat), a = acc(f.acc); const col = c ? COLORS[c.color] || COLORS.blue : 'var(--mut)';
      return '<div class="item">' + icoTile(c ? c.icon : 'tag', col) + '<span class="col"><span class="t">' + esc(favLabel(f)) + '</span><span class="s">' + esc((c ? c.name : 'No category') + (a ? ' · ' + a.name : '')) + '</span></span>' +
        '<span class="amt num">' + moneyHTML(f.amt, f.cur) + '</span>' +
        '<button class="round" style="width:36px;height:36px" data-a="fav-up" data-i="' + i + '" aria-label="Move up" ' + (i ? '' : 'disabled') + '>' + icon('income') + '</button>' +
        '<button class="round" style="width:36px;height:36px" data-a="fav-del" data-id="' + f.id + '" aria-label="Delete ' + esc(favLabel(f)) + '">' + icon('trash') + '</button></div>'; }).join('')
      : '<p class="empty">No quick add buttons yet.</p>') + '</div>' +
    '<button class="btn" data-a="add-tx-fav">' + icon('plus') + ' New quick add button</button></div>';
};

// ---------- coming up ----------
SCREENS.upcoming = function () {
  const cur = ui.upCur || db.settings.home;
  const t = today(), end = addDays(t, 30), bal = balances();
  const items = [];
  db.bills.filter(b => b.cur === cur).forEach(b => {
    let c = nextCycle(b), guard = 0;
    while (c.pay <= end && guard++ < 3) {
      items.push({ date: c.pay, title: b.name, sub: (c.overdue ? 'Overdue bill' : b.auto ? 'Bill · adds itself' : 'Bill') + (acc(b.acc) ? ' · ' + acc(b.acc).name : ''), amt: -b.amt, icon: (cat(b.cat) || {}).icon || 'repeat', act: 'pay-bill', id: b.id, warn: c.overdue });
      const nb = Object.assign({}, b, { last: c.due });
      const n2 = nextCycle(nb);
      if (n2.due <= c.due) break;
      c = n2;
    }
  });
  accountsOf(cur).filter(a => a.type === 'credit' && a.dueDay > 0).forEach(a => {
    const nd = nextDue({ day: a.dueDay });
    if (nd <= end) items.push({ date: nd, title: a.name + ' payment due', sub: -bal[a.id] > 0.004 ? money(-bal[a.id], cur) + ' owed now' : 'Nothing owed right now', amt: -Math.max(0, -bal[a.id]), icon: 'card', act: 'pay-card', id: a.id });
  });
  if (payday()) {
    let pdte = periodEnd(t);
    if (pdte <= end) items.push({ date: pdte, title: 'Payday', sub: 'A new pay period starts', amt: null, icon: 'cash' });
  }
  db.goals.filter(g => g.cur === cur && g.by && g.by >= t && g.by <= end).forEach(g => items.push({ date: g.by, title: g.name + ' goal date', sub: money(Math.max(0, g.target - goalSaved(g)), cur) + ' still to save', amt: null, icon: g.icon || 'piggy', act: 'go', s: 'goal', id: g.id }));
  items.sort((a, b) => a.date.localeCompare(b.date));
  const out = sum(items.filter(x => x.amt), x => -x.amt);
  const days = {};
  items.forEach(x => { (days[x.date] = days[x.date] || []).push(x); });
  return '<div class="stack" style="--acc:' + accVar(cur) + '">' + header('Coming up', { back: true }) + curSeg(cur, 'up-cur') +
    '<section class="card sec" style="gap:4px"><span class="small mut">Going out in the next 30 days</span><span class="num bold" style="font-size:28px">' + moneyHTML(out, cur) + '</span><span class="tiny mut">Bills and card payments, up to ' + esc(shortDate(end)) + '</span></section>' +
    (items.length ? Object.keys(days).sort().map(d => '<section class="sec" style="gap:8px"><h3 class="small mut">' + esc(shortDate(d) === 'Today' || shortDate(d) === 'Tomorrow' ? shortDate(d) + ', ' + pd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : pd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) + '</h3><div class="card tight list">' +
      days[d].map(x => '<button class="item"' + (x.act ? ' data-a="' + x.act + '" data-id="' + x.id + '"' + (x.s ? ' data-s="' + x.s + '"' : '') : '') + '>' + icoTile(x.icon, x.warn ? 'var(--neg)' : accVar(cur)) +
        '<span class="col"><span class="t">' + esc(x.title) + '</span><span class="s ' + (x.warn ? 'neg' : '') + '">' + esc(x.sub) + '</span></span>' + (x.amt ? '<span class="amt num">' + moneyHTML(x.amt, cur, true) + '</span>' : '') + '</button>').join('') + '</div></section>').join('')
      : '<div class="card"><p class="empty" style="padding:0">Nothing due in the next 30 days. Add recurring bills and card due dates to see them here.</p></div>') +
    '</div>';
};

// ---------- monthly balance check ----------
function balanceCheckSheet() {
  const cur = db.settings.home;
  const bal = balances();
  const list = accountsOf(cur);
  const f = {};
  list.forEach(a => { f[a.id] = plain(a.type === 'credit' ? -bal[a.id] : bal[a.id]); });
  const sheet = {
    title: 'Check balances', f,
    valid: () => true,
    html: () => sheetBar('Check balances', 'Done', true) + '<div class="stack">' +
      '<p class="mut" style="margin:0">Open your bank apps and type what each one says. Anything different is saved as a balance adjustment dated today.' + (CURS.length > 1 ? ' Showing ' + CUR[cur].sym + ' accounts.' : '') + '</p>' +
      '<div class="fields">' + list.map(a => '<div><span class="col" style="gap:0"><span>' + esc(a.name) + '</span><span class="tiny mut" id="bc-d-' + a.id + '">' + (a.type === 'credit' ? 'Amount owed' : 'In the app: ' + money(bal[a.id], cur)) + '</span></span>' +
        '<input id="bc-' + a.id + '" data-bc="' + a.id + '" class="num" inputmode="decimal" value="' + esc(f[a.id]) + '" aria-label="' + esc(a.name) + ' balance"></div>').join('') + '</div></div>',
    save: () => {
      let n = 0;
      list.forEach(a => {
        const v = parseNum(f[a.id]);
        const want = a.type === 'credit' ? -v : v;
        const diff = Math.round((want - bal[a.id]) * 100) / 100;
        if (Math.abs(diff) > 0.004) { db.txns.push({ id: uid(), amt: Math.abs(diff), cur, kind: diff > 0 ? 'adjustIn' : 'adjustOut', date: today(), note: 'Balance adjustment', acc: a.id, cat: null }); n++; }
      });
      db.settings.lastCheck = today().slice(0, 7);
      save(); closeSheet();
      setTimeout(() => toast(n ? n + ' balance' + (n === 1 ? '' : 's') + ' corrected' : 'All balances match. Nice!', 3500), 250);
    }
  };
  openSheet(sheet);
}

// ---------- backup prompt when the app opens ----------
function maybeAskBackup() {
  const s = db.settings, lb = s.lastBackup;
  if (db.txns.length < 5 || (lb && Date.now() - lb < 7 * 864e5) || s.backupAsked === today() || sheetStack.length) return;
  s.backupAsked = today(); save();
  openSheet({
    title: 'Back up now?',
    html: () => '<div class="stack" style="padding:10px 0 4px"><span class="ico" style="width:56px;height:56px;border-radius:16px;background:var(--soft)">' + icon('cloud') + '</span>' +
      '<h2 style="margin:0;font-size:20px">Time for a backup</h2><p class="mut" style="margin:0">' + (lb ? 'Your last backup was ' + Math.floor((Date.now() - lb) / 864e5) + ' days ago.' : 'You haven\'t backed up yet.') + ' Save a copy to iCloud Drive so you never lose your money records.</p>' +
      '<button class="btn" data-a="backup-now">' + icon('cloud') + ' Back up to iCloud Drive</button><button class="btn line" data-a="sheet-close">Later</button></div>'
  });
}

// ---------- remember habits: same note, same category and account ----------
function habitFor(note, kind, cur) {
  const n = String(note || '').trim().toLowerCase();
  if (n.length < 2) return null;
  const hit = db.txns.filter(x => x.kind === kind && x.cur === cur && x.cat && (x.note || '').trim().toLowerCase() === n).sort((a, b) => b.date.localeCompare(a.date))[0];
  return hit ? { cat: hit.cat, acc: hit.acc } : null;
}
function updateHabit() {
  const s = sheetStack[sheetStack.length - 1], el = $('#tf-habit');
  if (!s || !s.f || !el) return;
  const f = s.f, h = f.mode !== 'transfer' ? habitFor(f.note, f.mode, f.cur) : null;
  if (!h || (h.cat === f.cat && (!acc(h.acc) || h.acc === f.acc))) { el.innerHTML = ''; return; }
  const c = cat(h.cat), a = acc(h.acc);
  el.innerHTML = '<button class="chip" data-a="tf-habit">' + icon('sparkle') + 'Use ' + esc((c ? c.name : '') + (a ? ' · ' + a.name : '')) + ', like last time</button>';
}

// ---------- sheets ----------
let sheetStack = [];
function openSheet(s) { sheetStack.push(s); drawSheet(); }
function hideSheetNow() { const r = $('#sheet-root'); r.hidden = true; r.classList.remove('closing'); document.body.style.overflow = ''; }
function closeSheet() {
  sheetStack.pop();
  if (sheetStack.length) { drawSheet(); return; }
  const r = $('#sheet-root');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { hideSheetNow(); render(); return; }
  r.classList.add('closing');
  setTimeout(() => { if (!sheetStack.length) { hideSheetNow(); render(); } else r.classList.remove('closing'); }, 200);
}
function drawSheet() {
  const s = sheetStack[sheetStack.length - 1];
  const root = $('#sheet-root');
  root.classList.remove('closing');
  root.hidden = false;
  document.body.style.overflow = 'hidden';
  const el = $('#sheet');
  const y = el.scrollTop;
  el.innerHTML = '<div class="grab"></div>' + s.html();
  el.setAttribute('aria-label', s.title || 'Details');
  el.scrollTop = y;
  if (s.after) s.after();
}
const redraw = () => { if (sheetStack.length) drawSheet(); };
const sheetBar = (title, saveLabel, canSave) =>
  '<div class="bar-top"><button data-a="sheet-close">Cancel</button><h2>' + esc(title) + '</h2>' +
  (saveLabel ? '<button class="save" data-a="sheet-save" ' + (canSave ? '' : 'disabled') + '>' + saveLabel + '</button>' : '<span style="width:56px"></span>') + '</div>';

function confirmBox(title, message, okLabel, onOk) {
  openSheet({
    title,
    html: () => '<div class="stack" style="padding:10px 0 4px"><h2 style="margin:0;font-size:20px">' + esc(title) + '</h2><p class="mut" style="margin:0">' + esc(message) + '</p>' +
      '<button class="btn" style="background:var(--neg);color:#fff" data-a="confirm-ok">' + esc(okLabel) + '</button><button class="btn line" data-a="sheet-close">Cancel</button></div>',
    ok: onOk
  });
}

// transaction sheet
function txSheet(existing, preset) {
  const cur0 = existing ? existing.cur : db.settings.home;
  const f = existing ? {
    id: existing.id, mode: existing.kind, cur: existing.cur, amt: plain(existing.amt), cat: existing.cat,
    travel: !!(cat(existing.cat) && cat(existing.cat).group), acc: existing.acc, date: existing.date, note: existing.note || ''
  } : Object.assign({ mode: 'expense', cur: cur0, amt: '', cat: null, travel: false, acc: null, to: null, recv: '', date: today(), note: '' }, preset || {});
  const fix = () => {
    if (f.mode === 'transfer') {
      if (!f.acc || !acc(f.acc)) f.acc = (accountsOf(f.cur)[0] || db.accounts[0] || {}).id;
      if (acc(f.acc)) f.cur = acc(f.acc).cur;
      if (!f.to || f.to === f.acc) { const o = db.accounts.find(a => a.id !== f.acc && a.cur === f.cur) || db.accounts.find(a => a.id !== f.acc); f.to = o && o.id; }
    } else {
      if (!f.acc || !acc(f.acc) || acc(f.acc).cur !== f.cur) f.acc = (accountsOf(f.cur)[0] || {}).id || null;
      const c = cat(f.cat);
      if (c && (!scopeOK(c, f.cur) || c.kind !== f.mode)) { f.cat = null; f.travel = false; }
    }
  };
  fix();
  const valid = () => {
    if (!(parseNum(f.amt) > 0) || !f.acc) return false;
    if (f.mode === 'transfer') {
      if (!f.to || f.to === f.acc) return false;
      if (acc(f.to).cur !== acc(f.acc).cur && !(parseNum(f.recv) > 0)) return false;
      return true;
    }
    return !!f.cat;
  };
  const sheet = {
    title: existing ? 'Edit transaction' : (preset && preset.title) || 'New transaction',
    f, fix, valid,
    html: () => {
      const kinds = f.mode === 'income' ? 'income' : 'expense';
      const av = db.cats.filter(c => c.kind === kinds && scopeOK(c, f.cur)).sort((a, b) => a.order - b.order);
      const topC = av.filter(c => !c.group), modes = av.filter(c => c.group === TRAVEL);
      const C = CUR[f.cur];
      let body = '';
      if (!existing || !isTransfer(existing)) {
        if (!existing && !(preset && preset.title)) body += '<div class="seg">' + [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']].map(x => '<button data-a="tf-mode" data-v="' + x[0] + '" aria-pressed="' + (f.mode === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
      }
      body += '<section class="card sec" style="align-items:center">' +
        (f.mode !== 'transfer' ? '<div class="chips">' + CURS.map(c => '<button class="chip ' + c.toLowerCase() + '" data-a="tf-cur" data-v="' + c + '" aria-pressed="' + (f.cur === c) + '">' + CUR[c].sym + ' ' + c + '</button>').join('') + '</div>' : '') +
        '<span class="small mut">' + (f.mode === 'transfer' ? 'Amount sent' : 'Amount') + '</span>' +
        '<label class="bigamt"><b class="num" style="color:' + accVar(f.cur) + '">' + C.sym + '</b><input id="tf-amt" class="num" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount in ' + f.cur + '" value="' + esc(f.amt) + '"></label>' +
        '<span class="small mut num" id="tf-calc" aria-live="polite"></span>' +
        '<div class="calc" role="group" aria-label="Calculator">' + [['+', '+', 'Plus'], ['−', '-', 'Minus'], ['×', '*', 'Times'], ['÷', '/', 'Divide'], ['%', '%', 'Percent'], ['⌫', 'del', 'Delete last'], ['=', '=', 'Work it out']]
          .map(x => '<button type="button" data-calc="' + x[1] + '" aria-label="' + x[2] + '"' + (x[1] === '=' ? ' class="eq"' : '') + '>' + x[0] + '</button>').join('') + '</div></section>';
      if (f.mode === 'transfer') {
        const chipsA = (list, sel, a) => '<div class="chips">' + list.map(x => '<button class="chip" data-a="' + a + '" data-id="' + x.id + '" aria-pressed="' + (sel === x.id) + '">' + CUR[x.cur].sym + ' ' + esc(x.name) + '</button>').join('') + '</div>';
        const all = db.accounts.slice().sort((a, b) => a.order - b.order);
        const fixedTo = preset && preset.to && acc(preset.to);
        if (fixedTo) {
          body += '<section class="sec"><h3>Pay from</h3>' + chipsA(all.filter(a => a.cur === fixedTo.cur && a.type !== 'credit'), f.acc, 'tf-acc') + '</section>';
        } else {
          body += '<section class="sec"><h3>From</h3>' + chipsA(all, f.acc, 'tf-acc') + '</section>' +
            '<section class="sec"><h3>To</h3>' + chipsA(all.filter(a => a.id !== f.acc), f.to, 'tf-to') + '</section>';
        }
        const ta = acc(f.to);
        if (ta && ta.type === 'credit') {
          const owedNow = Math.max(0, -balances()[ta.id]);
          body += '<div class="banner"><span class="ico sm" style="background:var(--soft)">' + icon('card') + '</span><span class="col"><span class="small semi">' + esc(ta.name) + ' owes ' + money(owedNow, ta.cur) + '</span>' +
            '<span class="tiny mut">' + (ta.dueDay ? 'Due on the ' + ordinal(ta.dueDay) + '. ' : '') + 'This is a transfer, so it doesn\'t count as spending.</span></span>' +
            (owedNow > 0.004 ? '<button class="chip" data-a="tf-full" data-v="' + (ta.cur === 'GBP' ? owedNow.toFixed(2) : plain(owedNow)) + '">Full amount</button>' : '') + '</div>';
        }
        if (ta && ta.cur !== f.cur && f.cur === 'GBP' && ta.cur === 'INR') {
          if (!f.sendCat || !cat(f.sendCat)) f.sendCat = (cat(db.settings.sendCat) && db.settings.sendCat) || (sendHomeCat() || {}).id || null;
          body += '<section class="sec"><h3>Category</h3>' + sendCatChips(f.sendCat, 'tf-sendcat') + '<span class="tiny mut">Money sent to India counts as £ spending under this category.</span></section>';
        }
        if (ta && ta.cur !== f.cur) {
          body += '<section class="sec"><h3>Amount received</h3><label class="money"><b class="num" style="color:' + accVar(ta.cur) + '">' + CUR[ta.cur].sym + '</b><input id="tf-recv" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.recv) + '"></label><span class="small mut" id="tf-rate"></span></section>';
        }
      } else {
        body += '<section class="sec"><h3>Category</h3><div class="cats">' +
          topC.map(c => '<button class="cat" style="color:' + (!f.travel && f.cat === c.id ? COLORS[c.color] : 'inherit') + '" data-a="tf-cat" data-id="' + c.id + '" aria-pressed="' + (!f.travel && f.cat === c.id) + '">' + icon(c.icon) + '<span>' + esc(c.name) + '</span></button>').join('') +
          (modes.length ? '<button class="cat" style="color:' + (f.travel ? 'var(--travel)' : 'inherit') + '" data-a="tf-travel" aria-pressed="' + f.travel + '">' + icon(TRAVEL_ICON) + '<span>Travel</span></button>' : '') +
          '<button class="cat new" data-a="tf-newcat">' + icon('plus') + '<span>New</span></button></div>' +
          (f.travel ? '<div class="card sec" style="padding:12px;gap:8px"><span class="tiny semi mut">Travel by</span><div class="chips">' + modes.map(m => '<button class="chip trv" data-a="tf-cat" data-id="' + m.id + '" data-keep="1" aria-pressed="' + (f.cat === m.id) + '">' + icon(m.icon) + esc(m.name) + '</button>').join('') + '</div></div>' : '') +
          '</section>' +
          '<section class="sec"><h3>' + (f.mode === 'income' ? 'Paid into' : 'Pay from') + '</h3><div class="chips">' +
          accountsOf(f.cur).map(a => '<button class="chip" data-a="tf-acc" data-id="' + a.id + '" aria-pressed="' + (f.acc === a.id) + '">' + icon(a.type === 'credit' ? 'card' : a.type === 'cash' ? 'cash' : 'bank') + esc(a.name) + '</button>').join('') + '</div></section>';
      }
      const recentNotes = [...new Set(db.txns.filter(x => x.note && x.kind === f.mode && x.cur === f.cur).sort((a, b) => b.date.localeCompare(a.date)).map(x => x.note.trim()))].slice(0, 25);
      body += '<div class="fields"><div><span>Date</span><input type="date" id="tf-date" value="' + esc(f.date) + '"></div><div><span>Note</span><input id="tf-note" placeholder="Optional, e.g. Tesco" list="tf-notes" autocomplete="off" value="' + esc(f.note) + '"></div></div>' +
        '<datalist id="tf-notes">' + recentNotes.map(n => '<option value="' + esc(n) + '"></option>').join('') + '</datalist>' +
        '<div id="tf-habit"></div>';
      if (f.mode !== 'transfer' && !(existing && f.favMade)) body += '<div class="fields"><div><span class="col" style="gap:0"><span>Save as a Quick add button</span><span class="tiny mut">One tap on Home adds it again</span></span><button class="switch" role="switch" aria-checked="' + !!f.fav + '" data-a="tf-fav" aria-label="Save as a Quick add button"></button></div></div>';
      if (existing) body += '<button class="btn danger" data-a="tf-delete">Delete transaction</button>';
      return sheetBar(sheet.title, 'Save', valid()) + '<div class="stack">' + body + '</div>';
    },
    after: () => { updateTfRate(); updateCalc(); updateHabit(); if (!existing && !f.amt && !f.fromFav) { const i = $('#tf-amt'); if (i) i.focus({ preventScroll: true }); } },
    save: () => {
      if (!valid()) return;
      const amt = parseNum(f.amt);
      if (f.mode === 'transfer') {
        const from = acc(f.acc), to = acc(f.to);
        const recv = to.cur === from.cur ? amt : parseNum(f.recv);
        const owedNow = to.type === 'credit' && to.cur === from.cur ? Math.max(0, -balances()[to.id]) : null;
        if (owedNow !== null && amt > owedNow + 0.004) {
          const extra = Math.round((amt - owedNow) * 100) / 100;
          if (owedNow > 0.004) recordTransfer(from, to, owedNow, 0, owedNow, f.date, f.note);
          recordTransfer(from, to, extra, 0, extra, f.date, 'Difference');
          setTimeout(() => toast(money(extra, to.cur) + ' extra saved as "Difference". The card is now in credit.', 4500), 300);
        } else if (from.cur === 'GBP' && to.cur === 'INR') {
          recordSend(from, to, amt, 0, recv, f.date, f.note, f.sendCat);
          if (f.sendCat) { db.settings.sendCat = f.sendCat; save(); }
          setTimeout(() => checkBudgets(f.sendCat, 'GBP', amt), 350);
        } else {
          recordTransfer(from, to, amt, 0, recv, f.date, f.note);
        }
      } else if (existing) {
        Object.assign(existing, { amt, cur: f.cur, kind: f.mode, cat: f.cat, acc: f.acc, date: f.date, note: f.note.trim() });
        save();
      } else {
        const dup = !f.dupOk && db.txns.find(x => x.kind === f.mode && x.cur === f.cur && x.date === f.date && x.acc === f.acc && x.cat === f.cat && Math.abs(x.amt - amt) < 0.005);
        if (dup) {
          const c = cat(f.cat), a = acc(f.acc);
          confirmBox('Already added?', 'You already have ' + (c ? c.name : 'this') + ' ' + money(amt, f.cur) + (a ? ' from ' + a.name : '') + ' ' + (shortDate(f.date) === 'Today' ? 'today' : shortDate(f.date) === 'Yesterday' ? 'yesterday' : 'on ' + shortDate(f.date)) + '. Add it again?', 'Add it again', () => { f.dupOk = true; sheet.save(); });
          return;
        }
        db.txns.push({ id: uid(), amt, cur: f.cur, kind: f.mode, date: f.date, note: f.note.trim(), acc: f.acc, cat: f.cat });
        save();
        if (f.mode === 'expense') setTimeout(() => checkBudgets(f.cat, f.cur, amt), 350);
      }
      if (f.fav && f.mode !== 'transfer') { db.favs.push({ id: uid(), amt, cur: f.cur, kind: f.mode, cat: f.cat, acc: f.acc, note: f.note.trim() }); save(); }
      closeSheet();
      if (!existing) toast(f.fav ? 'Saved, and added to Quick add' : 'Saved');
    }
  };
  openSheet(sheet);
}
function updateCalc() {
  const s = sheetStack[sheetStack.length - 1];
  const out = $('#tf-calc'), inp = $('#tf-amt');
  if (!s || !s.f || !out || !inp) return;
  const raw = s.f.amt || '';
  inp.style.fontSize = raw.length > 14 ? '22px' : raw.length > 10 ? '28px' : raw.length > 6 ? '36px' : '';
  if (!isSum(raw)) { out.textContent = ''; return; }
  const v = calc(raw.replace(/[-+*/×÷−]\s*$/, ''));
  out.textContent = isFinite(v) ? '= ' + money(v, s.f.cur) : 'Check the sum';
}
function calcKey(k) {
  const s = sheetStack[sheetStack.length - 1], inp = $('#tf-amt');
  if (!s || !s.f || !inp) return;
  let v = inp.value;
  if (k === 'del') v = v.slice(0, -1);
  else if (k === '=') { const r = calc(v.replace(/[-+*/×÷−]\s*$/, '')); if (isFinite(r)) v = plain(r); }
  else {
    const sym = { '*': '×', '/': '÷', '-': '−' }[k] || k;
    if (!v && k !== '-') return;
    if (/[+−×÷*\/-]$/.test(v) && k !== '%') v = v.slice(0, -1);
    v += sym;
  }
  inp.value = v;
  s.f.amt = v;
  updateCalc(); updateTfRate(); updateAdjEffect();
  const sb = $('#sheet .save'); if (sb && s.valid) sb.disabled = !s.valid();
  try { inp.focus({ preventScroll: true }); inp.setSelectionRange(v.length, v.length); } catch (e) {}
}
function updateTfRate() {
  const s = sheetStack[sheetStack.length - 1];
  if (!s || !s.f) return;
  const el = $('#tf-rate');
  if (el) {
    const f = s.f, a = parseNum(f.amt), r = parseNum(f.recv);
    el.textContent = a > 0 && r > 0 ? 'Rate you got: £1 = ₹' + (f.cur === 'GBP' ? r / a : a / r).toFixed(2) : '';
  }
  const btn = $('#sheet .save');
  if (btn) btn.disabled = !s.valid();
}

function recordSend(from, to, sent, fee, recv, date, note, catId) {
  const link = uid(), n = (note || '').trim();
  db.txns.push({ id: uid(), amt: Math.round((sent + fee) * 100) / 100, cur: from.cur, kind: 'expense', date, note: n, acc: from.id, cat: catId || null, tid: link, fee, peerAmt: recv, peerCur: to.cur, peerAcc: to.name });
  db.txns.push({ id: uid(), amt: recv, cur: to.cur, kind: 'transferIn', date, note: n, acc: to.id, cat: null, tid: link, fee: 0, peerAmt: sent, peerCur: from.cur, peerAcc: from.name });
  save();
}
function sendCatChips(sel, action) {
  const list = db.cats.filter(c => c.kind === 'expense' && !c.group && scopeOK(c, 'GBP')).sort((a, b) => (b.sendHome ? 1 : 0) - (a.sendHome ? 1 : 0) || a.order - b.order);
  return '<div class="chips">' + list.map(c => '<button class="chip" data-a="' + action + '" data-id="' + c.id + '" aria-pressed="' + (sel === c.id) + '">' +
    '<span style="color:' + (sel === c.id ? 'inherit' : COLORS[c.color] || COLORS.blue) + ';display:inline-flex">' + icon(c.icon) + '</span>' + esc(c.name) + '</button>').join('') + '</div>';
}
function recordTransfer(from, to, sent, fee, recv, date, note) {
  const link = uid();
  db.txns.push({ id: uid(), amt: sent + fee, cur: from.cur, kind: 'transferOut', date, note: (note || '').trim(), acc: from.id, cat: null, tid: link, fee, peerAmt: recv, peerCur: to.cur, peerAcc: to.name });
  db.txns.push({ id: uid(), amt: recv, cur: to.cur, kind: 'transferIn', date, note: (note || '').trim(), acc: to.id, cat: null, tid: link, fee: 0, peerAmt: sent, peerCur: from.cur, peerAcc: from.name });
  save();
}
function deleteTx(t) {
  if (t.tid) db.txns = db.txns.filter(x => x.tid !== t.tid);
  else db.txns = db.txns.filter(x => x.id !== t.id);
  save();
}

// account sheet
function accountSheet(a) {
  const curBal = a ? balances()[a.id] : 0;
  const f = a ? { name: a.name, cur: a.cur, type: a.type, start: plain(a.type === 'credit' ? -curBal : curBal), limit: a.limit ? plain(a.limit) : '', due: a.dueDay || 0 }
    : { name: '', cur: db.settings.home, type: 'bank', start: '', limit: '', due: 0 };
  const hasTx = a && db.txns.some(t => t.acc === a.id);
  const sheet = {
    title: a ? 'Edit account' : 'New account', f,
    valid: () => f.name.trim().length > 0,
    html: () => sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
      '<label class="f">Name<input class="inp" id="af-name" value="' + esc(f.name) + '" placeholder="e.g. Current A/c"></label>' +
      '<div class="sec"><span class="small mut">Currency' + (hasTx ? ' (can\'t change once it has transactions)' : '') + '</span><div class="chips">' + CURS.map(c => '<button class="chip ' + c.toLowerCase() + '" data-a="af-cur" data-v="' + c + '" aria-pressed="' + (f.cur === c) + '" ' + (hasTx ? 'disabled' : '') + '>' + CUR[c].sym + ' ' + CUR[c].country + '</button>').join('') + '</div></div>' +
      '<div class="sec"><span class="small mut">Type</span><div class="chips">' + [['bank', 'Bank account', 'bank'], ['cash', 'Cash', 'cash'], ['credit', 'Credit card', 'card']].map(x => '<button class="chip" data-a="af-type" data-v="' + x[0] + '" aria-pressed="' + (f.type === x[0]) + '">' + icon(x[2]) + x[1] + '</button>').join('') + '</div></div>' +
      '<label class="f">' + (f.type === 'credit' ? 'Amount owed right now' : 'Balance right now') + '<span class="money"><b class="num" style="color:' + accVar(f.cur) + '">' + CUR[f.cur].sym + '</b><input id="af-start" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.start) + '"></span>' +
        (a ? '<span class="tiny mut" id="af-diff"></span>' : '') + (f.type === 'credit' ? '<span class="tiny mut">If you paid extra and the card is in credit, put a minus, e.g. -100.</span>' : '') + '</label>' +
      (f.type === 'credit' ? '<label class="f">Credit limit<span class="money"><b class="num" style="color:' + accVar(f.cur) + '">' + CUR[f.cur].sym + '</b><input id="af-limit" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.limit) + '"></span></label>' +
        '<label class="f">Payment due day<select class="inp" id="af-due"><option value="0">Not set</option>' + Array.from({ length: 28 }, (_, i) => '<option value="' + (i + 1) + '" ' + (f.due === i + 1 ? 'selected' : '') + '>' + ordinal(i + 1) + ' of the month</option>').join('') + '</select></label>' : '') +
      '<p class="note" style="text-align:left">' + (a ? 'Match this to your bank app. If it\'s different, the difference is saved as a "Balance adjustment" transaction dated today.' : 'What\'s in this account today. Transactions you add will change it from here.') + '</p>' +
      (a ? '<button class="btn danger" data-a="af-delete">Delete account and its transactions</button>' : '') + '</div>',
    after: () => updateAfDiff(),
    curBal,
    save: () => {
      if (!sheet.valid()) return;
      const start = parseNum(f.start);
      const target = a || { id: uid(), order: Math.max(0, ...db.accounts.map(x => x.order)) + 1 };
      Object.assign(target, {
        name: f.name.trim(), cur: f.cur, type: f.type,
        limit: f.type === 'credit' ? parseNum(f.limit) : 0,
        dueDay: f.type === 'credit' ? Number(f.due) || 0 : 0
      });
      let msg = '';
      if (!a) {
        target.opening = f.type === 'credit' ? -start : start;
        db.accounts.push(target);
      } else {
        const want = f.type === 'credit' ? -start : start;
        const diff = Math.round((want - curBal) * 100) / 100;
        if (Math.abs(diff) > 0.004) {
          db.txns.push({ id: uid(), amt: Math.abs(diff), cur: target.cur, kind: diff > 0 ? 'adjustIn' : 'adjustOut', date: today(), note: 'Balance adjustment', acc: target.id, cat: null });
          msg = 'Balance corrected: ' + money(diff, target.cur, true) + ' adjustment saved';
        }
      }
      save(); closeSheet();
      if (msg) setTimeout(() => toast(msg, 4000), 250);
    },
    remove: () => confirmBox('Delete ' + a.name + '?', 'Its transactions will be deleted too. This can\'t be undone.', 'Delete', () => {
      db.txns = db.txns.filter(t => t.acc !== a.id);
      db.bills.forEach(b => { if (b.acc === a.id) b.acc = null; });
      db.accounts = db.accounts.filter(x => x.id !== a.id);
      save(); sheetStack = []; $('#sheet-root').hidden = true; document.body.style.overflow = '';
      if (current().s === 'account') nav.pop();
      render();
    })
  };
  openSheet(sheet);
}

function updateAfDiff() {
  const s = sheetStack[sheetStack.length - 1], el = $('#af-diff');
  if (!s || !el || s.curBal == null) return;
  const want = s.f.type === 'credit' ? -parseNum(s.f.start) : parseNum(s.f.start);
  const diff = Math.round((want - s.curBal) * 100) / 100;
  el.textContent = Math.abs(diff) > 0.004 ? 'Difference ' + money(diff, s.f.cur, true) + ' will be saved as a balance adjustment.' : 'Matches the app\'s balance.';
}

// edit a balance adjustment
function adjustSheet(t) {
  const f = { dir: t.kind === 'adjustIn' ? 1 : -1, amt: plain(t.amt), acc: t.acc, date: t.date, note: t.note && t.note !== 'Balance adjustment' ? t.note : '' };
  const sheet = {
    title: 'Edit adjustment', f,
    valid: () => parseNum(f.amt) > 0 && !!acc(f.acc) && !!f.date,
    html: () => {
      const a = acc(f.acc), cur = a ? a.cur : t.cur;
      const list = accountsOf(cur);
      return sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
        '<p class="mut" style="margin:0">A balance adjustment corrects an account to match your bank app. It isn\'t counted as income or spending.</p>' +
        '<div class="seg">' + [[1, 'Added to balance (+)'], [-1, 'Taken off balance (−)']].map(x => '<button data-a="adj-dir" data-v="' + x[0] + '" aria-pressed="' + (f.dir === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
        '<section class="card sec" style="align-items:center"><span class="small mut">Amount</span>' +
        '<label class="bigamt"><b class="num" style="color:' + accVar(cur) + '">' + CUR[cur].sym + '</b><input id="tf-amt" class="num" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Adjustment amount" value="' + esc(f.amt) + '"></label>' +
        '<span class="small mut num" id="tf-calc" aria-live="polite"></span>' +
        '<div class="calc" role="group" aria-label="Calculator">' + [['+', '+', 'Plus'], ['−', '-', 'Minus'], ['×', '*', 'Times'], ['÷', '/', 'Divide'], ['%', '%', 'Percent'], ['⌫', 'del', 'Delete last'], ['=', '=', 'Work it out']]
          .map(x => '<button type="button" data-calc="' + x[1] + '" aria-label="' + x[2] + '"' + (x[1] === '=' ? ' class="eq"' : '') + '>' + x[0] + '</button>').join('') + '</div></section>' +
        '<div class="sec"><span class="small mut">Account</span><div class="chips">' + list.map(x => '<button class="chip" data-a="adj-acc" data-id="' + x.id + '" aria-pressed="' + (f.acc === x.id) + '">' + icon(x.type === 'credit' ? 'card' : x.type === 'cash' ? 'cash' : 'bank') + esc(x.name) + '</button>').join('') + '</div></div>' +
        '<div class="fields"><div><span>Date</span><input type="date" id="adj-date" value="' + esc(f.date) + '"></div><div><span>Note</span><input id="adj-note" placeholder="Optional, e.g. forgot a coffee" value="' + esc(f.note) + '"></div></div>' +
        '<p class="tiny mut" id="adj-effect" style="margin:0"></p>' +
        '<button class="btn danger" data-a="adj-delete">Delete adjustment</button></div>';
    },
    after: () => { updateCalc(); updateAdjEffect(); },
    save: () => {
      if (!sheet.valid()) return;
      Object.assign(t, { amt: parseNum(f.amt), kind: f.dir > 0 ? 'adjustIn' : 'adjustOut', acc: f.acc, cur: acc(f.acc).cur, date: f.date, note: f.note.trim() || 'Balance adjustment' });
      save(); closeSheet(); toast('Adjustment updated');
    },
    remove: () => confirmBox('Delete this adjustment?', 'The account balance goes back to what it was before you corrected it.', 'Delete', () => {
      deleteTx(t); sheetStack = []; hideSheetNow(); render(); toast('Adjustment deleted');
    })
  };
  sheet.f.cur = t.cur;
  openSheet(sheet);
}
function sendEditSheet(t) {
  const peer = db.txns.find(x => x.tid === t.tid && x !== t);
  const f = { sent: plain(t.amt - (t.fee || 0)), fee: t.fee ? plain(t.fee) : '', recv: plain(peer ? peer.amt : t.peerAmt || 0), from: t.acc, to: peer ? peer.acc : null, cat: t.cat, date: t.date, note: t.note || '' };
  const gbp = accountsOf('GBP').filter(a => a.type !== 'credit'), inr = accountsOf('INR').filter(a => a.type !== 'credit');
  const moneyIn = (id, cu, val, label) => '<label class="f">' + label + '<span class="money"><b class="num" style="color:' + accVar(cu) + '">' + CUR[cu].sym + '</b><input id="' + id + '" class="num" inputmode="decimal" value="' + esc(val) + '" placeholder="0"></span></label>';
  const chips = (list, sel, field) => '<div class="chips">' + list.map(a => '<button class="chip" data-a="se-acc" data-f="' + field + '" data-id="' + a.id + '" aria-pressed="' + (sel === a.id) + '">' + icon(a.type === 'cash' ? 'cash' : 'bank') + esc(a.name) + '</button>').join('') + '</div>';
  const sheet = {
    title: 'Edit money sent home', f,
    valid: () => parseNum(f.sent) > 0 && parseNum(f.recv) > 0 && !!acc(f.from) && !!acc(f.to) && !!f.date,
    html: () => sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
      '<section class="card sec" style="gap:12px"><span class="tiny bold" style="color:var(--gbp)">FROM · UK £</span>' + chips(gbp, f.from, 'from') +
      moneyIn('se-sent', 'GBP', f.sent, 'You sent') + moneyIn('se-fee', 'GBP', f.fee, 'Transfer fee') +
      '<span class="tiny bold" style="color:var(--inr)">TO · INDIA ₹</span>' + chips(inr, f.to, 'to') + moneyIn('se-recv', 'INR', f.recv, 'Amount received') +
      '<span class="small mut" id="se-rate"></span></section>' +
      '<section class="sec"><h3>Category</h3>' + sendCatChips(f.cat, 'se-cat') + '</section>' +
      '<div class="fields"><div><span>Date</span><input type="date" id="se-date" value="' + esc(f.date) + '"></div><div><span>Note</span><input id="se-note" placeholder="e.g. Wise" value="' + esc(f.note) + '"></div></div>' +
      '<button class="btn danger" data-a="se-delete">Delete (both £ and ₹ sides)</button></div>',
    after: () => updateSeRate(),
    save: () => {
      if (!sheet.valid()) return;
      const sent = parseNum(f.sent), fee = parseNum(f.fee), recv = parseNum(f.recv), from = acc(f.from), to = acc(f.to), n = f.note.trim();
      Object.assign(t, { amt: Math.round((sent + fee) * 100) / 100, fee, acc: from.id, cat: f.cat, date: f.date, note: n, peerAmt: recv, peerCur: to.cur, peerAcc: to.name });
      if (peer) Object.assign(peer, { amt: recv, acc: to.id, date: f.date, note: n, peerAmt: sent, peerAcc: from.name });
      save(); closeSheet(); toast('Updated');
    },
    remove: () => confirmBox('Delete this?', 'Both sides go: the £ spending and the ₹ added in India.', 'Delete', () => {
      deleteTx(t); sheetStack = []; hideSheetNow(); render(); toast('Deleted');
    })
  };
  openSheet(sheet);
}
function updateSeRate() {
  const s2 = sheetStack[sheetStack.length - 1], el = $('#se-rate');
  if (!s2 || !el) return;
  const a = parseNum(s2.f.sent), r = parseNum(s2.f.recv), fee = parseNum(s2.f.fee);
  el.textContent = a > 0 && r > 0 ? 'Rate £1 = ₹' + (r / a).toFixed(2) + ' · counts as ' + money(a + fee, 'GBP') + ' spent' : '';
  const b = $('#sheet .save'); if (b) b.disabled = !s2.valid();
}
function updateAdjEffect() {
  const s = sheetStack[sheetStack.length - 1], el = $('#adj-effect');
  if (!s || !el || !s.f || s.f.dir == null) return;
  const a = acc(s.f.acc);
  if (!a) { el.textContent = ''; return; }
  const v = parseNum(s.f.amt) * s.f.dir;
  el.textContent = (v >= 0 ? 'Adds ' : 'Takes ') + money(Math.abs(v), a.cur) + (v >= 0 ? ' to ' : ' off ') + a.name + '.';
}

// budget sheet
function budgetSheet(key, name) {
  const cur = ui.budgetCur || db.settings.home;
  const ex = db.budgets.find(b => b.key === key && b.cur === cur);
  const f = { v: ex ? plain(ex.limit) : '' };
  const sheet = {
    title: name + ' · ' + CUR[cur].sym, f,
    valid: () => parseNum(f.v) > 0,
    html: () => sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
      '<p class="mut" style="margin:0">' + (key === TRAVEL ? 'Covers Tube, Bus, Coach, Train and any other travel you add.' : key === '__overall__' ? 'Everything you spend in ' + CUR[cur].sym + ' each month.' : 'How much you want to spend on this each month.') + '</p>' +
      '<label class="money"><b class="num" style="color:' + accVar(cur) + '">' + CUR[cur].sym + '</b><input id="bf-v" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.v) + '" aria-label="Monthly budget"></label>' +
      (ex ? '<button class="btn danger" data-a="bf-remove">Remove budget</button>' : '') + '</div>',
    after: () => { const i = $('#bf-v'); if (i) i.focus({ preventScroll: true }); },
    save: () => {
      if (!sheet.valid()) return;
      if (ex) ex.limit = parseNum(f.v); else db.budgets.push({ key, cur, limit: parseNum(f.v) });
      save(); closeSheet();
    },
    remove: () => { db.budgets = db.budgets.filter(b => b !== ex); save(); closeSheet(); }
  };
  openSheet(sheet);
}

// bill sheet
function billSheet(b) {
  const f = b ? { name: b.name, cur: b.cur, amt: plain(b.amt), day: b.day, acc: b.acc, cat: b.cat, auto: !!b.auto, off: Number(b.off) || 0 }
    : { name: '', cur: db.settings.home, amt: '', day: dayNum(today()), acc: null, cat: null, auto: true, off: 0 };
  const fix = () => {
    if (!f.acc || !acc(f.acc) || acc(f.acc).cur !== f.cur) f.acc = (accountsOf(f.cur)[0] || {}).id || null;
    const c = cat(f.cat); if (c && !scopeOK(c, f.cur)) f.cat = null;
  };
  fix();
  const sheet = {
    title: b ? 'Edit bill' : 'New recurring bill', f, fix,
    valid: () => f.name.trim() && parseNum(f.amt) > 0 && f.acc,
    html: () => {
      const cats = db.cats.filter(c => c.kind === 'expense' && scopeOK(c, f.cur)).sort((x, y) => x.order - y.order);
      return sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
        '<label class="f">Name<input class="inp" id="bl-name" value="' + esc(f.name) + '" placeholder="e.g. Rent"></label>' +
        '<div class="chips">' + CURS.map(c => '<button class="chip ' + c.toLowerCase() + '" data-a="bl-cur" data-v="' + c + '" aria-pressed="' + (f.cur === c) + '">' + CUR[c].sym + ' ' + c + '</button>').join('') + '</div>' +
        '<label class="f">Amount<span class="money"><b class="num" style="color:' + accVar(f.cur) + '">' + CUR[f.cur].sym + '</b><input id="bl-amt" class="num" inputmode="decimal" placeholder="0" value="' + esc(f.amt) + '"></span></label>' +
        '<div class="fields">' +
        '<div><span>Due every month on</span><select id="bl-day">' + Array.from({ length: 31 }, (_, i) => '<option value="' + (i + 1) + '" ' + (f.day === i + 1 ? 'selected' : '') + '>' + ordinal(i + 1) + '</option>').join('') + '</select></div>' +
        '<div><span>Pay from</span><select id="bl-acc">' + accountsOf(f.cur).map(a => '<option value="' + a.id + '" ' + (f.acc === a.id ? 'selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div>' +
        '<div><span>Category</span><select id="bl-cat"><option value="">None</option>' + cats.map(c => '<option value="' + c.id + '" ' + (f.cat === c.id ? 'selected' : '') + '>' + esc((c.group ? c.group + ' · ' : '') + c.name) + '</option>').join('') + '</select></div>' +
        '<div><span>Add automatically</span><button class="switch" role="switch" aria-checked="' + f.auto + '" data-a="bl-auto" aria-label="Add automatically on the due date"></button></div>' +
        '</div>' +
        '<div class="sec"><span class="small semi">Usually paid</span><div class="chips">' + [[-1, 'Day before'], [0, 'On the due date'], [1, 'Day after']].map(x => '<button class="chip" data-a="bl-off" data-v="' + x[0] + '" aria-pressed="' + (f.off === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
        '<span class="tiny mut">' + (f.auto ? 'It\'s added automatically on that day. ' : '') + 'Any month you pay on a different day, use Mark paid.</span></div>' +
        (f.day > 28 ? '<p class="note" style="text-align:left">In shorter months it\'s added on the last day.</p>' : '') +
        (b ? '<button class="btn danger" data-a="bl-delete">Delete bill</button>' : '') + '</div>';
    },
    save: () => {
      if (!sheet.valid()) return;
      const t = today();
      const target = b || { id: uid(), start: t, last: null };
      const turningOn = f.auto && !(b && b.auto);
      Object.assign(target, { name: f.name.trim(), cur: f.cur, amt: parseNum(f.amt), day: Number(f.day), acc: f.acc, cat: f.cat || null, auto: f.auto, off: f.off });
      if (turningOn && b) target.last = addDays(t, -2);
      if (!b) db.bills.push(target);
      save();
      const n = postDueBills();
      closeSheet();
      if (n) toast(target.name + ' added for today');
    },
    remove: () => { db.bills = db.bills.filter(x => x !== b); save(); closeSheet(); }
  };
  openSheet(sheet);
}

// mark a recurring bill as paid, on any day
function payBillSheet(b) {
  const cy = nextCycle(b);
  const t = today();
  const f = { date: cy.pay < t ? t : (cy.pay <= addDays(t, 3) ? t : cy.pay), amt: plain(b.amt), acc: b.acc && acc(b.acc) ? b.acc : (accountsOf(b.cur)[0] || {}).id };
  const sheet = {
    title: 'Pay ' + b.name, f,
    valid: () => parseNum(f.amt) > 0 && !!f.acc && !!f.date,
    html: () => {
      const opts = [[addDays(cy.due, -1), 'Day before'], [cy.due, 'Due date'], [addDays(cy.due, 1), 'Day after'], [t, 'Today']];
      const seen = {};
      return sheetBar(sheet.title, 'Mark paid', sheet.valid()) + '<div class="stack">' +
        '<p class="mut" style="margin:0">' + esc(b.name + ' is due on ' + pd(cy.due).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' }) + '. When did you pay it?') + '</p>' +
        '<div class="chips">' + opts.filter(o => { if (seen[o[0]]) return false; seen[o[0]] = 1; return true; }).map(o => '<button class="chip" data-a="pb-date" data-v="' + o[0] + '" aria-pressed="' + (f.date === o[0]) + '">' + o[1] + ' · ' + esc(shortDate(o[0])) + '</button>').join('') + '</div>' +
        '<div class="fields"><div><span>Paid on</span><input type="date" id="pb-date" value="' + esc(f.date) + '"></div></div>' +
        '<label class="f">Amount paid<span class="money"><b class="num" style="color:' + accVar(b.cur) + '">' + CUR[b.cur].sym + '</b><input id="pb-amt" class="num" inputmode="decimal" value="' + esc(f.amt) + '"></span></label>' +
        '<div class="sec"><span class="small mut">Paid from</span><div class="chips">' + accountsOf(b.cur).map(a => '<button class="chip" data-a="pb-acc" data-id="' + a.id + '" aria-pressed="' + (f.acc === a.id) + '">' + icon(a.type === 'credit' ? 'card' : a.type === 'cash' ? 'cash' : 'bank') + esc(a.name) + '</button>').join('') + '</div></div>' +
        (b.auto ? '<p class="note" style="text-align:left">This month\'s automatic entry will be skipped, so it isn\'t counted twice.</p>' : '') + '</div>';
    },
    save: () => {
      if (!sheet.valid()) return;
      const amt = parseNum(f.amt);
      db.txns.push({ id: uid(), amt, cur: b.cur, kind: 'expense', date: f.date, note: b.name, acc: f.acc, cat: b.cat || null, rec: b.id });
      if (cy.due > (b.last || '')) b.last = cy.due;
      save(); closeSheet();
      toast(b.name + ' marked paid');
      setTimeout(() => checkBudgets(b.cat, b.cur, amt), 350);
    }
  };
  openSheet(sheet);
}

// category sheet
const ICON_CHOICES = ['medical', 'gift', 'school', 'paw', 'fuel', 'coffee', 'sparkle', 'phone', 'car', 'taxi', 'plane', 'music', 'heart', 'wrench', 'shirt', 'game', 'bike', 'book', 'film', 'dumbbell', 'scissors', 'tag', 'house', 'cart'];
function catSheet(c, opts = {}) {
  const f = c ? { name: c.name, kind: c.kind, icon: c.icon, color: c.color, travel: c.group === TRAVEL, scope: c.scope }
    : { name: '', kind: opts.kind || 'expense', icon: opts.travel ? 'taxi' : 'medical', color: opts.travel ? 'teal' : 'pink', travel: !!opts.travel, scope: 'both' };
  const dup = () => db.cats.some(x => x !== c && x.name.toLowerCase() === f.name.trim().toLowerCase());
  const sheet = {
    title: c ? 'Edit category' : 'New category', f, dup,
    valid: () => f.name.trim().length > 0 && !dup(),
    html: () => {
      const choices = ICON_CHOICES.includes(f.icon) ? ICON_CHOICES : [f.icon].concat(ICON_CHOICES);
      const col = COLORS[f.color];
      return sheetBar(sheet.title, 'Save', sheet.valid()) + '<div class="stack">' +
        '<div class="row"><span class="ico" style="width:56px;height:56px;border-radius:16px;color:' + col + ';background:' + tint(col) + '">' + icon(f.icon) + '</span>' +
        '<label class="f grow">Name<input class="inp" id="cf-name" value="' + esc(f.name) + '" placeholder="e.g. Medical"></label></div>' +
        '<p class="tiny neg" id="cf-dup" style="margin:0" ' + (dup() ? '' : 'hidden') + '>You already have a category with that name.</p>' +
        (!f.travel ? '<div class="seg">' + [['expense', 'Expense'], ['income', 'Income']].map(x => '<button data-a="cf-kind" data-v="' + x[0] + '" aria-pressed="' + (f.kind === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' : '') +
        '<div class="sec"><span class="small semi">Icon</span><div class="icons">' + choices.map(n => '<button data-a="cf-icon" data-v="' + n + '" aria-pressed="' + (f.icon === n) + '" aria-label="' + n + '" style="' + (f.icon === n ? 'color:' + col + ';background:' + tint(col) : '') + '">' + icon(n) + '</button>').join('') + '</div></div>' +
        '<div class="sec"><span class="small semi">Colour</span><div class="swatches">' + Object.keys(COLORS).map(k => '<button data-a="cf-color" data-v="' + k + '" aria-label="' + k + '" aria-pressed="' + (f.color === k) + '" style="border-color:' + (f.color === k ? COLORS[k] : 'transparent') + '"><span style="background:' + COLORS[k] + '"></span></button>').join('') + '</div></div>' +
        (f.kind === 'expense' ? '<div class="sec"><span class="small semi">Put under</span><div class="chips"><button class="chip" data-a="cf-travel" data-v="0" aria-pressed="' + !f.travel + '">Own category</button><button class="chip trv" data-a="cf-travel" data-v="1" aria-pressed="' + f.travel + '">' + icon(TRAVEL_ICON) + 'Travel</button></div></div>' : '') +
        '<div class="sec"><span class="small semi">Use in</span><div class="chips">' + [['both', '₹ & £'], ['INR', '₹ only'], ['GBP', '£ only']].map(x => '<button class="chip" data-a="cf-scope" data-v="' + x[0] + '" aria-pressed="' + (f.scope === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' +
        (c ? '<button class="btn danger" data-a="cf-delete">Delete category</button>' : '') + '</div>';
    },
    after: () => { if (!c) { const i = $('#cf-name'); if (i && !f.name) i.focus({ preventScroll: true }); } },
    save: () => {
      if (!sheet.valid()) return;
      const target = c || { id: uid(), order: Math.max(0, ...db.cats.map(x => x.order)) + 1 };
      Object.assign(target, { name: f.name.trim(), kind: f.travel ? 'expense' : f.kind, icon: f.icon, color: f.color, scope: f.scope, group: f.travel ? TRAVEL : null });
      if (!c) db.cats.push(target);
      save();
      const prev = sheetStack[sheetStack.length - 2];
      closeSheet();
      if (!c && prev && prev.f && 'cat' in prev.f) {
        prev.f.cat = target.id; prev.f.travel = !!target.group;
        if (prev.f.mode !== target.kind) prev.f.mode = target.kind;
        if (!scopeOK(target, prev.f.cur)) prev.f.cur = target.scope;
        prev.fix(); redraw();
      }
    },
    remove: () => confirmBox('Delete ' + c.name + '?', 'Transactions in this category are kept but become uncategorised.', 'Delete', () => {
      db.cats = db.cats.filter(x => x !== c);
      db.txns.forEach(t => { if (t.cat === c.id) t.cat = null; });
      db.bills.forEach(bb => { if (bb.cat === c.id) bb.cat = null; });
      save(); sheetStack = []; $('#sheet-root').hidden = true; document.body.style.overflow = ''; render();
    })
  };
  openSheet(sheet);
}

// ---------- backup, restore, export ----------
async function shareOrDownload(filename, text, type) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], filename, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return false;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}
async function backup() {
  const name = 'Wallet-backup-' + today() + '.json';
  const ok = await shareOrDownload(name, JSON.stringify(db, null, 1), 'application/json');
  if (ok) {
    db.settings.lastBackup = Date.now(); save(); render();
    toast('Choose "Save to Files" › iCloud Drive to keep it safe', 5000);
  }
}
function restoreFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); } catch (e) { toast('That file isn\'t a Wallet backup.'); return; }
    if (!data || !Array.isArray(data.txns) || !Array.isArray(data.accounts)) { toast('That file isn\'t a Wallet backup.'); return; }
    confirmBox('Restore this backup?', 'It has ' + data.txns.length + ' transactions and ' + data.accounts.length + ' accounts. Everything currently on this phone will be replaced.', 'Replace my data', () => {
      db = normalise(data); save();
      sheetStack = []; $('#sheet-root').hidden = true; document.body.style.overflow = '';
      setTab('home'); toast('Backup restored');
    });
  };
  reader.readAsText(file);
}
function exportCSV() {
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['Date', 'Currency', 'Type', 'Amount', 'Category', 'Group', 'Account', 'Note']];
  db.txns.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(t => {
    const c = cat(t.cat), a = acc(t.acc);
    rows.push([t.date, t.cur, t.kind, signed(t).toFixed(2), c ? c.name : '', c && c.group ? c.group : '', a ? a.name : '', t.note || '']);
  });
  shareOrDownload('Wallet-transactions-' + today() + '.csv', rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}

// ---------- toast ----------
let toastTimer, undoFn = null;
function toast(msg, ms = 2400, undo) {
  const el = $('#toast');
  undoFn = undo || null;
  el.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button data-a="undo">Undo</button>' : '');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); undoFn = null; }, ms);
}

// ---------- events ----------
const top = () => sheetStack[sheetStack.length - 1];
const ACTIONS = {
  tab: d => { if (sheetStack.length) return; setTab(d.t); },
  back: () => back(),
  go: d => go(d.s, d.id ? { id: d.id } : {}),
  'home-cur': d => { db.settings.home = d.v; save(); render(); },
  theme: d => { db.settings.theme = d.v; save(); render(); },
  'stats-cur': d => { ui.statsCur = d.v; render(); },
  'stats-period': d => { ui.statsPeriod = d.v; ui.statsOffset = 0; render(); },
  'stats-off': d => { ui.statsOffset = Math.min(0, ui.statsOffset + Number(d.v)); render(); },
  'budget-cur': d => { ui.budgetCur = d.v; render(); },
  'budget-form': d => budgetSheet(d.k, d.n),
  'bill-filter': d => { ui.billFilter = d.v; render(); },
  'del-tx': d => {
    const t = db.txns.find(x => x.id === d.id); if (!t) return;
    const removed = db.txns.filter(x => t.tid ? x.tid === t.tid : x.id === t.id);
    db.txns = db.txns.filter(x => !removed.includes(x)); save(); render();
    toast(t.tid ? 'Transfer deleted' : 'Deleted', 5000, () => { db.txns.push(...removed); save(); render(); toast('Restored'); });
  },
  undo: () => { const fn = undoFn; undoFn = null; $('#toast').classList.remove('show'); if (fn) fn(); },
  brand: d => { db.settings.brand = d.v; save(); render(); toast('App colour changed. The Home Screen icon only changes if you add Wallet to it again.', 5000); },
  'report-open': d => { const pm = monthStart(addMonths(today(), -1)); if (d.m === pm) { db.settings.reportSeen = pm; save(); } ui.reportCur = db.settings.home; go('report', { m: d.m }); },
  'report-month': d => { const c = current(); const m = addMonths(c.m, Number(d.v)); if (m <= monthStart(today())) { c.m = m; render(); } },
  'report-cur': d => { ui.reportCur = d.v; render(); },
  'report-cat': d => {
    const t = today(); const off = (Number(d.m.slice(0, 4)) - Number(t.slice(0, 4))) * 12 + Number(d.m.slice(5, 7)) - Number(t.slice(5, 7));
    ui.statsCur = ui.reportCur || db.settings.home; ui.statsPeriod = 'month'; ui.statsOffset = off; go('cat-tx', { k: d.k, c: '' });
  },
  'goal-form': d => goalSheet(d.id ? db.goals.find(g => g.id === d.id) : null),
  'goal-money': d => { const g = db.goals.find(x => x.id === d.id); if (g) goalMoneySheet(g, Number(d.dir)); },
  'gl-cur': d => { top().f.cur = d.v; redraw(); },
  'gl-icon': d => { top().f.icon = d.v; redraw(); },
  'gl-color': d => { top().f.color = d.v; redraw(); },
  'gl-delete': () => top().remove(),
  'gm-acc': d => { top().f.acc = d.id; redraw(); },
  'gm-fill': d => { const s2 = top(); s2.f.amt = d.v; redraw(); },
  'cal-cur': d => { ui.calCur = d.v; render(); },
  'cal-month': d => { const m = addMonths(ui.cal.m || monthStart(today()), Number(d.v)); if (m <= monthStart(today())) { ui.cal.m = m; ui.cal.day = null; render(); } },
  'cal-day': d => { ui.cal.day = d.d; render(); },
  'txf-toggle': () => { ui.txf.open = !ui.txf.open; render(); },
  'txf-range': d => { ui.txf.range = d.v; render(); },
  'txf-clear': () => { Object.assign(ui.txf, { range: 'all', from: '', to: '', cat: '', acc: '', type: '' }); render(); },
  'fav-use': d => {
    const f = db.favs.find(x => x.id === d.id); if (!f) return;
    const tx = { id: uid(), amt: f.amt, cur: f.cur, kind: f.kind, date: today(), note: f.note || '', acc: acc(f.acc) ? f.acc : ((accountsOf(f.cur)[0] || {}).id || null), cat: cat(f.cat) ? f.cat : null };
    db.txns.push(tx); save(); render();
    toast('Added ' + favLabel(f) + ' ' + money(f.amt, f.cur), 5000, () => { db.txns = db.txns.filter(x => x !== tx); save(); render(); toast('Removed'); });
    if (f.kind === 'expense') setTimeout(() => checkBudgets(tx.cat, f.cur, f.amt), 5200);
  },
  'add-tx-fav': () => txSheet(null, { fav: true, title: 'New quick add button' }),
  'fav-del': d => { const f = db.favs.find(x => x.id === d.id); db.favs = db.favs.filter(x => x.id !== d.id); save(); render(); if (f) toast('Quick add button removed', 4000, () => { db.favs.push(f); save(); render(); }); },
  'fav-up': d => { const i = Number(d.i); if (i > 0) { const a = db.favs; [a[i - 1], a[i]] = [a[i], a[i - 1]]; save(); render(); } },
  'repeat-tx': d => {
    const t = db.txns.find(x => x.id === d.id); if (!t) return;
    const tx = Object.assign({}, t, { id: uid(), date: today() });
    delete tx.rec;
    db.txns.push(tx); save(); render();
    toast('Added again for today: ' + txTitle(tx) + ' ' + money(tx.amt, tx.cur), 5000, () => { db.txns = db.txns.filter(x => x !== tx); save(); render(); toast('Removed'); });
  },
  'balance-check': () => balanceCheckSheet(),
  'backup-now': () => { sheetStack = []; hideSheetNow(); backup(); },
  'up-cur': d => { ui.upCur = d.v; render(); },
  'tf-fav': () => { const s2 = top(); s2.f.fav = !s2.f.fav; redraw(); },
  'tf-habit': () => { const s2 = top(); const h = habitFor(s2.f.note, s2.f.mode, s2.f.cur); if (!h) return; if (cat(h.cat)) { s2.f.cat = h.cat; s2.f.travel = !!cat(h.cat).group; } if (acc(h.acc)) s2.f.acc = h.acc; redraw(); },
  'adj-dir': d => { top().f.dir = Number(d.v); redraw(); },
  'adj-acc': d => { const s2 = top(); s2.f.acc = d.id; s2.f.cur = acc(d.id).cur; redraw(); },
  'adj-delete': () => top().remove(),
  'banner-x': d => {
    const h = db.settings.hidden = db.settings.hidden || {};
    h[d.k] = today();
    Object.keys(h).forEach(k => { if (h[k] < addDays(today(), -120)) delete h[k]; });
    save(); render();
  },
  'pay-bill': d => { const b = db.bills.find(x => x.id === d.id); if (b) payBillSheet(b); },
  'pay-card': d => {
    const card = acc(d.id); if (!card) return;
    const owed = Math.max(0, -balances()[card.id]);
    const from = db.accounts.filter(a => a.cur === card.cur && a.type === 'bank').sort((a, b) => a.order - b.order)[0]
      || db.accounts.find(a => a.cur === card.cur && a.id !== card.id) || db.accounts.find(a => a.id !== card.id);
    if (!from) { toast('Add a bank account first'); return; }
    txSheet(null, { mode: 'transfer', cur: from.cur, acc: from.id, to: card.id, amt: owed > 0.004 ? (card.cur === 'GBP' ? owed.toFixed(2) : plain(owed)) : '', note: 'Credit card payment', title: 'Pay ' + card.name });
  },
  'stats-cat': d => go('cat-tx', { k: d.k, c: d.c || '' }),
  'cat-tx-mode': d => { const c = current(); c.c = d.c || ''; render(); },
  'home-cat': d => { ui.statsCur = db.settings.home; ui.statsPeriod = 'month'; ui.statsOffset = 0; go('cat-tx', { k: d.k, c: '' }); },
  'bill-form': d => billSheet(d.id ? db.bills.find(b => b.id === d.id) : null),
  'bill-auto': d => {
    const b = db.bills.find(x => x.id === d.id); if (!b) return;
    b.auto = !b.auto; if (b.auto && (!b.last || b.last < addDays(today(), -2))) b.last = addDays(today(), -2);
    save(); render();
  },
  'cat-kind': d => { ui.catKind = d.v; render(); },
  'cat-form': d => d.id ? catSheet(cat(d.id)) : catSheet(null, { kind: ui.catKind, travel: d.g === '1' }),
  'tx-cur': d => { ui.txCur = d.v || null; render(); },
  'add-tx': () => txSheet(null),
  'edit-tx': d => { const t = db.txns.find(x => x.id === d.id); if (!t) return;
    if (isSend(t)) { sendEditSheet(t); return; }
    if (t.tid && t.kind === 'transferIn') { const out = db.txns.find(x => x.tid === t.tid && x !== t); if (out && isSend(out)) { sendEditSheet(out); return; } }
    if (isGoalTx(t)) { const g = goalOf(t); if (g) go('goal', { id: g.id }); else confirmBox('Delete this entry?', 'Its goal was deleted.', 'Delete', () => { deleteTx(t); closeSheet(); }); return; }
    if (isAdjust(t)) { adjustSheet(t); return; }
    if (isTransfer(t)) { confirmBox('Delete this transfer?', 'Transfers can\'t be edited. Deleting removes both sides (money out and money in).', 'Delete transfer', () => { deleteTx(t); closeSheet(); }); } else txSheet(t); },
  'account-form': d => accountSheet(d.id ? acc(d.id) : null),
  'conv-swap': () => { ui.conv.gbpFirst = !ui.conv.gbpFirst; render(); },
  'conv-quick': d => { ui.conv.amt = d.v; render(); },
  'rate-refresh': () => refreshRate(true),
  'send-acc': d => { ui.send[d.f] = d.id; render(); },
  'send-cat': d => { ui.send.cat = d.id; render(); },
  'tf-sendcat': d => { top().f.sendCat = d.id; redraw(); },
  'se-acc': d => { const s2 = top(); s2.f[d.f] = d.id; redraw(); },
  'se-cat': d => { top().f.cat = d.id; redraw(); },
  'se-delete': () => top().remove(),
  'send-save': () => {
    const f = ui.send, from = acc(f.from), to = acc(f.to);
    const sent = parseNum(f.sent), fee = parseNum(f.fee), recv = parseNum(f.recv);
    if (!from || !to || !(sent > 0) || !(recv > 0)) return;
    recordSend(from, to, sent, fee, recv, f.date || today(), f.note || '', f.cat);
    db.settings.sendCat = f.cat; save();
    Object.assign(f, { sent: '', fee: '', recv: '', note: '' });
    render(); toast('Saved: ' + money(sent + fee, 'GBP') + ' spent, ' + money(recv, 'INR') + ' added in India');
    setTimeout(() => checkBudgets(f.cat, 'GBP', sent + fee), 2600);
  },
  backup: () => backup(),
  restore: () => { const i = $('#restore-file'); i.value = ''; i.click(); },
  'export-csv': () => exportCSV(),
  erase: () => confirmBox('Erase everything?', 'All accounts, transactions, budgets and bills on this phone will be deleted. Make a backup first if you might want them back.', 'Erase all data', () => {
    db = seed(); save(); sheetStack = []; $('#sheet-root').hidden = true; document.body.style.overflow = ''; setTab('home'); toast('All data erased');
  }),

  // sheets
  'sheet-close': () => closeSheet(),
  'sheet-save': () => { const s = top(); if (s && s.save) s.save(); },
  'confirm-ok': () => { const s = top(); const fn = s && s.ok; sheetStack.pop(); if (fn) fn(); else closeSheet(); if (sheetStack.length) drawSheet(); },
  'tf-mode': d => { const s = top(); s.f.mode = d.v; s.f.cat = null; s.f.travel = false; s.fix(); redraw(); },
  'tf-cur': d => { const s = top(); s.f.cur = d.v; s.fix(); redraw(); },
  'tf-cat': d => { const s = top(); s.f.cat = d.id; if (!d.keep) s.f.travel = false; redraw(); },
  'tf-travel': () => {
    const s = top(); s.f.travel = true;
    const c = cat(s.f.cat);
    if (!c || !c.group) { const m = db.cats.filter(x => x.group === TRAVEL && scopeOK(x, s.f.cur)).sort((a, b) => a.order - b.order)[0]; s.f.cat = m ? m.id : null; }
    redraw();
  },
  'tf-acc': d => { const s = top(); s.f.acc = d.id; s.fix(); redraw(); },
  'tf-to': d => { const s = top(); s.f.to = d.id; redraw(); },
  'tf-full': d => { const s = top(); s.f.amt = d.v; redraw(); },
  'pb-date': d => { top().f.date = d.v; redraw(); },
  'pb-acc': d => { top().f.acc = d.id; redraw(); },
  'bl-off': d => { top().f.off = Number(d.v); redraw(); },
  'tf-newcat': () => { const s = top(); catSheet(null, { kind: s.f.mode === 'income' ? 'income' : 'expense' }); },
  'tf-delete': () => {
    const s = top(); const t = db.txns.find(x => x.id === s.f.id);
    confirmBox('Delete this transaction?', 'This can\'t be undone.', 'Delete', () => { if (t) deleteTx(t); sheetStack = []; $('#sheet-root').hidden = true; document.body.style.overflow = ''; render(); toast('Deleted'); });
  },
  'af-cur': d => { top().f.cur = d.v; redraw(); },
  'af-type': d => { top().f.type = d.v; redraw(); },
  'af-delete': () => top().remove(),
  'bf-remove': () => top().remove(),
  'bl-cur': d => { const s = top(); s.f.cur = d.v; s.fix(); redraw(); },
  'bl-auto': () => { const s = top(); s.f.auto = !s.f.auto; redraw(); },
  'bl-delete': () => top().remove(),
  'cf-kind': d => { top().f.kind = d.v; redraw(); },
  'cf-icon': d => { top().f.icon = d.v; redraw(); },
  'cf-color': d => { top().f.color = d.v; redraw(); },
  'cf-travel': d => { const f = top().f; f.travel = d.v === '1'; if (f.travel) f.kind = 'expense'; redraw(); },
  'cf-scope': d => { top().f.scope = d.v; redraw(); },
  'cf-delete': () => top().remove()
};

// ---------- swipe left on a transaction ----------
let sw = null, swipeBlock = 0;
const closeSwipes = except => document.querySelectorAll('.swipe.open').forEach(x => { if (x !== except) x.classList.remove('open'); });
document.addEventListener('touchstart', e => {
  const front = e.target.closest('.swipe-front');
  closeSwipes(front && front.parentElement);
  if (!front) { sw = null; return; }
  const row = front.parentElement, w = row.querySelector('.swipe-acts').offsetWidth;
  sw = { front, row, w, x: e.touches[0].clientX, y: e.touches[0].clientY, base: row.classList.contains('open') ? -w : 0, lock: null, dx: 0 };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!sw) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (!sw.lock) { if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) sw.lock = 'h'; else if (Math.abs(dy) > 8) sw.lock = 'v'; }
  if (sw.lock !== 'h') return;
  e.preventDefault();
  sw.dx = dx;
  const x = Math.max(-sw.w - 20, Math.min(0, sw.base + dx));
  sw.front.style.transition = 'none';
  sw.front.style.transform = 'translateX(' + x + 'px)';
}, { passive: false });
document.addEventListener('touchend', () => {
  if (!sw) return;
  if (sw.lock === 'h') {
    const open = sw.base + sw.dx < -sw.w / 2;
    sw.front.style.transition = ''; sw.front.style.transform = '';
    sw.row.classList.toggle('open', open);
    swipeBlock = Date.now();
  }
  sw = null;
});

// calculator keys keep the keyboard open: act on pointerdown and stop focus moving
const calcBtn = e => e.target.closest && e.target.closest('.calc button');
document.addEventListener('pointerdown', e => { const b = calcBtn(e); if (!b) return; e.preventDefault(); calcKey(b.dataset.calc); });
document.addEventListener('touchstart', e => { if (calcBtn(e)) e.preventDefault(); }, { passive: false });
document.addEventListener('mousedown', e => { if (calcBtn(e)) e.preventDefault(); });

document.addEventListener('click', e => {
  if (calcBtn(e)) { e.preventDefault(); return; }
  if (Date.now() - swipeBlock < 350) { e.preventDefault(); return; }
  const front = e.target.closest('.swipe-front');
  if (front && front.parentElement.classList.contains('open')) { front.parentElement.classList.remove('open'); e.preventDefault(); return; }
  if (!e.target.closest('.swipe')) closeSwipes();
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.a];
  if (!fn) return;
  e.preventDefault();
  fn(el.dataset, el, e);
});

// text inputs update state without re-rendering (keeps the keyboard open)
const INPUTS = {
  'tf-amt': v => { top().f.amt = v; updateCalc(); updateTfRate(); updateAdjEffect(); const b = $('#sheet .save'); if (b && top().valid) b.disabled = !top().valid(); },
  'se-sent': v => { top().f.sent = v; updateSeRate(); },
  'se-fee': v => { top().f.fee = v; updateSeRate(); },
  'se-recv': v => { top().f.recv = v; updateSeRate(); },
  'se-date': v => { if (v) top().f.date = v; },
  'se-note': v => { top().f.note = v; },
  'adj-date': v => { if (v) top().f.date = v; },
  'adj-note': v => { top().f.note = v; },
  'tf-recv': v => { top().f.recv = v; updateTfRate(); },
  'tf-note': v => { top().f.note = v; updateHabit(); },
  'tf-date': v => { if (v) top().f.date = v; },
  'af-name': v => { top().f.name = v; $('#sheet .save').disabled = !top().valid(); },
  'af-start': v => { top().f.start = v; updateAfDiff(); },
  'af-limit': v => { top().f.limit = v; },
  'af-due': v => { top().f.due = Number(v); },
  'pb-date': v => { if (v) { top().f.date = v; document.querySelectorAll('[data-a=pb-date]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); } },
  'pb-amt': v => { top().f.amt = v; $('#sheet .save').disabled = !top().valid(); },
  'bf-v': v => { top().f.v = v; $('#sheet .save').disabled = !top().valid(); },
  'bl-name': v => { top().f.name = v; $('#sheet .save').disabled = !top().valid(); },
  'bl-amt': v => { top().f.amt = v; $('#sheet .save').disabled = !top().valid(); },
  'bl-day': v => { top().f.day = Number(v); redraw(); },
  'bl-acc': v => { top().f.acc = v; },
  'bl-cat': v => { top().f.cat = v || null; },
  'cf-name': v => { const s = top(); s.f.name = v; $('#sheet .save').disabled = !s.valid(); const d = $('#cf-dup'); if (d) d.hidden = !s.dup(); },
  'conv-amt': v => { ui.conv.amt = v; updateConv(); },
  'conv-rate': v => { const r = parseNum(v); if (r > 0) { db.settings.rate = r; db.settings.rateManual = true; db.settings.rateTime = Date.now(); save(); updateConv(); const st = $('#rate-status'); if (st) st.textContent = 'Your rate'; } },
  'send-sent': v => { ui.send.sent = v; updateSend(); },
  'send-fee': v => { ui.send.fee = v; updateSend(); },
  'send-recv': v => { ui.send.recv = v; updateSend(); },
  'send-date': v => { if (v) ui.send.date = v; },
  'send-note': v => { ui.send.note = v; },
  'gl-name': v => { top().f.name = v; $('#sheet .save').disabled = !top().valid(); },
  'gl-target': v => { top().f.target = v; $('#sheet .save').disabled = !top().valid(); },
  'gl-saved': v => { top().f.initial = v; },
  'gl-by': v => { top().f.by = v; },
  'gm-amt': v => { top().f.amt = v; $('#sheet .save').disabled = !top().valid(); },
  'gm-date': v => { if (v) { top().f.date = v; $('#sheet .save').disabled = !top().valid(); } },
  'gm-note': v => { top().f.note = v; },
  'txf-from': v => { ui.txf.from = v; drawTxList(); hydrateIcons($('#tx-list')); },
  'txf-to': v => { ui.txf.to = v; drawTxList(); hydrateIcons($('#tx-list')); },
  'txf-cat': v => { ui.txf.cat = v; render(); },
  'txf-acc': v => { ui.txf.acc = v; render(); },
  'txf-type': v => { ui.txf.type = v; render(); },
  'tx-search': v => { ui.txSearch = v; drawTxList(); hydrateIcons($('#tx-list')); }
};
function onInput(e) {
  const fn = INPUTS[e.target.id];
  if (fn) fn(e.target.value);
}
document.addEventListener('input', onInput);
document.addEventListener('change', e => {
  if (e.target.tagName === 'SELECT' || e.target.type === 'date') onInput(e);
  if (e.target.id === 'tf-note') {
    const s2 = top();
    if (s2 && s2.f && !s2.f.cat && s2.f.mode !== 'transfer') { const h = habitFor(s2.f.note, s2.f.mode, s2.f.cur); if (h && cat(h.cat)) { s2.f.cat = h.cat; s2.f.travel = !!cat(h.cat).group; if (acc(h.acc) && acc(h.acc).cur === s2.f.cur) s2.f.acc = h.acc; redraw(); } }
  }
  if (e.target.id === 'set-payday') { db.settings.payday = Number(e.target.value) || 0; save(); render(); toast(db.settings.payday ? 'Payday set to the ' + ordinal(db.settings.payday) : 'Using calendar months'); }
});
document.addEventListener('input', e => { const id = e.target.dataset && e.target.dataset.bc; if (!id) return; const s2 = top(); if (s2 && s2.f) s2.f[id] = e.target.value; });
$('#restore-file').addEventListener('change', e => { const file = e.target.files && e.target.files[0]; if (file) restoreFromFile(file); });

function updateConv() {
  const s = db.settings, c = ui.conv, rate = s.rate;
  const amt = parseNum(c.amt), to = c.gbpFirst ? 'INR' : 'GBP';
  const res = $('#conv-res');
  if (res) res.textContent = rate > 0 ? money(c.gbpFirst ? amt * rate : amt / rate, to) : '—';
  const bal = balances();
  const inr = db.accounts.filter(a => a.cur === 'INR').reduce((x, a) => x + bal[a.id], 0);
  const gbp = db.accounts.filter(a => a.cur === 'GBP').reduce((x, a) => x + bal[a.id], 0);
  const wi = $('#worth-inr'), wg = $('#worth-gbp');
  if (wi && rate > 0) { wi.textContent = money(inr + gbp * rate, 'INR'); wg.textContent = money((inr + gbp * rate) / rate, 'GBP'); }
}

document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetStack.length) closeSheet(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { const n = postDueBills(); if (n && !sheetStack.length) render(); setTimeout(maybeAskBackup, 800); }
});

// ---------- start ----------
hydrateIcons(document);
postDueBills();
render();
setTimeout(maybeAskBackup, 1200);
refreshRate(false);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.__wallet = { get db() { return db; }, render, ACTIONS, nav: () => nav, sheets: () => sheetStack, postDueBills };
})();
