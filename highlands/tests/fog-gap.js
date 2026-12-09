// Fog maps: the fog isles are reached by ship, never by road. A fog hex may lie one
// sea hex off a home island (so a player can, if they choose, put a croft on the coast
// and sail their first ship straight out into the fog), but never right against home
// land, where a road along the shore would uncover it.
//   node highlands/tests/fog-gap.js
// Checks the distance at every table size, then plays the actual setup moves on dealt
// boards: no legal setup road on any legal setup croft may reveal the fog. (Setup
// ships may; that's the bold opening.)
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
console.log(ok ? "OK" : "FAILED");
process.exit(ok ? 0 : 1);
