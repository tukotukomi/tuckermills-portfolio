// FitMon's save: kept on the device in localStorage, copied to the Tuko account when signed in.
//
//   { v: 1, units: 'imperial' | 'metric', buddy: 'betty',
//     sets: [{ id, date: 'YYYY-MM-DD', ex: 'Bench Press', kg, reps, diff: 1..5, t, secs? }] }   // secs: the set's timer
//
// Weights are kept in kilograms and shown in the chosen units, so switching units
// never loses anything.

const KEY = 'fitmon-save';
export const LB = 0.45359237;

export const DIFF = [
  null,
  { n: 1, name: 'Very easy', col: '#1f9d55' },
  { n: 2, name: 'Easy', col: '#8fe07a' },
  { n: 3, name: 'Moderate', col: '#ffd93b' },
  { n: 4, name: 'Hard', col: '#ff9a9a' },        // pink, like the tracker sheet
  { n: 5, name: 'Very hard / fail', col: '#d62f3a' },
];

// sessions: finished gym sessions, { date, t0, end } (ms), for how long each one took.
export const blank = () => ({ v: 1, units: 'imperial', buddy: 'betty', sets: [], sessions: [] });

export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.sets)) return { ...blank(), ...d };
  } catch { }
  try {   // the first FitMon (same address) saved under another name
    const old = JSON.parse(localStorage.getItem('fitmon.v1'));
    if (old && Array.isArray(old.sessions)) return fromV1(old);
  } catch { }
  return blank();
}

// The first FitMon's save: sessions of items, each { ex: slug, w (kg), reps, sets, d } or
// cardio { ex, min, km }. Every set becomes its own set here; cardio keeps its minutes as time.
// The Planet Fitness floor: the picker's built-in machines, and the first FitMon's names.
export const V1_NAMES = ['Chest Press', 'Pec Fly', 'Shoulder Press', 'Lateral Raise', 'Rear Delt', 'Lat Pulldown', 'Seated Row',
  'Biceps Curl', 'Triceps Press', 'Triceps Extension', 'Dumbbell Curl', 'Dumbbell Shoulder Press', 'Abdominal Crunch',
  'Rotary Torso', 'Back Extension', 'Leg Press', 'Leg Extension', 'Seated Leg Curl', 'Calf Extension', 'Hip Abduction',
  'Hip Adduction', 'Glute Kickback', 'Smith Machine Squat', 'Assisted Pull Up / Dip', 'Pull Ups', 'Push Ups', 'Sit Ups',
  'Rowing', 'Treadmill', 'Elliptical', 'Stair Climber', 'Bike'];
const v1slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function fromV1(old) {
  const names = new Map(V1_NAMES.map(n => [v1slug(n), n]));
  for (const e of old.exercises || []) names.set(e.id, e.name);
  const nameOf = id => names.get(id) || id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const sets = [];
  for (const s of old.sessions || []) {
    if (old.tomb?.[s.id]) continue;
    for (const it of s.items || []) {
      const base = { date: s.date, ex: nameOf(it.ex), diff: it.d || 3, t: it.t || s.t0 || 0 };
      if (it.min != null && it.reps == null) { sets.push({ ...base, id: uid(), kg: 0, reps: 1, secs: Math.round(it.min * 60) }); continue; }
      for (let k = 0; k < Math.max(1, it.sets || 1); k++) sets.push({ ...base, id: uid(), kg: it.w || 0, reps: it.reps || 0, t: base.t + k });
    }
  }
  const sessions = (old.sessions || []).filter(s => !old.tomb?.[s.id] && s.end && s.t0 > 1e12).map(s => ({ date: s.date, t0: s.t0, end: s.end }));
  return { ...blank(), units: old.units === 'kg' ? 'metric' : 'imperial', buddy: old.hopper || 'betty', sets: sets.filter(x => x.reps > 0), sessions };
}
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { } }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const today = () => ymd(new Date());
export function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Weight in the chosen units, rounded for showing (0.1 kg / 0.5 lb is finer than any plate).
export function shown(kg, units) {
  if (kg == null) return '';
  const v = units === 'metric' ? kg : kg / LB;
  return String(Math.round(v * 10) / 10);
}
export const toKg = (v, units) => units === 'metric' ? v : v * LB;
export const unitLabel = units => units === 'metric' ? 'kg' : 'lb';
export const step = units => units === 'metric' ? 2.5 : 5;

// Epley's estimate of a one-rep max.
export const e1rm = (kg, reps) => reps <= 1 ? kg : kg * (1 + reps / 30);

// Buddy experience: every set counts, harder sets count more.
export function xpOf(sets) { return sets.reduce((s, x) => s + 8 + (x.diff || 3) * 2, 0); }
export function level(xp) {
  const lv = Math.floor(Math.sqrt(xp / 60)) + 1;
  const at = n => (n - 1) * (n - 1) * 60;
  return { lv, into: xp - at(lv), need: at(lv + 1) - at(lv) };
}

// Days in a row (ending today or yesterday) with at least one set.
export function streak(sets) {
  const days = new Set(sets.map(s => s.date));
  const d = new Date();
  if (!days.has(ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.t || 0) - (b.t || 0);
export const exercises = sets => [...new Set(sets.map(s => s.ex))].sort((a, b) => a.localeCompare(b));

// Name an exercise the way it was first written, so "bench press" joins "Bench Press".
export function canonical(sets, name) {
  name = name.trim().replace(/\s+/g, ' ');
  const hit = sets.find(s => s.ex.toLowerCase() === name.toLowerCase());
  return hit ? hit.ex : name;
}
