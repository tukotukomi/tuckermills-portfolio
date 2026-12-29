// Hearth & Highlands: home screen, lobby (seats, rules, QR join) and, for now, a
// simple live scoreboard while the game runs. The table screens come next.

import { connect, playerId } from "./net.js";
import { createAccount } from "./tuko-account.js";
import { codeRoom, roomCode, showCode, newCode, readCode } from "./codes.js";
import { SERVER, TUKO_FIREBASE } from "./config.js";
import { t } from "./lang.js";
import { createTable } from "./table.js";
import { SCENARIOS } from "./engine/boards.js";
import { createAudio } from "./audio.js";
import { applyTheme, getTheme, setTheme } from "./theme.js";
import { AVATARS, avatarById } from "./avatar-list.js";
import { fullscreenButton } from "./fullscreen.js";
import * as stats from "./stats.js";
const fsBtn = fullscreenButton("icon-btn"); // one button, pinned to the top-right corner of each screen
const corner = () => fsBtn && h("div", { class: "corner-tools" }, fsBtn);

applyTheme();

const NAME_KEY = "highlands.name";
const AVATAR_KEY = "highlands.avatar";
const myAvatar = () => avatarById(localStorage.getItem(AVATAR_KEY) || "betty").id;
const OUTFIT_KEY = "highlands.outfit";
const myOutfit = () => (localStorage.getItem(OUTFIT_KEY) === "highland" ? "highland" : "everyday");
// The Highland dress switch, under the character picker.
function outfitToggle(highland, onToggle) {
  return h("label", { class: "check outfit-toggle" },
    h("input", { type: "checkbox", checked: highland, onchange: (e) => onToggle(e.target.checked) }),
    h("span", {}, t("outfit.highland")));
}
const app = document.getElementById("app");
const statusEl = document.getElementById("status");
const params = new URLSearchParams(location.search);
const room = params.get("room");
const role = params.get("board") ? "board" : "player";

let net = null;
// The table you last sat at, so closing the app (or a crash) never loses your game: the
// start screen offers it back, and the server has kept your seat. Cleared when you leave
// the table on purpose, when its game is won, or when it's gone.
const LAST_KEY = "highlands.lastTable";
const LAST_MS = 14 * 24 * 3600 * 1000; // as long as the server keeps a quiet table
function lastTable() {
  try {
    const last = JSON.parse(localStorage.getItem(LAST_KEY) || "null");
    return last && roomCode(last.room) && Date.now() - last.at < LAST_MS ? last : null;
  } catch (e) {
    return null;
  }
}
// The seat you hold at each table is known by a player id. It's this device's own id,
// unless you picked the table up from another device through your account: then it's
// the id of the seat you hold there, kept here per table (the last few).
const SEATS_KEY = "highlands.seats";
function seatIds() {
  try { return JSON.parse(localStorage.getItem(SEATS_KEY) || "{}") || {}; } catch (e) { return {}; }
}
const seatId = (r) => seatIds()[r] || playerId();
function keepSeatId(r, pid) {
  const all = seatIds();
  delete all[r];
  if (pid && pid !== playerId()) all[r] = pid;
  localStorage.setItem(SEATS_KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-8))));
}
// Sent over from Farm Hop's Game Lounge, signed in there with the same Tuko account: the
// seat you hold at this table, in the link's #seat= (never the query, so it isn't sent to
// the server that serves the page). Kept like a seat picked up through the account.
{
  const seat = new URLSearchParams(location.hash.slice(1)).get("seat");
  if (seat && roomCode(room) && /^[A-Za-z0-9_-]{8,64}$/.test(seat)) keepSeatId(room, seat);
  if (seat) history.replaceState(null, "", location.pathname + location.search);
}
function rememberTable(s) {
  if (role !== "player" || s.you < 0) return;
  if (s.t === "game" && s.view.winner !== null) return forgetTable();
  const was = lastTable(), playing = s.t === "game";
  localStorage.setItem(LAST_KEY, JSON.stringify({ room, at: Date.now(), playing }));
  if (!was || was.room !== room || was.playing !== playing) account && account.changed();
}
function forgetTable(which = null) {
  const last = lastTable();
  if (!last || (which && last.room !== which)) return;
  localStorage.removeItem(LAST_KEY);
  account && account.changed();
}

// Signed in with Google (the Tuko account shared with Farm Hop), your last table and
// the seat you hold there follow you to your other devices: sign in on a phone and the
// start screen offers the game you were playing on the laptop. Your statistics go along:
// what's on the account is { table: { room, pid, playing } | null, games: "..." } (games:
// stats.js's records as one string, since only whole top-level values are compared).
const account = TUKO_FIREBASE && role === "player" ? createAccount({
  app: "highlands",
  config: TUKO_FIREBASE,
  read() {
    const last = lastTable();
    return { table: last ? { room: last.room, pid: seatId(last.room), playing: !!last.playing } : null, games: stats.pack() };
  },
  write(data) {
    if (!takeTable(data && data.table)) localStorage.removeItem(LAST_KEY);
    stats.mergeIn(data && data.games);
    if (account && stats.pack() !== (data && data.games)) account.changed(); // this device had games the account didn't
    if (!room) home(); // on the start screen: show the game just brought over
  },
  fresh: (data) => !data.table, // nothing here yet: take the account's game as it is
}) : null;
// A table from the account, kept as this device's last one (if it's sound).
function takeTable(tb) {
  if (!tb || !roomCode(tb.room) || !/^[A-Za-z0-9_-]{8,64}$/.test(tb.pid || "")) return false;
  keepSeatId(tb.room, tb.pid);
  localStorage.setItem(LAST_KEY, JSON.stringify({ room: tb.room, at: Date.now(), playing: !!tb.playing }));
  return true;
}
// Both this device and the account moved on: the statistics are simply put together. Only
// two different tables are worth asking about (accountCard); otherwise settle it quietly.
let settled = null;
if (account) account.on((st) => {
  if (st.user) stats.useOwner(st.user.uid);
  const c = st.conflict;
  if (!c || c === settled) return;
  settled = c; // (once each, so a failed save doesn't try for ever)
  stats.mergeIn(c.account && c.account.games);
  const here = c.device.table, there = c.account && c.account.table;
  if (here && there && here.room !== there.room) return;
  if (!here && there && !room) takeTable(there);
  setTimeout(() => account.keep("device"));
});
let snap = null; // last snapshot from the server
let errorMsg = "";
let table = null; // the game table, once a game is running
const audio = createAudio(); // music and sounds (silent until the first tap)
// A soft click for every button.
app.addEventListener("click", (e) => { if (e.target.closest("button")) audio.tap(); });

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

function themeToggle() {
  const next = getTheme() === "dark" ? "light" : "dark";
  return h("button", { class: "small theme-toggle", onclick: () => { setTheme(next); render(); if (!room) home(); } }, t("theme." + next));
}

// ---------- the 3D stage and the character picker ----------
// The stage (lobby3d.js, with three.js) loads in the background; until it's ready, or
// without WebGL, the picker and seat list still work on their own.
let stage = null, stageFailed = false;
import("./lobby3d.js").then((m) => {
  try { stage = m.createLobbyStage(); } catch (e) { stageFailed = true; console.warn("3D lobby unavailable", e); }
  if (!room) home(); else render();
}).catch((e) => { stageFailed = true; console.warn("3D lobby unavailable", e); });

function stageCard(people) {
  if (!stage) return null;
  stage.set(people);
  return stage.el;
}
let pickerScroll = null; // keep the row where the player left it between redraws
function avatarPicker(selected, onPick) {
  const row = h("div", { class: "picker-row", role: "radiogroup", "aria-label": t("chooseAvatar"), onscroll: () => (pickerScroll = row.scrollLeft) });
  setTimeout(() => {
    const on = row.querySelector(".on");
    if (pickerScroll != null) row.scrollLeft = pickerScroll;
    else if (on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2;
  });
  row.append(...AVATARS.map((av) =>
    h("button", {
      class: "av-btn" + (av.id === selected ? " on" : ""), role: "radio", "aria-checked": String(av.id === selected),
      style: `--major:${av.major};--minor:${av.minor}`, onclick: () => onPick(av.id),
    }, h("span", { class: "av-dots", "aria-hidden": "true" }), h("span", { class: "av-name" }, av.name))));
  return row;
}

// Leave this table: tell the server (a bot takes over in a game), then go home.
function leaveTable() {
  // Only someone with a seat has one to hand over; a watcher (or a TV) just goes.
  if (snap && snap.you >= 0) net.send({ t: "leave" });
  forgetTable(room);
  setTimeout(() => {
    net.close();
    const u = new URL(location.href);
    u.search = "";
    location.href = u.toString();
  }, 350);
}

// Character portraits (portraits.js), drawn in the background, for the badge on the home page.
let portraitMod = null;
const portraitsReady = import("./portraits.js").then((m) => (portraitMod = m)).catch(() => {});
// Whether the home page's full character picker (3D figure, list, Highland dress) is open.
let charOpen = false;
// Your character in brief, by the theme button: their portrait chit, name and two colours
// on a ground of their own tartan, and a button to open the full picker.
function heroChar() {
  const av = avatarById(myAvatar()), highland = myOutfit() === "highland";
  const img = h("img", { alt: "" });
  const fill = () => { const src = portraitMod && portraitMod.portrait(av.id, highland); if (src) img.src = src; return !!src; };
  if (!fill()) portraitsReady.then(() => { if (!fill() && portraitMod) { const off = portraitMod.onPortraits(() => { if (fill()) off(); }); } });
  const rgb = (hex) => { const n = parseInt(hex.replace("#", ""), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };
  // A pill as wide as the cards, framed in their tartan (thick at the ends, a thin band top
  // and bottom), its middle the page's own colour so the text reads; it stays at the top
  // of the screen as the page scrolls.
  // Once it's stuck to the top, a slim title bar shows above it and its tartan stretches
  // across the whole window (see stickyWatch).
  return h("div", { class: "hero-sticky" }, h("div", { class: "mini-title", "aria-hidden": "true" }, t("title")),
   h("div", { class: "hero-char", style: `--pc:${av.major};--cm:${rgb(av.major)};--cd:${rgb(av.minor)}` },
    h("div", { class: "hero-char-in" },
      h("span", { class: "pface" }, img),
      h("span", { class: "hc-text" },
        h("b", {}, av.name),
        h("span", { class: "av-dots", "aria-hidden": "true", style: `--major:${av.major};--minor:${av.minor}` })),
      h("button", { class: "small change-btn", "aria-haspopup": "dialog", "aria-label": t("char.changeFull"),
        onclick: () => { charOpen = true; pickerScroll = null; home(); } }, swapIcon(), t("char.change")))));
}
// Is the pill stuck to the top? Then mark its holder (title bar on, tartan full width).
// One listener for the page; it looks the holder up each time, as home() redraws it.
let stickyWatching = false;
function stickyWatch() {
  if (stickyWatching) return;
  stickyWatching = true;
  const check = () => {
    const el = document.querySelector(".hero-sticky");
    if (!el) return;
    const top = parseFloat(getComputedStyle(el).top) || 0;
    el.classList.toggle("stuck", scrollY > 0 && el.getBoundingClientRect().top <= top + 0.5);
  };
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", check);
  requestAnimationFrame(check);
}
// The character picker, as a card over the page: the 3D figure (swipe it, or use the
// arrows, to step through the characters), the row of characters to tap, Highland dress,
// and Done. Tapping outside the card or pressing Escape closes it too.
// It's built once: choosing a character turns the 3D carousel to them and updates the
// name, the row and the pill behind where they are, without redrawing anything.
function charPopup() {
  const list = AVATARS, ids = list.map((a) => a.id);
  let i = Math.max(0, ids.indexOf(myAvatar()));
  const close = () => { charOpen = false; home(); };
  const nameEl = h("p", { class: "cp-name" }, list[i].name);
  // The pill behind the card, redrawn on its own (keeping whether it's stuck to the top).
  const refreshPill = () => {
    const old = document.querySelector(".hero-sticky");
    if (!old) return;
    const fresh = heroChar();
    fresh.classList.toggle("stuck", old.classList.contains("stuck"));
    old.replaceWith(fresh);
  };
  const choose = (j) => {
    i = (j + list.length) % list.length;
    localStorage.setItem(AVATAR_KEY, ids[i]);
    if (stage && stage.carouselTo) stage.carouselTo(i);
    nameEl.textContent = list[i].name;
    [...row.children].forEach((b, k) => { b.classList.toggle("on", k === i); b.setAttribute("aria-checked", String(k === i)); });
    const btn = row.children[i];
    if (btn) row.scrollTo({ left: btn.offsetLeft - row.clientWidth / 2 + btn.clientWidth / 2, behavior: "smooth" });
    refreshPill();
  };
  pickerScroll = null; // open with the chosen one in the middle of the row
  const row = avatarPicker(ids[i], (id) => choose(ids.indexOf(id)));
  if (stage && stage.carousel) stage.carousel(ids, i, myOutfit() === "highland"); // (an older cached stage has no carousel: the picker still works without it)
  const scene = h("div", { class: "cp-scene" },
    stage ? stage.el : "",
    h("button", { class: "icon-btn cp-step cp-prev", "aria-label": t("char.prev"), onclick: () => choose(i - 1) }, "‹"),
    h("button", { class: "icon-btn cp-step cp-next", "aria-label": t("char.next"), onclick: () => choose(i + 1) }, "›"));
  // Swipe the scene to change character. The scene keeps hold of the finger (pointer
  // capture), and a swipe counts as soon as it has moved far enough, so it doesn't matter
  // where the finger is lifted (usually outside the picture).
  let sx = null;
  scene.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    sx = e.clientX;
    try { scene.setPointerCapture(e.pointerId); } catch (err) {}
  });
  scene.addEventListener("pointermove", (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 40) { sx = null; choose(i + (dx < 0 ? 1 : -1)); }
  });
  const endSwipe = () => (sx = null);
  scene.addEventListener("pointerup", endSwipe);
  scene.addEventListener("pointercancel", endSwipe);
  // Tapping the dim background closes the card, but only a tap that began there too (a
  // swipe that ends outside the card is still a swipe).
  let downOnBack = false;
  return h("div", { class: "char-pop", role: "dialog", "aria-modal": "true", "aria-label": t("chooseAvatar"),
    onpointerdown: (e) => (downOnBack = e.target === e.currentTarget),
    onclick: (e) => { if (e.target === e.currentTarget && downOnBack) close(); downOnBack = false; } },
    h("section", { class: "card stack char-pop-card" },
      h("div", { class: "cp-head" }, h("h2", {}, t("chooseAvatar")),
        h("button", { class: "icon-btn", "aria-label": t("char.done"), onclick: close }, "✕")),
      scene,
      nameEl,
      row,
      outfitToggle(myOutfit() === "highland", (on) => {
        localStorage.setItem(OUTFIT_KEY, on ? "highland" : "everyday");
        if (stage && stage.carousel) stage.carousel(ids, i, on); // everyone in (or out of) Highland dress
        refreshPill();
      }),
      h("button", { class: "primary", onclick: close }, t("char.done"))));
}
addEventListener("keydown", (e) => { if (e.key === "Escape" && (charOpen || statsOpen) && homeShown) { charOpen = statsOpen = false; home(); } });

// ---------- your statistics ----------
let statsOpen = false;
const statTile = (value, label, big = false) => h("div", { class: "stat" + (big ? " big" : "") }, h("dd", {}, String(value)), h("dt", {}, label));
// In the "you" card: the three that matter most, and a way to the rest.
function statsRow() {
  const s = stats.summary();
  return h("div", { class: "stats-row" },
    h("dl", { class: "stat-grid" }, statTile(s.played, t("stats.played")), statTile(s.won, t("stats.won")), statTile(s.rate + "%", t("stats.rate"))),
    h("button", { class: "small", onclick: () => { statsOpen = true; home(); } }, t("stats.all")));
}
function statsPopup() {
  const s = stats.summary();
  const close = () => { statsOpen = false; home(); };
  const n = (x) => x.toLocaleString("en");
  const kinds = Object.entries(s.kinds).filter(([, k]) => k.played);
  const counts = [...Object.entries(s.counts), ["drove", s.drove]].filter(([k, v]) => v || ["roads", "crofts", "towers", "trades", "cards"].includes(k));
  return h("div", { class: "char-pop", role: "dialog", "aria-modal": "true", "aria-label": t("stats.title"),
    onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h("section", { class: "card stack char-pop-card stats-card" },
      h("div", { class: "cp-head" }, h("h2", {}, t("stats.title")),
        h("button", { class: "icon-btn", "aria-label": t("stats.close"), onclick: close }, "✕")),
      h("dl", { class: "stat-grid" },
        statTile(n(s.played), t("stats.played"), true), statTile(n(s.won), t("stats.won"), true), statTile(s.rate + "%", t("stats.rate"), true),
        statTile(s.streak, t("stats.streak")), statTile(s.bestStreak, t("stats.bestStreak")), statTile(s.quickest ?? "–", t("stats.quickest")),
        statTile(s.bestScore, t("stats.bestScore")), statTile(s.average, t("stats.average"))),
      s.played ? [
        h("h3", {}, t("stats.done")),
        h("dl", { class: "stat-lines" }, counts.map(([k, v]) => h("div", {}, h("dt", {}, t("stats." + k)), h("dd", {}, n(v))))),
        h("h3", {}, t("stats.kinds")),
        h("dl", { class: "stat-lines" }, kinds.map(([k, v]) => h("div", {}, h("dt", {}, t("stats.kind." + k)), h("dd", {}, t("stats.wonOf", { won: n(v.won), played: n(v.played) }))))),
      ] : "",
      h("p", { class: "hint" }, t("stats.hint")),
      h("button", { class: "primary", onclick: close }, t("stats.close"))));
}
// Two arrows chasing round a circle: "change".
function swapIcon() {
  const el = h("span", { class: "swap-icon", "aria-hidden": "true" });
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14-4.6L4 8.5"/><path d="M4 3.5v5h5"/><path d="M4 13a8 8 0 0 0 14 4.6l2-2.1"/><path d="M20 20.5v-5h-5"/></svg>';
  return el;
}

// ---------- screens ----------
function home() {
  const name = h("input", { id: "name", maxlength: 24, autocomplete: "nickname", value: localStorage.getItem(NAME_KEY) || "" });
  const go = (asBoard) => {
    if (name.value.trim()) localStorage.setItem(NAME_KEY, name.value.trim());
    const u = new URL(location.href);
    u.search = "";
    u.searchParams.set("room", codeRoom(newCode())); // named after a code friends can type in
    if (asBoard) u.searchParams.set("board", "1");
    location.href = u.toString();
  };
  const me = () => ({ key: "me", avatar: myAvatar(), highland: myOutfit() === "highland", name: name.value.trim() || t("you"), ready: null, color: avatarById(myAvatar()).major, me: true });
  const pick = (id) => {
    localStorage.setItem(AVATAR_KEY, id);
    if (name.value.trim()) localStorage.setItem(NAME_KEY, name.value.trim());
    home();
  };
  name.addEventListener("change", () => stage && stage.set([me()]));
  // Join a friend's table by its code (handy in the Home Screen app, where links and
  // the camera open Safari instead).
  const codeIn = h("input", { id: "code", maxlength: 7, autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
    placeholder: "ABC-DEF", "aria-describedby": "codeNote", class: "code-input" });
  const missing = params.get("nocode");
  const note = h("p", { id: "codeNote", class: "hint", role: "status" }, missing ? t("code.none", { code: showCode(missing) }) : "");
  const join = (e) => {
    e.preventDefault();
    if (name.value.trim()) localStorage.setItem(NAME_KEY, name.value.trim());
    const code = readCode(codeIn.value);
    if (!code) {
      note.textContent = t("code.bad");
      audio.error();
      return;
    }
    const u = new URL(location.href);
    u.search = "";
    u.searchParams.set("room", codeRoom(code));
    u.searchParams.set("join", "1"); // only join a table that's there; don't start a new one
    location.href = u.toString();
  };
  codeIn.addEventListener("input", () => (note.textContent = ""));
  homeShown = true;
  const last = lastTable();
  const resume = last && h("section", { class: "card stack resume-card" },
    h("h2", {}, t("resume.title")),
    h("p", {}, t(last.playing ? "resume.game" : "resume.lobby", { code: showCode(roomCode(last.room)) })),
    h("div", { class: "row" },
      h("button", { class: "primary", onclick: () => {
        const u = new URL(location.href);
        u.search = "";
        u.searchParams.set("room", last.room);
        u.searchParams.set("join", "1"); // if the table has gone meanwhile, say so rather than start an empty one
        location.href = u.toString();
      } }, t("resume.go")),
      h("button", { onclick: () => { forgetTable(); home(); } }, t("resume.forget"))));
  app.replaceChildren(
    h("header", { class: "hero" }, h("h1", {}, t("title")), h("p", {}, t("tagline")), corner()),
    heroChar(),
    resume || "",
    ...youCard(name),
    h("section", { class: "card stack" },
      h("h2", {}, t("startGame")),
      h("button", { class: "primary", onclick: () => go(false) }, t("newTable")),
      h("p", { class: "hint" }, t("newTableHint")),
      h("button", { onclick: () => go(true) }, t("boardScreen")),
      h("p", { class: "hint" }, t("boardScreenHint")),
    ),
    h("form", { class: "card stack", onsubmit: join },
      h("label", { for: "code" }, t("code.join")),
      h("div", { class: "row code-row" }, codeIn, h("button", { class: "primary", type: "submit" }, t("code.go"))),
      note),
  );
  // The character picker floats over the page (which holds still beneath it).
  if (charOpen) app.append(charPopup());
  else if (statsOpen) app.append(statsPopup());
  document.body.classList.toggle("modal-open", charOpen || statsOpen);
  stickyWatch();
  if (!name.value && !charOpen && !statsOpen) name.focus();
}

// Sign in with Google, so your game follows you to your other devices.
let homeShown = false;
if (account) account.on(() => { if (!room && homeShown) home(); });
// inner: the sign-in line alone (no card of its own), to sit in the "you" card.
function accountCard(inner = false) {
  if (!account) return null;
  const st = account.state, c = st.conflict;
  if (c) { // this device and the account each have a different game: which one?
    const code = (d) => (d && d.table && roomCode(d.table.room) ? showCode(roomCode(d.table.room)) : "–");
    return h("section", { class: "card stack resume-card" },
      h("h2", {}, t("acct.which")),
      h("p", {}, t("acct.whichText", { here: code(c.device), there: code(c.account) })),
      h("div", { class: "row" },
        h("button", { class: "primary", onclick: () => account.keep("account") }, t("acct.keepAccount", { code: code(c.account) })),
        h("button", { onclick: () => account.keep("device") }, t("acct.keepDevice", { code: code(c.device) }))));
  }
  if (!st.ready) return null;
  if (!st.user) {
    account.prepare(); // load sign-in now, so the tap opens Google straight away
    return h(inner ? "div" : "section", { class: (inner ? "" : "card ") + "account-row" },
      h("p", { class: "hint" }, t("acct.why")),
      h("button", { onclick: () => account.signIn().catch((e) => { console.warn(e); errorFlash(t("acct.failed")); }) }, t("acct.signIn")));
  }
  return h(inner ? "div" : "section", { class: (inner ? "" : "card ") + "account-row" },
    h("p", { class: "hint" }, t(st.status === "error" ? "acct.error" : "acct.in", { name: st.user.name || st.user.email })),
    h("button", { class: "small", onclick: () => account.signOut() }, t("acct.signOut")));
}
// You: your name, and signing in with Google (to pick your game up on another device).
// If the account and this device each have a different game, that question gets its own
// card above.
function youCard(nameInput) {
  const field = h("div", { class: "stack name-field" }, h("label", { for: "name" }, t("yourName")), nameInput);
  const c = account && account.state.conflict ? accountCard() : null;
  return [c || "", h("section", { class: "card stack you-card" }, field, statsRow(), c ? "" : accountCard(true) || "")];
}
function errorFlash(msg) {
  const n = document.getElementById("codeNote");
  if (n) n.textContent = msg;
  audio.error();
}

function seatList(s) {
  return h("ul", { class: "seats" }, s.seats.map((seat, i) => h("li", { class: seat.online ? "" : "away" },
    h("span", { class: "dot", "aria-hidden": "true", style: seat.color ? "background:" + seat.color : null }),
    h("span", { class: "who" }, seat.name, h("small", { class: "av-of" }, " · " + avatarById(seat.avatar).name)),
    h("span", { class: "tag" + (seat.ready ? " ok" : "") }, seat.ready ? "✓ " + t("ready.yes") : t("ready.no")),
    i === s.host && h("span", { class: "tag" }, t("host")),
    seat.bot && h("span", { class: "tag" }, t("bot")),
    i === s.you && h("span", { class: "tag me" }, t("you")),
    !seat.online && h("span", { class: "tag" }, t("offline")),
    !snap.view && s.you === s.host && i !== s.you && s.you >= 0 &&
      h("button", { class: "small", onclick: () => net.send({ t: "removeSeat", seat: i }) }, t("remove")),
  )));
}

function rulesBox(s) {
  const isHost = s.you >= 0 && s.you === s.host;
  const r = s.rules;
  const set = (patch) => {
    const next = { ...r, ...patch };
    if (patch.sea !== undefined) next.scenario = next.sea ? "ulster" : "base";
    if (!next.sea) next.koth = false;
    // King of the Hill is what opens Volcanic Ruin: turned off there, the map goes back to the first.
    if (!next.koth && SCENARIOS[next.scenario] && SCENARIOS[next.scenario].needsKoth) next.scenario = "ulster";
    net.send({ t: "setRules", rules: next });
  };
  const box = (key, label) => h("label", { class: "check" },
    h("input", { type: "checkbox", checked: r[key], disabled: !isHost, onchange: (e) => set({ [key]: e.target.checked }) }), label);
  const maps = r.sea ? ["ulster", "innsegall", "westerocean", "haar", "minch", "hunters", "brasil", "volcano"] : ["base"];
  const desc = (key) => (t(key) === key ? null : t(key)); // a description line, where there is one
  return h("section", { class: "card stack rules" },
    h("h2", {}, t("rules")),
    box("sea", t("ruleSea")),
    box("knights", t("ruleKnights")),
    r.sea && box("koth", t("ruleKoth")), // King of the Hill: opens Volcanic Ruin (greyed out without it)
    h("label", { id: "map-label" }, t("map")),
    richSelect({
      id: "map", labelledBy: "map-label", value: r.scenario, disabled: !isHost || maps.length < 2, onchange: (v) => set({ scenario: v }),
      options: maps.map((m) => ({
        value: m, label: t("map." + m), desc: desc("mapDesc." + m),
        disabled: !!(SCENARIOS[m] && SCENARIOS[m].needsKoth && !r.koth), note: SCENARIOS[m] && SCENARIOS[m].needsKoth && !r.koth ? t("needsKoth") : null,
      })),
    }),
    h("label", { id: "bots-label" }, t("botLevel")),
    richSelect({
      id: "bots", labelledBy: "bots-label", value: r.bots || "easy", disabled: !isHost, onchange: (v) => set({ bots: v }),
      options: ["easy", "medium", "hard"].map((l) => ({ value: l, label: t("bots." + l), desc: t("botsDesc." + l) })),
    }),
  );
}

// A dropdown whose options each carry a line of description under their name (a native
// <select> can't). Plain DOM, nothing running while it's shut: a button showing the
// choice, and a list that opens under it. Taps, clicks and keys (arrows, Enter, Escape);
// screen readers hear a listbox. The lobby redraws whenever anyone does anything, so
// which one is open is kept in richOpen and reopened after a redraw.
let richOpen = null;
function richSelect({ id, value, options, disabled, onchange, labelledBy }) {
  const cur = options.find((o) => o.value === value) || options[0];
  const wrap = h("div", { class: "rselect" });
  const btn = h("button", { type: "button", id, class: "rselect-btn", disabled: !!disabled, "aria-haspopup": "listbox", "aria-expanded": "false", "aria-labelledby": labelledBy ? labelledBy + " " + id : null },
    h("span", { class: "rselect-label" }, cur ? cur.label : ""), h("span", { class: "rselect-caret", "aria-hidden": "true" }, "▾"));
  const items = options.map((o) => h("li", {
    role: "option", class: (o.value === value ? "on " : "") + (o.disabled ? "off" : ""), tabindex: o.disabled ? null : "-1",
    "aria-selected": o.value === value ? "true" : "false", "aria-disabled": o.disabled ? "true" : null,
    onclick: () => { if (!o.disabled) choose(o); },
  }, h("span", { class: "rselect-name" }, o.label), o.desc && h("small", {}, o.desc), o.note && h("small", { class: "note" }, o.note)));
  const list = h("ul", { class: "rselect-list", role: "listbox", "aria-labelledby": labelledBy || null, hidden: true }, items);
  const open = (focus = true) => {
    for (const other of document.querySelectorAll(".rselect-list")) if (other !== list) other.hidden = true;
    list.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    richOpen = id;
    if (focus) (items[options.indexOf(cur)] && !cur.disabled ? items[options.indexOf(cur)] : items.find((li) => !li.classList.contains("off")))?.focus();
  };
  const close = (refocus = true) => {
    list.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (richOpen === id) richOpen = null;
    if (refocus) btn.focus();
  };
  const choose = (o) => { close(); if (o.value !== value) onchange(o.value); };
  btn.addEventListener("click", () => (list.hidden ? open() : close()));
  btn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); } });
  list.addEventListener("keydown", (e) => {
    const live = items.filter((li) => !li.classList.contains("off"));
    const at = live.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      live[(at + (e.key === "ArrowDown" ? 1 : -1) + live.length) % live.length]?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      document.activeElement.click();
    } else if (e.key === "Escape" || e.key === "Tab") close(e.key === "Escape");
  });
  wrap.append(btn, list);
  if (richOpen === id && !disabled) queueMicrotask(() => open(false)); // still open across a redraw
  return wrap;
}
// A tap anywhere else shuts an open dropdown.
document.addEventListener("pointerdown", (e) => {
  if (!richOpen || e.target.closest(".rselect")) return;
  for (const l of document.querySelectorAll(".rselect-list")) l.hidden = true;
  for (const b of document.querySelectorAll(".rselect-btn")) b.setAttribute("aria-expanded", "false");
  richOpen = null;
});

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
  const allReady = s.seats.every((st) => st.ready);
  const mine = s.you >= 0 ? s.seats[s.you] : null;
  const people = s.seats.map((st, i) => ({ key: st.name + (st.bot ? ":bot" : ""), avatar: st.avatar, highland: st.highland, name: st.name, ready: st.ready, color: st.color, me: i === s.you }));
  app.replaceChildren(
    h("header", { class: "bar" }, h("h1", {}, t("title")), h("div", { class: "row bar-tools" }, themeToggle()), corner()),
    h("div", { class: "lobby" + (role === "board" ? " board" : "") },
      h("section", { class: "card stack stage-card wide" },
        stageCard(people),
        mine && h("h2", {}, t("chooseAvatar")),
        mine && avatarPicker(mine.avatar, (id) => {
          localStorage.setItem(AVATAR_KEY, id);
          net.send({ t: "setAvatar", avatar: id });
        }),
        mine && outfitToggle(!!mine.highland, (on) => {
          localStorage.setItem(OUTFIT_KEY, on ? "highland" : "everyday");
          net.send({ t: "setOutfit", outfit: on ? "highland" : "everyday" });
        }),
        mine && h("button", { class: "ready-btn" + (mine.ready ? "" : " primary"), "aria-pressed": String(!!mine.ready),
          onclick: () => net.send({ t: "ready", ready: !mine.ready }) }, mine.ready ? t("unready") : "✓ " + t("readyUp")),
        mine && h("button", { class: "small leave-btn", onclick: leaveTable }, t("leave.lobby"))),
      h("section", { class: "card join" }, h("h2", {}, t("joinHint")), qrBox(link),
        roomCode(room) && h("p", { class: "code-show" }, h("small", {}, t("code.orType")), h("b", {}, showCode(roomCode(room)))),
        h("p", { class: "link" }, h("code", {}, link), " ", copyBtn)),
      h("section", { class: "card stack" },
        h("h2", {}, t("seats")),
        seatList(s),
        role === "player" && s.you < 0 && (s.seats.length < 4
          ? h("button", { onclick: () => net.send({ t: "sit", name: localStorage.getItem(NAME_KEY) || "", avatar: myAvatar() }) }, t("sit"))
          : h("p", { class: "hint" }, t("watching"))),
        isHost && s.seats.length < 4 && h("button", { onclick: () => net.send({ t: "addBot" }) }, t("addBot")),
        isHost
          ? h("button", { class: "primary", disabled: s.seats.length < 2 || !allReady, onclick: () => net.send({ t: "start" }) },
            s.seats.length < 2 ? t("needTwo") : !allReady ? t("needReady") : t("start"))
          : h("p", { class: "hint" }, t("waitHost", { name: hostName })),
      ),
      rulesBox(s),
    ),
  );
}

function gameScreen(s) {
  if (!table) {
    app.replaceChildren();
    table = createTable(app, { send: (o) => net.send(o), role, audio, onLeave: leaveTable, myName: () => localStorage.getItem(NAME_KEY) || "",
      code: roomCode(room) ? showCode(roomCode(room)) : null });
  }
  table.update(s);
}

function render() {
  if (!snap) return;
  if (snap.t === "lobby") {
    table = null;
    lobby(snap);
  } else gameScreen(snap);
  app.querySelector(".error")?.remove();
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
    avatar: myAvatar,
    outfit: myOutfit,
    pid: role === "player" ? seatId(room) : null,
    join: params.has("join"),
    onStatus: setStatus,
    onMessage(msg) {
      if (msg.t === "nocode") { // a typed code with no table behind it: back to the start, saying so
        net.close();
        forgetTable(room);
        const u = new URL(location.href);
        u.search = "";
        u.searchParams.set("nocode", roomCode(room) || "");
        location.replace(u.toString());
        return;
      }
      if (msg.t === "error") {
        errorMsg = msg.msg;
        audio.error();
        render();
        setTimeout(() => {
          errorMsg = "";
          render();
        }, 4000);
        return;
      }
      if (params.has("join")) { // in: the code worked, so a reload needn't ask again
        const u = new URL(location.href);
        u.searchParams.delete("join");
        history.replaceState(null, "", u);
      }
      snap = msg;
      if (role === "player" && stats.record(msg) && account) account.changed();
      rememberTable(msg);
      render();
    },
  });
  // Exposed for testing in the console until the table screens exist.
  window.highlands = { send: (o) => net.send(o), get snap() { return snap; }, get table() { return table; } }; // for tests
}
