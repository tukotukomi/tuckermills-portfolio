// The Hearth & Highlands game table: board, players, your hand, and every choice the
// rules can ask of you. Re-renders in full on every server snapshot or local click.
//
//   const table = createTable(root, { send, role });
//   table.update(snapshot);     // { t:"game", view, events, seats, you, host }

import { renderBoard, PLAYER_COLORS, setPlayerColors } from "./board.js";
import { t } from "./lang.js";
import { getTheme, setTheme } from "./theme.js";
import { iconFor, iconStyle, setIconStyle, ICON_STYLES } from "./icons.js";
import { CARD_ART } from "./cardart.js";
import { avatarById } from "./avatar-list.js";
import { fullscreenButton } from "./fullscreen.js";
import { hexKey, hexCorners } from "./engine/hex.js";
import { PRODUCES, COMMODITY } from "./engine/boards.js";
import { RES, COMM, COST, TRACKS, LIMITS, PROGRESS } from "./engine/data.js";
import {
  legalSpots, piecesLeft, bankRate, knightReach, freeTowerFor, openEdge, waitingOn, topo, shipOk, routeLength,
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
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

const cardName = (k) => t(RES.includes(k) ? "res." + k : "comm." + k);
// A card's icon; its name is the hover title and what screen readers say.
function ricon(k) {
  const el = h("span", { class: "ricon", role: "img", "aria-label": cardName(k), title: cardName(k) });
  el.innerHTML = iconFor(k);
  return el;
}
function chips(bag) {
  return h("span", { class: "chips" }, Object.entries(bag || {}).filter(([, n]) => n > 0).map(([k, n]) =>
    h("span", { class: "chip c-" + k, title: `${n} ${cardName(k)}` }, ricon(k), h("b", {}, String(n)))));
}
// A translated sentence with cards (or anything else) dropped in as nodes:
// tNodes("offerFrom", { name: "Ann", give: chips(...) }).
function tNodes(key, vars) {
  // Each value is swapped for a marker ("@@name@@") that no translation contains.
  const text = t(key, Object.fromEntries(Object.keys(vars).map((k) => [k, "@@" + k + "@@"])));
  return text.split(/@@(\w+)@@/).map((part, i) => (i % 2 ? vars[part] : part));
}
function bagText(bag) {
  return Object.entries(bag || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${cardName(k)}`).join(", ") || "?";
}
// Cards, or a "?" card where a side of an offer is left for the others to name.
function askChips(bag) {
  return sum(bag) ? chips(bag) : h("span", { class: "chips" }, h("span", { class: "chip ask-card", title: t("askCard") }, h("b", {}, "?")));
}

// The 3D island (world.js) loads in the background; the flat board shows until then,
// and stays if the device can't draw WebGL.
let worldMod = null, worldFailed = false;
const worldReady = import("./world.js").then((m) => (worldMod = m)).catch((e) => {
  worldFailed = true;
  console.warn("3D board unavailable", e);
});

// Character portraits for the player bar (portraits.js), drawn in the background.
let portraitMod = null;
const portraitsReady = import("./portraits.js").then((m) => (portraitMod = m)).catch(() => {});
const STRIP_KEY = "highlands.playersOpen";

export function createTable(root, { send, role, audio = null, onLeave = null, myName = () => "", code = null }) {
  let snap = null;
  let world = null;
  const fsBtn = fullscreenButton(); // one button, moved into each redraw (null where unsupported)
  worldReady.then(() => draw());
  portraitsReady.then(() => portraitMod && portraitMod.onPortraits(() => draw()));
  let stripOpen = localStorage.getItem(STRIP_KEY) === "1";
  const toggleStrip = () => {
    stripOpen = !stripOpen;
    localStorage.setItem(STRIP_KEY, stripOpen ? "1" : "0");
    draw();
  };
  // The big screen's camera (static, active or cinematic), kept on that device.
  const TV_CAMERA_KEY = "highlands.tvCamera", TV_CAMERAS = ["static", "active", "cinematic"];
  const tvCamera = () => { try { const m = localStorage.getItem(TV_CAMERA_KEY); return TV_CAMERAS.includes(m) ? m : "active"; } catch { return "active"; } };
  // Where each thing done happens, for the big screen's camera to go and look.
  function cameraFor(events) {
    if (!world || role !== "board") return;
    for (const e of events) {
      if (e.t === "build") world.cameraAction((String(e.at).includes("|") ? "e:" : "v:") + e.at);
      else if (e.t === "moveShip") world.cameraAction("e:" + e.to);
      else if (e.t === "moveKnight" || e.t === "displace") world.cameraAction("v:" + e.to);
      else if (e.t === "robber" || e.t === "pirate" || e.t === "discover") world.cameraAction("h:" + e.hex);
      else if (e.t === "turn") world.cameraPlayer(e.p);
    }
  }
  function board3d() {
    if (world || worldFailed || !worldMod) return world;
    try {
      world = worldMod.createWorld();
      window.__highlandsWorld = world; // for tests: world.targetsOnScreen()
      if (role === "board") world.setCameraMode(tvCamera()); // the big screen's own camera
    } catch (e) {
      worldFailed = true;
      console.warn("3D board unavailable", e);
    }
    return world;
  }
  // The island's canvas is put on the page once and stays there: every redraw swaps only what
  // floats over it. (Taking a canvas out of the page and back, even for an instant, makes an
  // iPhone forget the fingers on it: a swipe dies, and the lifted finger is never reported.)
  let stage3d = null;
  const stageFor = (w3) => stage3d || (stage3d = h("div", { class: "stage" }, w3.el));
  function mount(cls, stage, ...over) {
    const game = stage.parentNode;
    if (!game || game.parentNode !== root) return root.replaceChildren(h("div", { class: cls }, stage, ...over));
    game.className = cls;
    for (const n of [...root.childNodes]) if (n !== game) n.remove();
    for (const n of [...game.childNodes]) if (n !== stage) n.remove();
    game.append(...h("div", {}, ...over).childNodes);
  }
  let ui = { mode: null, panel: null, bag: {}, bag2: {}, zoom: 1, knight: null };
  let lastSheet = null, lastCard = null; // what was open at the last redraw (see draw)
  const log = [];

  const act = (action) => {
    ui.mode = null;
    ui.panel = null;
    ui.bag = {};
    ui.bag2 = {};
    ui.knight = null;
    ui.bankGive = null;
    ui.bankLots = 0;
    ui.bankGet = {};
    ui.cbag = {};
    ui.bankPile = {};
    ui.sheet = null;
    ui.confirm = null;
    ui.place = null;
    ui.target = null;
    send({ t: "act", action });
    draw();
  };
  const setUI = (patch) => {
    if ("mode" in patch && !("target" in patch)) patch = { ...patch, target: null }; // a new pick starts unmarked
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
      case "summit": return t("ev.summit", { name: n(e.p) });
      case "island": return t("ev.island", { name: n(e.p) });
      case "discover": return e.terrain === "sea" ? t("ev.discoverSea", { name: n(e.p) })
        : t("ev.discover", { name: n(e.p), terrain: t("terrain." + e.terrain), n: e.n }) + (e.got ? " · +1 " + cardName(e.got) : "");
      case "discard": return t("ev.discard", { name: n(e.p), n: e.n });
      case "gain": return t(e.levy ? "ev.levy" : "ev.gain", { name: n(e.p) }) + ": " + bagText(e.got);
      case "progressVP": return t("ev.progressVP", { name: n(e.p), card: t("pc." + e.card) });
      case "swapNumbers": return t("ev.swapNumbers", { name: n(e.p), a: e.nb, b: e.na });
      case "activateAll": return t("ev.activateAll", { name: n(e.p) });
      case "gift": return t("ev.gift", { name: n(e.p), to: n(e.to), n: e.n });
      case "tookCards": return t("ev.tookCards", { name: n(e.p), from: n(e.from), n: e.n });
      case "spy": return t(e.took ? "ev.spyTook" : "ev.spyLooked", { name: n(e.p), from: n(e.from) });
      case "deserted": return t("ev.deserted", { name: n(e.p), to: n(e.to) });
      case "roadRemoved": return t("ev.roadRemoved", { name: n(e.p), owner: n(e.owner) });
      case "displace": return t("ev.displace", { name: n(e.p), victim: n(e.victim) });
      case "knightLost": return t("ev.knightLost", { name: n(e.p) });
      case "harbourVoid": return t("ev.harbourVoid", { name: n(e.to) });
      case "improve": return t("ev.improve", { name: n(e.p), impr: t(`impr.${e.track}.${e.level}`) });
      case "win": return t("ev.win", { name: n(e.p) });
      default: return null;
    }
  }

  // ---------- board picking ----------
  function pick(kind, ids, onPick, label, extra = {}) {
    return { kind, ids: new Set(ids), onPick, label, ...extra };
  }
  // A pick that does something for good (send Gloom, move a ward, take a tower...): like
  // building, the first tap only marks the spot (with a see-through Gloom or Kraken where
  // she'd go, via ghost), and the button in the sheet, or a second tap there, does it.
  function surePick(kind, ids, onDo, label, extra = {}) {
    return pick(kind, ids, (id) => {
      if (ui.target === id) return onDo(id);
      if (world && kind !== "hex") world.focusSpot((kind === "vertex" ? "v:" : "e:") + id);
      setUI({ target: id });
    }, label, { ...extra, sure: { onDo, base: extra.picked || null, ghost: extra.ghost || null, button: extra.button || (() => label) } });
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
        const tower = view.rules.knights && second; // the second placement is a tower with the knights rules
        return { mode: placePick("vertex", legalSpots(view, me, "croft"), (v) => [{ what: "croft", at: v, ghost: tower ? "tower" : "croft" }],
          t(tower ? "p.setupTower" : "p.setupCroft"), true) };
      }
      return { mode: edgePlacePick(view, me, legalSpots(view, me, "road"), view.rules.sea ? legalSpots(view, me, "ship") : [],
        t(view.rules.sea ? "p.setupRoad" : "p.setupRoadOnly"), true) };
    }
    return null;
  }

  // Picking a spot for a new piece: the tap opens "Build here?" with a ghost of the
  // piece, and only the button builds it (no accidental placements).
  function placePick(kind, ids, optionsFor, label, free = false) {
    return pick(kind, ids, (id) => {
      if (world) world.focusSpot(kind === "mixed" ? id : (kind === "vertex" ? "v:" : "e:") + id); // (mixed: ids carry v: or e:)
      setUI({ place: { id, options: optionsFor(id), free } });
    }, label, { buildPick: true });
  }
  // Roads and birlinns: a coast edge can take either, so both are offered there.
  function edgePlacePick(view, me, roads, ships, label, free = false) {
    const rs = new Set(roads), ss = new Set(ships);
    return placePick("edge", [...new Set([...roads, ...ships])], (e) =>
      [rs.has(e) && { what: "road", at: e }, ss.has(e) && { what: "ship", at: e }].filter(Boolean), label, free);
  }

  function pendingPrompt(view, me, pd) {
    const pl = view.players[me];
    const others = (ids) => ids.map((i) => view.players[i].name).join(", ");
    switch (pd.type) {
      case "discard":
        return { panel: bagPicker({ title: t("p.discard", { n: pd.amounts[me] }), need: pd.amounts[me], from: pl, onDone: (bag) => act({ type: "discard", cards: bag }) }) };
      case "robber": {
        const land = view.board.hexes.filter((x) => x.t !== "sea" && x.t !== "fog").map((x) => hexKey(x.q, x.r)).filter((k) => k !== view.board.robber);
        const sea = pd.pirate ? view.board.hexes.filter((x) => x.t === "sea").map((x) => hexKey(x.q, x.r)).filter((k) => k !== view.board.pirate) : [];
        const seaSet = new Set(sea);
        return { mode: surePick("hex", [...land, ...sea], (k) => act({ type: "moveRobber", hex: k, pirate: seaSet.has(k) }),
          t(pd.pirate ? "p.robberOrPirate" : "p.robber"), {
            ghost: (k) => ({ what: seaSet.has(k) ? "pirate" : "gloom", at: k }),
            button: (k) => t(seaSet.has(k) ? "sure.pirate" : "sure.robber"),
          }) };
      }
      case "steal":
        return { panel: choice(t("p.steal"), pd.from.map((i) => [view.players[i].name, () => act({ type: "steal", victim: i })])) };
      case "gold": {
        const n = Math.min(pd.n[me], sum(view.bank.res));
        return { panel: bagPicker({ title: t("p.gold", { n }), need: n, kinds: RES, max: view.bank.res, onDone: (bag) => act({ type: "pickGold", pick: bag }) }) };
      }
      case "aqueduct": {
        const avail = RES.filter((r) => view.bank.res[r] > 0);
        return { panel: choice(t("p.aqueduct"), avail.length ? avail.map((r) => [ricon(r), () => act({ type: "aqueduct", res: r })]) : [[t("ok"), () => act({ type: "aqueduct", res: null })]]) };
      }
      case "freeRoads": {
        const left = piecesLeft(view, me);
        const roads = pd.only !== "ship" && left.road > 0 ? legalSpots(view, me, "road").filter((e) => e !== pd.removed) : [];
        const ships = pd.only !== "road" && left.ship > 0 ? legalSpots(view, me, "ship").filter((e) => e !== pd.removed) : [];
        return {
          mode: edgePlacePick(view, me, roads, ships, t("p.freeRoads", { n: pd.n }), true),
          panel: choice("", [[t("skip"), () => act({ type: "skipFree" })]]),
        };
      }
      case "cityLoss": {
        const towers = Object.keys(view.pieces.v).filter((v) => view.pieces.v[v].owner === me && view.pieces.v[v].kind === "tower" && !view.pieces.v[v].metro);
        return { mode: surePick("vertex", towers, (v) => act({ type: "loseCity", v }), t("p.cityLoss")) };
      }
      case "defenderTie":
        return { panel: choice(t("p.defenderTie"), Object.keys(TRACKS).filter((k) => view.progressDecks[k] > 0)
          .map((k) => [t("track." + k), () => act({ type: "chooseDeck", track: k })]).concat(
            Object.values(view.progressDecks).some((n) => n > 0) ? [] : [[t("ok"), () => act({ type: "chooseDeck", track: null })]])) };
      case "progressDiscard":
        return { panel: choice(t("p.progressDiscard"), pl.progress.map((c) => [t("pc." + c), () => act({ type: "discardProgress", card: c })])) };
      case "metro":
        return { mode: surePick("vertex", freeTowerFor(view, me), (v) => act({ type: "placeMetro", v }), t("p.metro", { name: t("metro." + pd.track) })) };
      case "displaced":
        return { mode: surePick("vertex", pd.options, (v) => act({ type: "relocateKnight", v }), t("p.displaced")) };
      case "deserter":
        return { mode: surePick("vertex", Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner === me), (v) => act({ type: "surrenderKnight", v }), t("p.deserter")) };
      case "deserterPlace":
        return {
          mode: surePick("vertex", legalSpots(view, me, "knight"), (v) => act({ type: "placeDeserter", v }), t("p.deserterPlace", { name: t("knight." + pd.level) })),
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
        return { panel: choice(tNodes("p.harbourGive", { name: view.players[pd.from].name, res: ricon(pd.res) }),
          COMM.filter((c) => pl.comm[c] > 0).map((c) => [ricon(c), () => act({ type: "giveCommodity", comm: c })])) };
      default:
        return { panel: h("p", {}, others(pd.who)) };
    }
  }

  // ---------- small panels ----------
  function choice(title, options) {
    return h("div", { class: "choice" }, title && (Array.isArray(title) ? title.length > 0 : true) && h("p", { class: "ask" }, title),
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
          ricon(k),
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
    if (view.rules.koth) opts.splice(1, 0, ["ladder", "mixed"]); // King of the Hill: up the heights (edges) and up the cliffs (corners)
    if (view.rules.knights) opts.push(["wall", "vertex"], ["knight", "vertex"]);
    return opts.map(([what, kind]) => {
      let spots = legalSpots(view, me, what);
      if (kind === "mixed") spots = spots.map((x) => (x.includes("|") ? "e:" : "v:") + x); // a Ladder: up a slope (edge) or a cliff (corner)
      const piecesOk = what === "knight" ? Object.values(view.pieces.k).filter((k) => k.owner === me && k.level === 1).length < LIMITS.knightPerLevel : left[what] > 0;
      const ok = canAfford(pl, COST[what]) && spots.length && piecesOk;
      return h("button", { class: "build row-btn", disabled: !ok, onclick: () => setUI({ sheet: null, mode: placePick(kind, spots, (at) => [{ what, at: kind === "mixed" ? at.slice(2) : at }], t("piece." + what)) }) },
        h("span", { class: "rb-name" }, t("piece." + what)), h("span", { class: "rb-cost" }, chips(COST[what])));
    });
  }

  // The quick reference ("?"): everything you can build in these rules and what it costs,
  // and what it gives; open at any time, whoever's turn it is.
  function helpCard(view) {
    const R = view.rules, row = (name, cost, note) => h("li", {}, h("span", { class: "hc-name" }, name), h("span", { class: "hc-cost" }, chips(cost)), note && h("small", {}, note));
    const pieces = [
      row(t("piece.road"), COST.road, t("help.road")),
      R.sea && row(t("piece.ship"), COST.ship, t("help.ship")),
      R.koth && row(t("piece.ladder"), COST.ladder, t("help.ladder")),
      row(t("piece.croft"), COST.croft, t("help.croft")),
      row(t("piece.tower"), COST.tower, t("help.tower")),
      !R.knights && row(t("buyDev"), COST.dev, t("help.dev")),
      R.knights && row(t("piece.wall"), COST.wall, t("help.wall")),
      R.knights && row(t("knight.1"), COST.knight, t("help.knight")),
      R.knights && row(t("promote"), COST.promote, t("help.promote")),
      R.knights && row(t("activate"), COST.activate, t("help.activate")),
    ];
    return h("div", { class: "help-card" },
      h("ul", { class: "hc-list" }, pieces),
      R.knights && h("h3", {}, t("towerUpgrades")),
      R.knights && h("p", { class: "hint" }, t("help.upgrades")),
      R.knights && h("ul", { class: "hc-list" }, Object.entries(TRACKS).map(([tr, comm]) =>
        row(t("track." + tr), { [comm]: 1 }, t("impr." + tr + ".1") + " → " + t("impr." + tr + ".5") + " · " + t("help.levelCost")))),
      h("p", { class: "hint" }, t("vpGoal", { n: R.vpGoal })));
  }
  function improveButtons(view, me) {
    const pl = view.players[me];
    return Object.entries(TRACKS).map(([track, comm]) => {
      const lvl = pl.track[track];
      const cost = Math.max(0, lvl + 1 - (view.turn.crane ? 1 : 0));
      const ok = lvl < 5 && pl.comm[comm] >= cost && Object.values(view.pieces.v).some((b) => b.owner === me && b.kind === "tower");
      // Its commodity, the next improvement and the track's five steps (filled to its level).
      return h("button", { class: "build row-btn upgrade", disabled: !ok, onclick: () => act({ type: "improve", track }),
        title: t("track." + track) + " " + lvl + "/5" },
        h("span", { class: "rb-name" }, ricon(comm), lvl < 5 ? t(`impr.${track}.${lvl + 1}`) : t("track." + track) + " ✓"),
        h("span", { class: "rb-steps", "aria-hidden": "true" }, Array.from({ length: 5 }, (_, i) => h("i", { class: i < lvl ? "on" : "" }))),
        h("span", { class: "rb-cost" }, lvl < 5 && (cost ? chips({ [comm]: cost }) : h("small", { class: "free" }, t("free")))));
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
      [t("move"), () => setUI({ mode: surePick("vertex", reach.empty, (to) => act({ type: "moveKnight", from: v, to }), t("move"), { ghost: (to) => ({ what: "knight", at: to, owner: me, level: k.level }) }) }), !ready || !reach.empty.length],
      [t("displace"), () => setUI({ mode: surePick("vertex", weaker, (to) => act({ type: "displaceKnight", from: v, to }), t("displace")) }), !ready || !weaker.length],
      [t("chase"), () => act({ type: "chaseRobber", v }), !ready || !byRobber],
      [t("cancel"), () => setUI({ knight: null })],
    ]);
  }

  // Your birlinns at the open end of a line (the only ones that may sail this turn).
  function movableShips(view, me) {
    const T = topo(view);
    if (!view.rules.sea || view.turn.shipMoved) return [];
    return Object.keys(view.pieces.e).filter((e) => {
      const pc = view.pieces.e[e];
      if (pc.owner !== me || pc.kind !== "ship" || view.turn.builtShips.includes(e)) return false;
      const L = view.pieces.l || {};
      if (L[e] || e.split("|").some((v) => L[v] && L[v].owner === me)) return false; // a Ladder holds it to the cliff
      if (view.board.pirate && T.edges.get(e).hexes.includes(view.board.pirate)) return false;
      return T.edges.get(e).v.some((v) => {
        const b = view.pieces.v[v];
        if (b && b.owner === me) return false;
        return !T.vertices.get(v).edges.some((x) => x !== e && view.pieces.e[x] && view.pieces.e[x].owner === me && view.pieces.e[x].kind === "ship");
      });
    });
  }
  function sailFrom(view, me, from) {
    const T = topo(view);
    const probe = structuredClone(view);
    delete probe.pieces.e[from];
    const targets = [...T.edges.keys()].filter((e) => e !== from && shipOk(probe, me, e));
    setUI({ confirm: null, mode: surePick("edge", targets, (to) => act({ type: "moveShip", from, to }), t("moveShip"), { ghost: (to) => ({ what: "ship", at: to, owner: me }) }) });
  }
  function shipMoveMode(view, me) {
    return pick("edge", movableShips(view, me), (from) => sailFrom(view, me, from), t("moveShip"));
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
      setUI({ panel: () => choice(t("p.pickRes"), RES.map((r) => [ricon(r), () => act({ type: "playDev", card, res: r })]).concat([[t("cancel"), () => setUI({ panel: null })]])) });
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

  // Smithy: can these wards all go up a level (each by the rules for promoting)? The order to
  // do it in, highest first (a totem going up leaves room for a torch), or null if they can't.
  function smithyOrder(view, me, vs) {
    const n = [0, 0, 0, 0];
    for (const k of Object.values(view.pieces.k)) if (k.owner === me) n[k.level]++;
    const order = [...vs].sort((a, b) => view.pieces.k[b].level - view.pieces.k[a].level);
    for (const v of order) {
      const k = view.pieces.k[v];
      if (k.level > 2 || (k.level === 2 && view.players[me].track.clan < 3) || k.promTurn === view.turn.n || n[k.level + 1] >= LIMITS.knightPerLevel) return null;
      n[k.level]--;
      n[k.level + 1]++;
    }
    return order;
  }
  // The wards worth a tap: those chosen, and any that could go up alone or beside one of them.
  function smithyPicks(view, me, chosen) {
    const mine = Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner === me);
    return mine.filter((v) => chosen.includes(v) || smithyOrder(view, me, [v]) || chosen.some((c) => smithyOrder(view, me, [c, v])));
  }
  // A tap on a ward: choose it or let it go. With two chosen already, it takes one's place.
  function smithyToggle(view, me, chosen, v) {
    const rest = chosen.filter((c) => c !== v);
    const tries = chosen.includes(v) ? [rest] : [...(chosen.length < 2 ? [[...rest, v]] : []), ...rest.map((c) => [c, v]).reverse(), [v]];
    for (const x of tries) { const o = smithyOrder(view, me, x); if (o) return o; }
    return [];
  }

  function playProgress(view, me, card) {
    const P = (extra) => act({ type: "playProgress", card, ...extra });
    const others = view.players.map((_, i) => i).filter((i) => i !== me);
    const cancel = [t("cancel"), () => setUI({ panel: null })];
    // Nothing to play it on yet: say why, and keep the card.
    const cannot = (why) => setUI({ mode: null, panel: () => choice(t("pc." + card) + ": " + t(why), [[t("ok"), () => setUI({ panel: null })]]) });
    // Players it could be played on; with none, say why.
    const playerChoice = (ids, why) => (ids.length ? setUI({ panel: () => choice(t("p.pickPlayer"), ids.map((i) => [view.players[i].name, () => P({ target: i })]).concat([cancel])) }) : cannot(why));
    // A board pick, unless there's nowhere to pick.
    const pickOr = (why, kind, ids, ...rest) => (ids.length ? setUI({ mode: surePick(kind, ids, ...rest) }) : cannot(why));
    const T = topo(view);
    const myVP = view.players[me].vp;
    const wards = (i) => Object.values(view.pieces.k).filter((k) => k.owner === i);
    const besideMine = (terrain) => view.board.hexes.some((x) => x.t === terrain &&
      T.hexVerts.get(hexKey(x.q, x.r)).some((v) => view.pieces.v[v] && view.pieces.v[v].owner === me));
    const pl = view.players[me];
    switch (card) {
      case "chooseDice":
        return setUI({ panel: () => h("div", { class: "picker" }, h("p", { class: "ask" }, t("p.pickDice")),
          ["red", "yellow"].map((d) => h("div", { class: "row dice-pick" }, h("span", { class: "die-label " + d }, ""),
            [1, 2, 3, 4, 5, 6].map((n) => h("button", { class: "small" + (ui.bag[d] === n ? " on" : ""), onclick: () => setUI({ bag: { ...ui.bag, [d]: n } }) }, String(n))))),
          h("button", { class: "primary", disabled: !(ui.bag.red && ui.bag.yellow), onclick: () => P({ red: ui.bag.red, yellow: ui.bag.yellow }) }, t("roll"))) });
      case "freeWall":
        return pickOr("why.noWallSpot", "vertex", legalSpots(view, me, "wall"), (v) => P({ v }), t("pc.freeWall"), { ghost: (v) => ({ what: "wall", at: v, owner: me }) });
      case "cheapTower":
        if (!canAfford(pl, { stone: 2, oats: 1 })) return cannot("why.cheapTowerCost");
        return pickOr("why.noTowerSpot", "vertex", legalSpots(view, me, "tower"), (v) => P({ v }), t("pc.cheapTower"), { ghost: (v) => ({ what: "tower", at: v, owner: me }) });
      case "cheapImprovement":
        if (!Object.values(view.pieces.v).some((b) => b.owner === me && b.kind === "tower")) return cannot("why.noTower");
        P({});
        return setUI({ sheet: "build" }); // the discount shows on the upgrades
      case "oatsBonus":
        return besideMine("rigs") ? P({}) : cannot("why.noRigs");
      case "stoneBonus":
        return besideMine("crags") ? P({}) : cannot("why.noCrags");
      case "harbourTrade":
        if (!RES.some((r) => pl.res[r] > 0)) return cannot("why.noResource");
        P({});
        return setUI({ sheet: "trade", tradeTab: "players" }); // the barters wait at the top of the trade sheet
      case "swapNumbers": {
        const ids = view.board.hexes.filter((x) => x.n && ![2, 12, 6, 8].includes(x.n)).map((x) => hexKey(x.q, x.r));
        const first = (a) => setUI({ mode: surePick("hex", ids.filter((k) => k !== a), (b) => P({ a, b }), t("p.pickTwoHexes"), { picked: new Set([a]) }) });
        return setUI({ mode: pick("hex", ids, first, t("p.pickTwoHexes")) });
      }
      case "freePromotions": {
        // Pick on the island or in the sheet under it (which may hide some of the island): it
        // lists every ward that can go up, and has the one button that does it. If only one or
        // two can, they start out chosen.
        const all = smithyPicks(view, me, []);
        if (!all.length) return cannot(wards(me).length ? "why.noPromotion" : "why.noWards");
        const tap = (chosen, v) => {
          choose(smithyToggle(view, me, chosen, v));
          // Show which one it is, in the middle of what's left between the banner and the sheet.
          const bar = root.querySelector(".banner"), sh = root.querySelector(".sheet"), H = window.innerHeight;
          if (world && bar && sh) world.focusSpot("v:" + v, 1 - (bar.getBoundingClientRect().bottom + sh.getBoundingClientRect().top) / H);
        };
        const choose = (chosen) => setUI({ panel: null, mode: pick("vertex", smithyPicks(view, me, chosen), (v) => tap(chosen, v), t("p.pickKnights"), {
          picked: new Set(chosen),
          sheetTitle: t("pc.freePromotions"),
          sheet: () => h("div", { class: "choice smithy" },
            h("div", { class: "smithy-list" }, smithyPicks(view, me, chosen).map((v) => {
              const l = view.pieces.k[v].level, on = chosen.includes(v);
              return h("button", { class: "smithy-ward" + (on ? " on" : ""), "aria-pressed": String(on), onclick: () => tap(chosen, v) },
                h("span", { class: "smithy-tick", "aria-hidden": "true" }, on ? "✓" : ""), h("span", {}, t("knight." + l) + " → ", h("b", {}, t("knight." + (l + 1)))));
            })),
            h("div", { class: "row" },
              h("button", { class: "primary", disabled: !chosen.length, onclick: () => P({ knights: chosen }) }, t(chosen.length > 1 ? "smithy.both" : "promote")),
              h("button", { onclick: () => setUI({ mode: null }) }, t("cancel")))),
        }) });
        return choose(all.length <= 2 && smithyOrder(view, me, all) ? smithyOrder(view, me, all) : []);
      }
      case "merchant": {
        const ids = view.board.hexes.filter((x) => ["pine", "quarry", "glen", "rigs", "crags"].includes(x.t)).map((x) => hexKey(x.q, x.r))
          .filter((k) => T.hexVerts.get(k).some((v) => view.pieces.v[v] && view.pieces.v[v].owner === me));
        return pickOr("why.noMerchantHex", "hex", ids, (hex) => P({ hex }), t("pc.merchant"));
      }
      case "merchantFleet":
        return setUI({ panel: () => choice(t("p.pickKind"), [...RES, ...COMM].map((k) => [ricon(k), () => {
          P({ kind: k });
          setUI({ sheet: "trade", tradeTab: "bank" }); // straight to the bank, where it trades 2:1
        }]).concat([cancel])) });
      case "resourceMonopoly":
        return setUI({ panel: () => choice(t("p.pickRes"), RES.map((k) => [ricon(k), () => P({ res: k })]).concat([cancel])) });
      case "commodityMonopoly":
        return setUI({ panel: () => choice(t("p.pickComm"), COMM.map((k) => [ricon(k), () => P({ comm: k })]).concat([cancel])) });
      case "masterMerchant":
        return playerChoice(others.filter((i) => view.players[i].vp > myVP && view.players[i].cards > 0), "why.noRicher");
      case "deserter":
        return playerChoice(others.filter((i) => wards(i).length), "why.noRivalWards");
      case "spy":
        return playerChoice(others.filter((i) => view.players[i].progress > 0), "why.noRivalCards");
      case "saboteur":
        return others.some((i) => view.players[i].vp >= myVP && view.players[i].cards > 1) ? P({}) : cannot("why.noSabotage");
      case "wedding":
        return others.some((i) => view.players[i].vp > myVP && view.players[i].cards > 0) ? P({}) : cannot("why.noRicher");
      case "activateAll":
        return wards(me).some((k) => !k.active) ? P({}) : cannot(wards(me).length ? "why.noIdleWards" : "why.noWardsAtAll");
      case "robberAll":
        return view.robberActive ? P({}) : cannot("why.noGloom");
      case "removeRoad":
        return pickOr("why.noOpenRoad", "edge", Object.keys(view.pieces.e).filter((e) => openEdge(view, e)), (e) => P({ e }), t("pc.removeRoad"));
      case "intrigue": {
        const ids = Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner !== me &&
          T.vertices.get(v).edges.some((e) => view.pieces.e[e] && view.pieces.e[e].owner === me));
        return pickOr("why.noIntrigue", "vertex", ids, (v) => P({ v }), t("pc.intrigue"));
      }
      default:
        return P({});
    }
  }

  // A row of big card tiles: tap a tile to add one of that card (its icons stack up, with
  // a count); the − under it takes one off. bag is ui[key]; limit(k) caps each kind; step
  // is how many one tap adds (the bank's rate, say).
  function stackPicker({ kinds, limit = () => 99, key, step = () => 1, label = null, onAdd = null, onSub = null }) {
    const bag = ui[key] || {};
    const set = (k, n) => setUI({ [key]: { ...bag, [k]: n } });
    return h("div", { class: "stacks dock-row" }, kinds.map((k) => {
      const n = bag[k] || 0, can = n + step(k) <= limit(k), none = !n && !(step(k) <= limit(k));
      const shown = Math.max(1, Math.min(n, 5)); // up to five icons in the pile
      const pile = h("span", { class: "pile" + (n ? " some" : "") },
        Array.from({ length: shown }, (_, i) => { const ic = ricon(k); ic.style.setProperty("--i", String(i)); return ic; }));
      return h("div", { class: "stack c-" + k + (none ? " none" : "") },
        h("button", { class: "tile", disabled: !can, "aria-label": "+ " + cardName(k),
          onclick: () => (onAdd ? onAdd(k) : set(k, n + step(k))) },
          pile, n > 0 && h("b", { class: "count" }, String(n)), label && h("small", { class: "rate" }, label(k))),
        h("button", { class: "small minus", "aria-label": "− " + cardName(k), disabled: !n, onclick: () => (onSub ? onSub(k) : set(k, n - step(k))) }, "−"));
    }));
  }

  function tradePanel(view, me) {
    const tab = ui.tradeTab === "bank" ? "bank" : "players";
    const tabs = h("div", { class: "trade-tabs", role: "tablist" }, ["players", "bank"].map((k) =>
      h("button", { class: "trade-tab" + (tab === k ? " on" : ""), role: "tab", "aria-selected": String(tab === k),
        onclick: () => setUI({ tradeTab: k }) }, t(k === "players" ? "tradePlayers" : "tradeBank"))));
    return h("div", { class: "trade" }, harbourRow(view, me), tabs, tab === "bank" ? bankTab(view, me) : playersTab(view, me));
  }
  // Harbour Barter, once played: one offer to each other player, this turn. Pick a player,
  // then the resource you give them; they hand back a commodity of their choice.
  function harbourRow(view, me) {
    const left = view.turn.harbourTrade || [];
    if (!left.length) return null;
    const pl = view.players[me];
    const res = RES.filter((r) => pl.res[r] > 0);
    return h("section", { class: "harbour-row" },
      h("h3", {}, t("pc.harbourTrade")),
      h("p", { class: "hint" }, t(res.length ? "harbour.hint" : "why.noResource")),
      res.length > 0 && h("div", { class: "row wrap" }, left.map((q) =>
        h("button", { onclick: () => setUI({ sheet: null, panel: () => choice(tNodes("harbour.offerTo", { name: view.players[q].name }),
          res.map((r) => [ricon(r), () => act({ type: "harbourOffer", to: q, res: r })]).concat([[t("cancel"), () => setUI({ panel: null, sheet: "trade" })]])) }) },
          t("harbour.with", { name: view.players[q].name })))));
  }

  // Trading with the other players: say what you'd give, what you want, or only one of
  // the two (a "?" stands for the side they'll name).
  function playersTab(view, me) {
    const o = view.offer;
    if (o && o.from === me) return offerStatus(view, me);
    const pl = view.players[me];
    const kinds = [...RES, ...(view.rules.knights ? COMM : [])];
    const have = (k) => (RES.includes(k) ? pl.res[k] : pl.comm[k]);
    const give = clean(ui.bag), get = clean(ui.bag2);
    return h("div", { class: "picker" },
      h("p", { class: "ask" }, t("give")),
      stackPicker({ kinds, limit: have, key: "bag" }), // (all of them, greyed where you have none)
      h("p", { class: "ask" }, t("want")),
      stackPicker({ kinds, key: "bag2" }),
      h("p", { class: "trade-line preview" }, askChips(give), " → ", askChips(get)),
      (!sum(give) || !sum(get)) && h("p", { class: "hint" }, t("leaveEmpty")),
      h("button", { class: "primary", disabled: !sum(give) && !sum(get), onclick: () => act({ type: "offer", give, get }) }, t("offer")));
  }

  // Trading with the bank: tap what you'll hand in (a lot at a time, at your rate), then
  // tap what you want back, one card per lot.
  function bankTab(view, me) {
    const pl = view.players[me];
    const kinds = [...RES, ...(view.rules.knights ? COMM : [])];
    const have = (k) => (RES.includes(k) ? pl.res[k] : pl.comm[k]);
    const inBank = (k) => (RES.includes(k) ? view.bank.res[k] : view.bank.comm[k]);
    const g = ui.bankGive, rate = g ? bankRate(view, me, g) : 0, lots = g ? ui.bankLots || 0 : 0;
    const got = ui.bankGet || {}, gotN = sum(got);
    return h("div", { class: "picker" },
      h("p", { class: "ask" }, t("give")),
      stackPicker({ kinds, key: "bankPile",
        limit: (k) => have(k), step: (k) => bankRate(view, me, k), label: (k) => t("rate", { n: bankRate(view, me, k) }),
        onAdd: (k) => setUI(k === g ? { bankLots: lots + 1, bankPile: { [k]: (lots + 1) * rate } }
          : { bankGive: k, bankLots: 1, bankGet: {}, bankPile: { [k]: bankRate(view, me, k) } }),
        onSub: () => setUI(lots > 1 ? { bankLots: lots - 1, bankPile: { [g]: (lots - 1) * rate }, bankGet: gotN > lots - 1 ? {} : got }
          : { bankGive: null, bankLots: 0, bankPile: {}, bankGet: {} }) }),
      g && h("p", { class: "ask" }, t("getBack", { n: lots })),
      g && stackPicker({ kinds, key: "bankGet",
        limit: (k) => (k === g ? 0 : Math.min(inBank(k), (got[k] || 0) + lots - gotN)) }),
      h("p", { class: "trade-line preview" }, askChips(g ? { [g]: lots * rate } : {}), " → ", askChips(got)),
      h("button", { class: "primary", disabled: !g || !lots || gotN !== lots,
        onclick: () => act({ type: "bankTrade", give: { [g]: lots * rate }, get: clean(got) }) }, t("trade")));
  }

  function offerStatus(view, me) {
    const o = view.offer;
    return h("div", { class: "picker" }, h("p", { class: "ask trade-line" }, askChips(o.give), " → ", askChips(o.get)),
        h("ul", { class: "replies" }, view.players.map((p, i) => i === me ? null : h("li", {}, p.name + ": ",
          o.resp[i] === "yes" ? h("button", { class: "small primary", onclick: () => act({ type: "confirmTrade", with: i }) }, t("tradeWith", { name: p.name }))
            : o.resp[i] && o.resp[i] !== "no" ? h("button", { class: "small primary", onclick: () => act({ type: "confirmTrade", with: i }) },
              chips(o.resp[i].get), " → ", chips(o.resp[i].give))
              : o.resp[i] === "no" ? t("declined") : "…"))),
        h("button", { class: "small", onclick: () => act({ type: "cancelOffer" }) }, t("withdraw")));
  }

  // Offers made to me by the player whose turn it is. A one-sided offer asks me to name
  // the other side: what I want for the cards they asked for, or what I'd give for theirs.
  function offerToMe(view, me) {
    const o = view.offer;
    if (!o || o.from === me || view.pending.length || me < 0) return null;
    const pl = view.players[me];
    const mine = o.resp[me];
    const kinds = [...RES, ...(view.rules.knights ? COMM : [])];
    const have = (k) => (RES.includes(k) ? pl.res[k] : pl.comm[k]);
    const can = Object.entries(o.get).every(([k, n]) => have(k) >= n);
    const name = view.players[o.from].name;
    const request = !sum(o.give), open = !sum(o.get);
    const okey = JSON.stringify([o.from, o.give, o.get]);
    if (ui.cbagFor !== okey) { ui.cbagFor = okey; ui.cbag = {}; } // a new offer: start afresh
    const line = h("p", { class: "trade-line" }, tNodes(request ? "requestFrom" : open ? "openOfferFrom" : "offerFrom",
      { name, give: askChips(o.give), get: askChips(o.get) }));
    if (mine) {
      return h("div", { class: "offer-box" }, line, h("p", { class: "hint trade-line" },
        mine === "no" ? t("declined") : mine === "yes" ? t("accepted") : tNodes("yourCounter", { give: chips(mine.give), get: chips(mine.get) })));
    }
    if (!request && !open) {
      return h("div", { class: "offer-box" }, line, h("div", { class: "row" },
        h("button", { class: "primary", disabled: !can, onclick: () => act({ type: "respond", accept: true }) }, t("accept")),
        h("button", { onclick: () => act({ type: "respond", accept: false }) }, t("decline"))));
    }
    // Name the missing side.
    const c = clean(ui.cbag || {});
    const counter = request ? { give: o.get, get: c } : { give: c, get: o.give };
    return h("div", { class: "offer-box" }, line,
      request && !can ? h("p", { class: "hint" }, t("cantMeet"))
        : [h("p", { class: "ask" }, t(request ? "askInReturn" : "offerInReturn")),
          stackPicker(request ? { kinds: kinds.filter((k) => !o.get[k]), key: "cbag" }
            : { kinds: kinds.filter((k) => !o.give[k] && (have(k) > 0 || ui.cbag?.[k])), limit: have, key: "cbag" }),
          h("p", { class: "trade-line preview" }, chips(counter.give), " → ", askChips(counter.get))],
      h("div", { class: "row" },
        !(request && !can) && h("button", { class: "primary", disabled: !sum(c), onclick: () => act({ type: "respond", counter }) }, t("sendCounter")),
        h("button", { onclick: () => act({ type: "respond", accept: false }) }, t("decline"))));
  }

  // ---------- heads-up display: everything lives on top of the island ----------
  const toasts = []; // recent happenings, shown for a few seconds
  const TOAST_MS = 5000;

  // Everyone at the table, each with their character's portrait. Tapping the bar
  // switches between a compact row and a fuller card per player (remembered).
  function playerStrip(view, s) {
    const cur = view.setup ? view.setup.order[view.setup.i] : view.turn ? view.turn.player : -1;
    const count = (x) => (Array.isArray(x) ? x.length : x || 0);
    const face = (i) => {
      const seat = s.seats[i] || {};
      const src = portraitMod && portraitMod.portrait(seat.avatar, seat.highland);
      return h("span", { class: "pface" }, src ? h("img", { src, alt: "" }) : null);
    };
    const awards = (p, i, words) => [
      view.awards.road === i && h("span", { class: "paward", title: t("award.road") }, "🛤", words && " " + t("award.road")),
      view.awards.army === i && h("span", { class: "paward", title: t("award.army") }, "✦", words && " " + t("award.army")),
      view.awards.summit === i && h("span", { class: "paward", title: t("award.summit") }, "👑", words && " " + t("award.summit")),
      p.defender > 0 && h("span", { class: "paward", title: t("defender") }, "🛡" + (p.defender > 1 ? p.defender : ""), words && " " + t("defender")),
    ];
    // Over the hand limit (7, and 2 more for each barmkin), a 7 costs half your cards: the
    // count flashes red as a warning.
    const limit = (i) => 7 + 2 * Object.values(view.pieces.v).filter((b) => b.owner === i && b.wall).length;
    const cardsOf = (p, i) => {
      const over = p.cards > limit(i);
      return h("span", { class: "pcards" + (over ? " over" : ""),
        title: t("cards", { n: p.cards }) + (over ? " · " + t("overLimit", { n: limit(i) }) : "") }, String(p.cards));
    };
    const road = (i) => { try { return routeLength(view, i); } catch (e) { return 0; } };
    const mine = (i) => Object.values(view.pieces.k || {}).filter((k) => k.owner === i);
    const svgIcon = (svg, cls = "sicon") => { const el = h("span", { class: cls, "aria-hidden": "true" }); el.innerHTML = svg; return el; };
    // Mana wards: the strength of the charged ones (what they bring against Tempest) of the
    // strength of all built (a torch 1, a totem 2, a turret 3); how many are charged on hover.
    const wardStat = (i) => {
      const all = mine(i), on = all.filter((k) => k.active), str = (ks) => ks.reduce((a, k) => a + k.level, 0);
      return h("span", { class: "pmore", title: t("stat.wardsOf", { s: str(on), max: str(all), n: on.length, of: all.length }) },
        svgIcon(WARD_ICON), str(on) + "/" + str(all));
    };
    // How far each improvement track (paid in commodities) has come: its commodity, its level.
    const tracksOf = (p) => h("span", { class: "ptracks" }, Object.entries(TRACKS).map(([tr, comm]) =>
      h("span", { class: "ptrack", title: t("track." + tr) + ": " + ((p.track && p.track[tr]) || 0) + "/5" + ((p.track && p.track[tr]) ? " · " + t(`impr.${tr}.${p.track[tr]}`) : "") },
        ricon(comm), String((p.track && p.track[tr]) || 0))));
    const chip = (p, i) => h("li", {
      class: "pchip" + (i === cur ? " current" : "") + (i === s.you ? " me" : "") + (s.seats[i] && !s.seats[i].online ? " away" : ""),
      "data-p": i,
      style: "--pc:" + PLAYER_COLORS[i],
      title: p.name,
    },
      face(i),
      stripOpen
        // Expanded: the name on its own line, then two columns: points and cards, roads
        // and charged wards (or Clerics played), then progress (or lore) cards; awards last.
        ? h("div", { class: "pinfo" },
          h("span", { class: "pname" }, p.name),
          h("span", { class: "pvp", title: t("vp", { n: p.vp }) }, String(p.vp)),
          cardsOf(p, i),
          h("span", { class: "pmore", title: t("stat.road", { n: road(i) }) }, "🛤 " + road(i)),
          view.rules.knights ? wardStat(i)
            : h("span", { class: "pmore", title: t("dev.knight") + ": " + (p.army || 0) }, "✦ " + (p.army || 0)),
          view.rules.knights
            ? h("span", { class: "pmore", title: t("cards.progress") + ": " + count(p.progress) }, "📜 " + count(p.progress))
            : h("span", { class: "pmore", title: t("cards.dev") + ": " + count(p.dev) }, "🃏 " + count(p.dev)),
          view.rules.knights && tracksOf(p),
          h("div", { class: "pawards" }, awards(p, i, false)))
        : [
          h("span", { class: "pvp", title: t("vp", { n: p.vp }) }, String(p.vp)),
          cardsOf(p, i),
          awards(p, i, false),
        ]);
    const onKey = (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleStrip(); }
    };
    return h("div", { class: "pstrip-wrap" + (stripOpen ? " open" : ""), role: "button", tabindex: 0, "aria-expanded": String(stripOpen),
      "aria-label": t(stripOpen ? "players.less" : "players.more"), title: t(stripOpen ? "players.less" : "players.more"),
      onclick: toggleStrip, onkeydown: onKey },
      h("ul", { class: "pstrip" }, view.players.map(chip)),
      h("span", { class: "pstrip-toggle", "aria-hidden": "true" }, stripOpen ? "▴" : "▾"));
  }

  function diceChips(view) {
    const d = view.turn && view.turn.dice;
    if (!d) return null;
    return h("div", { class: "dice", title: t("ev.roll", { name: view.players[view.turn.player].name, total: d.total }) },
      h("span", { class: "die red" }, String(d.red)), h("span", { class: "die yellow" }, String(d.yellow)),
      d.event && h("span", { class: "die event e-" + d.event, title: d.event === "ship" ? t("longships") : t("track." + d.event) }, d.event === "ship" ? tempestFace() : t("track." + d.event).slice(0, 1)));
  }

  // Tempest's track's two pictures, drawn small: Tempest's head (black storm-rock, her eye,
  // cracks and jaws glowing cyan, curled horns) and a mana ward (a pale well-stone totem
  // with a band of mana blue and its orb alight).
  const TEMPEST_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M8.5 7.5 6.5 2.5 11 6.2M12 6 12.5 1.8 15 6.6" fill="#33405a" stroke="#0d0a12" stroke-width="1" stroke-linejoin="round"/>' +
    '<path d="M2.5 15.5 5.5 9.5 9 6.5 14 5.8 18 7.5 22.5 11 18.5 12.4 22 14.6 16.5 15 13 19.5 8 18.2Z" fill="#1f2331" stroke="#0d0a12" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<path d="M18.5 12.4 22 14.6 16.5 15Z" fill="#9ff0ff"/>' +
    '<path d="M6 13.2 9.3 12 8.4 15 11.8 13.6" fill="none" stroke="#2aa8e8" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M13 9.6 17 9.2" stroke="#0d0a12" stroke-width="1.4" stroke-linecap="round"/><circle cx="15.6" cy="10.4" r="1.25" fill="#9ff0ff"/></svg>';
  const WARD_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<circle cx="12" cy="6.2" r="5" fill="#7fd8ff" opacity="0.35"/>' +
    '<path d="M8.4 21.5 9.4 9.5h5.2l1 12Z" fill="#e2dccf" stroke="#2b1d33" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M9.05 14.2h5.9l.15 2.1h-6.2Z" fill="#3f8fd8"/>' +
    '<path d="M6.5 21.5h11" stroke="#2b1d33" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M8.6 9.6 9.6 7.6M15.4 9.6 14.4 7.6" stroke="#2b1d33" stroke-width="1.1" stroke-linecap="round"/>' +
    '<circle cx="12" cy="6.2" r="2.9" fill="#9fe6ff" stroke="#2b1d33" stroke-width="1.1"/><circle cx="11.1" cy="5.3" r="0.9" fill="#fff"/></svg>';
  // Tempest's face on the event die (she's coming a step nearer).
  function tempestFace() { const el = h("span", { class: "die-tempest", role: "img", "aria-label": t("longships") }); el.innerHTML = TEMPEST_ICON; return el; }
  function longshipBar(view) {
    if (!view.barbarian) return null;
    const towers = Object.values(view.pieces.v).filter((b) => b.kind === "tower").length;
    const knights = Object.values(view.pieces.k).filter((k) => k.active).reduce((a, k) => a + k.level, 0);
    const icon = (svg, label) => { const el = h("span", { class: "ls-icon", role: "img", "aria-label": label }); el.innerHTML = svg; return el; };
    return h("div", { class: "longships", title: t("strength", { a: towers, b: knights }), style: "--charge:" + (view.barbarian.pos / 7).toFixed(2) },
      h("span", { class: "ls-label", title: t("longshipsAt", { n: view.barbarian.pos }) }, icon(TEMPEST_ICON, t("longships"))),
      h("span", { class: "track-bar" }, Array.from({ length: 7 }, (_, i) => h("i", { class: i < view.barbarian.pos ? "on" : "" }))),
      h("span", { class: "ls-str" }, h("b", {}, String(towers)), " 🏰 · ", h("b", {}, String(knights)), " ", icon(WARD_ICON, t("knightActions"))));
  }

  function handTiles(view, pl) {
    // An icon and a count; the name is spoken by screen readers and shown on hover.
    const tile = (k, n) => {
      const icon = h("span", { class: "ticon" });
      icon.innerHTML = iconFor(k);
      return h("div", { class: "tile c-" + k + (n ? "" : " empty"), title: cardName(k), role: "img", "aria-label": n + " " + cardName(k) }, icon, h("b", {}, String(n)));
    };
    return h("div", { class: "hand-tiles" },
      RES.map((r) => tile(r, pl.res[r])),
      view.rules.knights && COMM.map((c) => tile(c, pl.comm[c])));
  }

  // A peek at an icon style: timber and oats as that style draws them.
  function stylePeek(name) {
    const el = h("span", { class: "style-peek", "aria-hidden": "true" });
    el.innerHTML = iconFor("timber", name) + iconFor("oats", name);
    return el;
  }
  // Your dock's tartan, in your colours as they are on the board: the colour your pieces
  // wear is the ground, your character's other colour the details. (A character whose
  // first colour is close to an earlier seat's plays in their second: see avatar-list.js.)
  function clanSett(seat) {
    if (!seat) return null;
    const av = avatarById(seat.avatar), inPlay = (seat.color || av.major).toLowerCase();
    const other = inPlay === av.major.toLowerCase() ? av.minor : av.major;
    const rgb = (hex) => { const n = parseInt(hex.replace("#", ""), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };
    return `--cm:${rgb(inPlay)};--cd:${rgb(other)}`;
  }
  // The photo mode's two buttons: the shutter (save or share the picture) and the way out.
  function photoBar(w3) {
    const shoot = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const blob = await w3.capture();
        const name = "hearth-and-highlands-" + new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-") + ".png";
        const file = new File([blob], name, { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Hearth & Highlands" }).catch(() => {}); // a phone: its share sheet saves or sends it
        } else {
          const a = h("a", { href: URL.createObjectURL(blob), download: name });
          document.body.append(a);
          a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        }
        const flash = h("div", { class: "photo-flash" });
        root.querySelector(".game")?.append(flash);
        setTimeout(() => flash.remove(), 500);
      } finally {
        btn.disabled = false;
      }
    };
    return h("div", { class: "photo-bar" },
      h("button", { class: "icon-btn photo-shutter", "aria-label": t("photo.take"), title: t("photo.take"), onclick: shoot }, "📷"),
      h("button", { class: "icon-btn", "aria-label": t("photo.close"), title: t("photo.close"), onclick: () => setUI({ photo: false }) }, "✕"));
  }

  function menuSheet(view, s) {
    const me = s.you, pl = me >= 0 ? view.players[me] : null;
    const theme = getTheme();
    return h("div", { class: "menu" },
      h("div", { class: "row", role: "group", "aria-label": t("theme") },
        h("span", {}, t("theme") + ":"),
        ["dark", "light"].map((name) => h("button", { class: "small" + (theme === name ? " on" : ""), "aria-pressed": String(theme === name),
          onclick: () => { setTheme(name); draw(); } }, t("theme." + name)))),
      audio && h("div", { class: "row", role: "group", "aria-label": t("sound") },
        h("button", { class: "small" + (audio.prefs.music ? " on" : ""), "aria-pressed": String(audio.prefs.music),
          onclick: () => { audio.setMusic(!audio.prefs.music); draw(); } }, "♫ " + t("sound.music")),
        h("input", { type: "range", min: 0, max: 100, value: Math.round(audio.prefs.volume * 100), "aria-label": t("sound.volume"),
          oninput: (e) => audio.setVolume(e.target.value / 100) }),
        h("button", { class: "small" + (audio.prefs.sfx ? " on" : ""), "aria-pressed": String(audio.prefs.sfx),
          onclick: () => { audio.setSfx(!audio.prefs.sfx); draw(); } }, "♪ " + t("sound.sfx"))),
      audio && h("div", { class: "row", role: "radiogroup", "aria-label": t("sound.song") },
        h("span", {}, t("sound.song") + ":"),
        ["pipes", "drums"].map((name) => h("button", {
          class: "small" + ((audio.prefs.song || "pipes") === name ? " on" : ""), role: "radio",
          "aria-checked": String((audio.prefs.song || "pipes") === name),
          onclick: () => { audio.setSong(name); draw(); },
        }, t("song." + name)))),
      world && role === "board" && h("div", { class: "row", role: "radiogroup", "aria-label": t("tvCamera") },
        h("span", {}, t("tvCamera") + ":"),
        TV_CAMERAS.map((m) => h("button", {
          class: "small" + (world.cameraMode() === m ? " on" : ""), role: "radio", "aria-checked": String(world.cameraMode() === m), "aria-label": t("tvCamera." + m) + ": " + t("tvCamera." + m + ".hint"), title: t("tvCamera." + m + ".hint"),
          onclick: () => { try { localStorage.setItem(TV_CAMERA_KEY, m); } catch {} world.setCameraMode(m); draw(); },
        }, t("tvCamera." + m)))),
      world && (() => { // the camera, the other way round, for whoever finds that more natural
        const inv = world.getInvert();
        return h("div", { class: "row", role: "group", "aria-label": t("camera") },
          h("span", {}, t("camera") + ":"),
          [["x", "camera.invertX"], ["y", "camera.invertY"], ["rot", "camera.invertRot"]].map(([axis, key]) => h("button", {
            class: "small" + (inv[axis] ? " on" : ""), "aria-pressed": String(!!inv[axis]),
            onclick: () => { world.setInvert({ [axis]: !inv[axis] }); draw(); },
          }, t(key))));
      })(),
      h("div", { class: "row", role: "radiogroup", "aria-label": t("icons") },
        h("span", {}, t("icons") + ":"),
        ICON_STYLES.map((name) => h("button", {
          class: "small icon-style" + (iconStyle() === name ? " on" : ""), role: "radio", "aria-checked": String(iconStyle() === name),
          onclick: () => { setIconStyle(name); draw(); },
        }, stylePeek(name), t("icons." + name)))),
      world && h("button", { class: "photo-btn", onclick: () => setUI({ photo: true, sheet: null, panel: null }) }, "📷 " + t("photo.mode")),
      h("p", { class: "hint" }, t("vpGoal", { n: view.rules.vpGoal })),
      code && h("p", { class: "code-show" }, h("small", {}, t("code.table")), h("b", {}, code)),
      // Leaving: a bot takes over your seat and the game goes on without you.
      pl && onLeave && view.winner === null && (ui.leaving
        ? h("div", { class: "leave-confirm" },
          h("p", {}, t("leave.ask")),
          h("div", { class: "row" },
            h("button", { class: "primary", onclick: onLeave }, t("leave.yes")),
            h("button", { onclick: () => setUI({ leaving: false }) }, t("cancel"))))
        : h("button", { class: "leave-btn", onclick: () => setUI({ leaving: true }) }, t("leave.game"))),
      // After the game, and for anyone watching (or a TV): just leave the table.
      onLeave && (!pl || view.winner !== null) && h("button", { class: "leave-btn", onclick: onLeave }, t("leave.lobby")),
      pl && view.rules.knights && h("p", {}, Object.keys(TRACKS).map((tr) => t("track." + tr) + " " + pl.track[tr]).join(" · ")),
      h("h3", {}, t("log")),
      h("ol", { class: "log-list" }, log.slice().reverse().map((l) => h("li", {}, l))));
  }

  // Everything you can do on your own turn, in one sheet.
  function buildSheet(view, me) {
    const pl = view.players[me];
    const extra = [];
    const dev = !view.rules.knights && h("button", { class: "build row-btn", disabled: !view.devDeck || !canAfford(pl, COST.dev), onclick: () => act({ type: "buyDev" }) }, h("span", { class: "rb-name" }, t("buyDev")), h("span", { class: "rb-cost" }, chips(COST.dev)));
    if (view.rules.knights && Object.values(view.pieces.k).some((k) => k.owner === me))
      extra.push(h("button", { onclick: () => setUI({ sheet: null, mode: pick("vertex", Object.keys(view.pieces.k).filter((v) => view.pieces.k[v].owner === me), (v) => setUI({ mode: null, knight: v }), t("knightActions")) }) }, t("knightActions")));
    if (view.rules.sea && !view.turn.shipMoved) extra.push(h("button", { onclick: () => setUI({ sheet: null, mode: shipMoveMode(view, me) }) }, t("moveShip")));
    const hasTower = Object.values(view.pieces.v).some((b) => b.owner === me && b.kind === "tower");
    return h("div", { class: "stack build-sheet" },
      h("div", { class: "row-btns" }, buildButtons(view, me), dev),
      view.rules.knights && h("section", { class: "upgrades" },
        h("h3", {}, t("towerUpgrades")),
        h("p", { class: "hint" }, t(hasTower ? "upgradesHint" : "upgradesNeedTower")),
        h("div", { class: "row-btns" }, improveButtons(view, me))),
      extra.length > 0 && h("div", { class: "row wrap" }, extra));
  }

  // ---------- building by tapping the island ----------
  // Everything you could do at each corner ("v:<id>") and edge ("e:<id>") right now.
  function tapOptions(view, me) {
    const pl = view.players[me], left = piecesLeft(view, me), out = new Map();
    const add = (id, opt) => (out.get(id) || out.set(id, []).get(id)).push(opt);
    const can = (cost) => canAfford(pl, cost);
    if (left.croft > 0 && can(COST.croft)) for (const v of legalSpots(view, me, "croft")) add("v:" + v, { what: "croft", at: v });
    if (left.tower > 0 && can(COST.tower)) for (const v of legalSpots(view, me, "tower")) add("v:" + v, { what: "tower", at: v });
    if (view.rules.knights) {
      if (can(COST.wall)) for (const v of legalSpots(view, me, "wall")) add("v:" + v, { what: "wall", at: v });
      const kerns = Object.values(view.pieces.k).filter((k) => k.owner === me && k.level === 1).length;
      if (can(COST.knight) && kerns < LIMITS.knightPerLevel) for (const v of legalSpots(view, me, "knight")) add("v:" + v, { what: "knight", at: v });
      for (const [v, k] of Object.entries(view.pieces.k)) if (k.owner === me) add("v:" + v, { what: "knightMenu", at: v });
    }
    if (left.road > 0 && can(COST.road)) for (const e of legalSpots(view, me, "road")) add("e:" + e, { what: "road", at: e });
    if (view.rules.koth && left.ladder > 0 && can(COST.ladder)) for (const x of legalSpots(view, me, "ladder")) add((x.includes("|") ? "e:" : "v:") + x, { what: "ladder", at: x });
    if (view.rules.sea) {
      if (left.ship > 0 && can(COST.ship)) for (const e of legalSpots(view, me, "ship")) add("e:" + e, { what: "ship", at: e });
      for (const e of movableShips(view, me)) add("e:" + e, { what: "sail", at: e });
    }
    return out;
  }

  // ---------- joining a game under way ----------
  // A seat someone left is held by a bot; a newcomer can take it over from there.
  function claimBox(s) {
    const free = s.seats.map((st, i) => [st, i]).filter(([st]) => st.vacated);
    return h("div", { class: "dock claim-box" },
      h("p", {}, free.length ? t("claim.ask") : t("claim.watching")),
      free.length > 0 && h("div", { class: "row wrap" }, free.map(([st, i]) =>
        h("button", { class: "primary", style: "--pc:" + (st.color || "#888"), onclick: () => send({ t: "claim", seat: i, name: myName() }) },
          h("span", { class: "pdot" }), " " + t("claim.take", { name: st.name.replace(/ \(bot\)$/, "") })))));
  }

  // ---------- your lore / progress cards, always in your hand ----------
  const deckOf = (c) => Object.keys(PROGRESS).find((tr) => PROGRESS[tr][c]);
  function cardList(view, me) {
    const pl = view.players[me];
    if (view.rules.knights) return (Array.isArray(pl.progress) ? pl.progress : []).map((k, i) => ({ kind: "pc", k, i, deck: deckOf(k) }));
    const n = view.turn ? view.turn.n : 0;
    return (Array.isArray(pl.dev) ? pl.dev : []).map((d, i) => ({ kind: "dev", k: d.k, i, fresh: d.k !== "vp" && d.t >= n }));
  }
  // Your cards stand in a slot behind the resource bar, only their tops showing.
  // Tap one to raise it and read it.
  function cardSlot(view, me) {
    const list = cardList(view, me);
    if (!list.length) return null;
    const overlap = list.length > 4 ? Math.min(40, (list.length - 4) * 9) : 0; // a fuller hand fans tighter
    return h("div", { class: "card-slot", role: "list", "aria-label": t(view.rules.knights ? "cards.progress" : "cards.dev"), style: "--overlap:" + overlap + "px" },
      list.map((c) => h("button", {
        class: `slot-card ${c.kind} k-${c.k}` + (c.deck ? " d-" + c.deck : "") + (c.fresh ? " fresh" : ""),
        role: "listitem", title: t((c.kind === "pc" ? "pc." : "dev.") + c.k),
        onclick: () => setUI({ card: c.i, sheet: null, panel: null, confirm: null, place: null }),
      }, h("span", { class: "sc-name" }, t((c.kind === "pc" ? "pc." : "dev.") + c.k)))));
  }
  // One card raised: its picture, a line of lore, what it does, and Play (only when it
  // can be played now). Tapping outside the card puts it back.
  function cardPreview(view, me, i) {
    const c = cardList(view, me)[i];
    if (!c) return null;
    const myTurn = !view.setup && view.turn && view.turn.player === me && !view.pending.length && view.winner === null;
    let play = null, note = null, extra = null;
    const close = () => setUI({ card: null });
    if (c.kind === "pc") {
      const timing = c.k === "chooseDice" ? !view.turn.rolled : view.turn.rolled;
      play = myTurn && timing ? () => { setUI({ card: null }); playProgress(view, me, c.k); } : null;
      if (!play && view.winner === null) note = t(!myTurn ? "card.yourTurn" : c.k === "chooseDice" ? "card.beforeRoll" : "card.rollFirst");
      if (view.players[me].progress.length > 4 && myTurn && view.turn.rolled)
        extra = h("button", { onclick: () => { setUI({ card: null }); act({ type: "discardProgress", card: c.k }); } }, t("card.discard"));
    } else if (c.k === "vp") note = t("card.vpNote");
    else if (c.fresh) note = t("card.fresh");
    else play = myTurn && !view.turn.devPlayed ? () => { setUI({ card: null }); playDev(view, c.k); } : null;
    const art = h("div", { class: "cp-art" });
    art.innerHTML = CARD_ART[c.kind === "pc" ? c.deck : c.k] || "";
    const name = t((c.kind === "pc" ? "pc." : "dev.") + c.k);
    return h("div", { class: "card-pop", onclick: (e) => { if (e.target === e.currentTarget) close(); } },
      h("article", { class: `card-big ${c.kind} k-${c.k}` + (c.deck ? " d-" + c.deck : ""), role: "dialog", "aria-label": name },
        art,
        h("div", { class: "cp-body" },
          h("h2", {}, name),
          h("p", { class: "cp-lore" }, t(c.kind === "pc" ? "deckLore." + c.deck : "devLore." + c.k)),
          h("p", { class: "cp-text" }, t((c.kind === "pc" ? "pcText." : "devText.") + c.k)),
          note && h("p", { class: "hint" }, note),
          h("div", { class: "row cp-actions" },
            c.k !== "vp" && h("button", { class: "primary", disabled: !play, onclick: play }, t("play")),
            extra,
            h("button", { onclick: close }, t("close"))))));
  }

  // "Build here?" — one tap on the island, one more on a button to confirm.
  function confirmSheet(view, me, options, free = false) {
    const label = { croft: t("piece.croft"), tower: t("confirm.tower"), wall: t("piece.wall"), knight: t("knight.1"), road: t("piece.road"), ship: t("piece.ship"), ladder: t("piece.ladder") };
    return h("div", { class: "confirm" }, h("div", { class: "row wrap" }, options.map((o) => {
      if (o.what === "knightMenu") return h("button", { onclick: () => setUI({ confirm: null, knight: o.at }) }, t("knightActions"));
      if (o.what === "sail") return h("button", { onclick: () => sailFrom(view, me, o.at) }, t("moveShip"));
      const name = o.ghost === "tower" ? t("piece.tower") : label[o.what];
      return h("button", { class: "primary confirm-btn", onclick: () => act({ type: "build", what: o.what, at: o.at }) },
        h("span", {}, name), free ? h("small", { class: "free" }, t("free")) : chips(COST[o.what]));
    })));
  }
  // The ✓ and ✕ for a marked spot (surePick): two round buttons floating just above it,
  // kept there as the camera moves (one small loop, only while they're up).
  function sureButtons(at) {
    sureAt = at;
    if (!at) { if (sureEl) { sureEl.remove(); sureEl = null; } return; }
    if (!sureEl) {
      const no = h("button", { class: "sure-btn no", type: "button", onclick: () => setUI({ target: null }) });
      const yes = h("button", { class: "sure-btn yes", type: "button", onclick: () => sureAt && sureAt.sure.onDo(sureAt.id) });
      const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      no.innerHTML = svg("M7 7l10 10M17 7 7 17");
      yes.innerHTML = svg("M5.5 12.5l4.2 4.2L18.5 7.5");
      sureEl = h("div", { class: "sure-btns" }, no, yes);
      root.append(sureEl); // in the table, so it goes when the table does
      for (const b of [no, yes]) b.addEventListener("animationend", () => b.classList.add("shown"), { once: true }); // pop in once, not on every redraw
      const el = sureEl;
      const follow = () => {
        if (sureEl !== el || !sureAt || !world || !root.isConnected) return;
        const p = world.spotOnScreen(sureAt.kind, sureAt.id);
        // Centred just above the spot, so the see-through piece there stays in view
        // (below it when the spot is near the top of the screen).
        const w = el.offsetWidth, ht = el.offsetHeight, above = p.y - ht - 40 > 60;
        el.style.transform = "translate(" + Math.round(p.x - w / 2) + "px, " + Math.round(above ? p.y - ht - 40 : p.y + 40) + "px)";
        el.style.visibility = p.visible ? "" : "hidden";
        requestAnimationFrame(follow);
      };
      requestAnimationFrame(follow);
    }
    const [no, yes] = sureEl.children;
    no.setAttribute("aria-label", t("cancel"));
    yes.setAttribute("aria-label", at.sure.button(at.id)); // e.g. "Send Gloom here", for screen readers
  }
  function previewOf(view, me, options) {
    const o = options.find((x) => !["knightMenu", "sail"].includes(x.what));
    if (!o) return null;
    const b = view.pieces.v[o.at];
    return { what: o.ghost || o.what, at: o.at, owner: me, wall: !!(b && b.wall), metro: !!(b && b.metro) };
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

    // A spot picked for a new piece waits for the "Build here?" button.
    const placing = mode && mode.buildPick && ui.place && mode.ids.has(ui.place.id) ? ui.place : null;
    if (mode && mode.buildPick) mode.picked = new Set(placing ? [placing.id] : []);
    // A spot marked for something done for good waits for its button (surePick).
    const sure = mode && mode.sure ? mode.sure : null;
    const target = sure && ui.target != null && mode.ids.has(ui.target) ? ui.target : null;
    if (sure) mode.picked = new Set([...(sure.base || []), ...(target != null ? [target] : [])]);

    // On your turn, with nothing else open, any spot where you can build is tappable.
    let boardSel = mode, preview = placing ? previewOf(view, me, placing.options) : target != null && sure.ghost ? sure.ghost(target) : null, confirmOpts = null;
    if (!mode && myTurn && view.turn.rolled && !ui.sheet && !ui.panel && !ui.knight) {
      const taps = tapOptions(view, me);
      confirmOpts = ui.confirm ? taps.get(ui.confirm) || null : null;
      if (!confirmOpts) ui.confirm = null;
      boardSel = {
        kind: "mixed", subtle: true, ids: new Set(taps.keys()),
        picked: new Set(ui.confirm ? [ui.confirm] : []),
        onPick: (id) => {
          if (world) world.focusSpot(id); // keep the spot in view above the sheet
          setUI({ confirm: id });
        },
      };
      if (confirmOpts) preview = previewOf(view, me, confirmOpts);
    }

    // The island fills the screen (the flat board stands in until 3D is ready).
    const w3 = board3d();
    // Everyone's colours come from their characters (worked out by the server).
    const cols = s.seats.map((st) => st.color);
    setPlayerColors(cols);
    if (w3) w3.setColors(cols);
    if (w3) w3.update(view, boardSel, preview);
    sureButtons(w3 && target != null ? { kind: mode.kind, id: target, sure } : null);
    const flatSel = boardSel && boardSel.kind === "mixed" ? null : boardSel; // the flat board picks one kind at a time
    const stage = w3 ? stageFor(w3) : h("div", { class: "stage flat" },
      h("div", { class: "board-scroll" }, h("div", { class: "board-zoom", style: "width:" + ui.zoom * 100 + "%" }, renderBoard(view, { select: flatSel }))));

    // What slides up from the bottom: a question from the rules first, then whatever you opened.
    let sheet = null, sheetTitle = null, closable = true, sheetKind = null;
    if (ui.sheet === "help") {
      sheetKind = "help";
      sheet = helpCard(view); // what costs what: any time, anyone's turn
      sheetTitle = t("help.title");
    } else if (ui.sheet === "menu") {
      sheetKind = "menu";
      sheet = menuSheet(view, s); // the menu opens any time, even while the island waits for a pick
      sheetTitle = t("menu");
    } else if (target != null && !w3) { // (on the 3D island, the ✓ and ✕ float by the spot instead: sureButtons)
      sheet = h("div", { class: "confirm" }, h("div", { class: "row wrap" },
        h("button", { class: "primary confirm-btn", onclick: () => sure.onDo(target) }, h("span", {}, sure.button(target)))));
      sheetTitle = t("sure.title");
      sheetKind = "sure:" + target;
    } else if (placing) {
      sheet = confirmSheet(view, me, placing.options, placing.free);
      sheetTitle = t("confirm.title");
      sheetKind = "place:" + placing.id;
    } else if (confirmOpts) {
      sheet = confirmSheet(view, me, confirmOpts);
      sheetKind = "confirm:" + ui.confirm;
      sheetTitle = confirmOpts.some((o) => !["knightMenu", "sail"].includes(o.what)) ? t("confirm.title") : t("confirm.here");
    } else if (ui.mode && ui.mode.sheet) { // a pick with its own sheet (Smithy)
      sheet = ui.mode.sheet();
      sheetTitle = ui.mode.sheetTitle;
      sheetKind = "pick";
      closable = false;
    } else if (!mode) {
      if (p && p.panel) { sheet = p.panel; closable = false; sheetKind = "prompt:" + JSON.stringify(view.pending[0] || null); }
      else if (ui.panel) { sheet = typeof ui.panel === "function" ? ui.panel() : ui.panel; sheetKind = "panel"; }
      else if (ui.knight && myTurn) { sheet = knightPanel(view, me); sheetKind = "knight"; }
      else if (ui.sheet === "build" && myTurn && view.turn.rolled) { sheet = buildSheet(view, me); sheetTitle = t("build"); sheetKind = "build"; }
      else if (ui.sheet === "trade" && myTurn && view.turn.rolled) { sheet = tradePanel(view, me); sheetTitle = t("trade"); sheetKind = "trade"; }
    } else if (p && p.panel && !ui.mode) {
      sheet = p.panel; // e.g. "Skip" under a free-road pick
      closable = false;
      sheetKind = "prompt:" + JSON.stringify(view.pending[0] || null);
    }
    const closeSheet = () => setUI({ sheet: null, panel: null, knight: null, confirm: null, place: null, target: null, card: null, bag: {}, bag2: {}, bankGive: null, bankLots: 0, bankGet: {}, bankPile: {} });

    // Offers: yours waiting for replies, or someone's offer to you.
    const offerBits = [];
    if (myTurn && view.offer && view.offer.from === me && !(ui.sheet === "trade")) offerBits.push(offerStatus(view, me));
    const toMe = isPlayer ? offerToMe(view, me) : null;
    if (toMe) offerBits.push(toMe);

    // Dock buttons for your turn.
    let dockBtns = null;
    if (isPlayer && view.winner === null) {
      const tab = (key, label, extraCls = "", disabled = false) => h("button", {
        class: "dock-btn " + extraCls + (ui.sheet === key ? " on" : ""), disabled,
        onclick: () => setUI({ sheet: ui.sheet === key ? null : key, panel: null, knight: null, mode: null, confirm: null, place: null, card: null }),
      }, label);
      if (myTurn && !view.turn.rolled) {
        dockBtns = h("div", { class: "dock-btns" },
          h("button", { class: "dock-btn primary roll", onclick: () => act({ type: "roll" }) }, "🎲 " + t("roll")));
      } else if (myTurn) {
        dockBtns = h("div", { class: "dock-btns" },
          tab("build", "🔨 " + t("build")),
          tab("trade", "⚖ " + t("trade")),
          h("button", { class: "dock-btn primary", onclick: () => act({ type: "endTurn" }) }, t("endTurn")));
      }
    }

    // Every tap redraws the screen. A sheet (or raised card) that was already open stays put:
    // it only slides up when it first opens, and keeps where it was scrolled to.
    const sheetKey = sheet ? sheetKind || "sheet" : null;
    const oldBody = root.querySelector(".sheet-body"), oldCard = root.querySelector(".card-big");
    const scrolls = [oldBody ? oldBody.scrollTop : 0, oldCard ? oldCard.scrollTop : 0];
    const nowMs = Date.now();
    const recent = toasts.filter((x) => nowMs - x.at < TOAST_MS).slice(-3);

    const hud = h("div", { class: "hud" },
      h("div", { class: "hud-top" },
        playerStrip(view, s),
        h("div", { class: "hud-top-right" },
          fsBtn,
          h("button", { class: "icon-btn help-btn", "aria-label": t("help.title"), title: t("help.title"), onclick: () => setUI({ sheet: ui.sheet === "help" ? null : "help", panel: null, leaving: false }) }, "?"),
          h("button", { class: "icon-btn", "aria-label": t("menu"), title: t("menu"), onclick: () => setUI({ sheet: ui.sheet === "menu" ? null : "menu", panel: null, leaving: false }) }, "☰"))),
      h("div", { class: "banner" + (myTurn || (mode && isPlayer) || (p && isPlayer) ? " mine" : "") },
        diceChips(view),
        h("span", {}, headline),
        ui.mode && !ui.mode.sheet && h("button", { class: "small", onclick: () => setUI({ mode: null, panel: null, knight: null, place: null }) }, t("cancel")),
        view.winner !== null && s.you === s.host && h("button", { class: "small primary", onclick: () => send({ t: "newGame" }) }, t("newGame"))),
      recent.length > 0 && h("ul", { class: "toasts", "aria-live": "polite" }, recent.map((x) =>
        h("li", { style: "animation-delay:" + -Math.round(nowMs - x.at) + "ms" }, x.text))),
      h("div", { class: "hud-bottom" },
        offerBits.length > 0 && h("div", { class: "offers" }, offerBits),
        sheet && h("section", { class: "sheet" + (sheetKey === lastSheet ? " steady" : ""), role: "dialog", "aria-label": sheetTitle || headline },
          (sheetTitle || closable) && h("header", {}, h("h2", {}, sheetTitle || ""), closable && h("button", { class: "icon-btn", "aria-label": t("cancel"), onclick: closeSheet }, "✕")),
          h("div", { class: "sheet-body" }, sheet)),
        // Just above the dock: Tempest's track (in Tempest's Fury) and your progress or lore
        // cards side by side, the cards tucked under the dock; the track goes up a line if a
        // narrow screen can't fit both.
        h("div", { class: "dock-top" }, longshipBar(view), isPlayer && cardSlot(view, me)),
        isPlayer && h("div", { class: "dock clan", style: clanSett(s.seats[me]) }, handTiles(view, pl), dockBtns),
        !isPlayer && role === "player" && view.winner === null && claimBox(s)),
    );

    const raised = isPlayer && ui.card != null && !(p && p.panel) ? cardPreview(view, me, ui.card) : null;
    if (!raised) ui.card = null;
    const cardKey = raised ? ui.card : null;
    if (raised && cardKey === lastCard) raised.classList.add("steady");
    // Photo mode: just the island, no chits, signs, panels or text; a shutter and a way out
    // float over it (they're not in the picture, which is taken from the 3D view alone).
    if (ui.photo && w3) {
      w3.setPhotoMode(true);
      mount("game photo-mode", stage, photoBar(w3));
      lastSheet = lastCard = null;
      return;
    }
    if (w3) w3.setPhotoMode(false);
    mount("game" + (role === "board" ? " tv" : "") + (w3 ? "" : " no3d"), stage, hud, raised);
    if (sureEl) root.append(sureEl); // the floating ✓ and ✕ ride over the redrawn table
    if (sheetKey !== null && sheetKey === lastSheet) { const b = root.querySelector(".sheet-body"); if (b) b.scrollTop = scrolls[0]; }
    if (cardKey !== null && cardKey === lastCard) { const c = root.querySelector(".card-big"); if (c) c.scrollTop = scrolls[1]; }
    lastSheet = sheetKey;
    lastCard = cardKey;
  }

  // The rolling dice (showRoll, below): how long they tumble, how long they rest, their pips.
  const ROLL_LAND = 750, ROLL_HOLD = 1500;
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  let rollShow = null;
  let sureEl = null, sureAt = null; // the floating ✓ and ✕ (sureButtons) and the spot they're for
  let clericNext = false; // a Cleric was just played: Gloom's next move is her being driven off
  let inkCtx = null; // inkCentre's measuring canvas
  // (Nothing declared with let or const may go below this return: it would never be set.)

  return {
    update(next) {
      const key = (v) => JSON.stringify([v.turn && v.turn.n, v.turn && v.turn.rolled, v.pending, v.setup, v.winner]);
      const changed = !snap || key(next.view) !== key(snap.view);
      const prevView = snap && snap.view;
      snap = next;
      // Tempest on the 3D board: she passes over when she comes (the wards that were charged
      // fire at her if they held), and breaks each tower lost. Told before the redraw, so a
      // struck tower is still standing when she arrives.
      if (world) for (const e of next.events || []) {
        if (e.t === "attack") {
          const wards = prevView ? Object.entries(prevView.pieces.k || {}).filter(([, k]) => k.active).map(([at, k]) => ({ at, level: k.level })) : [];
          world.tempestPass(wards, e.defense >= e.strength);
        } else if (e.t === "cityLost") world.strike(e.at, e.p);
        // A Cleric (the card, or a ward sent to drive her off) is followed by a move of
        // Gloom: that move is a rout in the Cleric's light, not her usual sweep.
        else if ((e.t === "playDev" && e.card === "knight") || e.t === "chase") clericNext = true;
        else if (e.t === "robber" || e.t === "pirate" || e.t === "turn") {
          if (e.t === "robber" && clericNext && world.chaseGloom) world.chaseGloom();
          clericNext = false;
        }
      }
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
      if (changed) ui = { ...ui, mode: null, panel: null, knight: null, sheet: ui.sheet === "menu" ? "menu" : null, // the menu stays open while others play
         confirm: null, place: null, target: null, card: null, bag: {}, bag2: {} };
      draw();
      const roll = (next.events || []).find((e) => e.t === "roll");
      if (roll) showRoll(roll, next.view);
      flyCards(next.events || [], next.view, next.you);
      cameraFor(next.events || []);
      if (audio) soundFor(next.events || [], next.you);
    },
  };

  // ---------- sounds for what happened ----------
  function soundFor(events, me) {
    let built = false, traded = false, played = false;
    for (const e of events) {
      if (e.t === "roll") audio.roll(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ROLL_LAND / 1000); // in step with the dice on screen
      else if (e.t === "build" && !built) { built = true; audio.build(); }
      else if (e.t === "discover") setTimeout(() => audio.card(4), 200); // a bright note: land ho
      else if (e.t === "summit") setTimeout(() => audio.card(5), 200); // the top of the volcano
      else if (e.t === "robber") audio.reiver();
      else if (e.t === "pirate") audio.kraken(); // splashes and a growl, in step with the dive on screen
      else if (e.t === "longships") audio.longships();
      else if (e.t === "attack") {
        audio.attack(); // Tempest strikes...
        if (e.defense >= e.strength) setTimeout(() => audio.tempestBeaten(), 1600); // ...and if the wards drive her off, the pipes
      }
      else if (e.t === "win") audio.win();
      else if ((e.t === "playDev" || e.t === "playProgress") && !played) { played = true; audio.playCard(); }
      else if ((e.t === "trade" || e.t === "bankTrade") && !traded) { traded = true; audio.trade(); }
      else if (e.t === "turn" && e.p === me && role === "player") setTimeout(() => audio.yourTurn(), 250);
    }
  }

  // ---------- the dice, rolled across the middle of the screen ----------
  // Every roll (anyone's) tumbles two dice in across the table for a moment, lands them on
  // their faces with the total beneath, then clears: a cue that the turn has moved on.
  // Drawn over everything but never in the way (no taps); the toast says it for screen readers.
  function dieFace(el, n) {
    el.replaceChildren(...Array.from({ length: 9 }, (_, i) => h("i", { class: PIPS[n].includes(i) ? "pip" : "" })));
  }
  // Nudge text so its ink (not its line box) sits in the middle of its box: the serif's
  // old-style numbers ride high or dip low, so the offset is measured, digit by digit.
  function inkCentre(el) {
    const cs = getComputedStyle(el), size = parseFloat(cs.fontSize);
    inkCtx = inkCtx || document.createElement("canvas").getContext("2d");
    inkCtx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    const m = inkCtx.measureText(el.textContent);
    if (!m.fontBoundingBoxAscent) return; // an older browser: leave it as laid out
    const base = (size - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent; // baseline, from the top of the line
    const dy = size / 2 - (base + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2);
    const dx = m.width / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
    el.style.transform = "translate(" + dx.toFixed(1) + "px, " + dy.toFixed(1) + "px)";
  }
  function showRoll(e, view) {
    if (document.hidden) return;
    if (rollShow) rollShow.remove();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const red = h("div", { class: "rs-die red" }), yellow = h("div", { class: "rs-die yellow" });
    const ev = e.event && h("div", { class: "rs-die event e-" + e.event }, e.event === "ship" ? tempestFace() : t("track." + e.event).slice(0, 1));
    const digits = h("span", {}, String(e.total));
    const total = h("div", { class: "rs-total" + (e.total === 7 ? " seven" : "") }, digits);
    const who = view.players[e.p] ? h("div", { class: "rs-who" }, view.players[e.p].name) : null;
    const box = h("div", { class: "roll-show" + (calm ? " landed" : ""), "aria-hidden": "true" },
      h("div", { class: "rs-dice" }, red, yellow, ev), total, who);
    rollShow = box;
    document.body.append(box);
    inkCentre(digits);
    const land = () => { dieFace(red, e.red); dieFace(yellow, e.yellow); box.classList.add("landed"); };
    if (calm) land();
    else {
      // Each face flickers only while its die is in the air. From the moment it touches the
      // table (rs-tumble's 55%, rs-tumble-2's 58% in style.css) it shows its final face, which
      // then turns with the die through its last spin and settles with it.
      const rnd = () => 1 + Math.floor(Math.random() * 6);
      const spins = [[red, e.red, 0.55], [yellow, e.yellow, 0.58]].map(([el, n, at]) => {
        dieFace(el, rnd());
        const spin = setInterval(() => dieFace(el, rnd()), 80);
        setTimeout(() => { clearInterval(spin); dieFace(el, n); }, ROLL_LAND * at);
        return spin;
      });
      setTimeout(() => { spins.forEach(clearInterval); if (rollShow === box) land(); }, ROLL_LAND);
    }
    setTimeout(() => box.classList.add("out"), ROLL_LAND + ROLL_HOLD);
    setTimeout(() => { box.remove(); if (rollShow === box) rollShow = null; }, ROLL_LAND + ROLL_HOLD + 400);
  }

  // ---------- cards flying round the table ----------
  // Everyone sees what visible cards others receive: harvests fly from the hex that
  // produced them, trades between players, robberies as "?" (only the two players
  // involved learn what was taken), hidden cards (lore, progress) always as "?".
  function flyCards(events, view, me) {
    if (!events.length || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const w = world, flights = [];
    const center = () => ({ x: innerWidth / 2, y: innerHeight * 0.32 });
    const chip = (p) => {
      const el = document.querySelector(`.pchip[data-p="${p}"]`);
      if (!el) return center();
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, el };
    };
    // Your own cards land in your hand; others' on their chip.
    const target = (p, k) => {
      if (p === me && role === "player") {
        const el = k ? document.querySelector(`.dock .tile.c-${k}`) : document.querySelector(".dock .hand-cards") || document.querySelector(".dock");
        if (el) {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, el };
        }
      }
      return chip(p);
    };
    const add = (from, to, k, n = 1) => {
      for (let i = 0; i < Math.min(n, 6); i++) flights.push({ from, to, k });
    };
    for (const e of events) {
      if (e.t === "produce") {
        const total = view.turn && view.turn.dice && view.turn.dice.total;
        const left = e.got.map((g) => ({ ...g }));
        for (const h of view.board.hexes) {
          const key = hexKey(h.q, h.r);
          if (h.n !== total || key === view.board.robber || !PRODUCES[h.t]) continue;
          const from = w ? w.hexOnScreen(key) : center();
          for (const v of hexCorners(h.q, h.r)) {
            const b = view.pieces.v[v];
            if (!b) continue;
            const res = PRODUCES[h.t], comm = view.rules.knights && b.kind === "tower" ? COMMODITY[h.t] : null;
            const want = [[res, b.kind === "tower" && !comm ? 2 : 1], ...(comm ? [[comm, 1]] : [])];
            for (const [k, n] of want) {
              const m = Math.min(n, left[b.owner][k] || 0);
              left[b.owner][k] = (left[b.owner][k] || 0) - m;
              add(from, target(b.owner, k), k, m);
            }
          }
        }
      } else if (e.t === "gold") {
        const total = view.turn && view.turn.dice && view.turn.dice.total;
        const g = view.board.hexes.find((h) => h.t === "gold" && h.n === total);
        const from = g && w ? w.hexOnScreen(hexKey(g.q, g.r)) : center();
        for (const [k, n] of Object.entries(e.pick || {})) add(from, target(e.p, k), k, n);
      } else if (e.t === "steal" && e.from != null) {
        // A theft gets a moment of its own: the card lifts out of the victim's hand (or off
        // their chip), swells up in the middle of the screen, then flies to the thief.
        const known = e.card && e.card !== "resource" && e.card !== "commodity" ? e.card : null;
        flights.push({ from: target(e.from, known), to: target(e.p, known), k: known, via: { x: innerWidth / 2, y: innerHeight * 0.4 } });
      } else if (e.t === "trade") {
        for (const [k, n] of Object.entries(e.give || {})) add(chip(e.p), target(e.with, k), k, n);
        for (const [k, n] of Object.entries(e.get || {})) add(chip(e.with), target(e.p, k), k, n);
      } else if (e.t === "bankTrade") {
        for (const [k, n] of Object.entries(e.give || {})) add(target(e.p, k), center(), k, n);
        for (const [k, n] of Object.entries(e.get || {})) add(center(), target(e.p, k), k, n);
      } else if (e.t === "buyDev" || e.t === "progressDraw") {
        add(center(), target(e.p, null), null);
      } else if (e.t === "discard") {
        add(chip(e.p), center(), null, e.n);
      }
    }
    // After a roll, the harvest waits for the dice to land, so it reads as their result.
    // A theft waits for Gloom to land on her new tile, too.
    const after = (events.some((e) => e.t === "roll") ? ROLL_LAND : 0) + (events.some((e) => e.t === "robber") ? 700 : 0);
    flights.slice(0, 24).forEach((f, i) => launch(f, after + i * 70, i));
  }

  function launch({ from, to, k, via }, delay, i = 0) {
    const el = document.createElement("div");
    el.className = "fly-card" + (k ? " c-" + k : " secret") + (via ? " stolen" : "");
    if (k && iconFor(k)) el.innerHTML = iconFor(k);
    else el.textContent = "?";
    el.setAttribute("aria-hidden", "true");
    document.body.append(el);
    const dx = to.x - from.x, dy = to.y - from.y, lift = -Math.min(120, 40 + Math.hypot(dx, dy) * 0.25);
    const at = (p, s, more = {}) => ({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s})`, ...more });
    const anim = via ? el.animate([
      at(from, 0.5, { opacity: 0, easing: "cubic-bezier(.2,.7,.3,1)" }),
      at(via, 1.9, { opacity: 1, offset: 0.3, easing: "ease-in-out" }),
      at(via, 1.9, { opacity: 1, offset: 0.55, easing: "cubic-bezier(.5,0,.6,1)" }),
      at(to, 0.6, { opacity: 0.9 }),
    ], { duration: 1300, delay, fill: "both" }) : el.animate([
      { transform: `translate(${from.x}px, ${from.y}px) translate(-50%, -50%) scale(0.4)`, opacity: 0 },
      { transform: `translate(${from.x + dx * 0.15}px, ${from.y + dy * 0.15 + lift * 0.4}px) translate(-50%, -50%) scale(1.1)`, opacity: 1, offset: 0.18 },
      { transform: `translate(${from.x + dx * 0.55}px, ${from.y + dy * 0.55 + lift}px) translate(-50%, -50%) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${to.x}px, ${to.y}px) translate(-50%, -50%) scale(0.6)`, opacity: 0.9 },
    ], { duration: 820, delay, easing: "cubic-bezier(.4,.1,.3,1)", fill: "both" });
    anim.onfinish = () => {
      if (audio) audio.card(i); // each landing card plucks the next note up
      el.remove();
      const t2 = to.el && document.contains(to.el) ? to.el : null;
      if (t2) {
        t2.classList.remove("bump");
        void t2.offsetWidth; // restart the little bounce
        t2.classList.add("bump");
      }
    };
  }
}
