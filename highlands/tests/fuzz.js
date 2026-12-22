// Plays many bot games across every ruleset and checks the engine never breaks.
//   node highlands/tests/fuzz.js [gamesPerConfig]
import { createGame, apply, waitingOn, viewFor, vp, RuleError, topo, nearCorners } from "../engine/game.js";
import { botStep, respondToOffer, makeRandom } from "../engine/bot.js";
import { RES, COMM, BANK_RES, BANK_COMM, LIMITS } from "../engine/data.js";

const GAMES = +(process.argv[2] || 40);
const CONFIGS = [
  { name: "base", sea: false, knights: false },
  { name: "knights", sea: false, knights: true },
  { name: "sea/ulster", sea: true, knights: false, scenario: "ulster" },
  { name: "sea/innsegall", sea: true, knights: false, scenario: "innsegall" },
  { name: "sea/westerocean", sea: true, knights: false, scenario: "westerocean" },
  { name: "sea/haar", sea: true, knights: false, scenario: "haar" },
  { name: "sea/hunters", sea: true, knights: false, scenario: "hunters" },
  { name: "sea/brasil", sea: true, knights: false, scenario: "brasil" },
  { name: "sea+knights/hunters", sea: true, knights: true, scenario: "hunters" },
  { name: "sea+knights/brasil", sea: true, knights: true, scenario: "brasil" },
  { name: "sea+knights/minch", sea: true, knights: true, scenario: "minch" },
  { name: "sea+knights/ulster", sea: true, knights: true, scenario: "ulster" },
  { name: "sea+knights/westerocean", sea: true, knights: true, scenario: "westerocean" },
  { name: "sea+koth/volcano", sea: true, knights: false, koth: true, scenario: "volcano" },
  { name: "sea+knights+koth/volcano", sea: true, knights: true, koth: true, scenario: "volcano" },
];
export const LADDERS = { built: 0 };

function check(s, where) {
  const fail = (m) => {
    throw new Error(`${where}: ${m}`);
  };
  for (const k of RES) {
    const tot = s.bank.res[k] + s.players.reduce((a, p) => a + p.res[k], 0);
    if (tot !== BANK_RES) fail(`${k} total ${tot}`);
  }
  for (const k of COMM) {
    const tot = s.bank.comm[k] + s.players.reduce((a, p) => a + p.comm[k], 0);
    if (tot !== (s.rules.knights ? BANK_COMM : 0)) fail(`${k} total ${tot}`);
  }
  for (const p of s.players) for (const n of [...Object.values(p.res), ...Object.values(p.comm)]) if (n < 0) fail("negative cards");
  // King of the Hill: Ladders go only up corners, where there's a cliff: a raised shore by
  // their owner's birlinn, or land of two heights meeting. No Ladder on a hex side.
  const T = topo(s);
  for (const [v, l] of Object.entries(s.pieces.l || {})) {
    const V = T.vertices.get(v);
    const ship = V.edges.some((e) => s.pieces.e[e] && s.pieces.e[e].kind === "ship" && s.pieces.e[e].owner === l.owner);
    const shore = V.hexes.some((k) => T.hexMap.get(k).t === "sea");
    if (!s.rules.koth || V.z < 1 || !((shore && ship) || V.low < V.z)) fail("a Ladder off a cliff " + v);
  }
  s.players.forEach((_, i) => {
    const n = Object.values(s.pieces.l || {}).filter((x) => x.owner === i).length;
    if (n > LIMITS.ladder) fail("too many ladders");
  });
  for (const [e, pc] of Object.entries(s.pieces.e)) if (pc.kind === "ladder") fail("a Ladder on a hex side " + e);
  s.players.forEach((_, i) => {
    const cnt = (kind) => [...Object.values(s.pieces.v), ...Object.values(s.pieces.e)].filter((x) => x.owner === i && x.kind === kind).length;
    for (const kind of ["road", "ship", "croft", "tower", "ladder"]) if (cnt(kind) > LIMITS[kind]) fail(`too many ${kind}`);
    for (const lvl of [1, 2, 3]) {
      const n = Object.values(s.pieces.k).filter((k) => k.owner === i && k.level === lvl).length;
      if (n > LIMITS.knightPerLevel) fail(`too many level ${lvl} knights`);
    }
  });
  // No building next to another (a Ladder's climb counts as a step: nearCorners).
  for (const v of Object.keys(s.pieces.v)) if (nearCorners(s, v).some((w) => s.pieces.v[w])) fail("buildings too near " + v);
  for (const v of Object.keys(s.pieces.v)) if (s.pieces.k[v]) fail("knight on a building");
  if (s.rules.knights) {
    for (const [t, m] of Object.entries(s.metro)) if (m && s.pieces.v[m.v]?.metro !== t) fail("metro mismatch");
  }
  // Views must not leak other hands.
  const v = viewFor(s, 0);
  const pd = s.pending[0];
  const peeking = pd && pd.type === "masterMerchant" && pd.who[0] === 0 && pd.target === 1;
  if (s.winner === null && v.players[1].res !== null && !peeking) fail("view leaks a hand");
  if (s.winner === null && Array.isArray(v.players[1].progress) && !(pd && pd.type === "spy" && pd.who[0] === 0 && pd.target === 1))
    fail("view leaks progress cards");
  if (v.rng !== undefined) fail("view leaks rng");
}

const totals = {};
const rejects = {};
let failures = 0;
for (const cfg of CONFIGS) {
  const stat = (totals[cfg.name] = { games: 0, won: 0, turns: 0, actions: 0, stuck: 0, attacks: 0, maxTurns: 0 });
  for (let g = 0; g < GAMES; g++) {
    const n = 2 + (g % 3);
    const seed = 1000 + g * 7919 + cfg.name.length;
    const rnd = makeRandom(seed ^ 0x5bd1e995);
    const levels = ["easy", "medium", "hard"];
    const levelOf = (i) => levels[(g + i) % 3]; // every table mixes the bot levels
    let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: "Bot " + (i + 1) })), seed, ...cfg });
    const log = [];
    let turnSteps = 0, lastTurn = 0, steps = 0;
    try {
      while (s.winner === null && steps < 30000) {
        steps++;
        if (s.offer && !s.pending.length) {
          for (let q = 0; q < n; q++) {
            const a = respondToOffer(s, q, rnd, levelOf(q));
            if (a) {
              s = apply(s, q, a).state;
              log.push([q, a]);
            }
          }
        }
        const who = waitingOn(s)[0];
        const r = botStep(s, who, rnd, turnSteps, (a, msg) => {
          const key = `${cfg.name} ${a.type}${a.what ? ":" + a.what : ""}${a.card ? ":" + a.card : ""} -> ${msg}`;
          rejects[key] = (rejects[key] || 0) + 1;
        }, levelOf(who));
        if (!r) {
          stat.stuck++;
          console.log(`STUCK ${cfg.name} seed ${seed}`, JSON.stringify(s.pending[0] || s.setup || s.turn).slice(0, 300));
          break;
        }
        log.push([who, r.action]);
        s = r.state;
        if (r.events.some((e) => e.t === "attack")) stat.attacks++;
        if (s.turn && s.turn.n !== lastTurn) {
          lastTurn = s.turn.n;
          turnSteps = 0;
        } else turnSteps++;
        check(s, `${cfg.name} seed ${seed} step ${steps}`);
        if (s.turn && s.turn.n > 600) break;
      }
      // Replay: same seed and actions give the same game.
      let t = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: "Bot " + (i + 1) })), seed, ...cfg });
      for (const [p, a] of log) t = apply(t, p, a).state;
      if (JSON.stringify(t) !== JSON.stringify(s)) throw new Error("replay differs");
    } catch (e) {
      failures++;
      console.log(`FAIL ${cfg.name} seed ${seed}: ${e.stack}`);
    }
    stat.games++;
    stat.actions += steps;
    if (s.winner !== null) {
      stat.won++;
      stat.turns += s.turn.n;
      stat.maxTurns = Math.max(stat.maxTurns, s.turn.n);
    }
  }
}

console.log("\nconfig                     games won stuck avgTurns maxTurns attacks");
for (const [name, t] of Object.entries(totals)) {
  console.log(`${name.padEnd(26)} ${String(t.games).padStart(5)} ${String(t.won).padStart(3)} ${String(t.stuck).padStart(5)} ${(t.turns / Math.max(1, t.won)).toFixed(0).padStart(8)} ${String(t.maxTurns).padStart(8)} ${String(t.attacks).padStart(7)}`);
}
console.log("\nMost common refused bot tries:");
Object.entries(rejects).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, n]) => console.log(String(n).padStart(7), k));
console.log(failures ? `\n${failures} FAILURES` : "\nOK");
process.exit(failures ? 1 : 0);
