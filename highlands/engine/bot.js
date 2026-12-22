// The bots for Hearth & Highlands, at three levels. Used to fill empty seats and to
// fuzz-test the rules engine.
//
// botStep(state, player, rnd, turnSteps, onReject, level) lists candidate actions in a
// weighted random order and returns the first one the engine accepts: { action, state,
// events }. Rejected tries are reported to onReject (handy for spotting rule bugs).
//
// Every level plans where to spread to next (plan): it weighs each open spot it could
// reach (by road, Ladder or birlinn) for its numbers, an island not yet settled, height
// on Volcanic Ruin's volcano and fog still to explore, against how far off it is, and
// builds along the way there. The levels differ in how far they think beyond that:
//   easy:   friendly. Plenty of chance in what it does, and gentle with Gloom. It knows
//           what it's saving for (goalOf), loosely: it mostly trades for what it lacks,
//           mostly turns down trades that cost it what it needs, but now and then just
//           swaps cards on a whim.
//   medium: plays to win. Works toward its next build (goalOf): bank-trades and offers
//           for what it lacks, turns down trades that cost it what it needs (or counters
//           for more), keeps what it needs when it must discard, sends Gloom where she
//           hurts.
//   hard:   as medium, sharper and greedier: surer of its plan, reaches further for the
//           volcano and new isles, counters hard, never trades with anyone close to
//           winning, and aims Gloom and its thieving at the leader.

import {
  apply, RuleError, legalSpots, piecesLeft, bankRate, topo, knightReach, freeTowerFor, vp, openEdge, SUMMIT_VP, nearCorners,
} from "./game.js";
import { RES, COMM, COST, TRACKS } from "./data.js";
import { hexKey } from "./hex.js";
import { PRODUCES } from "./boards.js";

export const BOT_LEVELS = ["easy", "medium", "hard"];
// sharp: how surely it takes its best idea (weights are raised to this power).
// route: how keen on the way to its target. croft: on building crofts.
// accept/counter: answering offers. offer: how often it offers trades.
// island/height/explore: what it'll go out of its way for (an unsettled isle, each level
// up the volcano, a corner on the fog); decay: what each piece on the way costs it, and
// sea: what each birlinn on the way costs, against a road (bolder bots sail further).
// focus (hard): saves for its next croft or tower rather than spend those cards on
// anything else, and raises towers on its best crofts first.
// whim (easy): how often it trades on a whim instead of for its next build.
export const LEVEL = { // (exported for tuning tests)
  easy: { name: "easy", sharp: 1, route: 8, croft: 18, accept: 0.75, counter: 0.6, offer: 0.25, smart: false, ruthless: false, island: 2, height: 1.5, explore: 3, decay: 1.7, sea: 1, endTurn: 1.5, whim: 0.3 },
  medium: { name: "medium", sharp: 1.6, route: 12, croft: 30, accept: 0.85, counter: 0.6, offer: 0.35, smart: true, ruthless: false, island: 2.5, height: 2, explore: 4, decay: 1.4, sea: 0.75, endTurn: 1 },
  hard: { name: "hard", sharp: 2.4, route: 20, croft: 40, accept: 0.6, counter: 0.8, offer: 0.4, smart: true, ruthless: true, island: 3, height: 2.5, explore: 5, decay: 1.2, sea: 0.55, endTurn: 0.6, focus: true },
};
const levelOf = (l) => LEVEL[l] || LEVEL.easy;

export function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    let t = (a = (a + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
const sum = (o) => Object.values(o || {}).reduce((x, y) => x + y, 0);
const store = (o, k) => (RES.includes(k) ? o.res : o.comm);
const has = (pl, bag) => Object.entries(bag).every(([k, n]) => (store(pl, k)[k] || 0) >= n);
const pips = (n) => (n ? 6 - Math.abs(7 - n) : 0);
const cardCount = (pl) => sum(pl.res) + sum(pl.comm);

// The hexes as they are now (numbers can be swapped, fog found), by key.
const hexMaps = new WeakMap();
function hexesOf(s) {
  let m = hexMaps.get(s.board);
  if (!m) hexMaps.set(s.board, (m = new Map(s.board.hexes.map((h) => [hexKey(h.q, h.r), h]))));
  return m;
}

function spotScore(s, v) {
  const H = hexesOf(s);
  return topo(s).vertices.get(v).hexes.reduce((a, k) => {
    const h = H.get(k);
    return a + pips(h.n) + (h.t === "gold" ? 1 : 0);
  }, 0);
}
// What p's buildings already bring in.
function producedKinds(s, p) {
  const T = topo(s), H = hexesOf(s), out = new Set();
  for (const [v, b] of Object.entries(s.pieces.v)) if (b.owner === p) for (const k of T.vertices.get(v).hexes) { const r = PRODUCES[H.get(k).t]; if (r) out.add(r); }
  return out;
}
// What a spot is worth to p: its numbers, then (thinking further) new kinds of card, an
// island not yet settled (its bonus), and height on the volcano.
function spotValue(s, p, v, L) {
  const T = topo(s), H = hexesOf(s), V = T.vertices.get(v), pl = s.players[p];
  let val = spotScore(s, v);
  if (L.smart) {
    const mine = producedKinds(s, p);
    for (const k of new Set(V.hexes.map((x) => PRODUCES[H.get(x).t]).filter(Boolean))) if (!mine.has(k)) val += 1;
  }
  if (s.rules.islandBonus) {
    const isle = V.hexes.map((k) => H.get(k)).find((h) => h.t !== "sea" && h.t !== "fog" && !h.home && h.island !== undefined && !pl.islands.includes(h.island));
    if (isle) val += L.island * s.rules.islandBonus;
  }
  if (s.rules.koth && V.z) val += V.z * L.height;
  if (s.rules.koth && V.z === 3 && s.awards.summit == null) val += SUMMIT_VP * (L.smart ? 2 : 1.5); // first to the top: 4 VP
  return val;
}

function cardsOf(s, pl) {
  const out = [];
  for (const k of [...RES, ...(s.rules.knights ? COMM : [])]) for (let i = 0; i < store(pl, k)[k]; i++) out.push(k);
  return out;
}

function randomBag(s, pl, n, rnd) {
  const cards = cardsOf(s, pl);
  const bag = {};
  for (let i = 0; i < n && cards.length; i++) {
    const k = cards.splice(Math.floor(rnd() * cards.length), 1)[0];
    bag[k] = (bag[k] || 0) + 1;
  }
  return bag;
}

function shuffle(rnd, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const nearWin = (s, q) => vp(s, q) >= s.rules.vpGoal - 2;
function leaderOf(s, p) {
  let best = -1, bv = -1;
  s.players.forEach((_, i) => { if (i === p) return; const v = vp(s, i); if (v > bv) { bv = v; best = i; } });
  return best;
}

// ---------- where to spread to (every level) ----------
// The best open spot within reach, and the first thing to build on the way there. Reach
// runs along p's own roads and birlinns (free) and the open ground beyond them (a piece
// each): hex sides by road, sea edges by birlinn. With heights (King of the Hill) it
// knows where it stands: a road goes on only along sides at its own height, birlinns at
// sea level, and the only way up is at a cliff corner, by a Ladder and then a croft at
// the top (a road can't go on from a bare Ladder), where a croft may stand. Other
// players' buildings and pieces bar the way.
// Returns { target, next, onPath }: next is { e, kind } (a road or birlinn), { ladder: v }
// or { croft: v } (up a cliff); onPath(e) says whether edge e is that next step.
function plan(s, p, L) {
  const T = topo(s), H = hexesOf(s), hi = !!s.rules.koth;
  const lv = (e) => (hi ? T.edges.get(e).level : 0);
  const top = (v) => (hi ? T.vertices.get(v).z : 0);
  const lava = new Set(s.board.lava || []);
  const Ls = s.pieces.l || {};
  const foe = (v) => {
    const b = s.pieces.v[v];
    if (b && b.owner !== p) return true;
    const k = s.pieces.k && s.pieces.k[v];
    return !!(k && k.owner !== p);
  };
  const croftable = (v) => {
    const V = T.vertices.get(v);
    return V.land && !s.pieces.v[v] && !(s.pieces.k && s.pieces.k[v]) && !nearCorners(s, v).some((w) => s.pieces.v[w]);
  };
  // Where p stands now: [corner, height].
  const starts = [];
  for (const [e, pc] of Object.entries(s.pieces.e)) {
    if (pc.owner !== p) continue;
    for (const v of T.edges.get(e).v) starts.push([v, pc.kind === "ship" ? 0 : pc.kind === "ladder" ? top(v) : lv(e)]);
  }
  for (const [v, b] of Object.entries(s.pieces.v)) if (b.owner === p) starts.push([v, top(v)]);
  if (!starts.length) return null;
  // Cheapest way (in pieces) to each [corner, height]: Dijkstra over a small binary heap.
  const key = (v, l) => v + "@" + l;
  const dist = new Map(), prev = new Map(), heap = [];
  const push = (d, k) => {
    heap.push([d, k]);
    for (let i = heap.length - 1; i > 0;) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; }
  };
  const pop = () => {
    const out = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; }
    }
    return out;
  };
  const reach = (k, d, from, act) => { if (dist.has(k) && dist.get(k) <= d) return; dist.set(k, d); prev.set(k, { from, act }); push(d, k); };
  for (const [v, l] of starts) reach(key(v, l), 0, null, null);
  const done = new Set();
  while (heap.length) {
    const [du, k] = pop();
    if (done.has(k) || du > dist.get(k)) continue;
    done.add(k);
    const at = k.lastIndexOf("@"), u = k.slice(0, at), l = +k.slice(at + 1);
    if (du > 16 || (du > 0 && foe(u))) continue;
    const U = T.vertices.get(u);
    for (const e of U.edges) {
      const E = T.edges.get(e), pc = s.pieces.e[e], [a, b] = E.v, w = a === u ? b : a;
      if (pc) {
        if (pc.owner !== p) continue;
        if (pc.kind === "road" && lv(e) === l) reach(key(w, l), du, k, null);
        else if (pc.kind === "ship" && l === 0) reach(key(w, 0), du, k, null);
        continue;
      }
      if (E.land && !lava.has(e) && lv(e) === l) reach(key(w, l), du + 1, k, { e, kind: "road" });
      if (s.rules.sea && E.sea && l === 0 && !(s.board.pirate && E.hexes.includes(s.board.pirate)) && !(hi && E.v.some((x) => T.vertices.get(x).z >= 2)))
        reach(key(w, 0), du + L.sea, k, { e, kind: "ship" });
    }
    // Up a cliff here: a Ladder (unless there's one), then a croft at the top (unless there's one).
    if (hi && l < U.z && U.land && (U.low < U.z || U.hexes.some((x) => H.get(x).t === "sea"))) {
      const mineB = s.pieces.v[u] && s.pieces.v[u].owner === p, mineL = Ls[u] && Ls[u].owner === p;
      if (mineB || croftable(u)) reach(key(u, U.z), du + (mineL ? 0 : 1.5) + (mineB ? 0 : 1.2), k, { climb: u });
    }
  }
  // The target: the best open spot (stood on at its top), or a corner on the fog.
  const fogLeft = !!(s.board.fog && s.board.fog.terrain && s.board.fog.terrain.length);
  let best = null;
  for (const [k, d] of dist) {
    if (d <= 0) continue;
    const at = k.lastIndexOf("@"), v = k.slice(0, at), l = +k.slice(at + 1);
    if (foe(v)) continue;
    const V = T.vertices.get(v);
    let val = l === top(v) && croftable(v) ? spotValue(s, p, v, L) : 0;
    // What's in the haar? Round Volcanic Ruin's volcano it's raised land, a new isle.
    const fog = fogLeft && V.hexes.map((x) => H.get(x)).find((h) => h.t === "fog");
    if (fog) val = Math.max(val, L.explore + 2 + (hi && fog.z ? fog.z * L.height + L.island * (s.rules.islandBonus || 0) * 0.75 : 0)
      + (fog.isle !== undefined && !s.players[p].islands.includes(fog.isle) ? L.island * (s.rules.islandBonus || 0) * 0.5 : 0)); // an isle not yet settled
    if (val <= 0) continue;
    const score = val - d * L.decay;
    if (!best || score > best.score) best = { v, k, d, val, score };
  }
  if (!best) return { target: null, next: null, onPath: () => false }; // (nowhere to go)
  // The first step on the way: walk back from the target to where p stands.
  let next = null;
  for (let k = best.k; k; ) {
    const st = prev.get(k);
    if (!st) break;
    if (st.act) next = st.act;
    k = st.from;
  }
  if (next && next.climb) { // up the cliff: the Ladder first, then the croft
    const u = next.climb;
    next = Ls[u] && Ls[u].owner === p ? { croft: u } : { ladder: u };
  }
  return { target: best, next, onPath: (e) => !!(next && next.e === e) };
}

// ---------- what to build next (medium and hard) ----------
function goalOf(s, p, pn) {
  const pl = s.players[p], left = piecesLeft(s, p);
  if (left.croft > 0 && legalSpots(s, p, "croft").length) return { what: "croft", cost: COST.croft };
  const crofts = Object.values(s.pieces.v).filter((b) => b.owner === p && b.kind === "croft").length;
  const towerOk = left.tower > 0 && crofts > 0;
  if (towerOk && (pl.res.oats + pl.res.stone >= 3 || !pn || !pn.target)) return { what: "tower", cost: COST.tower };
  if (pn && pn.next) {
    if (pn.next.ladder && left.ladder > 0) return { what: "ladder", cost: COST.ladder };
    for (const k of ["road", "ship"]) {
      if (left[k] > 0 && legalSpots(s, p, k).some(pn.onPath)) return { what: k, cost: COST[k] };
    }
  }
  if (towerOk) return { what: "tower", cost: COST.tower };
  if (!s.rules.knights && s.devDeck.length) return { what: "dev", cost: COST.dev };
  return { what: "tower", cost: COST.tower };
}
const missingFor = (pl, cost) => Object.fromEntries(Object.entries(cost).filter(([k, n]) => store(pl, k)[k] < n).map(([k, n]) => [k, n - store(pl, k)[k]]));
function spareFor(s, pl, cost) {
  const out = {};
  for (const k of [...RES, ...(s.rules.knights ? COMM : [])]) {
    const n = store(pl, k)[k] - (cost[k] || 0);
    if (n > 0) out[k] = n;
  }
  return out;
}
const most = (bag) => Object.keys(bag).sort((a, b) => bag[b] - bag[a])[0];

// ---------- answering the rules' questions ----------
function pendingActions(s, p, pd, rnd, L) {
  const pl = s.players[p];
  const T = topo(s), H = hexesOf(s);
  const g = L.smart ? goalOf(s, p, plan(s, p, L)) : null;
  switch (pd.type) {
    case "discard": {
      const n = pd.amounts[p];
      // Medium and hard keep what their next build needs; easy mostly does, but not always.
      const kg = g || (rnd() > L.whim ? goalOf(s, p, plan(s, p, L)) : null);
      if (kg) { // keep what the next build needs; give up the most plentiful of the rest first
        const keep = { ...kg.cost }, bag = {}, have = {};
        for (const k of [...RES, ...(s.rules.knights ? COMM : [])]) have[k] = store(pl, k)[k];
        for (let i = 0; i < n; i++) {
          const k = Object.keys(have).filter((x) => have[x] > 0).sort((a, b) => (have[b] - (keep[b] || 0)) - (have[a] - (keep[a] || 0)))[0];
          have[k]--;
          bag[k] = (bag[k] || 0) + 1;
        }
        return [{ type: "discard", cards: bag }];
      }
      const cards = cardsOf(s, pl);
      const bag = {};
      for (let i = 0; i < n; i++) {
        const j = Math.floor(rnd() * cards.length);
        const k = cards.splice(j, 1)[0];
        bag[k] = (bag[k] || 0) + 1;
      }
      return [{ type: "discard", cards: bag }];
    }
    case "robber": {
      const land = s.board.hexes.filter((h) => h.t !== "sea" && h.t !== "fog").map((h) => hexKey(h.q, h.r)).filter((k) => k !== s.board.robber);
      const owners = (k) => T.hexVerts.get(k).map((v) => s.pieces.v[v]).filter(Boolean);
      const out = [];
      if (L.smart) { // where she costs the others most (the leader above all, for hard)
        const leader = leaderOf(s, p);
        const hurt = (k) => {
          let n = 0;
          for (const b of owners(k)) {
            if (b.owner === p) return -100;
            n += pips(H.get(k).n) * (b.kind === "tower" ? 2 : 1) * (L.ruthless && b.owner === leader ? 2 : 1);
          }
          return n;
        };
        const ranked = land.map((k) => [hurt(k) + rnd() * 0.5, k]).sort((a, b) => b[0] - a[0]);
        out.push(...ranked.slice(0, 2).map(([, k]) => ({ type: "moveRobber", hex: k })));
        if (pd.pirate && rnd() < 0.15) {
          const sea = s.board.hexes.filter((h) => h.t === "sea").map((h) => hexKey(h.q, h.r)).filter((k) => k !== s.board.pirate);
          const ships = (k) => T.hexEdges.get(k).filter((e) => s.pieces.e[e] && s.pieces.e[e].kind === "ship" && s.pieces.e[e].owner !== p).length;
          const best = sea.sort((a, b) => ships(b) - ships(a))[0];
          if (best && ships(best)) out.unshift({ type: "moveRobber", hex: best, pirate: true });
        }
      } else { // easy: anyone's tile but its own, at random
        const good = land.filter((k) => { const o = owners(k).map((b) => b.owner); return o.length && !o.includes(p); });
        out.push({ type: "moveRobber", hex: pick(rnd, good.length ? good : land) });
        if (pd.pirate && rnd() < 0.25) {
          const sea = s.board.hexes.filter((h) => h.t === "sea").map((h) => hexKey(h.q, h.r)).filter((k) => k !== s.board.pirate);
          out.unshift({ type: "moveRobber", hex: pick(rnd, sea), pirate: true });
        }
      }
      out.push({ type: "moveRobber", hex: pick(rnd, land) });
      return out;
    }
    case "steal": {
      if (!L.smart) return [{ type: "steal", victim: pick(rnd, pd.from) }];
      const leader = leaderOf(s, p);
      const order = pd.from.slice().sort((a, b) => (L.ruthless ? (b === leader) - (a === leader) || vp(s, b) - vp(s, a) : 0) || cardCount(s.players[b]) - cardCount(s.players[a]));
      return [{ type: "steal", victim: order[0] }];
    }
    case "gold": {
      const bank = { ...s.bank.res };
      const n = Math.min(pd.n[p], sum(bank));
      const bag = {};
      const want = g ? Object.keys(missingFor(pl, g.cost)).filter((k) => RES.includes(k)) : [];
      for (let i = 0; i < n; i++) {
        const k = want.find((x) => bank[x] > 0) || pick(rnd, RES.filter((r) => bank[r] > 0));
        bank[k]--;
        bag[k] = (bag[k] || 0) + 1;
        if (want.includes(k) && (bag[k] >= (g.cost[k] || 0) - pl.res[k])) want.splice(want.indexOf(k), 1);
      }
      return [{ type: "pickGold", pick: bag }];
    }
    case "aqueduct": {
      const avail = RES.filter((r) => s.bank.res[r] > 0);
      return [{ type: "aqueduct", res: avail.length ? pick(rnd, avail) : null }];
    }
    case "freeRoads": {
      const left = piecesLeft(s, p);
      const pn = plan(s, p, L);
      const out = [];
      if (left.road > 0 && pd.only !== "ship") for (const e of legalSpots(s, p, "road")) out.push({ type: "build", what: "road", at: e });
      if (left.ship > 0 && pd.only !== "road") for (const e of legalSpots(s, p, "ship")) out.push({ type: "build", what: "ship", at: e });
      const on = pn ? out.filter((a) => pn.onPath(a.at)) : [];
      return [...shuffle(rnd, on), ...shuffle(rnd, out).slice(0, 4), { type: "skipFree" }];
    }
    case "cityLoss":
      return Object.keys(s.pieces.v)
        .filter((v) => s.pieces.v[v].owner === p && s.pieces.v[v].kind === "tower" && !s.pieces.v[v].metro)
        .map((v) => ({ type: "loseCity", v }));
    case "defenderTie": {
      const left = (d) => (typeof d === "number" ? d : d.length); // whole decks, or counts in a player's view
      const t = Object.keys(TRACKS).filter((k) => left(s.progressDecks[k]));
      return [{ type: "chooseDeck", track: t.length ? pick(rnd, t) : null }];
    }
    case "progressDiscard":
      return [{ type: "discardProgress", card: pick(rnd, pl.progress) }];
    case "metro":
      return freeTowerFor(s, p).map((v) => ({ type: "placeMetro", v }));
    case "displaced":
      return [{ type: "relocateKnight", v: pick(rnd, pd.options) }];
    case "deserter":
      return Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner === p).map((v) => ({ type: "surrenderKnight", v }));
    case "deserterPlace": {
      const spots = legalSpots(s, p, "knight");
      return [...shuffle(rnd, spots).slice(0, 3).map((v) => ({ type: "placeDeserter", v })), { type: "placeDeserter", v: null }];
    }
    case "spy": {
      const cards = s.players[pd.target].progress;
      return [{ type: "spyTake", card: cards.length ? pick(rnd, cards) : null }];
    }
    case "masterMerchant":
      return [{ type: "takeCards", cards: randomBag(s, s.players[pd.target], pd.n, rnd) }];
    case "giveCards":
      return [{ type: "giveCards", cards: randomBag(s, pl, pd.amounts[p], rnd) }];
    case "harbourGive":
      return [{ type: "giveCommodity", comm: pick(rnd, COMM.filter((c) => pl.comm[c] > 0)) }];
  }
  return [];
}

// ---------- a turn ----------
// Weighted list of [weight, action] for the main part of a turn.
function mainCandidates(s, p, rnd, turnSteps, L) {
  const pl = s.players[p];
  const K = s.rules.knights, SEA = s.rules.sea;
  const c = [];
  const addAll = (w, list, max = 3) => shuffle(rnd, list).slice(0, max).forEach((a) => c.push([w, a]));
  const left = piecesLeft(s, p);
  const pn = plan(s, p, L);
  const g = L.smart ? goalOf(s, p, pn) : null;
  const eg = !L.smart ? goalOf(s, p, pn) : null; // easy's next build: what it loosely saves for
  const want = (g || eg) ? missingFor(pl, (g || eg).cost) : {}, eSpare = eg ? spareFor(s, pl, eg.cost) : {};
  const miss = g ? missingFor(pl, g.cost) : {};
  const spare = g ? spareFor(s, pl, g.cost) : {};

  if (K && pl.progress.length > 4) return [[100, { type: "discardProgress", card: pick(rnd, pl.progress) }]];
  for (const q of (s.turn.harbourTrade || [])) {
    const r = RES.filter((k) => pl.res[k] > 0);
    if (r.length) c.push([5, { type: "harbourOffer", to: q, res: g && most(spare) && RES.includes(most(spare)) ? most(spare) : pick(rnd, r) }]);
  }
  if (s.offer && s.offer.from === p) {
    for (const [q, r] of Object.entries(s.offer.resp)) {
      if (r === "no") continue;
      if (!L.smart) {
        // Take a plain yes, or a counter that doesn't ask more cards of us than it gives.
        if (r === "yes" || sum(r.get) <= sum(r.give)) c.push([40, { type: "confirmTrade", with: +q }]); // someone answered: deal
        continue;
      }
      if (L.ruthless && nearWin(s, +q)) continue; // nothing for someone about to win
      const weGive = r === "yes" ? s.offer.give : r.get, weGet = r === "yes" ? s.offer.get : r.give;
      const helps = Object.keys(weGet).some((k) => miss[k]);
      const fair = sum(weGive) <= sum(weGet) + (L.ruthless ? 0 : 1);
      if (r === "yes" || (helps && fair)) c.push([40, { type: "confirmTrade", with: +q }]);
    }
    c.push([L.smart ? 3 : 1, { type: "cancelOffer" }]);
  }
  // Hard keeps what its next croft or tower needs, unless it can pay for both.
  const keepFor = (cost) => {
    if (!L.focus || !g || (g.what !== "croft" && g.what !== "tower") || sum(miss) > 2) return false;
    const after = {};
    for (const k of Object.keys(g.cost)) after[k] = store(pl, k)[k] - (cost[k] || 0);
    return Object.entries(g.cost).some(([k, n]) => (cost[k] || 0) > 0 && after[k] < n);
  };
  if (has(pl, COST.tower) && left.tower > 0) {
    const towers = legalSpots(s, p, "tower");
    if (L.focus) towers.sort((a, b) => spotScore(s, b) - spotScore(s, a)).slice(0, 2).forEach((v, i) => c.push([40 / (1 + i), { type: "build", what: "tower", at: v }]));
    else addAll(L.smart ? 30 : 20, towers.map((v) => ({ type: "build", what: "tower", at: v })));
  }
  if (has(pl, COST.croft) && left.croft > 0) {
    const spots = legalSpots(s, p, "croft").sort((a, b) => spotValue(s, p, b, L) - spotValue(s, p, a, L));
    spots.slice(0, L.smart ? 2 : 3).forEach((v, i) => c.push([L.croft / (1 + i), { type: "build", what: "croft", at: v }]));
  }
  // Roads, Ladders and birlinns: along the way to the best spot in reach first.
  const wantRoads = left.croft > 0 && legalSpots(s, p, "croft").length < 2;
  const pieceKinds = [["road", true], ["ship", SEA], ["ladder", s.rules.koth]];
  for (const [what, on] of pieceKinds) {
    if (!on || left[what] <= 0 || !has(pl, COST[what]) || (g && g.what !== what && keepFor(COST[what]))) continue;
    const spots = legalSpots(s, p, what);
    const toward = pn ? spots.filter(pn.onPath) : [];
    addAll(L.route * (wantRoads ? 1.5 : 1), toward.map((e) => ({ type: "build", what, at: e })), 2);
    const rest = spots.filter((e) => !toward.includes(e)).map((e) => ({ type: "build", what, at: e }));
    if (!L.smart) addAll(toward.length ? (wantRoads ? 1.5 : 0.5) : (wantRoads ? 5 : 1.5), rest); // easy wanders off its way now and then
    else if (!toward.length) addAll(0.5, rest, 2);
  }
  // The plan's climb, when it's next: a Ladder up the cliff, or the croft at its top.
  if (pn && pn.next && pn.next.ladder && left.ladder > 0 && has(pl, COST.ladder) && legalSpots(s, p, "ladder").includes(pn.next.ladder))
    c.push([L.route * 1.5 + 4, { type: "build", what: "ladder", at: pn.next.ladder }]);
  if (pn && pn.next && pn.next.croft && left.croft > 0 && has(pl, COST.croft))
    c.push([L.croft * 1.5, { type: "build", what: "croft", at: pn.next.croft }]);
  // King of the Hill: up the cliff from a birlinn moored under a raised hex, where there's
  // open land above worth a croft.
  if (s.rules.koth && left.ladder > 0 && has(pl, COST.ladder) && !keepFor(COST.ladder)) {
    const T = topo(s);
    for (const v of legalSpots(s, p, "ladder")) {
      if (v.includes("|")) continue; // (a climb between heights: done above)
      // Only where a croft can stand at its top (no road goes on from a bare Ladder), and
      // only if this player can still build one.
      const V = T.vertices.get(v);
      if (s.pieces.v[v] || nearCorners(s, v).some((x) => s.pieces.v[x]) || left.croft <= 0) continue;
      const best = spotValue(s, p, v, L);
      if (best > 0) c.push([L.route + best, { type: "build", what: "ladder", at: v }]);
    }
  }
  if (SEA && !s.turn.shipMoved && rnd() < 0.3) {
    const held = (e) => { const Lm = s.pieces.l || {}; return Lm[e] || e.split("|").some((v) => Lm[v] && Lm[v].owner === p); };
    const ships = Object.keys(s.pieces.e).filter((e) => s.pieces.e[e].owner === p && s.pieces.e[e].kind === "ship" && !held(e));
    const targets = legalSpots(s, p, "ship");
    const toward = pn ? targets.filter(pn.onPath) : [];
    if (ships.length && targets.length) c.push([toward.length ? 3 : 1, { type: "moveShip", from: pick(rnd, ships), to: pick(rnd, toward.length ? toward : targets) }]);
  }
  if (!K && s.devDeck.length && has(pl, COST.dev) && !keepFor(COST.dev)) c.push([g ? (g.what === "dev" ? 10 : 2) : 4, { type: "buyDev" }]);
  if (!K && !s.turn.devPlayed) {
    for (const d of pl.dev) {
      if (d.t >= s.turn.n || d.k === "vp") continue;
      if (!L.smart) {
        if (d.k === "knight") c.push([3, { type: "playDev", card: "knight" }]);
        if (d.k === "roads") c.push([3, { type: "playDev", card: "roads" }]);
        if (d.k === "plenty") c.push([3, { type: "playDev", card: "plenty", take: [pick(rnd, RES), pick(rnd, RES)] }]);
        if (d.k === "monopoly") c.push([3, { type: "playDev", card: "monopoly", res: pick(rnd, RES) }]);
        continue;
      }
      if (d.k === "knight") c.push([gloomOnMe(s, p) ? 12 : 3, { type: "playDev", card: "knight" }]);
      if (d.k === "roads" && pn && pn.target) c.push([6, { type: "playDev", card: "roads" }]);
      if (d.k === "plenty") {
        const want = Object.keys(miss).filter((k) => RES.includes(k));
        c.push([want.length ? 8 : 2, { type: "playDev", card: "plenty", take: [want[0] || pick(rnd, RES), want[1] || want[0] || pick(rnd, RES)] }]);
      }
      if (d.k === "monopoly") { // the card the others hold most of
        const held = (k) => s.players.reduce((a, o, i) => a + (i === p ? 0 : o.res[k]), 0);
        const k = RES.slice().sort((a, b) => held(b) - held(a))[0];
        c.push([held(k) >= 4 ? 9 : 1, { type: "playDev", card: "monopoly", res: k }]);
      }
    }
  }
  if (K) {
    if (has(pl, COST.wall)) addAll(2, legalSpots(s, p, "wall").map((v) => ({ type: "build", what: "wall", at: v })));
    if (has(pl, COST.knight)) addAll(3, legalSpots(s, p, "knight").map((v) => ({ type: "build", what: "knight", at: v })), 2);
    const mine = Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner === p);
    for (const v of mine) {
      const k = s.pieces.k[v];
      if (!k.active && has(pl, COST.activate)) c.push([s.barbarian.pos >= 4 ? 6 : 2, { type: "activateKnight", v }]);
      if (has(pl, COST.promote)) c.push([2, { type: "promoteKnight", v }]);
      if (k.active && k.actTurn !== s.turn.n) {
        const reach = knightReach(s, p, v);
        if (reach.empty.length && rnd() < 0.3) c.push([1, { type: "moveKnight", from: v, to: pick(rnd, reach.empty) }]);
        for (const w of reach.enemies) c.push([2, { type: "displaceKnight", from: v, to: w }]);
        if (s.board.robber && topo(s).vertices.get(v).hexes.includes(s.board.robber)) c.push([L.smart && gloomOnMe(s, p) ? 8 : 3, { type: "chaseRobber", v }]);
      }
    }
    for (const t of Object.keys(TRACKS)) {
      if ((pl.comm[TRACKS[t]] || 0) > pl.track[t]) c.push([6, { type: "improve", track: t }]);
    }
    for (const card of new Set(pl.progress)) {
      const a = progressArgs(s, p, card, rnd);
      if (a) c.push([3, a]);
    }
  }
  // Bank trades. Medium and hard: what the next build lacks, paid for out of what it
  // doesn't need. Easy: mostly the same, but it pays with anything it has plenty of
  // (even what it needs), and now and then trades for a card on a whim.
  for (const k of [...RES, ...(K ? COMM : [])]) {
    const rate = bankRate(s, p, k);
    const have = store(pl, k)[k];
    if (have < rate) continue;
    if (g) {
      const want = Object.keys(miss).find((r) => RES.includes(r) && r !== k && s.bank.res[r] > 0);
      if (want && (spare[k] || 0) >= rate) c.push([14, { type: "bankTrade", give: { [k]: rate }, get: { [want]: 1 } }]);
    } else if (rnd() < L.whim) {
      const any = pick(rnd, RES.filter((r) => r !== k && s.bank.res[r] > 0));
      if (any && have >= rate + 1) c.push([1, { type: "bankTrade", give: { [k]: rate }, get: { [any]: 1 } }]);
    } else {
      const need = Object.keys(want).find((r) => RES.includes(r) && r !== k && s.bank.res[r] > 0);
      if (need && ((eSpare[k] || 0) >= rate || have >= rate + 2)) c.push([8, { type: "bankTrade", give: { [k]: rate }, get: { [need]: 1 } }]);
    }
  }
  // Offers to the table.
  if (!s.offer && turnSteps < 8 && rnd() < L.offer) {
    if (g) {
      const want = Object.keys(miss).find((k) => RES.includes(k));
      const give = most(spare);
      if (want && give && give !== want) c.push([5, { type: "offer", give: { [give]: 1 }, get: { [want]: 1 } }]);
    } else {
      const cards = cardsOf(s, pl);
      const spareCards = cards.filter((k) => eSpare[k] > 0);
      const need = Object.keys(want).filter((k) => RES.includes(k));
      if (cards.length) {
        const gv = rnd() < L.whim || !spareCards.length ? pick(rnd, cards) : pick(rnd, spareCards);
        const w = rnd() < L.whim || !need.length ? pick(rnd, RES.filter((r) => r !== gv)) : pick(rnd, need.filter((r) => r !== gv).length ? need.filter((r) => r !== gv) : RES.filter((r) => r !== gv));
        c.push([1, { type: "offer", give: { [gv]: 1 }, get: { [w]: 1 } }]);
        // Now and then, just ask for a card and let the others name their price.
        c.push([0.5, { type: "offer", give: {}, get: { [w]: 1 } }]);
      }
    }
  }
  c.push([L.endTurn + turnSteps, { type: "endTurn" }]);
  return c;
}

// Is Gloom on one of p's tiles?
function gloomOnMe(s, p) {
  if (!s.board.robber) return false;
  return topo(s).hexVerts.get(s.board.robber).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p);
}

function progressArgs(s, p, card, rnd) {
  const others = s.players.map((_, i) => i).filter((i) => i !== p);
  const T = topo(s);
  const spot = (what) => {
    const sp = legalSpots(s, p, what);
    return sp.length ? pick(rnd, sp) : null;
  };
  const P = (extra) => ({ type: "playProgress", card, ...extra });
  switch (card) {
    case "chooseDice": return null; // played before rolling
    case "freePromotions": {
      const ks = Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner === p && s.pieces.k[v].level < 3);
      return ks.length ? P({ knights: shuffle(rnd, ks).slice(0, 2) }) : null;
    }
    case "cheapTower": { const v = spot("tower"); return v ? P({ v }) : null; }
    case "freeWall": { const v = spot("wall"); return v ? P({ v }) : null; }
    case "swapNumbers": {
      const hs = s.board.hexes.filter((h) => h.n && ![2, 12, 6, 8].includes(h.n)).map((h) => hexKey(h.q, h.r));
      return hs.length >= 2 ? P({ a: hs[0], b: pick(rnd, hs.slice(1)) }) : null;
    }
    case "merchant": {
      const hexes = s.board.hexes.map((h) => hexKey(h.q, h.r)).filter((k) =>
        T.hexVerts.get(k).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p));
      return hexes.length ? P({ hex: pick(rnd, hexes) }) : null;
    }
    case "merchantFleet": return P({ kind: pick(rnd, [...RES, ...COMM]) });
    case "resourceMonopoly": return P({ res: pick(rnd, RES) });
    case "commodityMonopoly": return P({ comm: pick(rnd, COMM) });
    case "masterMerchant": {
      const t = others.filter((i) => vp(s, i) > vp(s, p));
      return t.length ? P({ target: pick(rnd, t) }) : null;
    }
    case "deserter":
    case "spy":
      return P({ target: pick(rnd, others) });
    case "removeRoad": {
      const open = Object.keys(s.pieces.e).filter((e) => openEdge(s, e));
      return open.length ? P({ e: pick(rnd, open) }) : null;
    }
    case "intrigue": {
      const ks = Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner !== p &&
        T.vertices.get(v).edges.some((e) => s.pieces.e[e] && s.pieces.e[e].owner === p));
      return ks.length ? P({ v: pick(rnd, ks) }) : null;
    }
    default: return P({});
  }
}

function weightedOrder(rnd, list, sharp = 1) {
  // Efraimidis-Spirakis: sort by rnd^(1/w), highest first. A sharper bot raises the
  // weights to a power first, so it takes its best ideas more surely.
  return list.map(([w, a]) => [Math.pow(rnd(), 1 / Math.pow(w, sharp)), a]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
}

export function candidates(s, p, rnd, turnSteps = 0, level = "easy") {
  const L = levelOf(level);
  if (s.pending.length) return pendingActions(s, p, s.pending[0], rnd, L);
  if (s.setup) {
    if (s.setup.step === "croft") {
      const spots = legalSpots(s, p, "croft").sort((a, b) => spotValue(s, p, b, L) - spotValue(s, p, a, L));
      return L.smart ? [...spots.slice(0, 2), ...shuffle(rnd, spots.slice(2, 5))].map((v) => ({ type: "build", what: "croft", at: v }))
        : [...shuffle(rnd, spots.slice(0, 2)), ...shuffle(rnd, spots.slice(2, 4))].map((v) => ({ type: "build", what: "croft", at: v }));
    }
    const out = legalSpots(s, p, "road").map((e) => ({ type: "build", what: "road", at: e }));
    if (s.rules.sea) out.push(...legalSpots(s, p, "ship").map((e) => ({ type: "build", what: "ship", at: e })));
    const pn = plan(s, p, L);
    const toward = pn ? out.filter((a) => pn.onPath(a.at)) : [];
    return [...shuffle(rnd, toward), ...shuffle(rnd, out)];
  }
  if (s.turn.player !== p) return [];
  if (!s.turn.rolled) {
    const out = [];
    const pl = s.players[p];
    if (!s.rules.knights && !s.turn.devPlayed) {
      const knight = pl.dev.find((x) => x.k === "knight" && x.t < s.turn.n);
      if (L.smart && knight && gloomOnMe(s, p)) out.push({ type: "playDev", card: "knight" }); // drive her off before rolling
      else if (rnd() < 0.3) {
        const d = pl.dev.find((x) => x.k !== "vp" && x.t < s.turn.n);
        if (d) out.push({ type: "playDev", card: d.k, take: [pick(rnd, RES), pick(rnd, RES)], res: pick(rnd, RES) });
      }
    }
    if (s.rules.knights && pl.progress.includes("chooseDice") && rnd() < 0.3)
      out.push({ type: "playProgress", card: "chooseDice", red: 1 + Math.floor(rnd() * 6), yellow: 1 + Math.floor(rnd() * 6) });
    out.push({ type: "roll" });
    return out;
  }
  return weightedOrder(rnd, mainCandidates(s, p, rnd, turnSteps, L), L.sharp);
}

// ---------- answering someone else's offer ----------
export function respondToOffer(s, p, rnd, level = "easy") {
  const o = s.offer;
  if (!o || o.from === p || o.resp[p] !== undefined) return null;
  const L = levelOf(level);
  const pl = s.players[p], no = { type: "respond", accept: false };
  const kinds = [...RES, ...(s.rules.knights ? COMM : [])];
  if (!L.smart) {
    // A request ("what will you take for these?"): if we have them, name a fair price,
    // card for card, in things we'd like.
    if (!sum(o.give)) {
      if (!has(pl, o.get) || rnd() > L.counter) return no;
      const want = kinds.filter((k) => !o.get[k] && RES.includes(k));
      const get = {};
      for (let i = 0; i < sum(o.get); i++) { const k = pick(rnd, want); get[k] = (get[k] || 0) + 1; }
      return { type: "respond", counter: { give: o.get, get } };
    }
    // An offer with nothing asked ("what will you give for these?"): offer as many of our
    // own cards, of other kinds.
    if (!sum(o.get)) {
      if (rnd() > L.counter) return no;
      const spare = cardsOf(s, pl).filter((k) => !o.give[k]);
      if (spare.length < sum(o.give)) return no;
      const give = {};
      for (let i = 0; i < sum(o.give); i++) { const k = spare.splice(Math.floor(rnd() * spare.length), 1)[0]; give[k] = (give[k] || 0) + 1; }
      return { type: "respond", counter: { give, get: o.give } };
    }
    if (!has(pl, o.get)) return no;
    // Mostly it won't give up what its next build needs (unless on a whim).
    const g = goalOf(s, p, plan(s, p, L)), spare = spareFor(s, pl, g.cost);
    const costsUs = Object.entries(o.get).some(([k, n]) => (spare[k] || 0) < n);
    if (costsUs && rnd() > L.whim) return no;
    if (rnd() < L.accept) return { type: "respond", accept: true };
    return no;
  }
  // Medium and hard: what does the trade do for our next build?
  if (L.ruthless && nearWin(s, o.from)) return no; // nothing for someone about to win
  if (!L.ruthless && nearWin(s, o.from) && rnd() < 0.5) return no;
  const g = goalOf(s, p, plan(s, p, L));
  const miss = missingFor(pl, g.cost), spare = spareFor(s, pl, g.cost);
  const wantList = Object.keys(miss).filter((k) => RES.includes(k));
  const extra = L.ruthless && o.from === leaderOf(s, p) ? 2 : 1; // what it asks on top in a counter
  const askFor = (n, not) => { // n cards it would like, what it lacks first
    const get = {};
    const pool = wantList.filter((k) => !not[k]);
    const others = RES.filter((k) => !not[k]);
    for (let i = 0; i < n; i++) { const k = pool[i % Math.max(1, pool.length)] || pick(rnd, others); get[k] = (get[k] || 0) + 1; }
    return get;
  };
  // A request: if we can spare them, name a price (a card or two more than they ask, for hard).
  if (!sum(o.give)) {
    if (!has(pl, o.get) || Object.entries(o.get).some(([k, n]) => (spare[k] || 0) < n) || rnd() > L.counter) return no;
    return { type: "respond", counter: { give: o.get, get: askFor(sum(o.get) + (L.ruthless ? 1 : 0), o.get) } };
  }
  // Cards offered, nothing asked: give fewer of what we can spare.
  if (!sum(o.get)) {
    if (rnd() > L.counter) return no;
    const pool = [];
    for (const [k, n] of Object.entries(spare)) if (!o.give[k]) for (let i = 0; i < n; i++) pool.push(k);
    const count = Math.max(1, sum(o.give) - (L.ruthless ? 1 : 0));
    if (pool.length < count) return no;
    shuffle(rnd, pool);
    const give = {};
    for (let i = 0; i < count; i++) give[pool[i]] = (give[pool[i]] || 0) + 1;
    return { type: "respond", counter: { give, get: o.give } };
  }
  if (!has(pl, o.get)) return no;
  const gain = Object.keys(o.give).some((k) => miss[k]);
  const loss = Object.entries(o.get).some(([k, n]) => (spare[k] || 0) < n); // it'd cost us what we need
  if (gain && !loss && sum(o.give) >= sum(o.get) && rnd() < L.accept) return { type: "respond", accept: true };
  if (!loss && sum(o.give) > sum(o.get)) return { type: "respond", accept: true }; // more for less
  if (rnd() > L.counter) return no;
  // A stronger counter: what they offer and more, for what they ask.
  const get = { ...o.give };
  const more = askFor(extra, o.get);
  for (const [k, n] of Object.entries(more)) get[k] = (get[k] || 0) + n;
  if (Object.keys(get).some((k) => o.get[k])) return no;
  return { type: "respond", counter: { give: o.get, get } };
}

export function botStep(s, p, rnd, turnSteps = 0, onReject, level = "easy") {
  for (const action of candidates(s, p, rnd, turnSteps, level)) {
    try {
      const r = apply(s, p, action);
      return { action, ...r };
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      if (onReject) onReject(action, e.message);
    }
  }
  return null;
}
