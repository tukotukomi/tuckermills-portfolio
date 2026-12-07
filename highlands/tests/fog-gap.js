// Fog maps: no setup road or ship may reach a fog hex. A setup road or ship runs from a
// croft on the home island to a corner that touches hexes up to two steps from it, and
// building it reveals any fog hex touching either end; so every fog hex must be at least
// three steps from every home hex, at every table size.
//   node highlands/tests/fog-gap.js
// Also plays the actual setup moves on dealt boards: every legal setup road or ship, on
// every legal setup croft, and checks none reveals the fog.
import { SCENARIOS, generateBoard } from "../engine/boards.js";
import { createGame, apply, legalSpots } from "../engine/game.js";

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
    console.log(`${sc.id} ${players}p: home land ${land}, fog ${fog.length}, sea ${b.hexes.filter((h) => h.t === "sea").length}, closest fog to home ${min}`);
    if (min < 3) fail(`${sc.id} ${players}p: fog only ${min} from home`);
    // The real thing: try every setup croft and every road or ship from it.
    const names = ["A", "B", "C", "D"].slice(0, players);
    const s = createGame({ players: names, seed: 1, sea: true, scenario: sc.id });
    const p = s.setup.order[s.setup.i];
    for (const v of legalSpots(s, p, "croft")) {
      const s1 = apply(s, p, { type: "build", what: "croft", at: v }).state;
      for (const what of ["road", "ship"]) {
        for (const e of legalSpots(s1, p, what)) {
          const r = apply(s1, p, { type: "build", what, at: e });
          if (r.events.some((x) => x.t === "discover")) fail(`${sc.id} ${players}p: a setup ${what} at ${e} (croft ${v}) reveals the fog`);
        }
      }
    }
  }
}
console.log(ok ? "OK" : "FAILED");
process.exit(ok ? 0 : 1);
