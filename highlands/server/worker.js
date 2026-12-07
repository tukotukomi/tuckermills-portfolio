// Hearth & Highlands game server (Cloudflare Worker + Durable Object).
//
// Each table is one Durable Object that runs the rules engine itself, so no player's
// device holds the whole game: hands stay private, anyone can drop and reconnect, and
// remote play needs no "host" screen to stay open.
//
//   wss://<worker>/room/<roomId>?role=player&pid=<id the device keeps>&name=<name>
//   wss://<worker>/room/<roomId>?role=board       (a shared TV/computer screen)
//
// Client -> server: JSON messages handled by RoomCore.message ({t:"act", action}, ...).
// Server -> client: {t:"lobby"|"game", ...} snapshots (each player sees only their own
// cards), {t:"error", msg}. Both sides send "ping" every ~25 s and get "pong".

import { RoomCore } from "./room.js";
import { RuleError } from "../engine/game.js";

const ALLOWED_ORIGINS = ["https://tuckermills.com", "https://www.tuckermills.com"];
// Local development pages (the portfolio's static server picks a free port).
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

const ROOM_ID = /^[A-Za-z0-9_-]{10,64}$/;
const PID = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_MESSAGE = 8192;
const MAX_PER_SECOND = 20;
const BOT_DELAY_MS = 900;
const IDLE_DELETE_MS = 14 * 24 * 3600 * 1000;

export default {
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
  },
};

export class Table {
  constructor(state) {
    this.state = state;
    this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.core = null;
    this.recent = new WeakMap();
  }

  async load() {
    if (!this.core) this.core = new RoomCore(await this.state.storage.get("room"));
    return this.core;
  }

  async save() {
    await this.state.storage.put("room", this.core.d);
  }

  conns() {
    return this.state.getWebSockets().map((ws) => ({ ws, ...(ws.deserializeAttachment() || {}) }));
  }

  broadcast(events) {
    const conns = this.conns();
    const online = new Set(conns.filter((c) => c.role === "player").map((c) => c.pid));
    for (const c of conns) this.send(c.ws, this.core.snapshotFor(c, events, online));
  }

  send(ws, obj) {
    try {
      ws.send(JSON.stringify(obj));
    } catch (e) {}
  }

  async schedule() {
    // Bots move every BOT_DELAY_MS, or once people have had their time to answer a bot's offer.
    const delay = this.core.botsPending() ? Math.max(BOT_DELAY_MS, this.core.botWaitMs()) : IDLE_DELETE_MS;
    await this.state.storage.setAlarm(Date.now() + delay);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get("role");
    const pid = role === "player" ? url.searchParams.get("pid") : "board-" + Math.random().toString(36).slice(2);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    await this.load();
    // The same device reconnecting replaces its old connection.
    if (role === "player") {
      for (const c of this.conns()) {
        if (c.pid === pid) try { c.ws.close(4000, "replaced"); } catch (e) {}
      }
    }
    // Joining by a typed code: if nobody has opened this table, say so instead of quietly
    // starting a new one under a mistyped code.
    if (url.searchParams.get("join") === "1" && !this.core.d.seats.length && !this.core.d.game && !this.conns().length) {
      server.accept();
      server.send(JSON.stringify({ t: "nocode" }));
      server.close(4004, "no such table");
      return new Response(null, { status: 101, webSocket: client });
    }
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ pid, role });
    this.core.hello({ pid, role }, url.searchParams.get("name"), url.searchParams.get("avatar"), url.searchParams.get("outfit"));
    await this.save();
    this.broadcast([]);
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== "string") return;
    if (message.length > MAX_MESSAGE) return ws.close(1009, "message too large");
    const now = Date.now();
    const stamps = (this.recent.get(ws) || []).filter((t) => now - t < 1000);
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
    // No bots to move: an alarm here means the table has sat idle for a long time.
    if (Date.now() - this.core.d.active >= IDLE_DELETE_MS && !this.conns().length) {
      await this.state.storage.deleteAll();
      this.core = null;
      return;
    }
    await this.schedule();
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch (e) {}
    await this.load();
    const conns = this.conns().filter((c) => c.ws !== ws);
    const online = new Set(conns.filter((c) => c.role === "player").map((c) => c.pid));
    for (const c of conns) this.send(c.ws, this.core.snapshotFor(c, [], online));
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }
}
