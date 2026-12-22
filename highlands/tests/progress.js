// Every progress card in Tempest's Fury, played for real: each one's effect, the steps it
// asks of other players, and the lasting effects (the Crane, the Merchant, the fleet).
//   node highlands/tests/progress.js
import { createGame, apply, topo, legalSpots, vp, bankRate, openEdge, viewFor, RuleError } from "../engine/game.js";
import { botStep, makeRandom } from "../engine/bot.js";
import { PROGRESS, PROGRESS_VP, RES, COMM, BANK_RES, BANK_COMM, TRACKS } from "../engine/data.js";

let fails = 0;
const tested = new Set();
const fail = (card, m) => { console.log("FAIL", card + ":", m); fails++; };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const hand = (pl) => sum(pl.res) + sum(pl.comm);

// A knights game, its starting crofts and roads placed by bots; then player 0's turn.
function base(seed = 7) {
  let s = createGame({ players: ["A", "B", "C"], seed, knights: true });
  const rnd = makeRandom(seed);
  while (s.setup) {
    const p = s.setup.order[s.setup.i];
    s = botStep(s, p, rnd, 0).state;
  }
  s.pending = [];
  for (const pl of s.players) { for (const k of RES) pl.res[k] = 0; for (const k of COMM) pl.comm[k] = 0; }
  s.bank.res = Object.fromEntries(RES.map((k) => [k, BANK_RES]));
  s.bank.comm = Object.fromEntries(COMM.map((k) => [k, BANK_COMM]));
  s.turn = { n: 10, player: 0, rolled: true, todo: [], dice: { red: 3, yellow: 4, event: "learning", total: 7 }, devPlayed: false, builtShips: [], shipMoved: false };
  return s;
}
const B = base();
if (process.env.DEBUG) console.log("vp", [0, 1, 2].map((p) => vp(B, p)), "crofts", [0, 1, 2].map((p) => Object.values(B.pieces.v).filter((b) => b.owner === p).length));
const T = topo(B);
const fresh = () => structuredClone(B);
const give = (s, p, bag) => { for (const [k, n] of Object.entries(bag)) { const st = RES.includes(k) ? "res" : "comm"; s.players[p][st][k] += n; s.bank[st][k] -= n; } };
const mine = (s, p, kind) => Object.keys(s.pieces.v).filter((v) => s.pieces.v[v].owner === p && (!kind || s.pieces.v[v].kind === kind));
const play = (s, p, card, extra = {}) => {
  if (!s.players[p].progress.includes(card)) s.players[p].progress.push(card);
  tested.add(card);
  return apply(s, p, { type: "playProgress", card, ...extra });
};
const tryApply = (card, fn) => {
  try { return fn(); } catch (e) { if (e instanceof RuleError) { fail(card, "refused: " + e.message); return null; } throw e; }
};
const refused = (card, why, fn) => {
  try { fn(); fail(card, "allowed " + why); } catch (e) { if (!(e instanceof RuleError)) throw e; }
};
// Total cards conserved, nobody negative.
function conserved(card, s) {
  for (const k of RES) if (s.bank.res[k] + s.players.reduce((a, p) => a + p.res[k], 0) !== BANK_RES) fail(card, k + " count changed");
  for (const k of COMM) if (s.bank.comm[k] + s.players.reduce((a, p) => a + p.comm[k], 0) !== BANK_COMM) fail(card, k + " count changed");
  for (const p of s.players) for (const n of [...Object.values(p.res), ...Object.values(p.comm)]) if (n < 0) fail(card, "negative cards");
}
// A played card leaves the hand and goes back under its deck.
function spent(card, before, after, p = 0) {
  const n = (pl) => pl.progress.filter((c) => c === card).length;
  if (n(after.players[p]) !== n(before.players[p]) - 1) fail(card, "still in hand after playing");
  const track = Object.keys(PROGRESS).find((t) => PROGRESS[t][card]);
  if (after.progressDecks[track][0] !== card) fail(card, "not back under its deck");
}
// Make player q the leader (more VP than player 0): a tower or two.
function lead(s, q, n = 1) {
  for (const v of mine(s, q, "croft").slice(0, n)) s.pieces.v[v].kind = "tower";
}
// Place a knight for p on a free corner on one of p's roads.
function knightAt(s, p, level = 1, active = false) {
  const v = legalSpots(s, p, "knight")[0];
  s.pieces.k[v] = { id: s.nextId++, owner: p, level, active, actTurn: -1, promTurn: -1 };
  return v;
}

// ===================== learning =====================
{ // chooseDice (Alchemist): before rolling, pick the two dice; the event die still rolls.
  const c = "chooseDice";
  const s = fresh(); s.turn.rolled = false; s.turn.dice = null; s.turn.todo = [];
  s.players[0].progress.push(c);
  const r = tryApply(c, () => play(s, 0, c, { red: 2, yellow: 3 }));
  if (r) {
    const d = r.state.turn.dice;
    if (!r.state.turn.rolled || d.red !== 2 || d.yellow !== 3 || d.total !== 5) fail(c, "dice not set: " + JSON.stringify(d));
    if (!d.event) fail(c, "no event die rolled");
    spent(c, s, r.state);
  }
  const s2 = fresh(); s2.players[0].progress.push(c);
  refused(c, "after rolling", () => play(s2, 0, c, { red: 2, yellow: 3 }));
  // Production happens with the chosen numbers.
  const s3 = fresh(); s3.turn.rolled = false; s3.turn.dice = null;
  const v = mine(s3, 0)[0], hk = T.vertices.get(v).hexes.map((k) => s3.board.hexes.find((h) => h.q + "," + h.r === k)).find((h) => h && h.n && h.n !== 7 && h.q + "," + h.r !== s3.board.robber);
  if (hk) {
    const a = Math.min(6, hk.n - 1), b = hk.n - a;
    const r3 = tryApply(c, () => play(s3, 0, c, { red: a, yellow: b }));
    if (r3 && !r3.state.pending.length && hand(r3.state.players[0]) === 0) fail(c, `rolled ${hk.n} beside a croft but produced nothing`);
  }
}
{ // cheapImprovement (Crane): the next improvement this turn costs one less.
  const c = "cheapImprovement";
  const s = fresh(); lead(s, 0); give(s, 0, { paper: 1 });
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    spent(c, s, r.state);
    const r2 = tryApply(c, () => apply(r.state, 0, { type: "improve", track: "learning" })); // level 1 would cost 1: now free
    if (r2) {
      if (r2.state.players[0].track.learning !== 1) fail(c, "no improvement");
      if (r2.state.players[0].comm.paper !== 1) fail(c, "paid for a free level");
      refused(c, "a second discount", () => apply(r2.state, 0, { type: "improve", track: "learning" })); // level 2 costs 2: can't with 1
    }
  }
}
{ // freeWall (Engineer): a free barmkin on your tower.
  const c = "freeWall";
  const s = fresh(); lead(s, 0); const v = mine(s, 0, "tower")[0];
  const r = tryApply(c, () => play(s, 0, c, { v }));
  if (r) { if (!r.state.pieces.v[v].wall) fail(c, "no barmkin"); spent(c, s, r.state); conserved(c, r.state); }
  const s2 = fresh(); refused(c, "on a croft", () => play(s2, 0, c, { v: mine(s2, 0, "croft")[0] }));
}
{ // swapNumbers (Inventor): swap two numbers, not 2, 12, 6 or 8.
  const c = "swapNumbers";
  const s = fresh();
  const ok = s.board.hexes.filter((h) => h.n && ![2, 12, 6, 8].includes(h.n) && h.n);
  const [a, b] = ok.filter((h, i) => ok.findIndex((x) => x.n === h.n) === i).slice(0, 2);
  const ka = a.q + "," + a.r, kb = b.q + "," + b.r;
  const r = tryApply(c, () => play(s, 0, c, { a: ka, b: kb }));
  if (r) {
    const na = r.state.board.hexes.find((h) => h.q + "," + h.r === ka).n, nb = r.state.board.hexes.find((h) => h.q + "," + h.r === kb).n;
    if (na !== b.n || nb !== a.n) fail(c, "numbers not swapped");
    // The view (what the board draws) shows the new numbers too.
    const vw = viewFor(r.state, 0);
    if (vw.board.hexes.find((h) => h.q + "," + h.r === ka).n !== b.n) fail(c, "the view still shows the old number");
    spent(c, s, r.state);
  }
  const six = s.board.hexes.find((h) => h.n === 6 || h.n === 8);
  refused(c, "a 6 or 8", () => play(fresh(), 0, c, { a: six.q + "," + six.r, b: kb }));
}
for (const [c, terrain, res] of [["oatsBonus", "rigs", "oats"], ["stoneBonus", "crags", "stone"]]) {
  // Irrigation / Mining: 2 for each such hex beside your buildings.
  const s = fresh();
  const n = s.board.hexes.filter((h) => h.t === terrain && T.hexVerts.get(h.q + "," + h.r).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === 0)).length;
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    if (r.state.players[0].res[res] !== 2 * n) fail(c, `got ${r.state.players[0].res[res]} ${res} for ${n} ${terrain}`);
    spent(c, s, r.state); conserved(c, r.state);
  }
  if (!n) console.log(`  (${c}: no ${terrain} beside player 0 on this board; checked the zero case)`);
}
{ // cheapTower (Medicine): a croft to a tower for 2 stone and 1 oats.
  const c = "cheapTower";
  const s = fresh(); give(s, 0, { stone: 2, oats: 1 }); const v = mine(s, 0, "croft")[0];
  const r = tryApply(c, () => play(s, 0, c, { v }));
  if (r) {
    if (r.state.pieces.v[v].kind !== "tower") fail(c, "no tower");
    if (hand(r.state.players[0]) !== 0) fail(c, "wrong price");
    if (vp(r.state, 0) !== vp(s, 0) + 1) fail(c, "no point for the tower");
    spent(c, s, r.state); conserved(c, r.state);
  }
  const s2 = fresh(); give(s2, 0, { stone: 1, oats: 1 });
  refused(c, "without the stone", () => play(s2, 0, c, { v: mine(s2, 0, "croft")[0] }));
  const s3 = fresh(); give(s3, 0, { stone: 1, oats: 1 });
  try { play(s3, 0, c, { v: mine(s3, 0, "croft")[0] }); } catch (e) { if (s3.players[0].progress.includes(c) === false) fail(c, "card lost when refused"); }
}
{ // vpLearning / vpClan: a point the moment it's drawn, never held.
  for (const [c, track] of [["vpLearning", "learning"], ["vpClan", "clan"]]) {
    tested.add(c);
    const s = fresh(); s.progressDecks[track].push(c); // top of the deck
    s.players[0].track[track] = 1;
    s.turn.rolled = false; s.turn.dice = null;
    const before = vp(s, 0);
    // Roll until the event die shows this track with red 1 or 2 (the gate at level 1).
    let r = null;
    for (let seed = 1; seed < 500 && !r; seed++) {
      const x = structuredClone(s); x.rng = seed;
      const y = apply(x, 0, { type: "roll" });
      if (y.state.turn.dice.event === track && y.state.turn.dice.red <= 2) r = y;
    }
    if (!r) { fail(c, "couldn't roll the draw"); continue; }
    if (r.state.players[0].progress.includes(c)) fail(c, "held in the hand");
    if (r.state.players[0].progressVP !== 1 || vp(r.state, 0) !== before + 1) fail(c, "no point");
    if (viewFor(r.state, 1).players[0].vp !== vp(r.state, 0)) fail(c, "others don't see the point");
  }
}
{ // freeRoads (Road Building): two free roads.
  const c = "freeRoads";
  const s = fresh();
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    spent(c, s, r.state);
    if (!r.state.pending[0] || r.state.pending[0].type !== "freeRoads") fail(c, "no free roads to place");
    else {
      const roads0 = Object.values(r.state.pieces.e).filter((e) => e.owner === 0).length;
      let st = r.state;
      for (let i = 0; i < 2; i++) {
        const e = legalSpots(st, 0, "road")[0];
        const x = tryApply(c, () => apply(st, 0, { type: "build", what: "road", at: e }));
        if (!x) break;
        st = x.state;
      }
      if (Object.values(st.pieces.e).filter((e) => e.owner === 0).length !== roads0 + 2) fail(c, "didn't get two roads");
      if (st.pending.length) fail(c, "still waiting after two roads");
      if (hand(st.players[0])) fail(c, "the roads weren't free");
      conserved(c, st);
    }
  }
}
{ // freePromotions (Smith): promote up to two knights free.
  const c = "freePromotions";
  const s = fresh(); const a = knightAt(s, 0, 1); const b = knightAt(s, 0, 1);
  const r = tryApply(c, () => play(s, 0, c, { knights: [a, b] }));
  if (r) {
    if (r.state.pieces.k[a].level !== 2 || r.state.pieces.k[b].level !== 2) fail(c, "not promoted");
    if (hand(r.state.players[0])) fail(c, "paid");
    spent(c, s, r.state);
  }
  const s2 = fresh(); const k2 = knightAt(s2, 0, 2);
  refused(c, "a galloglass without the Fortress", () => play(s2, 0, c, { knights: [k2] }));
  // Both of a rank's places taken: raising one of them first leaves room for the next.
  const s3 = fresh(); const hi = knightAt(s3, 0, 2); knightAt(s3, 0, 2); const lo = knightAt(s3, 0, 1);
  s3.players[0].track.clan = 3;
  const r3 = tryApply(c, () => play(s3, 0, c, { knights: [hi, lo] }));
  if (r3 && (r3.state.pieces.k[hi].level !== 3 || r3.state.pieces.k[lo].level !== 2)) fail(c, "not promoted in turn");
  refused(c, "a rank with no place left", () => play(s3, 0, c, { knights: [lo] }));
}

// ===================== trade =====================
{ // harbourTrade (Commercial Harbour): offer each other player a resource; they must give a commodity.
  const c = "harbourTrade";
  const s = fresh(); give(s, 0, { timber: 2 }); give(s, 1, { silver: 1 }); give(s, 2, { paper: 1 });
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    spent(c, s, r.state);
    let st = r.state;
    const x = tryApply(c, () => apply(st, 0, { type: "harbourOffer", to: 1, res: "timber" }));
    if (x) {
      const y = tryApply(c, () => apply(x.state, 1, { type: "giveCommodity", comm: "silver" }));
      if (y) {
        st = y.state;
        if (st.players[0].comm.silver !== 1 || st.players[1].res.timber !== 1) fail(c, "the swap didn't happen");
        refused(c, "a second barter with the same player", () => apply(st, 0, { type: "harbourOffer", to: 1, res: "timber" }));
        const z = tryApply(c, () => apply(st, 0, { type: "harbourOffer", to: 2, res: "timber" }));
        if (z) {
          const w = tryApply(c, () => apply(z.state, 2, { type: "giveCommodity", comm: "paper" }));
          if (w && w.state.players[0].comm.paper !== 1) fail(c, "second swap didn't happen");
          if (w) conserved(c, w.state);
        }
      }
    }
  }
}
{ // masterMerchant: take 2 cards of your choice from a player with more points.
  const c = "masterMerchant";
  const s = fresh(); lead(s, 1); give(s, 1, { timber: 2, silver: 1 });
  refused(c, "a player without more points", () => play(fresh(), 0, c, { target: 2 }));
  const r = tryApply(c, () => play(s, 0, c, { target: 1 }));
  if (r) {
    spent(c, s, r.state);
    const vw = viewFor(r.state, 0);
    if (!vw.players[1].res) fail(c, "can't see their hand to choose");
    const x = tryApply(c, () => apply(r.state, 0, { type: "takeCards", cards: { timber: 1, silver: 1 } }));
    if (x) {
      if (x.state.players[0].res.timber !== 1 || x.state.players[0].comm.silver !== 1) fail(c, "cards not taken");
      if (x.state.pending.length) fail(c, "still waiting");
      conserved(c, x.state);
    }
  }
}
{ // merchant: on a hex by your building; 2:1 for its resource; 1 VP while you hold him.
  const c = "merchant";
  const s = fresh();
  const hex = T.hexVerts.has("x") ? null : s.board.hexes.map((h) => [h, h.q + "," + h.r]).find(([h, k]) =>
    ["pine", "quarry", "glen", "rigs", "crags"].includes(h.t) && T.hexVerts.get(k).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === 0));
  const [h, k] = hex;
  const res = { pine: "timber", quarry: "limestone", glen: "chicken", rigs: "oats", crags: "stone" }[h.t];
  const before = vp(s, 0), rate0 = bankRate(s, 0, res);
  const r = tryApply(c, () => play(s, 0, c, { hex: k }));
  if (r) {
    spent(c, s, r.state);
    if (vp(r.state, 0) !== before + 1) fail(c, "no point for the Merchant");
    if (bankRate(r.state, 0, res) !== 2) fail(c, `${res} still trades at ${bankRate(r.state, 0, res)} (was ${rate0})`);
    give(r.state, 0, { [res]: 2 });
    const x = tryApply(c, () => apply(r.state, 0, { type: "bankTrade", give: { [res]: 2 }, get: { chicken: res === "chicken" ? 0 : 1, ...(res === "chicken" ? { limestone: 1 } : {}) } }));
    if (x) conserved(c, x.state);
    // Someone else plays one: it's theirs now.
    const s2 = structuredClone(r.state); s2.turn.player = 1;
    const v1 = mine(s2, 1)[0], k1 = T.vertices.get(v1).hexes.find((q) => { const hh = s2.board.hexes.find((z) => z.q + "," + z.r === q); return hh && ["pine", "quarry", "glen", "rigs", "crags"].includes(hh.t); });
    const y = tryApply(c, () => play(s2, 1, c, { hex: k1 }));
    if (y && (vp(y.state, 0) !== before || vp(y.state, 1) !== vp(s2, 1) + 1)) fail(c, "the point didn't move to the new owner");
  }
  const far = s.board.hexes.find((hh) => ["pine", "quarry", "glen", "rigs", "crags"].includes(hh.t) && !T.hexVerts.get(hh.q + "," + hh.r).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === 0));
  refused(c, "a hex away from your buildings", () => play(fresh(), 0, c, { hex: far.q + "," + far.r }));
}
{ // merchantFleet: 2:1 for one kind, this turn.
  const c = "merchantFleet";
  for (const kind of ["chicken", "silver"]) {
    const s = fresh(); give(s, 0, { [kind]: 2 });
    const r = tryApply(c, () => play(s, 0, c, { kind }));
    if (r) {
      spent(c, s, r.state);
      if (bankRate(r.state, 0, kind) !== 2) fail(c, kind + " doesn't trade 2:1");
      const x = tryApply(c, () => apply(r.state, 0, { type: "bankTrade", give: { [kind]: 2 }, get: { timber: 1 } }));
      if (x && x.state.players[0].res.timber !== 1) fail(c, "trade didn't happen");
      const nx = tryApply(c, () => apply(r.state, 0, { type: "endTurn" }));
      if (nx && bankRate(nx.state, 0, kind) === 2) fail(c, "the fleet stayed past the turn");
    }
  }
}
{ // resourceMonopoly: everyone gives you up to 2 of the named resource.
  const c = "resourceMonopoly";
  const s = fresh(); give(s, 1, { chicken: 3 }); give(s, 2, { chicken: 1 });
  const r = tryApply(c, () => play(s, 0, c, { res: "chicken" }));
  if (r) {
    if (r.state.players[0].res.chicken !== 3 || r.state.players[1].res.chicken !== 1 || r.state.players[2].res.chicken !== 0) fail(c, "wrong amounts");
    spent(c, s, r.state); conserved(c, r.state);
  }
}
{ // commodityMonopoly (Trade Monopoly): everyone gives you 1 of the named commodity.
  const c = "commodityMonopoly";
  const s = fresh(); give(s, 1, { paper: 3 }); give(s, 2, { paper: 1 });
  const r = tryApply(c, () => play(s, 0, c, { comm: "paper" }));
  if (r) {
    if (r.state.players[0].comm.paper !== 2 || r.state.players[1].comm.paper !== 2) fail(c, "wrong amounts");
    spent(c, s, r.state); conserved(c, r.state);
  }
}

// ===================== clan =====================
{ // robberAll (Bishop): move the Reiver; rob one card from each player there.
  const c = "robberAll";
  refused(c, "before the first landing", () => play(fresh(), 0, c));
  const s = fresh(); s.robberActive = true; give(s, 1, { timber: 2 }); give(s, 2, { limestone: 2 });
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    spent(c, s, r.state);
    // A hex with both other players on it, if there is one; otherwise one of theirs.
    const hexes = r.state.board.hexes.filter((h) => h.t !== "sea" && h.q + "," + h.r !== r.state.board.robber).map((h) => h.q + "," + h.r);
    const owners = (k) => new Set(T.hexVerts.get(k).map((v) => r.state.pieces.v[v] && r.state.pieces.v[v].owner).filter((o) => o === 1 || o === 2));
    const hex = hexes.sort((a, b) => owners(b).size - owners(a).size)[0];
    const x = tryApply(c, () => apply(r.state, 0, { type: "moveRobber", hex }));
    if (x) {
      if (hand(x.state.players[0]) !== owners(hex).size) fail(c, `robbed ${hand(x.state.players[0])} from ${owners(hex).size} players`);
      if (x.state.pending.length) fail(c, "still waiting: " + x.state.pending[0].type);
      conserved(c, x.state);
    }
  }
}
{ // deserter: they remove a knight of theirs; you place one the same rank.
  const c = "deserter";
  const s = fresh(); const kv = knightAt(s, 1, 2, true);
  const r = tryApply(c, () => play(s, 0, c, { target: 1 }));
  if (r) {
    spent(c, s, r.state);
    const x = tryApply(c, () => apply(r.state, 1, { type: "surrenderKnight", v: kv }));
    if (x) {
      if (x.state.pieces.k[kv]) fail(c, "knight not removed");
      const pd = x.state.pending[0];
      if (!pd || pd.type !== "deserterPlace" || pd.level !== 2) fail(c, "no knight of the same rank to place");
      else {
        const v = legalSpots(x.state, 0, "knight")[0];
        const y = tryApply(c, () => apply(x.state, 0, { type: "placeDeserter", v }));
        if (y && (!y.state.pieces.k[v] || y.state.pieces.k[v].owner !== 0 || y.state.pieces.k[v].level !== 2)) fail(c, "knight not placed");
      }
    }
  }
}
{ // removeRoad (Diplomat): remove an open road; if your own, place it again.
  const c = "removeRoad";
  const s = fresh();
  // Make an open road for player 1: one more road off the end.
  const e1 = legalSpots(s, 1, "road")[0];
  s.pieces.e[e1] = { owner: 1, kind: "road", turn: 1 };
  const open1 = Object.keys(s.pieces.e).filter((e) => s.pieces.e[e].owner === 1 && openEdge(s, e));
  if (!open1.length) fail(c, "no open road found to test");
  else {
    const r = tryApply(c, () => play(s, 0, c, { e: open1[0] }));
    if (r) { if (r.state.pieces.e[open1[0]]) fail(c, "road not removed"); if (r.state.pending.length) fail(c, "asked to replace another's road"); spent(c, s, r.state); }
  }
  const s2 = fresh(); const e0 = legalSpots(s2, 0, "road")[0];
  s2.pieces.e[e0] = { owner: 0, kind: "road", turn: 1 };
  const r2 = tryApply(c, () => play(s2, 0, c, { e: e0 }));
  if (r2) {
    const pd = r2.state.pending[0];
    if (!pd || pd.type !== "freeRoads") fail(c, "not asked to place your own road again");
    else {
      const e = legalSpots(r2.state, 0, "road").find((x) => x !== e0);
      const x = tryApply(c, () => apply(r2.state, 0, { type: "build", what: "road", at: e }));
      if (x && hand(x.state.players[0])) fail(c, "paid to re-place");
    }
  }
}
{ // intrigue: displace another's knight from a corner on your road.
  const c = "intrigue";
  const s = fresh();
  // A corner of player 0's road network with no building; put a player-1 knight there.
  const v = Object.keys(s.pieces.e).filter((e) => s.pieces.e[e].owner === 0).flatMap((e) => T.edges.get(e).v).find((x) => !s.pieces.v[x]);
  s.pieces.k[v] = { id: s.nextId++, owner: 1, level: 1, active: false, actTurn: -1, promTurn: -1 };
  const r = tryApply(c, () => play(s, 0, c, { v }));
  if (r) {
    spent(c, s, r.state);
    if (r.state.pieces.k[v] && r.state.pieces.k[v].owner === 1) fail(c, "knight still there");
    const pd = r.state.pending[0];
    if (pd && pd.type === "displaced") {
      const y = tryApply(c, () => apply(r.state, 1, { type: "relocateKnight", v: pd.options[0] }));
      if (y && !y.state.pieces.k[pd.options[0]]) fail(c, "knight not moved");
    }
  }
}
{ // saboteur: everyone with as many points or more discards half.
  const c = "saboteur";
  const s = fresh(); lead(s, 1); give(s, 1, { timber: 5 }); give(s, 2, { limestone: 4 });
  const p2Equal = vp(s, 2) >= vp(s, 0);
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    spent(c, s, r.state);
    const pd = r.state.pending[0];
    if (!pd || pd.type !== "discard" || pd.amounts[1] !== 2 || (p2Equal && pd.amounts[2] !== 2)) fail(c, "wrong discards: " + JSON.stringify(pd));
    else {
      let st = apply(r.state, 1, { type: "discard", cards: { timber: 2 } }).state;
      if (p2Equal) st = apply(st, 2, { type: "discard", cards: { limestone: 2 } }).state;
      if (st.players[1].res.timber !== 3 || st.pending.length) fail(c, "discard didn't finish");
      conserved(c, st);
    }
  }
}
{ // spy: look at a player's progress cards and take one.
  const c = "spy";
  const s = fresh(); s.players[1].progress.push("merchant", "saboteur");
  const r = tryApply(c, () => play(s, 0, c, { target: 1 }));
  if (r) {
    spent(c, s, r.state);
    const vw = viewFor(r.state, 0);
    if (!Array.isArray(vw.players[1].progress)) fail(c, "can't see their cards");
    const x = tryApply(c, () => apply(r.state, 0, { type: "spyTake", card: "merchant" }));
    if (x && (!x.state.players[0].progress.includes("merchant") || x.state.players[1].progress.includes("merchant"))) fail(c, "card not taken");
    // Once taken, the hand hides again.
    if (x && Array.isArray(viewFor(x.state, 0).players[1].progress)) fail(c, "their hand stayed visible");
  }
}
{ // activateAll (Warlord): all your knights active, free.
  const c = "activateAll";
  const s = fresh(); const a = knightAt(s, 0, 1); const b = knightAt(s, 0, 2);
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    if (!r.state.pieces.k[a].active || !r.state.pieces.k[b].active) fail(c, "not activated");
    if (hand(r.state.players[0])) fail(c, "paid");
    spent(c, s, r.state);
  }
}
{ // wedding: everyone with more points gives you 2 cards of their choice.
  const c = "wedding";
  const s = fresh(); lead(s, 1); lead(s, 2); give(s, 1, { timber: 1, silver: 2 }); give(s, 2, { limestone: 1 });
  const r = tryApply(c, () => play(s, 0, c));
  if (r) {
    spent(c, s, r.state);
    const pd = r.state.pending[0];
    if (!pd || pd.type !== "giveCards" || pd.amounts[1] !== 2 || pd.amounts[2] !== 1) fail(c, "wrong gifts asked: " + JSON.stringify(pd));
    else {
      let st = apply(r.state, 1, { type: "giveCards", cards: { silver: 2 } }).state;
      st = apply(st, 2, { type: "giveCards", cards: { limestone: 1 } }).state;
      if (st.players[0].comm.silver !== 2 || st.players[0].res.limestone !== 1 || st.pending.length) fail(c, "gifts didn't arrive");
      conserved(c, st);
    }
  }
}

// Played on your turn only, after rolling (but the Alchemist), and never while something's pending.
for (const c of ["merchantFleet", "saboteur"]) {
  const s = fresh(); s.turn.player = 1;
  s.players[0].progress.push(c);
  refused(c, "on someone else's turn", () => apply(s, 0, { type: "playProgress", card: c, kind: "chicken" }));
  const s2 = fresh(); s2.turn.rolled = false;
  s2.players[0].progress.push(c);
  refused(c, "before rolling", () => apply(s2, 0, { type: "playProgress", card: c, kind: "chicken" }));
}

// A card that would do nothing is refused, so it stays in the hand.
{
  const keep = (c, why, s, extra = {}) => {
    s.players[0].progress.push(c);
    refused(c, why, () => apply(s, 0, { type: "playProgress", card: c, ...extra }));
  };
  keep("saboteur", "with nobody to sabotage", fresh()); // nobody holds cards
  keep("wedding", "with nobody richer in points", fresh());
  keep("activateAll", "with no wards", fresh());
  keep("deserter", "against a player with no wards", fresh(), { target: 1 });
  keep("spy", "against an empty hand", fresh(), { target: 1 });
  { const s = fresh(); for (const v of mine(s, 0, "tower")) s.pieces.v[v].kind = "croft"; keep("cheapImprovement", "without a tower", s); }
  keep("harbourTrade", "with nothing to offer", fresh());
  { const s = fresh(); lead(s, 1); keep("masterMerchant", "against a player with no cards", s, { target: 1 }); }
  for (const [c, terrain] of [["oatsBonus", "rigs"], ["stoneBonus", "crags"]]) {
    const s = fresh();
    for (const v of mine(s, 0)) if (T.vertices.get(v).hexes.some((k) => { const h = s.board.hexes.find((x) => x.q + "," + x.r === k); return h && h.t === terrain; })) delete s.pieces.v[v];
    keep(c, "with no " + terrain + " beside you", s);
  }
}

// Every card in the decks got a test.
for (const t of Object.keys(PROGRESS)) for (const c of Object.keys(PROGRESS[t])) if (!tested.has(c)) fail(c, "no test");
console.log(fails ? `${fails} failure(s)` : `OK: all ${tested.size} progress cards work`);
process.exit(fails ? 1 : 0);
