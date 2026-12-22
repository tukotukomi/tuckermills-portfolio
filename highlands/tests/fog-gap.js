// Fog maps: the fog isles are reached by ship, never by road. A fog hex may lie one
// sea hex off a home island (so a player can, if they choose, put a croft on the coast
// and sail their first ship straight out into the fog), but never right against home
// land, where a road along the shore would uncover it.
//   node highlands/tests/fog-gap.js
// Checks the distance at every table size, then plays the actual setup moves on dealt
// boards: no legal setup road on any legal setup croft may reveal the fog. (Setup
// ships may; that's the bold opening.)
import { SCENARIOS, generateBoard } from "../engine/boards.js";
import { createGame, apply, legalSpots, topo } from "../engine/game.js";

let ok = true;
const fail = (m) => { console.log("FAIL", m); ok = false; };
const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

for (const sc of Object.values(SCENARIOS).filter((s) => s.fog)) {
  for (const players of [2, 3, 4]) {
    const b = generateBoard(sc, () => 0.5, players);
    const home = b.hexes.filter((h) => h.home), fog = b.hexes.filter((h) => h.t === "fog");
    let min = Infinity;
    for (const f of fog) for (const h of home) min = Math.min(min, dist(f, h));
    const land = b.hexes.filter((h) => h.t !== "sea" && h.t !== "fog").length;
    const names = ["A", "B", "C", "D"].slice(0, players);
    const s = createGame({ players: names, seed: 1, sea: true, koth: !!sc.needsKoth, scenario: sc.id });
    const p = s.setup.order[s.setup.i];
    let shipFinds = 0;
    for (const v of legalSpots(s, p, "croft")) {
      const s1 = apply(s, p, { type: "build", what: "croft", at: v }).state;
      for (const what of ["road", "ship"]) {
        for (const e of legalSpots(s1, p, what)) {
          const found = apply(s1, p, { type: "build", what, at: e }).events.some((x) => x.t === "discover");
          if (found && what === "road") fail(`${sc.id} ${players}p: a setup road at ${e} (croft ${v}) reveals the fog`);
          if (found && what === "ship") shipFinds++;
        }
      }
    }
    console.log(`${sc.id} ${players}p: home land ${land}, fog ${fog.length}, sea ${b.hexes.filter((h) => h.t === "sea").length}, closest fog to home ${min}, opening ships that find fog ${shipFinds}`);
    if (min < 2) fail(`${sc.id} ${players}p: fog right against home land`);
  }
}
// The flat fog maps with an island bonus: each patch of fog is one isle, however it's found.
for (const [id, isles] of [["hunters", 7], ["brasil", 5]]) {
  for (const players of [2, 3, 4]) {
    const names = ["A", "B", "C", "D"].slice(0, players);
    const s = createGame({ players: names, seed: 3, sea: true, scenario: id });
    const fog = s.board.hexes.filter((h) => h.t === "fog");
    const n = new Set(fog.map((h) => h.isle)).size;
    if (n !== isles) fail(`${id} ${players}p: ${n} fog isles, not ${isles}`);
    if (s.board.fog.terrain.length !== fog.length) fail(`${id} ${players}p: the hidden stack doesn't match the fog`);
    if (s.board.fog.numbers.length !== s.board.fog.terrain.filter((t) => t !== "sea").length) fail(`${id} ${players}p: hidden numbers don't match the hidden land`);
    for (const h of s.board.hexes) if (h.t !== "sea" && h.t !== "fog" && !h.n) fail(`${id} ${players}p: land with no number`);
    if (id === "brasil") {
      const gold = s.board.hexes.find((h) => h.t === "gold");
      if (!fog.some((h) => h.isle === gold.island)) fail("the mist round Hy-Brasil isn't part of it");
    }
    // Sail to every fog hex on the edge of its patch: whatever turns up belongs to that isle.
    let reached = 0;
    const T = topo(s);
    let t = structuredClone(s);
    t.setup = null; t.pending = []; t.turn = { n: 1, player: 0, rolled: true, todo: [], builtShips: [], freeRoads: 0 };
    for (const h of fog) {
      const u = structuredClone(t);
      for (const v of T.hexVerts.get(h.q + "," + h.r)) u.pieces.v[v] = { owner: 0, kind: "croft" };
      const e = legalSpots(u, 0, "ship").find((x) => T.edges.get(x).v.some((v) => T.vertices.get(v).hexes.includes(h.q + "," + h.r)));
      if (!e) continue; // deep in the mist
      reached++;
      u.players[0].res = { timber: 9, limestone: 9, chicken: 9, oats: 9, stone: 9 };
      const r = apply(u, 0, { type: "build", what: "ship", at: e }).state;
      const x = r.board.hexes.find((o) => o.q === h.q && o.r === h.r);
      if (x.t === "fog") fail(`${id}: ${h.q},${h.r} not found`);
      else if (x.t !== "sea" && x.island !== h.isle) fail(`${id}: land found at ${h.q},${h.r} isn't part of its isle`);
    }
    if (reached < fog.length / 2) fail(`${id} ${players}p: only ${reached} of ${fog.length} fog hexes reached`);
  }
}
console.log(ok ? "OK" : "FAILED");
process.exit(ok ? 0 : 1);
