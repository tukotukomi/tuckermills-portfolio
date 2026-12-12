// King of the Hill on Volcanic Ruin: heights, cliffs and Ladders.
//   node highlands/tests/koth.js
// Checks the volcano's shape, then the rules of height: every hex side lies flat at the
// height of its higher hex (so it takes a road), and the only way up a cliff is a Ladder
// up a corner, from your road below it or your birlinn at a raised shore; up a Ladder, a
// croft before the road goes on. The map needs King of the Hill.
import { createGame, apply, topo, legalSpots, roadOk, ladderOk, shipOk, routeLength, piecesLeft, vp, SUMMIT_VP } from "../engine/game.js";
import { SCENARIOS, generateBoard } from "../engine/boards.js";
import { COST } from "../engine/data.js";

let ok = true;
const fail = (m) => { console.log("FAIL", m); ok = false; };
const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

// The map: crescents, volcano, fog.
for (const players of [2, 3, 4]) {
  const b = generateBoard(SCENARIOS.volcano, () => 0.5, players);
  const home = b.hexes.filter((h) => h.home), vol = b.hexes.filter((h) => h.z), fog = b.hexes.filter((h) => h.t === "fog");
  const z = (n) => vol.filter((h) => h.z === n).length;
  if (z(3) !== 1 || z(2) !== 3) fail(`${players}p: volcano is ${z(1)}/${z(2)}/${z(3)} (base/neck/summit)`);
  let minV = Infinity, minF = Infinity;
  for (const h of home) { for (const v of vol) minV = Math.min(minV, dist(h, v)); for (const f of fog) minF = Math.min(minF, dist(h, f)); }
  if (minV < 4) fail(`${players}p: the volcano is only ${minV} hexes from home`);
  if (minF < 3) fail(`${players}p: fog ${minF} hexes from home (roads would find it)`);
  // Mirror-image crescents: the same shape either side of the middle.
  const xs = home.map((h) => 2 * h.q + h.r), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const key = (dx, r) => dx + "," + r, set = new Set(home.map((h) => key(2 * h.q + h.r, h.r)));
  for (const h of home) if (!set.has(key(2 * mid - (2 * h.q + h.r), h.r))) fail(`${players}p: crescents aren't mirror images`);
}

// Round the volcano, nothing worse than a 4 or a 10: the base, the neck, and whatever
// the haar turns up there.
for (const seed of [1, 2, 3, 4, 5]) {
  const s = createGame({ players: ["A", "B", "C", "D"], seed, sea: true, koth: true, scenario: "volcano" });
  const bad = (n) => n && (n < 4 || n > 10);
  for (const h of s.board.hexes) if (h.z && bad(h.n)) fail("a " + h.n + " on the volcano");
  if (s.board.fog.numbers.some(bad)) fail("the haar hides a " + s.board.fog.numbers.find(bad));
}
// Lava: three flows across alternate sides of the summit. No road crosses one, so no
// road rings the top; each summit corner keeps one open side, so three crofts still fit.
{
  const s = createGame({ players: ["A", "B", "C", "D"], seed: 3, sea: true, koth: true, scenario: "volcano" });
  const T = topo(s), sum = s.board.hexes.find((h) => h.z === 3), sk = sum.q + "," + sum.r;
  const sides = T.hexEdges.get(sk), lava = s.board.lava || [];
  if (lava.length !== 3 || !lava.every((e) => sides.includes(e))) fail("lava isn't three sides of the summit");
  for (const v of T.hexVerts.get(sk)) if (T.vertices.get(v).edges.filter((e) => lava.includes(e)).length !== 1) fail("a summit corner without exactly one lava side");
  s.setup = null;
  s.turn = { n: 9, player: 0, rolled: true, todo: [], dice: null, devPlayed: false, builtShips: [], shipMoved: false };
  const corners = T.hexVerts.get(sk);
  s.pieces.v[corners[0]] = { owner: 0, kind: "croft" };
  for (const e of lava) if (roadOk(s, 0, e)) fail("a road across a lava flow");
  const open = sides.filter((e) => !lava.includes(e));
  if (!open.some((e) => roadOk(s, 0, e))) fail("no road along an open side of the summit");
  // Three crofts on alternate corners: none of them next to another.
  const alt = [corners[0], corners[2], corners[4]];
  if (alt.some((v, i) => alt.some((w, j) => i !== j && T.vertices.get(v).adj.includes(w)))) fail("alternate summit corners touch");
  // Players and the goal: 19 for four, 13 for fewer.
  if (s.rules.vpGoal !== 19) fail("four players play to " + s.rules.vpGoal);
  if (createGame({ players: ["A", "B", "C"], seed: 3, sea: true, koth: true, scenario: "volcano" }).rules.vpGoal !== 13) fail("three players don't play to 13");
}
// First on the summit: King of the Hill, 4 VP, held for good.
{
  const { s } = upFrom(true);
  const T = topo(s), sum = s.board.hexes.find((h) => h.z === 3);
  const top = T.hexVerts.get(sum.q + "," + sum.r)[0];
  s.pieces.l[top] = { owner: 0 }; // (a Ladder up the summit's corner, set by hand)
  const before = vp(s, 0);
  const t = apply(s, 0, { type: "build", what: "croft", at: top }).state;
  if (t.awards.summit !== 0) fail("no King of the Hill for the first on the summit");
  const isle = (t.players[0].islands.length - s.players[0].islands.length) * t.rules.islandBonus; // (a first croft on the volcano settles its isle too)
  if (vp(t, 0) !== before + 1 + isle + SUMMIT_VP) fail("the summit isn't worth " + SUMMIT_VP + " (" + (vp(t, 0) - before - 1 - isle) + ")");
  const t2 = apply(t, 0, { type: "endTurn" }).state;
  if (t2.awards.summit !== 0) fail("King of the Hill didn't hold");
}
// The summit's gold burn pays double: a croft on it picks 2 when its number comes up.
// And King of the Hill is only for building on the summit, never the neck below.
{
  const { s } = upFrom(true);
  const T = topo(s), sum = s.board.hexes.find((h) => h.z === 3), sk = sum.q + "," + sum.r;
  const top = T.hexVerts.get(sk)[0];
  s.pieces.v[top] = { owner: 0, kind: "croft" };
  s.board.robber = null;
  let got = null;
  for (let r = 1; r < 400 && !got; r++) { // roll until the summit's number comes up
    const t = structuredClone(s);
    t.rng = r;
    t.turn.rolled = false;
    t.pending = [];
    const out = apply(t, 0, { type: "roll" }).state;
    if (out.turn.dice.total === sum.n && !(out.pending[0] && out.pending[0].type === "discard")) got = out.pending.find((p) => p.type === "gold");
  }
  if (!got || got.n[0] !== 2) fail("the summit's gold didn't pay double (" + (got ? got.n[0] : "no gold") + ")");
  const { s: s2 } = upFrom(true);
  const neck = [...T.vertices.values()].find((v) => v.z === 2 && v.low === 1 && !v.adj.some((w) => s2.pieces.v[w]));
  s2.pieces.l[neck.id] = { owner: 0 }; // (a Ladder up the neck's corner, set by hand)
  const t2 = apply(s2, 0, { type: "build", what: "croft", at: neck.id }).state;
  if (t2.awards.summit != null) fail("King of the Hill for a croft on the neck");
}
// Every hex side lies flat, at its higher hex's height; the summit's corners are at the top.
const s0 = createGame({ players: ["A", "B"], seed: 3, sea: true, koth: true, scenario: "volcano" });
const T = topo(s0);
for (const e of T.edges.values()) {
  const zs = e.hexes.map((k) => T.hexMap.get(k)).filter((h) => h.t !== "sea" && h.t !== "fog").map((h) => h.z || 0);
  if (e.level !== Math.max(0, ...zs)) fail("a side not at its higher hex's height " + e.id);
}
const summit = s0.board.hexes.find((h) => h.z === 3);
for (const v of T.hexVerts.get(summit.q + "," + summit.r)) if (T.vertices.get(v).z !== 3) fail("summit corner below the top");

// Your road on the base, up to the foot of the neck's cliff at a corner.
function upFrom(koth) {
  const s = createGame({ players: ["A", "B"], seed: 3, sea: true, koth, scenario: "volcano" });
  const T = topo(s);
  const lv = (e) => T.edges.get(e).level;
  // A corner where the base meets the neck: a side along the base (level 1) and one along
  // the neck's rim (level 2).
  const c = [...T.vertices.values()].find((x) => x.z === 2 && x.low === 1 && x.edges.some((e) => T.edges.get(e).land && lv(e) === 1) && x.edges.some((e) => T.edges.get(e).land && lv(e) === 2));
  const below = c.edges.find((e) => T.edges.get(e).land && lv(e) === 1);
  const rim = c.edges.find((e) => T.edges.get(e).land && lv(e) === 2);
  s.setup = null;
  s.turn = { n: 5, player: 0, rolled: true, todo: [], dice: null, devPlayed: false, builtShips: [], shipMoved: false };
  s.pieces.l = s.pieces.l || {};
  s.players[0].res = { timber: 9, limestone: 9, chicken: 9, oats: 9, stone: 9 };
  for (const k of Object.keys(s.bank.res)) s.bank.res[k] -= 9;
  return { s, c: c.id, below, rim };
}
{
  const { s, c, below, rim } = upFrom(true);
  const T1 = topo(s);
  const far = T1.edges.get(below).v.find((x) => x !== c);
  // The side you circled: flat ground between two base hexes, running to the neck's foot.
  s.pieces.v[far] = { owner: 0, kind: "croft" };
  if (!roadOk(s, 0, below)) fail("no road along the flat ground to the neck's foot");
  const s1 = apply(s, 0, { type: "build", what: "road", at: below }).state;
  delete s1.pieces.v[far]; // (the croft only gave the road its start)
  if (roadOk(s1, 0, rim)) fail("a road up the cliff without a Ladder");
  if (legalSpots(s1, 0, "croft").includes(c)) fail("a croft on the neck from a road below its cliff");
  if (!ladderOk(s1, 0, c)) fail("no Ladder up the corner from your road below it");
  if (ladderOk(s1, 1, c)) fail("a Ladder for someone without a road there");
  if (ladderOk(s1, 0, rim) || ladderOk(s1, 0, below)) fail("a Ladder on a hex side");
  if (!legalSpots(s1, 0, "ladder").includes(c)) fail("legalSpots misses the corner Ladder");
  const t = apply(s1, 0, { type: "build", what: "ladder", at: c }).state;
  const paid = Object.entries(COST.ladder).every(([k, n]) => t.players[0].res[k] === s1.players[0].res[k] - n);
  if (!paid) fail("a Ladder didn't cost " + JSON.stringify(COST.ladder));
  if (!t.pieces.l[c]) fail("no Ladder placed");
  if (roadOk(t, 0, rim)) fail("a road straight off the top of a Ladder (no croft between)");
  if (!legalSpots(t, 0, "croft").includes(c)) fail("no croft at the top of the Ladder");
  const t2 = apply(t, 0, { type: "build", what: "croft", at: c }).state;
  if (!roadOk(t2, 0, rim)) fail("no road on along the neck from the croft at the top");
  if (routeLength(t2, 0) < 1) fail("no route");
}
// A Ladder counts as a step, as a road does: croft, road, Ladder, croft keeps the distance
// rule, though the two crofts' corners touch.
{
  const { s, c, below } = upFrom(true);
  const T1 = topo(s);
  const far = T1.edges.get(below).v.find((x) => x !== c);
  s.pieces.v[far] = { owner: 0, kind: "croft" };
  let t = apply(s, 0, { type: "build", what: "road", at: below }).state;
  if (legalSpots(t, 0, "croft").includes(c)) fail("a croft up a cliff with no Ladder");
  t = apply(t, 0, { type: "build", what: "ladder", at: c }).state;
  if (!legalSpots(t, 0, "croft").includes(c)) fail("croft, road, Ladder, croft refused (the Ladder should count as a step)");
  const t2 = apply(t, 0, { type: "build", what: "croft", at: c }).state;
  if (!t2.pieces.v[c] || !t2.pieces.v[far]) fail("croft, road, Ladder, croft didn't build");
  // Next door along a side at the same height is still too near.
  const T2 = topo(t2);
  const level = T2.vertices.get(c).edges.find((e) => T2.edges.get(e).land && T2.edges.get(e).level === T2.vertices.get(c).z);
  const nb = level && T2.edges.get(level).v.find((x) => x !== c);
  if (nb && T2.vertices.get(nb).z === T2.vertices.get(c).z && legalSpots(t2, 0, "croft").includes(nb)) fail("a croft right next door on the same height");
}
// Volcanic Ruin is played only with King of the Hill.
try { upFrom(false); fail("Volcanic Ruin without King of the Hill"); } catch {}
// No birlinn ties up at the neck or summit, even where the haar turns out to be open water.
{
  const s = createGame({ players: ["A", "B"], seed: 3, sea: true, koth: true, scenario: "volcano" });
  for (const h of s.board.hexes) if (h.t === "fog") { h.t = "sea"; delete h.z; }
  s.board.sig += "#open";
  const T2 = topo(s);
  const high = [...T2.edges.values()].filter((e) => e.sea && e.v.some((v) => T2.vertices.get(v).z >= 2));
  if (!high.length) fail("test setup: no sea edge by the neck");
  s.setup = null;
  s.turn = { n: 5, player: 0, rolled: true, todo: [], dice: null, devPlayed: false, builtShips: [], shipMoved: false };
  for (const e of high) { const v = e.v[0]; s.pieces.v[v] = { owner: 0, kind: "croft" }; if (shipOk(s, 0, e.id)) fail("a birlinn at the cliffs " + e.id); delete s.pieces.v[v]; }
}
// Up from a birlinn: no croft from the boat; a Ladder straight up the cliff at a corner
// where the birlinn is (pieces.l, by corner), taking no hex side, so birlinns still pass;
// the birlinn is then held fast; a croft and roads go on from the top.
{
  const s = createGame({ players: ["A", "B"], seed: 3, sea: true, koth: true, scenario: "volcano" });
  for (const h of s.board.hexes) if (h.t === "fog") { h.t = "pine"; h.n = 5; } // the haar found: base land, one up
  s.board.sig += "#land";
  const T3 = topo(s);
  const face = (e) => { const E = T3.edges.get(e); return E.land && E.sea && E.hexes.length === 2 && E.v.every((v) => T3.vertices.get(v).z === 1); };
  const faceE = [...T3.edges.keys()].find(face);
  const [a, b] = T3.edges.get(faceE).v;
  s.setup = null;
  s.turn = { n: 5, player: 0, rolled: true, todo: [], dice: null, devPlayed: false, builtShips: [], shipMoved: false };
  s.pieces.e[faceE] = { owner: 0, kind: "ship", turn: 1 };
  s.players[0].res = { timber: 9, limestone: 9, chicken: 9, oats: 9, stone: 9 };
  for (const k of Object.keys(s.bank.res)) s.bank.res[k] -= 9;
  const crofts = legalSpots(s, 0, "croft");
  if (crofts.includes(a) || crofts.includes(b)) fail("a croft from a birlinn below the cliff");
  if (!ladderOk(s, 0, a) || !ladderOk(s, 0, b)) fail("no Ladder up the cliff at the birlinn's corners");
  if (ladderOk(s, 0, faceE)) fail("a cliff Ladder on a hex side");
  if (ladderOk(s, 1, a)) fail("a Ladder up from someone else's birlinn");
  if (!legalSpots(s, 0, "ladder").includes(a)) fail("legalSpots misses the corner Ladder");
  const t = apply(s, 0, { type: "build", what: "ladder", at: a }).state;
  if (!t.pieces.l || !t.pieces.l[a] || t.pieces.l[a].owner !== 0) fail("no Ladder at the corner");
  if (!t.pieces.e[faceE] || t.pieces.e[faceE].kind !== "ship") fail("the Ladder took the birlinn's edge");
  if (!legalSpots(t, 0, "croft").includes(a)) fail("no croft at the top of the Ladder");
  const inland = T3.vertices.get(a).edges.find((e) => T3.edges.get(e).land && !T3.edges.get(e).sea);
  if (inland && roadOk(t, 0, inland)) fail("a road straight off a cliff Ladder (no croft between)");
  const t2 = apply(t, 0, { type: "build", what: "croft", at: a }).state;
  if (inland && !roadOk(t2, 0, inland)) fail("no road on from the croft at the top of the Ladder");
  if (!legalSpots(t, 0, "ship").some((e) => e.split("|").includes(a) || e.split("|").includes(b))) fail("the Ladder blocks birlinns along the shore");
  try { apply(t, 0, { type: "moveShip", from: faceE, to: legalSpots(t, 0, "ship")[0] }); fail("a birlinn at a Ladder sailed off"); } catch {}
  if (piecesLeft(t, 0).ladder !== piecesLeft(s, 0).ladder - 1) fail("a cliff Ladder isn't counted against the six");
}
// King of the Hill only on maps with heights.
if (createGame({ players: ["A", "B"], seed: 1, sea: true, koth: true, scenario: "haar" }).rules.koth) fail("King of the Hill on a flat map");

console.log(ok ? "OK" : "FAILED");
process.exit(ok ? 0 : 1);
