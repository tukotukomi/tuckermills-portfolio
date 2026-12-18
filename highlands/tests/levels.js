// How the bot levels play against each other: tables of one bot per level (seats rotated),
// across the maps. Prints, per level: wins, average VP at the end, and per game how many
// bank trades, offers and builds it made. For tuning the levels (easy < medium < hard).
//   node tests/levels.js [games per map]
import { createGame, apply, waitingOn, vp } from "../engine/game.js";
import { botStep, respondToOffer, makeRandom } from "../engine/bot.js";

const GAMES = Number(process.argv[2] || 40);
const CONFIGS = [
  { name: "base", sea: false, knights: false },
  { name: "knights", sea: false, knights: true },
  { name: "sea/ulster", sea: true, knights: false, scenario: "ulster" },
  { name: "sea+knights/minch", sea: true, knights: true, scenario: "minch" },
  { name: "sea+koth/volcano", sea: true, knights: false, koth: true, scenario: "volcano" },
];
const LEVELS = ["easy", "medium", "hard"];
const st = Object.fromEntries(LEVELS.map((l) => [l, { seats: 0, won: 0, vp: 0, bank: 0, offers: 0, builds: 0 }]));
let turns = 0, games = 0;
for (const cfg of CONFIGS) {
  for (let g = 0; g < GAMES; g++) {
    const seed = 5000 + g * 7919 + cfg.name.length;
    const rnd = makeRandom(seed ^ 0x2545f491);
    const levelOf = (i) => LEVELS[(g + i) % 3];
    let s = createGame({ players: LEVELS.map((_, i) => ({ name: "Bot " + (i + 1) })), seed, ...cfg });
    let turnSteps = 0, lastTurn = 0, steps = 0;
    const count = (p, a) => {
      if (s.setup) return;
      const S = st[levelOf(p)];
      if (a.type === "bankTrade") S.bank++;
      else if (a.type === "offer") S.offers++;
      else if (a.type === "build") S.builds++;
    };
    while (s.winner === null && steps < 30000 && !(s.turn && s.turn.n > 600)) {
      steps++;
      if (s.offer && !s.pending.length) {
        for (let q = 0; q < 3; q++) {
          const a = respondToOffer(s, q, rnd, levelOf(q));
          if (a) s = apply(s, q, a).state;
        }
      }
      const who = waitingOn(s)[0];
      const r = botStep(s, who, rnd, turnSteps, null, levelOf(who));
      if (!r) break;
      count(who, r.action);
      s = r.state;
      if (s.turn && s.turn.n !== lastTurn) { lastTurn = s.turn.n; turnSteps = 0; } else turnSteps++;
    }
    games++;
    turns += s.turn ? s.turn.n : 0;
    for (let i = 0; i < 3; i++) {
      const S = st[levelOf(i)];
      S.seats++;
      S.vp += vp(s, i);
      if (s.winner === i) S.won++;
    }
  }
}
console.log(`${games} games of 3 (one bot per level), ${(turns / games).toFixed(0)} turns a game on average`);
console.log("level   wins   avg VP  bank trades  offers  builds   (per game)");
for (const l of LEVELS) {
  const S = st[l], n = S.seats;
  console.log(`${l.padEnd(7)} ${String(Math.round((100 * S.won) / n)).padStart(3)}%  ${(S.vp / n).toFixed(1).padStart(6)}  ${(S.bank / n).toFixed(1).padStart(11)}  ${(S.offers / n).toFixed(1).padStart(6)}  ${(S.builds / n).toFixed(1).padStart(6)}`);
}
