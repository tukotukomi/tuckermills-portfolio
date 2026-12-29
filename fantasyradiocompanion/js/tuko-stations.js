// Your own radio stations, shared by every Fun by Tuko app with a radio (FitMon, Fantasy Radio
// Companion). The same file is in each app: the original is fitmon/account/tuko-stations.js.
//
// The list is kept on the device, and for someone signed in it's also in their Tuko account, in a
// document of its own: users/{uid}/apps/radio = { v: 1, data: { stations: [...] }, savedAt, device }.
// Each station is { name, url, t } (t: when it was last changed, ms). A removed one stays as
// { url, t, del: true }, so the removal reaches the other devices instead of the station coming back.
// Devices merge station by station, the latest change winning, so there's never a list to choose.
//
//   const mine = createStations({ builtIn: STATIONS, onChange: () => redraw() });
//   mine.follow(acct)                  // a createAccount() from tuko-account.js: syncs while signed in
//   mine.list()                        // [{ name, url }], oldest first
//   await mine.addLink(link, name)     // -> { added: [...], already: n }; throws Error('address' | 'unreadable' | 'empty' | 'full')
//   mine.add([{ name, url }])          // -> the same, for stations already read from a file
//   mine.remove(url)
//   mine.sync()                        // now, e.g. when the radio opens
//   mine.error                         // why the last sync failed, or null

const KEY = 'tuko-stations';   // { list, uid, at }: uid and at are the account it last matched, and when
const OLD = 'fmc.stations';    // Fantasy Radio Companion's own list, from before it was shared
const DOC = 'radio';
const MAX = 200;

// A secure page can't play plain http; most stations answer on both.
function cleanUrl(raw) {
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol === 'http:') u.protocol = 'https:';
    return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 1000 ? u.href : null;
  } catch { return null; }
}
const cleanName = (name, url) => String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80) || new URL(url).hostname;

export function cleanList(list) {   // whatever was stored, made safe to show and to send
  const by = new Map();
  for (const x of Array.isArray(list) ? list : []) {
    const url = cleanUrl(x?.url);
    if (!url) continue;
    const t = Number.isFinite(x.t) && x.t > 0 ? Math.round(x.t) : 1;
    const s = x.del ? { url, t, del: true } : { name: cleanName(x.name, url), url, t };
    if (!by.has(url) || newer(s, by.get(url))) by.set(url, s);
  }
  const all = [...by.values()].sort((a, b) => a.t - b.t || (a.url < b.url ? -1 : 1));
  const gone = all.filter(x => x.del).slice(-MAX), live = all.filter(x => !x.del).slice(0, MAX);
  return [...live, ...gone];
}
// The same answer on every device, even for two changes at the same moment.
const newer = (a, b) => a.t !== b.t ? a.t > b.t : !!a.del !== !!b.del ? !!a.del : (a.name || '') > (b.name || '');
export const mergeLists = (a, b) => cleanList([...cleanList(a), ...cleanList(b)]);
const same = (a, b) => JSON.stringify(cleanList(a)) === JSON.stringify(cleanList(b));

// A .m3u / .m3u8 / .pls playlist's stations.
export function parsePlaylist(text) {
  const out = [], names = {};
  let next = '';
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    let m;
    if ((m = /^Title(\d+)=(.*)$/i.exec(line))) names[m[1]] = m[2];
    else if ((m = /^File(\d+)=(.*)$/i.exec(line))) out.push({ url: m[2], n: m[1] });
    else if (/^#EXTINF/i.test(line)) next = line.includes(',') ? line.slice(line.indexOf(',') + 1) : '';
    else if (/^https?:\/\//i.test(line)) { out.push({ url: line, name: next }); next = ''; }
  }
  return out.map(s => ({ name: s.name || names[s.n] || '', url: s.url }));
}

export function createStations({ builtIn = [], onChange = () => { } } = {}) {
  let acct = null, uid = null, timer = 0, running = null, again = false, lastSync = 0;
  let memory = null;   // where storage is off (private windows), the list lasts as long as the page

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.list)) return { ...d, list: cleanList(d.list) };
    } catch { }
    if (memory) return memory;
    let old = [];
    try { old = JSON.parse(localStorage.getItem(OLD)) || []; } catch { }
    return { list: cleanList(Array.isArray(old) ? old.map((x, i) => ({ name: x?.name, url: x?.url, t: i + 1 })) : []) };   // older than any change since
  }
  function save(d) { memory = d; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { } }
  const taken = new Set(builtIn.map(s => cleanUrl(s.url)));

  async function run() {
    const who = uid;
    if (!acct || !who) return;
    // Someone else's account was here last: only what's been added since goes into this one.
    const mine = () => { const d = load(); return d.uid && d.uid !== who ? d.list.filter(x => x.t > (d.at || 0)) : d.list; };
    let merged = null;
    await acct.blend(DOC, cloud => {
      const theirs = cleanList(cloud?.stations);
      merged = mergeLists(mine(), theirs);
      return same(merged, theirs) ? null : { stations: merged };
    });
    if (who !== uid || !merged) return;   // signed out meanwhile
    const before = load().list, list = mergeLists(mine(), merged);   // a change made while that was under way is kept
    save({ list, uid: who, at: Math.max(Date.now(), ...list.map(x => x.t)) });
    lastSync = Date.now();
    api.error = null;
    if (!same(before, list)) onChange();
  }
  function sync() {
    clearTimeout(timer);
    if (running) { again = true; return running; }
    return running = run().catch(err => { console.warn('tuko-stations', err); api.error = err.code || err.message || String(err); onChange(); })
      .finally(() => { running = null; if (again) { again = false; sync(); } });
  }
  function changed() { onChange(); clearTimeout(timer); timer = setTimeout(sync, 800); }

  const api = {
    error: null,
    list: () => load().list.filter(x => !x.del && !taken.has(x.url)),
    add(found) {
      const d = load(), have = new Map(d.list.map(x => [x.url, x])), added = [];
      let already = 0, t = Date.now();
      for (const s of found) {
        const url = cleanUrl(s.url), was = have.get(url);
        if (!url) continue;
        if (taken.has(url) || (was && !was.del)) { already++; continue; }
        have.set(url, { name: cleanName(s.name, url), url, t: Math.max(t++, (was?.t || 0) + 1) });
        added.push(have.get(url));
      }
      if (!added.length && !already) throw new Error('empty');
      if ([...have.values()].filter(x => !x.del).length > MAX) throw new Error('full');
      if (added.length) { save({ ...d, list: cleanList([...have.values()]) }); changed(); }
      return { added, already };
    },
    // A .pls / .m3u / .m3u8 address is read for its stations; anything else is the stream itself.
    async addLink(raw, name = '') {
      raw = String(raw).trim();
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'https://' + raw;
      const url = cleanUrl(raw);
      if (!url || !new URL(url).hostname.includes('.')) throw new Error('address');
      if (/\.(pls|m3u8?)$/i.test(new URL(url).pathname)) {
        const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 10000);
        let text;
        try {
          const r = await fetch(url, { signal: ctl.signal });
          if (!r.ok) throw 0;
          text = await r.text();
        } catch { throw new Error('unreadable'); } finally { clearTimeout(stop); }
        if (!/^#EXT-X-/m.test(text)) {   // (with those lines, the .m3u8 is a live stream, not a list of stations)
          const found = parsePlaylist(text);
          if (found.length === 1 && name.trim()) found[0].name = name;
          return api.add(found);
        }
      }
      return api.add([{ name, url }]);
    },
    remove(url) {
      const d = load(), was = d.list.find(x => x.url === url);
      if (!was || was.del) return;
      save({ ...d, list: cleanList(d.list.map(x => x === was ? { url, t: Math.max(Date.now(), was.t + 1), del: true } : x)) });
      changed();
    },
    sync,
    follow(a) {
      acct = a;
      a.on(s => {
        const now = s.user?.uid || null;
        if (now === uid) return;
        uid = now; api.error = null;
        if (uid) sync();
      });
    },
  };
  addEventListener('storage', e => { if (e.key === KEY) onChange(); });   // another tab, or the other app on the same site
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastSync > 30000) sync(); });
  return api;
}
