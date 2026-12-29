// The statistics records: kept once each, merged from two devices, and one list per person.
//   node highlands/tests/stats.js
const kept = new Map();
globalThis.localStorage = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
const st = await import("../stats.js");
const eq = (a, b, why) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.log("FAIL", why, JSON.stringify(a), "not", JSON.stringify(b)); process.exit(1); } };
const snap = (id, winner, vp = 10, over = {}) => ({ t: "game", you: 0, seats: [{ bot: false }, { bot: true }], rules: { scenario: "base" }, result: { id, tally: { roads: 5, trades: 2 } },
  view: { winner, players: [{ vp }, { vp: 3 }], turn: { n: 41 }, rules: { sea: false, knights: true }, awards: { road: 0 } }, ...over });

eq(st.summary().played, 0, "starts empty");
eq(st.record(snap("a", null)), false, "a game under way isn't kept");
eq(st.record(snap("a", 0, 10, { you: -1 })), false, "nor one only watched");
eq(st.record(snap("a", 0, 10, { result: undefined })), false, "nor one from an older server");
eq([st.record(snap("a", 0), 100), st.record(snap("a", 0), 200)], [true, false], "kept once");
st.record(snap("b", 0, 12), 200); st.record(snap("c", 1, 7), 300); st.record(snap("d", 0, 11), 400);
let s = st.summary();
eq([s.played, s.won, s.rate, s.streak, s.bestStreak, s.bestScore, s.average, s.quickest, s.counts.roads, s.counts.trades, s.drove, s.kinds.knights.won, s.kinds.friends.played],
  [4, 3, 75, 1, 2, 12, 10, 21, 20, 8, 4, 3, 0], "totals");
// Another device's list, sharing one game: put together, in either order, the same.
const mine = st.pack();
kept.clear(); st.record(snap("d", 0, 11), 400); st.record(snap("e", 0), 500);
const theirs = st.pack();
eq([st.mergeIn(mine), st.mergeIn(mine), st.summary().played], [true, false, 5], "merged");
const one = st.pack(); kept.clear(); st.mergeIn(mine); st.mergeIn(theirs);
eq(st.pack(), one, "the same whichever came first");
for (const bad of [undefined, null, "", "nonsense", "[]", '{"x":null}', '{"x":{"at":"no"}}']) eq(st.mergeIn(bad), false, "bad data " + bad);
// Signing in takes the device's games along; someone else signing in starts their own list.
st.useOwner("ann"); eq(st.summary().played, 5, "Ann keeps the games from before");
st.useOwner("bea"); eq(st.summary().played, 0, "Bea starts afresh");
st.record(snap("z", 1), 900); st.useOwner("ann"); eq(st.summary().played, 5, "Ann's list is untouched");
console.log("OK");
