// Hearth & Highlands: home screen, lobby (seats, rules, QR join) and, for now, a
// simple live scoreboard while the game runs. The table screens come next.

import { connect, randomId } from "./net.js";
import { SERVER } from "./config.js";
import { t } from "./lang.js";

const NAME_KEY = "highlands.name";
const app = document.getElementById("app");
const statusEl = document.getElementById("status");
const params = new URLSearchParams(location.search);
const room = params.get("room");
const role = params.get("board") ? "board" : "player";

let net = null;
let snap = null; // last snapshot from the server
let errorMsg = "";

// ---------- tiny DOM helper ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

function joinLink() {
  const u = new URL(location.href);
  u.search = "";
  u.searchParams.set("room", room);
  return u.toString();
}

let qrLib = null;
function loadQr() {
  if (qrLib) return qrLib;
  qrLib = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "vendor/qrcode.js";
    s.onload = () => resolve(window.qrcode);
    s.onerror = reject;
    document.head.append(s);
  });
  return qrLib;
}
function qrBox(link) {
  const box = h("div", { class: "qr", role: "img", "aria-label": t("joinHint") });
  loadQr().then((qrcode) => {
    const qr = qrcode(0, "M");
    qr.addData(link);
    qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  }).catch(() => (box.textContent = link));
  return box;
}

// ---------- screens ----------
function home() {
  const name = h("input", { id: "name", maxlength: 24, autocomplete: "nickname", value: localStorage.getItem(NAME_KEY) || "" });
  const go = (asBoard) => {
    if (name.value.trim()) localStorage.setItem(NAME_KEY, name.value.trim());
    const u = new URL(location.href);
    u.search = "";
    u.searchParams.set("room", randomId(12));
    if (asBoard) u.searchParams.set("board", "1");
    location.href = u.toString();
  };
  app.replaceChildren(
    h("header", { class: "hero" }, h("h1", {}, t("title")), h("p", {}, t("tagline"))),
    h("section", { class: "card stack" },
      h("label", { for: "name" }, t("yourName")), name,
      h("button", { class: "primary", onclick: () => go(false) }, t("newTable")),
      h("p", { class: "hint" }, t("newTableHint")),
      h("button", { onclick: () => go(true) }, t("boardScreen")),
      h("p", { class: "hint" }, t("boardScreenHint")),
    ),
  );
  name.focus();
}

function seatList(s) {
  return h("ul", { class: "seats" }, s.seats.map((seat, i) => h("li", { class: seat.online ? "" : "away" },
    h("span", { class: "dot", "aria-hidden": "true" }),
    h("span", { class: "who" }, seat.name),
    i === s.host && h("span", { class: "tag" }, t("host")),
    seat.bot && h("span", { class: "tag" }, t("bot")),
    i === s.you && h("span", { class: "tag me" }, t("you")),
    !seat.online && h("span", { class: "tag" }, t("offline")),
    !snap.view && (s.you === s.host || i === s.you) && s.you >= 0 &&
      h("button", { class: "small", onclick: () => net.send({ t: "removeSeat", seat: i }) }, t("remove")),
  )));
}

function rulesBox(s) {
  const isHost = s.you >= 0 && s.you === s.host;
  const r = s.rules;
  const set = (patch) => {
    const next = { ...r, ...patch };
    if (patch.sea !== undefined) next.scenario = next.sea ? "ulster" : "base";
    net.send({ t: "setRules", rules: next });
  };
  const box = (key, label) => h("label", { class: "check" },
    h("input", { type: "checkbox", checked: r[key], disabled: !isHost, onchange: (e) => set({ [key]: e.target.checked }) }), label);
  const maps = r.sea ? ["ulster", "innsegall", "westerocean"] : ["base"];
  return h("section", { class: "card stack" },
    h("h2", {}, t("rules")),
    box("sea", t("ruleSea")),
    box("knights", t("ruleKnights")),
    h("label", { for: "map" }, t("map")),
    h("select", { id: "map", disabled: !isHost || maps.length < 2, onchange: (e) => set({ scenario: e.target.value }) },
      maps.map((m) => h("option", { value: m, selected: m === r.scenario }, t("map." + m)))),
  );
}

function lobby(s) {
  const isHost = s.you >= 0 && s.you === s.host;
  const hostName = s.seats[s.host] ? s.seats[s.host].name : "";
  const link = joinLink();
  const copyBtn = h("button", { class: "small", onclick: async () => {
    try {
      await navigator.clipboard.writeText(link);
      copyBtn.textContent = t("copied");
    } catch (e) {}
  } }, t("copyLink"));
  app.replaceChildren(
    h("header", { class: "bar" }, h("h1", {}, t("title"))),
    h("div", { class: "lobby" + (role === "board" ? " board" : "") },
      h("section", { class: "card join" }, h("h2", {}, t("joinHint")), qrBox(link), h("p", { class: "link" }, h("code", {}, link), " ", copyBtn)),
      h("section", { class: "card stack" },
        h("h2", {}, t("seats")),
        seatList(s),
        role === "player" && s.you < 0 && (s.seats.length < 4
          ? h("button", { onclick: () => net.send({ t: "sit", name: localStorage.getItem(NAME_KEY) || "" }) }, t("sit"))
          : h("p", { class: "hint" }, t("watching"))),
        isHost && s.seats.length < 4 && h("button", { onclick: () => net.send({ t: "addBot" }) }, t("addBot")),
        isHost
          ? h("button", { class: "primary", disabled: s.seats.length < 2, onclick: () => net.send({ t: "start" }) },
            s.seats.length < 2 ? t("needTwo") : t("start"))
          : h("p", { class: "hint" }, t("waitHost", { name: hostName })),
      ),
      rulesBox(s),
    ),
  );
}

// Temporary: live scoreboard while the table screens are being built.
function scoreboard(s) {
  const g = s.view;
  const cur = g.setup ? g.setup.order[g.setup.i] : g.turn.player;
  const line = g.winner !== null
    ? t("winner", { name: g.players[g.winner].name })
    : g.setup ? t("setupOf", { name: g.players[cur].name }) : `${t("turnOf", { name: g.players[cur].name })} · ${t("turnN", { n: g.turn.n })}`;
  app.replaceChildren(
    h("header", { class: "bar" }, h("h1", {}, t("title"))),
    h("section", { class: "card stack" },
      h("p", { class: "hint" }, t("tableSoon")),
      h("h2", {}, line),
      h("ul", { class: "seats" }, g.players.map((p, i) => h("li", { class: i === cur ? "current" : "" },
        h("span", { class: "who" }, p.name),
        h("span", { class: "tag" }, t("vp", { n: p.vp })),
        h("span", { class: "tag" }, t("cards", { n: p.cards })),
        i === s.you && h("span", { class: "tag me" }, t("you")),
      ))),
      g.winner !== null && s.you === s.host && h("button", { class: "primary", onclick: () => net.send({ t: "newGame" }) }, t("newGame")),
    ),
  );
}

function render() {
  if (!snap) return;
  if (snap.t === "lobby") lobby(snap);
  else scoreboard(snap);
  if (errorMsg) app.append(h("p", { class: "error", role: "alert" }, errorMsg));
}

function setStatus(st) {
  if (st === "open") {
    statusEl.hidden = true;
    return;
  }
  statusEl.hidden = false;
  statusEl.replaceChildren(t(st));
  if (st === "replaced") statusEl.append(" ", h("button", { class: "small", onclick: () => net.reopen() }, t("rejoin")));
}

if (!room) home();
else {
  net = connect({
    server: SERVER,
    room,
    role,
    name: localStorage.getItem(NAME_KEY) || "",
    onStatus: setStatus,
    onMessage(msg) {
      if (msg.t === "error") {
        errorMsg = msg.msg;
        render();
        setTimeout(() => {
          errorMsg = "";
          render();
        }, 4000);
        return;
      }
      snap = msg;
      render();
    },
  });
  // Exposed for testing in the console until the table screens exist.
  window.highlands = { send: (o) => net.send(o), get snap() { return snap; } };
}
