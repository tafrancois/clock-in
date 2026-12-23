/* =========================================================
   Clock It 💸 — timer + invoices + notes for IF work
   All data lives in localStorage on this device.
   ========================================================= */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const STORE_KEY = 'clockit-v1';

const DEFAULT_SETTINGS = {
  rate: 150,
  weekStart: 0, // 0 = Sunday, 1 = Monday
  apiKey: '',
  model: 'gemini-flash-latest',
  glossary:
    "Isabella Nelson (Bella, the participant); Zarinah Francois (Bella's mother and legal representative); " +
    "RCEB (Regional Center of the East Bay); Mains'l (the FMS); SDP (Self-Determination Program); IPP; " +
    "IF (Independent Facilitator); LVN; IHSS; WPCS; spending plan; budget revision; Indeed; Hirevire; " +
    "George Mark Children's Home; Victoria Xiloj (RCEB case manager); Jenifer Castañeda; Kim Limato; " +
    "Danae Romero; Linda Musa (Mains'l); Ricki Millett; Rose; Ajha",
  vendorName: 'Talaya Francois',
  vendorTitle: 'Independent Facilitator',
  vendorEmail: 'talaya102@gmail.com',
  vendorPhone: '(510) 712-5197',
  fmsName: "Mains'l California",
  fmsEmail: 'cafmspayments@mainsl.com',
  participantName: 'Isabella Nelson',
  participantUCI: '8091331',
  participantRC: 'Regional Center of the East Bay',
  serviceCode: '340 – Independent Facilitator',
  approverName: 'Zarinah Francois',
  approverTitle: 'legal representative of Isabella Nelson',
  invoicePrefix: 'IF-2026-',
  nextInvoiceNum: 10,
};

/* ---------------- state ---------------- */
let S = migrate(loadState());
function migrate(st) {
  // Fix sessions saved as a full 24 hours by the old same-minute bug (start and end on the same clock minute)
  st.entries.forEach((e) => {
    const a = new Date(e.start), b = new Date(e.end);
    const mins = Math.floor(b / 60000) - Math.floor(a / 60000);
    if (mins >= 1440 && mins % 1440 === 0 && a.getHours() === b.getHours() && a.getMinutes() === b.getMinutes()) e.end = e.start;
  });
  // v1 invoices stored only entryIds; give them frozen line items
  st.invoices = st.invoices.map((v) => {
    if (v.items) return v;
    const es = st.entries.filter((e) => (v.entryIds || []).includes(e.id)).sort((a, b) => new Date(a.start) - new Date(b.start));
    const r = Number(st.settings.rate) || 150;
    const items = es.map((e) => {
      const mn = Math.max(0, Math.floor(new Date(e.end) / 60000) - Math.floor(new Date(e.start) / 60000));
      const sd = new Date(e.start), ed = new Date(e.end), p2 = (n) => String(n).padStart(2, '0');
      return { day: `${sd.getFullYear()}-${p2(sd.getMonth() + 1)}-${p2(sd.getDate())}`, startTime: `${p2(sd.getHours())}:${p2(sd.getMinutes())}`, endTime: `${p2(ed.getHours())}:${p2(ed.getMinutes())}`, minutes: mn, desc: e.desc || e.raw || '', amount: Math.round(mn * r / 60 * 100) / 100 };
    });
    return { id: v.id || Math.random().toString(36).slice(2), no: v.no, date: v.date, start: v.start, end: v.end, rate: r, items, minutes: v.minutes, amount: v.amount, source: 'app', savedAt: new Date().toISOString() };
  });
  return st;
}
function loadState() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY));
    if (d) {
      return {
        settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) },
        entries: d.entries || [],
        notes: d.notes || [],
        invoices: d.invoices || [],
        running: d.running || null,
      };
    }
  } catch (e) { console.warn(e); }
  return { settings: { ...DEFAULT_SETTINGS }, entries: [], notes: [], invoices: [], running: null };
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  catch (e) { toast('Could not save! Storage full?', true); }
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------------- formatting ---------------- */
const pad = (n, w = 2) => String(n).padStart(w, '0');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function money(n) {
  return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function hm(min) { return `${Math.floor(min / 60)}:${pad(min % 60)}`; }
function hmWords(min) {
  const h = Math.floor(min / 60), m = min % 60, parts = [];
  if (h) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m || !h) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  return parts.join(' ');
}
function fmtTime(d) {
  d = new Date(d);
  let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${pad(d.getMinutes())} ${ap}`;
}
function fmtDate(d) { d = new Date(d); return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`; }
function fmtLongDate(d) { d = new Date(d); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; }
function isoDay(d) { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseDay(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function sameDay(a, b) { return isoDay(a) === isoDay(b); }
function hhmm(d) { d = new Date(d); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

/* Billing is prorated to the minute, using the clock minutes shown on the invoice. */
function minutesBetween(start, end) {
  return Math.max(0, Math.floor(new Date(end).getTime() / 60000) - Math.floor(new Date(start).getTime() / 60000));
}
const rate = () => Number(S.settings.rate) || 0;
const pay = (min) => Math.round(min * rate() / 60 * 100) / 100;
/* Worked stretches of a session: start→end with any breaks cut out. Billing sums each stretch to the minute. */
function segmentsOf(e, endAt) {
  const end = new Date(endAt || e.end), start = new Date(e.start);
  const brs = (e.breaks || []).filter((b) => b.start && b.end).map((b) => [new Date(b.start), new Date(b.end)]).sort((a, b) => a[0] - b[0]);
  const segs = []; let cur = start;
  for (const [bs, be] of brs) {
    if (be <= cur || bs >= end) continue;
    if (bs > cur) segs.push([cur, bs]);
    if (be > cur) cur = be;
  }
  if (end > cur) segs.push([cur, end]);
  return segs.length ? segs : [[start, start]];
}
const segMin = (segs) => segs.reduce((a, [x, y]) => a + minutesBetween(x, y), 0);
const entryMin = (e) => (e.breaks?.length ? segMin(segmentsOf(e)) : minutesBetween(e.start, e.end));
const breakMin = (e) => Math.max(0, minutesBetween(e.start, e.end) - entryMin(e));
const runningEnd = () => (S.running?.pausedAt ? new Date(S.running.pausedAt) : new Date());
const runningMin = () => (S.running ? segMin(segmentsOf(S.running, runningEnd())) : 0);
// a pause that starts and ends on the same clock minute changes nothing on the invoice, so drop it
const cleanBreaks = (brs) => (brs || []).filter((b) => b.start && b.end && Math.floor(new Date(b.end) / 60000) > Math.floor(new Date(b.start) / 60000));

function periodLabel(startDay, endDay) {
  const a = parseDay(startDay), b = parseDay(endDay);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return a.getDate() === b.getDate()
      ? `${MONTHS[a.getMonth()]} ${a.getDate()}, ${a.getFullYear()}`
      : `${MONTHS[a.getMonth()]} ${a.getDate()}–${b.getDate()}, ${a.getFullYear()}`;
  }
  if (a.getFullYear() === b.getFullYear()) return `${MONTHS[a.getMonth()]} ${a.getDate()} – ${MONTHS[b.getMonth()]} ${b.getDate()}, ${a.getFullYear()}`;
  return `${fmtLongDate(a)} – ${fmtLongDate(b)}`;
}
/* Weekly pay period containing `date` (week starts on the day picked in Settings). */
function weekOf(date) {
  const d = new Date(date); d.setHours(0, 0, 0, 0);
  const ws = Number(S.settings.weekStart) || 0;
  const start = new Date(d); start.setDate(d.getDate() - ((d.getDay() - ws + 7) % 7));
  const end = new Date(start); end.setDate(start.getDate() + 6);
  return { start: isoDay(start), end: isoDay(end) };
}
function halfMonth(date) {
  const d = new Date(date), y = d.getFullYear(), m = d.getMonth();
  const last = new Date(y, m + 1, 0).getDate();
  return d.getDate() <= 15
    ? { start: isoDay(new Date(y, m, 1)), end: isoDay(new Date(y, m, 15)) }
    : { start: isoDay(new Date(y, m, 16)), end: isoDay(new Date(y, m, last)) };
}
function entriesIn(startDay, endDay) {
  return S.entries
    .filter((e) => { const d = isoDay(e.start); return d >= startDay && d <= endDay; })
    .sort((a, b) => new Date(a.start) - new Date(b.start));
}

/* ---------------- motivational messages ---------------- */
const MSG_START = [
  "LET'S GET THIS BREAD 🍞", "Clock's ticking, money's stacking 💸", "Main character energy: ACTIVATED ✨",
  "Bella's lucky to have you. Go go go! 💜", "Okay CEO, let's work 💼", "The bag is being secured 💰",
];
const MSG_DONE = [
  "Clocked out like a legend.", "Another one in the books!", "That's money in the bank, babe.",
  "You did the thing! 🎉", "Work: done. Vibes: immaculate.", "Look at you being responsible and stuff!",
];
const MSG_HOUR = [
  "ONE WHOLE HOUR!!! You're unstoppable 🔥", "60 minutes of pure competence. Iconic. 👑",
  "An hour in and still slaying. The paperwork fears you. 📄😱", "HOUR ONE: COMPLETE. You're crushing it!! 💪",
  "That's an hour of making Bella's life better. Proud of you 💜", "Hydrate, stretch, and keep being amazing 💧✨",
];
const MSG_FOUR = [
  "FOUR HOURS?!?! ABSOLUTE POWERHOUSE. RCEB COULD NEVER. 🚀🔥👑",
  "4 HOURS OF FOCUS. YOU ARE THE MOMENT. YOU ARE THE BLUEPRINT. 🌟💎",
  "FOUR HOURS DEEP AND STILL STANDING?! LEGENDARY. GENERATIONAL. HISTORIC. 🏆",
  "THE DEDICATION!!! THE STAMINA!!! THE INVOICE IS GONNA BE BEAUTIFUL!!! 💸💸💸",
  "4+ HOURS. YOU'RE NOT JUST WORKING, YOU'RE CHANGING LIVES. GO OFF!!! 🔥💜",
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* ---------------- toast + confetti ---------------- */
function toast(msg, err = false, ms = 2800) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  $('#toast-root').appendChild(t);
  setTimeout(() => t.remove(), ms);
}

const confetti = (() => {
  const cv = $('#confetti'), ctx = cv.getContext('2d');
  const COLORS = ['#1c4f8f', '#2d6cc0', '#5b9be6', '#a9c8f0', '#0b2545', '#e8c766', '#ffffff'];
  let parts = [], raf = null;
  function resize() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
  addEventListener('resize', resize); resize();
  function burst(n = 180, power = 1) {
    const W = cv.width, H = cv.height, dpr = devicePixelRatio;
    for (let i = 0; i < n; i++) {
      const fromLeft = i % 2 === 0;
      parts.push({
        x: fromLeft ? -10 : W + 10, y: H * (0.55 + Math.random() * 0.3),
        vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 12) * dpr * power,
        vy: -(10 + Math.random() * 16) * dpr * power,
        w: (6 + Math.random() * 8) * dpr, h: (8 + Math.random() * 10) * dpr,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
        c: COLORS[Math.floor(Math.random() * COLORS.length)],
        shape: Math.random() < 0.25 ? 'circle' : 'rect', life: 0,
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function rain(n = 150) {
    const W = cv.width, dpr = devicePixelRatio;
    for (let i = 0; i < n; i++) {
      parts.push({
        x: Math.random() * W, y: -Math.random() * cv.height * 0.6, vx: (Math.random() - 0.5) * 4 * dpr, vy: (2 + Math.random() * 4) * dpr,
        w: (6 + Math.random() * 8) * dpr, h: (8 + Math.random() * 10) * dpr, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        c: COLORS[Math.floor(Math.random() * COLORS.length)], shape: Math.random() < 0.3 ? 'circle' : 'rect', life: 0,
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    const dpr = devicePixelRatio;
    parts.forEach((p) => {
      p.life++; p.vy += 0.35 * dpr; p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx + Math.sin(p.life / 10) * dpr; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 7); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.life / 8)));
      ctx.restore();
    });
    parts = parts.filter((p) => p.y < cv.height + 40 && p.life < 600);
    raf = parts.length ? requestAnimationFrame(tick) : (ctx.clearRect(0, 0, cv.width, cv.height), null);
  }
  return { burst, rain };
})();

/* ---------------- tabs ---------------- */
let currentTab = 'clock';
function showTab(name) {
  currentTab = name;
  $$('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + name));
  $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  if (name === 'invoices') renderInvoices();
  if (name === 'notes') renderNotes();
  if (name === 'settings') renderSettings();
  if (name === 'clock') renderClock();
  scrollTo({ top: 0 });
}
$$('.tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

/* =========================================================
   CLOCK TAB
   ========================================================= */
let lastHeroCents = null;

function renderHero() {
  const now = new Date();
  let todayMin = S.entries.filter((e) => sameDay(e.start, now)).reduce((s, e) => s + entryMin(e), 0);
  if (S.running && sameDay(S.running.start, now)) todayMin += runningMin();
  const amt = pay(todayMin);
  const el = $('#hero-money');
  const cents = Math.round(amt * 100);
  el.textContent = money(amt);
  if (lastHeroCents !== null && cents > lastHeroCents) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  lastHeroCents = cents;
  $('#hero-hours').textContent = `${hm(todayMin)} today`;

  const p = weekOf(now);
  let periodMin = entriesIn(p.start, p.end).reduce((s, e) => s + entryMin(e), 0) + runningMin();
  $('#hero-period').textContent = `${money(pay(periodMin))} this week`;
}

function renderClockCard() {
  const card = $('#clock-card');
  if (S.running) {
    const paused = !!S.running.pausedAt;
    const brk = minutesBetween(S.running.start, runningEnd()) - runningMin();
    card.classList.add('running');
    card.classList.toggle('paused', paused);
    card.innerHTML = `
      <div class="sticker ${paused ? 'yellow' : 'pink'}">${paused ? 'Paused' : 'On the Clock'}</div>
      <div class="timer" id="timer">00:00:00</div>
      <div class="since">Started at ${fmtTime(S.running.start)}${paused ? ` · paused at ${fmtTime(S.running.pausedAt)}` : ''}${brk > 0 ? ` · ${hm(brk)} on break` : ''} · <span id="run-money">${money(pay(runningMin()))}</span> so far</div>
      <div class="clock-btns">
        ${paused ? `<button class="big-btn" id="btn-resume">Resume</button>` : `<button class="big-btn pause" id="btn-pause">Pause</button>`}
        <button class="big-btn stop" id="btn-stop">Clock Out</button>
      </div>
      <label style="text-align:left;margin-top:18px">What are you working on? (scribble anything; you can fix it later)
        <textarea id="run-notes" rows="3" placeholder="call w rose abt 331 budget thing, fixed spending plan, emailed mom…">${esc(S.running.raw)}</textarea>
      </label>`;
    $('#btn-stop').onclick = clockOut;
    if (paused) $('#btn-resume').onclick = resumeClock; else $('#btn-pause').onclick = pauseClock;
    $('#run-notes').oninput = (e) => { S.running.raw = e.target.value; save(); };
    updateTimer();
  } else {
    card.classList.remove('running', 'paused');
    card.innerHTML = `
      <button class="big-btn" id="btn-start">Clock In</button>
      <p class="hint">Rate: ${money(rate())}/hr · prorated to the minute</p>`;
    $('#btn-start').onclick = clockIn;
  }
}

function updateTimer() {
  if (!S.running) return;
  const endMs = runningEnd().getTime();
  const breakMs = (S.running.breaks || []).reduce((a, b) => a + Math.max(0, new Date(b.end) - new Date(b.start)), 0);
  const secs = Math.max(0, Math.floor((endMs - new Date(S.running.start).getTime() - breakMs) / 1000));
  const t = $('#timer');
  if (t) t.textContent = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
  const rm = $('#run-money');
  if (rm) rm.textContent = money(pay(runningMin()));
  document.title = `${S.running.pausedAt ? 'Paused · ' : ''}${hm(runningMin())} · Clock It`;
  checkMilestones();
}

function showMotivation(text, mega = false) {
  const m = $('#motivation');
  m.textContent = text;
  m.className = 'motivation' + (mega ? ' mega' : '');
}
function checkMilestones() {
  const min = runningMin();
  if (min >= 240 && !S.running.m4) {
    S.running.m4 = true; S.running.m1 = true; save();
    showMotivation(pick(MSG_FOUR), true);
    confetti.rain(220); setTimeout(() => confetti.burst(160, 1.1), 400);
    notify('4 HOURS!!! 🚀', pick(MSG_FOUR));
  } else if (min >= 60 && !S.running.m1) {
    S.running.m1 = true; save();
    showMotivation(pick(MSG_HOUR));
    confetti.burst(80, 0.8);
    notify('One hour down! 🔥', pick(MSG_HOUR));
  } else if (S.running && $('#motivation').classList.contains('hidden')) {
    // restore the banner after a reload
    if (S.running.m4) showMotivation(pick(MSG_FOUR), true);
    else if (S.running.m1) showMotivation(pick(MSG_HOUR));
  }
}
function notify(title, body) {
  if (document.visibilityState === 'visible') return;
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body, icon: 'icons/icon-192.png' })).catch(() => {});
  }
}

function clockIn() {
  S.running = { start: new Date().toISOString(), raw: '', m1: false, m4: false, breaks: [], pausedAt: null };
  save();
  $('#motivation').className = 'motivation hidden';
  toast(pick(MSG_START));
  confetti.burst(40, 0.6);
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  renderClock();
}

function pauseClock() {
  S.running.pausedAt = new Date().toISOString();
  save(); renderClock();
  toast('Paused ⏸️ Take your break, the clock is stopped.');
}
function resumeClock() {
  S.running.breaks = cleanBreaks([...(S.running.breaks || []), { start: S.running.pausedAt, end: new Date().toISOString() }]);
  S.running.pausedAt = null;
  save(); renderClock();
  toast('Back on the clock ▶️ Let\'s go!');
}

function clockOut() {
  // clocking out while paused ends the session when the pause began
  const end = runningEnd();
  const breaks = cleanBreaks(S.running.breaks);
  const min = segMin(segmentsOf({ start: S.running.start, breaks }, end));
  if (min < 1 && !confirm("That's under a minute, so $0. Clock out anyway?")) return;
  const entry = { id: uid(), start: S.running.start, end: end.toISOString(), raw: S.running.raw || '', desc: '', invoiceNo: null };
  if (breaks.length) entry.breaks = breaks;
  S.entries.push(entry);
  S.running = null;
  save();
  document.title = 'Clock It';
  $('#motivation').className = 'motivation hidden';
  renderClock();
  // CONFETTI!!!
  confetti.burst(min >= 240 ? 360 : min >= 60 ? 260 : 180, min >= 240 ? 1.2 : 1);
  if (min >= 240) { setTimeout(() => confetti.rain(250), 500); setTimeout(() => confetti.burst(200, 1.1), 1200); }
  else if (min >= 60) setTimeout(() => confetti.rain(120), 450);
  const msg = min >= 240 ? pick(MSG_FOUR) : min >= 60 ? pick(MSG_HOUR) : pick(MSG_DONE);
  openEntryModal(entry.id, { celebrate: true, msg });
}

function entryRow(e, opts = {}) {
  const min = entryMin(e);
  const d = new Date(e.start);
  const today = sameDay(d, new Date());
  const tags = [];
  if (!e.desc && !e.invoiceNo) tags.push(`<span class="tag warn">needs polish</span>`);
  if (e.invoiceNo) tags.push(`<span class="tag inv">${esc(e.invoiceNo)}</span>`);
  if (e.source === 'import') tags.push(`<span class="tag yellow">imported</span>`);
  if (e.approxTime) tags.push(`<span class="tag warn">time estimated</span>`);
  if (e.breaks?.length) tags.push(`<span class="tag inv">${hm(breakMin(e))} break</span>`);
  const text = e.desc ? esc(e.desc) : e.raw ? `<span class="raw">“${esc(e.raw)}”</span>` : `<span class="raw">No notes yet. Tap to add.</span>`;
  return `<div class="entry" data-id="${e.id}">
    <div class="when"><b>${today ? 'Today' : fmtDate(d).slice(0, 5)}</b>${fmtTime(e.start)}<br>${fmtTime(e.end)}</div>
    <div class="what">${text}<div>${tags.join('')}</div></div>
    <div class="money">${money(pay(min))}<small>${hm(min)}</small></div>
  </div>`;
}
function bindEntryRows(root) { $$('.entry', root).forEach((r) => (r.onclick = () => openEntryModal(r.dataset.id))); }

let showAllLog = false;
function renderRecent() {
  const all = [...S.entries].sort((a, b) => new Date(b.start) - new Date(a.start));
  const list = showAllLog ? all : all.slice(0, 12);
  const more = $('#btn-more');
  more.classList.toggle('hidden', all.length <= 12);
  more.textContent = showAllLog ? 'Show fewer' : `Show all ${all.length} sessions`;
  more.onclick = () => { showAllLog = !showAllLog; renderRecent(); };
  const root = $('#recent-list');
  root.innerHTML = list.length ? list.map((e) => entryRow(e)).join('') : `<div class="empty">No sessions yet. Press Clock In to start.</div>`;
  bindEntryRows(root);
}

function renderReminders() {
  const today = isoDay(new Date());
  const due = S.notes.filter((n) => n.remind && n.remind <= today && !n.done);
  const strip = $('#reminder-strip');
  if (!due.length) { strip.innerHTML = ''; return; }
  strip.innerHTML = `<div class="reminder-strip"><b>Reminders</b><ul>${due
    .map((n) => `<li data-id="${n.id}">${esc(n.text.split('\n')[0].slice(0, 90))}${n.remind < today ? ' <span class="tag warn">overdue</span>' : ''}</li>`)
    .join('')}</ul></div>`;
  $$('li', strip).forEach((li) => (li.onclick = () => showTab('notes')));
}

function renderClock() {
  renderHero(); renderClockCard(); renderRecent(); renderReminders(); updateBadge();
}
$('#btn-add-manual').onclick = () => openEntryModal(null);

/* ---------------- entry modal (edit / add / clock-out celebration) ---------------- */
function openModal(html) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal">${html}</div></div>`;
  const bd = $('.modal-backdrop', root);
  bd.addEventListener('click', (e) => { if (e.target === bd) closeModal(); });
  return $('.modal', root);
}
function closeModal() { $('#modal-root').innerHTML = ''; }

function openEntryModal(id, opts = {}) {
  const isNew = !id;
  const now = new Date();
  const e = isNew
    ? { id: uid(), start: new Date(now.getTime() - 3600000).toISOString(), end: now.toISOString(), raw: '', desc: '', invoiceNo: null }
    : { ...S.entries.find((x) => x.id === id) };
  if (!e.start) return;
  const min = entryMin(e);
  const head = opts.celebrate
    ? `<h2 class="celebrate-title">Clocked Out!</h2>
       <div class="celebrate-stats">${hm(min)} worked = <span style="color:var(--lime)">${money(pay(min))}</span></div>
       <div class="celebrate-msg">${esc(opts.msg || '')}</div>`
    : `<h2>${isNew ? 'Add time manually' : 'Edit session'}</h2>`;

  const m = openModal(`
    ${head}
    <div class="row wrap gap">
      <label class="grow">Date <input type="date" id="m-date" value="${isoDay(e.start)}" /></label>
      <label class="grow">Start <input type="time" id="m-start" value="${hhmm(e.start)}" /></label>
      <label class="grow">End <input type="time" id="m-end" value="${hhmm(e.end)}" /></label>
    </div>
    <div id="m-breaks"></div>
    <button class="btn ghost small mt" id="m-add-break">+ Add a break</button>
    <div class="hint" id="m-calc"></div>
    <label>What did you do? (rough notes are fine)
      <textarea id="m-raw" rows="4" placeholder="ok so i called rose about the 331 thing and fixed the spending plan and emailed mom the schedules…">${esc(e.raw)}</textarea>
    </label>
    <div class="polish-row mt">
      <button class="btn magic" id="m-polish">Polish with Gemini</button>
      <label class="switch" title="Gemini asks clarifying questions before writing">
        <input type="checkbox" id="m-qmode" ${S.settings.questionMode !== false ? 'checked' : ''} />
        <span class="track"><span class="knob"></span></span>
        <span class="switch-label">Question mode</span>
      </label>
    </div>
    <div id="m-questions"></div>
    <label>Invoice description (what shows on the invoice; edit freely)
      <textarea id="m-desc" rows="5" placeholder="Your professional description shows up here.">${esc(e.desc)}</textarea>
    </label>
    ${e.invoiceNo ? `<p class="hint">Already on invoice <b>${esc(e.invoiceNo)}</b>.</p>` : ''}
    <div class="modal-actions">
      ${!isNew && !opts.celebrate ? `<button class="btn danger" id="m-del">Delete</button>` : ''}
      <button class="btn ghost" id="m-cancel">${opts.celebrate ? 'Later' : 'Cancel'}</button>
      <button class="btn lime" id="m-save">Save</button>
    </div>`);

  // breaks editor
  const brkBox = $('#m-breaks', m);
  const brkRow = (a = '', b = '') => {
    const row = document.createElement('div');
    row.className = 'brk-row';
    row.innerHTML = `<label class="grow">Break from <input type="time" class="b-s" value="${a}" /></label>
      <label class="grow">to <input type="time" class="b-e" value="${b}" /></label>
      <button class="icon-btn b-x" title="Remove break">Remove</button>`;
    $('.b-x', row).onclick = () => { row.remove(); recalc(); };
    $$('input', row).forEach((i) => i.addEventListener('input', () => recalc()));
    brkBox.appendChild(row);
  };
  (e.breaks || []).forEach((b) => brkRow(hhmm(b.start), hhmm(b.end)));
  $('#m-add-break', m).onclick = () => { brkRow(); $('.brk-row:last-child .b-s', brkBox).focus(); };

  const read = () => {
    const day = $('#m-date', m).value;
    const [sh, sm] = $('#m-start', m).value.split(':').map(Number);
    const [eh, em] = $('#m-end', m).value.split(':').map(Number);
    if (!day || isNaN(sh) || isNaN(eh)) return null;
    const base = parseDay(day);
    const s = new Date(base); s.setHours(sh, sm, 0, 0);
    const en = new Date(base); en.setHours(eh, em, 0, 0);
    if (en < s) en.setDate(en.getDate() + 1); // end earlier than start = past midnight (same minute = 0)
    const at = (v) => { const [h, mi] = v.split(':').map(Number); const d = new Date(base); d.setHours(h, mi, 0, 0); if (d < s) d.setDate(d.getDate() + 1); return d; };
    const breaks = $$('.brk-row', brkBox).map((row) => {
      const a = $('.b-s', row).value, b = $('.b-e', row).value;
      if (!a || !b) return null;
      const bs = at(a); let be = at(b); if (be < bs) be.setDate(be.getDate() + 1);
      return { start: bs.toISOString(), end: be.toISOString() };
    }).filter(Boolean);
    return { start: s, end: en, breaks: cleanBreaks(breaks) };
  };
  const recalc = () => {
    const r = read();
    if (!r) { $('#m-calc', m).textContent = ''; return; }
    const worked = entryMin(r), off = minutesBetween(r.start, r.end) - worked;
    $('#m-calc', m).textContent = `${hm(worked)} worked${off > 0 ? ` (after ${hm(off)} of breaks)` : ''} → ${money(pay(worked))}`;
  };
  ['#m-date', '#m-start', '#m-end'].forEach((s) => $(s, m).addEventListener('input', recalc));
  recalc();

  $('#m-qmode', m).onchange = (ev) => {
    S.settings.questionMode = ev.target.checked; save();
    if (!ev.target.checked) $('#m-questions', m).innerHTML = '';
    toast(ev.target.checked ? 'Question mode ON: Gemini will ask if anything is unclear 🤔' : 'Question mode OFF: Gemini writes straight from your notes ✍️');
  };
  const when = () => { const r = read(); return { date: r ? r.start : new Date(e.start), mins: r ? entryMin(r) : min }; };
  const btnP = $('#m-polish', m);
  const busy = (on, label) => { btnP.disabled = on; btnP.textContent = on ? label : 'Polish with Gemini'; };

  // write the description (optionally with question answers already folded into the notes)
  const writeNow = async () => {
    const raw = $('#m-raw', m).value.trim();
    const { date, mins } = when();
    busy(true, 'Gemini is writing…');
    try {
      $('#m-desc', m).value = await polishText(raw, date, mins);
      $('#m-questions', m).innerHTML = '';
      toast('✨ Ooh, fancy!');
    } catch (err) { toast(err.message, true, 5000); }
    finally { busy(false); }
  };

  btnP.onclick = async () => {
    const raw = $('#m-raw', m).value.trim();
    if (!raw) { toast('Type (or dictate) what you did first! 🎤', true); return; }
    if (!$('#m-qmode', m).checked) return writeNow();
    const { date, mins } = when();
    busy(true, 'Gemini is reading…');
    let res;
    try { res = await askQuestions(raw, date, mins); }
    catch (err) { toast(err.message, true, 5000); busy(false); return; }
    busy(false);
    if (!res.questions.length) {
      if (res.description) { $('#m-desc', m).value = res.description; toast('Your notes were clear, no questions needed ✨'); }
      else writeNow();
      return;
    }
    const box = $('#m-questions', m);
    box.innerHTML = `<div class="q-card">
      <div class="q-head">A few quick questions <span class="hint">(answer any, skip the rest)</span></div>
      ${res.questions.map((q, i) => `<div class="q"><div class="q-text">${i + 1}. ${esc(q)}</div><textarea class="q-ans" rows="2" data-q="${esc(q)}" placeholder="Your answer (or leave blank)"></textarea></div>`).join('')}
      <div class="row wrap gap mt">
        <button class="btn grow" id="q-write">Write It With My Answers</button>
        <button class="btn ghost grow" id="q-skip">Skip, Just Write It</button>
      </div></div>`;
    $('.q-ans', box)?.focus();
    $('#q-write', box).onclick = () => {
      const qa = $$('.q-ans', box).filter((t) => t.value.trim()).map((t) => `Q: ${t.dataset.q}\nA: ${t.value.trim()}`);
      if (qa.length) { const ta = $('#m-raw', m); ta.value = ta.value.trim() + '\n\n' + qa.join('\n'); }
      writeNow();
    };
    $('#q-skip', box).onclick = writeNow;
  };

  $('#m-cancel', m).onclick = () => {
    // in celebrate mode the entry is already saved; keep the raw notes typed so far
    if (opts.celebrate) {
      const x = S.entries.find((q) => q.id === e.id);
      if (x) { x.raw = $('#m-raw', m).value; x.desc = $('#m-desc', m).value.trim(); save(); renderAll(); }
    }
    closeModal();
  };
  if ($('#m-del', m)) $('#m-del', m).onclick = () => {
    if (!confirm('Delete this session? This cannot be undone.')) return;
    S.entries = S.entries.filter((x) => x.id !== e.id);
    save(); closeModal(); renderAll(); toast('Deleted 🗑️');
  };
  $('#m-save', m).onclick = () => {
    const r = read();
    if (!r) { toast('Check the date and times', true); return; }
    const upd = { ...e, start: r.start.toISOString(), end: r.end.toISOString(), raw: $('#m-raw', m).value, desc: $('#m-desc', m).value.trim() };
    if (r.breaks.length) upd.breaks = r.breaks; else delete upd.breaks;
    const i = S.entries.findIndex((x) => x.id === e.id);
    if (i >= 0) S.entries[i] = upd; else S.entries.push(upd);
    save(); closeModal(); renderAll();
    toast(opts.celebrate ? 'Saved! Go treat yourself 🍦' : 'Saved 💾');
  };
}

/* =========================================================
   GEMINI
   ========================================================= */
const EXAMPLES = [
  {
    raw: "call w rose re 331 balance. looked at mainsl monthly report thru 10/31 vs the signed spending plan and revision. the 16825 discrepancy is bc george mark got moved from 331 to 311 but 21125 in old payments stayed in 331. fixed the revision put george mark back in 331 so 331 = 83925, total still 285565.16. wrote the email explaining + asking them to process. made a chart of 331 as submitted vs corrected. prepped for tmrw's 11/3 meeting",
    out: "Call with Rose regarding the code 331 funding balance. Reviewed the Mains'l FMS Monthly Spending Report (period ending 10/31/2026) against the signed 2026 spending plan and budget revision. Reconciled the $16,825 code 331 discrepancy: George Mark Children's Home had been reassigned from code 331 to code 311, while $21,125 in prior payments remained under 331. Corrected the spending plan revision: returned George Mark Children's Home to code 331 (code 331 total $83,925); plan total unchanged at $285,565.16. Prepared written correspondence explaining the correction and requesting processing. Created a visual summary of code 331 balances (as submitted vs. corrected) for review. Prepared for the 11/03/2026 follow-up meeting.",
  },
  {
    raw: "met w mom - calendars, ad stuff, judgment hearing prep, the elevator invoice $$. figured out who does what for the indeed ads. emailed ajha twice (cc mom) about paying for ad subscriptions and other admin stuff. posted the nurse job on indeed for bella",
    out: "Met with Zarinah to review calendar schedules, ad strategies, judgment hearing preparation, and elevator invoice funding. Defined and documented administrative roles and boundaries for managing Indeed job advertisements. Sent two emails to Ajha (cc'ing Zarinah) regarding ad subscription payments and related administrative updates. Created the job posting on Indeed for a nurse for Bella.",
  },
  {
    raw: "made bellas schedules, school hrs nursing hrs and gaps in care, for school weeks non school weeks and summer school. sent to mom to proofread",
    out: "Created Bella's schedules mapping out school hours, nursing hours, and gaps in care during school weeks, non-school weeks, and summer school weeks. Emailed the schedules to Zarinah for proofreading.",
  },
];

function systemPrompt() {
  const s = S.settings;
  return `You turn an Independent Facilitator's messy, dictated work notes into a clear, professional "Service provided" description for a billing invoice.

Context: ${s.vendorName} is a certified Independent Facilitator (service code 340) in California's Self-Determination Program (SDP). The participant is ${s.participantName}. Invoices are paid by the Financial Management Service (${s.fmsName}) and may be reviewed by the regional center (${s.participantRC}).

Names and terms to spell exactly when the notes clearly mean them: ${s.glossary}

Rules:
- Write complete, professional sentences in the past tense. One paragraph. No bullet points, markdown, headings, or surrounding quotation marks.
- Include every task the notes mention, in a logical order. Merge duplicates. Keep all names, numbers, dates, dollar amounts, and service codes exactly as given (format dates as MM/DD/YYYY and money as $X,XXX).
- Fix spelling, grammar, filler words, slang, and speech-to-text errors.
- Do NOT invent tasks, people, outcomes, or details that are not in the notes. If something is vague, stay general instead of guessing.
- Be concrete: who was contacted, about what, and what was produced, sent, or decided.
- Usually 1–6 sentences; match the amount of work described. Sentences may start with the action verb (e.g., "Reviewed…", "Met with…") without "I".
- The notes may end with "Q:"/"A:" pairs from clarifying questions. Treat the answers as facts from the user and work them in; never include the questions themselves.
- Output only the description text.

Examples:
${EXAMPLES.map((x, i) => `#${i + 1} NOTES: ${x.raw}\n#${i + 1} DESCRIPTION: ${x.out}`).join('\n\n')}`;
}

async function geminiFetch(path, init = {}) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.settings.apiKey.trim(), ...(init.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(j.error?.message || `Gemini error (HTTP ${r.status})`);
    err.status = r.status;
    throw err;
  }
  return j;
}

async function listModels() {
  const j = await geminiFetch('models?pageSize=1000');
  return (j.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
}
function bestFlash(models) {
  const ok = models.filter((n) => /flash/.test(n) && !/(image|tts|live|audio|embed|lite|thinking|exp|8b)/.test(n));
  const score = (n) => {
    const v = (n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1];
    return (v ? parseFloat(v) * 10 : 0) + (/preview/.test(n) ? -1 : 0) + (/latest/.test(n) ? 0.5 : 0);
  };
  return ok.sort((a, b) => score(b) - score(a))[0] || models[0];
}

/* One Gemini call with automatic model fallback (retired/misspelled model → best Flash on the key). */
async function callGemini(body) {
  if (!S.settings.apiKey.trim()) throw new Error('Add your Gemini API key in Settings first.');
  const run = (model) => geminiFetch(`models/${model.replace(/^models\//, '')}:generateContent`, { method: 'POST', body: JSON.stringify(body) });
  const model = (S.settings.model || 'gemini-flash-latest').trim();
  try {
    return await run(model);
  } catch (err) {
    if (err.status === 404 || /not found|not supported/i.test(err.message)) {
      const best = bestFlash(await listModels());
      if (!best) throw err;
      const j = await run(best);
      S.settings.model = best; save();
      toast(`Switched to ${best} 🔁`);
      return j;
    }
    if (err.status === 429) throw new Error('Gemini says slow down (rate limit). Wait a sec and try again.');
    if (err.status === 400 && /api key/i.test(err.message)) throw new Error("That API key isn't working. Check it in Settings.");
    throw err;
  }
}
function textOf(j) {
  const parts = j.candidates?.[0]?.content?.parts || [];
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
  if (!text) throw new Error('Gemini returned nothing' + (j.promptFeedback?.blockReason ? ` (${j.promptFeedback.blockReason})` : '') + '. Try again?');
  return text;
}

async function askQuestions(raw, date, minutes) {
  const instr = systemPrompt() + `

QUESTION MODE: Before writing, decide whether the notes are specific enough for an accurate, professional invoice description.
- If they are, set "ready": true, "questions": [], and put the finished description in "description".
- If key facts are missing or vague, set "ready": false, "description": "", and ask 1 to 3 short, friendly, specific questions that would most improve accuracy, such as who was involved, what document or topic, what was produced or sent, or what the outcome was.
- Never ask about the date, time worked, hourly rate, or anything already stated in the notes. Don't ask more than 3. Plain language, one sentence each.
Return ONLY JSON: {"ready": boolean, "questions": [string], "description": string}`;
  const j = await callGemini({
    systemInstruction: { parts: [{ text: instr }] },
    contents: [{ role: 'user', parts: [{ text: `Date: ${fmtDate(date)}. Time worked: ${hm(minutes)}.\n\nNOTES: ${raw}` }] }],
    generationConfig: { responseMimeType: 'application/json' },
  });
  const d = parseJSONLoose(textOf(j));
  const questions = (Array.isArray(d.questions) ? d.questions : []).map((q) => String(q).trim()).filter(Boolean).slice(0, 3);
  return { questions: d.ready ? [] : questions, description: String(d.description || '').trim() };
}

async function polishText(raw, date, minutes) {
  const userText = `Date: ${fmtDate(date)}. Time worked: ${hm(minutes)}.\n\nNOTES: ${raw}\n\nDESCRIPTION:`;
  const j = await callGemini({
    systemInstruction: { parts: [{ text: systemPrompt() }] },
    contents: [{ role: 'user', parts: [{ text: userText }] }],
  });
  return textOf(j).replace(/^["“]|["”]$/g, '').replace(/^DESCRIPTION:\s*/i, '').trim();
}

/* =========================================================
   OFFICIAL INVOICES
   An invoice is a frozen snapshot: it keeps its own line items,
   so editing raw sessions later never changes a saved invoice.
   ========================================================= */
const t12 = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`; };
const itemsTotal = (items) => ({ minutes: items.reduce((a, i) => a + (Number(i.minutes) || 0), 0), amount: Math.round(items.reduce((a, i) => a + (Number(i.amount) || 0), 0) * 100) / 100 });
const nextInvoiceNo = () => S.settings.invoicePrefix + pad(Number(S.settings.nextInvoiceNum) || 1, 3);

function itemFromEntry(e) {
  const mn = entryMin(e);
  const segs = e.breaks?.length ? segmentsOf(e).map(([a, b]) => [hhmm(a), hhmm(b)]) : null;
  return { day: isoDay(e.start), startTime: hhmm(e.start), endTime: hhmm(e.end), ...(segs && segs.length > 1 ? { segs } : {}), minutes: mn, desc: e.desc || e.raw || '', amount: pay(mn), entryId: e.id, draft: !e.desc };
}
function bumpNextNumber(no) {
  const p = S.settings.invoicePrefix;
  if (no.startsWith(p)) {
    const n = parseInt(no.slice(p.length), 10);
    if (!isNaN(n) && n >= (Number(S.settings.nextInvoiceNum) || 1)) S.settings.nextInvoiceNum = n + 1;
  }
}

function invoiceHTML(v) {
  const s = S.settings;
  const r = Number(v.rate) || rate();
  const tot = itemsTotal(v.items);
  const rows = v.items.map((i) => {
    const desc = !i.desc ? `<span class="missing">(description needed)</span>` : i.draft ? `<span class="missing">${esc(i.desc)}</span>` : esc(i.desc);
    const time = i.segs?.length > 1
      ? i.segs.map(([a, b]) => `${t12(a)} –<br>${t12(b)}`).join('<br><span class="seg-gap"></span>')
      : i.startTime ? `${t12(i.startTime)} –${i.endTime ? `<br>${t12(i.endTime)}` : ''}` : '';
    return `<tr><td class="c-date">${fmtDate(parseDay(i.day))}</td><td class="c-time">${time}</td><td class="c-hrs">${hm(i.minutes)}</td><td>${desc}</td><td class="c-amt">${money(i.amount)}</td></tr>`;
  }).join('');
  return `<div class="paper">
    <div class="p-top">
      <div class="p-title">INVOICE</div>
      <div class="p-meta">
        <div><span>Invoice no.</span><b>${esc(v.no)}</b></div>
        <div><span>Invoice date</span>${v.date ? fmtLongDate(parseDay(v.date)) : ''}</div>
        <div><span>Service period</span>${v.start && v.end ? periodLabel(v.start, v.end) : ''}</div>
      </div>
    </div>
    <div class="p-parties">
      <div><h4>From (vendor)</h4><div><b>${esc(s.vendorName)}</b></div><div>${esc(s.vendorTitle)}</div><div>${esc(s.vendorEmail)}</div><div>${esc(s.vendorPhone)}</div></div>
      <div><h4>Bill to (FMS)</h4><div><b>${esc(s.fmsName)}</b></div><div>${esc(s.fmsEmail)}</div></div>
      <div><h4>Participant</h4><div><b>${esc(s.participantName)}</b></div><div>UCI ${esc(s.participantUCI)}</div><div>${esc(s.participantRC)}</div></div>
    </div>
    <div class="p-code"><div><b>Service code:</b> ${esc(s.serviceCode)}</div><div><b>Rate:</b> ${money(r)} per hour, prorated to the minute</div></div>
    <h3 class="p-section">Services provided</h3>
    <table>
      <thead><tr><th>Date</th><th>Time</th><th>Hours</th><th>Service provided</th><th class="c-amt">Amount</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5" style="text-align:center;color:#888;padding:20px">No sessions in this period.</td></tr>`}
        <tr class="p-total"><td>Total</td><td></td><td>${hm(tot.minutes)}</td><td></td><td class="c-amt">${money(tot.amount)}</td></tr>
      </tbody>
    </table>
    <div class="p-due">Total due: ${money(tot.amount)} (${hmWords(tot.minutes)} at ${money(r)} per hour)</div>
    <div class="p-cert">
      <h3 class="p-section">Certification and approval</h3>
      <div>I certify that all services specified in this invoice have been provided to the participant.</div>
      <div class="p-sig"><div class="line">${esc(s.vendorName)}, ${esc(s.vendorTitle)} (vendor)</div><div class="date">Date:</div></div>
      <div style="margin-top:22px">I approve this invoice for payment from the participant's Self-Determination Program budget.</div>
      <div class="p-sig"><div class="line">${esc(s.approverName)}, ${esc(s.approverTitle)}</div><div class="date">Date:</div></div>
    </div>
  </div>`;
}

function printInvoice(v) {
  $('#print-root').innerHTML = invoiceHTML(v);
  const old = document.title;
  document.title = `Invoice_${v.no}_${(v.start && v.end ? periodLabel(v.start, v.end) : '').replace(/[ ,–]+/g, '_')}`;
  setTimeout(() => { window.print(); document.title = old; }, 50);
}

/* ---------- real PDF (works in the iPhone home-screen app, where print() is ignored) ---------- */
let pdfLibPromise = null;
function loadPdfLib() {
  if (window.jspdf?.jsPDF?.API?.autoTable) return Promise.resolve(window.jspdf.jsPDF);
  if (pdfLibPromise) return pdfLibPromise;
  const add = (src) => new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error("Couldn't load the PDF maker. Check your connection and try again.")); document.head.appendChild(sc); });
  pdfLibPromise = add('vendor/jspdf.umd.min.js').then(() => add('vendor/jspdf.plugin.autotable.min.js')).then(() => window.jspdf.jsPDF)
    .catch((e) => { pdfLibPromise = null; throw e; });
  return pdfLibPromise;
}
const pdfFileName = (v) => `Invoice_${v.no || 'draft'}${v.start && v.end ? '_' + periodLabel(v.start, v.end).replace(/,/g, '').replace(/\s*–\s*/g, '-').replace(/\s+/g, '_') : ''}.pdf`;

function buildInvoicePDF(jsPDF, v) {
  const s = S.settings, r = Number(v.rate) || rate(), tot = itemsTotal(v.items);
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 43, ink = [27, 27, 27], grey = [102, 102, 102];
  doc.setProperties({ title: pdfFileName(v).replace(/\.pdf$/, ''), author: s.vendorName, subject: 'Invoice' });

  // header
  doc.setFont('helvetica', 'bold'); doc.setFontSize(30); doc.setTextColor(...ink);
  doc.text('INVOICE', M, M + 24, { charSpace: 2 });
  const meta = [['Invoice no.', v.no || ''], ['Invoice date', v.date ? fmtLongDate(parseDay(v.date)) : ''], ['Service period', v.start && v.end ? periodLabel(v.start, v.end) : '']];
  doc.setFontSize(10);
  meta.forEach(([k, val], i) => {
    const y = M + 6 + i * 14;
    doc.setFont('helvetica', i === 0 ? 'bold' : 'normal'); doc.setTextColor(...ink);
    const vw = doc.getTextWidth(val); doc.text(val, W - M, y, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...grey); doc.text(k, W - M - vw - 6, y, { align: 'right' });
  });
  let y = M + 44;
  doc.setDrawColor(...ink); doc.setLineWidth(1.5); doc.line(M, y, W - M, y);

  // parties
  y += 22;
  const colW = (W - 2 * M - 36) / 3;
  const cols = [
    ['FROM (VENDOR)', [s.vendorName, s.vendorTitle, s.vendorEmail, s.vendorPhone]],
    ['BILL TO (FMS)', [s.fmsName, s.fmsEmail]],
    ['PARTICIPANT', [s.participantName, `UCI ${s.participantUCI}`, s.participantRC]],
  ];
  let partyBottom = y;
  cols.forEach(([head, lines], i) => {
    const x = M + i * (colW + 18);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...grey); doc.text(head, x, y, { charSpace: .6 });
    let ly = y + 14;
    lines.filter(Boolean).forEach((ln, j) => {
      doc.setFont('helvetica', j === 0 ? 'bold' : 'normal'); doc.setFontSize(10); doc.setTextColor(...ink);
      doc.splitTextToSize(String(ln), colW).forEach((part) => { doc.text(part, x, ly); ly += 13; });
    });
    partyBottom = Math.max(partyBottom, ly);
  });

  // service code bar
  y = partyBottom + 8;
  doc.setFillColor(242, 242, 242); doc.rect(M, y, W - 2 * M, 22, 'F');
  doc.setFontSize(10); doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold'); doc.text('Service code:', M + 8, y + 14.5);
  const codeX = M + 8 + doc.getTextWidth('Service code:') + 4;
  doc.setFont('helvetica', 'normal'); doc.text(String(s.serviceCode), codeX, y + 14.5);
  const rateTxt = `${money(r)} per hour, prorated to the minute`;
  const rateW = doc.getTextWidth(rateTxt);
  doc.text(rateTxt, W - M - 8, y + 14.5, { align: 'right' });
  doc.setFont('helvetica', 'bold'); doc.text('Rate:', W - M - 8 - rateW - 4, y + 14.5, { align: 'right' });

  // table
  y += 42;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Services provided', M, y);
  doc.autoTable({
    startY: y + 8, margin: { left: M, right: M, top: M, bottom: M },
    head: [['DATE', 'TIME', 'HOURS', 'SERVICE PROVIDED', 'AMOUNT']],
    body: v.items.map((i) => [fmtDate(parseDay(i.day)), i.segs?.length > 1 ? i.segs.map(([a, b]) => `${t12(a)} –\n${t12(b)}`).join('\n') : i.startTime ? `${t12(i.startTime)} –\n${t12(i.endTime || '')}`.trim() : '', hm(i.minutes), i.desc || '(description needed)', money(i.amount)]),
    foot: [['Total', '', hm(tot.minutes), '', money(tot.amount)]],
    theme: 'plain', showFoot: 'lastPage',
    styles: { font: 'helvetica', fontSize: 9.5, textColor: ink, cellPadding: { top: 6, bottom: 6, left: 5, right: 5 }, valign: 'top', overflow: 'linebreak' },
    headStyles: { fontStyle: 'bold', fontSize: 8, textColor: [85, 85, 85] },
    footStyles: { fontStyle: 'bold', fontSize: 9.5 },
    columnStyles: { 0: { cellWidth: 64 }, 1: { cellWidth: 66 }, 2: { cellWidth: 40 }, 4: { cellWidth: 62, halign: 'right' } },
    didParseCell: (d) => { if (d.column.index === 4) d.cell.styles.halign = 'right'; },
    didDrawCell: (d) => {
      const { x, y: cy, width, height } = d.cell;
      if (d.section === 'head') { doc.setDrawColor(...ink); doc.setLineWidth(1.2); doc.line(x, cy + height, x + width, cy + height); }
      if (d.section === 'body') { doc.setDrawColor(221, 221, 221); doc.setLineWidth(.6); doc.line(x, cy + height, x + width, cy + height); }
      if (d.section === 'foot') { doc.setDrawColor(...ink); doc.setLineWidth(1.2); doc.line(x, cy, x + width, cy); }
    },
  });
  y = doc.lastAutoTable.finalY + 20;

  // total due + certification (keep together on one page)
  const need = 210;
  if (y + need > H - M) { doc.addPage(); y = M + 10; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...ink);
  doc.text(`Total due: ${money(tot.amount)} (${hmWords(tot.minutes)} at ${money(r)} per hour)`, M, y);
  y += 34;
  doc.text('Certification and approval', M, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  const sig = (text, label, at) => {
    doc.text(text, M, at);
    const ly = at + 38, dateW = 137;
    doc.setDrawColor(...ink); doc.setLineWidth(.7);
    doc.line(M, ly, W - M - dateW - 22, ly); doc.line(W - M - dateW, ly, W - M, ly);
    doc.setFontSize(9.5); doc.text(label, M, ly + 12); doc.text('Date:', W - M - dateW, ly + 12); doc.setFontSize(10);
    return ly + 12;
  };
  y = sig('I certify that all services specified in this invoice have been provided to the participant.', `${s.vendorName}, ${s.vendorTitle} (vendor)`, y + 18);
  sig("I approve this invoice for payment from the participant's Self-Determination Program budget.", `${s.approverName}, ${s.approverTitle}`, y + 30);
  return doc;
}

function blobDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function shareOrDownload(blob, name) {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; }
    catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
      if (err.name === 'NotAllowedError') return 'needs-tap'; // iPhone wants a fresh tap
    }
  }
  blobDownload(blob, name); return 'downloaded';
}

async function savePDF(v, btn) {
  const label = btn?.textContent;
  if (btn) { btn.disabled = true; btn.textContent = 'Making PDF…'; }
  try {
    const jsPDF = await loadPdfLib();
    const blob = buildInvoicePDF(jsPDF, v).output('blob');
    const name = pdfFileName(v);
    const how = await shareOrDownload(blob, name);
    if (how === 'needs-tap') {
      const m = openModal(`<h2>Your PDF is ready</h2><p class="hint">${esc(name)}</p>
        <div class="modal-actions"><button class="btn ghost" id="p-close">Close</button><button class="btn" id="p-share">Share / Save PDF</button></div>`);
      $('#p-close', m).onclick = closeModal;
      $('#p-share', m).onclick = async () => { const h = await shareOrDownload(blob, name); if (h !== 'needs-tap') closeModal(); };
    } else if (how === 'downloaded') toast('PDF downloaded 📄');
  } catch (err) { toast(err.message, true, 5000); }
  finally { if (btn) { btn.disabled = false; btn.textContent = label; } }
}
const isIOSApp = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/* ---------- builder state ---------- */
const inv = (() => {
  const d = new Date();
  const p = weekOf(d);
  return { view: 'new', mode: 'week', week: p.start, start: p.start, end: p.end, no: '', date: isoDay(d), touchedNo: false, openId: null };
})();
function invRange() {
  if (inv.mode === 'custom') return { start: inv.start, end: inv.end };
  return weekOf(parseDay(inv.week));
}
function shiftWeek(n) { const d = parseDay(inv.week); d.setDate(d.getDate() + 7 * n); inv.week = weekOf(d).start; renderBuilder(); }
function draftInvoice() {
  const range = invRange();
  const list = entriesIn(range.start, range.end);
  return { list, v: { no: inv.no, date: inv.date, start: range.start, end: range.end, rate: rate(), items: list.map(itemFromEntry) } };
}

function renderInvoices() {
  loadPdfLib().catch(() => {});
  $$('#inv-view button').forEach((b) => b.classList.toggle('on', b.dataset.v === inv.view));
  $('#inv-new').classList.toggle('hidden', inv.view !== 'new');
  $('#inv-past').classList.toggle('hidden', inv.view !== 'past');
  $('#past-count').textContent = S.invoices.length ? `(${S.invoices.length})` : '';
  if (inv.view === 'new') renderBuilder(); else renderPast();
}

function renderBuilder() {
  inv.week = weekOf(parseDay(inv.week)).start; // re-align if the week-start setting changed
  $$('#inv-mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === inv.mode));
  $('#inv-custom').classList.toggle('hidden', inv.mode !== 'custom');
  $('#wk-nav').classList.toggle('hidden', inv.mode === 'custom');
  const wr = weekOf(parseDay(inv.week)), thisWk = weekOf(new Date()).start;
  $('#wk-label').innerHTML = `${periodLabel(wr.start, wr.end)}<small>${wr.start === thisWk ? 'This week' : wr.start === weekOf(new Date(Date.now() - 7 * 864e5)).start ? 'Last week' : ''}</small>`;
  // nudge about sessions from earlier weeks that never made it onto an invoice
  const older = S.entries.filter((e) => !e.invoiceNo && isoDay(e.start) < wr.start).sort((a, b) => new Date(a.start) - new Date(b.start));
  const tip = $('#wk-tip');
  tip.innerHTML = inv.mode === 'week' && older.length ? `${older.length} session${older.length === 1 ? '' : 's'} from earlier weeks ${older.length === 1 ? "isn't" : "aren't"} on an invoice yet. <button class="linkish" id="wk-oldest">Go to ${periodLabel(weekOf(new Date(older[0].start)).start, weekOf(new Date(older[0].start)).end)}</button>` : '';
  if ($('#wk-oldest')) $('#wk-oldest').onclick = () => { inv.week = weekOf(new Date(older[0].start)).start; inv.touchedNo = false; renderBuilder(); };
  $('#inv-start').value = inv.start; $('#inv-end').value = inv.end;
  if (!inv.touchedNo) inv.no = nextInvoiceNo();
  $('#inv-no').value = inv.no;
  $('#inv-date').value = inv.date;

  const { list, v } = draftInvoice();
  const tot = itemsTotal(v.items);
  const missing = list.filter((e) => !e.desc).length;
  const already = [...new Set(list.map((e) => e.invoiceNo).filter(Boolean))];
  $('#inv-summary').innerHTML = `
    <div class="inv-stats">
      <div class="big">${money(tot.amount)}</div>
      <span class="sticker pink">${hm(tot.minutes)} hrs</span>
      <span class="sticker cyan">${list.length} session${list.length === 1 ? '' : 's'}</span>
    </div>
    <div class="hint">Raw hours from your Time Log for ${periodLabel(v.start, v.end)}${S.running ? ' · the session running now isn\'t included until you clock out' : ''}</div>
    ${already.length ? `<div class="mt"><span class="tag inv">Already on ${already.map(esc).join(', ')}</span> <span class="hint">Saving again with the same number replaces it.</span></div>` : ''}
    ${missing ? `<div class="row wrap gap mt"><span class="tag warn">${missing} need${missing === 1 ? 's' : ''} a polished description</span>
      <button class="btn magic small" id="btn-polish-all">Polish All ${missing} with Gemini</button></div>` : list.length ? `<div class="mt"><span class="tag ok">All descriptions polished</span></div>` : ''}
    <div>${list.map((e) => entryRow(e)).join('')}</div>`;
  bindEntryRows($('#inv-summary'));
  const pa = $('#btn-polish-all');
  if (pa) pa.onclick = () => polishAll(list.filter((e) => !e.desc), pa);
  $('#invoice-doc').innerHTML = invoiceHTML(v);
}

async function polishAll(list, btn) {
  const noRaw = list.filter((e) => !e.raw.trim());
  if (noRaw.length) toast(`${noRaw.length} session(s) have no notes to polish. Tap them to add some.`, true, 4000);
  const todo = list.filter((e) => e.raw.trim());
  btn.disabled = true;
  let done = 0;
  for (const e of todo) {
    btn.textContent = `Polishing ${done + 1} of ${todo.length}…`;
    try {
      const out = await polishText(e.raw, new Date(e.start), entryMin(e));
      const x = S.entries.find((q) => q.id === e.id);
      if (x) { x.desc = out; save(); }
      done++;
    } catch (err) { toast(err.message, true, 5000); break; }
  }
  if (done) { toast(`✨ Polished ${done}!`); confetti.burst(60, 0.7); }
  renderInvoices();
}

function saveOfficial() {
  const { list, v } = draftInvoice();
  if (!list.length) { toast('No sessions in this period!', true); return; }
  const no = inv.no.trim();
  if (!no) { toast('Give it an invoice number', true); return; }
  const missing = v.items.filter((i) => i.draft).length;
  if (missing && !confirm(`${missing} session(s) still have raw notes instead of a polished description. Save the official invoice anyway?`)) return;
  const existing = S.invoices.find((x) => x.no === no);
  if (existing && !confirm(`${no} already exists. Replace it with this version?`)) return;
  const others = list.filter((e) => e.invoiceNo && e.invoiceNo !== no);
  if (others.length && !confirm(`${others.length} session(s) are already on ${[...new Set(others.map((e) => e.invoiceNo))].join(', ')}. Put them on ${no} too?`)) return;

  const rec = { id: existing?.id || uid(), ...v, no, items: v.items.map(({ draft, ...i }) => i), ...itemsTotal(v.items), source: 'app', savedAt: new Date().toISOString() };
  S.invoices = S.invoices.filter((x) => x.no !== no).concat(rec);
  list.forEach((e) => (e.invoiceNo = no));
  bumpNextNumber(no);
  save();
  inv.touchedNo = false;
  confetti.burst(220, 1);
  toast(`${no} saved as official! Money incoming 💸`);
  inv.view = 'past'; inv.openId = rec.id;
  renderInvoices(); renderClock();
}

/* ---------- past invoices ---------- */
function renderPast() {
  const viewer = $('#inv-viewer'), listEl = $('#past-invoices'), imp = $('#import-card');
  const open = S.invoices.find((x) => x.id === inv.openId);
  viewer.classList.toggle('hidden', !open);
  listEl.classList.toggle('hidden', !!open);
  imp.classList.toggle('hidden', !!open);
  if (open) {
    viewer.innerHTML = `
      <div class="row wrap gap">
        <button class="btn ghost small" id="v-back">← All Invoices</button>
        <span class="grow"></span>
        <button class="btn primary" id="v-pdf">Save / Share PDF</button>
        <button class="btn ghost small ${isIOSApp() ? 'hidden' : ''}" id="v-print">Print</button>
        <button class="btn danger small" id="v-del">Delete</button>
      </div>
      <div class="card mt">
        <div class="inv-stats"><b class="mono">${esc(open.no)}</b><div class="big">${money(open.amount)}</div><span class="sticker pink">${hm(open.minutes)} hrs</span>
          ${open.source === 'import' ? `<span class="sticker yellow">Imported${open.fileName ? ' · ' + esc(open.fileName) : ''}</span>` : '<span class="sticker lime">Created here</span>'}</div>
        <div class="row wrap gap mt">
          <label class="grow">Invoice no. <input id="v-no" value="${esc(open.no)}" /></label>
          <label class="grow">Invoice date <input type="date" id="v-date" value="${esc(open.date || '')}" /></label>
        </div>
        <p class="hint">This invoice is frozen. Changing sessions in your Time Log won't change it. To redo it, make a new one with the same number and it'll replace this one.</p>
      </div>
      <div class="paper-wrap"><div>${invoiceHTML(open)}</div></div>`;
    $('#v-back').onclick = () => { inv.openId = null; renderPast(); };
    $('#v-print').onclick = () => printInvoice(open);
    $('#v-pdf').onclick = (ev) => savePDF(open, ev.currentTarget);
    $('#v-del').onclick = () => {
      if (!confirm(`Delete official invoice ${open.no}? Your raw hours stay in the Time Log.`)) return;
      S.invoices = S.invoices.filter((x) => x.id !== open.id);
      S.entries.forEach((e) => { if (e.invoiceNo === open.no) e.invoiceNo = null; });
      save(); inv.openId = null; renderInvoices(); renderClock(); toast('Invoice deleted 🗑️');
    };
    $('#v-no').onchange = (e) => {
      const nn = e.target.value.trim();
      if (!nn || nn === open.no) return;
      if (S.invoices.some((x) => x.no === nn)) { toast(`${nn} already exists`, true); e.target.value = open.no; return; }
      S.entries.forEach((x) => { if (x.invoiceNo === open.no) x.invoiceNo = nn; });
      open.no = nn; bumpNextNumber(nn); save(); renderPast(); toast('Renamed ✏️');
    };
    $('#v-date').onchange = (e) => { open.date = e.target.value; save(); renderPast(); };
    return;
  }
  const list = [...S.invoices].sort((a, b) => (b.start || '').localeCompare(a.start || '') || b.no.localeCompare(a.no, undefined, { numeric: true }));
  const grand = itemsTotal(list.map((v) => ({ minutes: v.minutes, amount: v.amount })));
  listEl.innerHTML = list.length
    ? `<div class="hint" style="margin:6px 2px">${list.length} invoice${list.length === 1 ? '' : 's'} · ${hm(grand.minutes)} hrs · <b style="color:var(--lime)">${money(grand.amount)}</b> total</div>` +
      list.map((v) => `<div class="past" data-id="${v.id}"><div><b>${esc(v.no)}</b> ${v.source === 'import' ? '<span class="tag yellow">imported</span>' : ''}<br><span class="hint">${v.start && v.end ? periodLabel(v.start, v.end) : ''} · ${hm(v.minutes)}</span></div>
        <div class="row gap"><b style="color:var(--lime)">${money(v.amount)}</b><span class="btn ghost small">Open</span></div></div>`).join('')
    : `<div class="empty">No official invoices yet. Create one under New Invoice, or import past invoices above.</div>`;
  $$('.past', listEl).forEach((el) => (el.onclick = () => { inv.openId = el.dataset.id; renderPast(); scrollTo({ top: 0, behavior: 'smooth' }); }));
}

/* ---------- builder events ---------- */
$$('#inv-view button').forEach((b) => (b.onclick = () => { inv.view = b.dataset.v; inv.openId = null; renderInvoices(); }));
$('#wk-prev').onclick = () => shiftWeek(-1);
$('#wk-next').onclick = () => shiftWeek(1);
$$('#inv-mode button').forEach((b) => (b.onclick = () => {
  if (b.dataset.mode === 'custom' && inv.mode !== 'custom') { const r = invRange(); inv.start = r.start; inv.end = r.end; }
  if (b.dataset.mode === 'week' && inv.mode === 'custom' && inv.start) inv.week = weekOf(parseDay(inv.start)).start;
  inv.mode = b.dataset.mode; renderBuilder();
}));
$('#inv-start').onchange = (e) => { inv.start = e.target.value; renderBuilder(); };
$('#inv-end').onchange = (e) => { inv.end = e.target.value; renderBuilder(); };
$('#inv-no').oninput = (e) => { inv.no = e.target.value; inv.touchedNo = true; $('#invoice-doc').innerHTML = invoiceHTML(draftInvoice().v); };
$('#inv-date').onchange = (e) => { inv.date = e.target.value; renderBuilder(); };
$('#btn-save-official').onclick = saveOfficial;
$('#btn-print-draft').onclick = (ev) => {
  const { list, v } = draftInvoice();
  if (!list.length) { toast('No sessions in this period yet!', true); return; }
  savePDF(v, ev.currentTarget);
};

/* =========================================================
   IMPORT OLD INVOICES (PDF / spreadsheet / photo → Gemini)
   ========================================================= */
let XLSXLib = null;
function loadSheetJS() {
  if (XLSXLib) return Promise.resolve(XLSXLib);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    s.onload = () => { XLSXLib = window.XLSX; res(XLSXLib); };
    s.onerror = () => rej(new Error("Couldn't load the spreadsheet reader. Are you online?"));
    document.head.appendChild(s);
  });
}
const toBase64 = (buf) => {
  let bin = ''; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

async function fileToParts(f) {
  const name = f.name.toLowerCase();
  if (f.size > 18 * 1024 * 1024) throw new Error(`${f.name} is too big (over 18 MB)`);
  if (/\.(xlsx|xlsm|xls|ods|numbers)$/.test(name)) {
    const X = await loadSheetJS();
    const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
    const text = wb.SheetNames.map((n) => `--- Sheet: ${n} ---\n${X.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false })}`).join('\n\n');
    return [{ text: `FILE ${f.name} (spreadsheet, converted to CSV):\n${text}` }];
  }
  if (/\.(csv|tsv|txt|md)$/.test(name) || f.type.startsWith('text/')) {
    return [{ text: `FILE ${f.name}:\n${await f.text()}` }];
  }
  let mime = f.type;
  if (!mime) mime = name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.heic') ? 'image/heic' : '';
  if (mime === 'application/pdf' || mime.startsWith('image/')) {
    return [{ text: `FILE ${f.name}:` }, { inlineData: { mimeType: mime, data: toBase64(await f.arrayBuffer()) } }];
  }
  throw new Error(`Can't read ${f.name}. Use a PDF, spreadsheet (.xlsx/.csv), or photo.`);
}

const IMPORT_PROMPT = () => `You extract billing data from an Independent Facilitator's past invoices, time cards, or timesheets so it can be logged in a time-tracking app.

Default hourly rate if the document doesn't say: ${rate()}. Today is ${isoDay(new Date())}.

Return ONLY JSON in exactly this shape:
{"invoices":[{"invoiceNo":string|null,"invoiceDate":"YYYY-MM-DD"|null,"periodStart":"YYYY-MM-DD"|null,"periodEnd":"YYYY-MM-DD"|null,"rate":number|null,"statedTotal":number|null,"items":[{"date":"YYYY-MM-DD","startTime":"HH:MM"|null,"endTime":"HH:MM"|null,"minutes":integer,"description":string,"amount":number|null}]}],"warnings":[string]}

Rules:
- One object per separate invoice/timesheet. A file usually holds exactly one.
- Times use 24-hour HH:MM (1:00 PM → "13:00"). Use null if a time isn't shown.
- "minutes" is the billed duration as an integer: "1:39" hours means 1 hour 39 minutes = 99; decimal "1.5" hours = 90. If only start/end times are given, compute it.
- Copy each "Service provided" description word for word. Don't summarize, shorten, or rewrite it. Join text that wraps across lines with single spaces.
- "amount" is the line's dollar amount as a number (no $ or commas), or null if not shown.
- statedTotal is the invoice's printed total due, or null.
- If the year is missing from dates, infer it from the service period or invoice date.
- Never invent sessions. Skip total/subtotal rows and signature lines.
- Add a short warning for anything unclear, unreadable, or inconsistent (e.g. line items don't add up to the stated total).`;

function parseJSONLoose(text) {
  const t = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("Gemini's answer wasn't readable. Try again?");
}

function normalizeImported(raw, fileName) {
  const r = Number(raw.rate) || rate();
  const items = (raw.items || []).filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.date || '')).map((i) => {
    const okT = (t) => (/^\d{1,2}:\d{2}$/.test(t || '') ? t.padStart(5, '0') : '');
    const startTime = okT(i.startTime), endTime = okT(i.endTime);
    let minutes = Math.round(Number(i.minutes) || 0);
    if (!minutes && startTime && endTime) {
      const [a, b] = startTime.split(':').map(Number), [c, d] = endTime.split(':').map(Number);
      minutes = (c * 60 + d - (a * 60 + b) + 1440) % 1440;
    }
    const amount = i.amount != null && !isNaN(Number(i.amount)) ? Math.round(Number(i.amount) * 100) / 100 : Math.round(minutes * r / 60 * 100) / 100;
    return { day: i.date, startTime, endTime, minutes, desc: String(i.description || '').trim(), amount };
  }).sort((a, b) => (a.day + a.startTime).localeCompare(b.day + b.startTime));
  const days = items.map((i) => i.day);
  return {
    id: uid(), no: (raw.invoiceNo || '').trim(), date: raw.invoiceDate || '',
    start: raw.periodStart || days[0] || '', end: raw.periodEnd || days[days.length - 1] || '',
    rate: r, items, statedTotal: raw.statedTotal != null ? Number(raw.statedTotal) : null,
    source: 'import', fileName, include: true,
  };
}

function findDuplicate(item) {
  return S.entries.find((e) => {
    if (isoDay(e.start) !== item.day) return false;
    if (item.startTime) return Math.abs(new Date(e.start) - itemStart(item)) < 10 * 60000;
    return Math.abs(entryMin(e) - item.minutes) <= 1;
  });
}
function itemStart(i) {
  const d = parseDay(i.day);
  const [h, m] = (i.startTime || '09:00').split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

async function importFiles(files) {
  const status = $('#import-status');
  const found = [], warnings = [];
  for (let k = 0; k < files.length; k++) {
    const f = files[k];
    status.innerHTML = `<div class="sticker cyan mt">Gemini is reading ${esc(f.name)}… (${k + 1} of ${files.length})</div>`;
    try {
      const parts = await fileToParts(f);
      const j = await callGemini({
        systemInstruction: { parts: [{ text: IMPORT_PROMPT() }] },
        contents: [{ role: 'user', parts: [...parts, { text: 'Extract every invoice/timesheet in this file as JSON.' }] }],
        generationConfig: { responseMimeType: 'application/json' },
      });
      const data = parseJSONLoose(textOf(j));
      (data.invoices || []).forEach((x) => { const n = normalizeImported(x, f.name); if (n.items.length) found.push(n); });
      (data.warnings || []).forEach((w) => warnings.push(`${f.name}: ${w}`));
      if (!(data.invoices || []).some((x) => (x.items || []).length)) warnings.push(`${f.name}: no billable sessions found.`);
    } catch (err) {
      warnings.push(`${f.name}: ${err.message}`);
    }
  }
  status.innerHTML = '';
  if (!found.length) { toast('Nothing to import 😕 ' + (warnings[0] || ''), true, 6000); return; }
  openImportReview(found, warnings);
}

function openImportReview(found, warnings) {
  const draw = () => found.map((v, idx) => {
    const tot = itemsTotal(v.items);
    const totalOk = v.statedTotal == null || Math.abs(v.statedTotal - tot.amount) < 0.01;
    const clash = v.no && S.invoices.some((x) => x.no === v.no);
    return `<div class="card review ${v.include ? '' : 'off'}" data-idx="${idx}">
      <label class="inline check"><input type="checkbox" class="r-inc" ${v.include ? 'checked' : ''}/> <b>Import this one</b> <span class="hint">from ${esc(v.fileName)}</span></label>
      <div class="row wrap gap">
        <label class="grow">Invoice no. <input class="r-no" value="${esc(v.no)}" placeholder="e.g. IF-2026-008" /></label>
        <label class="grow">Invoice date <input type="date" class="r-date" value="${esc(v.date)}" /></label>
      </div>
      <div class="row wrap gap">
        <label class="grow">Period from <input type="date" class="r-start" value="${esc(v.start)}" /></label>
        <label class="grow">to <input type="date" class="r-end" value="${esc(v.end)}" /></label>
      </div>
      ${clash ? `<div class="mt"><span class="tag warn">${esc(v.no)} already exists. Importing replaces it.</span></div>` : ''}
      <div class="inv-stats mt"><div class="big" style="font-size:26px">${money(tot.amount)}</div><span class="sticker pink">${hm(tot.minutes)} hrs</span><span class="sticker cyan">${v.items.length} session${v.items.length === 1 ? '' : 's'}</span>
        ${v.statedTotal != null ? `<span class="tag ${totalOk ? 'ok' : 'warn'}">${totalOk ? 'matches' : 'invoice says'} ${money(v.statedTotal)}</span>` : ''}</div>
      <div class="r-items">${v.items.map((i, ii) => {
        const dup = findDuplicate(i);
        return `<div class="r-item"><div class="mono">${fmtDate(parseDay(i.day)).slice(0, 5)}<br><small>${i.startTime ? t12(i.startTime) : 'no time'}</small></div>
          <div class="grow">${esc(i.desc || '(no description)')}${dup ? ' <span class="tag inv">already in Time Log</span>' : ''}</div>
          <div class="mono right">${money(i.amount)}<br><small>${hm(i.minutes)}</small></div>
          <button class="icon-btn r-x" data-ii="${ii}" title="Remove">Remove</button></div>`;
      }).join('')}</div>
    </div>`;
  }).join('');

  const m = openModal(`
    <h2 class="celebrate-title" style="font-size:34px!important">Found ${found.length} Invoice${found.length === 1 ? '' : 's'}</h2>
    <p class="hint center">Double-check the numbers, then import. Hours go into your Time Log and the invoices go into Past Invoices.</p>
    ${warnings.length ? `<div class="card warn-card"><b>Heads up:</b><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    <div id="r-list">${draw()}</div>
    <label class="inline check mt"><input type="checkbox" id="r-log" checked /> Also add these hours to my Time Log</label>
    <div class="modal-actions"><button class="btn ghost" id="r-cancel">Cancel</button><button class="btn lime" id="r-go">Import</button></div>`);
  m.classList.add('wide');

  const bind = () => {
    $$('.review', m).forEach((card) => {
      const v = found[Number(card.dataset.idx)];
      $('.r-inc', card).onchange = (e) => { v.include = e.target.checked; card.classList.toggle('off', !v.include); };
      $('.r-no', card).onchange = (e) => { v.no = e.target.value.trim(); redraw(); };
      $('.r-date', card).onchange = (e) => { v.date = e.target.value; };
      $('.r-start', card).onchange = (e) => { v.start = e.target.value; };
      $('.r-end', card).onchange = (e) => { v.end = e.target.value; };
      $$('.r-x', card).forEach((b) => (b.onclick = () => { v.items.splice(Number(b.dataset.ii), 1); redraw(); }));
    });
  };
  const redraw = () => { $('#r-list', m).innerHTML = draw(); bind(); };
  bind();
  $('#r-cancel', m).onclick = closeModal;
  $('#r-go', m).onclick = () => {
    const chosen = found.filter((v) => v.include && v.items.length);
    if (!chosen.length) { toast('Nothing selected', true); return; }
    const missingNo = chosen.filter((v) => !v.no);
    if (missingNo.length) { toast('Every invoice needs an invoice number', true); return; }
    const nos = chosen.map((v) => v.no);
    if (new Set(nos).size !== nos.length) { toast('Two invoices have the same number', true); return; }
    const addToLog = $('#r-log', m).checked;
    let added = 0, linked = 0;
    chosen.forEach((v) => {
      const old = S.invoices.find((x) => x.no === v.no);
      const rec = { id: old?.id || uid(), no: v.no, date: v.date, start: v.start, end: v.end, rate: v.rate, items: v.items, ...itemsTotal(v.items), statedTotal: v.statedTotal, source: 'import', fileName: v.fileName, savedAt: new Date().toISOString() };
      S.invoices = S.invoices.filter((x) => x.no !== v.no).concat(rec);
      bumpNextNumber(v.no);
      if (!addToLog) return;
      v.items.forEach((i) => {
        const dup = findDuplicate(i);
        if (dup) { dup.invoiceNo = v.no; if (!dup.desc) dup.desc = i.desc; linked++; return; }
        const start = itemStart(i);
        const end = new Date(start.getTime() + i.minutes * 60000);
        S.entries.push({ id: uid(), start: start.toISOString(), end: end.toISOString(), raw: '', desc: i.desc, invoiceNo: v.no, source: 'import', approxTime: !i.startTime });
        added++;
      });
    });
    save(); closeModal();
    confetti.burst(240, 1.05);
    toast(`📥 Imported ${chosen.length} invoice${chosen.length === 1 ? '' : 's'}${addToLog ? ` · ${added} session${added === 1 ? '' : 's'} added${linked ? `, ${linked} matched` : ''}` : ''}!`, false, 4500);
    inv.view = 'past'; inv.openId = null;
    renderInvoices(); renderClock();
  };
}

$('#file-invoices').onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  if (!S.settings.apiKey.trim()) { toast('Add your Gemini API key in Settings first.', true); return; }
  await importFiles(files);
};
/* =========================================================
   NOTES TAB
   ========================================================= */
let noteFilter = 'all';

function renderNotes() {
  const q = $('#note-search').value.trim().toLowerCase();
  const today = isoDay(new Date());
  let list = S.notes.filter((n) => !q || n.text.toLowerCase().includes(q));
  if (noteFilter === 'remind') list = list.filter((n) => n.remind && !n.done);
  if (noteFilter === 'pinned') list = list.filter((n) => n.pinned);
  if (noteFilter === 'done') list = list.filter((n) => n.done);
  if (noteFilter === 'all') list = list.filter((n) => !n.done);
  list.sort((a, b) => (b.pinned - a.pinned) || ((a.remind && a.remind <= today ? 0 : 1) - (b.remind && b.remind <= today ? 0 : 1)) || (b.updated.localeCompare(a.updated)));

  const root = $('#notes-list');
  root.innerHTML = list.length
    ? list.map((n) => {
        const due = n.remind && n.remind <= today && !n.done;
        return `<div class="note ${n.pinned ? 'pinned' : ''} ${due ? 'due' : ''} ${n.done ? 'done' : ''}" data-id="${n.id}">
          <div class="note-text">${esc(n.text)}</div>
          <div class="note-meta">
            ${n.remind ? `<span class="tag ${due ? 'warn' : 'inv'}">${n.remind < today && !n.done ? 'overdue · ' : n.remind === today ? 'today · ' : ''}${fmtDate(parseDay(n.remind))}</span>` : ''}
            <span>${fmtDate(n.created)}</span><span class="spacer"></span><span class="note-btns">
            <button class="icon-btn" data-act="done" title="Done">${n.done ? 'Undo' : 'Done'}</button>
            <button class="icon-btn" data-act="pin" title="Pin">${n.pinned ? 'Unpin' : 'Pin'}</button>
            <button class="icon-btn" data-act="edit" title="Edit">Edit</button>
            <button class="icon-btn" data-act="del" title="Delete">Delete</button></span>
          </div></div>`;
      }).join('')
    : `<div class="empty">${noteFilter === 'done' ? 'Nothing checked off yet.' : 'No notes yet.'}</div>`;

  $$('.note', root).forEach((el) => {
    const n = S.notes.find((x) => x.id === el.dataset.id);
    $$('button', el).forEach((b) => (b.onclick = () => {
      const act = b.dataset.act;
      if (act === 'done') { n.done = !n.done; if (n.done) confetti.burst(30, 0.5); }
      if (act === 'pin') n.pinned = !n.pinned;
      if (act === 'del') { if (!confirm('Delete this note?')) return; S.notes = S.notes.filter((x) => x.id !== n.id); }
      if (act === 'edit') return editNote(n);
      n.updated = new Date().toISOString();
      save(); renderNotes(); updateBadge();
    }));
  });
  updateBadge();
}

function editNote(n) {
  const m = openModal(`<h2>Edit note</h2>
    <textarea id="n-text" rows="7">${esc(n.text)}</textarea>
    <div class="row wrap gap mt">
      <label class="inline">Remind me <input type="date" id="n-remind" value="${n.remind || ''}" /></label>
      <label class="inline check"><input type="checkbox" id="n-pin" ${n.pinned ? 'checked' : ''} /> Pin</label>
    </div>
    <div class="modal-actions"><button class="btn ghost" id="n-cancel">Cancel</button><button class="btn lime" id="n-save">Save</button></div>`);
  $('#n-cancel', m).onclick = closeModal;
  $('#n-save', m).onclick = () => {
    const t = $('#n-text', m).value.trim();
    if (!t) { toast('Note is empty', true); return; }
    Object.assign(n, { text: t, remind: $('#n-remind', m).value, pinned: $('#n-pin', m).checked, updated: new Date().toISOString() });
    save(); closeModal(); renderNotes(); renderReminders();
  };
}

$('#btn-add-note').onclick = () => {
  const text = $('#note-text').value.trim();
  if (!text) { toast('Write something first! ✍️', true); return; }
  const now = new Date().toISOString();
  S.notes.push({ id: uid(), text, remind: $('#note-remind').value, pinned: $('#note-pin').checked, done: false, created: now, updated: now });
  save();
  $('#note-text').value = ''; $('#note-remind').value = ''; $('#note-pin').checked = false;
  toast('Noted! 📝');
  renderNotes(); renderReminders();
};
$('#note-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('#btn-add-note').click(); });
$('#note-search').oninput = renderNotes;
$$('#note-filter button').forEach((b) => (b.onclick = () => {
  noteFilter = b.dataset.f;
  $$('#note-filter button').forEach((x) => x.classList.toggle('on', x === b));
  renderNotes();
}));

function updateBadge() {
  const today = isoDay(new Date());
  const n = S.notes.filter((x) => x.remind && x.remind <= today && !x.done).length;
  const b = $('#notes-badge');
  b.textContent = n; b.classList.toggle('hidden', !n);
}

/* =========================================================
   SETTINGS TAB
   ========================================================= */
function renderSettings() {
  $$('[data-set]').forEach((el) => { el.value = S.settings[el.dataset.set] ?? ''; });
}
$$('[data-set]').forEach((el) => el.addEventListener('input', () => {
  const k = el.dataset.set;
  S.settings[k] = el.type === 'number' || el.dataset.num ? (el.value === '' ? '' : Number(el.value)) : el.value;
  save();
}));
$('#btn-toggle-key').onclick = () => { const i = $('[data-set="apiKey"]'); i.type = i.type === 'password' ? 'text' : 'password'; };
$('#btn-test-key').onclick = async (ev) => {
  const st = $('#key-status');
  if (!S.settings.apiKey.trim()) { st.textContent = 'Paste your key first.'; return; }
  ev.currentTarget.disabled = true; st.textContent = 'Checking…';
  try {
    const models = await listModels();
    $('#model-list').innerHTML = ['gemini-flash-latest', ...models].map((m) => `<option value="${esc(m)}">`).join('');
    st.textContent = `Key works. ${models.length} models available. Suggested: ${bestFlash(models)}`;
    confetti.burst(50, 0.6);
  } catch (err) { st.textContent = 'Error: ' + err.message; }
  finally { ev.currentTarget.disabled = false; }
};

$('#btn-export').onclick = () => {
  const blob = new Blob([JSON.stringify({ ...S, settings: { ...S.settings, apiKey: '' }, exported: new Date().toISOString() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `clock-it-backup-${isoDay(new Date())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup downloaded (API key left out for safety) 💾');
};
$('#file-import').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.entries)) throw new Error('Not a Clock It backup');
    if (!confirm(`Restore ${d.entries.length} sessions and ${(d.notes || []).length} notes? This replaces what's here now.`)) return;
    const key = S.settings.apiKey;
    S = migrate({ settings: { ...DEFAULT_SETTINGS, ...d.settings, apiKey: d.settings?.apiKey || key }, entries: d.entries, notes: d.notes || [], invoices: d.invoices || [], running: d.running || null });
    save(); renderAll(); renderSettings(); toast('Restored! 🎉');
  } catch (err) { toast('Restore failed: ' + err.message, true); }
  e.target.value = '';
};

/* =========================================================
   BOOT
   ========================================================= */
function renderAll() {
  renderClock();
  if (currentTab === 'invoices') renderInvoices();
  if (currentTab === 'notes') renderNotes();
}

renderAll();
setInterval(() => {
  if (S.running) updateTimer();
  if (currentTab === 'clock') renderHero();
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') renderAll(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // home-screen apps on iPhone have no refresh button, so look for updates whenever the app is opened
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || $('#update-bar')) return;
    const bar = document.createElement('button');
    bar.id = 'update-bar';
    bar.className = 'update-bar';
    bar.innerHTML = '<b>A new version of Clock It is ready.</b> Tap to update ✨';
    bar.onclick = () => location.reload();
    document.body.appendChild(bar);
  });
}
