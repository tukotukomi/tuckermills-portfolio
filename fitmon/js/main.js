import { BUDDIES, buddy, spriteCanvas } from './sprites.js';
import { DIFF, LB, blank, load, fromV1, save, uid, today, ymd, shown, toKg, unitLabel, step, e1rm, xpOf, level, streak, byDate, exercises, canonical } from './data.js';
import { readFile, guess, convert, FIELDS } from './import.js';
import { readTrackerSheet } from './tracker-sheet.js';
import { createAccount } from '../account/tuko-account.js';
import { FIREBASE } from '../account/config.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let state = load();
let logDate = today();
let diff = 3;
let tab = 'log';

// ---------- saving ----------
function commit() {
  save(state);
  acct?.changed();
  renderAll();
}

// The account copy is packed small (a Firestore document holds 1 MB, about 40,000 sets this way):
// exercise names once, then each set as [day, exercise, kg x 100, reps, difficulty, seconds?].
const EPOCH = Date.UTC(2000, 0, 1);
const dayNum = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - EPOCH) / 864e5);
const numDay = n => new Date(EPOCH + n * 864e5).toISOString().slice(0, 10);
function pack(s) {
  const names = exercises(s.sets), ix = new Map(names.map((n, i) => [n, i]));
  return { v: 1, units: s.units, buddy: s.buddy, ex: names,
    s: [...s.sets].sort(byDate).map(x => x.secs ? [dayNum(x.date), ix.get(x.ex), Math.round(x.kg * 100), x.reps, x.diff, x.secs] : [dayNum(x.date), ix.get(x.ex), Math.round(x.kg * 100), x.reps, x.diff]) };
}
function unpack(d) {
  if (d && Array.isArray(d.sessions)) return fromV1(d);   // saved by the first FitMon
  if (!d || !Array.isArray(d.s)) return blank();
  return { ...blank(), units: d.units || 'imperial', buddy: d.buddy || 'betty',
    sets: d.s.map(([n, e, kg, reps, df, secs], i) => ({ id: 'c' + i.toString(36), date: numDay(n), ex: d.ex[e], kg: kg / 100, reps, diff: df, t: i, ...(secs ? { secs } : {}) })) };
}

// ---------- account ----------
let acct = null;
try {
  acct = createAccount({
    app: 'fitmon', config: FIREBASE,
    read: () => pack(state),
    write: d => { state = unpack(d); save(state); renderAll(); say('Log loaded from your account'); },
    fresh: d => !d.s?.length,
  });
  acct.on(s => {
    const b = $('#syncBtn');
    b.className = 'plain sync ' + (s.user ? s.status : '');
    $('#syncLabel').textContent = !s.user ? 'Sign in' : s.status === 'syncing' ? 'Saving…' : s.status === 'error' ? 'Not saved' : s.status === 'conflict' ? 'Choose a log' : 'Saved';
    $('#signIn').hidden = !!s.user;
    $('#signOut').hidden = !s.user;
    $('#acctText').textContent = s.user
      ? `Signed in as ${s.user.email || s.user.name}. Your log is copied to your account a few seconds after each change.`
      : 'Sign in with Google to keep your log safe and see it on every device. Same account as Farm Hop and the other Fun by Tuko games.';
    if (s.status === 'conflict' && s.conflict && !$('#conflict').open) {
      const a = unpack(s.conflict.account), dv = unpack(s.conflict.device);
      $('#conflictInfo').textContent = `Account: ${a.sets.length} sets. This phone: ${dv.sets.length} sets.`;
      $('#conflict').showModal();
    }
  });
} catch (e) { console.warn(e); }
$('#conflict').addEventListener('close', () => { const v = $('#conflict').returnValue; if (v === 'account' || v === 'device') acct.keep(v); });
$('#syncBtn').onclick = () => { switchTab('me'); $('#signIn').scrollIntoView({ block: 'center', behavior: 'smooth' }); acct?.prepare(); };
$('#signIn').onclick = () => acct?.signIn().catch(e => say('Sign-in didn’t work: ' + (e.code || e.message)));
$('#signIn').onpointerenter = () => acct?.prepare();
$('#signOut').onclick = () => acct?.signOut();

// ---------- the buddy on the LCD ----------
const bcv = $('#buddy'), bg = bcv.getContext('2d');
let frame = 0;
function drawBuddy() {
  frame++;
  const blink = frame % 14 === 0, bob = frame % 2 ? 0 : 1;
  bg.clearRect(0, 0, 128, 128);
  bg.drawImage(spriteCanvas(state.buddy, 7, blink), 8, 10 + bob * 4);
}
setInterval(drawBuddy, 450);

let bubbleT = 0;
function say(msg) {
  const b = $('#bubble');
  b.textContent = msg;
  b.classList.add('show');
  clearTimeout(bubbleT);
  bubbleT = setTimeout(() => b.classList.remove('show'), 3200);
}
function hop() { bcv.classList.remove('hop'); void bcv.offsetWidth; bcv.classList.add('hop'); }

function renderDevice() {
  const b = buddy(state.buddy);
  document.documentElement.style.setProperty('--lcd', b.bg);
  $('#buddyName').textContent = b.name;
  const L = level(xpOf(state.sets));
  $('#buddyLv').textContent = L.lv;
  $('#xpFill').style.width = Math.round(100 * L.into / L.need) + '%';
  const t = state.sets.filter(s => s.date === today());
  $('#statSets').textContent = t.length;
  $('#statVol').textContent = big(t.reduce((a, s) => a + s.kg * s.reps, 0));
  $('#statVolUnit').textContent = unitLabel(state.units) + ' moved';
  $('#statStreak').textContent = streak(state.sets);
  const bc = $('#brandSprite').getContext('2d');
  bc.clearRect(0, 0, 16, 16); bc.drawImage(spriteCanvas(state.buddy, 1), 0, 0);
  drawBuddy();
}
const big = kg => { const v = +shown(kg, state.units); return v >= 10000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(v)); };

// ---------- log ----------
function diffButtons(box, get, set) {
  box.replaceChildren(...DIFF.slice(1).map(d => {
    const b = el('button', { type: 'button', title: d.name, ariaLabel: d.name }, el('span', { textContent: d.n }));
    b.setAttribute('role', 'radio');
    b.style.background = d.col;
    b.onclick = () => { set(d.n); paint(); };
    return b;
  }));
  const paint = () => [...box.children].forEach((b, i) => b.setAttribute('aria-checked', String(get() === i + 1)));
  paint();
  return paint;
}

function chip(s, onclick) {
  const c = el(onclick ? 'button' : 'span', { className: 'chip', type: 'button', textContent: label(s) });
  c.style.setProperty('--d', DIFF[s.diff]?.col || DIFF[3].col);
  c.title = (DIFF[s.diff]?.name || '') + (s.secs ? ' · ' + clock(s.secs) : '');
  if (onclick) c.onclick = onclick;
  return c;
}
const timed = s => !s.kg && s.secs && s.reps <= 1;   // cardio: just a time
const label = s => timed(s) ? clock(s.secs) : (s.kg ? shown(s.kg, state.units) + ' × ' : '') + s.reps;

function previous(ex, before) {   // the last day you did this exercise before `before`
  const past = state.sets.filter(s => s.ex === ex && s.date < before);
  if (!past.length) return null;
  const d = past.reduce((m, s) => s.date > m ? s.date : m, '');
  return past.filter(s => s.date === d).sort(byDate);
}

function showLastTime() {
  const ex = canonical(state.sets, $('#exInput').value), box = $('#lastTime');
  const prev = ex && previous(ex, logDate);
  if (!prev) { box.hidden = true; return; }
  box.hidden = false;
  box.replaceChildren(el('span', { textContent: 'Last time (' + nice(prev[0].date, true) + '):' }),
    ...prev.map(s => chip(s, () => fill(s))));
}
function fill(s) {
  $('#wInput').value = s.kg ? shown(s.kg, state.units) : '';
  $('#rInput').value = s.reps;
  diff = s.diff;
}
$('#exInput').addEventListener('input', () => {
  renderLog();
  const ex = canonical(state.sets, $('#exInput').value);
  const last = [...state.sets].filter(s => s.ex === ex && s.date <= logDate).sort(byDate).pop();
  if (last && !$('#wInput').value && !$('#rInput').value) fill(last);
});
$$('[data-step]').forEach(b => b.onclick = () => {
  const [k, d] = b.dataset.step.split(':'), inp = k === 'w' ? $('#wInput') : $('#rInput');
  const v = Math.max(0, (+inp.value || 0) + +d * (k === 'w' ? step(state.units) : 1));
  inp.value = Math.round(v * 10) / 10;
});

// ---------- + Add exercise → Start → Log It ----------
// The set being done right now, kept so a reload or a locked phone doesn't lose the timer.
const ACTIVE = 'fitmon-active';
let active = (() => { try { return JSON.parse(localStorage.getItem(ACTIVE)); } catch { return null; } })();
let logScreen = active ? 'active' : 'home';
const keepActive = () => { try { active ? localStorage.setItem(ACTIVE, JSON.stringify(active)) : localStorage.removeItem(ACTIVE); } catch { } };

function clock(secs) { secs = Math.max(0, Math.round(secs)); return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'); }
function unclock(v) {
  v = String(v).trim();
  if (!v) return 0;
  const m = v.match(/^(\d+)(?::(\d{1,2}))?$/);
  if (!m) return null;
  return m[2] == null ? +m[1] : +m[1] * 60 + +m[2];   // "90" is 90 seconds, "1:30" too
}

function showLog(screen) {
  logScreen = screen;
  renderLog();
  window.scrollTo({ top: 0 });
}
$('#addEx').onclick = () => {
  $('#exInput').value = ''; $('#wInput').value = ''; $('#rInput').value = '';
  showLog('setup');
  $('#exInput').focus();
};
$('#setupBack').onclick = () => showLog('home');

$('#setForm').onsubmit = e => {
  e.preventDefault();
  const ex = canonical(state.sets, $('#exInput').value);
  const reps = Math.round(+$('#rInput').value);
  if (!ex || !(reps > 0)) return;
  const last = [...state.sets].filter(s => s.ex === ex).sort(byDate).pop();
  active = { ex, kg: toKg(+$('#wInput').value || 0, state.units), reps, date: logDate, start: Date.now(), diff: last?.diff || 3 };
  keepActive();
  showLog('active');
  say(`Go! ${ex}`);
};

$('#cancelSet').onclick = () => {
  if (!confirm('Cancel this set? Nothing gets logged.')) return;
  active = null; keepActive();
  showLog('setup');
};

// Log It: how did it feel, and a last chance to fix weight, reps and time.
let cfDiff = 3;
const paintCf = diffButtons($('#cfDiff'), () => cfDiff, n => { cfDiff = n; $('#cfDiffName').textContent = DIFF[n].name; });
$('#logIt').onclick = () => {
  if (!active) return;
  active.secs = Math.round((Date.now() - active.start) / 1000);
  $('#cfTitle').textContent = active.ex;
  $('#cfW').value = active.kg ? shown(active.kg, state.units) : '';
  $('#cfR').value = active.reps;
  $('#cfT').value = clock(active.secs);
  cfDiff = active.diff || 3; $('#cfDiffName').textContent = DIFF[cfDiff].name; paintCf();
  $('#confirm').showModal();
};
$('#confirm').addEventListener('close', () => {
  if ($('#confirm').returnValue !== 'save' || !active) return;
  const reps = Math.round(+$('#cfR').value), secs = unclock($('#cfT').value);
  if (!(reps > 0) || secs == null) { say(!(reps > 0) ? 'Reps need to be more than 0' : 'Time looks like 1:30'); return; }
  const ex = active.ex, kg = toKg(+$('#cfW').value || 0, state.units);
  const before = level(xpOf(state.sets)).lv;
  const bestBefore = Math.max(0, ...state.sets.filter(s => s.ex === ex).map(s => e1rm(s.kg, s.reps)));
  const set = { id: uid(), date: active.date, ex, kg, reps, diff: cfDiff, t: Date.now(), ...(secs ? { secs } : {}) };
  state.sets.push(set);
  active = null; keepActive();
  logDate = set.date;
  // Ready for the next set of the same exercise.
  $('#exInput').value = ex; $('#wInput').value = kg ? shown(kg, state.units) : ''; $('#rInput').value = reps;
  logScreen = 'setup';
  commit();
  hop();
  const after = level(xpOf(state.sets)).lv;
  if (after > before) say(`Level up! ${buddy(state.buddy).name} is Lv ${after}`);
  else if (kg && bestBefore && e1rm(kg, reps) > bestBefore) say(`New best ${ex}: ${label(set)}!`);
  else say(cfDiff <= 2 ? 'Smooth. Add a little weight next time?' : cfDiff === 5 ? 'Gave it everything. Rest up!' : 'Nice set!');
});

// ---------- the exercise, animated ----------
// The buddy does a rough version of the lift, one rep about every 1.8 seconds.
function motion(ex) {
  const n = ex.toLowerCase();
  if (/squat|lunge|leg press|split/.test(n)) return 'squat';
  if (/dead|rdl|clean|swing|row(?!ing)/.test(n) && !/upright/.test(n)) return /row/.test(n) ? 'row' : 'dead';
  if (/pull|chin|lat|hang/.test(n)) return 'pull';
  if (/curl|raise|fly|extension|tricep|bicep|shrug/.test(n)) return 'curl';
  if (/run|jog|walk|bike|cycl|row(ing)?\b|jump|burpee|cardio|plank|sit|crunch|push.?up|dip/.test(n)) return 'hop';
  return 'press';
}
const stage = $('#stage'), sg = stage.getContext('2d');
sg.imageSmoothingEnabled = false;
function bar(cx, y, w = 136) {
  sg.fillStyle = '#7d8296'; sg.fillRect(cx - w / 2, y - 2, w, 4);          // the bar
  for (const s of [-1, 1]) {
    const x = cx + s * (w / 2 - 12);
    sg.fillStyle = '#2e2230'; sg.fillRect(x - 6, y - 15, 12, 30);           // plates
    sg.fillStyle = '#3e6fd8'; sg.fillRect(x - 6 + (s > 0 ? 12 : -6), y - 10, 6, 20);
    sg.fillStyle = '#ffd678'; sg.fillRect(x - s * 9 - 2, y - 4, 4, 8);      // collars
  }
}
function dumbbell(x, y) {
  sg.fillStyle = '#7d8296'; sg.fillRect(x - 9, y - 2, 18, 4);
  sg.fillStyle = '#2e2230'; sg.fillRect(x - 12, y - 7, 6, 14); sg.fillRect(x + 6, y - 7, 6, 14);
}
let raf = 0;
function animate(now) {
  raf = 0;
  if (tab !== 'log' || logScreen !== 'active' || !active) return;
  const S = 6, W = 192, H = 160, ground = 146, cx = W / 2;
  const ph = ((now % 1800) / 1800), e = (1 - Math.cos(ph * Math.PI * 2)) / 2;   // 0 → 1 → 0 each rep
  const snap = v => Math.round(v / 3) * 3;                                    // move in chunky pixel steps
  const spr = spriteCanvas(state.buddy, S, Math.floor(now / 450) % 14 === 0), sx = cx - 48;
  let top = ground - 96;
  sg.clearRect(0, 0, W, H);
  sg.fillStyle = 'rgba(46,34,48,.18)'; sg.fillRect(20, ground, W - 40, 4);  // the floor
  const m = motion(active.ex);
  if (m === 'squat') {
    const d = snap(e * 24);                                                   // down 24px, legs fold
    sg.drawImage(spr, 0, 0, 96, 60, sx, top + d, 96, 60);
    sg.drawImage(spr, 0, 60, 96, 36, sx, top + 60 + d, 96, 36 - d);
    bar(cx, top + 54 + d);
  } else if (m === 'dead' || m === 'row') {
    sg.drawImage(spr, sx, top);
    bar(cx, m === 'dead' ? snap(ground - 15 - e * 50) : snap(top + 84 - e * 24));
  } else if (m === 'pull') {
    const u = snap(e * 30);
    bar(cx, 26, 150);
    sg.drawImage(spr, sx, top - u + 8);
  } else if (m === 'curl') {
    sg.drawImage(spr, sx, top);
    const y = snap(top + 76 - e * 26);
    dumbbell(sx + 8, y); dumbbell(sx + 88, y);
  } else if (m === 'hop') {
    sg.drawImage(spr, sx, top - snap(Math.sin(ph * Math.PI * 2 * 2) ** 2 * 18));
  } else {                                                                     // press: from the chest to overhead
    sg.drawImage(spr, sx, top);
    bar(cx, snap(top + 56 - e * 70));
  }
  $('#timer').textContent = clock((Date.now() - active.start) / 1000);
  raf = requestAnimationFrame(animate);
}

function renderLog() {
  if (logScreen === 'active' && !active) logScreen = 'setup';
  $('#logHome').hidden = logScreen !== 'home';
  $('#setForm').hidden = logScreen !== 'setup';
  $('#active').hidden = logScreen !== 'active';
  $('#logDate').value = logDate;
  $('#setupDay').textContent = nice(logDate);
  if (logScreen === 'active') {
    $('#actEx').textContent = active.ex;
    $('#actTarget').textContent = (active.kg ? shown(active.kg, state.units) + ' ' + unitLabel(state.units) + ' × ' : '') + active.reps + ' reps';
    if (!raf) raf = requestAnimationFrame(animate);
  }
  const ex = canonical(state.sets, $('#exInput').value);
  const done = state.sets.filter(s => s.date === logDate && s.ex === ex).sort(byDate);
  $('#exToday').replaceChildren(...(logScreen === 'setup' && done.length ? [el('div', { className: 'chips' }, el('span', { className: 'muted small', textContent: (logDate === today() ? 'Today' : nice(logDate, true)) + ':' }), done.map(s => chip(s, () => edit(s))))] : []));
  $('#dayToday').hidden = logDate === today();
  $('#exList').replaceChildren(...exercises(state.sets).map(x => el('option', { value: x })));
  $$('.unit').forEach(u => u.textContent = unitLabel(state.units));
  showLastTime();
  const sets = state.sets.filter(s => s.date === logDate).sort(byDate), box = $('#dayList');
  if (!sets.length) {
    const cv = el('canvas', { width: 64, height: 64 });
    cv.getContext('2d').drawImage(spriteCanvas(state.buddy, 4), 0, 0);
    box.replaceChildren(el('div', { className: 'empty' }, cv, el('p', { textContent: logDate === today() ? 'Nothing logged yet today.' : 'Nothing logged on ' + nice(logDate) + '.' })));
    return;
  }
  const groups = new Map();
  for (const s of sets) (groups.get(s.ex) || groups.set(s.ex, []).get(s.ex)).push(s);
  box.replaceChildren(el('div', { className: 'day' }, [...groups].map(([ex, list]) =>
    el('div', { className: 'exBlock' },
      el('div', { className: 'exHead' }, el('b', { textContent: ex }),
        el('span', { textContent: list.length + (list.length === 1 ? ' set' : ' sets') + (list.some(s => s.kg) ? ' · ' + big(list.reduce((a, s) => a + s.kg * s.reps, 0)) + ' ' + unitLabel(state.units) : '') + (list.some(s => s.secs) ? ' · ' + clock(list.reduce((a, s) => a + (s.secs || 0), 0)) : '') })),
      el('div', { className: 'chips' }, list.map(s => chip(s, () => edit(s))),
        Object.assign(el('button', { type: 'button', className: 'chip addSet', textContent: '+ set' }), { onclick: () => {
          const last = list[list.length - 1];
          $('#exInput').value = ex; $('#wInput').value = last.kg ? shown(last.kg, state.units) : ''; $('#rInput').value = last.reps;
          showLog('setup');
        } })),
    ))));
}

function moveDay(n) { const d = new Date(logDate + 'T12:00'); d.setDate(d.getDate() + n); logDate = ymd(d); renderLog(); }
$('#dayPrev').onclick = () => moveDay(-1);
$('#dayNext').onclick = () => moveDay(1);
$('#dayToday').onclick = () => { logDate = today(); renderLog(); };
$('#logDate').onchange = e => { if (e.target.value) { logDate = e.target.value; renderLog(); } };

// ---------- edit a set ----------
let editing = null, edDiff = 3;
const paintEd = diffButtons($('#edDiff'), () => edDiff, n => { edDiff = n; });
function edit(s) {
  editing = s;
  $('#edTitle').textContent = nice(s.date);
  $('#edEx').value = s.ex;
  $('#edW').value = s.kg ? shown(s.kg, state.units) : '';
  $('#edR').value = s.reps;
  $('#edT').value = s.secs ? clock(s.secs) : '';
  edDiff = s.diff; paintEd();
  $('#editor').showModal();
}
$('#editor').addEventListener('close', () => {
  const v = $('#editor').returnValue, s = editing;
  editing = null;
  if (!s) return;
  if (v === 'delete') { state.sets = state.sets.filter(x => x.id !== s.id); commit(); say('Set deleted'); }
  if (v === 'save') {
    const ex = canonical(state.sets.filter(x => x !== s), $('#edEx').value), reps = Math.round(+$('#edR').value);
    if (!ex || !(reps > 0)) return;
    const secs = unclock($('#edT').value);
    Object.assign(s, { ex, reps, kg: toKg(+$('#edW').value || 0, state.units), diff: edDiff });
    if (secs) s.secs = secs; else if (secs === 0) delete s.secs;
    commit();
  }
});

// ---------- history ----------
let historyShown = 30;
function renderHistory() {
  const days = new Map();
  for (const s of [...state.sets].sort(byDate).reverse()) (days.get(s.date) || days.set(s.date, []).get(s.date)).push(s);
  const box = $('#historyList');
  if (!days.size) { box.replaceChildren(el('p', { className: 'empty', textContent: 'Your workouts will show up here.' })); return; }
  const list = [...days].slice(0, historyShown).map(([d, sets]) => {
    const byEx = new Map();
    for (const s of sets.sort(byDate)) (byEx.get(s.ex) || byEx.set(s.ex, []).get(s.ex)).push(s);
    const b = el('button', { className: 'hDay', type: 'button' },
      el('div', { className: 'hTop' }, el('b', { textContent: nice(d) }), el('span', { textContent: sets.length + ' sets · ' + big(sets.reduce((a, s) => a + s.kg * s.reps, 0)) + ' ' + unitLabel(state.units) })),
      [...byEx].map(([ex, xs]) => {
        const top = xs.reduce((m, s) => s.kg > m.kg ? s : m, xs[0]);
        return el('div', { className: 'hEx' }, el('span', { className: 'name', textContent: ex }),
          el('span', { className: 'dots' }, xs.map(s => { const i = el('i'); i.style.setProperty('--d', DIFF[s.diff].col); return i; })),
          el('span', { className: 'muted', textContent: top.kg ? 'top ' + label(top) : xs.every(timed) ? xs.map(label).join(', ') : xs.map(s => s.reps).join(', ') + ' reps' }));
      }));
    b.onclick = () => { logDate = d; if (!active) logScreen = 'home'; switchTab('log'); };
    return b;
  });
  if (days.size > historyShown) {
    const more = el('button', { className: 'more', type: 'button', textContent: 'Show more' });
    more.onclick = () => { historyShown += 30; renderHistory(); };
    list.push(more);
  }
  box.replaceChildren(...list);
}

// ---------- progress ----------
function renderProgress() {
  const box = $('#progressList');
  const names = exercises(state.sets);
  if (!names.length) { box.replaceChildren(el('p', { className: 'empty', textContent: 'Log a few sets and your progress shows up here.' })); return; }
  const rows = names.map(ex => {
    const xs = state.sets.filter(s => s.ex === ex);
    const last = xs.reduce((m, s) => s.date > m ? s.date : m, '');
    const best = xs.reduce((m, s) => e1rm(s.kg, s.reps) > e1rm(m.kg, m.reps) ? s : m, xs[0]);
    const days = new Map();
    for (const s of xs) days.set(s.date, Math.max(days.get(s.date) || 0, timed(s) ? s.secs : s.kg || s.reps));
    return { ex, xs, last, best, series: [...days].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-24).map(d => d[1]) };
  }).sort((a, b) => a.last < b.last ? 1 : -1);
  box.replaceChildren(...rows.map(r => {
    const cv = el('canvas', { width: 220, height: 80 });
    spark(cv, r.series);
    const u = unitLabel(state.units);
    return el('div', { className: 'prog' }, el('b', { textContent: r.ex }),
      el('div', { className: 'meta', textContent: r.best.kg
        ? `Best ${label(r.best)} · est. 1RM ${shown(e1rm(r.best.kg, r.best.reps), state.units)} ${u} · ${r.xs.length} ${r.xs.length === 1 ? 'set' : 'sets'}`
        : r.xs.every(timed) ? `Longest ${clock(Math.max(...r.xs.map(x => x.secs)))} · ${r.xs.length} ${r.xs.length === 1 ? 'time' : 'times'}`
        : `Best ${r.best.reps} reps · ${r.xs.length} ${r.xs.length === 1 ? 'set' : 'sets'}` }), cv);
  }));
}
function spark(cv, ys) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, p = 8;
  if (ys.length < 2) { g.fillStyle = '#9aa0d0'; g.font = '22px system-ui'; g.fillText(ys.length ? 'one day so far' : '', 6, H / 2 + 8); return; }
  const lo = Math.min(...ys), hi = Math.max(...ys), sx = i => p + i * (W - 2 * p) / (ys.length - 1), sy = v => H - p - (hi === lo ? .5 : (v - lo) / (hi - lo)) * (H - 2 * p);
  g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#6c7cff';
  g.beginPath(); ys.forEach((v, i) => i ? g.lineTo(sx(i), sy(v)) : g.moveTo(sx(i), sy(v))); g.stroke();
  g.fillStyle = '#ffd678'; g.beginPath(); g.arc(sx(ys.length - 1), sy(ys[ys.length - 1]), 6, 0, 7); g.fill();
}

// ---------- buddy & settings ----------
function renderMe() {
  $('#buddyPick').replaceChildren(...BUDDIES.map(b => {
    const cv = el('canvas', { width: 64, height: 64 });
    cv.style.background = b.bg;
    cv.getContext('2d').drawImage(spriteCanvas(b.id, 4), 0, 0);
    const btn = el('button', { type: 'button' }, cv, el('span', { textContent: b.name }));
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(state.buddy === b.id));
    btn.onclick = () => { state.buddy = b.id; commit(); hop(); say(`Hi! I'm ${b.name}. Let's train!`); };
    return btn;
  }));
  $$('[data-units]').forEach(b => {
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(state.units === b.dataset.units));
    b.onclick = () => { state.units = b.dataset.units; $('#wInput').value = ''; commit(); };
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
  catch (err) { console.warn(err); say('Couldn’t read that file'); return; }
  if (!tables.length) { say('That file looks empty'); return; }
  $('#mapSheet').replaceChildren(...tables.map((t, i) => el('option', { value: i, textContent: t.name })));
  $('#sheetRow').hidden = tables.length < 2;
  // Start on the sheet whose columns look most like a workout log.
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
  const opts = (key) => {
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
const colName = j => 'Column ' + String.fromCharCode(65 + (j % 26));
$('#mapUnits').onchange = e => { plan.units = e.target.value; preview(); };
function preview() {
  const { sets, skipped } = convert(cur, plan), box = $('#mapPreview');
  $('#mapGo').disabled = !sets.length;
  if (!sets.length) { box.innerHTML = 'No sets found yet. Pick at least the <b>Date</b>, <b>Exercise</b> and <b>Reps</b> columns.'; return; }
  const dates = sets.map(s => s.date).sort();
  box.replaceChildren(
    el('div', { innerHTML: `<b>${sets.length}</b> sets, ${new Set(sets.map(s => s.ex)).size} exercises, ${nice(dates[0], true)} to ${nice(dates[dates.length - 1], true)}` + (skipped.length ? `<br><span class="muted">${skipped.length} rows skipped (no date, exercise or reps): row ${esc(skipped.slice(0, 6).join(', '))}${skipped.length > 6 ? '…' : ''}</span>` : '') }),
    el('div', {}, sets.slice(0, 12).map(s => { const c = chip(s); c.textContent = s.ex + ' ' + label(s); return c; })));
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
  commit();
  hop();
  say(added ? `Imported ${added} sets!` : 'Everything in that file was already here');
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
  const lines = [`Date,Exercise,Weight (${u}),Reps,Difficulty,Difficulty name`,
    ...[...state.sets].sort(byDate).map(s => [s.date, q(s.ex), shown(s.kg, state.units), s.reps, s.diff, DIFF[s.diff].name].join(','))];
  download(`fitmon-${today()}.csv`, lines.join('\n'), 'text/csv');
};
$('#restoreBtn').onclick = () => $('#restoreFile').click();
$('#restoreFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.sets)) throw new Error('not a FitMon backup');
    if (!confirm(`Replace this log with the backup (${d.sets.length} sets)?`)) return;
    state = { ...blank(), ...d }; commit(); say('Backup restored');
  } catch { say('That isn’t a FitMon backup'); }
};
$('#wipe').onclick = () => {
  if (!confirm('Delete every set on this device? If you’re signed in, your account copy is replaced too. Download a backup first if you might want it.')) return;
  state = { ...blank(), units: state.units, buddy: state.buddy }; commit(); say('Fresh start!');
};

// ---------- tabs ----------
function switchTab(t) {
  if (t === 'log' && tab !== 'log' && logScreen === 'setup') logScreen = 'home';
  tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.view').forEach(v => v.hidden = v.id !== 'view-' + t);
  renderAll();
  window.scrollTo({ top: 0 });
}
$$('#tabs button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));

function renderAll() {
  renderDevice();
  if (tab === 'log') renderLog();
  if (tab === 'history') renderHistory();
  if (tab === 'progress') renderProgress();
  if (tab === 'me') renderMe();
}

function nice(d, short) {
  const dt = new Date(d + 'T12:00'), t = today();
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === t) return 'Today';
  if (d === ymd(y)) return 'Yesterday';
  return dt.toLocaleDateString(undefined, short
    ? { month: 'short', day: 'numeric', year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric', year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

// ---------- start ----------
renderAll();
if (!state.sets.length && !localStorage.getItem('fitmon-welcomed')) {
  $('#welcomeSprite').getContext('2d').drawImage(spriteCanvas(state.buddy, 6), 0, 0);
  $('#welcome').showModal();
  $('#welcome').addEventListener('close', () => localStorage.setItem('fitmon-welcomed', '1'), { once: true });
  $('#welcomeImport').addEventListener('click', () => $('#importFile').click());   // in the tap itself, or the file picker is blocked
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
