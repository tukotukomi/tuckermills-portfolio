var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../engine/hex.js
var SQRT3 = Math.sqrt(3);
var hexKey = /* @__PURE__ */ __name((q, r) => q + "," + r, "hexKey");
var NEIGHBORS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function hexCorners(q, r) {
  return [`${q},${r},N`, `${q + 1},${r - 1},S`, `${q},${r + 1},N`, `${q},${r},S`, `${q - 1},${r + 1},N`, `${q},${r - 1},S`];
}
__name(hexCorners, "hexCorners");
var edgeId = /* @__PURE__ */ __name((a, b) => a < b ? a + "|" + b : b + "|" + a, "edgeId");
function buildTopology(hexes) {
  const hexMap = /* @__PURE__ */ new Map();
  for (const h of hexes) hexMap.set(hexKey(h.q, h.r), h);
  const vertices = /* @__PURE__ */ new Map(), edges = /* @__PURE__ */ new Map(), hexVerts = /* @__PURE__ */ new Map(), hexEdges = /* @__PURE__ */ new Map();
  for (const [k, h] of hexMap) {
    const cs = hexCorners(h.q, h.r);
    hexVerts.set(k, cs);
    const es = [];
    for (let i = 0; i < 6; i++) {
      const a = cs[i], b = cs[(i + 1) % 6], id = edgeId(a, b);
      es.push(id);
      if (!edges.has(id)) edges.set(id, { id, v: a < b ? [a, b] : [b, a], hexes: [] });
      edges.get(id).hexes.push(k);
    }
    hexEdges.set(k, es);
    for (const c of cs) {
      if (!vertices.has(c)) vertices.set(c, { id: c, hexes: [], edges: [], adj: [] });
      vertices.get(c).hexes.push(k);
    }
  }
  const isLand = /* @__PURE__ */ __name((k) => hexMap.get(k).t !== "sea", "isLand");
  for (const e of edges.values()) {
    for (const v of e.v) vertices.get(v).edges.push(e.id);
    e.land = e.hexes.some(isLand);
    e.sea = e.hexes.length < 2 || e.hexes.some((k) => !isLand(k));
  }
  for (const v of vertices.values()) {
    v.adj = v.edges.map((eid) => {
      const [a, b] = edges.get(eid).v;
      return a === v.id ? b : a;
    });
    v.land = v.hexes.some(isLand);
  }
  return { hexMap, vertices, edges, hexVerts, hexEdges };
}
__name(buildTopology, "buildTopology");

// ../engine/boards.js
var PRODUCES = { pine: "timber", moss: "turf", glen: "wool", rigs: "oats", crags: "stone" };
var COMMODITY = { pine: "paper", glen: "tweed", crags: "silver" };
var STD_NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
var STD_HARBORS = ["any", "any", "any", "any", "timber", "turf", "wool", "oats", "stone"];
var SCENARIOS = {
  base: {
    id: "base",
    sea: false,
    vp: 10,
    harbors: 9,
    home: { pine: 4, glen: 4, rigs: 4, moss: 3, crags: 3, moor: 1 },
    numbers: { H: STD_NUMBERS }
  },
  // Scotland in the east, Ulster's isles over a narrow channel to the west.
  ulster: {
    id: "ulster",
    sea: true,
    vp: 14,
    islandBonus: 2,
    harbors: 8,
    rows: [
      "S S S S S S S S S S",
      "S O O S S S H H H S",
      "S O O S S H H H H S",
      "S S S S S H H H H S",
      "S O O S S H H H H S",
      "S O O O S S H H H S",
      "S S S S S S S S S S"
    ],
    home: { pine: 4, glen: 4, rigs: 4, moss: 3, crags: 3 },
    outer: { gold: 2, pine: 1, glen: 2, rigs: 1, moss: 1, crags: 2 },
    numbers: { H: STD_NUMBERS, O: [3, 4, 5, 6, 8, 9, 10, 11, 12] }
  },
  // The Highland mainland and a scatter of Hebridean isles.
  innsegall: {
    id: "innsegall",
    sea: true,
    vp: 14,
    islandBonus: 2,
    harbors: 8,
    rows: [
      "S S S S S S S S S S S",
      "S O S S O O S S H H S",
      "S O O S S S S H H H S",
      "S S S S O S S H H H S",
      "S O S S O S H H H H S",
      "S O O S S S S H H H S",
      "S S S S O O S S H H S",
      "S S S S S S S S S S S"
    ],
    home: { pine: 4, glen: 4, rigs: 3, moss: 3, crags: 3 },
    outer: { gold: 2, pine: 2, glen: 2, rigs: 2, moss: 2, crags: 2 },
    numbers: { H: STD_NUMBERS.slice(0, 17), O: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 5, 9] }
  },
  // Home in the east; a far western shore across the open ocean, rich in gold.
  westerocean: {
    id: "westerocean",
    sea: true,
    vp: 14,
    islandBonus: 2,
    harbors: 8,
    rows: [
      "S S S S S S S S S S S",
      "S O O S S S S S H H S",
      "S O O O S S S H H H S",
      "S O O O S O S H H H S",
      "S O O O S S S H H H S",
      "S O O S S S S H H H S",
      "S S S S S S S H H H S",
      "S S S S S S S S S S S"
    ],
    home: { pine: 4, glen: 4, rigs: 3, moss: 3, crags: 3 },
    outer: { gold: 3, pine: 2, glen: 2, rigs: 2, moss: 2, crags: 2 },
    numbers: { H: STD_NUMBERS.slice(0, 17), O: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 4, 10, 6] }
  }
};
function expand(pool) {
  const out = [];
  for (const [k, n] of Object.entries(pool || {})) for (let i = 0; i < n; i++) out.push(k);
  return out;
}
__name(expand, "expand");
function shuffleWith(rnd, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
__name(shuffleWith, "shuffleWith");
function cellsFor(sc) {
  const cells = [];
  if (!sc.rows) {
    for (let q = -3; q <= 3; q++)
      for (let r = -3; r <= 3; r++) {
        const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        if (d <= 3) cells.push({ q, r, tok: d <= 2 ? "H" : "S" });
      }
    return cells;
  }
  sc.rows.forEach((line, row) => {
    line.trim().split(/\s+/).forEach((tok, col) => {
      if (tok === "-") return;
      cells.push({ q: col - (row - (row & 1)) / 2, r: row, tok });
    });
  });
  return cells;
}
__name(cellsFor, "cellsFor");
function generateBoard(sc, rnd) {
  const cells = cellsFor(sc);
  const pools = { H: shuffleWith(rnd, expand(sc.home)), O: shuffleWith(rnd, expand(sc.outer)) };
  const used = { H: 0, O: 0 };
  const hexes = cells.map(({ q, r, tok }) => {
    if (tok === "S") return { q, r, t: "sea" };
    const pool = pools[tok];
    return { q, r, t: pool[used[tok]++ % pool.length], home: tok === "H" };
  });
  const byKey = new Map(hexes.map((h) => [hexKey(h.q, h.r), h]));
  const nbrs = /* @__PURE__ */ __name((h) => NEIGHBORS.map(([dq, dr]) => byKey.get(hexKey(h.q + dq, h.r + dr))).filter(Boolean), "nbrs");
  for (const region of ["H", "O"]) {
    const targets = hexes.filter((h) => h.t !== "sea" && h.t !== "moor" && region === "H" === !!h.home);
    if (!targets.length) continue;
    const base = sc.numbers[region];
    for (let tries = 0; tries < 500; tries++) {
      const nums = shuffleWith(rnd, targets.map((_, i) => base[i % base.length]));
      targets.forEach((h, i) => h.n = nums[i]);
      const red = /* @__PURE__ */ __name((h) => h.n === 6 || h.n === 8, "red");
      if (!targets.some((h) => red(h) && nbrs(h).some((o) => o.t !== "sea" && red(o)))) break;
    }
  }
  let island = 0;
  for (const h of hexes) {
    if (h.t === "sea" || h.island !== void 0) continue;
    const stack = [h];
    h.island = island;
    let home = false;
    while (stack.length) {
      const c = stack.pop();
      if (c.home) home = true;
      for (const o of nbrs(c)) if (o.t !== "sea" && o.island === void 0) {
        o.island = island;
        stack.push(o);
      }
    }
    for (const o of hexes) if (o.island === island) o.home = home;
    island++;
  }
  const topo2 = buildTopology(hexes);
  const coast = [...topo2.edges.values()].filter((e) => {
    const hs = e.hexes.map((k) => byKey.get(k));
    return hs.length === 2 && hs.some((h) => h.t === "sea") && hs.some((h) => h.t !== "sea" && h.home);
  });
  const land = hexes.filter((h) => h.t !== "sea" && h.home);
  const cx = land.reduce((a, h) => a + h.q + h.r / 2, 0) / land.length;
  const cy = land.reduce((a, h) => a + h.r, 0) / land.length;
  const angle = /* @__PURE__ */ __name((e) => {
    const pts = e.hexes.map((k) => byKey.get(k)).filter((h2) => h2.t !== "sea");
    const h = pts[0];
    return Math.atan2(h.r - cy, h.q + h.r / 2 - cx);
  }, "angle");
  coast.sort((a, b) => angle(a) - angle(b) || (a.id < b.id ? -1 : 1));
  const kinds = shuffleWith(rnd, STD_HARBORS.slice()).slice(0, sc.harbors);
  while (kinds.filter((k) => k !== "any").length < Math.min(5, sc.harbors)) {
    const missing = ["timber", "turf", "wool", "oats", "stone"].find((k) => !kinds.includes(k));
    kinds[kinds.indexOf("any")] = missing;
  }
  const harbors = [];
  const taken = /* @__PURE__ */ new Set();
  const offset = Math.floor(rnd() * coast.length);
  for (let i = 0; i < sc.harbors; i++) {
    let idx = Math.floor(i * coast.length / sc.harbors + offset);
    for (let step = 0; step < coast.length; step++, idx++) {
      const e = coast[idx % coast.length];
      if (e.v.some((v) => taken.has(v))) continue;
      e.v.forEach((v) => taken.add(v));
      harbors.push({ e: e.id, kind: kinds[i] });
      break;
    }
  }
  const moor = hexes.find((h) => h.t === "moor");
  return {
    scenario: sc.id,
    hexes,
    harbors,
    robber: moor ? hexKey(moor.q, moor.r) : null,
    pirate: null
  };
}
__name(generateBoard, "generateBoard");

// ../engine/data.js
var RES = ["timber", "turf", "wool", "oats", "stone"];
var COMM = ["paper", "tweed", "silver"];
var COST = {
  road: { timber: 1, turf: 1 },
  ship: { timber: 1, wool: 1 },
  croft: { timber: 1, turf: 1, wool: 1, oats: 1 },
  tower: { oats: 2, stone: 3 },
  dev: { wool: 1, oats: 1, stone: 1 },
  wall: { turf: 2 },
  knight: { wool: 1, stone: 1 },
  promote: { wool: 1, stone: 1 },
  activate: { oats: 1 }
};
var LIMITS = { road: 15, ship: 15, croft: 5, tower: 4, wall: 3, knightPerLevel: 2 };
var BANK_RES = 19;
var BANK_COMM = 12;
var TRACKS = { learning: "paper", trade: "tweed", clan: "silver" };
var DEV_DECK = { knight: 14, vp: 5, roads: 2, plenty: 2, monopoly: 2 };
var PROGRESS = {
  learning: {
    chooseDice: 2,
    cheapImprovement: 2,
    freeWall: 1,
    swapNumbers: 2,
    oatsBonus: 2,
    cheapTower: 2,
    stoneBonus: 2,
    vpLearning: 1,
    freeRoads: 2,
    freePromotions: 2
  },
  trade: { harbourTrade: 2, masterMerchant: 2, merchant: 6, merchantFleet: 2, resourceMonopoly: 4, commodityMonopoly: 2 },
  clan: {
    robberAll: 2,
    vpClan: 1,
    deserter: 2,
    removeRoad: 2,
    intrigue: 2,
    saboteur: 2,
    spy: 3,
    activateAll: 2,
    wedding: 2
  }
};
var PROGRESS_VP = /* @__PURE__ */ new Set(["vpLearning", "vpClan"]);
var PROGRESS_HAND = 4;
var EVENT_FACES = ["ship", "ship", "ship", "learning", "trade", "clan"];
var BARBARIAN_TRACK = 7;

// ../engine/game.js
var RuleError = class extends Error {
  static {
    __name(this, "RuleError");
  }
};
var need = /* @__PURE__ */ __name((cond, msg) => {
  if (!cond) throw new RuleError(msg);
}, "need");
function rand(s) {
  let t = s.rng = s.rng + 1831565813 >>> 0;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
__name(rand, "rand");
var randInt = /* @__PURE__ */ __name((s, n) => Math.floor(rand(s) * n), "randInt");
function shuffle(s, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
__name(shuffle, "shuffle");
var topoCache = /* @__PURE__ */ new Map();
function topo(s) {
  let t = topoCache.get(s.board.sig);
  if (!t) {
    t = buildTopology(s.board.hexes);
    topoCache.set(s.board.sig, t);
    if (topoCache.size > 64) topoCache.delete(topoCache.keys().next().value);
  }
  return t;
}
__name(topo, "topo");
var hexOf = /* @__PURE__ */ __name((s, k) => topo(s).hexMap.get(k), "hexOf");
var sum = /* @__PURE__ */ __name((o) => Object.values(o || {}).reduce((a, b) => a + b, 0), "sum");
var isRes = /* @__PURE__ */ __name((k) => RES.includes(k), "isRes");
var isComm = /* @__PURE__ */ __name((k) => COMM.includes(k), "isComm");
var store = /* @__PURE__ */ __name((o, k) => isRes(k) ? o.res : o.comm, "store");
var zero = /* @__PURE__ */ __name((keys) => Object.fromEntries(keys.map((k) => [k, 0])), "zero");
var tradable = /* @__PURE__ */ __name((s, k) => isRes(k) || s.rules.knights && isComm(k), "tradable");
var hand = /* @__PURE__ */ __name((s, pl) => sum(pl.res) + (s.rules.knights ? sum(pl.comm) : 0), "hand");
function add(bag, k, n) {
  bag[k] = (bag[k] || 0) + n;
}
__name(add, "add");
function checkBag(s, bag, { allowEmpty = false } = {}) {
  need(bag && typeof bag === "object" && !Array.isArray(bag), "Bad card list");
  for (const [k, n] of Object.entries(bag)) {
    need(tradable(s, k), "Unknown card: " + k);
    need(Number.isInteger(n) && n >= 0 && n <= 99, "Bad count");
  }
  need(allowEmpty || sum(bag) > 0, "No cards given");
  return sum(bag);
}
__name(checkBag, "checkBag");
function has(pl, bag) {
  return Object.entries(bag).every(([k, n]) => (store(pl, k)[k] || 0) >= n);
}
__name(has, "has");
function transfer(from, to, k, n) {
  store(from, k)[k] -= n;
  store(to, k)[k] += n;
}
__name(transfer, "transfer");
function pay(s, p, bag) {
  const pl = s.players[p];
  need(has(pl, bag), "Not enough cards");
  for (const [k, n] of Object.entries(bag)) transfer(pl, s.bank, k, n);
}
__name(pay, "pay");
function grant(s, p, k, n) {
  n = Math.min(n, store(s.bank, k)[k]);
  if (n > 0) transfer(s.bank, s.players[p], k, n);
  return n;
}
__name(grant, "grant");
function stealRandom(s, from, to) {
  const pl = s.players[from];
  const pool = [];
  for (const k2 of [...RES, ...s.rules.knights ? COMM : []]) for (let i = 0; i < store(pl, k2)[k2]; i++) pool.push(k2);
  if (!pool.length) return null;
  const k = pool[randInt(s, pool.length)];
  transfer(pl, s.players[to], k, 1);
  return k;
}
__name(stealRandom, "stealRandom");
var EV = [];
var ev = /* @__PURE__ */ __name((e) => EV.push(e), "ev");
function createGame({ players, seed, sea = false, knights = false, scenario, vpGoal } = {}) {
  need(Array.isArray(players) && players.length >= 2 && players.length <= 4, "2 to 4 players");
  seed = (seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
  scenario = scenario || (sea ? "ulster" : "base");
  const sc = SCENARIOS[scenario];
  need(sc, "Unknown map");
  need(!!sc.sea === !!sea, "That map needs the sea rules on");
  const s = {
    v: 1,
    seed,
    rng: seed,
    rules: {
      sea: !!sea,
      knights: !!knights,
      scenario,
      vpGoal: vpGoal || sc.vp + (knights ? 3 : 0),
      islandBonus: sc.islandBonus || 0
    }
  };
  s.board = generateBoard(sc, () => rand(s));
  s.board.sig = scenario + ":" + seed;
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
    islands: []
  }));
  s.bank = { res: Object.fromEntries(RES.map((k) => [k, BANK_RES])), comm: Object.fromEntries(COMM.map((k) => [k, BANK_COMM])) };
  if (!knights) s.bank.comm = zero(COMM);
  s.devDeck = knights ? [] : shuffle(s, Object.entries(DEV_DECK).flatMap(([k, n2]) => Array(n2).fill(k)));
  s.progressDecks = knights ? Object.fromEntries(Object.entries(PROGRESS).map(([t, d]) => [t, shuffle(s, Object.entries(d).flatMap(([k, n2]) => Array(n2).fill(k)))])) : null;
  s.barbarian = knights ? { pos: 0, attacks: 0 } : null;
  s.robberActive = !knights;
  s.metro = knights ? { learning: null, trade: null, clan: null } : null;
  s.merchant = null;
  s.awards = { road: null, army: null };
  s.routeLens = players.map(() => 0);
  s.pieces = { v: {}, e: {}, k: {} };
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
__name(createGame, "createGame");
function waitingOn(s) {
  if (s.winner !== null) return [];
  if (s.pending.length) {
    const pd = s.pending[0];
    return pd.type === "defenderTie" ? [pd.who[0]] : [...pd.who];
  }
  if (s.setup) return [s.setup.order[s.setup.i]];
  return [s.turn.player];
}
__name(waitingOn, "waitingOn");
function ownEdgeAt(s, p, v, kind) {
  return topo(s).vertices.get(v).edges.some((x) => {
    const pc = s.pieces.e[x];
    return pc && pc.owner === p && (!kind || pc.kind === kind);
  });
}
__name(ownEdgeAt, "ownEdgeAt");
function connects(s, p, v, kind) {
  const b = s.pieces.v[v];
  if (b) return b.owner === p;
  const k = s.pieces.k[v];
  if (k && k.owner !== p) return false;
  return ownEdgeAt(s, p, v, kind);
}
__name(connects, "connects");
var pirateNext = /* @__PURE__ */ __name((s, E) => s.board.pirate && E.hexes.includes(s.board.pirate), "pirateNext");
function roadOk(s, p, e, anchor) {
  const E = topo(s).edges.get(e);
  if (!E || !E.land || s.pieces.e[e]) return false;
  if (anchor) return E.v.includes(anchor);
  return E.v.some((v) => connects(s, p, v, "road"));
}
__name(roadOk, "roadOk");
function shipOk(s, p, e, anchor) {
  if (!s.rules.sea) return false;
  const E = topo(s).edges.get(e);
  if (!E || !E.sea || s.pieces.e[e] || pirateNext(s, E)) return false;
  if (anchor) return E.v.includes(anchor);
  return E.v.some((v) => connects(s, p, v, "ship"));
}
__name(shipOk, "shipOk");
function onHome(s, v) {
  return topo(s).vertices.get(v).hexes.some((k) => {
    const h = hexOf(s, k);
    return h.t !== "sea" && h.home;
  });
}
__name(onHome, "onHome");
function croftOk(s, p, v, setup) {
  const V = topo(s).vertices.get(v);
  if (!V || !V.land || s.pieces.v[v] || s.pieces.k[v]) return false;
  if (V.adj.some((w) => s.pieces.v[w])) return false;
  if (setup) return !s.rules.sea || onHome(s, v);
  return ownEdgeAt(s, p, v);
}
__name(croftOk, "croftOk");
function towerOk(s, p, v) {
  const b = s.pieces.v[v];
  return !!b && b.owner === p && b.kind === "croft";
}
__name(towerOk, "towerOk");
function wallOk(s, p, v) {
  const b = s.pieces.v[v];
  return s.rules.knights && !!b && b.owner === p && b.kind === "tower" && !b.wall && walls(s, p) < LIMITS.wall;
}
__name(wallOk, "wallOk");
function knightOk(s, p, v) {
  const V = topo(s).vertices.get(v);
  return s.rules.knights && !!V && V.land && !s.pieces.v[v] && !s.pieces.k[v] && ownEdgeAt(s, p, v);
}
__name(knightOk, "knightOk");
function legalSpots(s, p, what) {
  const T = topo(s);
  const setupV = s.setup && s.setup.step === "road" ? s.setup.v : null;
  switch (what) {
    case "road":
      return [...T.edges.keys()].filter((e) => roadOk(s, p, e, setupV));
    case "ship":
      return [...T.edges.keys()].filter((e) => shipOk(s, p, e, setupV));
    case "croft":
      return [...T.vertices.keys()].filter((v) => croftOk(s, p, v, !!s.setup));
    case "tower":
      return Object.keys(s.pieces.v).filter((v) => towerOk(s, p, v));
    case "wall":
      return Object.keys(s.pieces.v).filter((v) => wallOk(s, p, v));
    case "knight":
      return [...T.vertices.keys()].filter((v) => knightOk(s, p, v));
    default:
      return [];
  }
}
__name(legalSpots, "legalSpots");
function count(s, p, kind) {
  let n = 0;
  for (const b of Object.values(s.pieces.v)) if (b.owner === p && b.kind === kind) n++;
  for (const e of Object.values(s.pieces.e)) if (e.owner === p && e.kind === kind) n++;
  return n;
}
__name(count, "count");
var walls = /* @__PURE__ */ __name((s, p) => Object.values(s.pieces.v).filter((b) => b.owner === p && b.wall).length, "walls");
var knightsOf = /* @__PURE__ */ __name((s, p, level) => Object.values(s.pieces.k).filter((k) => k.owner === p && (!level || k.level === level)).length, "knightsOf");
function piecesLeft(s, p) {
  return {
    road: LIMITS.road - count(s, p, "road"),
    ship: s.rules.sea ? LIMITS.ship - count(s, p, "ship") : 0,
    croft: LIMITS.croft - count(s, p, "croft"),
    tower: LIMITS.tower - count(s, p, "tower"),
    wall: s.rules.knights ? LIMITS.wall - walls(s, p) : 0
  };
}
__name(piecesLeft, "piecesLeft");
function vp(s, p, { hidden = false } = {}) {
  const pl = s.players[p];
  let v = 0;
  for (const b of Object.values(s.pieces.v)) {
    if (b.owner !== p) continue;
    v += b.kind === "tower" ? 2 : 1;
    if (b.metro) v += 2;
  }
  if (s.awards.road === p) v += 2;
  if (s.awards.army === p) v += 2;
  v += pl.defender + pl.progressVP + pl.islands.length * s.rules.islandBonus;
  if (s.merchant && s.merchant.owner === p) v += 1;
  if (!hidden && Array.isArray(pl.dev)) v += pl.dev.filter((d) => d.k === "vp").length;
  return v;
}
__name(vp, "vp");
function routeLength(s, p) {
  const T = topo(s);
  const own = Object.entries(s.pieces.e).filter(([, x]) => x.owner === p);
  if (!own.length) return 0;
  const mine = new Map(own);
  const blocked = /* @__PURE__ */ __name((v) => {
    const b = s.pieces.v[v];
    if (b && b.owner !== p) return true;
    const k = s.pieces.k[v];
    return !!(k && k.owner !== p);
  }, "blocked");
  const myBuilding = /* @__PURE__ */ __name((v) => {
    const b = s.pieces.v[v];
    return !!b && b.owner === p;
  }, "myBuilding");
  let best = 0;
  const used = /* @__PURE__ */ new Set();
  const dfs = /* @__PURE__ */ __name((v, kind, len) => {
    if (len > best) best = len;
    if (blocked(v)) return;
    for (const e of T.vertices.get(v).edges) {
      if (used.has(e)) continue;
      const pc = mine.get(e);
      if (!pc) continue;
      if (pc.kind !== kind && !myBuilding(v)) continue;
      used.add(e);
      const [a, b] = T.edges.get(e).v;
      dfs(a === v ? b : a, pc.kind, len + 1);
      used.delete(e);
    }
  }, "dfs");
  for (const [e, pc] of own) {
    const [a, b] = T.edges.get(e).v;
    used.add(e);
    dfs(b, pc.kind, 1);
    dfs(a, pc.kind, 1);
    used.delete(e);
  }
  return best;
}
__name(routeLength, "routeLength");
function updateRoute(s) {
  const lens = s.players.map((_, i) => routeLength(s, i));
  s.routeLens = lens;
  const max = Math.max(...lens);
  const h = s.awards.road;
  if (h !== null && lens[h] === max && max >= 5) return;
  const tops = lens.map((l, i) => l === max ? i : -1).filter((i) => i >= 0);
  const next = max >= 5 && tops.length === 1 ? tops[0] : null;
  if (next !== h) ev({ t: "award", award: "road", from: h, to: next });
  s.awards.road = next;
}
__name(updateRoute, "updateRoute");
function updateArmy(s) {
  const h = s.awards.army;
  s.players.forEach((pl, i) => {
    const cur = s.awards.army;
    if (pl.army >= 3 && (cur === null || pl.army > s.players[cur].army)) s.awards.army = i;
  });
  if (s.awards.army !== h) ev({ t: "award", award: "army", from: h, to: s.awards.army });
}
__name(updateArmy, "updateArmy");
function mainGate(s, p) {
  need(!s.setup, "Still placing starting pieces");
  need(!s.pending.length, "Waiting for: " + (s.pending[0] && s.pending[0].type));
  need(s.turn.player === p, "Not your turn");
  need(s.turn.rolled, "Roll first");
}
__name(mainGate, "mainGate");
function top(s, type, p) {
  const pd = s.pending[0];
  need(pd && pd.type === type && pd.who.includes(p), "Not now");
  return pd;
}
__name(top, "top");
function doneWith(s, pd, p) {
  pd.who = pd.who.filter((x) => x !== p);
  if (!pd.who.length) s.pending.shift();
}
__name(doneWith, "doneWith");
function placeEdge(s, p, e, kind) {
  s.pieces.e[e] = { owner: p, kind, turn: s.turn ? s.turn.n : 0 };
  if (kind === "ship" && s.turn) s.turn.builtShips.push(e);
  ev({ t: "build", p, what: kind, at: e });
}
__name(placeEdge, "placeEdge");
function placeCroft(s, p, v, kind) {
  s.pieces.v[v] = { owner: p, kind };
  ev({ t: "build", p, what: kind, at: v });
  if (s.rules.sea && !s.setup) {
    const h = topo(s).vertices.get(v).hexes.map((k) => hexOf(s, k)).find((x) => x.t !== "sea");
    const pl = s.players[p];
    if (h && !h.home && !pl.islands.includes(h.island)) {
      pl.islands.push(h.island);
      ev({ t: "island", p, island: h.island });
    }
  }
}
__name(placeCroft, "placeCroft");
function makeTower(s, p, v) {
  s.pieces.v[v].kind = "tower";
  ev({ t: "build", p, what: "tower", at: v });
  if (s.rules.knights) for (const tr of Object.keys(TRACKS)) checkMetro(s, p, tr);
}
__name(makeTower, "makeTower");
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
__name(setupBuild, "setupBuild");
function startTurn(s, p, n) {
  s.turn = {
    n,
    player: p,
    rolled: false,
    devPlayed: false,
    shipMoved: false,
    builtShips: [],
    todo: [],
    dice: null
  };
  s.offer = null;
  ev({ t: "turn", p, n });
}
__name(startTurn, "startTurn");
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
__name(doRoll, "doRoll");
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
__name(runStage, "runStage");
function advance(s) {
  while (s.turn && !s.pending.length && s.turn.todo.length) runStage(s, s.turn.todo.shift());
}
__name(advance, "advance");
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
      if (h.t === "gold") gold[b.owner] += amt;
      else if (PRODUCES[h.t]) {
        if (K && b.kind === "tower" && COMMODITY[h.t]) {
          add(want[b.owner], PRODUCES[h.t], 1);
          add(want[b.owner], COMMODITY[h.t], 1);
        } else add(want[b.owner], PRODUCES[h.t], amt);
      }
    }
  }
  const got = s.players.map(() => ({}));
  for (const k of [...RES, ...K ? COMM : []]) {
    const ds = want.map((w, i) => [i, w[k] || 0]).filter((x) => x[1] > 0);
    if (!ds.length) continue;
    const tot = ds.reduce((a, x) => a + x[1], 0);
    if (tot <= store(s.bank, k)[k]) ds.forEach(([i, m]) => add(got[i], k, grant(s, i, k, m)));
    else if (ds.length === 1) add(got[ds[0][0]], k, grant(s, ds[0][0], k, ds[0][1]));
  }
  ev({ t: "produce", got, gold });
  const goldWho = gold.map((g, i) => g > 0 ? i : -1).filter((i) => i >= 0);
  if (goldWho.length) s.pending.push({ type: "gold", who: goldWho, n: Object.fromEntries(goldWho.map((i) => [i, gold[i]])) });
  if (K) {
    const dry = s.players.map((pl, i) => pl.track.learning >= 3 && !sum(got[i]) && !gold[i] ? i : -1).filter((i) => i >= 0);
    if (dry.length) s.pending.push({ type: "aqueduct", who: dry });
  }
}
__name(produce, "produce");
function barbarianAttack(s) {
  const strength = Object.values(s.pieces.v).filter((b) => b.kind === "tower").length;
  const contrib = s.players.map((_, i) => Object.values(s.pieces.k).filter((k) => k.owner === i && k.active).reduce((a, k) => a + k.level, 0));
  const defense = sum(contrib);
  const result = { t: "attack", strength, defense, contrib };
  if (defense >= strength) {
    const max = Math.max(...contrib);
    const tops = contrib.map((c, i) => c === max && max > 0 ? i : -1).filter((i) => i >= 0);
    if (tops.length === 1) {
      s.players[tops[0]].defender++;
      result.defender = tops[0];
    } else if (tops.length > 1) {
      const n = s.players.length;
      tops.sort((a, b) => (a - s.turn.player + n) % n - (b - s.turn.player + n) % n);
      s.pending.push({ type: "defenderTie", who: tops });
    }
  } else {
    const eligible = s.players.map((_, i) => i).filter((i) => Object.values(s.pieces.v).some((b) => b.owner === i && b.kind === "tower" && !b.metro));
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
__name(barbarianAttack, "barbarianAttack");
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
__name(giveProgress, "giveProgress");
function drawProgress(s, track, red) {
  const n = s.players.length;
  for (let j = 0; j < n; j++) {
    const i = (s.turn.player + j) % n;
    const lvl = s.players[i].track[track];
    if (lvl >= 1 && red <= lvl + 1) giveProgress(s, i, track);
  }
}
__name(drawProgress, "drawProgress");
function freeTowerFor(s, p) {
  return Object.keys(s.pieces.v).filter((v) => {
    const b = s.pieces.v[v];
    return b.owner === p && b.kind === "tower" && !b.metro;
  });
}
__name(freeTowerFor, "freeTowerFor");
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
__name(checkMetro, "checkMetro");
function knightReach(s, owner, start) {
  const T = topo(s);
  const seen = /* @__PURE__ */ new Set([start]), empty = [], enemies = [];
  const queue = [start];
  while (queue.length) {
    const u = queue.shift();
    for (const e of T.vertices.get(u).edges) {
      const pc = s.pieces.e[e];
      if (!pc || pc.owner !== owner || pc.kind !== "road") continue;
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
__name(knightReach, "knightReach");
function ownKnightReady(s, p, v) {
  const k = s.pieces.k[v];
  need(k && k.owner === p, "That's not your knight");
  need(k.active, "Activate the knight first");
  need(k.actTurn !== s.turn.n, "A knight can't act the turn it was activated");
  return k;
}
__name(ownKnightReady, "ownKnightReady");
function harbourKinds(s, p) {
  const T = topo(s), kinds = /* @__PURE__ */ new Set();
  for (const h of s.board.harbors) {
    if (T.edges.get(h.e).v.some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p)) kinds.add(h.kind);
  }
  return kinds;
}
__name(harbourKinds, "harbourKinds");
function bankRate(s, p, k) {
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
__name(bankRate, "bankRate");
function robberVictims(s, p, hex, pirate) {
  const T = topo(s), set = /* @__PURE__ */ new Set();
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
__name(robberVictims, "robberVictims");
function doSteal(s, p, victim) {
  const k = stealRandom(s, victim, p);
  ev({ t: "steal", p, from: victim, card: k ? isComm(k) ? "commodity" : "resource" : null, secret: { [p]: k, [victim]: k } });
}
__name(doSteal, "doSteal");
var H = {};
H.build = (s, p, { what, at }) => {
  if (s.setup) return setupBuild(s, p, what, at);
  const fr = s.pending[0];
  if (fr && fr.type === "freeRoads") {
    need(fr.who[0] === p, "Not now");
    need(what === "road" || what === "ship" && s.rules.sea, "Free roads or birlinns only");
    need(!fr.only || fr.only === what, "Put back the same piece");
    need(at !== fr.removed, "Pick a different place");
    need(piecesLeft(s, p)[what] > 0, "No pieces left");
    need(what === "road" ? roadOk(s, p, at) : shipOk(s, p, at), "Can't build there");
    placeEdge(s, p, at, what);
    fr.n--;
    const more = fr.only !== "ship" && piecesLeft(s, p).road > 0 && legalSpots(s, p, "road").length || fr.only !== "road" && s.rules.sea && piecesLeft(s, p).ship > 0 && legalSpots(s, p, "ship").length;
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
    need(pd.pirate, "The Black Birlinn can't move now");
    need(h.t === "sea" && hex !== s.board.pirate, "Pick another stretch of sea");
    s.board.pirate = hex;
  } else {
    need(h.t !== "sea" && hex !== s.board.robber, "Pick another land hex");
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
H.pickGold = (s, p, { pick: pick2 }) => {
  const pd = top(s, "gold", p);
  const n = checkBag(s, pick2, { allowEmpty: true });
  need(Object.keys(pick2).every(isRes), "Pick resources");
  const avail = sum(s.bank.res);
  need(n === Math.min(pd.n[p], avail), `Pick ${Math.min(pd.n[p], avail)}`);
  need(Object.entries(pick2).every(([k, m]) => s.bank.res[k] >= m), "The bank is out of that");
  for (const [k, m] of Object.entries(pick2)) grant(s, p, k, m);
  ev({ t: "gold", p, pick: pick2 });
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
      const any = left.road > 0 && legalSpots(s, p, "road").length || left.ship > 0 && legalSpots(s, p, "ship").length;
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
  const T = topo(s);
  need(!pirateNext(s, T.edges.get(from)), "The Black Birlinn holds it fast");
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
};
H.bankTrade = (s, p, { give, get }) => {
  mainGate(s, p);
  checkBag(s, give);
  const gk = Object.keys(give).filter((k2) => give[k2] > 0);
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
H.offer = (s, p, { give, get }) => {
  mainGate(s, p);
  checkBag(s, give);
  checkBag(s, get);
  need(!Object.keys(give).some((k) => give[k] && get[k]), "Can't give and get the same card");
  need(has(s.players[p], give), "You don't have those cards");
  s.offer = { from: p, give, get, resp: {} };
  ev({ t: "offer", p, give, get });
};
H.respond = (s, p, { accept, counter }) => {
  need(s.offer && s.offer.from !== p && !s.pending.length, "No offer to answer");
  if (counter) {
    checkBag(s, counter.give);
    checkBag(s, counter.get);
    need(has(s.players[p], counter.give), "You don't have those cards");
    s.offer.resp[p] = { give: counter.give, get: counter.get };
  } else if (accept) {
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
  const mineOut = r === "yes" ? o.give : r.get;
  const theirsOut = r === "yes" ? o.get : r.give;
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
H.improve = (s, p, { track }) => {
  mainGate(s, p);
  need(s.rules.knights && TRACKS[track], "Unknown improvement");
  const pl = s.players[p];
  need(count(s, p, "tower") > 0, "You need a tower first");
  const lvl = pl.track[track];
  need(lvl < 5, "Already at the top");
  need(
    lvl < 3 || s.metro[track] && s.metro[track].owner === p || freeTowerFor(s, p).length,
    "You need a tower that could hold the metropolis"
  );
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
__name(promote, "promote");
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
  s.progressDecks[trackOf(card)].unshift(card);
  if (pd && pd.type === "progressDiscard" && pl.progress.length <= PROGRESS_HAND) doneWith(s, pd, p);
};
var trackOf = /* @__PURE__ */ __name((card) => Object.keys(PROGRESS).find((t) => PROGRESS[t][card]), "trackOf");
var othersOf = /* @__PURE__ */ __name((s, p) => s.players.map((_, i) => i).filter((i) => i !== p), "othersOf");
function canPlaceRank(s, p, level) {
  return knightsOf(s, p, level) < LIMITS.knightPerLevel;
}
__name(canPlaceRank, "canPlaceRank");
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
  const bordering = /* @__PURE__ */ __name((terrain) => s.board.hexes.filter((h) => h.t === terrain && T.hexVerts.get(hexKey(h.q, h.r)).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p)).length, "bordering");
  const myVP = vp(s, p);
  ev({ t: "playProgress", p, card: a.card });
  switch (a.card) {
    // ----- learning -----
    case "chooseDice":
      need([a.red, a.yellow].every((d) => Number.isInteger(d) && d >= 1 && d <= 6), "Pick both dice");
      return doRoll(s, p, { red: a.red, yellow: a.yellow });
    case "cheapImprovement":
      s.turn.crane = (s.turn.crane || 0) + 1;
      return;
    case "freeWall":
      need(wallOk(s, p, a.v), "Pick one of your towers without a barmkin");
      s.pieces.v[a.v].wall = true;
      return;
    case "swapNumbers": {
      const ha = s.board.hexes.find((h) => hexKey(h.q, h.r) === a.a);
      const hb = s.board.hexes.find((h) => hexKey(h.q, h.r) === a.b);
      const ok = /* @__PURE__ */ __name((h) => h && h.n && ![2, 12, 6, 8].includes(h.n), "ok");
      need(a.a !== a.b && ok(ha) && ok(hb), "Pick two numbers (not 2, 12, 6 or 8)");
      [ha.n, hb.n] = [hb.n, ha.n];
      return;
    }
    case "oatsBonus":
      grant(s, p, "oats", 2 * bordering("rigs"));
      return;
    case "cheapTower":
      need(towerOk(s, p, a.v) && piecesLeft(s, p).tower > 0, "Pick one of your crofts");
      pay(s, p, { stone: 2, oats: 1 });
      return makeTower(s, p, a.v);
    case "stoneBonus":
      grant(s, p, "stone", 2 * bordering("crags"));
      return;
    case "freeRoads": {
      const left = piecesLeft(s, p);
      need(left.road > 0 && legalSpots(s, p, "road").length || left.ship > 0 && legalSpots(s, p, "ship").length, "Nowhere to build");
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
      s.turn.harbourTrade = others.filter((i) => !(s.turn.harbourTrade || []).includes(i)).concat(s.turn.harbourTrade || []);
      s.turn.harbourTrade = [...new Set(s.turn.harbourTrade)];
      return;
    case "masterMerchant": {
      const q = a.target;
      need(others.includes(q) && vp(s, q) > myVP, "Pick a player with more victory points");
      const n = Math.min(2, hand(s, s.players[q]));
      if (n) s.pending.unshift({ type: "masterMerchant", who: [p], target: q, n });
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
    case "resourceMonopoly":
      need(isRes(a.res), "Name a resource");
      others.forEach((i) => transfer(s.players[i], pl, a.res, Math.min(2, s.players[i].res[a.res])));
      return;
    case "commodityMonopoly":
      need(isComm(a.comm), "Name a commodity");
      others.forEach((i) => transfer(s.players[i], pl, a.comm, Math.min(1, s.players[i].comm[a.comm])));
      return;
    // ----- clan -----
    case "robberAll":
      need(s.robberActive, "The Reiver isn't out until the longships first land");
      s.pending.unshift({ type: "robber", who: [p], pirate: false, all: true });
      return;
    case "deserter": {
      const q = a.target;
      need(others.includes(q), "Pick another player");
      if (knightsOf(s, q)) s.pending.unshift({ type: "deserter", who: [q], by: p });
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
      if (who.length) s.pending.unshift({ type: "discard", who, amounts });
      return;
    }
    case "spy": {
      const q = a.target;
      need(others.includes(q), "Pick another player");
      if (s.players[q].progress.length) s.pending.unshift({ type: "spy", who: [p], target: q });
      return;
    }
    case "activateAll":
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
      if (who.length) s.pending.unshift({ type: "giveCards", who, amounts, to: p });
      return;
    }
    default:
      need(false, "Unknown card");
  }
};
function openEdge(s, e) {
  const pc = s.pieces.e[e];
  if (!pc) return false;
  const T = topo(s);
  return T.edges.get(e).v.some((v) => {
    const b = s.pieces.v[v], k = s.pieces.k[v];
    if (b && b.owner === pc.owner || k && k.owner === pc.owner) return false;
    return !T.vertices.get(v).edges.some((x) => x !== e && s.pieces.e[x] && s.pieces.e[x].owner === pc.owner);
  });
}
__name(openEdge, "openEdge");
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
function apply(state, p, action) {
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
__name(apply, "apply");
function viewFor(s, p) {
  const v = structuredClone(s);
  delete v.rng;
  delete v.seed;
  v.devDeck = s.devDeck.length;
  if (s.progressDecks) v.progressDecks = Object.fromEntries(Object.entries(s.progressDecks).map(([t, d]) => [t, d.length]));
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
__name(viewFor, "viewFor");
function eventsFor(events, p) {
  return events.map((e) => {
    if (!e.secret) return e;
    const { secret, ...rest } = e;
    return secret[p] !== void 0 ? { ...rest, card: secret[p] } : rest;
  });
}
__name(eventsFor, "eventsFor");

// ../engine/bot.js
function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    let t = a = a + 1831565813 >>> 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
__name(makeRandom, "makeRandom");
var pick = /* @__PURE__ */ __name((rnd, a) => a[Math.floor(rnd() * a.length)], "pick");
var sum2 = /* @__PURE__ */ __name((o) => Object.values(o || {}).reduce((x, y) => x + y, 0), "sum");
var store2 = /* @__PURE__ */ __name((o, k) => RES.includes(k) ? o.res : o.comm, "store");
var has2 = /* @__PURE__ */ __name((pl, bag) => Object.entries(bag).every(([k, n]) => (store2(pl, k)[k] || 0) >= n), "has");
var pips = /* @__PURE__ */ __name((n) => n ? 6 - Math.abs(7 - n) : 0, "pips");
function spotScore(s, v) {
  const T = topo(s);
  return T.vertices.get(v).hexes.reduce((a, k) => {
    const h = T.hexMap.get(k);
    return a + pips(h.n) + (h.t === "gold" ? 1 : 0);
  }, 0);
}
__name(spotScore, "spotScore");
function cardsOf(s, pl) {
  const out = [];
  for (const k of [...RES, ...s.rules.knights ? COMM : []]) for (let i = 0; i < store2(pl, k)[k]; i++) out.push(k);
  return out;
}
__name(cardsOf, "cardsOf");
function randomBag(s, pl, n, rnd) {
  const cards = cardsOf(s, pl);
  const bag = {};
  for (let i = 0; i < n && cards.length; i++) {
    const k = cards.splice(Math.floor(rnd() * cards.length), 1)[0];
    bag[k] = (bag[k] || 0) + 1;
  }
  return bag;
}
__name(randomBag, "randomBag");
function pendingActions(s, p, pd, rnd) {
  const pl = s.players[p];
  const T = topo(s);
  switch (pd.type) {
    case "discard": {
      const cards = cardsOf(s, pl);
      const bag = {};
      for (let i = 0; i < pd.amounts[p]; i++) {
        const j = Math.floor(rnd() * cards.length);
        const k = cards.splice(j, 1)[0];
        bag[k] = (bag[k] || 0) + 1;
      }
      return [{ type: "discard", cards: bag }];
    }
    case "robber": {
      const land = s.board.hexes.filter((h) => h.t !== "sea").map((h) => hexKey(h.q, h.r)).filter((k) => k !== s.board.robber);
      const good = land.filter((k) => {
        const owners = T.hexVerts.get(k).map((v) => s.pieces.v[v]).filter(Boolean).map((b) => b.owner);
        return owners.length && !owners.includes(p);
      });
      const out = [{ type: "moveRobber", hex: pick(rnd, good.length ? good : land) }];
      if (pd.pirate && rnd() < 0.25) {
        const sea = s.board.hexes.filter((h) => h.t === "sea").map((h) => hexKey(h.q, h.r)).filter((k) => k !== s.board.pirate);
        out.unshift({ type: "moveRobber", hex: pick(rnd, sea), pirate: true });
      }
      out.push({ type: "moveRobber", hex: pick(rnd, land) });
      return out;
    }
    case "steal":
      return [{ type: "steal", victim: pick(rnd, pd.from) }];
    case "gold": {
      const bank = { ...s.bank.res };
      const n = Math.min(pd.n[p], sum2(bank));
      const bag = {};
      for (let i = 0; i < n; i++) {
        const k = pick(rnd, RES.filter((r) => bank[r] > 0));
        bank[k]--;
        bag[k] = (bag[k] || 0) + 1;
      }
      return [{ type: "pickGold", pick: bag }];
    }
    case "aqueduct": {
      const avail = RES.filter((r) => s.bank.res[r] > 0);
      return [{ type: "aqueduct", res: avail.length ? pick(rnd, avail) : null }];
    }
    case "freeRoads": {
      const left = piecesLeft(s, p);
      const out = [];
      if (left.road > 0 && pd.only !== "ship") for (const e of legalSpots(s, p, "road")) out.push({ type: "build", what: "road", at: e });
      if (left.ship > 0 && pd.only !== "road") for (const e of legalSpots(s, p, "ship")) out.push({ type: "build", what: "ship", at: e });
      return [...shuffle2(rnd, out).slice(0, 4), { type: "skipFree" }];
    }
    case "cityLoss":
      return Object.keys(s.pieces.v).filter((v) => s.pieces.v[v].owner === p && s.pieces.v[v].kind === "tower" && !s.pieces.v[v].metro).map((v) => ({ type: "loseCity", v }));
    case "defenderTie": {
      const t = Object.keys(TRACKS).filter((k) => s.progressDecks[k].length);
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
      return [...shuffle2(rnd, spots).slice(0, 3).map((v) => ({ type: "placeDeserter", v })), { type: "placeDeserter", v: null }];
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
__name(pendingActions, "pendingActions");
function shuffle2(rnd, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
__name(shuffle2, "shuffle");
function mainCandidates(s, p, rnd, turnSteps) {
  const pl = s.players[p];
  const K = s.rules.knights, SEA = s.rules.sea;
  const c = [];
  const addAll = /* @__PURE__ */ __name((w, list, max = 3) => shuffle2(rnd, list).slice(0, max).forEach((a) => c.push([w, a])), "addAll");
  const left = piecesLeft(s, p);
  if (K && pl.progress.length > 4) return [[100, { type: "discardProgress", card: pick(rnd, pl.progress) }]];
  for (const q of s.turn.harbourTrade || []) {
    const r = RES.filter((k) => pl.res[k] > 0);
    if (r.length) c.push([5, { type: "harbourOffer", to: q, res: pick(rnd, r) }]);
  }
  if (s.offer && s.offer.from === p) {
    for (const [q, r] of Object.entries(s.offer.resp)) if (r !== "no") c.push([8, { type: "confirmTrade", with: +q }]);
    c.push([1, { type: "cancelOffer" }]);
  }
  if (has2(pl, COST.tower) && left.tower > 0) addAll(12, legalSpots(s, p, "tower").map((v) => ({ type: "build", what: "tower", at: v })));
  if (has2(pl, COST.croft) && left.croft > 0) {
    const spots = legalSpots(s, p, "croft").sort((a, b) => spotScore(s, b) - spotScore(s, a));
    addAll(12, spots.slice(0, 3).map((v) => ({ type: "build", what: "croft", at: v })));
  }
  const wantRoads = left.croft > 0 && legalSpots(s, p, "croft").length < 2;
  if (has2(pl, COST.road) && left.road > 0) addAll(wantRoads ? 6 : 2, legalSpots(s, p, "road").map((e) => ({ type: "build", what: "road", at: e })));
  if (SEA && has2(pl, COST.ship) && left.ship > 0) addAll(wantRoads ? 6 : 2, legalSpots(s, p, "ship").map((e) => ({ type: "build", what: "ship", at: e })));
  if (SEA && !s.turn.shipMoved && rnd() < 0.3) {
    const ships = Object.keys(s.pieces.e).filter((e) => s.pieces.e[e].owner === p && s.pieces.e[e].kind === "ship");
    const targets = legalSpots(s, p, "ship");
    if (ships.length && targets.length) c.push([1, { type: "moveShip", from: pick(rnd, ships), to: pick(rnd, targets) }]);
  }
  if (!K && s.devDeck.length && has2(pl, COST.dev)) c.push([4, { type: "buyDev" }]);
  if (!K && !s.turn.devPlayed) {
    for (const d of pl.dev) {
      if (d.t >= s.turn.n || d.k === "vp") continue;
      if (d.k === "knight") c.push([3, { type: "playDev", card: "knight" }]);
      if (d.k === "roads") c.push([3, { type: "playDev", card: "roads" }]);
      if (d.k === "plenty") c.push([3, { type: "playDev", card: "plenty", take: [pick(rnd, RES), pick(rnd, RES)] }]);
      if (d.k === "monopoly") c.push([3, { type: "playDev", card: "monopoly", res: pick(rnd, RES) }]);
    }
  }
  if (K) {
    if (has2(pl, COST.wall)) addAll(2, legalSpots(s, p, "wall").map((v) => ({ type: "build", what: "wall", at: v })));
    if (has2(pl, COST.knight)) addAll(3, legalSpots(s, p, "knight").map((v) => ({ type: "build", what: "knight", at: v })), 2);
    const mine = Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner === p);
    for (const v of mine) {
      const k = s.pieces.k[v];
      if (!k.active && has2(pl, COST.activate)) c.push([s.barbarian.pos >= 4 ? 6 : 2, { type: "activateKnight", v }]);
      if (has2(pl, COST.promote)) c.push([2, { type: "promoteKnight", v }]);
      if (k.active && k.actTurn !== s.turn.n) {
        const reach = knightReach(s, p, v);
        if (reach.empty.length && rnd() < 0.3) c.push([1, { type: "moveKnight", from: v, to: pick(rnd, reach.empty) }]);
        for (const w of reach.enemies) c.push([2, { type: "displaceKnight", from: v, to: w }]);
        if (s.board.robber && topo(s).vertices.get(v).hexes.includes(s.board.robber)) c.push([3, { type: "chaseRobber", v }]);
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
  for (const k of [...RES, ...K ? COMM : []]) {
    const rate = bankRate(s, p, k);
    const have = store2(pl, k)[k];
    if (have >= rate) {
      const want = pick(rnd, RES.filter((r) => r !== k && s.bank.res[r] > 0));
      if (want) c.push([have >= rate + 2 ? 4 : 1, { type: "bankTrade", give: { [k]: rate }, get: { [want]: 1 } }]);
    }
  }
  if (!s.offer && rnd() < 0.15) {
    const cards = cardsOf(s, pl);
    if (cards.length) {
      const g = pick(rnd, cards);
      const w = pick(rnd, RES.filter((r) => r !== g));
      c.push([1, { type: "offer", give: { [g]: 1 }, get: { [w]: 1 } }]);
    }
  }
  c.push([2 + turnSteps, { type: "endTurn" }]);
  return c;
}
__name(mainCandidates, "mainCandidates");
function progressArgs(s, p, card, rnd) {
  const others = s.players.map((_, i) => i).filter((i) => i !== p);
  const T = topo(s);
  const spot = /* @__PURE__ */ __name((what) => {
    const sp = legalSpots(s, p, what);
    return sp.length ? pick(rnd, sp) : null;
  }, "spot");
  const P = /* @__PURE__ */ __name((extra) => ({ type: "playProgress", card, ...extra }), "P");
  switch (card) {
    case "chooseDice":
      return null;
    // played before rolling
    case "freePromotions": {
      const ks = Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner === p && s.pieces.k[v].level < 3);
      return ks.length ? P({ knights: shuffle2(rnd, ks).slice(0, 2) }) : null;
    }
    case "cheapTower": {
      const v = spot("tower");
      return v ? P({ v }) : null;
    }
    case "freeWall": {
      const v = spot("wall");
      return v ? P({ v }) : null;
    }
    case "swapNumbers": {
      const hs = s.board.hexes.filter((h) => h.n && ![2, 12, 6, 8].includes(h.n)).map((h) => hexKey(h.q, h.r));
      return hs.length >= 2 ? P({ a: hs[0], b: pick(rnd, hs.slice(1)) }) : null;
    }
    case "merchant": {
      const hexes = s.board.hexes.map((h) => hexKey(h.q, h.r)).filter((k) => T.hexVerts.get(k).some((v) => s.pieces.v[v] && s.pieces.v[v].owner === p));
      return hexes.length ? P({ hex: pick(rnd, hexes) }) : null;
    }
    case "merchantFleet":
      return P({ kind: pick(rnd, [...RES, ...COMM]) });
    case "resourceMonopoly":
      return P({ res: pick(rnd, RES) });
    case "commodityMonopoly":
      return P({ comm: pick(rnd, COMM) });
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
      const ks = Object.keys(s.pieces.k).filter((v) => s.pieces.k[v].owner !== p && T.vertices.get(v).edges.some((e) => s.pieces.e[e] && s.pieces.e[e].owner === p));
      return ks.length ? P({ v: pick(rnd, ks) }) : null;
    }
    default:
      return P({});
  }
}
__name(progressArgs, "progressArgs");
function weightedOrder(rnd, list) {
  return list.map(([w, a]) => [Math.pow(rnd(), 1 / w), a]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
}
__name(weightedOrder, "weightedOrder");
function candidates(s, p, rnd, turnSteps = 0) {
  if (s.pending.length) return pendingActions(s, p, s.pending[0], rnd);
  if (s.setup) {
    if (s.setup.step === "croft") {
      const spots = legalSpots(s, p, "croft").sort((a, b) => spotScore(s, b) - spotScore(s, a));
      return shuffle2(rnd, spots.slice(0, 4)).map((v) => ({ type: "build", what: "croft", at: v }));
    }
    const out = legalSpots(s, p, "road").map((e) => ({ type: "build", what: "road", at: e }));
    if (s.rules.sea) out.push(...legalSpots(s, p, "ship").map((e) => ({ type: "build", what: "ship", at: e })));
    return shuffle2(rnd, out);
  }
  if (s.turn.player !== p) return [];
  if (!s.turn.rolled) {
    const out = [];
    const pl = s.players[p];
    if (!s.rules.knights && !s.turn.devPlayed && rnd() < 0.3) {
      const d = pl.dev.find((x) => x.k !== "vp" && x.t < s.turn.n);
      if (d) out.push({ type: "playDev", card: d.k, take: [pick(rnd, RES), pick(rnd, RES)], res: pick(rnd, RES) });
    }
    if (s.rules.knights && pl.progress.includes("chooseDice") && rnd() < 0.3)
      out.push({ type: "playProgress", card: "chooseDice", red: 1 + Math.floor(rnd() * 6), yellow: 1 + Math.floor(rnd() * 6) });
    out.push({ type: "roll" });
    return out;
  }
  return weightedOrder(rnd, mainCandidates(s, p, rnd, turnSteps));
}
__name(candidates, "candidates");
function respondToOffer(s, p, rnd) {
  const o = s.offer;
  if (!o || o.from === p || o.resp[p] !== void 0) return null;
  if (has2(s.players[p], o.get) && rnd() < 0.5) return { type: "respond", accept: true };
  return { type: "respond", accept: false };
}
__name(respondToOffer, "respondToOffer");
function botStep(s, p, rnd, turnSteps = 0, onReject) {
  for (const action of candidates(s, p, rnd, turnSteps)) {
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
__name(botStep, "botStep");

// room.js
var MAX_SEATS = 4;
var NAME_MAX = 24;
var BOT_NAMES = ["Morag", "E\xF2ghann", "Sorcha", "Tormod", "Ailsa", "Ruairidh"];
var cleanName = /* @__PURE__ */ __name((n, fallback) => {
  const s = String(n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, NAME_MAX);
  return s || fallback;
}, "cleanName");
var RoomCore = class {
  static {
    __name(this, "RoomCore");
  }
  constructor(data) {
    this.d = data || {
      seats: [],
      // { pid, name, bot }
      host: null,
      // pid
      rules: { sea: false, knights: false, scenario: "base" },
      game: null,
      botSeed: Math.floor(Math.random() * 2 ** 31),
      botSteps: 0,
      botTurn: 0,
      botTurnSteps: 0,
      created: Date.now(),
      active: Date.now()
    };
  }
  seatOf(pid) {
    return this.d.seats.findIndex((s) => !s.bot && s.pid === pid);
  }
  // A connection arrived. Takes a free seat while in the lobby.
  hello(conn, name) {
    this.d.active = Date.now();
    if (conn.role !== "player") return;
    const i = this.seatOf(conn.pid);
    if (i >= 0) {
      if (!this.d.game && name) this.d.seats[i].name = cleanName(name, this.d.seats[i].name);
    } else if (!this.d.game && this.d.seats.length < MAX_SEATS) {
      this.d.seats.push({ pid: conn.pid, name: cleanName(name, "Player " + (this.d.seats.length + 1)), bot: false });
    }
    if (!this.d.host || this.seatOf(this.d.host) < 0) {
      const first = this.d.seats.find((s) => !s.bot);
      this.d.host = first ? first.pid : null;
    }
  }
  // Handles one message from a connection. Returns { events } (possibly empty) when
  // something changed, or throws RuleError with a message for that player.
  message(conn, msg) {
    this.d.active = Date.now();
    const d = this.d;
    const isHost = conn.pid === d.host;
    const seat = this.seatOf(conn.pid);
    const lobby = !d.game;
    const need2 = /* @__PURE__ */ __name((c, m) => {
      if (!c) throw new RuleError(m);
    }, "need");
    switch (msg.t) {
      case "rename":
        need2(seat >= 0 && lobby, "Not now");
        d.seats[seat].name = cleanName(msg.name, d.seats[seat].name);
        return { events: [] };
      case "sit":
        need2(conn.role === "player" && lobby && seat < 0, "Can't sit down now");
        need2(d.seats.length < MAX_SEATS, "The table is full");
        d.seats.push({ pid: conn.pid, name: cleanName(msg.name, "Player " + (d.seats.length + 1)), bot: false });
        if (!d.host) d.host = conn.pid;
        return { events: [] };
      case "setRules": {
        need2(isHost && lobby, "Only the host can change the rules");
        const r = msg.rules || {};
        const sea = !!r.sea, knights = !!r.knights;
        let scenario = String(r.scenario || (sea ? "ulster" : "base"));
        need2(SCENARIOS[scenario] && !!SCENARIOS[scenario].sea === sea, "That map doesn't fit those rules");
        d.rules = { sea, knights, scenario };
        return { events: [] };
      }
      case "addBot": {
        need2(isHost && lobby, "Only the host can add bots");
        need2(d.seats.length < MAX_SEATS, "The table is full");
        const used = new Set(d.seats.map((s) => s.name));
        const name = BOT_NAMES.find((n) => !used.has(n + " (bot)")) || "Bot";
        d.seats.push({ pid: "bot" + d.seats.length + "-" + Date.now(), name: name + " (bot)", bot: true });
        return { events: [] };
      }
      case "removeSeat": {
        const i = msg.seat;
        need2(lobby && Number.isInteger(i) && i >= 0 && i < d.seats.length, "No such seat");
        need2(isHost || i === seat, "Only the host can do that");
        d.seats.splice(i, 1);
        if (d.host && this.seatOf(d.host) < 0) {
          const first = d.seats.find((s) => !s.bot);
          d.host = first ? first.pid : null;
        }
        return { events: [] };
      }
      case "start": {
        need2(isHost && lobby, "Only the host can start");
        need2(d.seats.length >= 2, "You need at least two players");
        const seed = Math.floor(Math.random() * 2 ** 32);
        const order = d.seats.map((s, i) => [Math.random(), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
        d.seats = order;
        d.game = createGame({ players: d.seats.map((s) => ({ name: s.name })), seed, ...d.rules });
        d.botTurn = 0;
        d.botTurnSteps = 0;
        return { events: [{ t: "start" }] };
      }
      case "act": {
        need2(!lobby, "The game hasn't started");
        need2(seat >= 0, "You're watching this game");
        need2(msg.action && typeof msg.action === "object", "Bad action");
        const r = apply(d.game, seat, msg.action);
        d.game = r.state;
        return { events: r.events };
      }
      case "newGame":
        need2(isHost && d.game && d.game.winner !== null, "Only after a game ends");
        d.game = null;
        return { events: [] };
      default:
        need2(false, "Unknown message");
    }
  }
  // Bots still to move? (The worker paces them with an alarm.)
  botsPending() {
    const g = this.d.game;
    if (!g || g.winner !== null) return false;
    if (g.offer && !g.pending.length && this.d.seats.some((s, i) => s.bot && i !== g.offer.from && g.offer.resp[i] === void 0)) return true;
    return waitingOn(g).some((i) => this.d.seats[i].bot);
  }
  // One bot move. Returns its events, or null if no bot had anything to do.
  botWork() {
    const d = this.d, g = d.game;
    if (!this.botsPending()) return null;
    const rnd = makeRandom(d.botSeed + d.botSteps++);
    if (g.offer && !g.pending.length) {
      for (let i = 0; i < d.seats.length; i++) {
        if (!d.seats[i].bot) continue;
        const a = respondToOffer(g, i, rnd);
        if (a) {
          const r2 = apply(g, i, a);
          d.game = r2.state;
          return r2.events;
        }
      }
    }
    const who = waitingOn(g).find((i) => d.seats[i].bot);
    if (who === void 0) return null;
    if (g.turn && g.turn.n !== d.botTurn) {
      d.botTurn = g.turn.n;
      d.botTurnSteps = 0;
    }
    const r = botStep(g, who, rnd, d.botTurnSteps++);
    if (!r) return null;
    d.game = r.state;
    return r.events;
  }
  // What one connection should receive now.
  snapshotFor(conn, events, online) {
    const d = this.d;
    const seat = conn.role === "player" ? this.seatOf(conn.pid) : -1;
    const seats = d.seats.map((s) => ({ name: s.name, bot: s.bot, online: s.bot || online.has(s.pid) }));
    const base = { seats, host: this.seatOf(d.host), you: seat, rules: d.rules };
    if (!d.game) return { t: "lobby", ...base };
    return { t: "game", ...base, view: viewFor(d.game, seat), events: eventsFor(events || [], seat) };
  }
};

// worker.js
var ALLOWED_ORIGINS = ["https://tuckermills.com", "https://www.tuckermills.com"];
var DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;
var ROOM_ID = /^[A-Za-z0-9_-]{10,64}$/;
var PID = /^[A-Za-z0-9_-]{8,64}$/;
var MAX_MESSAGE = 8192;
var MAX_PER_SECOND = 20;
var BOT_DELAY_MS = 900;
var IDLE_DELETE_MS = 14 * 24 * 3600 * 1e3;
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/room\/([^/]+)$/);
    if (!m) return new Response("Hearth & Highlands server", { status: 200 });
    const origin = request.headers.get("Origin");
    if (origin && !ALLOWED_ORIGINS.includes(origin) && !DEV_ORIGIN.test(origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    if (!ROOM_ID.test(m[1])) return new Response("Bad room id", { status: 400 });
    const role = url.searchParams.get("role");
    if (role !== "player" && role !== "board") return new Response("Bad role", { status: 400 });
    if (role === "player" && !PID.test(url.searchParams.get("pid") || "")) return new Response("Bad player id", { status: 400 });
    return env.TABLE.get(env.TABLE.idFromName(m[1])).fetch(request);
  }
};
var Table = class {
  static {
    __name(this, "Table");
  }
  constructor(state) {
    this.state = state;
    this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.core = null;
    this.recent = /* @__PURE__ */ new WeakMap();
  }
  async load() {
    if (!this.core) this.core = new RoomCore(await this.state.storage.get("room"));
    return this.core;
  }
  async save() {
    await this.state.storage.put("room", this.core.d);
  }
  conns() {
    return this.state.getWebSockets().map((ws) => ({ ws, ...ws.deserializeAttachment() || {} }));
  }
  broadcast(events) {
    const conns = this.conns();
    const online = new Set(conns.filter((c) => c.role === "player").map((c) => c.pid));
    for (const c of conns) this.send(c.ws, this.core.snapshotFor(c, events, online));
  }
  send(ws, obj) {
    try {
      ws.send(JSON.stringify(obj));
    } catch (e) {
    }
  }
  async schedule() {
    const delay = this.core.botsPending() ? BOT_DELAY_MS : IDLE_DELETE_MS;
    await this.state.storage.setAlarm(Date.now() + delay);
  }
  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get("role");
    const pid = role === "player" ? url.searchParams.get("pid") : "board-" + Math.random().toString(36).slice(2);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    await this.load();
    if (role === "player") {
      for (const c of this.conns()) {
        if (c.pid === pid) try {
          c.ws.close(4e3, "replaced");
        } catch (e) {
        }
      }
    }
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ pid, role });
    this.core.hello({ pid, role }, url.searchParams.get("name"));
    await this.save();
    this.broadcast([]);
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, message) {
    if (typeof message !== "string") return;
    if (message.length > MAX_MESSAGE) return ws.close(1009, "message too large");
    const now = Date.now();
    const stamps = (this.recent.get(ws) || []).filter((t) => now - t < 1e3);
    if (stamps.length >= MAX_PER_SECOND) return ws.close(1008, "rate limit");
    stamps.push(now);
    this.recent.set(ws, stamps);
    let msg;
    try {
      msg = JSON.parse(message);
    } catch (e) {
      return this.send(ws, { t: "error", msg: "Bad message" });
    }
    await this.load();
    const conn = ws.deserializeAttachment() || {};
    let res;
    try {
      res = this.core.message(conn, msg);
    } catch (e) {
      if (!(e instanceof RuleError)) console.error(e);
      return this.send(ws, { t: "error", msg: e instanceof RuleError ? e.message : "Server error", ref: msg.ref });
    }
    await this.save();
    this.broadcast(res.events);
    await this.schedule();
  }
  async alarm() {
    await this.load();
    if (this.core.botsPending()) {
      const events = this.core.botWork();
      if (events) {
        await this.save();
        this.broadcast(events);
      }
      await this.schedule();
      return;
    }
    if (Date.now() - this.core.d.active >= IDLE_DELETE_MS && !this.conns().length) {
      await this.state.storage.deleteAll();
      this.core = null;
      return;
    }
    await this.schedule();
  }
  async webSocketClose(ws) {
    try {
      ws.close();
    } catch (e) {
    }
    await this.load();
    const conns = this.conns().filter((c) => c.ws !== ws);
    const online = new Set(conns.filter((c) => c.role === "player").map((c) => c.pid));
    for (const c of conns) this.send(c.ws, this.core.snapshotFor(c, [], online));
  }
  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }
};

// ../../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-3ftjHB/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-3ftjHB/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  Table,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
