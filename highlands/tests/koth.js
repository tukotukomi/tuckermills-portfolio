// King of the Hill on Volcanic Ruin: heights, climbs and Ladders.
//   node highlands/tests/koth.js
// Checks the volcano's shape (every climb is one level; the summit is reached only by
// climbing), then plays a ladder up from a croft on the base: a road can't go up a height,
// a ladder can (and only one level, joined to the builder's own roads), and a ladder
// carries the road on, counting toward the longest route. The map needs King of the Hill.
import { createGame, apply, topo, legalSpots, roadOk, ladderOk, shipOk, routeLength, piecesLeft } from "../engine/game.js";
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
// Climbs: one level at most, and the summit's corners are all at the top.
const s0 = createGame({ players: ["A", "B"], seed: 3, sea: true, koth: true, scenario: "volcano" });
const T = topo(s0);
for (const e of T.edges.values()) if (e.land && e.climb > 1) fail("a climb of " + e.climb + " at " + e.id);
const summit = s0.board.hexes.find((h) => h.z === 3);
for (const v of T.hexVerts.get(summit.q + "," + summit.r)) if (T.vertices.get(v).z !== 3) fail("summit corner below the top");

// A croft on the base, its own road, and the way up.
function upFrom(koth) {
  let s = createGame({ players: ["A", "B"], seed: 3, sea: true, koth, scenario: "volcano" });
  const T = topo(s);
  // A base corner (level 1) with a climb edge out of it, and a level-1 edge beside it.
  const landClimb = (e) => T.edges.get(e).climb === 1 && T.edges.get(e).land;
  const v = [...T.vertices.values()].find((x) => x.z === 1 && x.edges.some(landClimb) && x.edges.some((e) => !T.edges.get(e).climb && T.edges.get(e).land));
  const climb = v.edges.find(landClimb);
  const flat = v.edges.find((e) => !T.edges.get(e).climb && T.edges.get(e).land);
  s.setup = null;
  s.turn = { n: 5, player: 0, rolled: true, todo: [], dice: null, devPlayed: false, builtShips: [], shipMoved: false };
  s.pieces.v[v.id] = { owner: 0, kind: "croft" };
  s.players[0].res = { timber: 9, limestone: 9, chicken: 9, oats: 9, stone: 9 };
  for (const k of Object.keys(s.bank.res)) s.bank.res[k] -= 9;
  return { s, v: v.id, climb, flat };
}
{
  const { s, climb, flat } = upFrom(true);
  if (roadOk(s, 0, climb)) fail("a road may go up a height");
  if (!ladderOk(s, 0, climb)) fail("no ladder up from your own croft");
  if (!roadOk(s, 0, flat)) fail("no road along the level");
  if (ladderOk(s, 0, flat)) fail("a ladder on the level");
  if (ladderOk(s, 1, climb)) fail("a ladder for someone not joined to it");
  if (!legalSpots(s, 0, "ladder").includes(climb)) fail("legalSpots misses the ladder");
  let t;
  try { t = apply(s, 0, { type: "build", what: "road", at: climb }); fail("built a road up a height"); } catch {}
  t = apply(s, 0, { type: "build", what: "ladder", at: climb }).state;
  const paid = Object.entries(COST.ladder).every(([k, n]) => t.players[0].res[k] === 9 - n);
  if (!paid) fail("a ladder didn't cost " + JSON.stringify(COST.ladder));
  if (t.pieces.e[climb].kind !== "ladder") fail("no ladder placed");
  // No road straight off the top of the ladder: a croft there first, then the road goes on.
  const top = topo(t).edges.get(climb).v.find((x) => topo(t).vertices.get(x).z === 2);
  const onward = topo(t).vertices.get(top).edges.find((e) => e !== climb && topo(t).edges.get(e).land && !topo(t).edges.get(e).climb);
  if (onward && roadOk(t, 0, onward)) fail("a road straight off the top of a ladder (no croft between)");
  t.pieces.v[top] = { owner: 0, kind: "croft" }; // (set by hand: here it'd sit too near the croft below)
  if (onward && !roadOk(t, 0, onward)) fail("no road on from a croft at the top of a ladder");
  delete t.pieces.v[top];
  if (routeLength(t, 0) < 1) fail("the ladder isn't part of the route");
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
