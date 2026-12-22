// Board layouts for Hearth & Highlands.
//
// "base" is the classic 19-land-hex island ringed by sea. The sea maps are drawn as
// rows of tokens in "odd-r" offset layout (odd rows sit half a hex to the right):
//   S = sea, H = land on the home island (setup happens here), O = outlying isle,
//   F = fog (hidden until someone sails or builds up to it), - = no hex.
// Any other letter is a region of its own, dealt from `regions[letter]` with numbers from
// `numbers[letter]`, and raised to `heights[letter]` levels (Volcanic Ruin's volcano).
// A digit after a letter (H3, O4, ...) is the fewest players that hex is there for:
// maps grow with the table. Two players get the smallest; four, the whole map.
// Terrain, numbers, harbours and the fog's stack are trimmed evenly to fit.
// Terrain and numbers are dealt at random from each region's pool.
// On flat fog maps with an island bonus, each patch of fog is one isle (h.isle): whoever
// finds which part of it, landing there pays the bonus once.

import { buildTopology, hexKey, NEIGHBORS } from "./hex.js";

export const PRODUCES = { pine: "timber", quarry: "limestone", glen: "chicken", rigs: "oats", crags: "stone" };
export const COMMODITY = { pine: "paper", glen: "feathers", crags: "silver" };

const STD_NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
// The fog's hidden stack, as in the standard fog-islands game (four players): 12 hexes
// (2 of them open sea) and 10 numbers for the land among them.
const FOG_STACK = { sea: 2, gold: 2, rigs: 2, quarry: 2, crags: 2, glen: 1, pine: 1 };
const FOG_NUMBERS = [3, 4, 5, 6, 8, 9, 10, 11, 11, 12];
const FOG_HOME_NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 12];
// For the bigger home islands (up to 26 hexes): the standard numbers and one more of most.
const BIG_HOME_NUMBERS = [2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12];
const STD_HARBORS = ["any", "any", "any", "any", "timber", "limestone", "chicken", "oats", "stone"];

export const SCENARIOS = {
  base: {
    id: "base", sea: false, vp: 10, harbors: 9,
    home: { pine: 4, glen: 4, rigs: 4, quarry: 3, crags: 3, moor: 1 },
    numbers: { H: STD_NUMBERS },
  },
  // Scotland in the east, Ulster's isles over a narrow channel to the west.
  ulster: {
    id: "ulster", sea: true, vp: 14, islandBonus: 2, harbors: 8,
    rows: [
      "S  S  S  S  S  S  S  S  S  S",
      "S  O4 O  S  S  S  H  H3 H4 S",
      "S  O3 O  S  S  H  H  H  H3 S",
      "S  S  S  S  S  H  H  H  H4 S",
      "S  O3 O  S  S  H  H  H  H  S",
      "S  O  O  O4 S  S  H  H3 H4 S",
      "S  S  S  S  S  S  S  S  S  S",
    ],
    home: { pine: 4, glen: 4, rigs: 4, quarry: 3, crags: 3 },
    outer: { gold: 2, pine: 1, glen: 2, rigs: 1, quarry: 1, crags: 2 },
    numbers: { H: STD_NUMBERS, O: [3, 4, 5, 6, 8, 9, 10, 11, 12] },
  },
  // The Highland mainland and a scatter of Hebridean isles.
  innsegall: {
    id: "innsegall", sea: true, vp: 14, islandBonus: 2, harbors: 8,
    rows: [
      "S  S  S  S  S  S  S  S  S  S  S",
      "S  O  S  S  O  O4 S  S  H  H4 S",
      "S  O  O4 S  S  S  S  H  H  H3 S",
      "S  S  S  S  O3 S  S  H  H  H4 S",
      "S  O  S  S  O  S  H  H  H  H  S",
      "S  O  O3 S  S  S  S  H  H  H3 S",
      "S  S  S  S  O  O4 S  S  H3 H4 S",
      "S  S  S  S  S  S  S  S  S  S  S",
    ],
    home: { pine: 4, glen: 4, rigs: 3, quarry: 3, crags: 3 },
    outer: { gold: 2, pine: 2, glen: 2, rigs: 2, quarry: 2, crags: 2 },
    numbers: { H: STD_NUMBERS.slice(0, 17), O: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 5, 9] },
  },
  // The haar (a cold sea fog) lies between two home islands: sail into it to find out
  // what's there. Laid out as the standard fog-islands game; 12 points, no island bonus.
  // Each home island is three rows deep, so most corners touch three hexes.
  // A row of open sea parts the fog from each home island: it's reached by ship, never by
  // road (a bold player can sail straight into it on their first turn: tests/fog-gap.js).
  haar: {
    id: "haar", sea: true, vp: 12, harbors: 9, robberOn12: true,
    rows: [
      "S  S  S  S  S  S  S  S  S  S",
      "S  S  H4 H  H  H3 S  S  S  S",
      "S  H  H  H  H  H4 S  S  S  S",
      "S  S  H3 H  H  H  S  S  S  S",
      "S  S  S  S  S  S  S  S  S  S",
      "S  S  F  F  F  F  F3 F  S  S",
      "S  S  F  F  F  F  F3 F  S  S",
      "S  S  S  S  S  S  S  S  S  S",
      "S  S  S  H  H  H  H3 S  S  S",
      "S  S  H  H  H  H  H4 S  S  S",
      "S  S  S  H3 H  H  H4 S  S  S",
      "S  S  S  S  S  S  S  S  S  S",
    ],
    home: { rigs: 5, quarry: 5, crags: 5, glen: 6, pine: 5 },
    fog: FOG_STACK,
    numbers: { H: BIG_HOME_NUMBERS, F: FOG_NUMBERS },
  },
  // The Minch in mist: one home shore in the east, fog over the western isles, open sea
  // between (the fog is reached by ship, never by road: tests/fog-gap.js).
  minch: {
    id: "minch", sea: true, vp: 12, harbors: 9, robberOn12: true,
    rows: [
      "S  S  S  S  S  S  S  S  S  S  S",
      "S  F3 F  S  F  S  S  H  H  H4 S",
      "S  F  F  F  S  S  H  H  H  H3 S",
      "S  S  F  S  S  S  H  H  H  H4 S",
      "S  F  F  S  F  S  S  H  H  H3 S",
      "S  F3 F  S  S  S  H  H3 H4 S  S",
      "S  S  S  S  S  S  S  S  S  S  S",
    ],
    home: { rigs: 3, quarry: 3, crags: 3, glen: 4, pine: 4 },
    fog: FOG_STACK,
    numbers: { H: FOG_HOME_NUMBERS, F: FOG_NUMBERS },
  },
  // Two crescent isles, mirror images, curl round an old volcano in the middle of the sea.
  // The volcano rises in steps: a wide base (one level up), a neck of three hexes (two) and
  // the summit, a gold burn in the crater (three). Three lava flows run down from the
  // crater across alternate sides of the summit: no road crosses them, so none can ring
  // the top, and three crofts still fit on its alternate corners. The first to build up
  // there holds the summit (4 VP). A full table of four plays to 19. The outer ring of the base lies in the
  // haar (the only fog on the map): found, it's the base's land, one level up, or now and
  // then open water. With King of the Hill (which this map needs), only Ladders climb from
  // one level to the next. Three hexes of open water part the crescents from the volcano.
  volcano: {
    id: "volcano", sea: true, vp: 13, vpFor: { 4: 19 }, islandBonus: 2, lava: true, harbors: 9, robberOn12: true, koth: true, needsKoth: true, // played only with King of the Hill
    rows: [
      "S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S",
      "S  S  S  S  H3 S  S  S  S  S  S  S  S  H3 S  S  S  S  S",
      "S  S  S  H4 H  S  S  S  F  F  F  S  S  S  H  H4 S  S  S",
      "S  S  H  H  S  S  S  F  V  N  F  S  S  S  H  H  S  S  S",
      "S  H  H  H  S  S  S  F  N  T  V  F  S  S  S  H  H  H  S",
      "S  S  H  H  S  S  S  F  V  N  F  S  S  S  H  H  S  S  S",
      "S  S  S  H4 H  S  S  S  F  F  F  S  S  S  H  H4 S  S  S",
      "S  S  S  S  H3 S  S  S  S  S  S  S  S  H3 S  S  S  S  S",
      "S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S",
    ],
    home: { pine: 6, glen: 6, rigs: 5, quarry: 5, crags: 4 },
    // Dealt top down, so the base's numbers keep their 6s and 8s off the summit's 6.
    regions: {
      T: { gold: 1 },                        // the summit
      N: { crags: 1, quarry: 1, gold: 1 },   // the neck
      V: { crags: 1, rigs: 1, pine: 1 },     // the base, where it shows above the haar
    },
    heights: { V: 1, N: 2, T: 3, F: 1 },     // (F: the hidden ring of the base, one up when found)
    fog: { sea: 3, crags: 2, rigs: 2, pine: 1, glen: 2, quarry: 1, gold: 1 }, // 12: three of them open water
    // Round the summit, nothing worse than a 4 or a 10 (the base and the haar's ring alike).
    numbers: { H: BIG_HOME_NUMBERS, V: [4, 9, 10], N: [4, 5, 10], T: [6], F: [4, 5, 5, 6, 8, 9, 9, 10, 10] },
  },
  // The Seven Hunters: one home island in the middle, and seven isles hidden in the haar in
  // a ring all round it, across a moat of open sea, so there's something to find whichever way you sail.
  // Each isle pays the island bonus.
  hunters: {
    id: "hunters", sea: true, vp: 15, islandBonus: 2, harbors: 9, robberOn12: true,
    rows: [
      "-  -  -  S  S  S  S  S  S  S  -  -  -",
      "-  -  S  S  F  F  S  S  F3 S  -  -  -",
      "-  -  S  S  S  F  F4 S  F  F  S  -  -",
      "-  S  F  S  S  S  S  S  F  S  S  -  -",
      "-  S  F  F  S  H4 H  H  S  S  S  S  -",
      "S  S  F3 S  H  H  H  H  S  S  F3 S  -",
      "S  S  S  S  H  H  H  H  H4 S  F  F  S",
      "S  S  F4 S  H  H  H  H  S  S  F  S  -",
      "-  S  F  F  S  H4 H  H  S  S  S  S  -",
      "-  S  F  S  S  S  S  S  F  S  S  -  -",
      "-  -  S  S  S  F  F3 S  F  F  S  -  -",
      "-  -  S  S  F  F  S  S  F4 S  -  -  -",
      "-  -  -  S  S  S  S  S  S  S  -  -  -",
    ],
    home: { pine: 4, glen: 4, rigs: 4, quarry: 4, crags: 3 },
    fog: { sea: 4, gold: 4, rigs: 4, quarry: 4, crags: 4, glen: 4, pine: 4 },
    numbers: {
      H: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 10, 11, 11, 12],
      F: [2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
    },
  },
  // Hy-Brasil: four home isles at the corners of the sea, and in the middle the phantom isle.
  // Its heart (a gold burn between two hexes of land) shows through the mist; the rest of it
  // is hidden, and four smaller patches of haar lie between the home isles. The whole phantom
  // isle, heart and mist, is one island for the bonus; each small patch is another.
  brasil: {
    id: "brasil", sea: true, vp: 15, islandBonus: 2, harbors: 9, robberOn12: true,
    rows: [
      "S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S",
      "S  S  S  S  S  S  S  F  F  S  S  S  S  S  S  S  S",
      "S  S  S  H  H  S  S  S  F4 S  S  S  H  H  S  S  S",
      "S  S  H  H  S  S  S  S  S  S  S  S  H  H  S  S  S",
      "S  S  S  H4 H  H  S  F3 F  F3 S  H  H  S  S  S  S",
      "S  S  S  S  S  S  F  F  F  F  S  S  S  S  S  S  S",
      "S  F3 F  S  S  S  F  B  G  B  F  S  S  S  F  F3 S",
      "S  S  S  S  S  S  F  F  F  F  S  S  S  S  S  S  S",
      "S  S  S  S  H  H  S  F3 F  F3 S  H  H  H4 S  S  S",
      "S  S  H  H  S  S  S  S  S  S  S  S  H  H  S  S  S",
      "S  S  S  H  H  S  S  S  F4 S  S  S  H  H  S  S  S",
      "S  S  S  S  S  S  S  F  F  S  S  S  S  S  S  S  S",
      "S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S  S",
    ],
    home: { pine: 6, glen: 6, rigs: 5, quarry: 5, crags: 4 },
    regions: { G: { gold: 1 }, B: { rigs: 1, crags: 1 } },
    fog: { sea: 4, gold: 3, rigs: 4, quarry: 4, crags: 4, glen: 4, pine: 3 },
    numbers: {
      H: BIG_HOME_NUMBERS, G: [9], B: [5, 10],
      F: [2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12],
    },
  },
  // Home in the east; a far western shore across the open ocean, rich in gold.
  westerocean: {
    id: "westerocean", sea: true, vp: 14, islandBonus: 2, harbors: 8,
    rows: [
      "S  S  S  S  S  S  S  S  S  S  S",
      "S  O4 O  S  S  S  S  S  H  H4 S",
      "S  O3 O  O  S  S  S  H  H  H3 S",
      "S  O  O  O  S  O4 S  H  H  H  S",
      "S  O3 O  O  S  S  S  H  H  H  S",
      "S  O4 O  S  S  S  S  H  H  H3 S",
      "S  S  S  S  S  S  S  H3 H4 H4 S",
      "S  S  S  S  S  S  S  S  S  S  S",
    ],
    home: { pine: 4, glen: 4, rigs: 3, quarry: 3, crags: 3 },
    outer: { gold: 3, pine: 2, glen: 2, rigs: 2, quarry: 2, crags: 2 },
    numbers: { H: STD_NUMBERS.slice(0, 17), O: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 4, 10, 6] },
  },
};

function expand(pool) {
  const out = [];
  for (const [k, n] of Object.entries(pool || {})) for (let i = 0; i < n; i++) out.push(k);
  return out;
}

function shuffleWith(rnd, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The classic island loses alternate corners for smaller tables: three for three
// players (16 land hexes), all six for two (13), keeping its shape even.
const CORNERS_3 = ["2,0", "-2,2", "0,-2"], CORNERS_2 = ["0,2", "-2,0", "2,-2"];
function cellsFor(sc, players = 4) {
  const cells = [];
  if (!sc.rows) {
    for (let q = -3; q <= 3; q++)
      for (let r = -3; r <= 3; r++) {
        const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        if (d > 3) continue;
        const k = q + "," + r;
        const gone = (players < 4 && CORNERS_3.includes(k)) || (players < 3 && CORNERS_2.includes(k));
        cells.push({ q, r, tok: d <= 2 && !gone ? "H" : "S" });
      }
    return cells;
  }
  sc.rows.forEach((line, row) => {
    line.trim().split(/\s+/).forEach((tok, col) => {
      if (tok === "-") return;
      const need = +tok.slice(1) || 2; // a hex for bigger tables turns to sea at smaller ones
      cells.push({ q: col - (row - (row & 1)) / 2, r: row, tok: players >= need ? tok[0] : "S" });
    });
  });
  return cells;
}

// A pool of kinds cut down to n, evenly: always from whichever kind there's most of.
function trimPool(pool, n) {
  const p = { ...(pool || {}) };
  let total = Object.values(p).reduce((a, b) => a + b, 0);
  while (total > n) {
    const k = Object.keys(p).filter((x) => x !== "moor").reduce((a, b) => (p[b] > p[a] ? b : a));
    p[k]--;
    total--;
  }
  return p;
}
// Numbers cut down to n, spread evenly across the range (the list is in order).
function trimNumbers(list, n) {
  if (n >= list.length) return list.slice();
  if (n <= 1) return list.slice(0, n);
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

// The fog's hidden stack, cut to the number of fog hexes on this table's map.
function fogStack(sc, n, rnd) {
  const terrain = shuffleWith(rnd, expand(trimPool(sc.fog, n)));
  const land = terrain.filter((t) => t !== "sea").length;
  return { terrain, numbers: shuffleWith(rnd, trimNumbers(sc.numbers.F.slice().sort((a, b) => a - b), land)), found: 0 };
}

// Deals a board for a scenario. rnd() returns a number in [0, 1).
export function generateBoard(sc, rnd, players = 4) {
  const cells = cellsFor(sc, players);
  const count = (tok) => cells.filter((c) => c.tok === tok).length;
  const pools = { H: shuffleWith(rnd, expand(trimPool(sc.home, count("H")))), O: shuffleWith(rnd, expand(trimPool(sc.outer, count("O")))) };
  const regions = Object.keys(sc.regions || {});
  for (const k of regions) pools[k] = shuffleWith(rnd, expand(trimPool(sc.regions[k], count(k))));
  const used = { H: 0, O: 0 };
  const hexes = cells.map(({ q, r, tok }) => {
    if (tok === "S") return { q, r, t: "sea" };
    if (tok === "F") return sc.heights && sc.heights.F ? { q, r, t: "fog", z: sc.heights.F } : { q, r, t: "fog" };
    const pool = pools[tok];
    used[tok] = used[tok] || 0;
    const h = { q, r, t: pool[used[tok]++ % pool.length], home: tok === "H" };
    if (regions.includes(tok)) h.region = tok;
    if (sc.heights && sc.heights[tok]) h.z = sc.heights[tok]; // raised: Volcanic Ruin's volcano
    return h;
  });
  const byKey = new Map(hexes.map((h) => [hexKey(h.q, h.r), h]));
  const nbrs = (h) => NEIGHBORS.map(([dq, dr]) => byKey.get(hexKey(h.q + dq, h.r + dr))).filter(Boolean);

  // Numbers, region by region, with no two red numbers (6 and 8) side by side.
  for (const region of ["H", "O", ...regions]) {
    const inRegion = (h) => (h.region ? h.region === region : region === "H" ? h.home : region === "O" && !h.home);
    const targets = hexes.filter((h) => h.t !== "sea" && h.t !== "moor" && h.t !== "fog" && inRegion(h));
    if (!targets.length) continue;
    const base = trimNumbers(sc.numbers[region].slice().sort((a, b) => a - b), targets.length);
    for (let tries = 0; tries < 500; tries++) {
      const nums = shuffleWith(rnd, targets.map((_, i) => base[i % base.length]));
      targets.forEach((h, i) => (h.n = nums[i]));
      const red = (h) => h.n === 6 || h.n === 8;
      if (!targets.some((h) => red(h) && nbrs(h).some((o) => o.t !== "sea" && red(o)))) break;
    }
  }

  // Islands: connected groups of land.
  let island = 0;
  for (const h of hexes) {
    if (h.t === "sea" || h.t === "fog" || h.island !== undefined) continue;
    const stack = [h];
    h.island = island;
    let home = false;
    while (stack.length) {
      const c = stack.pop();
      if (c.home) home = true;
      for (const o of nbrs(c)) if (o.t !== "sea" && o.t !== "fog" && o.island === undefined) { o.island = island; stack.push(o); }
    }
    for (const o of hexes) if (o.island === island) o.home = home;
    island++;
  }

  // Each patch of fog is one isle, or part of the land it hides the edges of.
  if (sc.islandBonus && !sc.heights) {
    let patch = 0;
    for (const h of hexes) {
      if (h.t !== "fog" || h.isle !== undefined) continue;
      const found = new Set([h]);
      for (const c of found) for (const o of nbrs(c)) if (o.t === "fog") found.add(o);
      const by = [...found].flatMap(nbrs).find((o) => o.island !== undefined);
      const isle = by ? by.island : "haar" + patch++;
      for (const o of found) o.isle = isle;
    }
  }

  // Harbours: evenly spaced round the home coast, never sharing a corner.
  const topo = buildTopology(hexes);
  const coast = [...topo.edges.values()].filter((e) => {
    const hs = e.hexes.map((k) => byKey.get(k));
    return hs.length === 2 && hs.some((h) => h.t === "sea") && hs.some((h) => h.t !== "sea" && h.home);
  });
  const land = hexes.filter((h) => h.t !== "sea" && h.home);
  const cx = land.reduce((a, h) => a + h.q + h.r / 2, 0) / land.length;
  const cy = land.reduce((a, h) => a + h.r, 0) / land.length;
  const angle = (e) => {
    const pts = e.hexes.map((k) => byKey.get(k)).filter((h) => h.t !== "sea");
    const h = pts[0];
    return Math.atan2(h.r - cy, h.q + h.r / 2 - cx);
  };
  coast.sort((a, b) => angle(a) - angle(b) || (a.id < b.id ? -1 : 1));
  const harborCount = Math.max(5, sc.harbors - (4 - players)); // one fewer harbour per missing player
  const kinds = shuffleWith(rnd, STD_HARBORS.slice()).slice(0, harborCount);
  // Keep all five specific harbours when there are fewer than nine.
  while (kinds.filter((k) => k !== "any").length < Math.min(5, harborCount)) {
    const missing = ["timber", "limestone", "chicken", "oats", "stone"].find((k) => !kinds.includes(k));
    kinds[kinds.indexOf("any")] = missing;
  }
  const harbors = [];
  const taken = new Set();
  const offset = Math.floor(rnd() * coast.length);
  for (let i = 0; i < harborCount; i++) {
    let idx = Math.floor((i * coast.length) / harborCount + offset);
    for (let step = 0; step < coast.length; step++, idx++) {
      const e = coast[idx % coast.length];
      if (e.v.some((v) => taken.has(v))) continue;
      e.v.forEach((v) => taken.add(v));
      harbors.push({ e: e.id, kind: kinds[i] });
      break;
    }
  }

  // Lava flows (Volcanic Ruin): across alternate sides of the summit.
  const summit = sc.lava && hexes.find((h) => h.z === 3);
  const lava = summit ? topo.hexEdges.get(hexKey(summit.q, summit.r)).filter((_, i) => i % 2 === 0) : null;
  const moor = hexes.find((h) => h.t === "moor");
  const twelve = sc.robberOn12 && hexes.find((h) => h.home && h.n === 12); // the raider starts on the 12
  const robberAt = moor || twelve;
  return {
    scenario: sc.id,
    hexes,
    harbors,
    robber: robberAt ? hexKey(robberAt.q, robberAt.r) : null,
    pirate: null,
    ...(lava ? { lava } : {}),
    // What the fog hides, dealt now and kept secret (viewFor shows only how much is left).
    fog: sc.fog ? fogStack(sc, count("F"), rnd) : null,
  };
}
