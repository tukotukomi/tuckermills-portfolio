import { BUDDIES, buddy, Hopper, moveFor } from './sprites.js';
import { applyTheme, themeFor } from './theme.js';
import { Radio, STATIONS } from './radio.js';
import { DIFF, LB, V1_NAMES, blank, load, fromV1, save, uid, today, ymd, shown, toKg, unitLabel, step, e1rm, xpOf, level, streak, byDate, exercises, canonical } from './data.js';
import { readFile, guess, convert, FIELDS } from './import.js';
import { readTrackerSheet } from './tracker-sheet.js';
import { createAccount } from '../account/tuko-account.js';
import { createStations } from '../account/tuko-stations.js';
import { FIREBASE } from '../account/config.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M12 4.5v15M4.5 12h15"/></svg>',
};

let state = load();
let view = 'home';

// ---------- saving ----------
function commit() { save(state); acct?.changed(); render(); }

// The account copy is packed small (a Firestore document holds 1 MB, about 40,000 sets this way), as
// lines of text because Firestore can't hold a list inside a list:
//   ex: exercise names once
//   g:  each session "day,start (s),length (s)"; no length while it's still open
//   s:  each set "day,exercise,kg x 100,reps,difficulty[,seconds[,session number + 1[,calories,floors]]]"
const EPOCH = Date.UTC(2000, 0, 1);
const dayNum = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - EPOCH) / 864e5);
const numDay = n => new Date(EPOCH + n * 864e5).toISOString().slice(0, 10);
const sidFor = t0 => 's' + Math.round(t0 / 1000).toString(36);   // a session's id: when it started
function pack(s) {
  const names = exercises(s.sets), ix = new Map(names.map((n, i) => [n, i]));
  const ss = [...(s.sessions || [])].sort((a, b) => a.t0 - b.t0), gi = new Map(ss.map((x, i) => [x.id, i]));
  return { v: 2, units: s.units, buddy: s.buddy, ex: names,
    g: ss.map(x => [dayNum(x.date), Math.round(x.t0 / 1000), x.end ? Math.round((x.end - x.t0) / 1000) : ''].join(',')),
    s: [...s.sets].sort(byDate).map(x => {
      const r = [dayNum(x.date), ix.get(x.ex), Math.round(x.kg * 100), x.reps, x.diff];
      const g = x.sid && gi.has(x.sid) ? gi.get(x.sid) + 1 : 0;
      if (x.cal || x.floors) r.push(x.secs || 0, g, x.cal || 0, x.floors || 0);
      else if (g) r.push(x.secs || 0, g); else if (x.secs) r.push(x.secs);
      return r.join(',');
    }) };
}
const row = r => Array.isArray(r) ? r : String(r).split(',');
function unpack(d) {
  if (d && Array.isArray(d.sessions)) return fromV1(d);   // saved by the first FitMon
  if (!d || !Array.isArray(d.s)) return blank();
  const sessions = (d.g || []).map(row).map(([n, t0, len]) => {
    t0 = +t0 * 1000;
    return { id: sidFor(t0), date: numDay(+n), t0, end: len === '' || len == null ? null : t0 + +len * 1000 };
  });
  return { ...blank(), units: d.units || 'imperial', buddy: d.buddy || 'tuko', sessions,
    sets: d.s.map(row).map(([n, e, kg, reps, df, secs, g, cal, fl], i) => ({ id: 'c' + i.toString(36), date: numDay(+n), ex: d.ex[+e], kg: +kg / 100, reps: +reps, diff: +df, t: i,
      ...(+secs ? { secs: +secs } : {}), ...(+g ? { sid: sessions[+g - 1]?.id } : {}), ...(+cal ? { cal: +cal } : {}), ...(+fl ? { floors: +fl } : {}) })) };
}

// ---------- account ----------
let acct = null;
try {
  acct = createAccount({
    app: 'fitmon', config: FIREBASE,
    read: () => pack(state),
    write: d => { state = unpack(d); tidySessions(); save(state); curId = openSess()?.id || curId; render(); toast('Log loaded from your account'); },
    fresh: d => !d.s?.length,
  });
  acct.on(s => {
    $('#syncBtn').className = 'pillbtn ' + (s.user ? s.status : '');
    $('#syncLabel').textContent = !s.user ? 'Local' : ({ syncing: 'Saving', saved: 'Saved', error: 'Retry', conflict: 'Choose' }[s.status] || 'Saved');
    $('#signIn').hidden = !!s.user;
    $('#signOut').hidden = !s.user;
    const why = s.status === 'error' && s.error ? (/permission/i.test(s.error)
      ? ` Saving was refused (${s.error}): the Firestore rules in the Firebase console need 'fitmon' in their app list, then Publish.`
      : ` Saving failed: ${s.error}.`) : '';
    $('#acctText').textContent = s.user
      ? `Signed in as ${s.user.email || s.user.name}. Your log is copied to your account a few seconds after each change.${why}`
      : 'Sign in to keep your log on every device. Same account as Farm Hop and the other Fun by Tuko games. Without it, FitMon saves on this phone.';
    if (s.status === 'conflict' && s.conflict && !$('#conflict').open) {
      const a = unpack(s.conflict.account), dv = unpack(s.conflict.device);
      $('#conflictInfo').textContent = `Account: ${a.sets.length} sets. This phone: ${dv.sets.length} sets.`;
      $('#conflict').showModal();
    }
  });
} catch (e) { console.warn(e); $('#syncBtn').hidden = true; }
$('#conflict').addEventListener('close', () => { const v = $('#conflict').returnValue; if (v === 'account' || v === 'device') acct.keep(v); });
$('#syncBtn').onclick = () => { go('me'); acct?.prepare(); if (acct?.state.status === 'error') { toast('Saving failed: ' + (acct.state.error || 'unknown') + ' · retrying'); acct.flush(); } };
$('#signIn').onclick = () => acct?.signIn().catch(() => toast('Google sign-in didn’t finish'));
$('#signIn').onpointerenter = () => acct?.prepare();
$('#signOut').onclick = () => acct?.signOut();

// ---------- little helpers ----------
function clock(secs) { secs = Math.max(0, Math.round(secs)); return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'); }
function unclock(v) {
  v = String(v).trim();
  if (!v) return 0;
  const m = v.match(/^(\d+)(?::(\d{1,2}))?$/);
  if (!m) return null;
  return m[2] == null ? +m[1] : +m[1] * 60 + +m[2];   // "90" is 90 seconds, "1:30" too
}
// Cardio machines are timed, not weighed or counted: a set is its time (kg 0, reps 1), and the
// treadmill and stair climber also take calories burned, the stair climber floors climbed.
// Weight machines (Seated Row included) keep weight and reps; push-ups, pull-ups and sit-ups keep reps.
const CARDIO = /tread|\brun|jog|walk|ellip|stair|step ?mill|bike|cycl|spin|rowing|rower|row(ing)? machine|\berg\b|cardio|arc trainer/i;
const isCardio = ex => CARDIO.test(ex || '');
const extras = ex => ({ cal: /tread|stair|step ?mill/i.test(ex || ''), floors: /stair|step ?mill/i.test(ex || '') });
const timed = s => !s.kg && s.reps <= 1 && (s.secs || isCardio(s.ex));
const cardioBits = s => [s.cal && `${s.cal} cal`, s.floors && `${s.floors} fl`].filter(Boolean);
const label = s => timed(s) ? [clock(s.secs || 0), ...cardioBits(s)].join(' · ') : (s.kg ? shown(s.kg, state.units) + unitLabel(state.units) + ' × ' : '') + s.reps;
const big = kg => Math.round(+shown(kg, state.units)).toLocaleString();
const colOf = s => DIFF[s.diff]?.col || DIFF[3].col;
function nice(d, short) {
  const dt = new Date(d + 'T12:00'), y = new Date(); y.setDate(y.getDate() - 1);
  if (d === today()) return 'Today';
  if (d === ymd(y)) return 'Yesterday';
  const yr = dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return dt.toLocaleDateString(undefined, short ? { month: 'short', day: 'numeric', year: yr } : { weekday: 'short', month: 'short', day: 'numeric', year: yr });
}
function toast(msg, action, fn) {
  const t = $('#toast');
  t.querySelector('span').textContent = msg;
  const b = t.querySelector('button'); b.textContent = action || ''; b.onclick = () => { t.classList.remove('on'); fn?.(); };
  t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), action ? 5000 : 2200);
}
// Pixel faces for the five feelings, on an 8x8 grid (from the first FitMon).
function feelIcon(d) {
  const px = [], on = (x, y) => px.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
  if (d === 5) [[1, 2], [3, 2], [2, 3], [1, 4], [3, 4], [4, 2], [6, 2], [5, 3], [4, 4], [6, 4]].forEach(p => on(...p));
  else if (d === 4) [[1, 2], [2, 3], [1, 4], [6, 2], [5, 3], [6, 4]].forEach(p => on(...p));
  else [[2, 2], [2, 3], [5, 2], [5, 3]].forEach(p => on(...p));
  ({ 1: [[1, 5], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5]], 2: [[2, 5], [3, 6], [4, 6], [5, 5]], 3: [[2, 6], [3, 6], [4, 6], [5, 6]], 4: [[2, 6], [3, 5], [4, 6], [5, 5]], 5: [[3, 6], [4, 6], [3, 7], [4, 7]] }[d]).forEach(p => on(...p));
  return `<svg viewBox="0 0 8 8" fill="#2e2230" shape-rendering="crispEdges">${px.join('')}</svg>`;
}
function feelPicker(box, nameEl, get, set) {
  box.innerHTML = [1, 2, 3, 4, 5].map(d => `<button type="button" data-feel="${d}" style="background:${DIFF[d].col}" aria-label="${DIFF[d].name}">${feelIcon(d)}</button>`).join('');
  const paint = () => {
    box.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.feel === get()));
    nameEl.textContent = get() ? DIFF[get()].name.toUpperCase() : '';
  };
  box.onclick = e => { const b = e.target.closest('[data-feel]'); if (b) { set(+b.dataset.feel); paint(); } };
  paint();
  return paint;
}

// A yes/no question on the device's own screen; resolves true for yes.
function ask(title, text, yes = 'Delete', no = 'Keep it', danger = true) {
  $('#askTitle').textContent = title; $('#askText').textContent = text;
  $('#askYes').textContent = yes; $('#askNo').textContent = no;
  $('#askYes').classList.toggle('del', danger);   // red for deleting, the device's own button otherwise
  $('#askText').hidden = !text;
  const d = $('#ask'); d.returnValue = ''; d.showModal(); $('#askNo').focus();
  return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }));
}
const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>';

// ---------- the device ----------
const hopper = new Hopper($('#spr'), buddy(state.buddy).id);
// The collapsed LCD (on a phone, while the calendar's open): same hopper, same move, same HUD.
const miniHopper = new Hopper($('#miniSpr'), buddy(state.buddy).id);
const noIds = h => h.replace(/ id="[^"]*"/g, '');
function mirror() { $('#mL').innerHTML = noIds($('#hudL').innerHTML); $('#mR').innerHTML = noIds($('#hudR').innerHTML); }
const PHONE = matchMedia('(max-width: 700px)');
function compact() {   // collapse the LCD for the calendar, on a phone-sized screen
  $('#app').classList.toggle('compact', view === 'home' && homeView === 'cal' && PHONE.matches);
  $('#app').classList.toggle('timing', view === 'active' && !!active);   // the gym takes the screen while a set runs
}
PHONE.addEventListener?.('change', compact);
setInterval(() => { if ($('#app').classList.contains('compact')) mirror(); }, 250);   // the clocks tick in both
let sayT = 0, sayDefault = '', flashing = false;
function say(msg, ms = 3200) {
  const s = $('#say');
  s.textContent = msg.toUpperCase(); s.hidden = false; flashing = true;
  clearTimeout(sayT);
  sayT = setTimeout(() => { flashing = false; s.textContent = sayDefault; s.hidden = !sayDefault; }, ms);
}
function hop() { const l = $('#device .lcd'); l.classList.remove('hop'); void l.offsetWidth; l.classList.add('hop'); }
function device({ hudL = '', hudR = '', line = '', tag = '', move = 'idle', diff = 0, banner = null }) {
  $('#banner').hidden = !banner;
  if (banner) { $('#bnEx').textContent = banner.ex.toUpperCase(); $('#actTarget').textContent = banner.goal; }
  $('#hudL').innerHTML = hudL;
  $('#hudR').innerHTML = hudR;
  sayDefault = line.toUpperCase();
  if (!flashing) { $('#say').textContent = sayDefault; $('#say').hidden = !sayDefault; }
  $('#tag').textContent = tag.toUpperCase(); $('#tag').hidden = !tag;
  hopper.set(buddy(state.buddy).id, move, diff);
  miniHopper.set(buddy(state.buddy).id, move, diff);
  mirror();
  const L = level(xpOf(state.sets));
  $('#capText').textContent = 'LV ' + L.lv;
  $('#xpFill').style.width = Math.round(100 * L.into / L.need) + '%';
}

// ---------- the set in progress ----------
// Kept so a reload or a locked phone doesn't lose the timer.
const ACTIVE = 'fitmon-active';
let active = (() => { try { return JSON.parse(localStorage.getItem(ACTIVE)); } catch { return null; } })();
const keepActive = () => { try { active ? localStorage.setItem(ACTIVE, JSON.stringify(active)) : localStorage.removeItem(ACTIVE); } catch { } };
// Sessions: state.sessions holds each one { id, date, t0, end } (end null while it's open), and
// each set logged in one carries its sid. Sets without one (imported days, older logs) count as
// one session per day, id 'd:<date>'.
const sidOf = x => x.sid || 'd:' + x.date;
function tidySessions() {
  state.sessions = (state.sessions || []).map(x => ({ ...x, id: x.id || sidFor(x.t0), end: x.end ?? null }));
  try {   // the open session used to live on its own
    const o = JSON.parse(localStorage.getItem('fitmon-session'));
    if (o && !state.sessions.some(x => !x.end)) state.sessions.push({ id: sidFor(o.t0), date: o.date, t0: o.t0, end: null });
    localStorage.removeItem('fitmon-session');
  } catch { }
  // Sets logged during a session before sets knew their session: put them in it.
  for (const x of state.sessions) for (const y of state.sets)
    if (!y.sid && y.date === x.date && (y.t || 0) >= x.t0 && (!x.end || y.t <= x.end)) y.sid = x.id;
}
tidySessions(); save(state);
const openSess = () => state.sessions.find(x => !x.end);
function allSessions() {   // newest first, each with its sets
  const m = new Map(state.sessions.map(x => [x.id, { ...x, sets: [] }]));
  for (const y of state.sets) {
    const id = sidOf(y);
    if (!m.has(id)) m.set(id, { id, date: y.date, t0: 0, end: 0, sets: [] });
    m.get(id).sets.push(y);
  }
  for (const x of m.values()) x.sets.sort(byDate);
  return [...m.values()].sort((a, b) => a.date === b.date ? (b.t0 || 0) - (a.t0 || 0) : a.date < b.date ? 1 : -1);
}
const sessById = id => allSessions().find(x => x.id === id) || { id, date: id?.startsWith('d:') ? id.slice(2) : today(), t0: 0, end: 0, sets: [] };
let curId = openSess()?.id || null;   // the session on screen
const curDate = () => sessById(curId).date;
const live = () => !!openSess() && curId === openSess().id;
if (active) { view = 'active'; curId = active.sid || 'd:' + active.date; }
let draft = null;   // the set being set up: { ex, kg, reps }

// ---------- views ----------
function go(v) {
  if (v === 'active' && !active) v = 'home';
  view = v;
  render();
  $('#main').scrollTo(0, 0);
}
const PARENT = { session: 'home', setup: 'session', active: 'session', history: 'home', progress: 'home', me: 'home' };
$('#back').onclick = () => go(view === 'setup' && active ? 'active' : PARENT[view] || 'home');
$('#gear').onclick = () => go('me');
$('#toHistory').onclick = () => go('history');
$('#toProgress').onclick = () => go('progress');

function render() {
  applyTheme(buddy(state.buddy).id);   // the whole device takes its hopper's colours
  $$('.view').forEach(v => v.hidden = v.id !== 'view-' + view);
  const top = view === 'home';
  $('#word').hidden = !top; $('#back').hidden = top;
  $('#backLabel').textContent = PARENT[view] === 'session' ? (live() ? 'Session' : nice(curDate(), true)) : 'Home';
  $('#device').hidden = !['home', 'session', 'setup', 'active'].includes(view);
  $('#devHome').hidden = view !== 'home';
  $('#devSession').hidden = view !== 'session';
  $('#gear').hidden = view === 'me';
  $('#delSession').hidden = view !== 'session';
  $$('.unit').forEach(u => u.textContent = unitLabel(state.units));
  $('#exList').replaceChildren(...exercises(state.sets).map(x => el('option', { value: x })));
  ({ home: renderHome, session: renderSession, setup: renderSetup, active: renderActive, history: renderHistory, progress: renderProgress, me: renderMe }[view])();
  renderDock();
  updateWake();
  compact();
  tourCheck();
}

function renderDock() {   // Start and Log It, in the device's button slot
  const b = $('#dockBtn');
  $('#devDock').hidden = !(view === 'setup' || view === 'active');
  if (view === 'setup') { b.innerHTML = ICON.play + ' Start'; b.className = 'lcdbtn'; }
  if (view === 'active') { b.innerHTML = ICON.check + ' Log It'; b.className = 'lcdbtn ink'; }
}
$('#dockBtn').onclick = () => view === 'setup' ? start() : view === 'active' ? openConfirm() : null;

// ---------- home: start a session ----------
const dur = sec => { const m = Math.round(sec / 60), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
const at = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
function sessRow(x, all) {
  const b = el('button', { className: 'row', type: 'button' });
  const exs = new Set(x.sets.map(y => y.ex));
  const several = x.t0 && all.filter(o => o.date === x.date).length > 1;   // say which one, by its start
  const len = x.end && x.t0 ? (x.end - x.t0) / 1000 : 0;
  b.innerHTML = `${!x.end && x.t0 ? '<span class="sw" style="background:var(--pink)"></span>' : ''}<div class="main"><div class="t">${esc(nice(x.date))}${several ? ' · ' + at(x.t0) : ''}${!x.end && x.t0 ? ' · now' : ''}</div>
    <div class="s">${len >= 60 ? dur(len) + ' · ' : ''}${esc([...exs].slice(0, 3).join(' · ') || 'Nothing logged yet')}${exs.size > 3 ? ' …' : ''}</div>
    <div class="pips">${x.sets.map(y => `<i style="background:${colOf(y)}"></i>`).join('')}</div></div><div class="v">${exs.size} EX</div>`;
  b.onclick = () => { curId = x.id; go('session'); };
  return b;
}
function renderHome() {
  const all = allSessions().filter(x => x.sets.length || !x.end), done = all.filter(x => x.sets.length);
  const name = buddy(state.buddy).name, o = openSess();
  const weekAgo = ymd(new Date(Date.now() - 6 * 864e5));
  const week = done.filter(x => x.date >= weekAgo).length;
  const last = done[0]?.date;
  let line = `${name} is ready to lift!`;
  if (o) line = 'Mid-workout! Jump back in.';
  else if (last) { const n = Math.round((new Date(today() + 'T12:00') - new Date(last + 'T12:00')) / 864e5); line = n === 0 ? 'Nice work today!' : n === 1 ? 'Last session: yesterday' : `Last session: ${n} days ago`; }
  device({ hudL: `THIS WEEK<b>${week}</b>`, hudR: `TOTAL<b>${done.length}</b>`, line, move: o ? 'cheer' : 'idle' });
  const b = $('#startSession');
  if (o) { b.innerHTML = ICON.play + ' Back to session'; b.className = 'lcdbtn ink'; }
  else { b.innerHTML = ICON.play + ' Start session'; b.className = 'lcdbtn'; }
  const recent = done.filter(x => x.id !== o?.id).slice(0, 5);   // the open one is the button above
  if (recent.length) $('#recentList').replaceChildren(...recent.map(x => sessRow(x, all)));
  else $('#recentList').innerHTML = '<div class="empty">No sessions yet. Tap Start session at the gym.</div>';
  $('#toHistory').hidden = done.length <= 5;
  $('#toHistory').textContent = `All ${done.length} sessions`;
  $$('[data-hv]').forEach(b => { b.classList.toggle('on', b.dataset.hv === homeView); b.setAttribute('aria-selected', String(b.dataset.hv === homeView)); });
  $('#recentWrap').hidden = homeView !== 'recent';
  $('#calWrap').hidden = homeView !== 'cal';
  if (homeView === 'cal') renderCal(all);
}

// ---------- home: the calendar ----------
// A week you can swipe through (or the whole month), dots on days with sessions, and the chosen
// day's sessions underneath. Weeks start on Sunday.
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
let homeView = pref('fitmon-homeview', 'recent');
let calMonth = pref('fitmon-calmonth', '') === '1';
let calSel = today();
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return ymd(x); };
const weekStart = d => addDays(d, -new Date(d + 'T12:00').getDay());
function calDays() {   // the days on screen
  if (!calMonth) { const w = weekStart(calSel); return [...Array(7)].map((_, i) => addDays(w, i)); }
  const first = calSel.slice(0, 8) + '01', start = weekStart(first);
  const days = [...Array(42)].map((_, i) => addDays(start, i));
  return days[35].slice(0, 7) === calSel.slice(0, 7) ? days : days.slice(0, 35);   // 5 or 6 rows
}
function renderCal(all = allSessions().filter(x => x.sets.length || !x.end)) {
  const byDay = new Map();
  for (const x of all) (byDay.get(x.date) || byDay.set(x.date, []).get(x.date)).push(x);
  const days = calDays(), t = today(), month = calSel.slice(0, 7);
  const sel = new Date(calSel + 'T12:00');
  $('#calTitle').textContent = sel.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }).toUpperCase();
  $('#calToday').hidden = calSel === t;
  $('#calExpand').textContent = calMonth ? '▴' : '▾';
  $('#calExpand').setAttribute('aria-label', calMonth ? 'Show one week' : 'Show the whole month');
  $('#calPrev').setAttribute('aria-label', calMonth ? 'Previous month' : 'Previous week');
  $('#calNext').setAttribute('aria-label', calMonth ? 'Next month' : 'Next week');
  const grid = $('#calGrid');
  grid.className = 'calgrid' + (calMonth ? ' month' : '');
  grid.innerHTML = days.map(d => {
    const ss = byDay.get(d) || [];
    const cls = ['d', d === t && 'today', d === calSel && 'sel', calMonth && d.slice(0, 7) !== month && 'out', d > t && 'future'].filter(Boolean).join(' ');
    const dots = ss.slice(0, 3).map(x => `<i style="background:${x.sets.length ? DIFF[Math.max(...x.sets.map(y => y.diff || 3))].col : 'var(--pink)'}"></i>`).join('');
    return `<button type="button" class="${cls}" data-day="${d}" aria-label="${esc(nice(d))}${ss.length ? ', ' + ss.length + ' session' + (ss.length > 1 ? 's' : '') : ''}">${+d.slice(8)}<span class="dots">${dots}</span></button>`;
  }).join('');
  $('#calDayTitle').textContent = calSel === t ? 'Today' : nice(calSel);
  const mine = byDay.get(calSel) || [];
  if (mine.length) $('#calList').replaceChildren(...mine.map(x => sessRow(x, all)));
  else $('#calList').innerHTML = `<div class="empty">${calSel === t ? 'No session yet today.' : calSel > t ? 'Nothing here yet.' : 'No sessions this day.'}</div>`;
}
function calShift(dir) {   // a week (or a month) earlier or later, keeping the same weekday (or date)
  if (calMonth) {
    const d = new Date(calSel + 'T12:00'), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + dir);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    calSel = ymd(d);
  } else calSel = addDays(calSel, 7 * dir);
  const v = $('#calView'); v.classList.remove('slide-l', 'slide-r'); void v.offsetWidth; v.classList.add(dir > 0 ? 'slide-l' : 'slide-r');
  renderCal();
}
$$('[data-hv]').forEach(b => b.onclick = () => { homeView = b.dataset.hv; setPref('fitmon-homeview', homeView); renderHome(); compact(); });
$('#calPrev').onclick = () => calShift(-1);
$('#calNext').onclick = () => calShift(1);
$('#calToday').onclick = () => { calSel = today(); renderCal(); };
$('#calExpand').onclick = () => { calMonth = !calMonth; setPref('fitmon-calmonth', calMonth ? '1' : ''); renderCal(); };
$('#calGrid').onclick = e => { const b = e.target.closest('[data-day]'); if (b) { calSel = b.dataset.day; renderCal(); } };
{   // swipe left or right on the days
  let x0 = null, y0 = 0;
  const v = $('#calView');
  v.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  v.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) calShift(dx < 0 ? 1 : -1);
  }, { passive: true });
}
$('#startSession').onclick = () => {
  let o = openSess();
  if (!o) {   // always a new, empty session, even if there was one earlier today
    const t0 = Date.now();
    o = { id: sidFor(t0), date: today(), t0, end: null };
    state.sessions.push(o);
    save(state); acct?.changed();
  }
  curId = o.id;
  go(active ? 'active' : 'session');
};

// ---------- a session, or a past gym day ----------
const open = new Set();   // exercises expanded in the list
function renderSession() {
  const S = sessById(curId), sets = S.sets, on = live();
  const exs = new Set(sets.map(x => x.ex)), lastSet = sets[sets.length - 1];
  device({
    hudL: on ? `SESSION TIME<b id="sclock">0:00</b>` : esc(nice(S.date, true).toUpperCase()) + (S.t0 ? `<b style="font-size:16px">${esc(at(S.t0))}</b>` : ''),
    hudR: `DONE<b>${exs.size}</b>`,
    line: sets.length ? '' : on ? 'Tap Add exercise at a machine.' : 'Nothing logged.',
    tag: lastSet ? lastSet.ex : '', move: lastSet ? moveFor(lastSet.ex) : 'idle', diff: lastSet?.diff || 0,
  });
  $('#finish').hidden = !on;
  $('#devSession').classList.toggle('two', on);
  const add = $('#addEx');
  if (active) { add.innerHTML = ICON.play + ' Back to your set'; add.className = 'lcdbtn ink'; }
  else { add.innerHTML = ICON.plus + ' Add exercise'; add.className = on ? 'lcdbtn' : 'lcdbtn dim'; }
  $('#dayTitle').textContent = on ? 'This session' : 'Logged' + (S.end && S.t0 && S.end - S.t0 >= 6e4 ? ' · ' + dur((S.end - S.t0) / 1000) : '');
  if (on) tickSession();

  const groups = new Map();
  for (const x of sets) (groups.get(x.ex) || groups.set(x.ex, []).get(x.ex)).push(x);
  const box = $('#dayList');
  if (!groups.size) { box.innerHTML = `<div class="empty">${on ? 'Nothing yet. Tap Add exercise at a machine.' : 'Nothing logged in this session.'}</div>`; return; }
  box.replaceChildren(...[...groups].reverse().flatMap(([ex, list]) => {
    const vol = list.reduce((a, x) => a + x.kg * x.reps, 0), secs = list.reduce((a, x) => a + (x.secs || 0), 0);
    const cal = list.reduce((a, x) => a + (x.cal || 0), 0), fl = list.reduce((a, x) => a + (x.floors || 0), 0);
    const topSet = list.reduce((m, x) => x.kg > m.kg ? x : m, list[0]);
    const row = el('button', { className: 'row' + (open.has(ex) ? ' open' : ''), type: 'button' });
    row.innerHTML = `<span class="sw" style="background:${colOf(list[list.length - 1])}"></span>
      <div class="main"><div class="t">${esc(ex)}</div>
        <div class="s">${list.length} ${list.length === 1 ? 'set' : 'sets'}${vol ? ' · ' + big(vol) + ' ' + unitLabel(state.units) : ''}${secs ? ' · ' + clock(secs) : ''}</div>
        <div class="sets">${list.map(x => `<i style="background:${colOf(x)}"></i>`).join('')}</div></div>
      <div class="v">${esc(topSet.kg ? label(topSet) : list.every(timed) ? [clock(secs), cal && cal + ' cal', fl && fl + ' fl'].filter(Boolean).join(' · ') : list.map(x => x.reps).join(' '))}</div>`;
    row.onclick = () => { open.has(ex) ? open.delete(ex) : open.add(ex); renderSession(); };
    const hist = el('div', { className: 'hist' }, list.map((x, i) => {
      const h = el('button', { type: 'button' });
      h.innerHTML = `<i style="background:${colOf(x)}"></i><span>Set ${i + 1}${x.secs && !timed(x) ? ` · ${clock(x.secs)}` : ''}</span><b>${esc(label(x))}</b>`;
      h.onclick = () => edit(x);
      return h;
    }), el('div', { className: 'histfoot' },
      Object.assign(el('button', { type: 'button', className: 'again', textContent: '+ Another set' }), { onclick: () => active ? go('active') : setup(ex) }),
      Object.assign(el('button', { type: 'button', className: 'trash', innerHTML: TRASH, title: 'Delete ' + ex, ariaLabel: 'Delete ' + ex + ' from this session' }), { onclick: () => deleteExercise(ex, list) })));
    return [row, hist];
  }));
}
let sclockT = 0;
function tickSession() {   // the session clock: h:mm:ss once past an hour
  clearTimeout(sclockT);
  const c = document.getElementById('sclock');
  const o = openSess();
  if (!c || !o || view !== 'session') return;
  const sec = Math.max(0, Math.floor((Date.now() - o.t0) / 1000)), h = Math.floor(sec / 3600);
  c.textContent = h ? `${h}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}` : clock(sec);
  sclockT = setTimeout(tickSession, 1000);
}
$('#addEx').onclick = () => active ? go('active') : openPicker();

// ---------- deleting ----------
async function deleteExercise(ex, list) {
  const n = list.length;
  if (!await ask(`Delete ${ex}?`, `Its ${n} ${n === 1 ? 'set' : 'sets'} in this session will be removed.`)) return;
  const gone = new Set(list.map(x => x.id)), kept = list.slice();
  state.sets = state.sets.filter(x => !gone.has(x.id));
  open.delete(ex);
  commit();
  toast(`Deleted ${ex}`, 'Undo', () => { state.sets.push(...kept); commit(); });
}
$('#delSession').onclick = async () => {
  const S = sessById(curId), n = S.sets.length, exs = new Set(S.sets.map(x => x.ex)).size;
  const when = nice(S.date, true) + (S.t0 ? ' · ' + at(S.t0) : '');
  if (!await ask('Delete this session?', `${when}: ${exs} ${exs === 1 ? 'exercise' : 'exercises'}, ${n} ${n === 1 ? 'set' : 'sets'}. This can be undone for a few seconds after.`)) return;
  const ids = new Set(S.sets.map(x => x.id)), keptSets = S.sets.slice();
  const keptSess = state.sessions.find(x => x.id === S.id);
  state.sets = state.sets.filter(x => !ids.has(x.id));
  state.sessions = state.sessions.filter(x => x.id !== S.id);
  if (active && (active.sid || 'd:' + active.date) === S.id) { active = null; keepActive(); }   // its running set goes with it
  view = 'home';
  commit();
  toast('Session deleted', 'Undo', () => { state.sets.push(...keptSets); if (keptSess) state.sessions.push(keptSess); commit(); });
};
$('#finish').onclick = async () => {
  if (active) { toast('Log or cancel your set first'); return go('active'); }
  const o = openSess();
  if (!o) return go('home');
  if (!await ask('Done with your gym session?', '', "I'M DONE!", 'KEEP GOING', false)) return;
  if (openSess() !== o) return;
  const n = new Set(state.sets.filter(x => x.sid === o.id).map(x => x.ex)).size;
  if (n) o.end = Date.now();
  else state.sessions = state.sessions.filter(x => x !== o);   // an empty session leaves nothing behind
  view = 'home';
  commit();
  acct?.flush();
  toast(n ? `Session saved · ${n} exercise${n === 1 ? '' : 's'}` : 'Session closed');
};

// ---------- Add exercise: the picker ----------
function olderSessions() {   // the sessions before the one on screen, newest first
  const all = allSessions(), i = all.findIndex(x => x.id === curId), S = sessById(curId);
  return i >= 0 ? all.slice(i + 1) : all.filter(x => x.date < S.date || (x.date === S.date && (x.t0 || 0) < (S.t0 || 0)));
}
function lastOf(ex) {
  const xs = state.sets.filter(s => s.ex === ex).sort(byDate);
  return xs[xs.length - 1] || null;
}
function openPicker() {
  $('#q').value = '';
  fillPicker();
  $('#picker').showModal();
}
function fillPicker() {
  const q = $('#q').value.trim(), ql = q.toLowerCase();
  const used = {}; for (const s of state.sets) if (!used[s.ex] || s.date > used[s.ex]) used[s.ex] = s.date;
  const doneHere = new Set(sessById(curId).sets.map(s => s.ex));
  // Up next: what you did in the session before this one, not done yet in this one.
  const prev = olderSessions().find(x => x.sets.length);
  const upNext = prev ? [...new Set(prev.sets.map(s => s.ex))].filter(x => !doneHere.has(x)) : [];
  const known = new Map();
  for (const n of [...V1_NAMES, ...exercises(state.sets)]) known.set(n.toLowerCase(), canonical(state.sets, n));
  const all = [...known.values()].filter(n => !upNext.includes(n))
    .sort((a, b) => (used[b] || '').localeCompare(used[a] || '') || a.localeCompare(b));
  const match = n => !ql || n.toLowerCase().includes(ql);
  const row = n => {
    const p = lastOf(n);
    return `<button class="row pickrow" type="button" data-pick="${esc(n)}">${p ? `<span class="sw" style="background:${colOf(p)}"></span>` : ''}
      <div class="main"><div class="t">${esc(n)}</div></div><div class="v">${p ? esc(label(p)) : ''}</div></button>`;
  };
  let html = '';
  if (q && !known.has(ql)) html += `<button class="row new" type="button" data-pick="${esc(q.replace(/\s+/g, ' '))}"><div class="main"><div class="t">+ Add “${esc(q)}”</div><div class="s">A new exercise</div></div></button>`;
  const un = upNext.filter(match), al = all.filter(match);
  if (un.length) html += `<div class="sec">Up next · like last time</div>` + un.map(row).join('');
  if (al.length) html += (un.length ? `<div class="sec">Everything</div>` : '') + al.map(row).join('');
  $('#pickList').innerHTML = html || '<div class="empty">No match.</div>';
}
$('#q').oninput = fillPicker;
$('#q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#pickList [data-pick]')?.click(); } };
$('#pickList').onclick = e => {
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  e.preventDefault();
  $('#picker').close();
  setup(canonical(state.sets, b.dataset.pick));
};

// ---------- set up ----------
function setup(ex) {
  const last = lastOf(ex);
  draft = isCardio(ex)
    ? { ex, cardio: true, kg: 0, reps: 1, min: last?.secs ? Math.max(1, Math.round(last.secs / 60)) : 20 }   // a time to aim for
    : { ex, kg: last ? last.kg : 0, reps: last ? last.reps : 12 };
  go('setup');
}
function previousTime(ex) {   // this exercise's sets in the last session before this one that had it
  for (const x of olderSessions()) { const xs = x.sets.filter(s => s.ex === ex); if (xs.length) return xs; }
  return null;
}
function renderSetup() {
  if (!draft) { view = 'session'; return renderSession(); }
  const prev = previousTime(draft.ex), last = lastOf(draft.ex);
  device({ hudL: `<span style="font-size:13px">${esc(draft.ex.toUpperCase())}</span>`, hudR: last ? '' : 'NEW!', move: moveFor(draft.ex), diff: last?.diff || 0 });
  $('#wInput').value = draft.kg ? shown(draft.kg, state.units) : '0';
  $('#rInput').value = draft.reps;
  $('#tInput').value = draft.min ?? '';
  $('#wRow').hidden = $('#rRow').hidden = !!draft.cardio;
  $('#tRow').hidden = !draft.cardio;
  const box = $('#lastTime');
  if (prev) {
    box.replaceChildren(el('span', { textContent: `Last time · ${nice(prev[0].date, true)}` }), ...prev.map(s => {
      const b = el('button', { type: 'button' }); b.innerHTML = `<i style="background:${colOf(s)}"></i>${esc(label(s))}`;
      b.onclick = () => { if (draft.cardio) draft.min = Math.max(1, Math.round((s.secs || 0) / 60)) || draft.min; else { draft.kg = s.kg; draft.reps = s.reps; } renderSetup(); };
      return b;
    }));
  } else box.textContent = 'First time logging this one';
  const done = sessById(curId).sets.filter(s => s.ex === draft.ex);
  $('#exTodayHead').hidden = !done.length;
  $('#exTodayHead').textContent = 'Done this session';
  $('#exToday').replaceChildren(...done.map((s, i) => {
    const b = el('button', { className: 'row', type: 'button' });
    b.innerHTML = `<span class="sw" style="background:${colOf(s)}"></span><div class="main"><div class="t">Set ${i + 1}</div><div class="s">${DIFF[s.diff].name}${s.secs ? ' · ' + clock(s.secs) : ''}</div></div><div class="v">${esc(label(s))}</div>`;
    b.onclick = () => edit(s);
    return b;
  }));
}
function bump(k, dir) {
  if (!draft) return;
  if (k === 'w') draft.kg = Math.max(0, toKg(Math.round((+shown(draft.kg, state.units) + dir * step(state.units)) * 2) / 2, state.units));
  else if (k === 't') draft.min = Math.max(0, (draft.min || 0) + dir);
  else draft.reps = Math.max(0, draft.reps + dir);
  $('#wInput').value = draft.kg ? shown(draft.kg, state.units) : '0';
  $('#rInput').value = draft.reps;
  $('#tInput').value = draft.min ?? '';
  navigator.vibrate?.(8);
}
// steppers: tap to step, hold to keep going
let hold = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-step]'); if (!b) return;
  e.preventDefault();
  const k = b.dataset.step, d = +b.dataset.dir; bump(k, d);
  let n = 0; hold = setTimeout(function rep() { bump(k, d); n++; hold = setTimeout(rep, n > 6 ? 70 : 140); }, 420);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) document.addEventListener(ev, () => { clearTimeout(hold); hold = null; });
for (const id of ['#wInput', '#rInput', '#tInput']) {
  $(id).addEventListener('focus', e => e.target.select());
  $(id).addEventListener('change', e => {
    const v = parseFloat(e.target.value.replace(',', '.'));
    if (!isNaN(v) && draft) {
      if (id === '#wInput') draft.kg = Math.max(0, toKg(v, state.units));
      else if (id === '#tInput') draft.min = Math.max(0, Math.round(v));
      else draft.reps = Math.max(0, Math.round(v));
    }
    renderSetup();
  });
}

// ---------- Start → doing it → Log It ----------
function start() {
  document.activeElement?.blur?.();
  if (!draft || (!draft.cardio && !(draft.reps > 0))) { say('Reps need to be more than 0'); return; }
  const last = lastOf(draft.ex);
  const S = sessById(curId);
  active = { ex: draft.ex, kg: draft.kg, reps: draft.reps, date: S.date, ...(S.id.startsWith('d:') ? {} : { sid: S.id }), start: Date.now(), diff: last?.diff || 3,
    ...(draft.cardio ? { cardio: true, goal: (draft.min || 0) * 60 } : {}) };
  keepActive();
  go('active');
  say(`Go! ${draft.ex}`, 1800);
}
let clockT = 0;
function renderActive() {
  const n = sessById(active.sid || 'd:' + active.date).sets.filter(s => s.ex === active.ex).length + 1;
  const goal = active.cardio ? (active.goal ? `GOAL ${Math.round(active.goal / 60)} MIN` : 'NO TIME GOAL')
    : (active.kg ? shown(active.kg, state.units) + ' ' + unitLabel(state.units) + ' × ' : '') + active.reps + ' REPS';
  device({ hudL: `EXERCISE TIME<b id="clock">0:00</b>`, hudR: `SET<b>${n}</b>`, move: moveFor(active.ex), diff: 0, banner: { ex: active.ex, goal } });
  tick();
}
function tick() {
  clearTimeout(clockT);
  const c = document.getElementById('clock');
  if (!c || view !== 'active' || !active) return;
  const gone = (Date.now() - active.start) / 1000;
  c.textContent = clock(gone);
  if (active.cardio && active.goal && gone >= active.goal && !active.hit) {   // the time goal, reached
    active.hit = true; keepActive(); hop(); navigator.vibrate?.([60, 40, 60]); say('Goal reached! Keep going or Log It');
  }
  clockT = setTimeout(tick, 1000 - (Date.now() - active.start) % 1000);
}
$('#cancelSet').onclick = async () => {
  if (!active || !await ask('Cancel this set?', 'Nothing gets logged.', 'CANCEL SET', 'KEEP GOING')) return;
  if (!active) return;
  draft = active.cardio ? { ex: active.ex, cardio: true, kg: 0, reps: 1, min: Math.round((active.goal || 0) / 60) } : { ex: active.ex, kg: active.kg, reps: active.reps };
  active = null; keepActive();
  go('setup');
};

let cfDiff = 3;
const paintCf = feelPicker($('#cfDiff'), $('#cfDiffName'), () => cfDiff, n => { cfDiff = n; });
function openConfirm() {
  if (!active) return;
  active.secs = Math.round((Date.now() - active.start) / 1000);
  $('#cfTitle').textContent = active.ex;
  $('#cfW').value = active.kg ? shown(active.kg, state.units) : '0';
  $('#cfR').value = active.reps;
  $('#cfT').value = clock(active.secs);
  const x = extras(active.ex), c = active.cardio;
  $('#cfWBox').hidden = $('#cfRBox').hidden = !!c;
  $('#cfCalBox').hidden = !x.cal; $('#cfFlBox').hidden = !x.floors;
  $('#cfCal').value = ''; $('#cfFl').value = '';
  cfDiff = active.diff || 3; paintCf();
  $('#confirm').showModal();
  document.activeElement?.blur?.();   // don't let the dialog focus the first face: only the chosen one is lit
}
$('#confirm').addEventListener('close', () => {
  if ($('#confirm').returnValue !== 'save' || !active) return;
  const c = active.cardio, secs = unclock($('#cfT').value), reps = c ? 1 : Math.round(+$('#cfR').value);
  if (!(reps > 0) || secs == null || (c && !secs)) { toast(!(reps > 0) ? 'Reps need to be more than 0' : 'Time looks like 25:00'); return; }
  const ex = active.ex, kg = c ? 0 : toKg(+$('#cfW').value.replace(',', '.') || 0, state.units);
  const x = extras(ex), cal = x.cal ? Math.max(0, Math.round(+$('#cfCal').value || 0)) : 0, floors = x.floors ? Math.max(0, Math.round(+$('#cfFl').value || 0)) : 0;
  const before = level(xpOf(state.sets)).lv;
  const bestBefore = Math.max(0, ...state.sets.filter(s => s.ex === ex).map(s => e1rm(s.kg, s.reps)));
  const set = { id: uid(), date: active.date, ex, kg, reps, diff: cfDiff, t: Date.now(), ...(secs ? { secs } : {}), ...(active.sid ? { sid: active.sid } : {}),
    ...(cal ? { cal } : {}), ...(floors ? { floors } : {}) };
  state.sets.push(set);
  active = null; keepActive();
  curId = sidOf(set);
  draft = null;
  open.add(ex);   // back on the session, with this exercise's sets showing
  view = 'session';
  $('#main').scrollTo(0, 0);
  commit();
  hop();
  toast(`Logged ${ex}`, 'Undo', () => { state.sets = state.sets.filter(x => x.id !== set.id); commit(); });
  const after = level(xpOf(state.sets)).lv;
  if (after > before) say(`Level up! ${buddy(state.buddy).name} is LV ${after}`);
  else if (kg && bestBefore && e1rm(kg, reps) > bestBefore) say(`New best: ${label(set)}!`);
  else if (c) say(cal ? `${cal} calories. Nice work!` : cfDiff === 5 ? 'Gave it everything. Rest up!' : 'Nice cardio!');
  else say(cfDiff <= 2 ? 'Smooth! More weight next time?' : cfDiff === 5 ? 'Gave it everything. Rest up!' : 'Nice set!');
});

// ---------- edit a logged set ----------
let editing = null, edDiff = 3;
const paintEd = feelPicker($('#edDiff'), $('#edDiffName'), () => edDiff, n => { edDiff = n; });
function edit(s) {
  editing = s;
  $('#edTitle').textContent = nice(s.date, true);
  $('#edEx').value = s.ex;
  $('#edW').value = s.kg ? shown(s.kg, state.units) : '0';
  $('#edR').value = s.reps;
  $('#edT').value = s.secs ? clock(s.secs) : '';
  const x = extras(s.ex), c = timed(s);
  $('#edWBox').hidden = $('#edRBox').hidden = !!c;
  $('#edCalBox').hidden = !x.cal; $('#edFlBox').hidden = !x.floors;
  $('#edCal').value = s.cal || ''; $('#edFl').value = s.floors || '';
  edDiff = s.diff; paintEd();
  $('#editor').showModal();
  if (document.activeElement?.closest?.('.feel')) document.activeElement.blur();
}
$('#editor').addEventListener('close', () => {
  const v = $('#editor').returnValue, s = editing;
  editing = null;
  if (!s) return;
  if (v === 'delete') {
    state.sets = state.sets.filter(x => x.id !== s.id); commit();
    toast('Set deleted', 'Undo', () => { state.sets.push(s); commit(); });
  }
  if (v === 'save') {
    const ex = canonical(state.sets.filter(x => x !== s), $('#edEx').value), secs = unclock($('#edT').value);
    const c = isCardio(ex) || ($('#edWBox').hidden && timed(s)), reps = c ? 1 : Math.round(+$('#edR').value);
    if (!ex || !(reps > 0)) return;
    Object.assign(s, { ex, reps, kg: c ? 0 : toKg(+$('#edW').value.replace(',', '.') || 0, state.units), diff: edDiff });
    if (secs) s.secs = secs; else if (secs === 0) delete s.secs;
    const x = extras(ex);
    for (const [k, box, inp] of [['cal', '#edCalBox', '#edCal'], ['floors', '#edFlBox', '#edFl']]) {
      const v = Math.max(0, Math.round(+$(inp).value || 0));
      if (x[k === 'cal' ? 'cal' : 'floors'] && v) s[k] = v; else delete s[k];
    }
    commit();
  }
});

// ---------- history ----------
let historyShown = 30;
function renderHistory() {
  const all = allSessions(), done = all.filter(x => x.sets.length);
  $('#histCount').textContent = done.length || '';
  const box = $('#historyList');
  if (!done.length) { box.innerHTML = '<div class="empty">Your sessions will show up here.</div>'; return; }
  const rows = done.slice(0, historyShown).map(x => sessRow(x, all));
  if (done.length > historyShown) {
    const more = el('button', { className: 'big ghost', type: 'button', textContent: `Show more (${done.length - historyShown})` });
    more.onclick = () => { historyShown += 30; renderHistory(); };
    rows.push(more);
  }
  box.replaceChildren(...rows);
}

// ---------- progress ----------
function renderProgress() {
  const box = $('#progressList'), names = exercises(state.sets);
  if (!names.length) { box.innerHTML = '<div class="empty">Log a few sets and your progress shows up here.</div>'; return; }
  const rows = names.map(ex => {
    const xs = state.sets.filter(s => s.ex === ex);
    const lastD = xs.reduce((m, s) => s.date > m ? s.date : m, '');
    const best = xs.reduce((m, s) => e1rm(s.kg, s.reps) > e1rm(m.kg, m.reps) ? s : m, xs[0]);
    const days = new Map();
    for (const s of xs) { const v = timed(s) ? s.secs : s.kg || s.reps; const p = days.get(s.date); if (!p || v > p.v) days.set(s.date, { v, s }); }
    const series = [...days].sort((a, b) => a[0] < b[0] ? -1 : 1);
    return { ex, xs, lastD, best, series };
  }).sort((a, b) => a.lastD < b.lastD ? 1 : -1);
  const u = unitLabel(state.units);
  box.replaceChildren(...rows.flatMap(r => {
    const b = el('button', { className: 'row prog', type: 'button' });
    const meta = r.best.kg ? `Best ${label(r.best)} · 1RM ~${Math.round(+shown(e1rm(r.best.kg, r.best.reps), state.units))}${u}`
      : r.xs.every(timed) ? [`Longest ${clock(Math.max(...r.xs.map(x => x.secs || 0)))}`,
          r.xs.some(x => x.cal) && `most ${Math.max(...r.xs.map(x => x.cal || 0))} cal`,
          r.xs.some(x => x.floors) && `${Math.max(...r.xs.map(x => x.floors || 0))} floors`].filter(Boolean).join(' · ')
      : `Best ${r.best.reps} reps`;
    b.innerHTML = `<span class="sw" style="background:${colOf(r.xs[r.xs.length - 1])}"></span><div class="main"><div class="t">${esc(r.ex)}</div><div class="s">${esc(meta)}</div></div>`;
    const cv = el('canvas', { className: 'spark' });
    spark(cv, r.series.slice(-24).map(d => d[1].v));
    b.append(cv);
    b.onclick = () => b.classList.toggle('open');
    const hist = el('div', { className: 'hist' }, r.series.slice(-8).reverse().map(([d, { s }]) => {
      const h = el('button', { type: 'button' });
      h.innerHTML = `<i style="background:${colOf(s)}"></i><span>${esc(nice(d, true))}</span><b>${esc(label(s))}</b>`;
      h.onclick = () => { curId = sidOf(s); go('session'); };
      return h;
    }));
    return [b, hist];
  }));
}
function spark(cv, ys) {   // chunky lime pixels, like the LCD
  const W = 48, H = 18; cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement);
  g.fillStyle = css.getPropertyValue('--lime').trim() || '#e6ff9a';
  if (ys.length < 2) { g.fillRect(W - 4, H / 2 - 1, 3, 3); return; }
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const pt = i => [Math.round(1 + i * (W - 3) / (ys.length - 1)), Math.round(H - 2 - (hi === lo ? .5 : (ys[i] - lo) / (hi - lo)) * (H - 4))];
  for (let i = 1; i < ys.length; i++) {
    const [x0, y0] = pt(i - 1), [x1, y1] = pt(i), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) g.fillRect(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), 1, 1);
  }
  const [x, y] = pt(ys.length - 1); g.fillStyle = css.getPropertyValue('--pink').trim() || '#ff7fb8'; g.fillRect(x - 1, y - 1, 3, 3);
}

// ---------- settings ----------
function renderMe() {
  const mount = [];
  $('#buddyPick').replaceChildren(...BUDDIES.map(b => {
    const btn = el('button', { type: 'button', className: state.buddy === b.id ? 'on' : '' });
    btn.setAttribute('role', 'radio'); btn.setAttribute('aria-checked', String(state.buddy === b.id)); btn.setAttribute('aria-label', b.name);
    const cv = el('canvas');
    btn.append(cv, el('span', { textContent: b.name }));
    const t = themeFor(b.id);   // each tile is a little window onto that hopper's own device
    for (const k of ['--wall', '--wall-d', '--stripe', '--stripe2', '--floor', '--floor-d', '--lcd-ink']) btn.style.setProperty(k, t[k]);
    btn.style.setProperty('--tile-shell', t['--shell']);
    mount.push(() => new Hopper(cv, b.id, state.buddy === b.id ? 'cheer' : 'idle'));   // once it's on the page
    btn.onclick = () => { state.buddy = b.id; commit(); toast(`${b.name} is your hopper`); };
    return btn;
  }));
  mount.forEach(f => f());
  $$('[data-units]').forEach(b => {
    b.classList.toggle('on', state.units === b.dataset.units);
    b.onclick = () => { state.units = b.dataset.units; commit(); };
  });
}

// ---------- spreadsheet import ----------
let tables = [], cur = null, plan = null;
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (/\.xlsx$/i.test(f.name)) {   // Tucker's tracker: dates across row 1, exercises down column A
    try {
      const days = await readTrackerSheet(f);
      if (days.length) return importSets(trackerSets(days), false);
    } catch (err) { console.warn('not the tracker layout', err); }
  }
  try { tables = await readFile(f); }
  catch (err) { console.warn(err); toast('Couldn’t read that file'); return; }
  if (!tables.length) { toast('That file looks empty'); return; }
  $('#mapSheet').replaceChildren(...tables.map((t, i) => el('option', { value: i, textContent: t.name })));
  $('#sheetRow').hidden = tables.length < 2;
  const scored = tables.map((t, i) => [Object.keys(guess(t).map).length, i]).sort((a, b) => b[0] - a[0]);
  pickSheet(scored[0][1]);
  $('#mapReplace').checked = false;
  $('#mapper').showModal();
};
$('#mapSheet').onchange = e => pickSheet(+e.target.value);
function pickSheet(i) {
  cur = tables[i];
  $('#mapSheet').value = i;
  plan = guess(cur);
  $('#mapUnits').value = plan.units;
  const colName = j => 'Column ' + String.fromCharCode(65 + (j % 26));
  const opts = key => {
    const o = [el('option', { value: '', textContent: '— none —' }), ...plan.columns.map((c, j) => el('option', { value: j, textContent: c || colName(j) }))];
    if (key === 'diff') plan.columns.forEach((c, j) => o.push(el('option', { value: 'fill:' + j, textContent: 'Cell colour of ' + (c || colName(j)) })));
    return o;
  };
  $('#mapFields').replaceChildren(...FIELDS.map(f => {
    const s = el('select', { id: 'map-' + f.key }, opts(f.key));
    s.value = plan.map[f.key] ?? '';
    s.onchange = () => { plan.map[f.key] = s.value === '' ? undefined : s.value.startsWith('fill:') ? s.value : +s.value; preview(); };
    return el('label', { className: 'field' }, el('span', { textContent: f.label }), s);
  }));
  preview();
}
$('#mapUnits').onchange = e => { plan.units = e.target.value; preview(); };
function preview() {
  const { sets, skipped } = convert(cur, plan), box = $('#mapPreview');
  $('#mapGo').disabled = !sets.length;
  if (!sets.length) { box.innerHTML = 'No sets found yet. Pick at least the <b>Date</b>, <b>Exercise</b> and <b>Reps</b> columns.'; return; }
  const dates = sets.map(s => s.date).sort();
  box.innerHTML = `<b>${sets.length}</b> sets, ${new Set(sets.map(s => s.ex)).size} exercises, ${esc(nice(dates[0], true))} to ${esc(nice(dates[dates.length - 1], true))}`
    + (skipped.length ? `<br><span style="color:var(--muted)">${skipped.length} rows skipped (no date, exercise or reps)</span>` : '')
    + '<br>' + sets.slice(0, 10).map(s => `<span class="chip"><i style="background:${colOf(s)}"></i>${esc(s.ex)} ${esc(label(s))}</span>`).join('');
}
function trackerSets(days) {   // its weights are in lb
  const out = [];
  for (const day of days) day.items.forEach((it, i) => {
    const base = { date: day.date, ex: it.name.replace(/\s+/g, ' '), diff: it.d || 3, t: i * 10, src: 'import' };
    if (it.min != null) out.push({ ...base, id: uid(), kg: 0, reps: 1, secs: Math.round(it.min * 60) });
    else for (let k = 0; k < Math.max(1, it.sets || 1); k++) out.push({ ...base, id: uid() + k, kg: (it.w || 0) * LB, reps: it.reps, t: base.t + k });
  });
  return out.filter(s => s.reps > 0);
}
$('#mapper').addEventListener('close', () => {
  if ($('#mapper').returnValue !== 'go') return;
  importSets(convert(cur, plan).sets, $('#mapReplace').checked);
});
function importSets(sets, replace) {
  const key = s => [s.date, s.ex.toLowerCase(), Math.round(s.kg * 10), s.reps].join('|');
  let added = 0;
  if (replace) { state.sets = sets; added = sets.length; }
  else {
    // Re-importing the same file adds nothing twice.
    const have = new Map();
    for (const s of state.sets) have.set(key(s), (have.get(key(s)) || 0) + 1);
    for (const s of sets) {
      s.ex = canonical(state.sets, s.ex);
      const k = key(s);
      if (have.get(k)) have.set(k, have.get(k) - 1);
      else { state.sets.push(s); added++; }
    }
  }
  const days = new Set(sets.map(s => s.date)).size;
  commit();
  hop();
  toast(added ? `Imported ${added} sets from ${days} gym days` : 'Those days are already here');
}

// ---------- backup ----------
function download(name, text, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('#exportJson').onclick = () => download(`fitmon-backup-${today()}.json`, JSON.stringify(state), 'application/json');
$('#exportCsv').onclick = () => {
  const u = unitLabel(state.units), q = v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const lines = [`Date,Exercise,Weight (${u}),Reps,Difficulty,Difficulty name,Time (s),Calories,Floors`,
    ...[...state.sets].sort(byDate).map(s => [s.date, q(s.ex), shown(s.kg, state.units), s.reps, s.diff, DIFF[s.diff].name, s.secs || '', s.cal || '', s.floors || ''].join(','))];
  download(`fitmon-${today()}.csv`, lines.join('\n'), 'text/csv');
};
$('#restoreBtn').onclick = () => $('#restoreFile').click();
$('#restoreFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const next = Array.isArray(d.sets) ? { ...blank(), ...d } : Array.isArray(d.sessions) ? fromV1(d) : null;
    if (!next) throw new Error('not a FitMon backup');
    if (!confirm(`Replace this log with the backup (${next.sets.length} sets)?`)) return;
    state = next; tidySessions(); commit(); toast('Backup restored');
  } catch { toast('That isn’t a FitMon backup'); }
};
$('#wipe').onclick = () => {
  if (!confirm('Delete every set on this phone? If you’re signed in, your account copy is replaced too. Download a backup first if you might want it.')) return;
  state = { ...blank(), units: state.units, buddy: state.buddy }; commit(); toast('Fresh start!');
};

// ---------- the radio ----------
// The tuner on the LCD opens Fantasy Radio Companion's stations; the music keeps going wherever you go in the app.
// Your own stations come first. They're one list for every Fun by Tuko app with a radio.
const myStations = createStations({ builtIn: STATIONS, onChange: () => paintRadio() });
const radio = new Radio(() => [...myStations.list(), ...STATIONS]);
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const RSTAT = { off: 'OFF', connecting: 'TUNING IN…', buffering: 'BUFFERING…', playing: 'ON AIR', paused: 'PAUSED', error: 'NO SIGNAL' };
function paintRadio() {
  const on = radio.playing, s = radio.station;
  $('#tuner').classList.toggle('on', on);
  $('#tuner').setAttribute('aria-label', on && s ? `Radio: ${s.name}` : 'Radio');
  if (!$('#radio').open) return;
  $('#onair').className = 'onair ' + radio.status;
  $('#oaStatus').textContent = RSTAT[radio.status] || '';
  $('#oaName').textContent = s ? s.name : 'Nothing playing';
  $('#oaSong').textContent = radio.song || (s && on ? '' : s ? '' : 'Pick a station below.');
  $('#oaPlay').innerHTML = on ? '❚❚ Pause' : ICON.play + ' Play';
  $('#oaPlay').disabled = !s;
  $('#oaStop').disabled = radio.status === 'off';
  $('#oaVol').value = radio.volume;
  $('#oaNote').textContent = radio.status === 'error' ? 'That station isn’t answering. Try another, or try again in a bit.'
    : IOS ? 'On iPhone, the side buttons set the volume.' : '';
  const mine = myStations.list(), at = $('#stationList').scrollTop;
  const row = st => {
    const cur = st.url === s?.url;
    const b = el('button', { type: 'button', className: 'row station' + (cur ? ' cur' : '') + (st.blocked ? ' off' : '') });
    b.innerHTML = `<div class="main"><div class="t">${esc(st.name)}</div>${st.blocked ? `<div class="s">${esc(st.note)}</div>` : ''}</div>
      <div class="v">${cur ? esc(RSTAT[radio.status] || '') : st.blocked ? 'HTTP' : ''}</div>`;
    b.disabled = !!st.blocked;
    b.onclick = () => radio.play(st);
    return b;
  };
  const head = text => el('div', { className: 'sec', textContent: text });
  $('#stationList').replaceChildren(...(mine.length ? [head('Your stations'), ...mine.map(st => {
    const x = el('button', { type: 'button', className: 'stdel', innerHTML: TRASH, ariaLabel: 'Remove ' + st.name });
    x.onclick = async () => {
      if (!await ask(`Remove ${st.name}?`, acct?.state.user ? 'It goes from your list in every Fun by Tuko app.' : 'It goes from your list.', 'Remove')) return;
      if (radio.station?.url === st.url) radio.stop();
      myStations.remove(st.url);
    };
    return el('div', { className: 'mystation' }, row(st), x);
  }), head('Built in')] : []), ...STATIONS.map(row));
  $('#stationList').scrollTop = at;
  $('#asNote').textContent = !acct?.state.user ? 'Kept on this phone. Sign in under Settings to have your stations in Fantasy Radio Companion and on your other devices too.'
    : !myStations.error ? 'Saved to your account, for every Fun by Tuko app with a radio.'
    : /permission/i.test(myStations.error) ? "Kept on this phone: your account refused them. The Firestore rules in the Firebase console need 'radio' in their app list, then Publish."
    : `Kept on this phone. Couldn't reach your account (${myStations.error}); FitMon will try again.`;
}
radio.onChange = paintRadio;
$('#tuner').onclick = () => { showAdd(false); $('#radio').showModal(); paintRadio(); myStations.sync(); };
// Adding a station: its stream address, or a .pls / .m3u link.
function showAdd(on) {
  $('#asForm').hidden = !on;
  $('#asOpen').textContent = on ? 'Cancel' : '+ Add station';
  $('#asOpen').setAttribute('aria-expanded', String(on));
  $('#asUrl').value = $('#asName').value = $('#asMsg').textContent = '';
  if (on) $('#asUrl').focus();
}
async function addStation() {
  const link = $('#asUrl').value.trim(), msg = $('#asMsg');
  if (!link) { msg.textContent = 'Paste the station’s link first.'; return $('#asUrl').focus(); }
  if ($('#asGo').disabled) return;
  $('#asGo').disabled = true; msg.textContent = 'Reading the link…';
  try {
    const { added } = await myStations.addLink(link, $('#asName').value);
    if (!added.length) { msg.textContent = 'That one’s already on the list.'; return; }
    showAdd(false);
    $('#stationList').scrollTop = 0;
    $('#asMsg').textContent = added.length === 1 ? `Added ${added[0].name}. Tap it to tune in.` : `Added ${added.length} stations.`;
  } catch (e) {
    msg.textContent = { address: 'That doesn’t look like a web address.', empty: 'No stations found in that playlist.', full: 'Your list is full (200 stations). Remove one first.' }[e.message]
      || 'Couldn’t read that playlist. Try the station’s stream address instead.';
  } finally { $('#asGo').disabled = false; }
}
$('#asOpen').onclick = () => showAdd($('#asForm').hidden);
$('#asGo').onclick = addStation;
for (const id of ['#asUrl', '#asName']) $(id).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addStation(); } };   // not the page's Close
if (acct) myStations.follow(acct);
$('#oaPlay').onclick = () => radio.toggle();
$('#oaStop').onclick = () => radio.stop();
$('#oaVol').oninput = e => radio.setVolume(+e.target.value);
paintRadio();

// ---------- keep the screen on mid-set ----------
let wake = null;
async function updateWake() {
  const want = (view === 'active' && active) || (view === 'session' && live());
  try {
    if (want && !wake && 'wakeLock' in navigator) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); }
    if (!want && wake) { wake.release(); wake = null; }
  } catch { }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { updateWake(); if (view === 'active') tick(); if (view === 'session') tickSession(); } });

// ---------- start ----------
render();
if (!state.sets.length && !localStorage.getItem('fitmon-welcomed')) welcome();
setTimeout(tourCheck);   // once everything below has loaded
// ---------- first-visit tour (two steps, once) ----------
// 1: the settings cog. Tap it to open settings (step 2 follows when you come back), anywhere else for step 2.
// 2: the radio. Tap it to open the radio, anywhere else to finish.
var TOUR = 'fitmon-tour';   // missing: not seen · '1': step 1 done · 'done'
var TOUR_STEPS = {
  1: { target: '#gear', round: true, text: 'Pick a new hopper or log in with Google to track your progress.', hint: 'Tap the cog for settings · anywhere else for next' },
  2: { target: '#tuner', round: false, text: 'Need something to listen to? Try the radio!', hint: 'Tap the radio to open it · anywhere else to close' },
};
var tourStep = 0, tourHop = null, tourT = 0;
function tourState() { try { return localStorage.getItem(TOUR); } catch { return 'done'; } }
function tourSet(v) { try { localStorage.setItem(TOUR, v); } catch { } }
function tourCheck() {   // on the sessions page, with nothing else on top, show the step that's due
  if (!TOUR || tourStep || view !== 'home' || document.querySelector('dialog[open]')) return;
  const st = tourState();
  if (st === 'done') return;
  clearTimeout(tourT);
  tourT = setTimeout(() => {
    if (tourStep || view !== 'home' || document.querySelector('dialog[open]')) return;
    tourShow(st === '1' ? 2 : 1);
  }, 450);
}
function tourShow(n) {
  tourStep = n;
  const s = TOUR_STEPS[n];
  if (n === 2 && homeView === 'cal' && PHONE.matches) { homeView = 'recent'; renderHome(); compact(); }   // the radio lives on the full LCD
  $('#tourText').textContent = s.text;
  $('#tourHint').textContent = s.hint.toUpperCase();
  if (!tourHop) tourHop = new Hopper($('#tourSpr'), buddy(state.buddy).id, 'cheer');
  else tourHop.set(buddy(state.buddy).id, 'cheer');
  $('#tour').hidden = false;
  $('#tour').dataset.step = n;
  tourPlace();
}
function tourPlace() {
  if (!tourStep) return;
  const s = TOUR_STEPS[tourStep], r = $(s.target).getBoundingClientRect(), pad = 6;
  const hole = $('#tourHole'), say = $('#tourSay');
  Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
  hole.classList.toggle('round', s.round);
  const W = innerWidth, sw = Math.min(330, W - 20);
  say.style.width = sw + 'px';
  say.style.top = r.bottom + pad + 14 + 'px';
  // under the control, kept on screen; the bubble's tail points back up at it
  const left = Math.max(10, Math.min(W - sw - 10, r.left + r.width / 2 - sw / 2));
  say.style.left = left + 'px';
  say.style.setProperty('--tail', Math.max(78, Math.min(sw - 22, r.left + r.width / 2 - left)) + 'px');
}
addEventListener('resize', tourPlace);
function tourEnd(next) {
  const n = tourStep;
  tourStep = 0; $('#tour').hidden = true;
  tourSet(n === 1 ? '1' : 'done');
  next?.();
  if (n === 1 && view === 'home') tourShow(2);   // stayed here: straight on to the radio
}
$('#tour').addEventListener('click', e => {
  if (!tourStep) return;
  const r = $('#tourHole').getBoundingClientRect();
  const onIt = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (tourStep === 1) tourEnd(onIt ? () => go('me') : null);   // settings: step 2 shows when you're back here
  else tourEnd(onIt ? () => $('#tuner').click() : null);
});

// A fresh start: every hopper on the LCD. Tapping one puts the whole device in its colours at once;
// START keeps the choice and opens the sessions page.
function welcome() {
  const tiles = new Map();
  const pick = id => {
    state.buddy = id;
    applyTheme(id);
    for (const [bid, t] of tiles) {
      const on = bid === id;
      t.btn.classList.toggle('on', on); t.btn.setAttribute('aria-checked', String(on));
      t.hop?.set(bid, on ? 'cheer' : 'idle');
    }
    $('#wlName').textContent = `▶ ${buddy(id).name.toUpperCase()}`;
    $('#wlGo').textContent = `▶ START WITH ${buddy(id).name.toUpperCase()}`;
    navigator.vibrate?.(8);
  };
  $('#wlGrid').replaceChildren(...BUDDIES.map(b => {
    const btn = el('button', { type: 'button', className: 'wl-hop' });
    btn.setAttribute('role', 'radio'); btn.setAttribute('aria-label', b.name);
    const cv = el('canvas');
    btn.append(cv, el('i'), el('span', { textContent: b.name }));
    btn.onclick = () => pick(b.id);
    tiles.set(b.id, { btn, cv });
    return btn;
  }));
  $('#welcome').showModal();
  document.activeElement?.blur?.();
  for (const [bid, t] of tiles) t.hop = new Hopper(t.cv, bid, 'idle');   // on the page now, so they animate
  pick(buddy(state.buddy).id);
  $('#welcome').addEventListener('close', () => {
    localStorage.setItem('fitmon-welcomed', '1');
    view = 'home';
    commit();   // keeps the hopper and paints the device with it
    say(`${buddy(state.buddy).name} is ready to lift!`);
  }, { once: true });
}
// Offline support. sw.js itself is always fetched fresh (updateViaCache), so a deploy is noticed
// on the next open; when the new version takes over, the page reloads once to run it.
// Everything (the log, a running set or session) is saved, so nothing is lost.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadOne = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
    r.update().catch(() => { });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); });   // back from the background
  }).catch(() => { });
}
