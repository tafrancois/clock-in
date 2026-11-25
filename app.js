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
let S = loadState();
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
const entryMin = (e) => minutesBetween(e.start, e.end);
const runningMin = () => (S.running ? minutesBetween(S.running.start, new Date()) : 0);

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
  const COLORS = ['#ff3d9a', '#c6ff3d', '#ffd23d', '#3dd6ff', '#ff8a3d', '#b57bff', '#ffffff'];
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

  const p = halfMonth(now);
  let periodMin = entriesIn(p.start, p.end).reduce((s, e) => s + entryMin(e), 0) + runningMin();
  $('#hero-period').textContent = `${money(pay(periodMin))} this period`;
}

function renderClockCard() {
  const card = $('#clock-card');
  if (S.running) {
    card.classList.add('running');
    card.innerHTML = `
      <div class="sticker lime">ON THE CLOCK</div>
      <div class="timer" id="timer">00:00:00</div>
      <div class="since">Started at ${fmtTime(S.running.start)} · <span id="run-money">${money(pay(runningMin()))}</span> so far</div>
      <button class="big-btn stop" id="btn-stop">CLOCK OUT 🛑</button>
      <label style="text-align:left;margin-top:18px">What are you working on? (scribble anything; you can fix it later)
        <textarea id="run-notes" rows="3" placeholder="call w rose abt 331 budget thing, fixed spending plan, emailed mom…">${esc(S.running.raw)}</textarea>
      </label>`;
    $('#btn-stop').onclick = clockOut;
    $('#run-notes').oninput = (e) => { S.running.raw = e.target.value; save(); };
    updateTimer();
  } else {
    card.classList.remove('running');
    card.innerHTML = `
      <button class="big-btn" id="btn-start">CLOCK IN ⏱️</button>
      <p class="hint">Rate: ${money(rate())}/hr · prorated to the minute</p>`;
    $('#btn-start').onclick = clockIn;
  }
}

function updateTimer() {
  if (!S.running) return;
  const secs = Math.max(0, Math.floor((Date.now() - new Date(S.running.start).getTime()) / 1000));
  const t = $('#timer');
  if (t) t.textContent = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
  const rm = $('#run-money');
  if (rm) rm.textContent = money(pay(runningMin()));
  document.title = `⏱️ ${hm(runningMin())} · Clock It`;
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
  S.running = { start: new Date().toISOString(), raw: '', m1: false, m4: false };
  save();
  $('#motivation').className = 'motivation hidden';
  toast(pick(MSG_START));
  confetti.burst(40, 0.6);
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  renderClock();
}

function clockOut() {
  const end = new Date();
  const min = minutesBetween(S.running.start, end);
  if (min < 1 && !confirm("That's under a minute, so $0. Clock out anyway?")) return;
  const entry = { id: uid(), start: S.running.start, end: end.toISOString(), raw: S.running.raw || '', desc: '', invoiceNo: null };
  S.entries.push(entry);
  S.running = null;
  save();
  document.title = 'Clock It 💸';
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
  if (!e.desc) tags.push(`<span class="tag warn">needs ✨ polish</span>`);
  if (e.invoiceNo) tags.push(`<span class="tag inv">${esc(e.invoiceNo)}</span>`);
  const text = e.desc ? esc(e.desc) : e.raw ? `<span class="raw">“${esc(e.raw)}”</span>` : `<span class="raw">No notes yet. Tap to add.</span>`;
  return `<div class="entry" data-id="${e.id}">
    <div class="when"><b>${today ? 'Today' : fmtDate(d).slice(0, 5)}</b>${fmtTime(e.start)}<br>${fmtTime(e.end)}</div>
    <div class="what">${text}<div>${tags.join('')}</div></div>
    <div class="money">${money(pay(min))}<small>${hm(min)}</small></div>
  </div>`;
}
function bindEntryRows(root) { $$('.entry', root).forEach((r) => (r.onclick = () => openEntryModal(r.dataset.id))); }

function renderRecent() {
  const list = [...S.entries].sort((a, b) => new Date(b.start) - new Date(a.start)).slice(0, 12);
  const root = $('#recent-list');
  root.innerHTML = list.length ? list.map((e) => entryRow(e)).join('') : `<div class="empty">No sessions yet. Smash that CLOCK IN button! 👆</div>`;
  bindEntryRows(root);
}

function renderReminders() {
  const today = isoDay(new Date());
  const due = S.notes.filter((n) => n.remind && n.remind <= today && !n.done);
  const strip = $('#reminder-strip');
  if (!due.length) { strip.innerHTML = ''; return; }
  strip.innerHTML = `<div class="reminder-strip"><b>⏰ Reminders</b><ul>${due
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
    ? `<h2 class="celebrate-title">CLOCKED OUT!!! 🎉</h2>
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
    <div class="hint" id="m-calc"></div>
    <label>What did you do? Word vomit totally welcome 🤮➡️💅
      <textarea id="m-raw" rows="4" placeholder="ok so i called rose about the 331 thing and fixed the spending plan and emailed mom the schedules…">${esc(e.raw)}</textarea>
    </label>
    <button class="btn magic mt" id="m-polish">✨ Make it invoice-pretty</button>
    <label>Invoice description (what shows on the invoice; edit freely)
      <textarea id="m-desc" rows="5" placeholder="Your professional description shows up here.">${esc(e.desc)}</textarea>
    </label>
    ${e.invoiceNo ? `<p class="hint">Already on invoice <b>${esc(e.invoiceNo)}</b>.</p>` : ''}
    <div class="modal-actions">
      ${!isNew && !opts.celebrate ? `<button class="btn danger" id="m-del">🗑️ Delete</button>` : ''}
      <button class="btn ghost" id="m-cancel">${opts.celebrate ? 'Later' : 'Cancel'}</button>
      <button class="btn lime" id="m-save">💾 Save</button>
    </div>`);

  const read = () => {
    const day = $('#m-date', m).value;
    const [sh, sm] = $('#m-start', m).value.split(':').map(Number);
    const [eh, em] = $('#m-end', m).value.split(':').map(Number);
    if (!day || isNaN(sh) || isNaN(eh)) return null;
    const base = parseDay(day);
    const s = new Date(base); s.setHours(sh, sm, 0, 0);
    const en = new Date(base); en.setHours(eh, em, 0, 0);
    if (en <= s) en.setDate(en.getDate() + 1); // past midnight
    return { start: s, end: en };
  };
  const recalc = () => {
    const r = read();
    $('#m-calc', m).textContent = r ? `${hm(minutesBetween(r.start, r.end))} → ${money(pay(minutesBetween(r.start, r.end)))}` : '';
  };
  ['#m-date', '#m-start', '#m-end'].forEach((s) => $(s, m).addEventListener('input', recalc));
  recalc();

  $('#m-polish', m).onclick = async (ev) => {
    const r = read();
    const raw = $('#m-raw', m).value.trim();
    if (!raw) { toast('Type (or dictate) what you did first! 🎤', true); return; }
    const btn = ev.currentTarget;
    btn.disabled = true; btn.textContent = '🧠 Gemini is cooking…';
    try {
      const out = await polishText(raw, r ? r.start : new Date(e.start), r ? minutesBetween(r.start, r.end) : min);
      $('#m-desc', m).value = out;
      toast('✨ Ooh, fancy!');
    } catch (err) {
      toast(err.message, true, 5000);
    } finally {
      btn.disabled = false; btn.textContent = '✨ Make it invoice-pretty';
    }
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

async function generate(model, userText) {
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt() }] },
    contents: [{ role: 'user', parts: [{ text: userText }] }],
  };
  const j = await geminiFetch(`models/${model.replace(/^models\//, '')}:generateContent`, { method: 'POST', body: JSON.stringify(body) });
  const parts = j.candidates?.[0]?.content?.parts || [];
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
  if (!text) throw new Error('Gemini returned nothing' + (j.promptFeedback?.blockReason ? ` (${j.promptFeedback.blockReason})` : '') + '. Try again?');
  return text.replace(/^["“]|["”]$/g, '').replace(/^DESCRIPTION:\s*/i, '').trim();
}

async function polishText(raw, date, minutes) {
  if (!S.settings.apiKey.trim()) {
    throw new Error('Add your Gemini API key in ⚙️ Settings first!');
  }
  const userText = `Date: ${fmtDate(date)}. Time worked: ${hm(minutes)}.\n\nNOTES: ${raw}\n\nDESCRIPTION:`;
  const model = (S.settings.model || 'gemini-flash-latest').trim();
  try {
    return await generate(model, userText);
  } catch (err) {
    // model retired or misspelled → find a working Flash model automatically
    if (err.status === 404 || /not found|not supported/i.test(err.message)) {
      const best = bestFlash(await listModels());
      if (!best) throw err;
      const out = await generate(best, userText);
      S.settings.model = best; save();
      toast(`Switched to ${best} 🔁`);
      return out;
    }
    if (err.status === 429) throw new Error('Gemini says slow down (rate limit). Wait a sec and try again.');
    if (err.status === 400 && /api key/i.test(err.message)) throw new Error("That API key isn't working. Check it in ⚙️ Settings.");
    throw err;
  }
}

/* =========================================================
   INVOICES TAB
   ========================================================= */
const inv = (() => {
  const p = halfMonth(new Date());
  const d = new Date();
  return { mode: d.getDate() <= 15 ? 'first' : 'second', month: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, start: p.start, end: p.end, no: '', date: isoDay(d), touchedNo: false };
})();

function invRange() {
  if (inv.mode === 'custom') return { start: inv.start, end: inv.end };
  const [y, m] = inv.month.split('-').map(Number);
  return halfMonth(new Date(y, m - 1, inv.mode === 'first' ? 1 : 16));
}
function defaultInvoiceNo(list) {
  const nos = [...new Set(list.map((e) => e.invoiceNo).filter(Boolean))];
  if (nos.length === 1 && list.every((e) => e.invoiceNo === nos[0])) return nos[0];
  return S.settings.invoicePrefix + pad(Number(S.settings.nextInvoiceNum) || 1, 3);
}

function invoiceHTML(list, range, no, dateStr) {
  const s = S.settings;
  const total = list.reduce((a, e) => a + entryMin(e), 0);
  const totalAmt = list.reduce((a, e) => a + pay(entryMin(e)), 0);
  const rows = list.map((e) => {
    const mn = entryMin(e);
    const desc = e.desc ? esc(e.desc) : e.raw ? `<span class="missing">${esc(e.raw)}</span>` : `<span class="missing">(description needed)</span>`;
    return `<tr><td class="c-date">${fmtDate(e.start)}</td><td class="c-time">${fmtTime(e.start)} –<br>${fmtTime(e.end)}</td><td class="c-hrs">${hm(mn)}</td><td>${desc}</td><td class="c-amt">${money(pay(mn))}</td></tr>`;
  }).join('');
  return `<div class="paper">
    <div class="p-top">
      <div class="p-title">INVOICE</div>
      <div class="p-meta">
        <div><span>Invoice no.</span><b>${esc(no)}</b></div>
        <div><span>Invoice date</span>${dateStr ? fmtLongDate(parseDay(dateStr)) : ''}</div>
        <div><span>Service period</span>${periodLabel(range.start, range.end)}</div>
      </div>
    </div>
    <div class="p-parties">
      <div><h4>From (vendor)</h4><div><b>${esc(s.vendorName)}</b></div><div>${esc(s.vendorTitle)}</div><div>${esc(s.vendorEmail)}</div><div>${esc(s.vendorPhone)}</div></div>
      <div><h4>Bill to (FMS)</h4><div><b>${esc(s.fmsName)}</b></div><div>${esc(s.fmsEmail)}</div></div>
      <div><h4>Participant</h4><div><b>${esc(s.participantName)}</b></div><div>UCI ${esc(s.participantUCI)}</div><div>${esc(s.participantRC)}</div></div>
    </div>
    <div class="p-code"><div><b>Service code:</b> ${esc(s.serviceCode)}</div><div><b>Rate:</b> ${money(rate())} per hour, prorated to the minute</div></div>
    <h3 class="p-section">Services provided</h3>
    <table>
      <thead><tr><th>Date</th><th>Time</th><th>Hours</th><th>Service provided</th><th class="c-amt">Amount</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5" style="text-align:center;color:#888;padding:20px">No sessions in this period.</td></tr>`}
        <tr class="p-total"><td>Total</td><td></td><td>${hm(total)}</td><td></td><td class="c-amt">${money(totalAmt)}</td></tr>
      </tbody>
    </table>
    <div class="p-due">Total due: ${money(totalAmt)} (${hmWords(total)} at ${money(rate())} per hour)</div>
    <div class="p-cert">
      <h3 class="p-section">Certification and approval</h3>
      <div>I certify that all services specified in this invoice have been provided to the participant.</div>
      <div class="p-sig"><div class="line">${esc(s.vendorName)}, ${esc(s.vendorTitle)} (vendor)</div><div class="date">Date:</div></div>
      <div style="margin-top:22px">I approve this invoice for payment from the participant's Self-Determination Program budget.</div>
      <div class="p-sig"><div class="line">${esc(s.approverName)}, ${esc(s.approverTitle)}</div><div class="date">Date:</div></div>
    </div>
  </div>`;
}

function renderInvoices() {
  $('#inv-month').value = inv.month;
  $$('#inv-mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === inv.mode));
  $('#inv-custom').classList.toggle('hidden', inv.mode !== 'custom');
  $('#inv-month').classList.toggle('hidden', inv.mode === 'custom');
  $('#inv-start').value = inv.start; $('#inv-end').value = inv.end;

  const range = invRange();
  const list = entriesIn(range.start, range.end);
  if (!inv.touchedNo) inv.no = defaultInvoiceNo(list);
  $('#inv-no').value = inv.no;
  $('#inv-date').value = inv.date;

  const total = list.reduce((a, e) => a + entryMin(e), 0);
  const amt = list.reduce((a, e) => a + pay(entryMin(e)), 0);
  const missing = list.filter((e) => !e.desc).length;
  const sum = $('#inv-summary');
  sum.innerHTML = `
    <div class="inv-stats">
      <div class="big">${money(amt)}</div>
      <span class="sticker pink">${hm(total)} hrs</span>
      <span class="sticker cyan">${list.length} session${list.length === 1 ? '' : 's'}</span>
    </div>
    <div class="hint">${periodLabel(range.start, range.end)}${S.running ? ' · ⏱️ the session running now isn\'t included until you clock out' : ''}</div>
    ${missing ? `<div class="row wrap gap mt"><span class="tag warn">${missing} need${missing === 1 ? 's' : ''} a polished description</span>
      <button class="btn magic small" id="btn-polish-all">✨ Polish all ${missing}</button></div>` : list.length ? `<div class="mt"><span class="tag ok">All descriptions polished 💅</span></div>` : ''}
    <div id="inv-entries">${list.map((e) => entryRow(e)).join('')}</div>`;
  bindEntryRows(sum);
  const pa = $('#btn-polish-all');
  if (pa) pa.onclick = () => polishAll(list.filter((e) => !e.desc), pa);

  $('#invoice-doc').innerHTML = invoiceHTML(list, range, inv.no, inv.date);
  renderPastInvoices();
}

async function polishAll(list, btn) {
  const noRaw = list.filter((e) => !e.raw.trim());
  if (noRaw.length) toast(`${noRaw.length} session(s) have no notes to polish. Tap them to add some.`, true, 4000);
  const todo = list.filter((e) => e.raw.trim());
  btn.disabled = true;
  let done = 0;
  for (const e of todo) {
    btn.textContent = `🧠 Cooking ${done + 1}/${todo.length}…`;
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

function renderPastInvoices() {
  const root = $('#past-invoices');
  const list = [...S.invoices].sort((a, b) => b.no.localeCompare(a.no, undefined, { numeric: true }));
  root.innerHTML = list.length
    ? list.map((v) => `<div class="past"><div><b>${esc(v.no)}</b><br><span class="hint">${periodLabel(v.start, v.end)} · ${hm(v.minutes)}</span></div>
        <div class="row gap"><b style="color:var(--lime)">${money(v.amount)}</b><button class="btn ghost small" data-no="${esc(v.no)}">Open</button></div></div>`).join('')
    : `<div class="empty">No invoices marked yet.</div>`;
  $$('button[data-no]', root).forEach((b) => (b.onclick = () => {
    const v = S.invoices.find((x) => x.no === b.dataset.no);
    if (!v) return;
    Object.assign(inv, { mode: 'custom', start: v.start, end: v.end, no: v.no, date: v.date, touchedNo: true });
    renderInvoices(); scrollTo({ top: 0, behavior: 'smooth' });
  }));
}

$('#inv-month').onchange = (e) => { inv.month = e.target.value; inv.touchedNo = false; renderInvoices(); };
$$('#inv-mode button').forEach((b) => (b.onclick = () => {
  if (b.dataset.mode === 'custom' && inv.mode !== 'custom') { const r = invRange(); inv.start = r.start; inv.end = r.end; }
  inv.mode = b.dataset.mode; inv.touchedNo = false; renderInvoices();
}));
$('#inv-start').onchange = (e) => { inv.start = e.target.value; inv.touchedNo = false; renderInvoices(); };
$('#inv-end').onchange = (e) => { inv.end = e.target.value; inv.touchedNo = false; renderInvoices(); };
$('#inv-no').oninput = (e) => { inv.no = e.target.value; inv.touchedNo = true; $('#invoice-doc').innerHTML = invoiceHTML(entriesIn(invRange().start, invRange().end), invRange(), inv.no, inv.date); };
$('#inv-date').onchange = (e) => { inv.date = e.target.value; renderInvoices(); };

$('#btn-print').onclick = () => {
  const range = invRange();
  const list = entriesIn(range.start, range.end);
  if (!list.length) { toast('No sessions in this period to invoice!', true); return; }
  const missing = list.filter((e) => !e.desc).length;
  if (missing && !confirm(`${missing} session(s) don't have a polished description yet, so your raw notes will print. Print anyway?`)) return;
  $('#print-root').innerHTML = invoiceHTML(list, range, inv.no, inv.date);
  const old = document.title;
  document.title = `Invoice_${inv.no}_${periodLabel(range.start, range.end).replace(/[ ,–]+/g, '_')}`;
  setTimeout(() => { window.print(); document.title = old; }, 50);
};

$('#btn-mark').onclick = () => {
  const range = invRange();
  const list = entriesIn(range.start, range.end);
  if (!list.length) { toast('No sessions in this period!', true); return; }
  const no = inv.no.trim();
  if (!no) { toast('Give it an invoice number', true); return; }
  const others = list.filter((e) => e.invoiceNo && e.invoiceNo !== no);
  if (others.length && !confirm(`${others.length} session(s) are already on another invoice (${[...new Set(others.map((e) => e.invoiceNo))].join(', ')}). Move them to ${no}?`)) return;
  list.forEach((e) => (e.invoiceNo = no));
  const rec = { no, date: inv.date, start: range.start, end: range.end, minutes: list.reduce((a, e) => a + entryMin(e), 0), amount: list.reduce((a, e) => a + pay(entryMin(e)), 0), entryIds: list.map((e) => e.id) };
  S.invoices = S.invoices.filter((v) => v.no !== no).concat(rec);
  if (no === S.settings.invoicePrefix + pad(Number(S.settings.nextInvoiceNum) || 1, 3)) S.settings.nextInvoiceNum = (Number(S.settings.nextInvoiceNum) || 1) + 1;
  save();
  inv.touchedNo = true;
  confetti.burst(200, 1);
  toast(`${no} marked as invoiced! Money incoming 💸`);
  renderInvoices();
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
            ${n.remind ? `<span class="tag ${due ? 'warn' : 'inv'}">⏰ ${n.remind < today && !n.done ? 'overdue · ' : n.remind === today ? 'today · ' : ''}${fmtDate(parseDay(n.remind))}</span>` : ''}
            <span>${fmtDate(n.created)}</span><span class="spacer"></span><span class="note-btns">
            <button class="icon-btn" data-act="done" title="Done">${n.done ? '↩️' : '✅'}</button>
            <button class="icon-btn" data-act="pin" title="Pin">${n.pinned ? '📍' : '📌'}</button>
            <button class="icon-btn" data-act="edit" title="Edit">✏️</button>
            <button class="icon-btn" data-act="del" title="Delete">🗑️</button></span>
          </div></div>`;
      }).join('')
    : `<div class="empty">${noteFilter === 'done' ? 'Nothing checked off yet.' : 'No notes yet. Your brain deserves a backup 🧠'}</div>`;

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
      <label class="inline">⏰ Remind me <input type="date" id="n-remind" value="${n.remind || ''}" /></label>
      <label class="inline check"><input type="checkbox" id="n-pin" ${n.pinned ? 'checked' : ''} /> 📌 Pin</label>
    </div>
    <div class="modal-actions"><button class="btn ghost" id="n-cancel">Cancel</button><button class="btn lime" id="n-save">💾 Save</button></div>`);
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
  S.settings[k] = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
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
    st.textContent = `✅ Key works! ${models.length} models available. Suggested: ${bestFlash(models)}`;
    confetti.burst(50, 0.6);
  } catch (err) { st.textContent = '❌ ' + err.message; }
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
    S = { settings: { ...DEFAULT_SETTINGS, ...d.settings, apiKey: d.settings?.apiKey || key }, entries: d.entries, notes: d.notes || [], invoices: d.invoices || [], running: d.running || null };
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
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
