// A simple bot for Hearth & Highlands: plays legal moves, roughly sensibly, with lots
// of randomness. Used to fill empty seats and to fuzz-test the rules engine.
//
// botStep(state, player, rnd, turnSteps) lists candidate actions in a weighted random
// order and returns the first one the engine accepts: { action, state, events }.
// Rejected tries are reported to onReject (handy for spotting rule bugs).

import {
  apply, RuleError, legalSpots, piecesLeft, bankRate, topo, knightReach, freeTowerFor, vp, openEdge,
} from "./game.js";
import { RES, COMM, COST, TRACKS } from "./data.js";
import { hexKey } from "./hex.js";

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

function spotScore(s, v) {
  const T = topo(s);
  return T.vertices.get(v).hexes.reduce((a, k) => {
    const h = T.hexMap.get(k);
    return a + pips(h.n) + (h.t === "gold" ? 1 : 0);
  }, 0);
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
      const land = s.board.hexes.filter((h) => h.t !== "sea" && h.t !== "fog").map((h) => hexKey(h.q, h.r)).filter((k) => k !== s.board.robber);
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
      const n = Math.min(pd.n[p], sum(bank));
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
      return [...shuffle(rnd, out).slice(0, 4), { type: "skipFree" }];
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

function shuffle(rnd, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Weighted list of [weight, action] for the main part of a turn.
function mainCandidates(s, p, rnd, turnSteps) {
  const pl = s.players[p];
  const K = s.rules.knights, SEA = s.rules.sea;
  const c = [];
  const addAll = (w, list, max = 3) => shuffle(rnd, list).slice(0, max).forEach((a) => c.push([w, a]));
  const left = piecesLeft(s, p);

  if (K && pl.progress.length > 4) return [[100, { type: "discardProgress", card: pick(rnd, pl.progress) }]];
  for (const q of (s.turn.harbourTrade || [])) {
    const r = RES.filter((k) => pl.res[k] > 0);
    if (r.length) c.push([5, { type: "harbourOffer", to: q, res: pick(rnd, r) }]);
  }
  if (s.offer && s.offer.from === p) {
    // Take a plain yes, or a counter that doesn't ask more cards of us than it gives.
    for (const [q, r] of Object.entries(s.offer.resp)) {
      if (r === "yes" || (r !== "no" && sum(r.get) <= sum(r.give))) c.push([40, { type: "confirmTrade", with: +q }]); // someone answered: deal
    }
    c.push([1, { type: "cancelOffer" }]);
  }
  if (has(pl, COST.tower) && left.tower > 0) addAll(12, legalSpots(s, p, "tower").map((v) => ({ type: "build", what: "tower", at: v })));
  if (has(pl, COST.croft) && left.croft > 0) {
    const spots = legalSpots(s, p, "croft").sort((a, b) => spotScore(s, b) - spotScore(s, a));
    addAll(12, spots.slice(0, 3).map((v) => ({ type: "build", what: "croft", at: v })));
  }
  const wantRoads = left.croft > 0 && legalSpots(s, p, "croft").length < 2;
  if (has(pl, COST.road) && left.road > 0) addAll(wantRoads ? 6 : 2, legalSpots(s, p, "road").map((e) => ({ type: "build", what: "road", at: e })));
  if (SEA && has(pl, COST.ship) && left.ship > 0) addAll(wantRoads ? 6 : 2, legalSpots(s, p, "ship").map((e) => ({ type: "build", what: "ship", at: e })));
  if (SEA && !s.turn.shipMoved && rnd() < 0.3) {
    const ships = Object.keys(s.pieces.e).filter((e) => s.pieces.e[e].owner === p && s.pieces.e[e].kind === "ship");
    const targets = legalSpots(s, p, "ship");
    if (ships.length && targets.length) c.push([1, { type: "moveShip", from: pick(rnd, ships), to: pick(rnd, targets) }]);
  }
  if (!K && s.devDeck.length && has(pl, COST.dev)) c.push([4, { type: "buyDev" }]);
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
  // Bank trades toward something.
  for (const k of [...RES, ...(K ? COMM : [])]) {
    const rate = bankRate(s, p, k);
    const have = store(pl, k)[k];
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
      // Now and then, just ask for a card and let the others name their price.
      c.push([0.5, { type: "offer", give: {}, get: { [w]: 1 } }]);
    }
  }
  c.push([2 + turnSteps, { type: "endTurn" }]);
  return c;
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

function weightedOrder(rnd, list) {
  // Efraimidis-Spirakis: sort by rnd^(1/w), highest first.
  return list.map(([w, a]) => [Math.pow(rnd(), 1 / w), a]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
}

export function candidates(s, p, rnd, turnSteps = 0) {
  if (s.pending.length) return pendingActions(s, p, s.pending[0], rnd);
  if (s.setup) {
    if (s.setup.step === "croft") {
      const spots = legalSpots(s, p, "croft").sort((a, b) => spotScore(s, b) - spotScore(s, a));
      return shuffle(rnd, spots.slice(0, 4)).map((v) => ({ type: "build", what: "croft", at: v }));
    }
    const out = legalSpots(s, p, "road").map((e) => ({ type: "build", what: "road", at: e }));
    if (s.rules.sea) out.push(...legalSpots(s, p, "ship").map((e) => ({ type: "build", what: "ship", at: e })));
    return shuffle(rnd, out);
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

export function respondToOffer(s, p, rnd) {
  const o = s.offer;
  if (!o || o.from === p || o.resp[p] !== undefined) return null;
  const pl = s.players[p], no = { type: "respond", accept: false };
  const kinds = [...RES, ...(s.rules.knights ? COMM : [])];
  // A request ("what will you take for these?"): if we have them, name a fair price,
  // card for card, in things we'd like.
  if (!sum(o.give)) {
    if (!has(pl, o.get) || rnd() < 0.4) return no;
    const want = kinds.filter((k) => !o.get[k] && RES.includes(k));
    const get = {};
    for (let i = 0; i < sum(o.get); i++) { const k = pick(rnd, want); get[k] = (get[k] || 0) + 1; }
    return { type: "respond", counter: { give: o.get, get } };
  }
  // An offer with nothing asked ("what will you give for these?"): offer as many of our
  // own cards, of other kinds.
  if (!sum(o.get)) {
    if (rnd() < 0.4) return no;
    const spare = cardsOf(s, pl).filter((k) => !o.give[k]);
    if (spare.length < sum(o.give)) return no;
    const give = {};
    for (let i = 0; i < sum(o.give); i++) { const k = spare.splice(Math.floor(rnd() * spare.length), 1)[0]; give[k] = (give[k] || 0) + 1; }
    return { type: "respond", counter: { give, get: o.give } };
  }
  if (has(pl, o.get) && rnd() < 0.5) return { type: "respond", accept: true };
  return no;
}

export function botStep(s, p, rnd, turnSteps = 0, onReject) {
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
