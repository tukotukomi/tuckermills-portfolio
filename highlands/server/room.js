// One Hearth & Highlands table: seats, rules, the game itself and the bots.
//
// Plain JavaScript with no Cloudflare APIs, so it runs the same inside the Durable
// Object (worker.js) and in Node tests. Everything it keeps is in `this.d`, a JSON
// object the worker saves after every change.
//
// A connection is { pid, role } where role is "player" (a seat, or a would-be seat)
// or "board" (a shared screen: sees the table, never a hand).

import { createGame, apply, viewFor, eventsFor, waitingOn, RuleError } from "../engine/game.js";
import { botStep, respondToOffer, makeRandom, BOT_LEVELS } from "../engine/bot.js";
import { SCENARIOS } from "../engine/boards.js";
import { AVATAR_IDS, pieceColors } from "../avatar-list.js";

export const MAX_SEATS = 4;
// A bot that offers a trade gives the people at the table this long to answer before it
// moves on (confirms with a bot, takes it back or ends its turn).
export const OFFER_WAIT_MS = 5000;
const NAME_MAX = 24;
const BOT_NAMES = ["Morag", "Eòghann", "Sorcha", "Tormod", "Ailsa", "Ruairidh"];

const cleanAvatar = (a, fallback = "betty") => (AVATAR_IDS.includes(a) ? a : fallback);
const cleanName = (n, fallback) => {
  const s = String(n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, NAME_MAX);
  return s || fallback;
};

export class RoomCore {
  constructor(data) {
    this.d = data || {
      seats: [], // { pid, name, bot, avatar, ready }
      host: null, // pid
      rules: { sea: false, knights: false, koth: false, scenario: "base", bots: "easy" },
      game: null,
      botSeed: Math.floor(Math.random() * 2 ** 31),
      botSteps: 0,
      botTurn: 0,
      botTurnSteps: 0,
      created: Date.now(),
      active: Date.now(),
    };
  }

  // What each seat has done this game, for the players' statistics (stats.js): counted here
  // from the events, so nobody misses any by being away. d.gameId names the game.
  tally(events) {
    const d = this.d;
    if (!d.gameId) d.gameId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10); // (a game begun before this was counted)
    if (!d.tally) d.tally = [];
    const add = (p, what) => {
      if (!Number.isInteger(p)) return;
      const c = d.tally[p] || (d.tally[p] = {});
      c[what] = (c[what] || 0) + 1;
    };
    const BUILT = { road: "roads", ship: "roads", croft: "crofts", tower: "towers", knight: "wards" };
    for (const e of events) {
      if (e.t === "build" && BUILT[e.what]) add(e.p, BUILT[e.what]);
      else if (e.t === "trade") { add(e.p, "trades"); add(e.with, "trades"); }
      else if (e.t === "playDev" || e.t === "playProgress") add(e.p, "cards");
      else if (e.t === "discover") add(e.p, "lands");
      else if (e.t === "attack" && e.defense >= e.strength) e.contrib.forEach((x, i) => { if (x > 0) add(i, "tempest"); });
    }
  }

  seatOf(pid) {
    return this.d.seats.findIndex((s) => !s.bot && s.pid === pid);
  }

  // A connection arrived. Takes a free seat while in the lobby (with the character the
  // device last chose).
  hello(conn, name, avatar, outfit) {
    this.d.active = Date.now();
    if (conn.role !== "player") return;
    const i = this.seatOf(conn.pid);
    if (i >= 0) {
      const seat = this.d.seats[i];
      if (!this.d.game && name) seat.name = cleanName(name, seat.name);
      if (!this.d.game && avatar) seat.avatar = cleanAvatar(avatar, seat.avatar);
      if (!this.d.game && outfit != null) seat.highland = outfit === "highland";
    } else if (!this.d.game && this.d.seats.length < MAX_SEATS) {
      this.d.seats.push({ pid: conn.pid, name: cleanName(name, "Player " + (this.d.seats.length + 1)), bot: false, avatar: cleanAvatar(avatar), highland: outfit === "highland", ready: false });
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
    const need = (c, m) => {
      if (!c) throw new RuleError(m);
    };
    switch (msg.t) {
      case "rename":
        need(seat >= 0 && lobby, "Not now");
        d.seats[seat].name = cleanName(msg.name, d.seats[seat].name);
        return { events: [] };
      case "sit":
        need(conn.role === "player" && lobby && seat < 0, "Can't sit down now");
        need(d.seats.length < MAX_SEATS, "The table is full");
        d.seats.push({ pid: conn.pid, name: cleanName(msg.name, "Player " + (d.seats.length + 1)), bot: false, avatar: cleanAvatar(msg.avatar), ready: false });
        if (!d.host) d.host = conn.pid;
        return { events: [] };
      case "setAvatar":
        need(seat >= 0 && lobby, "Not now");
        need(AVATAR_IDS.includes(msg.avatar), "Unknown character");
        d.seats[seat].avatar = msg.avatar;
        return { events: [] };
      case "setOutfit":
        need(seat >= 0 && lobby, "Not now");
        d.seats[seat].highland = msg.outfit === "highland";
        return { events: [] };
      case "ready":
        need(seat >= 0 && lobby, "Not now");
        d.seats[seat].ready = !!msg.ready;
        return { events: [] };
      case "setRules": {
        need(isHost && lobby, "Only the host can change the rules");
        const r = msg.rules || {};
        const sea = !!r.sea, knights = !!r.knights;
        let scenario = String(r.scenario || (sea ? "ulster" : "base"));
        need(SCENARIOS[scenario] && !!SCENARIOS[scenario].sea === sea, "That map doesn't fit those rules");
        const koth = !!r.koth && sea; // King of the Hill (sea rules): what opens Volcanic Ruin
        need(!SCENARIOS[scenario].needsKoth || koth, "That map needs King of the Hill on");
        const bots = BOT_LEVELS.includes(r.bots) ? r.bots : "easy"; // how hard the bots play
        const next = { sea, knights, koth, scenario, bots };
        const changed = JSON.stringify(d.rules) !== JSON.stringify(next);
        d.rules = next;
        // New rules: everyone looks again before saying they're ready.
        if (changed) for (const st of d.seats) if (!st.bot) st.ready = false;
        return { events: [] };
      }
      case "addBot": {
        need(isHost && lobby, "Only the host can add bots");
        need(d.seats.length < MAX_SEATS, "The table is full");
        const used = new Set(d.seats.map((s) => s.name));
        const name = BOT_NAMES.find((n) => !used.has(n + " (bot)")) || "Bot";
        // Bots pick a character nobody at the table has yet, and are always ready.
        const free = AVATAR_IDS.filter((a) => !d.seats.some((st) => st.avatar === a));
        const avatar = (free.length ? free : AVATAR_IDS)[Math.floor(Math.random() * (free.length || AVATAR_IDS.length))];
        d.seats.push({ pid: "bot" + d.seats.length + "-" + Date.now(), name: name + " (bot)", bot: true, avatar, highland: Math.random() < 0.5, ready: true });
        return { events: [] };
      }
      case "removeSeat": {
        const i = msg.seat;
        need(lobby && Number.isInteger(i) && i >= 0 && i < d.seats.length, "No such seat");
        need(isHost || i === seat, "Only the host can do that");
        d.seats.splice(i, 1);
        this.fixHost();
        return { events: [] };
      }
      case "start": {
        need(isHost && lobby, "Only the host can start");
        need(d.seats.length >= 2, "You need at least two players");
        need(d.seats.every((st) => st.bot || st.ready), "Everyone needs to be ready");
        // Random seating order, so the host isn't always first.
        const seed = Math.floor(Math.random() * 2 ** 32);
        const order = d.seats.map((s, i) => [Math.random(), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
        d.seats = order;
        d.game = createGame({ players: d.seats.map((s) => ({ name: s.name })), seed, ...d.rules });
        d.botTurn = 0;
        d.botTurnSteps = 0;
        d.gameId = null;
        d.tally = [];
        this.tally([]);
        return { events: [{ t: "start" }] };
      }
      case "act": {
        need(!lobby, "The game hasn't started");
        need(seat >= 0, "You're watching this game");
        need(msg.action && typeof msg.action === "object", "Bad action");
        const r = apply(d.game, seat, msg.action);
        d.game = r.state;
        this.tally(r.events);
        return { events: r.events };
      }
      // Leaving: in the lobby the seat is simply freed; in a game a bot takes over the seat
      // (pieces, cards, character and colour stay), so the game carries on.
      case "leave": {
        need(seat >= 0, "You're not at this table");
        if (lobby) d.seats.splice(seat, 1);
        else {
          const st = d.seats[seat];
          const name = st.name.replace(/ \(bot\)$/, "") + " (bot)";
          d.seats[seat] = { ...st, pid: "bot-left-" + seat + "-" + Date.now(), name, bot: true, ready: true, vacated: true };
          if (d.game.players[seat]) d.game.players[seat].name = name;
        }
        this.fixHost();
        // Nobody left but bots: close the table rather than let them play on alone.
        if (!d.seats.some((st) => !st.bot)) {
          d.seats = [];
          d.game = null;
          d.host = null;
        }
        return { events: [] };
      }
      // Someone joining a game under way takes over a seat a player left.
      case "claim": {
        need(!lobby && conn.role === "player" && seat < 0, "Can't take a seat now");
        const i = msg.seat;
        need(Number.isInteger(i) && d.seats[i] && d.seats[i].bot && d.seats[i].vacated, "That seat isn't free");
        const name = cleanName(msg.name, "Player " + (i + 1));
        d.seats[i] = { pid: conn.pid, name, bot: false, avatar: d.seats[i].avatar, highland: d.seats[i].highland, ready: true };
        if (d.game.players[i]) d.game.players[i].name = name;
        if (d.tally) d.tally[i] = {}; // what the last player did isn't theirs
        this.fixHost();
        return { events: [] };
      }
      case "newGame":
        need(isHost && d.game && d.game.winner !== null, "Only after a game ends");
        d.game = null;
        for (const st of d.seats) if (!st.bot) st.ready = false;
        return { events: [] };
      default:
        need(false, "Unknown message");
    }
  }

  // The host is a person at the table; if they've gone, the next person takes over.
  fixHost() {
    if (!this.d.host || this.seatOf(this.d.host) < 0) {
      const first = this.d.seats.find((st) => !st.bot);
      this.d.host = first ? first.pid : null;
    }
  }

  // Bots still to move? (The worker paces them with an alarm.)
  botsPending() {
    const g = this.d.game;
    if (!g || g.winner !== null) return false;
    if (g.offer && !g.pending.length && this.d.seats.some((s, i) => s.bot && i !== g.offer.from && g.offer.resp[i] === undefined)) return true;
    return waitingOn(g).some((i) => this.d.seats[i].bot);
  }

  // The clock (tests turn it by hand).
  now() {
    return Date.now();
  }
  // Note when a new trade offer goes up, so people get their time to answer it.
  noteOffer() {
    const g = this.d.game, o = g && g.offer;
    const key = o ? JSON.stringify([g.turn && g.turn.n, o.from, o.give, o.get]) : null;
    if (key !== this.d.offerKey) {
      this.d.offerKey = key;
      this.d.offerAt = this.now();
    }
  }
  // How much longer a bot's own offer stays up for people still to answer (0: not waiting).
  botWaitMs() {
    const d = this.d, g = d.game, o = g && g.offer;
    if (!o || g.pending.length || !d.seats[o.from] || !d.seats[o.from].bot) return 0;
    const undecided = d.seats.some((st, i) => !st.bot && i !== o.from && o.resp[i] === undefined);
    if (!undecided) return 0;
    this.noteOffer();
    return Math.max(0, OFFER_WAIT_MS - (this.now() - d.offerAt));
  }

  // How hard this table's bots play (the host picks it in the lobby; older tables: easy).
  botLevel() {
    const l = this.d.rules && this.d.rules.bots;
    return BOT_LEVELS.includes(l) ? l : "easy";
  }

  // One bot move. Returns its events, or null if no bot had anything to do (or the bot
  // whose turn it is is giving people time to answer its offer: see botWaitMs).
  botWork() {
    const d = this.d, g = d.game;
    if (!this.botsPending()) return null;
    this.noteOffer();
    const rnd = makeRandom(d.botSeed + d.botSteps++);
    if (g.offer && !g.pending.length) {
      for (let i = 0; i < d.seats.length; i++) {
        if (!d.seats[i].bot) continue;
        const a = respondToOffer(g, i, rnd, this.botLevel());
        if (a) {
          const r = apply(g, i, a);
          d.game = r.state;
          this.tally(r.events);
          return r.events;
        }
      }
    }
    const who = waitingOn(g).find((i) => d.seats[i].bot);
    if (who === undefined) return null;
    if (g.offer && g.offer.from === who && this.botWaitMs() > 0) return null;
    if (g.turn && g.turn.n !== d.botTurn) {
      d.botTurn = g.turn.n;
      d.botTurnSteps = 0;
    }
    const r = botStep(g, who, rnd, d.botTurnSteps++, null, this.botLevel());
    if (!r) return null;
    d.game = r.state;
    this.tally(r.events);
    this.noteOffer(); // a new offer starts its clock now
    return r.events;
  }

  // What one connection should receive now.
  snapshotFor(conn, events, online) {
    const d = this.d;
    const seat = conn.role === "player" ? this.seatOf(conn.pid) : -1;
    const colors = pieceColors(d.seats.map((s) => cleanAvatar(s.avatar)));
    const seats = d.seats.map((s, i) => ({
      name: s.name, bot: s.bot, online: s.bot || online.has(s.pid),
      avatar: cleanAvatar(s.avatar), highland: !!s.highland, ready: !!(s.bot || s.ready), color: colors[i],
      vacated: !!s.vacated, // a bot holding a seat someone left: a newcomer may take it over
    }));
    const base = { seats, host: this.seatOf(d.host), you: seat, rules: d.rules };
    if (!d.game) return { t: "lobby", ...base };
    const out = { t: "game", ...base, view: viewFor(d.game, seat), events: eventsFor(events || [], seat) };
    // The game's over: what this player did in it, for their statistics.
    if (d.game.winner !== null && seat >= 0 && d.gameId) out.result = { id: d.gameId, tally: (d.tally && d.tally[seat]) || {} };
    return out;
  }
}
