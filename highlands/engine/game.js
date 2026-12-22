// Hearth & Highlands rules engine.
//
// The whole game is one plain JSON object (the "state"). apply(state, player, action)
// checks an action against the rules and returns { state, events } with a NEW state;
// the old one is never changed, and a refused action throws a RuleError. Dice and
// shuffles come from a seeded generator kept in the state, so a game replays exactly
// from its seed and action list.
//
// Rulesets: base; `sea` (birlinns, islands, gold burns, the Kraken); `knights`
// (commodities, improvements, knights, the longships, progress cards). Sea and knights
// can be combined.
//
// viewFor(state, player) gives what one player may see (other hands are counts only).

import { buildTopology, hexKey, NEIGHBORS } from "./hex.js";
import { generateBoard, PRODUCES, COMMODITY, SCENARIOS } from "./boards.js";
import {
  RES, COMM, COST, LIMITS, BANK_RES, BANK_COMM, TRACKS, DEV_DECK, PROGRESS, PROGRESS_VP,
  PROGRESS_HAND, EVENT_FACES, BARBARIAN_TRACK,
} from "./data.js";

export class RuleError extends Error {}
const need = (cond, msg) => {
  if (!cond) throw new RuleError(msg);
};

// ---------- random numbers (mulberry32, state kept in s.rng) ----------
export function rand(s) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (s, n) => Math.floor(rand(s) * n);
function shuffle(s, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- board graph (cached; rebuilt from the hexes when needed) ----------
const topoCache = new Map();
export function topo(s) {
  let t = topoCache.get(s.board.sig);
  if (!t) {
    t = buildTopology(s.board.hexes.map((h) => ({ ...h }))); // (copies: finds in the fog change the board, never a kept graph)
    topoCache.set(s.board.sig, t);
    if (topoCache.size > 64) topoCache.delete(topoCache.keys().next().value);
  }
  return t;
}
const hexOf = (s, k) => topo(s).hexMap.get(k);

// ---------- cards and bags ----------
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const isRes = (k) => RES.includes(k);
const isComm = (k) => COMM.includes(k);
const store = (o, k) => (isRes(k) ? o.res : o.comm);
const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const tradable = (s, k) => isRes(k) || (s.rules.knights && isComm(k));
const hand = (s, pl) => sum(pl.res) + (s.rules.knights ? sum(pl.comm) : 0);
function add(bag, k, n) {
  bag[k] = (bag[k] || 0) + n;
}

function checkBag(s, bag, { allowEmpty = false } = {}) {
  need(bag && typeof bag === "object" && !Array.isArray(bag), "Bad card list");
  for (const [k, n] of Object.entries(bag)) {
    need(tradable(s, k), "Unknown card: " + k);
    need(Number.isInteger(n) && n >= 0 && n <= 99, "Bad count");
  }
  need(allowEmpty || sum(bag) > 0, "No cards given");
  return sum(bag);
}
function has(pl, bag) {
  return Object.entries(bag).every(([k, n]) => (store(pl, k)[k] || 0) >= n);
}
function transfer(from, to, k, n) {
  store(from, k)[k] -= n;
  store(to, k)[k] += n;
}
function pay(s, p, bag) {
  const pl = s.players[p];
  need(has(pl, bag), "Not enough cards");
  for (const [k, n] of Object.entries(bag)) transfer(pl, s.bank, k, n);
}
// Gives up to n from the bank; returns how many were given.
function grant(s, p, k, n) {
  n = Math.min(n, store(s.bank, k)[k]);
  if (n > 0) transfer(s.bank, s.players[p], k, n);
  return n;
}
function stealRandom(s, from, to) {
  const pl = s.players[from];
  const pool = [];
  for (const k of [...RES, ...(s.rules.knights ? COMM : [])]) for (let i = 0; i < store(pl, k)[k]; i++) pool.push(k);
  if (!pool.length) return null;
  const k = pool[randInt(s, pool.length)];
  transfer(pl, s.players[to], k, 1);
  return k;
}

// ---------- events (collected per apply) ----------
let EV = [];
const ev = (e) => EV.push(e);

// The first to build on Volcanic Ruin's summit (King of the Hill).
export const SUMMIT_VP = 4;
// Volcanic Ruin's summit is a double gold burn: twice the picks of any other.
export const goldTimes = (h) => (h.t === "gold" && h.z === 3 ? 2 : 1);

// ---------- creating a game ----------
export function createGame({ players, seed, sea = false, knights = false, koth = false, scenario, vpGoal } = {}) {
  need(Array.isArray(players) && players.length >= 2 && players.length <= 4, "2 to 4 players");
  seed = (seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
  scenario = scenario || (sea ? "ulster" : "base");
  const sc = SCENARIOS[scenario];
  need(sc, "Unknown map");
  need(!!sc.sea === !!sea, "That map needs the sea rules on");
  need(!sc.needsKoth || koth, "That map needs King of the Hill on");
  const s = {
    v: 1,
    seed,
    rng: seed,
    rules: {
      sea: !!sea,
      knights: !!knights,
      koth: !!koth && !!sc.koth, // King of the Hill: Ladders up the heights (only on maps that have them)
      scenario,
      vpGoal: vpGoal || ((sc.vpFor && sc.vpFor[players.length]) || sc.vp) + (knights ? 3 : 0), // (some maps ask more of a full table)
      islandBonus: sc.islandBonus || 0,
    },
  };
  s.board = generateBoard(sc, () => rand(s), players.length); // the map grows with the table
  s.board.sig = scenario + ":" + seed + ":" + players.length; // (maps grow with the table)
  s.players = players.map((pl) => ({
    name: String(pl.name || "Player").slice(0, 24),
    res: zero(RES),
    comm: zero(COMM),
    dev: [],
    army: 0,
    defender: 0,
    progress: [],
    progressVP: 0,
    track: { learning: 0, trade: 0, clan: 0 },
    islands: [],
  }));
  s.bank = { res: Object.fromEntries(RES.map((k) => [k, BANK_RES])), comm: Object.fromEntries(COMM.map((k) => [k, BANK_COMM])) };
  if (!knights) s.bank.comm = zero(COMM);
  s.devDeck = knights ? [] : shuffle(s, Object.entries(DEV_DECK).flatMap(([k, n]) => Array(n).fill(k)));
  s.progressDecks = knights
    ? Object.fromEntries(Object.entries(PROGRESS).map(([t, d]) => [t, shuffle(s, Object.entries(d).flatMap(([k, n]) => Array(n).fill(k)))]))
    : null;
  s.barbarian = knights ? { pos: 0, attacks: 0 } : null;
  s.robberActive = !knights;
  s.metro = knights ? { learning: null, trade: null, clan: null } : null;
  s.merchant = null;
  s.awards = { road: null, army: null, summit: null }; // summit: first to build on the volcano's top (King of the Hill)
  s.routeLens = players.map(() => 0);
  s.pieces = { v: {}, e: {}, k: {}, l: {} }; // l: Ladders up the cliffs (King of the Hill), by corner
  s.nextId = 1;
  const n = players.length;
  const first = randInt(s, n);
  const order = Array.from({ length: n }, (_, i) => (first + i) % n);
  s.setup = { order: order.concat(order.slice().reverse()), i: 0, step: "croft", v: null };
  s.turn = null;
  s.pending = [];
  s.offer = null;
  s.winner = null;
  return s;
}

// ---------- who may act ----------
export function waitingOn(s) {
  if (s.winner !== null) return [];
  if (s.pending.length) {
    const pd = s.pending[0];
    return pd.type === "defenderTie" ? [pd.who[0]] : [...pd.who]; // tied defenders pick in turn order
  }
  if (s.setup) return [s.setup.order[s.setup.i]];
  return [s.turn.player];
}

// ---------- spot checks (also used by the UI and bots) ----------
function ownEdgeAt(s, p, v, kind) {
  const up = s.pieces.l && s.pieces.l[v]; // a Ladder up the cliff at this corner lands you here
  if (up && up.owner === p && (!kind || kind === "road")) return true;
  return topo(s).vertices.get(v).edges.some((x) => {
    const pc = s.pieces.e[x];
    if (pc && pc.owner === p && (!kind || pc.kind === kind || (kind === "road" && pc.kind === "ladder"))) return true; // a ladder carries a road on
    const old = s.pieces.l && s.pieces.l[x]; // (an older Ladder on a cliff face lands you at both its corners)
    return !!(old && old.owner === p && (!kind || kind === "road"));
  });
}
// Can a p road (or ship) chain continue through corner v?
function connects(s, p, v, kind) {
  const b = s.pieces.v[v];
  if (b) return b.owner === p;
  const k = s.pieces.k[v];
  if (k && k.owner !== p) return false;
  return ownEdgeAt(s, p, v, kind);
}
const pirateNext = (s, E) => s.board.pirate && E.hexes.includes(s.board.pirate);

// Heights (King of the Hill, Volcanic Ruin): every hex side lies flat, at the height of
// the higher of its land hexes (E.level). A corner where land of different heights meets
// (V.low < V.z), or a raised shore over the water, is a cliff: the only way up is a
// Ladder up the corner itself (pieces.l, by corner). Buildings stand on a corner's top.
const heights = (s) => !!s.rules.koth;
// p's road at corner v, at level L (any level without heights). An older Ladder on a
// slope (built under the earlier rule) joins any height.
function ownRoadAt(s, p, v, L) {
  const T = topo(s);
  return T.vertices.get(v).edges.some((x) => {
    const pc = s.pieces.e[x];
    if (!pc || pc.owner !== p) return false;
    if (pc.kind === "ladder") return true;
    return pc.kind === "road" && (!heights(s) || L === undefined || T.edges.get(x).level === L);
  });
}
// p's Ladder up corner v (or an older one on a cliff face beside it).
function ownLadderAt(s, p, v) {
  const L = s.pieces.l || {};
  if (L[v] && L[v].owner === p) return true;
  return topo(s).vertices.get(v).edges.some((x) => L[x] && L[x].owner === p);
}
export function roadOk(s, p, e, anchor) {
  const E = topo(s).edges.get(e);
  if (!E || !E.land || s.pieces.e[e]) return false;
  if (s.board.lava && s.board.lava.includes(e)) return false; // a lava flow: no road across it
  if (anchor) return E.v.includes(anchor);
  return E.v.some((v) => roadFrom(s, p, v, E.level));
}
// Where p's road (at level L) may go on from at corner v: p's road there at the same
// height, or p's building (on the corner's top). A Ladder isn't enough: up a Ladder, a
// croft first, and the road goes on from it.
function roadFrom(s, p, v, L) {
  const b = s.pieces.v[v];
  if (b) return b.owner === p && (!heights(s) || L === topo(s).vertices.get(v).z || ownLadderAt(s, p, v));
  const k = s.pieces.k[v];
  if (k && k.owner !== p) return false;
  return ownRoadAt(s, p, v, L);
}
// King of the Hill: a Ladder goes up a cliff at a corner: from your road at the foot of
// it (on lower ground there), or straight up from your birlinn at a raised shore. It
// belongs to the corner, runs up the hex's vertical corner, and takes no hex side.
export function ladderOk(s, p, at) {
  if (!s.rules.koth || String(at).includes("|")) return false; // (only corners now)
  return cliffLadderOk(s, p, at);
}
export function cliffLadderOk(s, p, v) {
  if (!s.rules.koth || (s.pieces.l && s.pieces.l[v])) return false;
  const T = topo(s), V = T.vertices.get(v);
  if (!V || !V.land || V.z < 1) return false;
  const b = s.pieces.v[v];
  if (b && b.owner !== p) return false;
  const shore = V.hexes.some((k) => T.hexMap.get(k).t === "sea");
  if (shore && V.edges.some((x) => { const pc = s.pieces.e[x]; return pc && pc.owner === p && pc.kind === "ship"; })) return true;
  if (V.low < V.z) { // land of two heights: from your road on the lower ground
    return V.edges.some((x) => { const pc = s.pieces.e[x]; return pc && pc.owner === p && (pc.kind === "ladder" || (pc.kind === "road" && T.edges.get(x).level < V.z)); });
  }
  return false;
}
// A birlinn of p's at a corner with p's Ladder (or under an older cliff-face Ladder) is held fast.
const ladderHolds = (s, p, e) => {
  const L = s.pieces.l || {};
  if (L[e]) return true;
  return e.split("|").some((v) => L[v] && L[v].owner === p);
};
// King of the Hill: on a raised corner you stand only by a road at its height or a Ladder
// up it (a birlinn below the cliff, or a road along the ground below, isn't enough).
function standsHigh(s, p, v) {
  return ownLadderAt(s, p, v) || ownRoadAt(s, p, v, topo(s).vertices.get(v).z);
}
const upHigh = (s, v) => s.rules.koth && topo(s).vertices.get(v).z >= 1;
export function shipOk(s, p, e, anchor) {
  if (!s.rules.sea) return false;
  const E = topo(s).edges.get(e);
  if (!E || !E.sea || s.pieces.e[e] || pirateNext(s, E)) return false;
  // King of the Hill: the volcano's neck and summit are cliffs over the water (no landing
  // there by birlinn: up from the base by Ladder only).
  if (s.rules.koth && E.v.some((v) => topo(s).vertices.get(v).z >= 2)) return false;
  if (anchor) return E.v.includes(anchor);
  return E.v.some((v) => connects(s, p, v, "ship"));
}
function onHome(s, v) {
  return topo(s).vertices.get(v).hexes.some((k) => {
    const h = hexOf(s, k);
    return h.t !== "sea" && h.home;
  });
}
// The corners too near v for a building there (the distance rule): next door along a hex
// side. With heights (King of the Hill), only along a side at the height both corners'
// buildings stand at: a cliff between, climbed by a Ladder, is a step of its own, as a road
// is (croft, road, Ladder, croft keeps the rule).
export function nearCorners(s, v) {
  const T = topo(s), V = T.vertices.get(v);
  if (!s.rules.koth) return V.adj;
  return V.adj.filter((w, i) => { const L = T.edges.get(V.edges[i]).level; return L === V.z && L === T.vertices.get(w).z; });
}
export function croftOk(s, p, v, setup) {
  const V = topo(s).vertices.get(v);
  if (!V || !V.land || s.pieces.v[v] || s.pieces.k[v]) return false;
  if (nearCorners(s, v).some((w) => s.pieces.v[w])) return false;
  if (setup) return !s.rules.sea || onHome(s, v);
  return upHigh(s, v) ? standsHigh(s, p, v) : ownEdgeAt(s, p, v);
}
export function towerOk(s, p, v) {
  const b = s.pieces.v[v];
  return !!b && b.owner === p && b.kind === "croft";
}
export function wallOk(s, p, v) {
  const b = s.pieces.v[v];
  return s.rules.knights && !!b && b.owner === p && b.kind === "tower" && !b.wall && walls(s, p) < LIMITS.wall;
}
export function knightOk(s, p, v) {
  const V = topo(s).vertices.get(v);
  return s.rules.knights && !!V && V.land && !s.pieces.v[v] && !s.pieces.k[v] && (upHigh(s, v) ? standsHigh(s, p, v) : ownEdgeAt(s, p, v));
}

// All legal spots of one kind for player p (costs ignored).
export function legalSpots(s, p, what) {
  const T = topo(s);
  const setupV = s.setup && s.setup.step === "road" ? s.setup.v : null;
  switch (what) {
    case "road": return [...T.edges.keys()].filter((e) => roadOk(s, p, e, setupV));
    case "ship": return [...T.edges.keys()].filter((e) => shipOk(s, p, e, setupV));
    case "ladder": return s.setup ? [] : [...T.vertices.keys()].filter((v) => cliffLadderOk(s, p, v));
    case "croft": return [...T.vertices.keys()].filter((v) => croftOk(s, p, v, !!s.setup));
    case "tower": return Object.keys(s.pieces.v).filter((v) => towerOk(s, p, v));
    case "wall": return Object.keys(s.pieces.v).filter((v) => wallOk(s, p, v));
    case "knight": return [...T.vertices.keys()].filter((v) => knightOk(s, p, v));
    default: return [];
  }
}

function count(s, p, kind) {
  let n = 0;
  for (const b of Object.values(s.pieces.v)) if (b.owner === p && b.kind === kind) n++;
  for (const e of Object.values(s.pieces.e)) if (e.owner === p && e.kind === kind) n++;
  return n;
}
const walls = (s, p) => Object.values(s.pieces.v).filter((b) => b.owner === p && b.wall).length;
const knightsOf = (s, p, level) =>
  Object.values(s.pieces.k).filter((k) => k.owner === p && (!level || k.level === level)).length;
export function piecesLeft(s, p) {
  return {
    road: LIMITS.road - count(s, p, "road"),
    ship: s.rules.sea ? LIMITS.ship - count(s, p, "ship") : 0,
    croft: LIMITS.croft - count(s, p, "croft"),
    tower: LIMITS.tower - count(s, p, "tower"),
    wall: s.rules.knights ? LIMITS.wall - walls(s, p) : 0,
    ladder: s.rules.koth ? LIMITS.ladder - count(s, p, "ladder") - Object.values(s.pieces.l || {}).filter((l) => l.owner === p).length : 0,
  };
}

// ---------- victory points ----------
export function vp(s, p, { hidden = false } = {}) {
  const pl = s.players[p];
  let v = 0;
  for (const b of Object.values(s.pieces.v)) {
    if (b.owner !== p) continue;
    v += b.kind === "tower" ? 2 : 1;
    if (b.metro) v += 2;
  }
  if (s.awards.road === p) v += 2;
  if (s.awards.army === p) v += 2;
  if (s.awards.summit === p) v += SUMMIT_VP;
  v += pl.defender + pl.progressVP + pl.islands.length * s.rules.islandBonus;
  if (s.merchant && s.merchant.owner === p) v += 1;
  if (!hidden && Array.isArray(pl.dev)) v += pl.dev.filter((d) => d.k === "vp").length; // views hide other hands
  return v;
}

// ---------- longest route ----------
const landKind = (k) => (k === "ladder" ? "road" : k); // ladders are part of a road (and its length)
export function routeLength(s, p) {
  const T = topo(s);
  const own = Object.entries(s.pieces.e).filter(([, x]) => x.owner === p);
  if (!own.length) return 0;
  const mine = new Map(own);
  const blocked = (v) => {
    const b = s.pieces.v[v];
    if (b && b.owner !== p) return true;
    const k = s.pieces.k[v];
    return !!(k && k.owner !== p);
  };
  const myBuilding = (v) => {
    const b = s.pieces.v[v];
    return !!b && b.owner === p;
  };
  let best = 0;
  const used = new Set();
  const lvl = (e) => (s.rules.koth ? T.edges.get(e).level : 0);
  const dfs = (v, kind, len, from) => {
    if (len > best) best = len;
    if (blocked(v)) return;
    for (const e of T.vertices.get(v).edges) {
      if (used.has(e)) continue;
      const pc = mine.get(e);
      if (!pc) continue;
      const k = landKind(pc.kind);
      if (k !== kind && !myBuilding(v)) continue; // road <-> ship only at your own building
      if (k === "road" && from && lvl(from) !== lvl(e) && pc.kind !== "ladder" && mine.get(from).kind !== "ladder" && !myBuilding(v) && !ownLadderAt(s, p, v)) continue; // up or down a cliff only by Ladder
      used.add(e);
      const [a, b] = T.edges.get(e).v;
      dfs(a === v ? b : a, k, len + 1, e);
      used.delete(e);
    }
  };
  for (const [e, pc] of own) {
    const [a, b] = T.edges.get(e).v;
    used.add(e);
    dfs(b, landKind(pc.kind), 1, e);
    dfs(a, landKind(pc.kind), 1, e);
    used.delete(e);
  }
  return best;
}
function updateRoute(s) {
  const lens = s.players.map((_, i) => routeLength(s, i));
  s.routeLens = lens;
  const max = Math.max(...lens);
  const h = s.awards.road;
  if (h !== null && lens[h] === max && max >= 5) return;
  const tops = lens.map((l, i) => (l === max ? i : -1)).filter((i) => i >= 0);
  const next = max >= 5 && tops.length === 1 ? tops[0] : null;
  if (next !== h) ev({ t: "award", award: "road", from: h, to: next });
  s.awards.road = next;
}
function updateArmy(s) {
  const h = s.awards.army;
  s.players.forEach((pl, i) => {
    const cur = s.awards.army;
    if (pl.army >= 3 && (cur === null || pl.army > s.players[cur].army)) s.awards.army = i;
  });
  if (s.awards.army !== h) ev({ t: "award", award: "army", from: h, to: s.awards.army });
}

// ---------- gates ----------
function mainGate(s, p) {
  need(!s.setup, "Still placing starting pieces");
  need(!s.pending.length, "Waiting for: " + (s.pending[0] && s.pending[0].type));
  need(s.turn.player === p, "Not your turn");
  need(s.turn.rolled, "Roll first");
}
function top(s, type, p) {
  const pd = s.pending[0];
  need(pd && pd.type === type && pd.who.includes(p), "Not now");
  return pd;
}
function doneWith(s, pd, p) {
  pd.who = pd.who.filter((x) => x !== p);
  if (!pd.who.length) s.pending.shift();
}

// ---------- placing ----------
function placeEdge(s, p, e, kind) {
  s.pieces.e[e] = { owner: p, kind, turn: s.turn ? s.turn.n : 0 };
  if (kind === "ship" && s.turn) s.turn.builtShips.push(e);
  ev({ t: "build", p, what: kind, at: e });
  discover(s, p, e);
}
// Fog: a road or birlinn ending on a corner of a fog hex uncovers it. It turns over the
// top of the hidden stack; land also takes the next hidden number, and its finder gets
// one of what it gives (a gold burn: one resource of their choice). Open sea: nothing.
function discover(s, p, e) {
  const fog = s.board.fog;
  if (!fog) return;
  const T = topo(s), keys = new Set();
  for (const v of T.edges.get(e).v) for (const k of T.vertices.get(v).hexes) if (hexOf(s, k).t === "fog") keys.add(k);
  if (!keys.size) return;
  let gold = 0;
  for (const h of s.board.hexes) {
    const k = hexKey(h.q, h.r);
    if (!keys.has(k)) continue;
    h.t = fog.terrain.shift() || "sea";
    let got = null;
    if (h.t === "sea") delete h.z; // open water lies at sea level, even round the volcano
    else {
      h.n = fog.numbers.shift();
      // Land found against land already known is part of that island (Volcanic Ruin's
      // base, round its volcano); otherwise an island of its own.
      const by = NEIGHBORS.map(([dq, dr]) => s.board.hexes.find((o) => o.q === h.q + dq && o.r === h.r + dr))
        .find((o) => o && o.t !== "sea" && o.t !== "fog" && o.island !== undefined && o !== h);
      h.island = h.isle !== undefined ? h.isle : by ? by.island : "fog" + k; // (h.isle: its whole patch of fog is one isle)
      if (h.t === "gold") gold++;
      else if (PRODUCES[h.t] && grant(s, p, PRODUCES[h.t], 1)) got = PRODUCES[h.t];
    }
    fog.found++;
    ev({ t: "discover", p, hex: k, terrain: h.t, n: h.n, got });
  }
  s.board.sig += (s.board.sig.includes("#") ? ";" : "#") + [...keys].join(";"); // the land changed: a new board graph (named for what was found, in order)
  if (gold) s.pending.push({ type: "gold", who: [p], n: { [p]: gold } });
}
function placeCroft(s, p, v, kind) {
  s.pieces.v[v] = { owner: p, kind };
  ev({ t: "build", p, what: kind, at: v });
  // King of the Hill: the first to build on the volcano's summit holds it for good (4 VP).
  if (s.rules.koth && !s.setup && s.awards.summit == null && topo(s).vertices.get(v).z === 3) {
    s.awards.summit = p;
    ev({ t: "summit", p });
  }
  if (s.rules.sea && !s.setup) {
    const h = topo(s).vertices.get(v).hexes.map((k) => hexOf(s, k)).find((x) => x.t !== "sea" && x.t !== "fog");
    const pl = s.players[p];
    if (h && !h.home && !pl.islands.includes(h.island)) {
      pl.islands.push(h.island);
      ev({ t: "island", p, island: h.island });
    }
  }
}
function makeTower(s, p, v) {
  s.pieces.v[v].kind = "tower";
  ev({ t: "build", p, what: "tower", at: v });
  if (s.rules.knights) for (const tr of Object.keys(TRACKS)) checkMetro(s, p, tr);
}

// ---------- setup ----------
function setupBuild(s, p, what, at) {
  const st = s.setup;
  need(!s.pending.length, "Not now");
  need(st.order[st.i] === p, "Not your turn");
  const n = s.players.length;
  const second = st.i >= n;
  if (st.step === "croft") {
    need(what === "croft", "Place a croft first");
    need(croftOk(s, p, at, true), "You can't settle there");
    const kind = s.rules.knights && second ? "tower" : "croft";
    placeCroft(s, p, at, kind);
    if (second) {
      let gold = 0;
      for (const k of topo(s).vertices.get(at).hexes) {
        const h = hexOf(s, k);
        if (h.t === "gold") gold++;
        else if (PRODUCES[h.t]) grant(s, p, PRODUCES[h.t], 1);
      }
      if (gold) s.pending.push({ type: "gold", who: [p], n: { [p]: gold } });
    }
    st.step = "road";
    st.v = at;
    return;
  }
  need(what === "road" || what === "ship", "Place a road next");
  need(what === "road" ? roadOk(s, p, at, st.v) : shipOk(s, p, at, st.v), "It must touch your new croft");
  placeEdge(s, p, at, what);
  st.i++;
  st.step = "croft";
  st.v = null;
  if (st.i >= st.order.length) {
    const first = st.order[0];
    s.setup = null;
    startTurn(s, first, 1);
  }
}

function startTurn(s, p, n) {
  s.turn = {
    n, player: p, rolled: false, devPlayed: false, shipMoved: false, builtShips: [],
    todo: [], dice: null,
  };
  s.offer = null;
  ev({ t: "turn", p, n });
}

// ---------- rolling ----------
function doRoll(s, p, fixed) {
  const red = fixed ? fixed.red : 1 + randInt(s, 6);
  const yellow = fixed ? fixed.yellow : 1 + randInt(s, 6);
  const event = s.rules.knights ? EVENT_FACES[randInt(s, 6)] : null;
  const total = red + yellow;
  s.turn.rolled = true;
  s.turn.dice = { red, yellow, event, total };
  ev({ t: "roll", p, red, yellow, event, total });
  const todo = [];
  if (event === "ship") {
    s.barbarian.pos++;
    ev({ t: "longships", pos: s.barbarian.pos });
    if (s.barbarian.pos >= BARBARIAN_TRACK) todo.push("attack");
  } else if (event) todo.push("draw");
  todo.push(total === 7 ? "seven" : "produce");
  s.turn.todo = todo;
}

function runStage(s, stage) {
  const d = s.turn.dice;
  if (stage === "attack") return barbarianAttack(s);
  if (stage === "draw") return drawProgress(s, d.event, d.red);
  if (stage === "seven") {
    const who = [], amounts = {};
    s.players.forEach((pl, i) => {
      const limit = 7 + 2 * walls(s, i);
      const c = hand(s, pl);
      if (c > limit) {
        who.push(i);
        amounts[i] = Math.floor(c / 2);
      }
    });
    if (who.length) s.pending.push({ type: "discard", who, amounts });
    if (s.robberActive) s.pending.push({ type: "robber", who: [s.turn.player], pirate: s.rules.sea });
    return;
  }
  if (stage === "produce") return produce(s, d.total);
}

function advance(s) {
  while (s.turn && !s.pending.length && s.turn.todo.length) runStage(s, s.turn.todo.shift());
}

function produce(s, total) {
  const T = topo(s), K = s.rules.knights;
  const want = s.players.map(() => ({}));
  const gold = s.players.map(() => 0);
  for (const h of s.board.hexes) {
    if (h.n !== total) continue;
    const k = hexKey(h.q, h.r);
    if (k === s.board.robber) continue;
    for (const v of T.hexVerts.get(k)) {
      const b = s.pieces.v[v];
      if (!b) continue;
      const amt = b.kind === "tower" ? 2 : 1;
      if (h.t === "gold") gold[b.owner] += amt * goldTimes(h);
      else if (PRODUCES[h.t]) {
        if (K && b.kind === "tower" && COMMODITY[h.t]) {
          add(want[b.owner], PRODUCES[h.t], 1);
          add(want[b.owner], COMMODITY[h.t], 1);
        } else add(want[b.owner], PRODUCES[h.t], amt);
      }
    }
  }
  const got = s.players.map(() => ({}));
  for (const k of [...RES, ...(K ? COMM : [])]) {
    const ds = want.map((w, i) => [i, w[k] || 0]).filter((x) => x[1] > 0);
    if (!ds.length) continue;
    const tot = ds.reduce((a, x) => a + x[1], 0);
    // Not enough in the bank: nobody gets any, unless only one player wanted it.
    if (tot <= store(s.bank, k)[k]) ds.forEach(([i, m]) => add(got[i], k, grant(s, i, k, m)));
    else if (ds.length === 1) add(got[ds[0][0]], k, grant(s, ds[0][0], k, ds[0][1]));
  }
  ev({ t: "produce", got, gold });
  const goldWho = gold.map((g, i) => (g > 0 ? i : -1)).filter((i) => i >= 0);
  if (goldWho.length) s.pending.push({ type: "gold", who: goldWho, n: Object.fromEntries(goldWho.map((i) => [i, gold[i]])) });
  if (K) {
    const dry = s.players.map((pl, i) => (pl.track.learning >= 3 && !sum(got[i]) && !gold[i] ? i : -1)).filter((i) => i >= 0);
    if (dry.length) s.pending.push({ type: "aqueduct", who: dry });
  }
}

// ---------- knights rules: longships, progress cards, metropolises ----------
function barbarianAttack(s) {
  const strength = Object.values(s.pieces.v).filter((b) => b.kind === "tower").length;
  const contrib = s.players.map((_, i) =>
    Object.values(s.pieces.k).filter((k) => k.owner === i && k.active).reduce((a, k) => a + k.level, 0));
  const defense = sum(contrib);
  const result = { t: "attack", strength, defense, contrib };
  if (defense >= strength) {
    const max = Math.max(...contrib);
    const tops = contrib.map((c, i) => (c === max && max > 0 ? i : -1)).filter((i) => i >= 0);
    if (tops.length === 1) {
      s.players[tops[0]].defender++;
      result.defender = tops[0];
    } else if (tops.length > 1) {
      const n = s.players.length;
      tops.sort((a, b) => ((a - s.turn.player + n) % n) - ((b - s.turn.player + n) % n));
      s.pending.push({ type: "defenderTie", who: tops });
    }
  } else {
    const eligible = s.players
      .map((_, i) => i)
      .filter((i) => Object.values(s.pieces.v).some((b) => b.owner === i && b.kind === "tower" && !b.metro));
    if (eligible.length) {
      const min = Math.min(...eligible.map((i) => contrib[i]));
      const losers = eligible.filter((i) => contrib[i] === min);
      s.pending.push({ type: "cityLoss", who: losers });
      result.losers = losers;
    }
  }
  for (const k of Object.values(s.pieces.k)) k.active = false;
  s.barbarian.pos = 0;
  s.barbarian.attacks++;
  s.robberActive = true;
  ev(result);
}

function giveProgress(s, p, track) {
  const deck = s.progressDecks[track];
  if (!deck.length) return;
  const card = deck.pop();
  const pl = s.players[p];
  if (PROGRESS_VP.has(card)) {
    pl.progressVP++;
    ev({ t: "progressVP", p, card });
    return;
  }
  pl.progress.push(card);
  ev({ t: "progressDraw", p, track });
  if (pl.progress.length > PROGRESS_HAND && s.turn.player !== p) s.pending.push({ type: "progressDiscard", who: [p] });
}

function drawProgress(s, track, red) {
  const n = s.players.length;
  for (let j = 0; j < n; j++) {
    const i = (s.turn.player + j) % n;
    const lvl = s.players[i].track[track];
    if (lvl >= 1 && red <= lvl + 1) giveProgress(s, i, track);
  }
}

export function freeTowerFor(s, p) {
  return Object.keys(s.pieces.v).filter((v) => {
    const b = s.pieces.v[v];
    return b.owner === p && b.kind === "tower" && !b.metro;
  });
}
function checkMetro(s, p, track) {
  const lvl = s.players[p].track[track];
  const cur = s.metro[track];
  if (lvl < 4) return;
  if (s.pending.some((pd) => pd.type === "metro" && pd.track === track)) return;
  if (cur && cur.owner === p) return;
  if (cur && !(lvl === 5 && s.players[cur.owner].track[track] < 5)) return;
  if (!freeTowerFor(s, p).length) return;
  if (cur) {
    delete s.pieces.v[cur.v].metro;
    ev({ t: "metroLost", p: cur.owner, track });
    s.metro[track] = null;
  }
  s.pending.push({ type: "metro", who: [p], track });
}

// Corners a knight can reach along its owner's roads, from `start`.
export function knightReach(s, owner, start) {
  const T = topo(s);
  const seen = new Set([start]), empty = [], enemies = [];
  const queue = [start];
  while (queue.length) {
    const u = queue.shift();
    for (const e of T.vertices.get(u).edges) {
      const pc = s.pieces.e[e];
      if (!pc || pc.owner !== owner || landKind(pc.kind) !== "road") continue;
      const [a, b] = T.edges.get(e).v;
      const w = a === u ? b : a;
      if (seen.has(w)) continue;
      seen.add(w);
      const bld = s.pieces.v[w], kn = s.pieces.k[w];
      if (bld && bld.owner !== owner) continue;
      if (kn && kn.owner !== owner) {
        enemies.push(w);
        continue;
      }
      if (!bld && !kn) empty.push(w);
      queue.push(w);
    }
  }
  return { empty, enemies };
}

function ownKnightReady(s, p, v) {
  const k = s.pieces.k[v];
  need(k && k.owner === p, "That's not your knight");
  need(k.active, "Activate the knight first");
  need(k.actTurn !== s.turn.n, "A knight can't act the turn it was activated");
  return k;
}

// ---------- trading ----------
function harbourKinds(s, p) {
  const T = topo(s), kinds = new Set();
  for (const h of s.board.harbors) {
    if (T.edges.get(h.e).v.some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p)) kinds.add(h.kind);
  }
  return kinds;
}
export function bankRate(s, p, k) {
  const kinds = harbourKinds(s, p);
  if (s.turn && s.turn.player === p && s.turn.fleet === k) return 2;
  if (isComm(k)) {
    if (s.players[p].track.trade >= 3) return 2;
    return kinds.has("any") ? 3 : 4;
  }
  if (s.merchant && s.merchant.owner === p && PRODUCES[hexOf(s, s.merchant.hex).t] === k) return 2;
  if (kinds.has(k)) return 2;
  return kinds.has("any") ? 3 : 4;
}

// ---------- robber / pirate ----------
function robberVictims(s, p, hex, pirate) {
  const T = topo(s), set = new Set();
  if (pirate) {
    for (const e of T.hexEdges.get(hex)) {
      const pc = s.pieces.e[e];
      if (pc && pc.kind === "ship") set.add(pc.owner);
    }
  } else {
    for (const v of T.hexVerts.get(hex)) if (s.pieces.v[v]) set.add(s.pieces.v[v].owner);
  }
  set.delete(p);
  return [...set].filter((i) => hand(s, s.players[i]) > 0);
}
function doSteal(s, p, victim) {
  const k = stealRandom(s, victim, p);
  ev({ t: "steal", p, from: victim, card: k ? (isComm(k) ? "commodity" : "resource") : null, secret: { [p]: k, [victim]: k } });
}

// ---------- action handlers ----------
const H = {};

H.build = (s, p, { what, at }) => {
  if (s.setup) return setupBuild(s, p, what, at);
  const fr = s.pending[0];
  if (fr && fr.type === "freeRoads") {
    need(fr.who[0] === p, "Not now");
    need(what === "road" || (what === "ship" && s.rules.sea), "Free roads or birlinns only");
    need(!fr.only || fr.only === what, "Put back the same piece");
    need(at !== fr.removed, "Pick a different place");
    need(piecesLeft(s, p)[what] > 0, "No pieces left");
    need(what === "road" ? roadOk(s, p, at) : shipOk(s, p, at), "Can't build there");
    placeEdge(s, p, at, what);
    fr.n--;
    const more = (fr.only !== "ship" && piecesLeft(s, p).road > 0 && legalSpots(s, p, "road").length) ||
      (fr.only !== "road" && s.rules.sea && piecesLeft(s, p).ship > 0 && legalSpots(s, p, "ship").length);
    if (fr.n <= 0 || !more) s.pending.shift();
    return;
  }
  mainGate(s, p);
  const left = piecesLeft(s, p);
  switch (what) {
    case "road":
      need(left.road > 0, "No roads left");
      need(roadOk(s, p, at), "Can't build a road there");
      pay(s, p, COST.road);
      return placeEdge(s, p, at, "road");
    case "ladder":
      need(s.rules.koth, "No ladders in this game");
      need(left.ladder > 0, "No ladders left");
      need(ladderOk(s, p, at), "A Ladder goes up a cliff at a corner, from your road below or your birlinn");
      pay(s, p, COST.ladder);
      if (!String(at).includes("|")) { // up the cliff, at the corner
        s.pieces.l = s.pieces.l || {};
        s.pieces.l[at] = { owner: p, turn: s.turn ? s.turn.n : 0 };
        return ev({ t: "build", p, what: "ladder", at });
      }
      return placeEdge(s, p, at, "ladder");
    case "ship":
      need(s.rules.sea, "No birlinns in this game");
      need(left.ship > 0, "No birlinns left");
      need(shipOk(s, p, at), "Can't build a birlinn there");
      pay(s, p, COST.ship);
      return placeEdge(s, p, at, "ship");
    case "croft":
      need(left.croft > 0, "No crofts left");
      need(croftOk(s, p, at, false), "Can't build a croft there");
      pay(s, p, COST.croft);
      return placeCroft(s, p, at, "croft");
    case "tower":
      need(left.tower > 0, "No towers left");
      need(towerOk(s, p, at), "Build a tower on one of your crofts");
      pay(s, p, COST.tower);
      return makeTower(s, p, at);
    case "wall":
      need(wallOk(s, p, at), "Can't build a barmkin there");
      pay(s, p, COST.wall);
      s.pieces.v[at].wall = true;
      return ev({ t: "build", p, what: "wall", at });
    case "knight":
      need(knightOk(s, p, at), "Can't raise a knight there");
      need(knightsOf(s, p, 1) < LIMITS.knightPerLevel, "No kerns left");
      pay(s, p, COST.knight);
      s.pieces.k[at] = { id: s.nextId++, owner: p, level: 1, active: false, actTurn: -1, promTurn: -1 };
      return ev({ t: "build", p, what: "knight", at });
    default:
      need(false, "Unknown build");
  }
};

H.skipFree = (s, p) => {
  top(s, "freeRoads", p);
  s.pending.shift();
};

H.roll = (s, p) => {
  need(!s.setup && !s.pending.length && s.turn.player === p, "Not your turn");
  need(!s.turn.rolled, "Already rolled");
  doRoll(s, p, null);
};

H.endTurn = (s, p) => {
  mainGate(s, p);
  need(!s.turn.todo.length, "Not finished");
  need(!s.rules.knights || s.players[p].progress.length <= PROGRESS_HAND, "Discard down to 4 progress cards first");
  const n = s.players.length;
  startTurn(s, (p + 1) % n, s.turn.n + 1);
};

H.discard = (s, p, { cards }) => {
  const pd = top(s, "discard", p);
  need(checkBag(s, cards) === pd.amounts[p], `Discard exactly ${pd.amounts[p]}`);
  pay(s, p, cards);
  ev({ t: "discard", p, n: pd.amounts[p] });
  doneWith(s, pd, p);
};

H.moveRobber = (s, p, { hex, pirate = false }) => {
  const pd = top(s, "robber", p);
  const h = hexOf(s, hex);
  need(h, "No such hex");
  if (pirate) {
    need(pd.pirate, "The Kraken can't move now");
    need(h.t === "sea" && hex !== s.board.pirate, "Pick another stretch of sea");
    s.board.pirate = hex;
  } else {
    need(h.t !== "sea" && h.t !== "fog" && hex !== s.board.robber, "Pick another land hex");
    s.board.robber = hex;
  }
  ev({ t: pirate ? "pirate" : "robber", p, hex });
  s.pending.shift();
  const victims = robberVictims(s, p, hex, pirate);
  if (pd.all) victims.forEach((q) => doSteal(s, p, q));
  else if (victims.length === 1) doSteal(s, p, victims[0]);
  else if (victims.length > 1) s.pending.unshift({ type: "steal", who: [p], from: victims });
};

H.steal = (s, p, { victim }) => {
  const pd = top(s, "steal", p);
  need(pd.from.includes(victim), "Can't rob that player");
  s.pending.shift();
  doSteal(s, p, victim);
};

H.pickGold = (s, p, { pick }) => {
  const pd = top(s, "gold", p);
  const n = checkBag(s, pick, { allowEmpty: true });
  need(Object.keys(pick).every(isRes), "Pick resources");
  const avail = sum(s.bank.res);
  need(n === Math.min(pd.n[p], avail), `Pick ${Math.min(pd.n[p], avail)}`);
  need(Object.entries(pick).every(([k, m]) => s.bank.res[k] >= m), "The bank is out of that");
  for (const [k, m] of Object.entries(pick)) grant(s, p, k, m);
  ev({ t: "gold", p, pick });
  doneWith(s, pd, p);
};

H.aqueduct = (s, p, { res }) => {
  const pd = top(s, "aqueduct", p);
  if (res == null) need(!sum(s.bank.res), "Pick a resource");
  else {
    need(isRes(res) && s.bank.res[res] > 0, "Pick a resource the bank has");
    grant(s, p, res, 1);
  }
  doneWith(s, pd, p);
};

H.buyDev = (s, p) => {
  mainGate(s, p);
  need(!s.rules.knights, "No lore cards with the knights rules");
  need(s.devDeck.length, "No lore cards left");
  pay(s, p, COST.dev);
  const k = s.devDeck.pop();
  s.players[p].dev.push({ k, t: s.turn.n });
  ev({ t: "buyDev", p, secret: { [p]: k } });
};

H.playDev = (s, p, a) => {
  need(!s.setup && !s.pending.length && s.turn.player === p, "Not now");
  need(!s.turn.devPlayed, "One lore card a turn");
  need(a.card !== "vp", "Victory cards stay hidden");
  const pl = s.players[p];
  const idx = pl.dev.findIndex((d) => d.k === a.card && d.t < s.turn.n);
  need(idx >= 0, "You don't have that card (or bought it this turn)");
  switch (a.card) {
    case "knight":
      pl.army++;
      updateArmy(s);
      s.pending.unshift({ type: "robber", who: [p], pirate: s.rules.sea });
      break;
    case "roads": {
      const left = piecesLeft(s, p);
      const any = (left.road > 0 && legalSpots(s, p, "road").length) || (left.ship > 0 && legalSpots(s, p, "ship").length);
      need(any, "Nowhere to build");
      s.pending.unshift({ type: "freeRoads", who: [p], n: 2 });
      break;
    }
    case "plenty": {
      const take = a.take;
      need(Array.isArray(take) && take.length === 2 && take.every(isRes), "Pick two resources");
      const bag = {};
      take.forEach((k) => add(bag, k, 1));
      need(Object.entries(bag).every(([k, m]) => s.bank.res[k] >= m), "The bank is out of that");
      take.forEach((k) => grant(s, p, k, 1));
      break;
    }
    case "monopoly": {
      need(isRes(a.res), "Name a resource");
      let got = 0;
      s.players.forEach((o, i) => {
        if (i === p) return;
        got += o.res[a.res];
        transfer(o, pl, a.res, o.res[a.res]);
      });
      ev({ t: "monopoly", p, res: a.res, n: got });
      break;
    }
    default:
      need(false, "Unknown card");
  }
  pl.dev.splice(idx, 1);
  s.turn.devPlayed = true;
  ev({ t: "playDev", p, card: a.card });
};

H.moveShip = (s, p, { from, to }) => {
  mainGate(s, p);
  need(s.rules.sea, "No birlinns in this game");
  need(!s.turn.shipMoved, "One birlinn move a turn");
  const pc = s.pieces.e[from];
  need(pc && pc.owner === p && pc.kind === "ship", "That's not your birlinn");
  need(!s.turn.builtShips.includes(from), "It was built this turn");
  need(!ladderHolds(s, p, from), "A Ladder holds it to the cliff");
  const T = topo(s);
  need(!pirateNext(s, T.edges.get(from)), "The Kraken holds it fast");
  const open = T.edges.get(from).v.some((v) => {
    const b = s.pieces.v[v];
    if (b && b.owner === p) return false;
    return !T.vertices.get(v).edges.some((x) => x !== from && s.pieces.e[x] && s.pieces.e[x].owner === p && s.pieces.e[x].kind === "ship");
  });
  need(open, "Only a birlinn at the open end of a line can move");
  delete s.pieces.e[from];
  need(to !== from && shipOk(s, p, to), "Can't sail there");
  s.pieces.e[to] = pc;
  s.turn.shipMoved = true;
  ev({ t: "moveShip", p, from, to });
  discover(s, p, to);
};

H.bankTrade = (s, p, { give, get }) => {
  mainGate(s, p);
  checkBag(s, give);
  const gk = Object.keys(give).filter((k) => give[k] > 0);
  need(gk.length === 1, "Give one kind of card");
  const k = gk[0], rate = bankRate(s, p, k);
  need(give[k] % rate === 0, `Trade in lots of ${rate}`);
  need(checkBag(s, get) === give[k] / rate, "Wrong number of cards");
  need(!get[k], "Pick something different");
  need(Object.entries(get).every(([g, m]) => store(s.bank, g)[g] >= m), "The bank is out of that");
  pay(s, p, give);
  for (const [g, m] of Object.entries(get)) if (m) grant(s, p, g, m);
  ev({ t: "bankTrade", p, give, get });
};

// An offer may leave one side empty: "I'd like 2 chickens, what will you take?" (a request)
// or "I've 2 chickens to trade, what will you give?" Nobody can accept a one-sided offer as
// it stands (that would be a gift): the others answer with a counter naming both sides.
H.offer = (s, p, { give, get }) => {
  mainGate(s, p);
  checkBag(s, give, { allowEmpty: true });
  checkBag(s, get, { allowEmpty: true });
  need(sum(give) + sum(get) > 0, "Choose what to trade");
  need(!Object.keys(give).some((k) => give[k] && get[k]), "Can't give and get the same card");
  need(has(s.players[p], give), "You don't have those cards");
  s.offer = { from: p, give, get, resp: {} };
  ev({ t: "offer", p, give, get });
};
H.respond = (s, p, { accept, counter }) => {
  need(s.offer && s.offer.from !== p && !s.pending.length, "No offer to answer");
  if (counter) {
    checkBag(s, counter.give); // a counter names both sides: no gifts
    checkBag(s, counter.get);
    need(!Object.keys(counter.give).some((k) => counter.give[k] && counter.get[k]), "Can't give and get the same card");
    need(has(s.players[p], counter.give), "You don't have those cards");
    s.offer.resp[p] = { give: counter.give, get: counter.get };
  } else if (accept) {
    need(sum(s.offer.give) > 0 && sum(s.offer.get) > 0, "Say what you'd trade for it");
    need(has(s.players[p], s.offer.get), "You don't have those cards");
    s.offer.resp[p] = "yes";
  } else s.offer.resp[p] = "no";
  ev({ t: "respond", p, resp: s.offer.resp[p] });
};
H.confirmTrade = (s, p, { with: q }) => {
  mainGate(s, p);
  const o = s.offer;
  need(o && o.from === p, "No offer");
  const r = o.resp[q];
  need(r && r !== "no", "They haven't accepted");
  const mineOut = r === "yes" ? o.give : r.get; // what p gives
  const theirsOut = r === "yes" ? o.get : r.give; // what q gives
  need(has(s.players[p], mineOut) && has(s.players[q], theirsOut), "Someone no longer has the cards");
  for (const [k, m] of Object.entries(mineOut)) transfer(s.players[p], s.players[q], k, m);
  for (const [k, m] of Object.entries(theirsOut)) transfer(s.players[q], s.players[p], k, m);
  s.offer = null;
  ev({ t: "trade", p, with: q, give: mineOut, get: theirsOut });
};
H.cancelOffer = (s, p) => {
  need(s.offer && s.offer.from === p, "No offer");
  s.offer = null;
};

// ----- knights rules actions -----
H.improve = (s, p, { track }) => {
  mainGate(s, p);
  need(s.rules.knights && TRACKS[track], "Unknown improvement");
  const pl = s.players[p];
  need(count(s, p, "tower") > 0, "You need a tower first");
  const lvl = pl.track[track];
  need(lvl < 5, "Already at the top");
  need(lvl < 3 || (s.metro[track] && s.metro[track].owner === p) || freeTowerFor(s, p).length,
    "You need a tower that could hold the metropolis");
  let cost = lvl + 1;
  if (s.turn.crane) {
    cost--;
    s.turn.crane--;
  }
  if (cost) pay(s, p, { [TRACKS[track]]: cost });
  pl.track[track] = lvl + 1;
  ev({ t: "improve", p, track, level: lvl + 1 });
  checkMetro(s, p, track);
};
H.placeMetro = (s, p, { v }) => {
  const pd = top(s, "metro", p);
  need(freeTowerFor(s, p).includes(v), "Pick one of your towers");
  s.pieces.v[v].metro = pd.track;
  s.metro[pd.track] = { owner: p, v };
  ev({ t: "metro", p, track: pd.track, at: v });
  s.pending.shift();
};
H.activateKnight = (s, p, { v }) => {
  mainGate(s, p);
  const k = s.pieces.k[v];
  need(k && k.owner === p, "That's not your knight");
  need(!k.active, "Already active");
  pay(s, p, COST.activate);
  k.active = true;
  k.actTurn = s.turn.n;
  ev({ t: "activate", p, at: v });
};
function promote(s, p, v, free) {
  const k = s.pieces.k[v];
  need(k && k.owner === p, "That's not your knight");
  need(k.level < 3, "Already a galloglass");
  need(k.level < 2 || s.players[p].track.clan >= 3, "Galloglass need the Fortress (Clan level 3)");
  need(knightsOf(s, p, k.level + 1) < LIMITS.knightPerLevel, "None of that rank left");
  need(k.promTurn !== s.turn.n, "Once a turn per knight");
  if (!free) pay(s, p, COST.promote);
  k.level++;
  k.promTurn = s.turn.n;
  ev({ t: "promote", p, at: v, level: k.level });
}
H.promoteKnight = (s, p, { v }) => {
  mainGate(s, p);
  promote(s, p, v, false);
};
H.moveKnight = (s, p, { from, to }) => {
  mainGate(s, p);
  const k = ownKnightReady(s, p, from);
  need(knightReach(s, p, from).empty.includes(to), "Can't reach there along your roads");
  delete s.pieces.k[from];
  s.pieces.k[to] = k;
  k.active = false;
  ev({ t: "moveKnight", p, from, to });
};
H.displaceKnight = (s, p, { from, to }) => {
  mainGate(s, p);
  const k = ownKnightReady(s, p, from);
  need(knightReach(s, p, from).enemies.includes(to), "Can't reach that knight");
  const foe = s.pieces.k[to];
  need(foe.level < k.level, "You can only push out a weaker knight");
  delete s.pieces.k[from];
  s.pieces.k[to] = k;
  k.active = false;
  const options = knightReach(s, foe.owner, to).empty;
  ev({ t: "displace", p, from, to, victim: foe.owner });
  if (options.length) s.pending.unshift({ type: "displaced", who: [foe.owner], knight: foe, options });
  else ev({ t: "knightLost", p: foe.owner });
};
H.relocateKnight = (s, p, { v }) => {
  const pd = top(s, "displaced", p);
  need(pd.options.includes(v) && !s.pieces.k[v] && !s.pieces.v[v], "Pick one of the open spots");
  s.pieces.k[v] = pd.knight;
  s.pending.shift();
};
H.chaseRobber = (s, p, { v }) => {
  mainGate(s, p);
  need(s.robberActive && s.board.robber, "The Reiver isn't out yet");
  const k = ownKnightReady(s, p, v);
  need(topo(s).vertices.get(v).hexes.includes(s.board.robber), "The knight must stand by the Reiver");
  k.active = false;
  s.pending.unshift({ type: "robber", who: [p], pirate: false });
  ev({ t: "chase", p, at: v });
};
H.loseCity = (s, p, { v }) => {
  const pd = top(s, "cityLoss", p);
  const b = s.pieces.v[v];
  need(b && b.owner === p && b.kind === "tower" && !b.metro, "Pick one of your towers");
  // Knocked down to a croft; with no croft piece left to put there, it burns to the ground.
  const razed = piecesLeft(s, p).croft <= 0;
  if (razed) delete s.pieces.v[v];
  else {
    b.kind = "croft";
    delete b.wall;
  }
  ev({ t: "cityLost", p, at: v, razed });
  doneWith(s, pd, p);
};
H.chooseDeck = (s, p, { track }) => {
  const pd = top(s, "defenderTie", p);
  need(pd.who[0] === p, "Wait for your turn to pick");
  const any = Object.values(s.progressDecks).some((d) => d.length);
  if (track == null) need(!any, "Pick a deck");
  else {
    need(TRACKS[track] && s.progressDecks[track].length, "That deck is empty");
    doneWith(s, pd, p);
    giveProgress(s, p, track);
    return;
  }
  doneWith(s, pd, p);
};
// A player holding more than 4 progress cards discards one (to the bottom of its deck):
// at once when it happens on someone else's turn, or before ending their own turn.
H.discardProgress = (s, p, { card }) => {
  const pd = s.pending[0];
  const pl = s.players[p];
  if (pd && pd.type === "progressDiscard") need(pd.who.includes(p), "Not now");
  else {
    mainGate(s, p);
    need(pl.progress.length > PROGRESS_HAND, "You may keep your cards");
  }
  const i = pl.progress.indexOf(card);
  need(i >= 0, "You don't have that card");
  pl.progress.splice(i, 1);
  s.progressDecks[trackOf(card)].unshift(card); // back under the deck
  if (pd && pd.type === "progressDiscard" && pl.progress.length <= PROGRESS_HAND) doneWith(s, pd, p);
};

const trackOf = (card) => Object.keys(PROGRESS).find((t) => PROGRESS[t][card]);
const othersOf = (s, p) => s.players.map((_, i) => i).filter((i) => i !== p);

// Knight placement for a given rank (used by the "deserter" card).
function canPlaceRank(s, p, level) {
  return knightsOf(s, p, level) < LIMITS.knightPerLevel;
}

H.playProgress = (s, p, a) => {
  need(s.rules.knights, "No progress cards in this game");
  need(!s.setup && !s.pending.length && s.turn.player === p, "Not now");
  const pl = s.players[p];
  const idx = pl.progress.indexOf(a.card);
  need(idx >= 0, "You don't have that card");
  if (a.card === "chooseDice") need(!s.turn.rolled, "Play it instead of rolling");
  else need(s.turn.rolled, "Roll first");
  pl.progress.splice(idx, 1);
  s.progressDecks[trackOf(a.card)].unshift(a.card);
  const others = othersOf(s, p);
  const T = topo(s);
  const bordering = (terrain) =>
    s.board.hexes.filter((h) => h.t === terrain && T.hexVerts.get(hexKey(h.q, h.r)).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p)).length;
  const myVP = vp(s, p);
  ev({ t: "playProgress", p, card: a.card });
  switch (a.card) {
    // ----- learning -----
    case "chooseDice":
      need([a.red, a.yellow].every((d) => Number.isInteger(d) && d >= 1 && d <= 6), "Pick both dice");
      return doRoll(s, p, { red: a.red, yellow: a.yellow });
    case "cheapImprovement":
      need(count(s, p, "tower") > 0, "You need a tower to build improvements");
      s.turn.crane = (s.turn.crane || 0) + 1;
      return;
    case "freeWall":
      need(wallOk(s, p, a.v), "Pick one of your towers without a barmkin");
      s.pieces.v[a.v].wall = true;
      return;
    case "swapNumbers": {
      // Numbers live only in s.board.hexes (the cached graph is shared and never changes).
      const ha = s.board.hexes.find((h) => hexKey(h.q, h.r) === a.a);
      const hb = s.board.hexes.find((h) => hexKey(h.q, h.r) === a.b);
      const ok = (h) => h && h.n && ![2, 12, 6, 8].includes(h.n);
      need(a.a !== a.b && ok(ha) && ok(hb), "Pick two numbers (not 2, 12, 6 or 8)");
      [ha.n, hb.n] = [hb.n, ha.n];
      ev({ t: "swapNumbers", p, a: a.a, b: a.b, na: ha.n, nb: hb.n });
      return;
    }
    case "oatsBonus": {
      const n = bordering("rigs");
      need(n > 0, "None of your crofts or towers touch a Mana Spring");
      ev({ t: "gain", p, got: { oats: grant(s, p, "oats", 2 * n) } });
      return;
    }
    case "cheapTower":
      need(towerOk(s, p, a.v) && piecesLeft(s, p).tower > 0, "Pick one of your crofts");
      pay(s, p, { stone: 2, oats: 1 });
      return makeTower(s, p, a.v);
    case "stoneBonus": {
      const n = bordering("crags");
      need(n > 0, "None of your crofts or towers touch Amethyst Crags");
      ev({ t: "gain", p, got: { stone: grant(s, p, "stone", 2 * n) } });
      return;
    }
    case "freeRoads": {
      const left = piecesLeft(s, p);
      need((left.road > 0 && legalSpots(s, p, "road").length) || (left.ship > 0 && legalSpots(s, p, "ship").length), "Nowhere to build");
      s.pending.unshift({ type: "freeRoads", who: [p], n: 2 });
      return;
    }
    case "freePromotions": {
      const ks = a.knights || [];
      need(Array.isArray(ks) && ks.length >= 1 && ks.length <= 2 && new Set(ks).size === ks.length, "Pick one or two knights");
      ks.forEach((v) => promote(s, p, v, true));
      return;
    }
    // ----- trade -----
    case "harbourTrade":
      need(sum(pl.res) > 0, "You need a resource to offer");
      s.turn.harbourTrade = others.filter((i) => !(s.turn.harbourTrade || []).includes(i)).concat(s.turn.harbourTrade || []);
      s.turn.harbourTrade = [...new Set(s.turn.harbourTrade)];
      return;
    case "masterMerchant": {
      const q = a.target;
      need(others.includes(q) && vp(s, q) > myVP, "Pick a player with more victory points");
      const n = Math.min(2, hand(s, s.players[q]));
      need(n > 0, "They have no cards");
      s.pending.unshift({ type: "masterMerchant", who: [p], target: q, n });
      return;
    }
    case "merchant": {
      const h = hexOf(s, a.hex);
      need(h && PRODUCES[h.t], "Pick a land hex that gives a resource");
      need(T.hexVerts.get(a.hex).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p), "It must touch your croft or tower");
      s.merchant = { hex: a.hex, owner: p };
      return;
    }
    case "merchantFleet":
      need(tradable(s, a.kind), "Name a resource or commodity");
      s.turn.fleet = a.kind;
      return;
    case "resourceMonopoly": {
      need(isRes(a.res), "Name a resource");
      let got = 0;
      others.forEach((i) => { const m = Math.min(2, s.players[i].res[a.res]); transfer(s.players[i], pl, a.res, m); got += m; });
      ev({ t: "gain", p, got: { [a.res]: got }, levy: true });
      return;
    }
    case "commodityMonopoly": {
      need(isComm(a.comm), "Name a commodity");
      let got = 0;
      others.forEach((i) => { const m = Math.min(1, s.players[i].comm[a.comm]); transfer(s.players[i], pl, a.comm, m); got += m; });
      ev({ t: "gain", p, got: { [a.comm]: got }, levy: true });
      return;
    }
    // ----- clan -----
    case "robberAll":
      need(s.robberActive, "The Reiver isn't out until the longships first land");
      s.pending.unshift({ type: "robber", who: [p], pirate: false, all: true });
      return;
    case "deserter": {
      const q = a.target;
      need(others.includes(q), "Pick another player");
      need(knightsOf(s, q) > 0, "They have no mana wards");
      s.pending.unshift({ type: "deserter", who: [q], by: p });
      return;
    }
    case "removeRoad": {
      const pc = s.pieces.e[a.e];
      need(pc && openEdge(s, a.e), "Pick an open road (nothing attached at one end)");
      delete s.pieces.e[a.e];
      ev({ t: "roadRemoved", p, owner: pc.owner, at: a.e });
      if (pc.owner === p) s.pending.unshift({ type: "freeRoads", who: [p], n: 1, only: pc.kind, removed: a.e });
      return;
    }
    case "intrigue": {
      const foe = s.pieces.k[a.v];
      need(foe && foe.owner !== p, "Pick another player's knight");
      need(ownEdgeAt(s, p, a.v), "It must stand on one of your roads or birlinn lines");
      delete s.pieces.k[a.v];
      const options = knightReach(s, foe.owner, a.v).empty;
      ev({ t: "displace", p, to: a.v, victim: foe.owner });
      if (options.length) s.pending.unshift({ type: "displaced", who: [foe.owner], knight: foe, options });
      else ev({ t: "knightLost", p: foe.owner });
      return;
    }
    case "saboteur": {
      const who = [], amounts = {};
      for (const i of others) {
        const n = Math.floor(hand(s, s.players[i]) / 2);
        if (vp(s, i) >= myVP && n > 0) {
          who.push(i);
          amounts[i] = n;
        }
      }
      need(who.length, "Nobody with as many points as you has cards to lose");
      s.pending.unshift({ type: "discard", who, amounts });
      return;
    }
    case "spy": {
      const q = a.target;
      need(others.includes(q), "Pick another player");
      need(s.players[q].progress.length > 0, "They hold no progress cards");
      s.pending.unshift({ type: "spy", who: [p], target: q });
      return;
    }
    case "activateAll":
      need(Object.values(s.pieces.k).some((k) => k.owner === p && !k.active), "You have no uncharged mana wards");
      ev({ t: "activateAll", p });
      for (const k of Object.values(s.pieces.k)) {
        if (k.owner === p && !k.active) {
          k.active = true;
          k.actTurn = s.turn.n;
        }
      }
      return;
    case "wedding": {
      const who = [], amounts = {};
      for (const i of others) {
        const n = Math.min(2, hand(s, s.players[i]));
        if (vp(s, i) > myVP && n > 0) {
          who.push(i);
          amounts[i] = n;
        }
      }
      need(who.length, "Nobody with more points has a card to give");
      s.pending.unshift({ type: "giveCards", who, amounts, to: p });
      return;
    }
    default:
      need(false, "Unknown card");
  }
};

// An open road/birlinn: at one end, none of the owner's buildings, knights or other
// roads/birlinns.
export function openEdge(s, e) {
  const pc = s.pieces.e[e];
  if (!pc || pc.kind === "ladder") return false; // ladders stay (the card trades roads and birlinns)
  if (pc.kind === "ship" && ladderHolds(s, pc.owner, e)) return false; // and so does a birlinn a Ladder stands on
  const T = topo(s);
  return T.edges.get(e).v.some((v) => {
    const b = s.pieces.v[v], k = s.pieces.k[v];
    if ((b && b.owner === pc.owner) || (k && k.owner === pc.owner)) return false;
    return !T.vertices.get(v).edges.some((x) => x !== e && s.pieces.e[x] && s.pieces.e[x].owner === pc.owner);
  });
}

H.harbourOffer = (s, p, { to, res }) => {
  mainGate(s, p);
  need((s.turn.harbourTrade || []).includes(to), "No harbour barter with that player");
  need(isRes(res) && s.players[p].res[res] > 0, "Offer a resource you have");
  s.turn.harbourTrade = s.turn.harbourTrade.filter((i) => i !== to);
  if (sum(s.players[to].comm)) s.pending.unshift({ type: "harbourGive", who: [to], from: p, res });
  else ev({ t: "harbourVoid", p, to });
};
H.giveCommodity = (s, p, { comm }) => {
  const pd = top(s, "harbourGive", p);
  need(isComm(comm) && s.players[p].comm[comm] > 0, "Give a commodity you have");
  need(s.players[pd.from].res[pd.res] > 0, "Offer withdrawn");
  transfer(s.players[pd.from], s.players[p], pd.res, 1);
  transfer(s.players[p], s.players[pd.from], comm, 1);
  ev({ t: "trade", p: pd.from, with: p, give: { [pd.res]: 1 }, get: { [comm]: 1 } });
  s.pending.shift();
};
H.takeCards = (s, p, { cards }) => {
  const pd = top(s, "masterMerchant", p);
  const tgt = s.players[pd.target];
  need(checkBag(s, cards) === Math.min(pd.n, hand(s, tgt)), `Take ${pd.n} cards`);
  need(has(tgt, cards), "They don't have those");
  for (const [k, n] of Object.entries(cards)) transfer(tgt, s.players[p], k, n);
  s.pending.shift();
  ev({ t: "tookCards", p, from: pd.target, n: pd.n });
};
H.giveCards = (s, p, { cards }) => {
  const pd = top(s, "giveCards", p);
  const n = Math.min(pd.amounts[p], hand(s, s.players[p]));
  need(checkBag(s, cards) === n, `Give ${n} cards`);
  need(has(s.players[p], cards), "You don't have those");
  for (const [k, m] of Object.entries(cards)) transfer(s.players[p], s.players[pd.to], k, m);
  ev({ t: "gift", p, to: pd.to, n });
  doneWith(s, pd, p);
};
H.spyTake = (s, p, { card }) => {
  const pd = top(s, "spy", p);
  const tgt = s.players[pd.target];
  if (card != null) {
    const i = tgt.progress.indexOf(card);
    need(i >= 0, "They don't have that card");
    tgt.progress.splice(i, 1);
    s.players[p].progress.push(card);
  }
  s.pending.shift();
  ev({ t: "spy", p, from: pd.target, took: card != null });
};
H.surrenderKnight = (s, p, { v }) => {
  const pd = top(s, "deserter", p);
  const k = s.pieces.k[v];
  need(k && k.owner === p, "Pick one of your knights");
  delete s.pieces.k[v];
  s.pending.shift();
  ev({ t: "deserted", p, at: v, to: pd.by });
  // Same rank if the taker has one spare, otherwise a kern.
  const level = canPlaceRank(s, pd.by, k.level) ? k.level : canPlaceRank(s, pd.by, 1) ? 1 : 0;
  if (level && legalSpots(s, pd.by, "knight").length) {
    s.pending.unshift({ type: "deserterPlace", who: [pd.by], level, active: k.active });
  }
};
H.placeDeserter = (s, p, { v }) => {
  const pd = top(s, "deserterPlace", p);
  if (v != null) {
    need(knightOk(s, p, v), "Can't place a knight there");
    s.pieces.k[v] = { id: s.nextId++, owner: p, level: pd.level, active: pd.active, actTurn: s.turn.n, promTurn: -1 };
    ev({ t: "build", p, what: "knight", at: v, level: pd.level, free: true });
  }
  s.pending.shift();
};

// ---------- the one entry point ----------
export function apply(state, p, action) {
  need(action && typeof action.type === "string" && Object.hasOwn(H, action.type), "Unknown action");
  need(Number.isInteger(p) && p >= 0 && p < state.players.length, "Unknown player");
  need(state.winner === null, "The game is over");
  const s = structuredClone(state);
  EV = [];
  H[action.type](s, p, action);
  advance(s);
  updateRoute(s);
  if (!s.setup && s.turn && s.winner === null && vp(s, s.turn.player) >= s.rules.vpGoal) {
    s.winner = s.turn.player;
    ev({ t: "win", p: s.winner });
  }
  const events = EV;
  EV = [];
  return { state: s, events };
}

// ---------- what one player may see ----------
export function viewFor(s, p) {
  const v = structuredClone(s);
  delete v.rng;
  delete v.seed;
  v.devDeck = s.devDeck.length;
  if (s.board.fog) v.board.fog = { left: s.board.fog.terrain.length, found: s.board.fog.found }; // what the fog hides stays hidden
  if (s.progressDecks) v.progressDecks = Object.fromEntries(Object.entries(s.progressDecks).map(([t, d]) => [t, d.length]));
  // The burgess card shows you a hand of cards; the informer card, a hand of progress cards.
  const pd = s.pending[0];
  const peek = pd && pd.who[0] === p && (pd.type === "masterMerchant" || pd.type === "spy") ? pd : null;
  v.players.forEach((pl, i) => {
    pl.vp = vp(s, i, { hidden: i !== p && s.winner === null });
    pl.cards = hand(s, s.players[i]);
    if (i !== p && s.winner === null) {
      const seeHand = peek && peek.type === "masterMerchant" && peek.target === i;
      const seeProgress = peek && peek.type === "spy" && peek.target === i;
      if (!seeHand) {
        pl.res = null;
        pl.comm = null;
      }
      pl.dev = s.players[i].dev.length;
      if (!seeProgress) pl.progress = s.players[i].progress.length;
    }
  });
  v.me = p;
  return v;
}

// Removes the parts of an event list another player mustn't see.
export function eventsFor(events, p) {
  return events.map((e) => {
    if (!e.secret) return e;
    const { secret, ...rest } = e;
    return secret[p] !== undefined ? { ...rest, card: secret[p] } : rest;
  });
}
