// Tucker's own Planet Fitness tracker layout (from the first FitMon, kept for its import).
// Reads the old Planet Fitness tracker spreadsheet (.xlsx) in the browser, with no library:
// an .xlsx is a zip of XML files, unzipped here with DecompressionStream. Nothing is uploaded;
// the file is read on this device only.
//
// The sheet: row 1 holds the dates (Excel serial numbers or "m/d/yyyy" text); column A the
// exercise names; each cell "70lb / 16x2" (weight / reps x sets) or "25m" / "35' / 2500m"
// for cardio. A cell's fill colour was how it felt.
//
//   readTrackerSheet(file) -> [{ date: 'yyyy-mm-dd', items: [{ name, w (lb), reps, sets, min, km, d }] }]

const FEEL = {   // the sheet's fill colours -> FitMon's 1 (very easy) .. 5 (very hard / fail)
  FFFFFF99: 3, FFFFFFCC: 3, FFFFE599: 3, FFFFD965: 3,   // yellows: moderate
  FFFFC000: 4, FFFFCCCC: 4, FFFFBFBF: 4,                // orange and pinks: hard
  FFFF0000: 5,                                          // red: very hard / fail
  FF00B050: 1, FF92D050: 2, FFC6EFCE: 2,                // greens, in case they turn up
};

async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const files = {};
  for (let n = 0; n < count; n++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    files[name] = { method, size, local };
    p += 46 + nameLen + extra + comment;
  }
  const read = async name => {
    const f = files[name]; if (!f) return null;
    const start = f.local + 30 + v.getUint16(f.local + 26, true) + v.getUint16(f.local + 28, true);
    const data = u8.subarray(start, start + f.size);
    if (f.method === 0) return new TextDecoder().decode(data);
    const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(s).text();
  };
  return { names: Object.keys(files), read };
}

const xml = s => new DOMParser().parseFromString(s, 'application/xml');
const kids = (el, tag) => [...el.getElementsByTagName(tag)];
const colOf = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
const rowOf = ref => +ref.replace(/[A-Z]+/g, '');

function toDate(v) {
  if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return d.toISOString().slice(0, 10); }
  const m = String(v).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
}
function parseCell(name, text) {
  const t = String(text).trim();
  if (!t) return null;
  const mins = t.match(/^(\d+)\s*(?:m\b|'|min)/i);
  if (mins && !/x/i.test(t)) {                                   // cardio: "25m", "35' / 2500m"
    const dist = t.match(/\/\s*([\d.]+)\s*m\b/i);
    return { name, min: +mins[1], km: dist ? +dist[1] / 1000 : 0 };
  }
  const [wPart, rPart = ''] = t.split('/');
  const w = parseFloat(wPart) || 0;
  const sr = rPart.match(/(\d+)\s*x\s*(\d+)/i);
  return { name, w: /pull ?up/i.test(name) ? 0 : w, reps: sr ? +sr[1] : 16, sets: sr ? +sr[2] : 1 };
}

export async function readTrackerSheet(file) {
  const zip = await unzip(await file.arrayBuffer());
  const sheetName = zip.names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error('no worksheet');
  const strings = [];
  const ss = await zip.read('xl/sharedStrings.xml');
  if (ss) for (const si of kids(xml(ss), 'si')) strings.push(kids(si, 't').map(t => t.textContent).join(''));
  // styles: each cell's style index -> its fill's colour
  const fillOfStyle = [];
  const st = await zip.read('xl/styles.xml');
  if (st) {
    const doc = xml(st);
    const fills = kids(kids(doc, 'fills')[0] || doc, 'fill').map(f => {
      const pf = kids(f, 'patternFill')[0], fg = pf && kids(pf, 'fgColor')[0];
      return pf && pf.getAttribute('patternType') === 'solid' && fg ? (fg.getAttribute('rgb') || '').toUpperCase() : '';
    });
    const xfs = kids(doc, 'cellXfs')[0];
    if (xfs) for (const xf of kids(xfs, 'xf')) fillOfStyle.push(fills[+xf.getAttribute('fillId') || 0] || '');
  }
  const grid = {};   // row -> col -> { v, fill }
  for (const c of kids(xml(await zip.read(sheetName)), 'c')) {
    const ref = c.getAttribute('r'), type = c.getAttribute('t'), s = +(c.getAttribute('s') || 0);
    const vEl = kids(c, 'v')[0];
    let v = vEl ? vEl.textContent : kids(c, 't').map(t => t.textContent).join('');
    if (type === 's') v = strings[+v] ?? '';
    else if (type !== 'str' && type !== 'inlineStr' && v !== '' && !isNaN(+v)) v = +v;
    (grid[rowOf(ref)] ||= {})[colOf(ref)] = { v, fill: fillOfStyle[s] || '' };
  }
  const dates = {};
  for (const [col, cell] of Object.entries(grid[1] || {})) if (+col > 1) { const d = toDate(cell.v); if (d) dates[col] = d; }
  const days = {};
  for (const [r, row] of Object.entries(grid)) {
    if (+r === 1) continue;
    const name = String(row[1]?.v ?? '').trim();
    if (!name) continue;
    for (const [col, cell] of Object.entries(row)) {
      if (+col === 1 || !dates[col]) continue;
      const it = parseCell(name, cell.v);
      if (!it) continue;
      const d = FEEL[cell.fill];
      if (d) it.d = d;
      (days[dates[col]] ||= []).push(it);
    }
  }
  return Object.keys(days).sort().map(date => ({ date, items: days[date] }));
}
