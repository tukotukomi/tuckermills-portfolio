// Bring a workout spreadsheet into FitMon: .xlsx/.xls/.ods through SheetJS (loaded only
// when needed), .csv/.tsv read here. The file stays on the device: only the sets read
// from it are kept, in FitMon's save.

import { LB, uid, ymd } from './data.js';

const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';

// A table is { name, rows: [[{ v, fill }]] }: every cell's value, and its fill colour
// (xlsx only), since a 5-colour difficulty often lives in the cell colour.
export async function readFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = await file.text();
    return [{ name: file.name, rows: parseDelimited(text, ext === 'tsv' ? '\t' : sniff(text)) }];
  }
  const XLSX = await import(SHEETJS);
  const wb = XLSX.read(await file.arrayBuffer(), { cellStyles: true });
  return wb.SheetNames.map(name => {
    const ws = wb.Sheets[name];
    if (!ws['!ref']) return { name, rows: [] };
    const r = XLSX.utils.decode_range(ws['!ref']), rows = [];
    for (let y = r.s.r; y <= r.e.r; y++) {
      const row = [];
      for (let x = r.s.c; x <= r.e.c; x++) {
        const c = ws[XLSX.utils.encode_cell({ r: y, c: x })];
        const fg = c?.s?.fgColor?.rgb || c?.s?.fill?.fgColor?.rgb;
        row.push({ v: c ? (c.w && c.t === 'd' ? c.w : c.v) : '', fill: fg && c.s.patternType !== 'none' ? fg.slice(-6) : null });
      }
      rows.push(row);
    }
    return { name, rows: trim(rows) };
  }).filter(t => t.rows.length);
}

function sniff(text) {
  const line = text.split(/\r?\n/, 1)[0];
  return [',', ';', '\t'].sort((a, b) => line.split(b).length - line.split(a).length)[0];
}
function parseDelimited(text, sep) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return trim(rows.map(r => r.map(v => ({ v: v.trim(), fill: null }))));
}
const empty = c => c == null || c.v === '' || c.v == null;
function trim(rows) {
  while (rows.length && rows[rows.length - 1].every(empty)) rows.pop();
  return rows;
}

// ---------- which column is which ----------
export const FIELDS = [
  { key: 'date', label: 'Date', re: /date|day|when/i },
  { key: 'ex', label: 'Exercise', re: /exercise|lift|movement|move|name|workout/i },
  { key: 'weight', label: 'Weight', re: /weight|load|lbs?\b|kgs?\b|kilo|pound/i },
  { key: 'reps', label: 'Reps', re: /reps?\b|repetition/i },
  { key: 'sets', label: 'Sets', re: /^\s*#?\s*sets?\s*$/i },
  { key: 'diff', label: 'Difficulty', re: /diff|rpe|effort|colou?r|feel|intens|rating|hard/i },
];

// The header is the row near the top that names the most fields.
export function guess(table) {
  let best = { row: 0, score: -1, map: {} };
  table.rows.slice(0, 12).forEach((row, i) => {
    const map = {}; let score = 0;
    for (const f of FIELDS) {
      const x = row.findIndex((c, j) => !Object.values(map).includes(j) && f.re.test(String(c.v)));
      if (x >= 0) { map[f.key] = x; score++; }
    }
    if (score > best.score) best = { row: i, score, map };
  });
  const head = table.rows[best.row].map(c => String(c.v));
  const kgHead = best.map.weight != null && /kg|kilo/i.test(head[best.map.weight]);
  // No difficulty column but coloured weight or reps cells: read the colours.
  if (best.map.diff == null) {
    for (const k of ['weight', 'reps', 'ex']) {
      const x = best.map[k];
      if (x != null && table.rows.slice(best.row + 1).some(r => diffFromFill(r[x]?.fill))) { best.map.diff = 'fill:' + x; break; }
    }
  }
  return { headerRow: best.row, map: best.map, units: kgHead ? 'metric' : 'imperial', columns: head };
}

// ---------- reading the rows ----------
export function convert(table, { headerRow, map, units }) {
  const out = [], skipped = [];
  let lastDate = null, lastEx = null, year = new Date().getFullYear();
  const spelled = new Map();
  table.rows.slice(headerRow + 1).forEach((row, i) => {
    const cell = k => map[k] == null || String(map[k]).startsWith('fill:') ? null : row[map[k]];
    const val = k => { const c = cell(k); return c ? c.v : ''; };
    if (row.every(empty)) return;

    const dRaw = val('date');
    if (dRaw !== '' && dRaw != null) {
      const d = parseDate(dRaw, year);
      if (d) { lastDate = d; year = +d.slice(0, 4); }
    }
    const exRaw = String(val('ex') ?? '').trim();
    if (exRaw) {   // "bench press" further down joins the first "Bench Press"
      const name = exRaw.replace(/\s+/g, ' ');
      lastEx = spelled.get(name.toLowerCase()) || (spelled.set(name.toLowerCase(), name), name);
    }
    const repsList = numbers(val('reps'));
    if (!lastDate || !lastEx || !repsList.length) {
      if (exRaw || repsList.length) skipped.push(headerRow + i + 2);
      return;
    }
    const wRaw = String(val('weight') ?? '');
    const wList = numbers(wRaw), cellUnits = /kg/i.test(wRaw) ? 'metric' : /lb/i.test(wRaw) ? 'imperial' : units;
    const nSets = Math.max(1, Math.min(20, numbers(val('sets'))[0] || 1));
    let diff = 3;
    if (String(map.diff || '').startsWith('fill:')) diff = diffFromFill(row[+map.diff.slice(5)]?.fill) || 3;
    else if (map.diff != null) diff = diffFromValue(val('diff'), cell('diff')?.fill) || 3;

    // "8/8/6" in one cell is three sets; a matching "135/155/165" gives each its weight.
    const reps = repsList.length > 1 ? repsList : Array(nSets).fill(repsList[0]);
    reps.forEach((r, k) => {
      const w = wList.length === reps.length ? wList[k] : wList[0] ?? 0;
      out.push({ id: uid() + k, date: lastDate, ex: lastEx, kg: cellUnits === 'metric' ? w : w * LB, reps: Math.round(r), diff, t: out.length, src: 'import' });
    });
  });
  return { sets: out, skipped };
}

const numbers = v => typeof v === 'number' ? [v] : (String(v ?? '').match(/\d+(?:\.\d+)?/g) || []).map(Number).filter(n => n >= 0 && n < 2000);

function parseDate(v, year) {
  if (v instanceof Date) return ymd(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) {        // a spreadsheet date: days since 1899-12-30
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return fmt(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?$/);   // US order: month first
  if (m) { let y = m[3] ? +m[3] : year; if (y < 100) y += 2000; return fmt(y, +m[1], +m[2]); }
  const t = Date.parse(s);
  if (!isNaN(t)) { const d = new Date(t); if (!/\d{4}/.test(s)) d.setFullYear(year); return ymd(d); }
  return null;
}
const fmt = (y, mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0') : null;

function diffFromValue(v, fill) {
  if (typeof v === 'number' || /^\s*\d+(\.\d+)?\s*$/.test(String(v))) {
    const n = Number(v);
    if (n >= 1 && n <= 5) return Math.round(n);
    if (n > 5 && n <= 10) return n <= 6 ? 1 : n <= 7 ? 2 : n <= 8 ? 3 : n <= 9 ? 4 : 5;   // RPE
  }
  const s = String(v).toLowerCase();
  if (/fail|very hard|max|dark red|maroon/.test(s)) return 5;
  if (/very easy|dark green|warm/.test(s)) return 1;
  if (/hard|tough|orange/.test(s)) return 4;
  if (/red/.test(s)) return 5;
  if (/easy|green/.test(s)) return 2;
  if (/moderate|medium|ok|okay|yellow|mid/.test(s)) return 3;
  return diffFromFill(fill);
}

// A fill colour as one of the five: dark green, green, yellow, orange, red.
export function diffFromFill(hex) {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 0.15) return null;                                  // white, grey, black: not a rating
  if (l > 0.8 && (mx === r) && g < 0.85) return 4;            // pale pink (FFCCCC): hard, as in the tracker sheet
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h >= 75 && h < 170) return l < 0.33 ? 1 : 2;
  if (h < 75 && (h >= 48 || (h >= 40 && l > 0.72))) return 3;   // pale yellows lean orange in hue
  if (h >= 18 && h < 48) return 4;
  if (h < 18 || h >= 330) return 5;
  return null;
}
