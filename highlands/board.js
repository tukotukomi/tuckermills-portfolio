// Draws the Hearth & Highlands board as SVG from a player's view of the game.
//
//   renderBoard(view, { select })  ->  <svg>
//   select = { kind: "vertex" | "edge" | "hex", ids: Set, onPick(id), picked: Set }
//
// One hex has radius 1 in board units; the viewBox fits the whole map.

import { hexKey, hexCorners, hexToPixel, cornerToPixel, buildTopology } from "./engine/hex.js";
import { t } from "./lang.js";

const NS = "http://www.w3.org/2000/svg";
export const PLAYER_COLORS = ["#b8352f", "#2f5fa8", "#efe8d6", "#d9822b"];
const PLAYER_EDGE = ["#5d1712", "#142f5c", "#6b6355", "#6d3d0c"];
// Each game's colours come from the players' characters (see avatar-list.js). The arrays
// are changed in place, so everything that reads them (chips, the flat board) follows.
export function setPlayerColors(cols) {
  (cols || []).forEach((c, i) => {
    if (!c) return;
    PLAYER_COLORS[i] = c;
    const n = parseInt(c.slice(1), 16), d = (v) => Math.round(v * 0.45);
    PLAYER_EDGE[i] = "#" + ((d(n >> 16) << 16) | (d((n >> 8) & 255) << 8) | d(n & 255)).toString(16).padStart(6, "0");
  });
}
const TERRAIN = {
  pine: "#3f6b3a", quarry: "#e6e8e6", glen: "#9cc06a", rigs: "#2c6a6e", crags: "#373340",
  moor: "#a98bb0", gold: "#d8a821", sea: "#3d5a6c", fog: "#4a4866",
};
const RES_COLOR = { timber: "#3f6b3a", limestone: "#e8e9e6", chicken: "#9cc06a", oats: "#1e8fd6", stone: "#8e4fd6", any: "#f4efe4" };

function el(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const k of kids) if (k) e.append(k);
  return e;
}
const pts = (arr) => arr.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(" ");

const topoCache = new Map();
function topoFor(view) {
  let T = topoCache.get(view.board.sig);
  if (!T) {
    T = buildTopology(view.board.hexes);
    topoCache.set(view.board.sig, T);
  }
  return T;
}

function hexPolygon(q, r, scale = 1) {
  const c = hexToPixel(q, r);
  return hexCorners(q, r).map((id) => {
    const p = cornerToPixel(id);
    return { x: c.x + (p.x - c.x) * scale, y: c.y + (p.y - c.y) * scale };
  });
}

// Small terrain glyphs so tiles read without colour alone.
function glyph(t, x, y) {
  const g = el("g", { transform: `translate(${x},${y})`, class: "glyph", "pointer-events": "none" });
  const dark = "rgba(0,0,0,0.28)", light = "rgba(255,255,255,0.45)";
  switch (t) {
    case "pine":
      for (const dx of [-0.32, 0, 0.32]) g.append(el("polygon", { points: `${dx - 0.13},${-0.42} ${dx + 0.13},${-0.42} ${dx},${-0.75}`, fill: dark }));
      break;
    case "quarry": // limestone terraces: two soft tiers, one above the other
      g.append(el("ellipse", { cx: 0, cy: -0.5, rx: 0.36, ry: 0.08, fill: dark }));
      g.append(el("ellipse", { cx: 0.06, cy: -0.64, rx: 0.2, ry: 0.06, fill: dark }));
      break;
    case "glen": // a hen: body, head and a cocked tail
      g.append(el("ellipse", { cx: 0, cy: -0.55, rx: 0.15, ry: 0.1, fill: light }));
      g.append(el("circle", { cx: 0.14, cy: -0.68, r: 0.06, fill: light }));
      g.append(el("polygon", { points: "-0.12,-0.58 -0.22,-0.72 -0.08,-0.62", fill: light }));
      break;
    case "rigs":
      for (const dy of [-0.7, -0.58, -0.46]) g.append(el("line", { x1: -0.35, y1: dy, x2: 0.35, y2: dy, stroke: dark, "stroke-width": 0.04 }));
      break;
    case "crags":
      g.append(el("polygon", { points: "-0.4,-0.42 -0.15,-0.78 0.05,-0.55 0.18,-0.7 0.4,-0.42", fill: dark }));
      break;
    case "moor":
      for (const dx of [-0.25, 0, 0.25]) g.append(el("circle", { cx: dx, cy: -0.55, r: 0.06, fill: "#6e4a7e" }));
      break;
    case "gold":
      g.append(el("path", { d: "M-0.4,-0.5 q0.2,-0.15 0.4,0 t0.4,0", stroke: "#fff6c8", "stroke-width": 0.05, fill: "none" }));
      break;
    case "sea":
      g.append(el("path", { d: "M-0.3,0.1 q0.15,-0.1 0.3,0 t0.3,0", stroke: "rgba(255,255,255,0.18)", "stroke-width": 0.04, fill: "none" }));
      break;
  }
  return g;
}

function numberToken(n, x, y) {
  const red = n === 6 || n === 8;
  const pips = 6 - Math.abs(7 - n);
  const g = el("g", { class: "token", "pointer-events": "none" },
    el("circle", { cx: x, cy: y, r: 0.3, fill: "#f4efe4", stroke: "rgba(0,0,0,0.35)", "stroke-width": 0.02 }),
    el("text", { x, y: y + 0.06, "text-anchor": "middle", "font-size": 0.3, "font-weight": red ? "bold" : "normal", fill: red ? "#a52a1f" : "#231c1a" }, document.createTextNode(String(n))),
  );
  for (let i = 0; i < pips; i++) g.append(el("circle", { cx: x + (i - (pips - 1) / 2) * 0.06, cy: y + 0.17, r: 0.022, fill: red ? "#a52a1f" : "#231c1a" }));
  return g;
}

function croftShape(x, y, color, edge) {
  return el("polygon", { points: `${x - 0.17},${y + 0.13} ${x + 0.17},${y + 0.13} ${x + 0.17},${y - 0.05} ${x},${y - 0.2} ${x - 0.17},${y - 0.05}`, fill: color, stroke: edge, "stroke-width": 0.035 });
}
function towerShape(x, y, color, edge) {
  const w = 0.17, top = y - 0.28, bot = y + 0.16;
  const p = [[-w, bot], [w, bot], [w, top], [w * 0.4, top], [w * 0.4, top + 0.07], [-w * 0.4 + 0.02, top + 0.07], [-w * 0.4 + 0.02, top], [-w, top]];
  return el("polygon", { points: p.map(([dx, py]) => `${x + dx},${py}`).join(" "), fill: color, stroke: edge, "stroke-width": 0.035 });
}

function shipShape(x, y, color, edge, scale = 1) {
  const s = scale;
  return el("g", {},
    el("path", { d: `M${x - 0.22 * s},${y} L${x + 0.22 * s},${y} L${x + 0.14 * s},${y + 0.1 * s} L${x - 0.14 * s},${y + 0.1 * s} Z`, fill: color, stroke: edge, "stroke-width": 0.03 }),
    el("rect", { x: x - 0.1 * s, y: y - 0.24 * s, width: 0.2 * s, height: 0.2 * s, fill: color, stroke: edge, "stroke-width": 0.025 }),
  );
}

export function renderBoard(view, { select = null, highlightHex = null } = {}) {
  const T = topoFor(view);
  const hexes = view.board.hexes;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const h of hexes) {
    const c = hexToPixel(h.q, h.r);
    minX = Math.min(minX, c.x - 0.9);
    maxX = Math.max(maxX, c.x + 0.9);
    minY = Math.min(minY, c.y - 1);
    maxY = Math.max(maxY, c.y + 1);
  }
  const svg = el("svg", { viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`, class: "board", role: "img", "aria-label": t("title") });
  const layer = (cls) => svg.appendChild(el("g", { class: cls }));
  const tiles = layer("tiles"), harbours = layer("harbours"), tokens = layer("tokens"), edges = layer("edges"),
    verts = layer("verts"), figures = layer("figures"), targets = layer("targets");

  for (const h of hexes) {
    const k = hexKey(h.q, h.r), c = hexToPixel(h.q, h.r);
    const poly = el("polygon", { points: pts(hexPolygon(h.q, h.r, h.t === "sea" ? 1.0 : 0.97)), fill: TERRAIN[h.t] || "#999", class: "tile tile-" + h.t });
    const title = el("title");
    title.textContent = t("terrain." + h.t);
    poly.append(title);
    tiles.append(poly);
    if (h.t !== "sea") tiles.append(glyph(h.t, c.x, c.y));
    if (h.n) tokens.append(numberToken(h.n, c.x, c.y + 0.05));
    if (k === highlightHex) tiles.append(el("polygon", { points: pts(hexPolygon(h.q, h.r, 0.9)), fill: "none", stroke: "#fff", "stroke-width": 0.06 }));
  }

  // Harbours: a jetty from the coast toward the sea, with its rate.
  for (const hb of view.board.harbors) {
    const E = T.edges.get(hb.e);
    if (!E) continue;
    const [a, b] = E.v.map((v) => cornerToPixel(v));
    const sea = E.hexes.map((k) => T.hexMap.get(k)).find((h) => h.t === "sea");
    const sc = hexToPixel(sea.q, sea.r);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const px = mx + (sc.x - mx) * 0.42, py = my + (sc.y - my) * 0.42;
    harbours.append(el("line", { x1: a.x, y1: a.y, x2: px, y2: py, stroke: "#c8b38a", "stroke-width": 0.05 }));
    harbours.append(el("line", { x1: b.x, y1: b.y, x2: px, y2: py, stroke: "#c8b38a", "stroke-width": 0.05 }));
    harbours.append(el("circle", { cx: px, cy: py, r: 0.2, fill: RES_COLOR[hb.kind], stroke: "#231c1a", "stroke-width": 0.02 }));
    const label = el("text", { x: px, y: py + 0.06, "text-anchor": "middle", "font-size": 0.16, fill: hb.kind === "any" ? "#231c1a" : "#fff" });
    label.textContent = hb.kind === "any" ? "3:1" : "2:1";
    const title = el("title");
    title.textContent = hb.kind === "any" ? "3:1" : `2:1 ${t("res." + hb.kind)}`;
    label.append(title);
    harbours.append(label);
  }

  // Roads and birlinns.
  for (const [id, pc] of Object.entries(view.pieces.e)) {
    const E = T.edges.get(id);
    if (!E) continue;
    const [a, b] = E.v.map((v) => cornerToPixel(v));
    const color = PLAYER_COLORS[pc.owner], edge = PLAYER_EDGE[pc.owner];
    if (pc.kind === "road") {
      const ax = a.x + (b.x - a.x) * 0.18, ay = a.y + (b.y - a.y) * 0.18, bx = b.x + (a.x - b.x) * 0.18, by = b.y + (a.y - b.y) * 0.18;
      edges.append(el("line", { x1: ax, y1: ay, x2: bx, y2: by, stroke: edge, "stroke-width": 0.16, "stroke-linecap": "round" }));
      edges.append(el("line", { x1: ax, y1: ay, x2: bx, y2: by, stroke: color, "stroke-width": 0.1, "stroke-linecap": "round" }));
    } else {
      edges.append(shipShape((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.06, color, edge));
    }
  }

  // Crofts, towers, barmkins, metropolises.
  for (const [id, b] of Object.entries(view.pieces.v)) {
    const p = cornerToPixel(id);
    const color = PLAYER_COLORS[b.owner], edge = PLAYER_EDGE[b.owner];
    if (b.wall) verts.append(el("rect", { x: p.x - 0.27, y: p.y - 0.15, width: 0.54, height: 0.38, rx: 0.04, fill: "#6d6158", stroke: edge, "stroke-width": 0.03 }));
    verts.append(b.kind === "tower" ? towerShape(p.x, p.y, color, edge) : croftShape(p.x, p.y, color, edge));
    if (b.metro) verts.append(el("polygon", { points: `${p.x - 0.12},${p.y - 0.3} ${p.x - 0.12},${p.y - 0.44} ${p.x - 0.06},${p.y - 0.36} ${p.x},${p.y - 0.46} ${p.x + 0.06},${p.y - 0.36} ${p.x + 0.12},${p.y - 0.44} ${p.x + 0.12},${p.y - 0.3}`, fill: "#e2bd5b", stroke: "#6d3d0c", "stroke-width": 0.02 }));
  }

  // Knights: a ring per rank; filled when active.
  for (const [id, k] of Object.entries(view.pieces.k || {})) {
    const p = cornerToPixel(id);
    const color = PLAYER_COLORS[k.owner], edge = PLAYER_EDGE[k.owner];
    const g = el("g", { class: "knight" });
    g.append(el("circle", { cx: p.x, cy: p.y, r: 0.2, fill: k.active ? color : "#f4efe4", stroke: edge, "stroke-width": 0.04 }));
    for (let i = 1; i < k.level; i++) g.append(el("circle", { cx: p.x, cy: p.y, r: 0.2 - i * 0.06, fill: "none", stroke: edge, "stroke-width": 0.025 }));
    const title = el("title");
    title.textContent = t("knight." + k.level);
    g.append(title);
    figures.append(g);
  }

  // Gloom (in her mist), the Kraken, the Chapman.
  if (view.board.robber) {
    const h = T.hexMap.get(view.board.robber), c = hexToPixel(h.q, h.r);
    const g = el("g", { class: "reiver" },
      el("ellipse", { cx: c.x, cy: c.y + 0.1, rx: 0.62, ry: 0.42, fill: "#4a1450", opacity: 0.55 }), // the mist
      el("path", { d: `M${c.x - 0.15},${c.y + 0.5} q0.05,-0.08 0.1,0 q0.05,-0.08 0.1,0 q0.05,-0.08 0.1,0 L${c.x + 0.1},${c.y + 0.16} L${c.x - 0.1},${c.y + 0.16} Z`, fill: "#74307e", opacity: 0.85 }), // her gown, in wisps
      el("circle", { cx: c.x, cy: c.y + 0.08, r: 0.1, fill: "#5a2272" }), // her hood
      el("circle", { cx: c.x - 0.035, cy: c.y + 0.09, r: 0.018, fill: "#ff2a4a" }), // red eyes
      el("circle", { cx: c.x + 0.035, cy: c.y + 0.09, r: 0.018, fill: "#ff2a4a" }),
    );
    const title = el("title");
    title.textContent = t("reiver");
    g.append(title);
    figures.append(g);
  }
  if (view.board.pirate) {
    const h = T.hexMap.get(view.board.pirate), c = hexToPixel(h.q, h.r);
    // The Kraken: a red head with gold eyes, tentacles curling out either side.
    const g = el("g", {});
    for (const sx of [-1, 1]) for (const k of [0, 1])
      g.append(el("path", { d: `M${c.x + sx * 0.12},${c.y + 0.2 + k * 0.08} q${sx * 0.22},${0.05 - k * 0.12} ${sx * 0.26},${-0.14 - k * 0.04} q${sx * 0.02},-0.07 ${sx * -0.06},-0.06`,
        fill: "none", stroke: "#b8462f", "stroke-width": 0.07, "stroke-linecap": "round" }));
    g.append(el("ellipse", { cx: c.x, cy: c.y + 0.08, rx: 0.17, ry: 0.22, fill: "#b8462f", stroke: "#231c1a", "stroke-width": 0.025 }));
    for (const sx of [-1, 1]) g.append(el("circle", { cx: c.x + sx * 0.065, cy: c.y + 0.12, r: 0.035, fill: "#ffc93a", stroke: "#231c1a", "stroke-width": 0.012 }));
    figures.append(g);
  }
  if (view.merchant) {
    const h = T.hexMap.get(view.merchant.hex), c = hexToPixel(h.q, h.r);
    figures.append(el("polygon", { points: `${c.x + 0.35},${c.y + 0.45} ${c.x + 0.5},${c.y + 0.45} ${c.x + 0.425},${c.y + 0.18}`, fill: PLAYER_COLORS[view.merchant.owner], stroke: "#231c1a", "stroke-width": 0.025 }));
  }

  // Things you can pick right now.
  if (select) {
    const picked = select.picked || new Set();
    for (const id of select.ids) {
      let node;
      if (select.kind === "vertex") {
        const p = cornerToPixel(id);
        node = el("circle", { cx: p.x, cy: p.y, r: 0.2, class: "target" + (picked.has(id) ? " picked" : "") });
      } else if (select.kind === "edge") {
        const [a, b] = T.edges.get(id).v.map((v) => cornerToPixel(v));
        node = el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "target edge" + (picked.has(id) ? " picked" : "") });
      } else {
        const h = T.hexMap.get(id);
        node = el("polygon", { points: pts(hexPolygon(h.q, h.r, 0.9)), class: "target hex" + (picked.has(id) ? " picked" : "") });
      }
      node.setAttribute("tabindex", "0");
      node.setAttribute("role", "button");
      node.addEventListener("click", () => select.onPick(id));
      node.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select.onPick(id);
        }
      });
      targets.append(node);
    }
  }
  return svg;
}
