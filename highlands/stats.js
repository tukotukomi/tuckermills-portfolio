// Your statistics: one small record per finished game, kept on this device and (signed in)
// on your account. Everything shown is worked out from the records, so two devices' lists
// merge by simply putting them together: no game is ever counted twice or lost.
//
//   record(snap)      after each snapshot: keeps a finished game's result, once. true if new
//   pack()            the records as one string, for the account's save
//   mergeIn(string)   adds another device's records to these. true if any were new
//   useOwner(uid)     whose they are: another person signing in here gets a list of their own
//   summary()         the totals, best scores and streaks
//
// A record: at (when), won, vp, rounds, seats, people, sea/knights/koth, map, road (held the
// Longest Drove at the end), and the server's tally: roads, crofts, towers, wards, trades, cards, tempest, lands.

const KEY = "highlands.games", OWNER = "highlands.gamesOwner";
const MAX = 1500; // the latest this many games
export const COUNTS = ["roads", "crofts", "towers", "wards", "trades", "cards", "tempest", "lands"];

const key = (owner = localStorage.getItem(OWNER)) => (owner ? KEY + "." + owner : KEY);
function parse(str) {
  try {
    const all = JSON.parse(str || "{}");
    if (!all || typeof all !== "object") return {};
    return Object.fromEntries(Object.entries(all).filter(([id, g]) => id.length <= 40 && g && Number.isFinite(g.at)));
  } catch (e) { return {}; }
}
const load = (k = key()) => parse(localStorage.getItem(k));
// Always in the same order, so the same games make the same string on every device.
const str = (all) => JSON.stringify(Object.fromEntries(Object.entries(all).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1)).slice(-MAX)));
const save = (all, k = key()) => { try { localStorage.setItem(k, str(all)); } catch (e) { console.warn("statistics not kept", e); } };

export function record(s, now = Date.now()) {
  if (!s || s.t !== "game" || s.you < 0 || s.view.winner === null || !s.result || !s.result.id) return false;
  const all = load();
  if (all[s.result.id]) return false;
  const v = s.view, n = v.players.length, tally = s.result.tally || {};
  const g = {
    at: now, won: v.winner === s.you ? 1 : 0, vp: v.players[s.you].vp, rounds: v.turn ? Math.ceil(v.turn.n / n) : 0,
    seats: n, people: s.seats.filter((x) => !x.bot).length,
    sea: v.rules.sea ? 1 : 0, knights: v.rules.knights ? 1 : 0, koth: v.rules.koth ? 1 : 0, map: (s.rules && s.rules.scenario) || "base",
    road: v.awards.road === s.you ? 1 : 0,
  };
  for (const c of COUNTS) if (tally[c]) g[c] = tally[c];
  all[s.result.id] = g;
  save(all);
  return true;
}
export const pack = () => str(load());
export function mergeIn(other) {
  const all = load(), theirs = parse(other);
  const fresh = Object.keys(theirs).filter((id) => !all[id]);
  if (fresh.length) save({ ...theirs, ...all });
  return fresh.length > 0;
}
export function useOwner(uid) {
  const was = localStorage.getItem(OWNER);
  if (!uid || was === uid) return;
  localStorage.setItem(OWNER, uid);
  if (was) return; // someone else's list stays under their own name
  save({ ...load(key(uid)), ...load(KEY) }, key(uid)); // games played before signing in are yours
  localStorage.removeItem(KEY);
}

export function summary() {
  const games = Object.values(load()).sort((a, b) => a.at - b.at);
  const num = (x) => (Number.isFinite(x) ? x : 0);
  const sum = (f) => games.reduce((a, g) => a + num(f(g)), 0);
  const wins = games.filter((g) => g.won), quick = wins.map((g) => num(g.rounds)).filter((r) => r > 0);
  let run = 0, best = 0;
  for (const g of games) { run = g.won ? run + 1 : 0; best = Math.max(best, run); }
  const kind = (f) => { const l = games.filter(f); return { played: l.length, won: l.filter((g) => g.won).length }; };
  return {
    played: games.length, won: wins.length, rate: games.length ? Math.round((100 * wins.length) / games.length) : 0,
    streak: run, bestStreak: best,
    bestScore: games.reduce((a, g) => Math.max(a, num(g.vp)), 0),
    average: games.length ? Math.round((10 * sum((g) => g.vp)) / games.length) / 10 : 0,
    quickest: quick.length ? Math.min(...quick) : null,
    drove: sum((g) => g.road),
    counts: Object.fromEntries(COUNTS.map((c) => [c, sum((g) => g[c])])),
    kinds: { friends: kind((g) => g.people > 1), base: kind((g) => !g.sea && !g.knights), sea: kind((g) => g.sea), knights: kind((g) => g.knights), koth: kind((g) => g.koth) },
  };
}
