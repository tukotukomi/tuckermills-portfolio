// The Hearth & Highlands game table: board, players, your hand, and every choice the
// rules can ask of you. Re-renders in full on every server snapshot or local click.
//
//   const table = createTable(root, { send, role });
//   table.update(snapshot);     // { t:"game", view, events, seats, you, host }

import { renderBoard, PLAYER_COLORS } from "./board.js";
import { t } from "./lang.js";
import { getTheme, setTheme } from "./theme.js";
import { ICONS } from "./icons.js";
import { hexKey } from "./engine/hex.js";
import { RES, COMM, COST, TRACKS, LIMITS } from "./engine/data.js";
import {
  legalSpots, piecesLeft, bankRate, knightReach, freeTowerFor, openEdge, waitingOn, topo, shipOk,
} from "./engine/game.js";

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const LOG_MAX = 40;

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

const cardName = (k) => t(RES.includes(k) ? "res." + k : "comm." + k);
function chips(bag) {
  return h("span", { class: "chips" }, Object.entries(bag || {}).filter(([, n]) => n > 0).map(([k, n]) =>
    h("span", { class: "chip c-" + k }, `${n} ${cardName(k)}`)));
}
function bagText(bag) {
  return Object.entries(bag || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${cardName(k)}`).join(", ");
}

// The 3D island (world.js) loads in the background; the flat board shows until then,
// and stays if the device can't draw WebGL.
let worldMod = null, worldFailed = false;
const worldReady = import("./world.js").then((m) => (worldMod = m)).catch((e) => {
  worldFailed = true;
  console.warn("3D board unavailable", e);
});

export function createTable(root, { send, role }) {
  let snap = null;
  let world = null;
  worldReady.then(() => draw());
  function board3d() {
    if (world || worldFailed || !worldMod) return world;
    try {
      world = worldMod.createWorld();
      window.__highlandsWorld = world; // for tests: world.targetsOnScreen()
    } catch (e) {
      worldFailed = true;
      console.warn("3D board unavailable", e);
    }
    return world;
  }
  let ui = { mode: null, panel: null, bag: {}, bag2: {}, zoom: 1, knight: null };
  const log = [];

  const act = (action) => {
    ui.mode = null;
    ui.panel = null;
    ui.bag = {};
    ui.bag2 = {};
    ui.knight = null;
    ui.bankGive = null;
    ui.sheet = null;
    send({ t: "act", action });
    draw();
  };
  const setUI = (patch) => {
    ui = { ...ui, ...patch };
    draw();
  };

  function names(view) {
    return view.players.map((p) => p.name);
  }

  // ---------- event log ----------
  function eventLine(e, view) {
    const n = (i) => (view.players[i] ? view.players[i].name : "?");
    switch (e.t) {
      case "roll": return t("ev.roll", { name: n(e.p), total: e.total });
      case "build": return t("ev.build", { name: n(e.p), what: t(e.what === "knight" ? "knight." + (e.level || 1) : "piece." + e.what).toLowerCase() });
      case "steal": return t("ev.steal", { name: n(e.p), from: n(e.from) }) + (e.card && e.card !== "resource" && e.card !== "commodity" ? ` (${cardName(e.card)})` : "");
      case "trade": return t("ev.trade", { name: n(e.p), with: n(e.with) }) + `: ${bagText(e.give)} → ${bagText(e.get)}`;
      case "bankTrade": return t("ev.bankTrade", { name: n(e.p) }) + `: ${bagText(e.give)} → ${bagText(e.get)}`;
      case "playDev": return t("ev.playDev", { name: n(e.p), card: t("dev." + e.card) });
      case "playProgress": return t("ev.playProgress", { name: n(e.p), card: t("pc." + e.card) });
      case "attack": return t("ev.attack", { s: e.strength, d: e.defense }) + (e.defender != null ? " · " + t("ev.defender", { name: n(e.defender) }) : "");
      case "cityLost": return t("ev.cityLost", { name: n(e.p) });
      case "metro": return t("ev.metro", { name: n(e.p), metro: t("metro." + e.track) });
      case "award": return e.to != null ? t("ev.award", { name: n(e.to), award: t("award." + e.award) }) : null;
      case "island": return t("ev.island", { name: n(e.p) });
      case "discard": return t("ev.discard", { name: n(e.p), n: e.n });
      case "improve": return t("ev.improve", { name: n(e.p), impr: t(`impr.${e.track}.${e.level}`) });
      case "win": return t("ev.win", { name: n(e.p) });
      default: return null;
    }
  }

  // ---------- board picking ----------
  function pick(kind, ids, onPick, label, extra = {}) {
    return { kind, ids: new Set(ids), onPick, label, ...extra };
  }

  // What the rules want from me right now (a board pick and/or panel content).
  function prompt(view, me) {
    const pd = view.pending[0];
    const myPending = pd && waitingOn(view).includes(me);
    if (myPending) return pendingPrompt(view, me, pd);
    if (view.setup && view.setup.order[view.setup.i] === me && !pd) {
      const st = view.setup;
      if (st.step === "croft") {
        const second = st.i >= view.players.length;
        return { mode: pick("vertex", legalSpots(view, me, "croft"), (v) => act({ type: "build", what: "croft", at: v }),
          t(view.rules.knights && second ? "p.setupTower" : "p.setupCroft")) };
      }
      const roads = legalSpots(view, me, "road").map((e) => ["road", e]);
      const ships = view.rules.sea ? legalSpots(view, me, "ship").map((e) => ["ship", e]) : [];
      const byEdge = new Map([...ships, ...roads].map(([w, e]) => [e, w]));
      return { mode: pick("edge", byEdge.keys(), (e) => act({ type: "build", what: byEdge.get(e), at: e }),
        t(view.rules.sea ? "p.setupRoad" : "p.setupRoadOnly")) };
    }
    return null;
  }

  function pendingPrompt(view, me, pd) {
    const pl = view.players[me];
    const others = (ids) => ids.map((i) => view.players[i].name).join(", ");
    switch (pd.type) {
      case "discard":
        return { panel: bagPicker({ title: t("p.discard", { n: pd.amounts[me] }), need: pd.amounts[me], from: pl, onDone: (bag) => act({ type: "discard", cards: bag }) }) };
      case "robber": {
        const land = view.board.hexes.filter((x) => x.t !== "sea").map((x) => hexKey(x.q, x.r)).filter((k) => k !== view.board.robber);
        const sea = pd.pirate ? view.board.hexes.filter((x) => x.t === "sea").map((x) => hexKey(x.q, x.r)).filter((k) => k !== view.board.pirate) : [];
        const seaSet = new Set(sea);
        return { mode: pick("hex", [...land, ...sea], (k) => act({ type: "moveRobber", hex: k, pirate: seaSet.has(k) }),
          t(pd.pirate ? "p.robberOrPirate" : "p.robber")) };
      }
      case "steal":
        return { panel: choice(t("p.steal"), pd.from.map((i) => [view.players[i].name, () => act({ type: "steal", victim: i })])) };
      case "gold": {
        const n = Math.min(pd.n[me], sum(view.bank.res));
        return { panel: bagPicker({ title: t("p.gold", { n }), need: n, kinds: RES, max: view.bank.res, onDone: (bag) => act({ type: "pickGold", pick: bag }) }) };
      }
      case "aqueduct": {
        const avail = RES.filter((r) => view.bank.res[r] > 0);
        return { panel: choice(t("p.aqueduct"), avail.length ? avail.map((r) => [cardName(r), () => act({ type: "aqueduct", res: r })]) : [[t("ok"), () => act({ type: "aqueduct", res: null })]]) };
      }
      case "freeRoads": {
        const left = piecesLeft(view, me);
        const roads = pd.only !== "ship" && left.road > 0 ? legalSpots(view, me, "road").filter((e) => e !== pd.removed) : [];
        const ships = pd.only !== "road" && left.ship > 0 ? legalSpots(view, me, "ship").filter((e) => e !== pd.removed) : [];
        const byEdge = new Map([...ships.map((e) => [e, "ship"]), ...roads.map((e) => [e, "road"])]);
        return {
          mode: pick("edge", byEdge.keys(), (e) => act({ type: "build", what: byEdge.get(e), at: e }), t("p.freeRoads", { n: pd.n })),
          panel: choice("", [[t("skip"), () => act({ type: "skipFree" })]]),
        };
      }
      case "cityLoss": {
        const towers = Object.keys(view.pieces.v).filter((v) => view.pieces.v[v].owner === me && view.pieces.v[v].kind === "tower" && !view.pieces.v[v].metro);
        return { mode: pick("vertex", towers, (v) => act({ type: "loseCity", v }), t("p.cityLoss")) };
      }
      case "defenderTie":
        return { panel: choice(t("p.defenderTie"), Object.keys(TRACKS).filter((k) => view.progressDecks[k] > 0)
          .map((k) => [t("track." + k), () => act({ type: "chooseDeck", track: k })]).concat(
            Object.values(view.progressDecks).some((n) => n > 0) ? [] : [[t("ok"), () => act({ type: "chooseDeck", track: null })]])) };
      case "progressDiscard":
        return { panel: choice(t("p.progressDiscard"), pl.progress.map((c) => [t("pc." + c), () => act({ type: "discardProgress", card: c })])) };
      case "metro":
        return { mode: pick("vertex", freeTowerFor(view, me), (v) => act({ type: "placeMetro", v }), t("p.metro", { name: t("metro." + pd.track) })) };
      case "displaced":
        return { mode: pick("vertex", pd.options, (v) => act({ type: "relocateKnight", v }), t("p.displaced")) };
      case "deserter":
        return { mode: pick("vertex", Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner === me), (v) => act({ type: "surrenderKnight", v }), t("p.deserter")) };
      case "deserterPlace":
        return {
          mode: pick("vertex", legalSpots(view, me, "knight"), (v) => act({ type: "placeDeserter", v }), t("p.deserterPlace", { name: t("knight." + pd.level) })),
          panel: choice("", [[t("skip"), () => act({ type: "placeDeserter", v: null })]]),
        };
      case "spy": {
        const cards = view.players[pd.target].progress;
        return { panel: choice(t("p.spy", { name: view.players[pd.target].name }),
          (Array.isArray(cards) ? cards : []).map((c) => [t("pc." + c), () => act({ type: "spyTake", card: c })]).concat([[t("skip"), () => act({ type: "spyTake", card: null })]])) };
      }
      case "masterMerchant": {
        const tgt = view.players[pd.target];
        return { panel: bagPicker({ title: t("p.masterMerchant", { n: pd.n, name: tgt.name }), need: pd.n, from: tgt, onDone: (bag) => act({ type: "takeCards", cards: bag }) }) };
      }
      case "giveCards": {
        const n = Math.min(pd.amounts[me], pl.cards);
        return { panel: bagPicker({ title: t("p.giveCards", { n, name: view.players[pd.to].name }), need: n, from: pl, onDone: (bag) => act({ type: "giveCards", cards: bag }) }) };
      }
      case "harbourGive":
        return { panel: choice(t("p.harbourGive", { name: view.players[pd.from].name, res: cardName(pd.res) }),
          COMM.filter((c) => pl.comm[c] > 0).map((c) => [cardName(c), () => act({ type: "giveCommodity", comm: c })])) };
      default:
        return { panel: h("p", {}, others(pd.who)) };
    }
  }

  // ---------- small panels ----------
  function choice(title, options) {
    return h("div", { class: "choice" }, title && h("p", { class: "ask" }, title),
      h("div", { class: "row" }, options.map(([label, fn, disabled]) => h("button", { onclick: fn, disabled }, label))));
  }

  // Pick `need` cards: from a player's hand (from) or freely among `kinds` (capped by max).
  function bagPicker({ title, need, from, kinds, max, onDone, key = "bag", submit }) {
    const bag = ui[key];
    const ks = kinds || [...RES, ...(snap.view.rules.knights ? COMM : [])];
    const limit = (k) => (from ? (RES.includes(k) ? from.res[k] : from.comm[k]) : max ? max[k] ?? 99 : 99);
    const total = sum(bag);
    return h("div", { class: "picker" }, title && h("p", { class: "ask" }, title),
      h("div", { class: "row" }, ks.filter((k) => limit(k) > 0 || bag[k]).map((k) =>
        h("div", { class: "counter c-" + k },
          h("span", {}, cardName(k)),
          h("button", { class: "small", "aria-label": "−", disabled: !bag[k], onclick: () => setUI({ [key]: { ...bag, [k]: bag[k] - 1 } }) }, "−"),
          h("b", {}, String(bag[k] || 0)),
          h("button", { class: "small", "aria-label": "+", disabled: (bag[k] || 0) >= limit(k) || (need != null && total >= need), onclick: () => setUI({ [key]: { ...bag, [k]: (bag[k] || 0) + 1 } }) }, "+"),
        ))),
      onDone && h("button", { class: "primary", disabled: need != null ? total !== need : total === 0, onclick: () => onDone(clean(bag)) }, submit || t("done")),
    );
  }
  const clean = (bag) => Object.fromEntries(Object.entries(bag).filter(([, n]) => n > 0));

  // ---------- my turn: actions ----------
  function canAfford(pl, cost) {
    return Object.entries(cost).every(([k, n]) => (RES.includes(k) ? pl.res[k] : pl.comm[k]) >= n);
  }

  function buildButtons(view, me) {
    const pl = view.players[me], left = piecesLeft(view, me);
    const opts = [["road", "edge"], ["croft", "vertex"], ["tower", "vertex"]];
    if (view.rules.sea) opts.splice(1, 0, ["ship", "edge"]);
    if (view.rules.knights) opts.push(["wall", "vertex"], ["knight", "vertex"]);
    return opts.map(([what, kind]) => {
      const spots = legalSpots(view, me, what);
      const piecesOk = what === "knight" ? Object.values(view.pieces.k).filter((k) => k.owner === me && k.level === 1).length < LIMITS.knightPerLevel : left[what] > 0;
      const ok = canAfford(pl, COST[what]) && spots.length && piecesOk;
      return h("button", { class: "build", disabled: !ok, onclick: () => setUI({ mode: pick(kind, spots, (at) => act({ type: "build", what, at }), t("piece." + what)) }) },
        h("span", {}, t("piece." + what)), chips(COST[what]));
    });
  }

  function improveButtons(view, me) {
    const pl = view.players[me];
    return Object.entries(TRACKS).map(([track, comm]) => {
      const lvl = pl.track[track];
      const cost = Math.max(0, lvl + 1 - (view.turn.crane ? 1 : 0));
      const ok = lvl < 5 && pl.comm[comm] >= cost && Object.values(view.pieces.v).some((b) => b.owner === me && b.kind === "tower");
      return h("button", { class: "build", disabled: !ok, onclick: () => act({ type: "improve", track }) },
        h("span", {}, lvl < 5 ? t(`impr.${track}.${lvl + 1}`) : t("track." + track) + " ✓"),
        lvl < 5 && chips({ [comm]: cost }));
    });
  }

  function knightPanel(view, me) {
    const v = ui.knight, k = view.pieces.k[v];
    if (!k) return null;
    const pl = view.players[me];
    const ready = k.active && k.actTurn !== view.turn.n;
    const reach = knightReach(view, me, v);
    const weaker = reach.enemies.filter((w) => view.pieces.k[w].level < k.level);
    const byRobber = view.robberActive && view.board.robber && topo(view).vertices.get(v).hexes.includes(view.board.robber);
    const promoOk = k.level < 3 && (k.level < 2 || pl.track.clan >= 3) && k.promTurn !== view.turn.n &&
      Object.values(view.pieces.k).filter((x) => x.owner === me && x.level === k.level + 1).length < LIMITS.knightPerLevel;
    return choice(t("knight." + k.level), [
      [t("activate"), () => act({ type: "activateKnight", v }), k.active || !canAfford(pl, COST.activate)],
      [t("promote"), () => act({ type: "promoteKnight", v }), !promoOk || !canAfford(pl, COST.promote)],
      [t("move"), () => setUI({ mode: pick("vertex", reach.empty, (to) => act({ type: "moveKnight", from: v, to }), t("move")) }), !ready || !reach.empty.length],
      [t("displace"), () => setUI({ mode: pick("vertex", weaker, (to) => act({ type: "displaceKnight", from: v, to }), t("displace")) }), !ready || !weaker.length],
      [t("chase"), () => act({ type: "chaseRobber", v }), !ready || !byRobber],
      [t("cancel"), () => setUI({ knight: null })],
    ]);
  }

  function shipMoveMode(view, me) {
    const T = topo(view);
    const mine = Object.keys(view.pieces.e).filter((e) => {
      const pc = view.pieces.e[e];
      if (pc.owner !== me || pc.kind !== "ship" || view.turn.builtShips.includes(e)) return false;
      return T.edges.get(e).v.some((v) => {
        const b = view.pieces.v[v];
        if (b && b.owner === me) return false;
        return !T.vertices.get(v).edges.some((x) => x !== e && view.pieces.e[x] && view.pieces.e[x].owner === me && view.pieces.e[x].kind === "ship");
      });
    });
    return pick("edge", mine, (from) => {
      const probe = structuredClone(view);
      delete probe.pieces.e[from];
      const targets = [...T.edges.keys()].filter((e) => e !== from && shipOk(probe, me, e));
      setUI({ mode: pick("edge", targets, (to) => act({ type: "moveShip", from, to }), t("moveShip")) });
    }, t("moveShip"));
  }

  function devCards(view, me) {
    const pl = view.players[me];
    if (view.rules.knights || !Array.isArray(pl.dev) || !pl.dev.length) return null;
    const isTurn = view.turn && view.turn.player === me && !view.pending.length;
    return h("div", { class: "cards" }, h("h3", {}, t("cards.dev")), h("div", { class: "row" }, pl.dev.map((d) => {
      const playable = isTurn && d.k !== "vp" && d.t < view.turn.n && !view.turn.devPlayed;
      return h("button", { class: "card-btn", title: t("devText." + d.k), disabled: !playable, onclick: () => playDev(view, d.k) },
        h("b", {}, t("dev." + d.k)), h("small", {}, t("devText." + d.k)));
    })));
  }

  function playDev(view, card) {
    if (card === "plenty") {
      setUI({ panel: () => bagPicker({ title: t("dev.plenty"), need: 2, kinds: RES, max: view.bank.res,
        onDone: (bag) => act({ type: "playDev", card, take: Object.entries(bag).flatMap(([k, n]) => Array(n).fill(k)) }) }) });
    } else if (card === "monopoly") {
      setUI({ panel: () => choice(t("p.pickRes"), RES.map((r) => [cardName(r), () => act({ type: "playDev", card, res: r })]).concat([[t("cancel"), () => setUI({ panel: null })]])) });
    } else act({ type: "playDev", card });
  }

  function progressCards(view, me) {
    const pl = view.players[me];
    if (!view.rules.knights || !Array.isArray(pl.progress)) return null;
    const myTurn = view.turn && view.turn.player === me && !view.pending.length;
    return h("div", { class: "cards" }, h("h3", {}, t("cards.progress") + ` (${pl.progress.length}/4)`), h("div", { class: "row" }, pl.progress.map((c) => {
      const timing = c === "chooseDice" ? !view.turn.rolled : view.turn.rolled;
      const over = pl.progress.length > 4 && myTurn && view.turn.rolled;
      return h("div", { class: "card-wrap" },
        h("button", { class: "card-btn", title: t("pcText." + c), disabled: !(myTurn && timing), onclick: () => playProgress(view, me, c) },
          h("b", {}, t("pc." + c)), h("small", {}, t("pcText." + c))),
        over && h("button", { class: "small", onclick: () => act({ type: "discardProgress", card: c }) }, t("decline")));
    })));
  }

  function playProgress(view, me, card) {
    const P = (extra) => act({ type: "playProgress", card, ...extra });
    const others = view.players.map((_, i) => i).filter((i) => i !== me);
    const playerChoice = (ids) => setUI({ panel: () => choice(t("p.pickPlayer"), ids.map((i) => [view.players[i].name, () => P({ target: i })]).concat([[t("cancel"), () => setUI({ panel: null })]])) });
    const T = topo(view);
    switch (card) {
      case "chooseDice":
        return setUI({ panel: () => h("div", { class: "picker" }, h("p", { class: "ask" }, t("p.pickDice")),
          ["red", "yellow"].map((d) => h("div", { class: "row dice-pick" }, h("span", { class: "die-label " + d }, ""),
            [1, 2, 3, 4, 5, 6].map((n) => h("button", { class: "small" + (ui.bag[d] === n ? " on" : ""), onclick: () => setUI({ bag: { ...ui.bag, [d]: n } }) }, String(n))))),
          h("button", { class: "primary", disabled: !(ui.bag.red && ui.bag.yellow), onclick: () => P({ red: ui.bag.red, yellow: ui.bag.yellow }) }, t("roll"))) });
      case "freeWall":
        return setUI({ mode: pick("vertex", legalSpots(view, me, "wall"), (v) => P({ v }), t("pc.freeWall")) });
      case "cheapTower":
        return setUI({ mode: pick("vertex", legalSpots(view, me, "tower"), (v) => P({ v }), t("pc.cheapTower")) });
      case "swapNumbers": {
        const ids = view.board.hexes.filter((x) => x.n && ![2, 12, 6, 8].includes(x.n)).map((x) => hexKey(x.q, x.r));
        const first = (a) => setUI({ mode: pick("hex", ids.filter((k) => k !== a), (b) => P({ a, b }), t("p.pickTwoHexes"), { picked: new Set([a]) }) });
        return setUI({ mode: pick("hex", ids, first, t("p.pickTwoHexes")) });
      }
      case "freePromotions": {
        const mine = Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner === me && view.pieces.k[v].level < 3);
        const chosen = new Set();
        const again = () => setUI({
          mode: pick("vertex", mine, (v) => {
            chosen.has(v) ? chosen.delete(v) : chosen.size < 2 && chosen.add(v);
            again();
          }, t("p.pickKnights"), { picked: chosen }),
          panel: () => choice("", [[t("done"), () => P({ knights: [...chosen] }), !chosen.size], [t("cancel"), () => setUI({ mode: null, panel: null })]]),
        });
        return again();
      }
      case "merchant": {
        const ids = view.board.hexes.filter((x) => ["pine", "moss", "glen", "rigs", "crags"].includes(x.t)).map((x) => hexKey(x.q, x.r))
          .filter((k) => T.hexVerts.get(k).some((v) => view.pieces.v[v] && view.pieces.v[v].owner === me));
        return setUI({ mode: pick("hex", ids, (hex) => P({ hex }), t("pc.merchant")) });
      }
      case "merchantFleet":
        return setUI({ panel: () => choice(t("p.pickKind"), [...RES, ...COMM].map((k) => [cardName(k), () => P({ kind: k })])) });
      case "resourceMonopoly":
        return setUI({ panel: () => choice(t("p.pickRes"), RES.map((k) => [cardName(k), () => P({ res: k })])) });
      case "commodityMonopoly":
        return setUI({ panel: () => choice(t("p.pickComm"), COMM.map((k) => [cardName(k), () => P({ comm: k })])) });
      case "masterMerchant":
        return playerChoice(others.filter((i) => view.players[i].vp > view.players[me].vp));
      case "deserter":
      case "spy":
        return playerChoice(others);
      case "removeRoad":
        return setUI({ mode: pick("edge", Object.keys(view.pieces.e).filter((e) => openEdge(view, e)), (e) => P({ e }), t("pc.removeRoad")) });
      case "intrigue": {
        const ids = Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner !== me &&
          T.vertices.get(v).edges.some((e) => view.pieces.e[e] && view.pieces.e[e].owner === me));
        return setUI({ mode: pick("vertex", ids, (v) => P({ v }), t("pc.intrigue")) });
      }
      default:
        return P({});
    }
  }

  function tradePanel(view, me) {
    const pl = view.players[me];
    const kinds = [...RES, ...(view.rules.knights ? COMM : [])];
    // Bank: pick what to give (shows the rate), then what to get.
    const give = ui.bankGive;
    const rate = give ? bankRate(view, me, give) : 0;
    const have = (k) => (RES.includes(k) ? pl.res[k] : pl.comm[k]);
    const bank = h("div", { class: "picker" }, h("p", { class: "ask" }, t("bank")),
      h("div", { class: "row" }, kinds.map((k) => h("button", { class: "small c-" + k + (give === k ? " on" : ""), disabled: have(k) < bankRate(view, me, k),
        onclick: () => setUI({ bankGive: k }) }, `${cardName(k)} ${t("rate", { n: bankRate(view, me, k) })}`))),
      give && h("div", { class: "row" }, h("span", {}, t("get") + ":"), kinds.filter((k) => k !== give && (RES.includes(k) ? view.bank.res[k] : view.bank.comm[k]) > 0).map((k) =>
        h("button", { class: "small c-" + k, onclick: () => act({ type: "bankTrade", give: { [give]: rate }, get: { [k]: 1 } }) }, cardName(k)))));
    // Players: build an offer.
    const o = view.offer;
    let players;
    if (o && o.from === me) {
      players = offerStatus(view, me);
    } else {
      players = h("div", { class: "picker" }, h("p", { class: "ask" }, t("players")),
        bagPicker({ title: t("give"), from: pl }),
        bagPicker({ title: t("get"), kinds, key: "bag2" }),
        h("button", { class: "primary", disabled: !sum(ui.bag) || !sum(ui.bag2), onclick: () => act({ type: "offer", give: clean(ui.bag), get: clean(ui.bag2) }) }, t("offer")));
    }
    return h("div", { class: "trade" }, bank, players);
  }

  function offerStatus(view, me) {
    const o = view.offer;
    return h("div", { class: "picker" }, h("p", { class: "ask" }, `${bagText(o.give)} → ${bagText(o.get)}`),
        h("ul", { class: "replies" }, view.players.map((p, i) => i === me ? null : h("li", {}, p.name + ": ",
          o.resp[i] === "yes" ? h("button", { class: "small primary", onclick: () => act({ type: "confirmTrade", with: i }) }, t("tradeWith", { name: p.name }))
            : o.resp[i] && o.resp[i] !== "no" ? h("button", { class: "small primary", onclick: () => act({ type: "confirmTrade", with: i }) },
              `${bagText(o.resp[i].give)} → ${bagText(o.resp[i].get)}`)
              : o.resp[i] === "no" ? t("declined") : "…"))),
        h("button", { class: "small", onclick: () => act({ type: "cancelOffer" }) }, t("withdraw")));
  }

  // Offers made to me by the player whose turn it is.
  function offerToMe(view, me) {
    const o = view.offer;
    if (!o || o.from === me || view.pending.length || me < 0) return null;
    const pl = view.players[me];
    const mine = o.resp[me];
    const can = Object.entries(o.get).every(([k, n]) => (RES.includes(k) ? pl.res[k] : pl.comm[k]) >= n);
    return h("div", { class: "offer-box" },
      h("p", {}, t("offerFrom", { name: view.players[o.from].name, give: bagText(o.give), get: bagText(o.get) })),
      mine ? h("p", { class: "hint" }, mine === "no" ? t("declined") : t("accepted"))
        : h("div", { class: "row" },
          h("button", { class: "primary", disabled: !can, onclick: () => act({ type: "respond", accept: true }) }, t("accept")),
          h("button", { onclick: () => act({ type: "respond", accept: false }) }, t("decline"))));
  }

  // ---------- heads-up display: everything lives on top of the island ----------
  const toasts = []; // recent happenings, shown for a few seconds
  const TOAST_MS = 5000;

  function playerStrip(view, s) {
    const cur = view.setup ? view.setup.order[view.setup.i] : view.turn ? view.turn.player : -1;
    return h("ul", { class: "pstrip" }, view.players.map((p, i) => h("li", {
      class: "pchip" + (i === cur ? " current" : "") + (i === s.you ? " me" : "") + (s.seats[i] && !s.seats[i].online ? " away" : ""),
      style: "--pc:" + PLAYER_COLORS[i],
      title: p.name,
    },
      h("span", { class: "pdot" }),
      h("span", { class: "pname" }, p.name),
      h("span", { class: "pvp", title: t("vp", { n: p.vp }) }, String(p.vp)),
      h("span", { class: "pcards", title: t("cards", { n: p.cards }) }, String(p.cards)),
      view.awards.road === i && h("span", { class: "paward", title: t("award.road") }, "🛤"),
      view.awards.army === i && h("span", { class: "paward", title: t("award.army") }, "⚔"),
      p.defender > 0 && h("span", { class: "paward", title: t("defender") }, "🛡" + (p.defender > 1 ? p.defender : "")),
    )));
  }

  function diceChips(view) {
    const d = view.turn && view.turn.dice;
    if (!d) return null;
    return h("div", { class: "dice", title: t("ev.roll", { name: view.players[view.turn.player].name, total: d.total }) },
      h("span", { class: "die red" }, String(d.red)), h("span", { class: "die yellow" }, String(d.yellow)),
      d.event && h("span", { class: "die event e-" + d.event, title: d.event === "ship" ? t("longships") : t("track." + d.event) }, d.event === "ship" ? "⛵" : t("track." + d.event).slice(0, 1)));
  }

  function longshipBar(view) {
    if (!view.barbarian) return null;
    const towers = Object.values(view.pieces.v).filter((b) => b.kind === "tower").length;
    const knights = Object.values(view.pieces.k).filter((k) => k.active).reduce((a, k) => a + k.level, 0);
    return h("div", { class: "longships", title: t("strength", { a: towers, b: knights }) },
      h("span", { class: "ls-label" }, "⛵"),
      h("span", { class: "track-bar" }, Array.from({ length: 7 }, (_, i) => h("i", { class: i < view.barbarian.pos ? "on" : "" }))),
      h("span", { class: "ls-str" }, h("b", {}, String(towers)), " 🏰 · ", h("b", {}, String(knights)), " ⚔"));
  }

  function handTiles(view, pl) {
    // An icon and a count; the name is spoken by screen readers and shown on hover.
    const tile = (k, n) => {
      const icon = h("span", { class: "ticon" });
      icon.innerHTML = ICONS[k];
      return h("div", { class: "tile c-" + k + (n ? "" : " empty"), title: cardName(k), role: "img", "aria-label": n + " " + cardName(k) }, icon, h("b", {}, String(n)));
    };
    return h("div", { class: "hand-tiles" },
      RES.map((r) => tile(r, pl.res[r])),
      view.rules.knights && COMM.map((c) => tile(c, pl.comm[c])));
  }

  function menuSheet(view, s) {
    const me = s.you, pl = me >= 0 ? view.players[me] : null;
    const theme = getTheme();
    return h("div", { class: "menu" },
      h("div", { class: "row", role: "group", "aria-label": t("theme") },
        h("span", {}, t("theme") + ":"),
        ["dark", "light"].map((name) => h("button", { class: "small" + (theme === name ? " on" : ""), "aria-pressed": String(theme === name),
          onclick: () => { setTheme(name); draw(); } }, t("theme." + name)))),
      h("p", { class: "hint" }, t("vpGoal", { n: view.rules.vpGoal })),
      pl && view.rules.knights && h("p", {}, Object.keys(TRACKS).map((tr) => t("track." + tr) + " " + pl.track[tr]).join(" · ")),
      h("h3", {}, t("log")),
      h("ol", { class: "log-list" }, log.slice().reverse().map((l) => h("li", {}, l))));
  }

  // Everything you can do on your own turn, in one sheet.
  function buildSheet(view, me) {
    const pl = view.players[me];
    const extra = [];
    if (!view.rules.knights) extra.push(h("button", { class: "build", disabled: !view.devDeck || !canAfford(pl, COST.dev), onclick: () => act({ type: "buyDev" }) }, h("span", {}, t("buyDev")), chips(COST.dev)));
    if (view.rules.knights && Object.values(view.pieces.k).some((k) => k.owner === me))
      extra.push(h("button", { onclick: () => setUI({ sheet: null, mode: pick("vertex", Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner === me), (v) => setUI({ mode: null, knight: v }), t("knightActions")) }) }, t("knightActions")));
    if (view.rules.sea && !view.turn.shipMoved) extra.push(h("button", { onclick: () => setUI({ sheet: null, mode: shipMoveMode(view, me) }) }, t("moveShip")));
    for (const q of view.turn.harbourTrade || []) {
      extra.push(h("button", { onclick: () => setUI({ sheet: null, panel: () => choice(t("pc.harbourTrade") + " · " + view.players[q].name,
        RES.filter((r) => pl.res[r] > 0).map((r) => [cardName(r), () => act({ type: "harbourOffer", to: q, res: r })])) }) }, t("pc.harbourTrade") + ": " + view.players[q].name));
    }
    return h("div", { class: "stack" },
      h("div", { class: "grid-btns" }, buildButtons(view, me)),
      view.rules.knights && h("div", { class: "grid-btns" }, improveButtons(view, me)),
      extra.length > 0 && h("div", { class: "row wrap" }, extra));
  }

  // ---------- the whole screen ----------
  function draw() {
    if (!snap) return;
    const s = snap, view = s.view, me = s.you;
    const isPlayer = role === "player" && me >= 0;
    const p = isPlayer ? prompt(view, me) : null;
    const mode = ui.mode || (p && p.mode) || null;
    const myTurn = isPlayer && !view.setup && view.turn && view.turn.player === me && !view.pending.length && view.winner === null;
    const pl = isPlayer ? view.players[me] : null;

    // Headline: what's happening.
    const waiting = waitingOn(view);
    let headline;
    if (view.winner !== null) headline = t("winner", { name: view.players[view.winner].name });
    else if (mode && mode.label) headline = mode.label;
    else if (myTurn && !view.turn.rolled) headline = t("you.roll");
    else if (myTurn) headline = t("you.turn");
    else headline = t("p.waitOthers", { names: waiting.map((i) => view.players[i].name).join(", ") });

    // The island fills the screen (the flat board stands in until 3D is ready).
    const w3 = board3d();
    if (w3) w3.update(view, mode);
    const stage = w3 ? h("div", { class: "stage" }, w3.el) : h("div", { class: "stage flat" },
      h("div", { class: "board-scroll" }, h("div", { class: "board-zoom", style: "width:" + ui.zoom * 100 + "%" }, renderBoard(view, { select: mode }))));

    // What slides up from the bottom: a question from the rules first, then whatever you opened.
    let sheet = null, sheetTitle = null, closable = true;
    if (!mode) {
      if (p && p.panel) { sheet = p.panel; closable = false; }
      else if (ui.panel) sheet = typeof ui.panel === "function" ? ui.panel() : ui.panel;
      else if (ui.knight && myTurn) sheet = knightPanel(view, me);
      else if (ui.sheet === "build" && myTurn && view.turn.rolled) { sheet = buildSheet(view, me); sheetTitle = t("build"); }
      else if (ui.sheet === "trade" && myTurn && view.turn.rolled) { sheet = tradePanel(view, me); sheetTitle = t("trade"); }
      else if (ui.sheet === "cards" && isPlayer) { sheet = h("div", { class: "stack" }, devCards(view, me), progressCards(view, me)) ; sheetTitle = view.rules.knights ? t("cards.progress") : t("cards.dev"); }
      else if (ui.sheet === "menu") { sheet = menuSheet(view, s); sheetTitle = t("log"); }
    } else if (p && p.panel && !ui.mode) {
      sheet = p.panel; // e.g. "Skip" under a free-road pick
      closable = false;
    }
    const closeSheet = () => setUI({ sheet: null, panel: null, knight: null, bag: {}, bag2: {}, bankGive: null });

    // Offers: yours waiting for replies, or someone's offer to you.
    const offerBits = [];
    if (myTurn && view.offer && view.offer.from === me && !(ui.sheet === "trade")) offerBits.push(offerStatus(view, me));
    const toMe = isPlayer ? offerToMe(view, me) : null;
    if (toMe) offerBits.push(toMe);

    // Dock buttons for your turn.
    let dockBtns = null;
    if (isPlayer && view.winner === null) {
      const cardCount = Array.isArray(pl.dev) ? pl.dev.length : Array.isArray(pl.progress) ? pl.progress.length : 0;
      const hasCards = view.rules.knights ? (pl.progress || []).length : (pl.dev || []).length;
      const tab = (key, label, extraCls = "", disabled = false) => h("button", {
        class: "dock-btn " + extraCls + (ui.sheet === key ? " on" : ""), disabled,
        onclick: () => setUI({ sheet: ui.sheet === key ? null : key, panel: null, knight: null, mode: null }),
      }, label);
      if (myTurn && !view.turn.rolled) {
        dockBtns = h("div", { class: "dock-btns" },
          hasCards ? tab("cards", t(view.rules.knights ? "cards.progress" : "cards.dev") + " " + cardCount) : null,
          h("button", { class: "dock-btn primary roll", onclick: () => act({ type: "roll" }) }, "🎲 " + t("roll")));
      } else if (myTurn) {
        dockBtns = h("div", { class: "dock-btns" },
          tab("build", "🔨 " + t("build")),
          tab("trade", "⚖ " + t("trade")),
          hasCards ? tab("cards", "🂠 " + cardCount) : null,
          h("button", { class: "dock-btn primary", onclick: () => act({ type: "endTurn" }) }, t("endTurn")));
      } else if (hasCards) {
        dockBtns = h("div", { class: "dock-btns" }, tab("cards", "🂠 " + cardCount));
      }
    }

    const nowMs = Date.now();
    const recent = toasts.filter((x) => nowMs - x.at < TOAST_MS).slice(-3);

    const hud = h("div", { class: "hud" },
      h("div", { class: "hud-top" },
        playerStrip(view, s),
        h("div", { class: "hud-top-right" },
          h("button", { class: "icon-btn", "aria-label": t("log"), title: t("log"), onclick: () => setUI({ sheet: ui.sheet === "menu" ? null : "menu", panel: null }) }, "☰"))),
      longshipBar(view),
      h("div", { class: "banner" + (myTurn || (mode && isPlayer) || (p && isPlayer) ? " mine" : "") },
        diceChips(view),
        h("span", {}, headline),
        ui.mode && h("button", { class: "small", onclick: () => setUI({ mode: null, knight: null }) }, t("cancel")),
        view.winner !== null && s.you === s.host && h("button", { class: "small primary", onclick: () => send({ t: "newGame" }) }, t("newGame"))),
      recent.length > 0 && h("ul", { class: "toasts", "aria-live": "polite" }, recent.map((x) =>
        h("li", { style: "animation-delay:" + -Math.round(nowMs - x.at) + "ms" }, x.text))),
      h("div", { class: "hud-bottom" },
        offerBits.length > 0 && h("div", { class: "offers" }, offerBits),
        sheet && h("section", { class: "sheet", role: "dialog", "aria-label": sheetTitle || headline },
          (sheetTitle || closable) && h("header", {}, h("h2", {}, sheetTitle || ""), closable && h("button", { class: "icon-btn", "aria-label": t("cancel"), onclick: closeSheet }, "✕")),
          h("div", { class: "sheet-body" }, sheet)),
        isPlayer && h("div", { class: "dock" }, handTiles(view, pl), dockBtns)),
    );

    root.replaceChildren(h("div", { class: "game" + (role === "board" ? " tv" : "") + (w3 ? "" : " no3d") }, stage, hud));
  }

  return {
    update(next) {
      const key = (v) => JSON.stringify([v.turn && v.turn.n, v.turn && v.turn.rolled, v.pending, v.setup, v.winner]);
      const changed = !snap || key(next.view) !== key(snap.view);
      snap = next;
      for (const e of next.events || []) {
        const line = eventLine(e, next.view);
        if (line) {
          log.push(line);
          toasts.push({ text: line, at: Date.now() });
        }
      }
      while (toasts.length > 6) toasts.shift();
      while (log.length > LOG_MAX) log.shift();
      // A new turn or a new question: drop any half-made choice.
      if (changed) ui = { ...ui, mode: null, panel: null, knight: null, sheet: null, bag: {}, bag2: {} };
      draw();
    },
  };
}
