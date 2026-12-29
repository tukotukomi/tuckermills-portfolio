// Hearth & Highlands in 3D, drawn the same way as Betty Lou's Farm Hop: toy-like
// rounded shapes merged into vertex-coloured meshes, three-band toon lighting, soft sun
// shadows, and a screen-space pass that inks outlines wherever depth or surface
// direction jumps. Fog melts the far sea into the sky.
//
//   const world = createWorld();      // throws if WebGL isn't available
//   container.append(world.el);
//   world.update(view, select);       // select = { kind, ids, onPick, picked } or null
//
// Camera: drag to pan; right-drag (or two fingers) to turn and tilt; wheel or pinch to
// zoom; the buttons do the same. Tilt runs from nearly top-down to almost ground level.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { hexKey, hexCorners, cornerHexes, hexToPixel, cornerToPixel, NEIGHBORS } from "./engine/hex.js";
import { PLAYER_COLORS } from "./board.js";
import { t } from "./lang.js";

// ---------- cel shading (Farm Hop's look) ----------
function ramp(levels) {
  const tex = new THREE.DataTexture(new Uint8Array(levels), levels.length, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
const RAMP = ramp([95, 175, 255]);
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: RAMP, ...opts });
const VMAT = toon({ vertexColors: true });
const INK = 0x2b1d33;
const SKY = 0xa8dcff;
// Two moods, after Farm Hop's day keys: Daylight, and the Gloaming (the long Highland
// summer dusk): a deep violet sky, a low warm sun and lavender bounce light.
export const MOODS = {
  light: { sky: 0xa8dcff, hemiSky: 0xfff4ec, hemiGround: 0x7d6fa8, hemi: 1.15, sun: 0xfff3dc, sunI: 2.9, sunY: 12, sea: 0x3e93cc, ripple: 0x9fdcf2, lines: 0xbfe9ff, grade: 0xffffff },
  dark: { sky: 0x2b2a52, hemiSky: 0xc8c0f0, hemiGround: 0x3c3070, hemi: 1.0, sun: 0xffc89a, sunI: 2.4, sunY: 7, sea: 0x2c6396, ripple: 0x6fa8cf, lines: 0x8fb4e0, grade: 0xe4dcff },
};
const GLOW_LAYER = 1; // drawn in colour, no ink outline (number signs, markers)
const PICK_LAYER = 3; // invisible shapes for tapping

// ---------- the toy-shape builder: many parts -> one vertex-coloured mesh ----------
const PRIMS = {};
const prim = (key, make) => (PRIMS[key] ||= make());
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _w = new THREE.Vector3(), _sc = new THREE.Vector3(), _focus = new THREE.Vector3();
const _ray = new THREE.Raycaster(), _aim = new THREE.Vector2(), _plane = new THREE.Plane(), _up = new THREE.Vector3(0, 1, 0);
const CLOUD_R = 46; // how far out the ring of clouds sits round the camera
const FOCUS_Y = 0.1; // where a tapped spot is centred on screen (see focusSpot)
const _m4 = new THREE.Matrix4(), _nm = new THREE.Matrix3();

class VB {
  constructor(d = 0.6) { this.p = []; this.n = []; this.c = []; this.i = []; this.d = d; this.dy = 0; } // dy: everything added goes up by this (a raised hex)
  seg(n, min = 5) { return Math.max(min, Math.round(n * this.d)); }
  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _m4.compose(_w.set(x, y + this.dy, z), _q.setFromEuler(_e.set(rx, ry, rz)), _sc.set(sx, sy, sz));
    _nm.getNormalMatrix(_m4);
    const pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color, base = this.p.length / 3;
    const fn = typeof color === "function";
    if (color != null && !fn) _c.set(color);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(_m4);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      if (fn) _c.set(color(_v.x, _v.y, _v.z));
      else if (color == null) _c.fromBufferAttribute(col, i);
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
    return this;
  }
  // Another builder's parts, placed and turned (keeps their colours).
  merge(other, x, y, z, ry = 0, s = 1) {
    return this.add(other.geometry(), null, x, y, z, 0, ry, 0, s, s, s);
  }
  geometry() {
    if (this._g) return this._g;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return (this._g = g);
  }
  mesh(mat = VMAT, shadows = true) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = shadows;
    m.receiveShadow = true;
    return m;
  }
  ball(rx, ry, rz, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(20, 8), b = this.seg(14, 5); return this.add(prim(`ball${a}`, () => new THREE.SphereGeometry(1, a, b)), color, x, y, z, ax, ay, az, rx, ry, rz); }
  cap(r, len, x, y, z, color, ax = 0, ay = 0, az = 0, sx = 1, sy = 1, sz = 1) { const a = this.seg(6, 2), b = this.seg(14, 6); return this.add(prim(`cap${r}/${len}/${b}`, () => new THREE.CapsuleGeometry(r, len, a, b)), color, x, y, z, ax, ay, az, sx, sy, sz); }
  rbox(w, h, d, x, y, z, color, rad, ax = 0, ay = 0, az = 0) { const a = this.seg(4, 2); return this.add(prim(`rbox${w}/${h}/${d}/${rad}/${a}`, () => new RoundedBoxGeometry(w, h, d, a, Math.min(rad, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4))), color, x, y, z, ax, ay, az); }
  cone(r, h, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(18, 6); return this.add(prim(`cone${r}/${h}/${a}`, () => new THREE.ConeGeometry(r, h, a)), color, x, y, z, ax, ay, az); }
  cyl(rt, rb, h, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(20, 7); return this.add(prim(`cyl${rt}/${rb}/${h}/${a}`, () => new THREE.CylinderGeometry(rt, rb, h, a)), color, x, y, z, ax, ay, az); }
  // Half a ring (an arch) in the x-y plane before turning: ropes over a thatch.
  // rv: a different height, for an arch over something flatter than a circle.
  arc(r, tube, x, y, z, color, ax = 0, ay = 0, az = 0, rv = r) { const k = Math.round((tube / r) * 1000) / 1000; return this.add(prim(`arc${k}`, () => new THREE.TorusGeometry(1, k, 4, 12, Math.PI)), color, x, y, z, ax, ay, az, r, rv, r); }
  // A crystal point: a six-sided prism with a pointed tip, flat-faceted, its base at
  // (x, y, z), w across and h tall; the tip (the top quarter) in a paler colour.
  crystal(w, h, x, y, z, color, tip, ax = 0, ay = 0, az = 0) {
    const g = prim("crystal", () => {
      const l = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(1, 0.04), new THREE.Vector2(1, 0.72), new THREE.Vector2(0, 1)], 6).toNonIndexed();
      l.computeVertexNormals();
      return l;
    });
    const base = this.p.length / 3;
    this.add(g, color, x, y, z, ax, ay, az, w, h, w);
    // Colour the tip: vertices in the top part of the shape (by their place before turning).
    const pos = g.attributes.position;
    _c.set(tip);
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.8) this.c.splice((base + i) * 3, 3, _c.r, _c.g, _c.b);
    return this;
  }
  // A low soft-sided mound, rx by rz across and h high: a ten-sided tier, its sides sloping in
  // a little (limestone terraces). About forty triangles.
  mound(rx, rz, h, x, y, z, color, ay = 0) { return this.add(prim("mound", () => new THREE.CylinderGeometry(0.88, 1, 1, 10)), color, x, y, z, 0, ay, 0, rx, h, rz); }
  hex(r, h, x, y, z, color) { return this.add(prim(`hex${r}/${h}`, () => new THREE.CylinderGeometry(r, r, h, 6)), color, x, y, z); }
  roof(w, len, h, x, y, z, color, ry = 0) {
    return this.add(prim(`roof`, () => { const g = new THREE.CylinderGeometry(1 / Math.sqrt(3), 1 / Math.sqrt(3), 1, 3).toNonIndexed(); g.computeVertexNormals(); return g; }),
      color, x, y, z, -Math.PI / 2, ry, Math.PI / 2, w, len, h * w);
  }
}
const shade = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();

// Seeded random per hex, so a board looks the same every time it's drawn.
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// ---------- the land ----------
const TOP = 0.3; // height of the land's surface
const SEA_Y = -0.07; // the water: high enough that a birlinn's sail stands well above the land
// Each terrain its own clear colour, so you can tell what land gives what at a glance:
// deep pine green, pale limestone (soft white terraces on pale stone), bright glen green, deep teal (the mana spring: a glowing pond ringed in mossy limestone),
// grey crags with amethyst crystals, heather purple. Gold burns are dark burnside slate in a bright
// gold rim, strewn with shining nuggets.
const GROUND = {
  pine: 0x2e8b3e, quarry: 0xd6dde2, glen: 0xaee35e, rigs: 0x2c6a6e, crags: 0x3d3a48, moor: 0xb27ad2, gold: 0x2f4a56,
};
const SOIL = 0x8a5a33, ROCK = 0x8f8a9c, SAND = 0xe3cf95, BARK = 0x7a4f2c;
// Mana wells: pools of glowing blue water in rings of pale standing stone, and a small
// carved fountain or two. The glow itself is a few soft points (see "mana" below).
const MANA_POOL = 0x5cc4f0, MANA_DEEP = 0x1e8fd6, // the same blues as the Mana icon
  WELL_STONE = 0xc9cde0;
const IVY_2 = 0x6a9a55; // moss, on the mana spring's stones
// Amethyst crags: dark, polished crag stone split open on clusters of violet crystal, each a six-sided
// point with flat facets (so the toon light falls differently on every face) and a pale tip.
// A deeper, cooler violet than the heather moor's soft lilac, and standing up in spikes
// where the moor lies in low tufts, so the two never read alike.
const CRAG = 0x373440, CRAG_2 = 0x413e4a, CRAG_SIDE = 0x35323c; // dark crag stone, polished
const CRAG_HI = 0xe8e4f4, CRAG_HI2 = 0x8f86a8; // its sheen
const AME = 0x8d3fe0, AME_DEEP = 0x6326b8, AME_TIP = 0xe6d0ff;
const SEA = 0x4fb4dc;
// Volcanic Ruin: the volcano's raised hexes stand on dark basalt, a paler band at each level.
const BASALT = 0x3b3236, BASALT_BAND = 0x5a4c50;
const LAVA = 0xff5a1f, LAVA_HOT = 0xffb23a, LAVA_CORE = 0xfff0a0;
const GOLD_RIM = 0xd4a63e, NUGGET = 0xffc928, NUGGET_HI = 0xffe98a;

function conifer(vb, x, z, tiers, base, top, h, green, trunkH) {
  vb.cyl(0.03, 0.04, trunkH, x, TOP + trunkH / 2, z, BARK);
  const step = h / tiers;
  for (let i = 0; i < tiers; i++) {
    const w = base + (top - base) * (i / (tiers - 1));
    vb.cone(w / 2, step * 1.7, x, TOP + trunkH + step * (i + 0.75), z, i % 2 ? shade(green, 1.1) : green, 0, i * 0.7, 0);
  }
}
// A hen, facing a random way: a plump body, a tail cocked up behind, a head with a red
// comb and a yellow beak, two legs. White, russet, gold or dark speckled.
const HENS = [0xfbf7ee, 0xc0652e, 0xe0a446, 0x4a3c40, 0xfbf7ee];
const COMB = 0xe0443a, BEAK = 0xf5b324, STRAW = 0xe2c66a;
function hen(vb, x, z, r) {
  const a = r() * Math.PI * 2, s = 0.85 + r() * 0.3, col = HENS[Math.floor(r() * HENS.length)];
  const fx = Math.cos(a) * s, fz = Math.sin(a) * s, ay = -a;
  const peck = r() < 0.3; // now and then one has her head down, pecking
  vb.ball(0.058 * s, 0.05 * s, 0.045 * s, x, TOP + 0.075 * s, z, col, 0, ay, 0); // body
  vb.ball(0.026 * s, 0.045 * s, 0.022 * s, x - fx * 0.05, TOP + 0.11 * s, z - fz * 0.05, shade(col, 0.82), 0, ay, 0.5); // tail
  const hx = x + fx * (peck ? 0.07 : 0.05), hy = TOP + (peck ? 0.05 : 0.135) * s, hz = z + fz * (peck ? 0.07 : 0.05);
  vb.ball(0.028 * s, 0.03 * s, 0.026 * s, hx, hy, hz, col); // head
  vb.ball(0.016 * s, 0.016 * s, 0.008 * s, hx - fx * 0.004, hy + 0.028 * s, hz - fz * 0.004, COMB, 0, ay, 0); // comb
  vb.cone(0.011 * s, 0.03 * s, hx + fx * 0.032, hy - 0.004, hz + fz * 0.032, BEAK, 0, ay, -Math.PI / 2); // beak
  for (const side of [-1, 1]) vb.cyl(0.006, 0.006, 0.05 * s, x - fz * 0.02 * side, TOP + 0.025 * s, z + fx * 0.02 * side, BEAK);
}
function rock(vb, x, z, s, col) {
  vb.ball(0.16 * s, 0.11 * s, 0.13 * s, x, TOP + 0.05 * s, z, col, 0, s * 3, 0);
}

// Scenery for one land hex, centred on (cx, cz); keeps the middle clear for the number sign.
function decorate(vb, h, cx, cz, glow) {
  const r = seeded(h.q + "," + h.r + h.t);
  // Scenery stays clear of the six corners, where crofts, towers and knights stand.
  const nearCorner = (a, d) => {
    for (let k = 0; k < 6; k++) {
      const ca = -Math.PI / 2 + (k * Math.PI) / 3; // pointy-top corners: N, then every 60 degrees
      if (Math.hypot(Math.cos(a) * d - Math.cos(ca), Math.sin(a) * d - Math.sin(ca)) < 0.48) return true;
    }
    return false;
  };
  const spots = (n, minR = 0.32, maxR = 0.74) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.8;
      let d = minR + r() * (maxR - minR);
      while (d > minR && nearCorner(a, d)) d -= 0.05;
      out.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d]);
    }
    return out;
  };
  switch (h.t) {
    case "pine":
      for (const [x, z] of spots(8)) r() < 0.6
        ? conifer(vb, x, z, 4, 0.36, 0.14, 0.55 + r() * 0.2, 0x2f7a3a, 0.08)
        : conifer(vb, x, z, 5, 0.27, 0.09, 0.7 + r() * 0.2, 0x2f7f66, 0.06);
      for (const [x, z] of spots(5, 0.25, 0.8)) vb.cone(0.02, 0.06, x, TOP + 0.03, z, 0x4f9a3a);
      break;
    case "glen": { // a hen glen: hens running wild on bright grass, a lean-to coop knocked
      // together from planks with a straw roof and a ramp, a heap of straw, a few posts
      // left of an old fence. Homely and a bit tumbledown, nothing tidy or built-up.
      vb.ball(0.42, 0.14, 0.32, cx + 0.35, TOP - 0.03, cz - 0.3, shade(GROUND.glen, 0.94));
      const PLANK = 0x9a6a3c, PLANK_2 = 0x86592f, POST = 0xc9b08a;
      { // the coop
        const [[x, z]] = spots(1, 0.5, 0.6), ay = r() * Math.PI * 2;
        const c = Math.cos(ay), sn = Math.sin(ay);
        const at = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c]; // local -> world, turned by ay
        for (const [lx, lz] of [[-0.09, -0.06], [0.09, -0.06], [-0.09, 0.06], [0.09, 0.06]]) { const [px, pz] = at(lx, lz); vb.cyl(0.01, 0.012, 0.07, px, TOP + 0.035, pz, PLANK_2); }
        vb.rbox(0.22, 0.12, 0.15, x, TOP + 0.13, z, PLANK, 0.015, 0, ay, 0.04); // a little crooked
        { const [px, pz] = at(0.111, 0); vb.rbox(0.01, 0.06, 0.05, px, TOP + 0.12, pz, 0x3a2a22, 0.004, 0, ay, 0); } // the pop-hole
        for (const side of [-1, 1]) { const [px, pz] = at(0.055 * side, 0); vb.rbox(0.135, 0.016, 0.21, px, TOP + 0.215, pz, STRAW, 0.006, 0, ay, -0.55 * side); } // a straw roof
        { const [px, pz] = at(0.17, 0); vb.rbox(0.13, 0.008, 0.045, px, TOP + 0.05, pz, PLANK_2, 0.003, 0, ay, -0.6); } // the ramp
        const [sx, sz] = at(-0.05, 0.17);
        vb.ball(0.09, 0.045, 0.07, sx, TOP + 0.015, sz, STRAW, 0, r() * 3, 0); // a heap of straw
      }
      for (const [x, z] of spots(5, 0.3, 0.75)) hen(vb, x, z, r);
      for (const [x, z] of spots(10, 0.25, 0.85)) vb.cone(0.018, 0.06, x, TOP + 0.03, z, 0x7cc24a);
      { // what's left of an old fence: posts at odd spacings and leans, one rail still up
        const a = r() * Math.PI * 2, d = 0.62, tx = -Math.sin(a), tz = Math.cos(a);
        const bx = cx + Math.cos(a) * d, bz = cz + Math.sin(a) * d;
        if (!nearCorner(a, d)) {
          const ts = [-0.17, -0.06, 0.07, 0.16];
          ts.forEach((t, i) => vb.cyl(0.013, 0.015, 0.08 + (i % 2) * 0.03, bx + tx * t, TOP + 0.045, bz + tz * t, POST, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3));
          vb.cyl(0.008, 0.008, 0.13, bx + tx * 0.005, TOP + 0.07, bz + tz * 0.005, POST, 0, Math.PI / 2 - a, Math.PI / 2 + 0.08); // lying along the line
        }
      }
      break;
    }
    case "rigs": {
      // A mana spring: one big pond of glowing mana in soft curves (a koi pond, with mana for
      // koi), lily pads and glowing blue and purple flowers on it, three stepping stones,
      // and a broken ring of soft limestone round it, mossy, flowers growing through the
      // gaps: nothing built, so no ruins. At one edge the old carved fountain; across from
      // it a little limestone mound with mana bubbling up out of it.
      const PALE = 0xe9e6de, WARM = 0xd9cdb6, PAD = 0x3e8a4c, PURPLE = 0xb57cff, STEM = 0x2f6b3a;
      const s0 = Math.floor(r() * 6), slot = (i, d) => { // between the corners, where the buildings stand
        const a = ((s0 + i) * Math.PI) / 3;
        return [cx + Math.cos(a) * d, cz + Math.sin(a) * d, a];
      };
      const turn = r() * Math.PI, ct = Math.cos(turn), st = Math.sin(turn);
      const at = (u, v) => [cx + u * ct - v * st, cz + u * st + v * ct];
      // The pond: three overlapping curves, a deep rim under a bright surface.
      for (const [u, v, rx, rz] of [[0, 0, 0.4, 0.3], [0.24, 0.13, 0.22, 0.19], [-0.23, -0.11, 0.24, 0.18]]) {
        const [x, z] = at(u, v);
        vb.ball(rx + 0.035, 0.02, rz + 0.035, x, TOP + 0.004, z, MANA_DEEP, 0, -turn, 0);
        vb.ball(rx, 0.022, rz, x, TOP + 0.01, z, MANA_POOL, 0, -turn, 0);
        glow?.push([x, TOP + 0.03, z, (rx + rz) * 2.2, 0]);
      }
      // Its broken ring of soft limestone, mossy here and there, with gaps.
      for (let k = 0; k < 16; k++) {
        if (r() < 0.3) continue; // a gap
        const a = (k / 16) * Math.PI * 2 + r() * 0.15, [x, z] = at(Math.cos(a) * 0.55, Math.sin(a) * 0.43);
        const w = 0.045 + r() * 0.03;
        vb.ball(w, 0.03 + r() * 0.02, w * 0.85, x, TOP + 0.02, z, r() < 0.5 ? PALE : WARM, 0, r() * 3, 0);
        if (r() < 0.3) vb.ball(w * 0.7, 0.015, w * 0.6, x, TOP + 0.045, z, IVY_2); // a cap of moss
      }
      // Stepping stones across it, lily pads and flowers on the water.
      for (const t of [-0.17, 0.0, 0.17]) { const [x, z] = at(t, -0.05 + t * 0.3); vb.ball(0.05, 0.018, 0.04, x, TOP + 0.03, z, PALE, 0, r() * 3, 0); }
      for (const [u, v, flower] of [[0.12, 0.15, PURPLE], [-0.1, 0.13, MANA_POOL], [0.26, 0.05, 0], [-0.27, -0.06, PURPLE]]) {
        const [x, z] = at(u, v);
        vb.cyl(0.05, 0.05, 0.008, x, TOP + 0.035, z, PAD);
        if (flower) {
          vb.cone(0.024, 0.035, x, TOP + 0.055, z, flower);
          glow?.push([x, TOP + 0.06, z, 0.16, 0]);
        }
      }
      // Flowers on the banks, blue and purple, some glowing.
      for (const [x, z] of spots(10, 0.64, 0.84)) {
        const c = r() < 0.5 ? PURPLE : MANA_POOL;
        vb.cyl(0.007, 0.007, 0.08, x, TOP + 0.04, z, STEM);
        vb.cone(0.032, 0.042, x, TOP + 0.095, z, c);
        if (r() < 0.5) glow?.push([x, TOP + 0.095, z, 0.16, 0]);
      }
      { // the carved fountain, at one edge
        const [x, z] = slot(0, 0.66);
        const k = 1.2;
        vb.cyl(0.13 * k, 0.14 * k, 0.07 * k, x, TOP + 0.035 * k, z, WELL_STONE); // the basin
        vb.cyl(0.11 * k, 0.11 * k, 0.02 * k, x, TOP + 0.065 * k, z, MANA_POOL);
        vb.cyl(0.028 * k, 0.04 * k, 0.18 * k, x, TOP + 0.15 * k, z, WELL_STONE); // the shaft, with a knot of carving
        vb.ball(0.04 * k, 0.025 * k, 0.04 * k, x, TOP + 0.13 * k, z, shade(WELL_STONE, 0.85));
        vb.cyl(0.07 * k, 0.035 * k, 0.035 * k, x, TOP + 0.25 * k, z, WELL_STONE); // the bowl
        vb.ball(0.055 * k, 0.035 * k, 0.055 * k, x, TOP + 0.27 * k, z, MANA_POOL); // brimming over
        glow?.push([x, TOP + 0.08 * k, z, 0.5, 0], [x, TOP + 0.29 * k, z, 0.34, 1]);
      }
      { // across from it, a little limestone mound with mana welling up out of it
        const [x, z] = slot(3, 0.64);
        vb.mound(0.17, 0.14, 0.06, x, TOP + 0.03, z, WARM);
        vb.mound(0.15, 0.12, 0.012, x, TOP + 0.066, z, PALE);
        vb.mound(0.09, 0.075, 0.05, x, TOP + 0.095, z, WARM);
        vb.ball(0.055, 0.016, 0.045, x, TOP + 0.122, z, MANA_POOL);
        glow?.push([x, TOP + 0.13, z, 0.3, 1]);
      }
      break;
    }
    case "quarry": { // a limestone formation (gives limestone), after hot-spring terraces and the
      // Burren: soft stepped tiers of pale stone, each a cool white body under a whiter top, near marble (a touch of blue so the dawn light warms it to cream, not peach),
      // a smaller formation across the tile, rounded white boulders and tufts of grass. A
      // few big soft shapes, so it reads as one formation at a glance, not a texture.
      const WARM = 0xe3e9ee, WHITE = 0xf6f9fc, PALE = 0xecf0f3, GRASS = 0x7fae55;
      const tier = (x, z, rx, rz, h, base, ay) => {
        vb.mound(rx, rz, h, x, base + h / 2, z, WARM, ay);
        vb.mound(rx * 0.9, rz * 0.9, 0.012, x, base + h + 0.004, z, WHITE, ay); // its white top
        return base + h + 0.01;
      };
      const formation = (x, z, k) => {
        const ay = r() * Math.PI, dx = Math.cos(ay), dz = -Math.sin(ay); // each tier steps back the same way
        let y = TOP + 0.004;
        y = tier(x, z, 0.46 * k, 0.36 * k, 0.08, y, ay);
        y = tier(x + dx * 0.07 * k, z + dz * 0.07 * k, 0.32 * k, 0.25 * k, 0.085, y, ay + 0.3);
        if (k > 0.8) tier(x + dx * 0.13 * k, z + dz * 0.13 * k, 0.17, 0.14, 0.07, y, ay - 0.2);
      };
      const a = r() * Math.PI * 2;
      formation(cx + Math.cos(a) * 0.24, cz + Math.sin(a) * 0.24, 1);
      formation(cx + Math.cos(a + Math.PI) * 0.5, cz + Math.sin(a + Math.PI) * 0.5, 0.55);
      for (const [x, z] of spots(3, 0.5, 0.72)) vb.ball(0.07 + r() * 0.03, 0.05, 0.06, x, TOP + 0.03, z, PALE, 0, r() * 3, 0); // boulders
      for (const [x, z] of spots(6, 0.3, 0.8)) vb.cone(0.04, 0.05, x, TOP + 0.03, z, GRASS); // grass tufts
      break;
    }
    case "crags": {
      // Grey boulders, a few with a little crystal breaking out of them, and two big
      // clusters of amethyst points fanning up out of the rock.
      const cluster = (x, z, size, n) => {
        vb.ball(0.2 * size, 0.08 * size, 0.17 * size, x, TOP + 0.02, z, CRAG, 0, r() * 3, 0); // the split rock they grow from
        vb.ball(0.06 * size, 0.014 * size, 0.035 * size, x - 0.1 * size, TOP + 0.02 + 0.072 * size, z + 0.03 * size, CRAG_HI, 0, 0.5, 0.35); // light on the dark stone
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + r() * 0.6, tilt = i === 0 ? 0.05 : 0.3 + r() * 0.35;
          const h = (i === 0 ? 0.5 : 0.24 + r() * 0.2) * size, w = (i === 0 ? 0.075 : 0.045 + r() * 0.02) * size;
          const d = i === 0 ? 0 : 0.06 * size;
          // Leaning out from the middle: a tilt about the axis across its direction.
          vb.crystal(w, h, x + Math.cos(a) * d, TOP + 0.01, z + Math.sin(a) * d, i % 2 ? AME_DEEP : AME, AME_TIP, Math.sin(a) * tilt, r() * 1, -Math.cos(a) * tilt);
        }
      };
      cluster(cx + 0.38, cz - 0.32, 1.1, 6);
      cluster(cx - 0.42, cz - 0.28, 0.8, 5);
      for (const [x, z] of spots(4, 0.4, 0.72)) {
        const s = 0.9 + r() * 0.6;
        rock(vb, x, z, s, r() < 0.5 ? CRAG : CRAG_2);
        // A sheen: light caught on its crown, just proud of the surface on the sun's side,
        // and a fainter one lower down.
        vb.ball(0.07 * s, 0.022 * s, 0.045 * s, x - 0.04 * s, TOP + 0.145 * s, z + 0.02 * s, CRAG_HI, 0, 0, 0.3);
        vb.ball(0.04 * s, 0.014 * s, 0.025 * s, x - 0.11 * s, TOP + 0.1 * s, z + 0.06 * s, CRAG_HI2, 0, 0.8, 0.7);
        if (r() < 0.6) vb.crystal(0.03 * s, 0.13 * s, x + 0.03, TOP + 0.08 * s, z, AME, AME_TIP, 0.3, 0, -0.4);
      }
      break;
    }
    case "moor":
      for (const [x, z] of spots(14, 0.25, 0.85)) vb.ball(0.06, 0.04, 0.06, x, TOP + 0.02, z, r() < 0.5 ? 0x8a5aa8 : 0xc28ad2);
      for (let i = 0; i < 4; i++) { // a ring of standing stones
        const a = (i / 4) * Math.PI * 2 + 0.4;
        vb.rbox(0.07, 0.24 + (i % 2) * 0.06, 0.05, cx + 0.5 + Math.cos(a) * 0.17, TOP + 0.12, cz + 0.2 + Math.sin(a) * 0.17, 0x9a96a8, 0.02, 0, a, 0);
      }
      break;
    case "gold": {
      // The burn winds across, kept clear of the gold rim: each pool's centre stays inside
      // a smaller hex (pointy-top, corners on z), less than the pool's size from the face's edge.
      const inside = (x, z, R) => Math.abs(x) <= R * 0.866 && Math.abs(z) + Math.abs(x) / Math.sqrt(3) <= R;
      for (let i = 0; i <= 16; i++) {
        const u = i / 16 - 0.5, x = u * 1.3, z = Math.sin(u * 5) * 0.14 + 0.3;
        if (inside(x, z, 0.62)) vb.ball(0.14, 0.014, 0.09, cx + x, TOP + 0.006, cz + z, 0x6fd6ff);
      }
      // Heaps of gold nuggets, big enough to see from the whole-island view.
      for (const [x, z] of spots(5, 0.3, 0.56)) {
        vb.ball(0.1, 0.07, 0.09, x, TOP + 0.04, z, NUGGET, 0, r() * 3, 0);
        vb.ball(0.06, 0.05, 0.055, x + 0.07, TOP + 0.08, z - 0.04, NUGGET_HI, 0, r() * 3, 0);
        vb.ball(0.05, 0.04, 0.05, x - 0.07, TOP + 0.05, z + 0.03, NUGGET, 0, r() * 3, 0);
        vb.ball(0.018, 0.018, 0.018, x + 0.02, TOP + 0.11, z - 0.02, 0xffffff); // a glint
      }
      for (const [x, z] of spots(10, 0.25, 0.66)) vb.ball(0.028, 0.022, 0.028, x, TOP + 0.02, z, NUGGET_HI); // flecks
      vb.rbox(0.36, 0.06, 0.1, cx - 0.45, TOP + 0.06, cz + 0.3, 0x9c6b3c, 0.02, 0, 0.5, 0); // a sluice
      vb.cyl(0.14, 0.1, 0.04, cx + 0.5, TOP + 0.03, cz + 0.28, 0x8a8698); // a panning dish
      vb.ball(0.05, 0.02, 0.05, cx + 0.5, TOP + 0.055, cz + 0.28, NUGGET_HI);
      break;
    }
  }
}

// ---------- pieces ----------
const modelCache = new Map();
function model(key, build) {
  key += "|" + PIECE_COLORS.join(); // the same piece in another player's colours is another model
  if (!modelCache.has(key)) {
    const vb = new VB(0.7);
    build(vb);
    modelCache.set(key, vb);
  }
  return modelCache.get(key);
}
// Each player's piece colour: from their Farm Hop character (see avatar-list.js),
// set per game with world.setColors. These are only the defaults.
let PIECE_COLORS = ["#e8402f", "#2f7cf0", "#fbf8ee", "#ff9a1f"];
const pc = (i) => PIECE_COLORS[i] || "#888888";
// Every building stands on a disc of its owner's colour with a rim that contrasts with
// it: pale under a dark colour, dark under a pale one (so a cream clan still shows).
function plinth(v, owner, r) {
  const c = new THREE.Color(pc(owner)), pale = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.55;
  v.cyl(r + 0.035, r + 0.035, 0.03, 0, 0.012, 0, pale ? 0x3a2f44 : 0xfff8e6);
  v.cyl(r, r, 0.045, 0, 0.022, 0, pc(owner));
}
const BIG = 1.3; // buildings are drawn this much larger than life, to read at a glance
const RY = 0.3; // how buildings are turned on their corners
// Where things are on a building (its own x, y, z), for smoke, lights and flags.
const CROFT_SMOKE = [0.17, 0.34, 0];
const CROFT_LIGHTS = [[0.09, 0.1, 0.15, 0, 0.3], [-0.06, 0.06, 0.15, 0, 0.22]]; // x, y, z, kind (0 window, 1 fire), size
const TOWER_LIGHTS = [[0, 0.2, 0.15, 2, 0.24], [0, 0.4, 0.15, 2, 0.24], [0.15, 0.25, 0, 2, 0.24], [0.15, 0.45, 0, 2, 0.24], [0.17, 0.22, 0.13, 1, 0.42]];
const FLAG_AT = [0, 0.94, 0];
function onCorner(p, l, lift = 0) {
  const c = Math.cos(RY), s = Math.sin(RY);
  return [p.x + (c * l[0] + s * l[2]) * BIG, TOP + lift + l[1] * BIG, p.y + (-s * l[0] + c * l[2]) * BIG];
}

// A blackhouse, as on Lewis and in the Hebrides: low, round-cornered dry-stone walls
// and a rounded thatch (in the clan's colour) held down by ropes weighted with stones,
// with a stone lum at the gable end. Smoke rises from it (see "life on the island").
const STONE = 0xc4c9cb; // limestone, a shade darker than the quarry's so the walls keep their shape
function croftModel(owner) {
  return model("croft" + owner, (v) => {
    const col = pc(owner), ROPE = 0x7a6448, WALL_H = 0.17, TH_R = 0.145, TH_H = 0.1;
    plinth(v, owner, 0.25);
    v.rbox(0.4, WALL_H, 0.26, 0, WALL_H / 2, 0, STONE, 0.07); // dry-stone walls
    const stones = [[-0.13, 0.05], [0.0, 0.11], [0.12, 0.04], [-0.16, 0.12], [0.15, 0.12], [-0.04, 0.03]];
    for (const [x, y] of stones) v.ball(0.03, 0.02, 0.012, x, y, 0.13, x > 0.05 ? 0xe2e6e8 : 0xa2a8ab);
    // The rounded thatch sits on the wall heads, its eaves just past the walls.
    v.cap(TH_R, 0.12, 0, WALL_H, 0, col, 0, 0, Math.PI / 2, TH_H / TH_R, 1, 1);
    v.cyl(0.005, 0.005, 0.36, 0, WALL_H + TH_H, 0, ROPE, 0, 0, Math.PI / 2); // ridge rope
    for (const x of [-0.11, 0, 0.11]) {
      v.arc(TH_R + 0.004, 0.005, x, WALL_H, 0, ROPE, 0, Math.PI / 2, 0, TH_H + 0.004); // heather ropes over the thatch
      for (const z of [-0.152, 0.152]) v.ball(0.02, 0.024, 0.018, x, WALL_H - 0.03, z, 0x8a8698); // ...weighted with stones
    }
    v.rbox(0.07, 0.11, 0.02, -0.06, 0.055, 0.13, 0x5a3a26, 0.015); // door
    v.rbox(0.05, 0.04, 0.02, 0.09, 0.1, 0.13, 0x2b2233, 0.01); // a small deep window
    v.rbox(0.08, 0.16, 0.09, 0.17, 0.23, 0, STONE, 0.02); // the lum at the gable end
    v.rbox(0.09, 0.02, 0.1, 0.17, 0.31, 0, 0xa2a8ab, 0.008);
    v.rbox(0.09, 0.07, 0.07, -0.27, 0.035, -0.06, 0x4a3020, 0.01); // peat stack
  });
}
// Towers are built of what they cost: Amethyst and Mana. A pale stone faintly lilac with
// the crystal in it, set on a footing of the dark, polished crag rock it's cut from;
// amethyst points standing up from the battlements, and window slits lit from within by
// mana's blue. Still a plain peel tower, so every clan's roof and band stand out on it.
const TOWER_STONE = 0xc6bdd0, TOWER_FOOT = 0x3d3a48;
function towerModel(owner, wall, metro) {
  return model(`tower${owner}${wall ? "w" : ""}${metro ? "m" : ""}`, (v) => {
    const col = pc(owner);
    plinth(v, owner, 0.24);
    v.rbox(0.27, 0.56, 0.27, 0, 0.28, 0, TOWER_STONE, 0.04); // the peel tower
    v.rbox(0.295, 0.09, 0.295, 0, 0.07, 0, TOWER_FOOT, 0.025); // its footing of dark crag stone
    v.ball(0.05, 0.012, 0.03, -0.1, 0.112, 0.12, CRAG_HI, 0, 0.3, 0); // the footing's sheen
    v.rbox(0.285, 0.07, 0.285, 0, 0.47, 0, col, 0.02); // a band in the clan's colour
    for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) {
      v.rbox(0.08, 0.08, 0.08, x, 0.6, z, TOWER_STONE, 0.015); // battlements
      v.crystal(0.024, 0.09, x, 0.635, z, (x > 0) === (z > 0) ? AME : AME_DEEP, AME_TIP, z * 1.5, 0.4, -x * 1.5); // an amethyst point on each, leaning out a little
    }
    v.cone(0.13, 0.2, 0, 0.68, 0, col); // cap house roof
    for (const y of [0.2, 0.4]) {
      v.rbox(0.03, 0.08, 0.02, 0, y, 0.136, MANA_POOL, 0.01); // window slits, mana-lit
      v.rbox(0.02, 0.08, 0.03, 0.136, y + 0.05, 0, MANA_POOL, 0.01);
    }
    v.cyl(0.01, 0.014, 0.1, 0.17, 0.09, 0.13, 0x3a3346); // a brazier by the door
    v.cyl(0.045, 0.025, 0.04, 0.17, 0.15, 0.13, 0x3a3346);
    v.ball(0.035, 0.012, 0.035, 0.17, 0.17, 0.13, 0xff7a2a);
    v.rbox(0.08, 0.13, 0.02, 0, 0.065, 0.136, 0x5a3a26, 0.02);
    v.cyl(0.008, 0.008, 0.22, 0, 0.88, 0, 0x6b4a2a); // flagpole
    // (the flag itself waves: see "life on the island")
    if (metro) {
      v.ball(0.035, 0.035, 0.035, 0, 1.0, 0, 0xffd23f);
      v.rbox(0.31, 0.04, 0.31, 0, 0.5, 0, 0xffd23f, 0.015); // gilded band
    }
    if (wall) { // the barmkin: a walled yard round the tower
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (i === 2) continue; // gateway
        v.rbox(0.17, 0.1, 0.05, Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, TOWER_STONE, 0.015, 0, -a + Math.PI / 2, 0);
      }
    }
  });
}
function roadModel(owner) {
  return model("road" + owner, (v) => {
    const col = pc(owner);
    v.rbox(0.66, 0.07, 0.16, 0, 0.035, 0, col, 0.03);
    v.rbox(0.58, 0.02, 0.06, 0, 0.075, 0, 0xeef2f5, 0.01); // the track, paved in white limestone like the quarry's
    for (const x of [-0.24, 0, 0.24]) v.ball(0.025, 0.02, 0.025, x, 0.05, 0.07, 0x9a96a8); // stones along the drove
  });
}
// A Ladder (King of the Hill): two wooden rails with rungs in the owner's colour, made as
// long as the cliff it climbs (len), its rungs always the same distance apart; laid along
// x and stood up into place where it's drawn.
const LADDER = 0.86; // one level of the volcano's height
function ladderModel(owner, len = LADDER) {
  len = Math.round(len * 20) / 20;
  return model("ladder" + owner + "/" + len, (v) => {
    const col = pc(owner), WOOD = 0x9c6b3c, h = len / 2;
    for (const s of [-1, 1]) v.rbox(len, 0.05, 0.045, 0, 0.06, s * 0.085, WOOD, 0.02); // the rails
    const n = Math.max(2, Math.round(len / 0.115));
    for (let i = 0; i < n; i++) v.cyl(0.022, 0.022, 0.2, -h + 0.06 + ((len - 0.12) * i) / (n - 1), 0.07, 0, col, Math.PI / 2, 0, 0); // the rungs
    for (const s of [-1, 1]) v.ball(0.035, 0.03, 0.035, h, 0.08, s * 0.085, shade(WOOD, 0.8)); // pegs at the top
  });
}
// The volcano's summit (a gold burn): a crater of dark basalt with molten gold and lava in it,
// nuggets cooling on the rim. Kept inside the face, clear of the corners.
function crater(vb, h, cx, cz) {
  const r = seeded(h.q + "," + h.r + "crater");
  vb.mound(0.66, 0.66, 0.16, cx, TOP + 0.08, cz, BASALT);           // the rim
  vb.mound(0.5, 0.5, 0.05, cx, TOP + 0.15, cz, BASALT_BAND);         // its lip
  vb.mound(0.42, 0.42, 0.03, cx, TOP + 0.17, cz, LAVA);              // the lava
  vb.mound(0.28, 0.28, 0.02, cx, TOP + 0.185, cz, LAVA_HOT);
  vb.ball(0.12, 0.02, 0.12, cx + 0.05, TOP + 0.2, cz - 0.04, LAVA_CORE); // the hot heart of it
  for (let i = 0; i < 7; i++) { // gold cooling on the rim
    const a = (i / 7) * Math.PI * 2 + r() * 0.4, d = 0.6 + r() * 0.05;
    vb.ball(0.07, 0.05, 0.06, cx + Math.cos(a) * d, TOP + 0.05, cz + Math.sin(a) * d, i % 2 ? NUGGET : NUGGET_HI, 0, r() * 3, 0);
  }
}
function shipModel(owner, black = false) {
  return model("ship" + owner + (black ? "b" : ""), (v) => {
    const sail = black ? 0x1d1a22 : pc(owner);
    const hull = black ? 0x2b2233 : 0x8a5a33;
    // Drawn tall, with a big sail and a pennant at the masthead, so ships stand out over the land.
    v.ball(0.35, 0.08, 0.1, 0, 0.045, 0, hull);
    v.rbox(0.58, 0.035, 0.17, 0, 0.1, 0, shade(hull, 1.15), 0.015);
    for (const s of [-1, 1]) v.cyl(0.017, 0.022, 0.24, s * 0.31, 0.15, 0, hull, 0, 0, s * 0.5); // high stem and stern posts
    v.cyl(0.015, 0.015, 0.72, 0, 0.46, 0, 0x6b4a2a); // the mast
    v.rbox(0.022, 0.4, 0.34, 0.022, 0.44, 0, sail, 0.025); // the square sail
    v.rbox(0.027, 0.05, 0.35, 0.03, 0.44, 0, black ? 0xeeeeee : 0xfbf7ee, 0.012); // a band across it
    v.rbox(0.02, 0.02, 0.38, 0.0, 0.645, 0, 0x6b4a2a, 0.008); // the yard
    v.cone(0.045, 0.16, 0.0, 0.79, 0.07, sail, Math.PI / 2, 0, 0); // a pennant streaming from the masthead
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) v.rbox(0.017, 0.014, 0.16, i * 0.095, 0.065, s * 0.135, 0xc9a77a, 0.005, s * 0.4, 0, 0); // oars
  });
}
// The Kraken (the sea's robber): a dark crimson head rising out of the water under a
// ridge of spines, big glowing gold eyes with slit pupils under angry brows, a hooked
// beak with teeth, tentacles looping up through the waves all round, and three reared up,
// curling over at the tips, pale suckers on them. Menacing, never gory.
function krakenModel() {
  return model("kraken", (v) => {
    const BODY = 0x9a2a24, DARK = 0x5c1818, DEEP = 0x3c0f12, PALE = 0xe8b49a, EYE = 0xffd23a, BONE = 0xf4ead8;
    v.ball(0.22, 0.1, 0.2, 0, 0.02, 0, DARK);                          // its bulk, just breaking the surface
    v.ball(0.16, 0.3, 0.15, 0, 0.21, -0.04, BODY, -0.28);              // the mantle, rising and leaning back
    for (let i = 0; i < 5; i++) v.cone(0.028, 0.09, 0, 0.27 + i * 0.045, -0.12 - i * 0.025, DEEP, -0.9 - i * 0.1); // a ridge of spines down its back
    for (const s of [-1, 1]) {
      v.ball(0.055, 0.05, 0.035, s * 0.09, 0.14, 0.105, EYE);           // big gold eyes...
      v.rbox(0.014, 0.06, 0.01, s * 0.09, 0.14, 0.14, 0x140a0c, 0.005); // ...with slit pupils
      v.rbox(0.09, 0.022, 0.04, s * 0.085, 0.195, 0.11, DEEP, 0.01, 0, 0, s * 0.45); // brows drawn down into a glare
    }
    v.cone(0.045, 0.08, 0, 0.065, 0.16, DEEP, Math.PI / 2 + 0.5);       // a hooked beak...
    for (const s of [-1, 0, 1]) v.cone(0.012, 0.035, s * 0.025, 0.05, 0.15, BONE, Math.PI); // ...and teeth
    for (let i = 0; i < 6; i++) { // tentacles looping up through the water all round
      const a = 0.4 + (i / 6) * Math.PI * 2, d = 0.34 + (i % 2) * 0.06, r = 0.1 + (i % 3) * 0.028;
      v.arc(r, 0.034, Math.cos(a) * d, -0.01, -Math.sin(a) * d, i % 2 ? BODY : DARK, 0, a, 0);
    }
    for (const [x, z, h, lean] of [[-0.27, 0.08, 0.3, 0.25], [0.27, 0.08, 0.3, -0.25], [0.04, -0.3, 0.36, 0]]) { // three reared up
      v.cap(0.038, h, x, 0.05 + h / 2, z, BODY, lean ? 0 : -0.3, 0, lean);
      const tx = x - Math.sin(lean) * h * 0.9 + (lean ? -Math.sign(lean) * 0.05 : 0), ty = 0.1 + h, tz = z + (lean ? 0 : -0.1);
      v.arc(0.065, 0.03, tx, ty, tz, BODY, 0, lean ? 0 : Math.PI / 2, lean ? -lean * 1.6 : 0.3); // curling over at the tip
      for (let k = 0; k < 3; k++) v.ball(0.017, 0.017, 0.012, x - Math.sin(lean) * k * 0.08, 0.1 + k * 0.09, z + 0.035, PALE);
    }
  });
}
// The mana wards (the knights): what keeps Tempest off. All on a disc in the owner's
// colour; charged (active) their mana shines, uncharged it's dull and the disc is grey.
//  1 a Mana Torch: something grown, not made: a gnarled staff of three twisting stems
//    rooted in the ground, opening at the top like fingers round a flame of mana, a few
//    mana-blue buds on it.
//  2 a Mana Totem: a carved stone pillar (a size up from the torch) with a glowing face,
//    glowing bands and a bright orb in a bowl on top.
//  3 a Mana Turret: a squat dark-stone tower bristling with spiked crenels and amethyst,
//    a ring of glowing slits round it like eyes, its great orb held up in stone claws.
// Charged, the totem's orb becomes two orbs circling each other and the turret's three: one torch
// flame, two totem orbs, three turret orbs, its strength against Tempest (see wardOrbs).
// WARD_ORB: how high each one's orb is; WARD_EYES: the totem's glowing eyes (for the glow).
const WARD_ORB = [0, 0.44, 0.61, 0.8]; // (clear above the totem's bowl and the turret's claws)
const WARD_EYES = [[-0.026, 0.33, 0.052], [0.026, 0.33, 0.052]];
// WARD_ORBIT per level: [how many orbs, orbit radius, orb radius] (a torch's one is its flame).
// Uncharged, there are as many, grey and still. They're drawn big, with dark rims, and grow as
// you zoom out: they're how you tell a ward's level from across the island.
const WARD_ORBIT = { 2: [2, 0.105, 0.078], 3: [3, 0.125, 0.078] };
const WARD_FLAME = 0.085;
// whole: with its flame or orbs built in, still (for the see-through piece you're placing);
// on the board they're drawn apart, and move (wardFlames, wardOrbs).
function knightModel(owner, level, active, whole = false) {
  return model(`knight${owner}${level}${active ? "a" : ""}${whole ? "w" : ""}`, (v) => {
    const col = pc(owner);
    const orb = active ? MANA_POOL : 0x5a6478, orb2 = active ? MANA_DEEP : 0x46505f;
    v.cyl(0.14, 0.15, 0.035, 0, 0.018, 0, active ? col : 0x9a96a8); // base
    if (whole && level === 1) v.cone(WARD_FLAME * 0.9, WARD_FLAME * 3, 0, WARD_ORB[1] + WARD_FLAME, 0, orb);
    if (whole && level > 1) {
      const [n, ring, rad] = WARD_ORBIT[level];
      for (let i = 0; i < n; i++) v.ball(rad, rad, rad, Math.cos((i / n) * 6.283) * ring, WARD_ORB[level], Math.sin((i / n) * 6.283) * ring, orb);
    }
    if (level === 1) {
      const WOOD = 0x5e4026, WOOD_2 = 0x74512f;
      for (let i = 0; i < 3; i++) { // three stems twisting up round each other
        const a = (i / 3) * Math.PI * 2;
        v.cyl(0.011, 0.02, 0.2, Math.cos(a) * 0.022, 0.13, Math.sin(a) * 0.022, i % 2 ? WOOD : WOOD_2, Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
        v.cyl(0.009, 0.012, 0.16, Math.cos(a + 1) * 0.02, 0.3, Math.sin(a + 1) * 0.02, i % 2 ? WOOD_2 : WOOD, -Math.sin(a + 1) * 0.2, 0, Math.cos(a + 1) * 0.2);
        v.cone(0.012, 0.09, Math.cos(a + 0.5) * 0.05, 0.4, Math.sin(a + 0.5) * 0.05, WOOD, Math.sin(a + 0.5) * 0.7, 0, -Math.cos(a + 0.5) * 0.7); // fingers opening round the flame
        v.cone(0.014, 0.1, Math.cos(a + 0.3) * 0.06, 0.03, Math.sin(a + 0.3) * 0.06, WOOD, Math.sin(a + 0.3) * 1.25, 0, -Math.cos(a + 0.3) * 1.25); // roots
      }
      v.rbox(0.045, 0.025, 0.045, 0, 0.2, 0, col, 0.01, 0, 0.5, 0); // a band of the owner's colour, bound round
      for (const [x, y, z] of [[0.035, 0.26, 0.01], [-0.03, 0.17, 0.025], [0.01, 0.31, -0.035]]) v.ball(0.014, 0.018, 0.014, x, y, z, orb); // mana buds
    } else if (level === 2) {
      for (const [y, w, c] of [[0.08, 0.125, WELL_STONE], [0.19, 0.105, shade(WELL_STONE, 0.9)], [0.3, 0.095, WELL_STONE]])
        v.rbox(w, 0.1, w, 0, y, 0, c, 0.018, 0, 0.4, 0); // carved blocks
      v.rbox(0.112, 0.03, 0.112, 0, 0.24, 0, col, 0.01, 0, 0.4, 0); // a band in the owner's colour
      for (const y of [0.135, 0.36]) v.rbox(0.13, 0.014, 0.13, 0, y, 0, orb, 0.006, 0, 0.4, 0); // glowing bands
      for (const [x, y, z] of WARD_EYES) v.ball(0.016, 0.016, 0.008, x, y, z, orb); // a carved face, its eyes lit
      v.rbox(0.03, 0.01, 0.01, 0, 0.29, 0.054, orb2, 0.004); // and its mouth
      v.cyl(0.065, 0.045, 0.05, 0, 0.41, 0, WELL_STONE); // the bowl
    } else {
      const DARK = TOWER_FOOT, DARK_2 = shade(TOWER_FOOT, 1.3);
      v.cyl(0.12, 0.14, 0.32, 0, 0.18, 0, DARK_2); // the turret, of dark crag stone
      v.cyl(0.15, 0.15, 0.05, 0, 0.05, 0, DARK); // its footing
      v.rbox(0.27, 0.035, 0.27, 0, 0.3, 0, col, 0.012); // a band in the owner's colour
      for (let i = 0; i < 6; i++) { // spiked crenels, leaning out
        const a = (i / 6) * Math.PI * 2;
        v.cone(0.03, 0.14, Math.cos(a) * 0.11, 0.39, Math.sin(a) * 0.11, DARK, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
        v.rbox(0.03, 0.05, 0.016, Math.cos(a + 0.5) * 0.128, 0.19, Math.sin(a + 0.5) * 0.128, orb, 0.006, 0, -(a + 0.5) + Math.PI / 2, 0); // a ring of glowing slits
      }
      for (let i = 0; i < 4; i++) { // stone claws holding up the orb
        const a = (i / 4) * Math.PI * 2 + 0.4;
        v.cone(0.018, 0.16, Math.cos(a) * 0.06, 0.53, Math.sin(a) * 0.06, DARK, -Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
      }
      for (const [x, z, t, h] of [[0.15, 0.06, 0.35, 0.14], [-0.13, 0.1, -0.45, 0.12], [0.02, -0.16, 0.3, 0.1], [-0.08, -0.12, -0.3, 0.09]])
        v.crystal(0.025, h, x, 0.03, z, AME, AME_TIP, t, 0, -t); // amethyst bristling at its foot
      v.ball(0.06, 0.012, 0.06, 0, 0.4, 0, orb2); // its light pooled on the roof
    }
  });
}
function chapmanModel(owner) {
  return model("chapman" + owner, (v) => {
    v.cap(0.04, 0.08, 0, 0.12, 0, pc(owner));
    v.ball(0.035, 0.035, 0.035, 0, 0.23, 0, 0xf2c8a0);
    v.cyl(0.04, 0.04, 0.02, 0, 0.26, 0, 0x5a3a26);
    v.rbox(0.09, 0.11, 0.06, 0, 0.15, -0.06, 0x9c6b3c, 0.02); // his pack
    v.cyl(0.006, 0.006, 0.3, 0.06, 0.15, 0.02, 0x6b4a2a);
  });
}

// ---------- canvas signs (numbers, harbours) ----------
function signTexture(draw, w = 128, h = 128) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
const numberTex = new Map();
// Drawn at 256 px (half-size coordinates, scaled up) so they stay crisp when large.
function numberSign(n, dim) {
  const key = n + (dim ? "d" : "");
  if (!numberTex.has(key)) {
    numberTex.set(key, signTexture((g, W) => {
      g.scale(W / 128, W / 128);
      const w = 128;
      const red = n === 6 || n === 8, pips = 6 - Math.abs(7 - n);
      g.fillStyle = dim ? "#9d978a" : "#fffaf0";
      g.strokeStyle = "#1d1424";
      g.lineWidth = 9;
      g.beginPath();
      g.arc(w / 2, w / 2, w / 2 - 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = red ? "#c4281c" : "#1d1424";
      g.font = `900 ${red ? 66 : 60}px Georgia, serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), w / 2, w / 2 - 6);
      for (let i = 0; i < pips; i++) {
        g.beginPath();
        g.arc(w / 2 + (i - (pips - 1) / 2) * 12, w / 2 + 34, 4.5, 0, Math.PI * 2);
        g.fill();
      }
    }, 256, 256));
  }
  return numberTex.get(key);
}
const RES_HEX = { timber: "#3f6b3a", limestone: "#eceeec", chicken: "#9cc06a", oats: "#1e8fd6", stone: "#8e4fd6", any: "#fff6e6" };
function harbourSign(kind) {
  return signTexture((g, w, h) => {
    g.fillStyle = RES_HEX[kind];
    g.strokeStyle = "#2b1d33";
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(6, 6, w - 12, h - 12, 22);
    g.fill();
    g.stroke();
    g.fillStyle = kind === "any" || kind === "chicken" || kind === "limestone" ? "#2b1d33" : "#fff6e6";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 46px Georgia, serif";
    g.fillText(kind === "any" ? "3:1" : "2:1", w / 2, h / 2 - (kind === "any" ? 0 : 14));
    if (kind !== "any") {
      g.font = "26px Georgia, serif";
      g.fillText(t("res." + kind), w / 2, h / 2 + 26, w - 20);
    }
  }, 160, 128);
}

// ---------- outline pass ----------
// srgbOut: write the finished picture already in sRGB, for a smoothing pass after it (the
// board's), rather than straight to the screen (the lobby's). glowFlag: the normal pass
// marks glowing mana in its alpha (the board's normalMat), to ink it lightly.
export function makePost(rtColor, rtNormal, { srgbOut = false, glowFlag = false } = {}) {
  const defines = {};
  if (srgbOut) defines.SRGB_OUT = 1;
  if (glowFlag) defines.GLOW_FLAG = 1;
  return new THREE.ShaderMaterial({
    defines,
    uniforms: {
      tColor: { value: rtColor.texture },
      tNormal: { value: rtNormal.texture },
      tDepth: { value: rtNormal.depthTexture },
      texel: { value: new THREE.Vector2() },
      texelN: { value: new THREE.Vector2() },
      cnear: { value: 0.1 }, cfar: { value: 100 },
      fadeNear: { value: 20 }, fadeFar: { value: 38 },
      ink: { value: new THREE.Color(INK) },
      grade: { value: new THREE.Color(1, 1, 1) },
      inkMix: { value: 1.0 },
      depthNoise: { value: 0 },
    },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `
      uniform sampler2D tColor, tNormal, tDepth;
      uniform vec2 texel, texelN;
      uniform float cnear, cfar, fadeNear, fadeFar, inkMix, depthNoise;
      uniform vec3 ink, grade;
      varying vec2 vUv;
      // The depth buffer is linear in 1/distance, so flat (even sloped) surfaces have no
      // second difference; steps do. Rescaled to world units below.
      float D(vec2 uv) { float d = texture2D(tDepth, uv).x; return (cfar - d * (cfar - cnear)) / (cnear * cfar); }
      vec3 N(vec2 uv) { return texture2D(tNormal, uv).xyz; }
      // A step in depth across this pixel (the second difference) counts only when it's big
      // beside the slope on either side, as at a real edge. Far off and seen nearly edge-on
      // (the sea toward the horizon) the depth buffer's rounding makes small wobbles on a
      // steep slope; those are left alone, or they'd ink the whole horizon in black lines.
      // It must also stand well clear of the rounding itself (depthNoise: a few steps of
      // the buffer's precision, in the same units), which matters most on phones and
      // close in, where flat land seen edge-on would otherwise fill in black.
      float depthStep(vec2 uv, vec2 o, float dc) {
        float a = D(uv - o), b = D(uv + o), s = abs(a + b - 2. * dc);
        return s * step(0.3 * max(abs(a - dc), abs(b - dc)), s) * step(depthNoise, s);
      }
      void main() {
        vec3 col = texture2D(tColor, vUv).rgb * grade;
        // Steps in depth, checked along both axes and both diagonals, so a line at any
        // angle is found the same way (with only the axes, diagonal edges broke into dashes).
        vec2 dx = vec2(texel.x, 0.), dy = vec2(0., texel.y), d1 = vec2(texel.x, texel.y), d2 = vec2(texel.x, -texel.y);
        float dc = D(vUv);
        float de = max(max(depthStep(vUv, dx, dc), depthStep(vUv, dy, dc)), 0.5 * max(depthStep(vUv, d1, dc), depthStep(vUv, d2, dc)));
        // Turns in the surface: compare the pixels on either side (two pixels apart), so a
        // rounded corner, whose turn is spread over a few pixels up close, still inks.
        vec2 nx = vec2(texelN.x, 0.), ny = vec2(0., texelN.y), n1 = vec2(texelN.x, texelN.y) * 0.7071, n2 = vec2(texelN.x, -texelN.y) * 0.7071;
        float ne = max(max(distance(N(vUv - nx), N(vUv + nx)), distance(N(vUv - ny), N(vUv + ny))),
                       max(distance(N(vUv - n1), N(vUv + n1)), distance(N(vUv - n2), N(vUv + n2))));
        float L = 1.0 / dc;
        de *= L * L;
        // A surface seen edge-on hides a long strip behind every little bump on it (a rim,
        // a stone, a furrow), so seen from low down those jumps in depth are big though the
        // bumps are small. Weigh them by how squarely the surface faces us: from above
        // nothing changes, while at eye level the land and sea no longer fill in black and
        // only real outlines (a croft against the hill behind it) still pass.
        de *= max(abs(N(vUv).z * 2. - 1.), 0.05);
        float fade = 1.0 - smoothstep(fadeNear, fadeFar, L);
        // Soft shoulders, so a faint edge gets a faint line rather than all or nothing:
        // the lines' own ends and corners come out smoother, less stepped.
        float edge = max(smoothstep(0.03, 0.1, de), smoothstep(0.35, 0.75, ne)) * fade;
        // Glowing mana (flagged in the normal pass's alpha) keeps only a light line on its
        // own side, so the blue shines rather than sitting inside a heavy black ring.
        #ifdef GLOW_FLAG
        edge *= 1. - 0.8 * (1. - texture2D(tNormal, vUv).a);
        #endif
        gl_FragColor = vec4(mix(col, ink, edge * inkMix), 1.);
        #include <colorspace_fragment>
        #ifdef SRGB_OUT
        gl_FragColor.rgb = mix(gl_FragColor.rgb * 12.92, 1.055 * pow(clamp(gl_FragColor.rgb, 0., 1.), vec3(1. / 2.4)) - 0.055, step(0.0031308, gl_FragColor.rgb));
        #endif
      }`,
    depthTest: false,
    depthWrite: false,
  });
}

// ---------- the world ----------
export function createWorld() {
  const canvas = document.createElement("canvas");
  canvas.className = "world-canvas";
  canvas.setAttribute("aria-label", t("title"));
  canvas.tabIndex = 0;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const phone = Math.min(screen.width, screen.height) < 700;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 20, 40);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const hemi = new THREE.HemisphereLight(0xfff4ec, 0x7d6fa8, 1.15);
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  scene.add(hemi, sun, sun.target);
  const SUN_OFF = new THREE.Vector3(-5, 12, 4);
  let lastView = null;
  // The light follows the island's own clock (day and night, below), whatever the
  // panels' theme; this only re-applies it.
  function setMood() {
    applyClock();
    placeCamera();
  }

  const rtColor = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  rtColor.texture.colorSpace = THREE.SRGBColorSpace;
  // Multisampled too, so the ink is found on smoothed edges: lines come out even, not stepped.
  const rtNormal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  rtNormal.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
  // Normals for the ink, plus a flag in alpha: 0 where the surface is glowing mana (its
  // vertex colour one of the mana blues), 1 everywhere else, background included.
  const normalMat = new THREE.MeshNormalMaterial({ vertexColors: true });
  normalMat.onBeforeCompile = (sh) => {
    sh.uniforms.manaA = { value: new THREE.Color(MANA_POOL) };
    sh.uniforms.manaB = { value: new THREE.Color(MANA_DEEP) };
    sh.vertexShader = sh.vertexShader.replace("void main() {", `varying vec3 vInkCol;
void main() {
  vInkCol = vec3(0.);
  #ifdef USE_COLOR
  vInkCol = color.rgb;
  #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", "uniform vec3 manaA, manaB;\nvarying vec3 vInkCol;\nvoid main() {")
      .replace(/gl_FragColor = vec4\( packNormalToRGB\( normal \), opacity \);/,
        "gl_FragColor = vec4( packNormalToRGB( normal ), step( 0.03, min( distance( vInkCol, manaA ), distance( vInkCol, manaB ) ) ) );");
  };
  const post = makePost(rtColor, rtNormal, { srgbOut: true, glowFlag: true });
  const inkPx = new THREE.Vector2(1e-3, 1e-3); // the ink's sample spacing at its finest, in texture units (see inkWidth)
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
  // The inked picture goes to rtInk, then a light smoothing pass (FXAA) takes the stair
  // steps off every line on its way to the screen: one more full-screen pass, nine reads.
  const rtInk = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const smooth = new THREE.ShaderMaterial({
    uniforms: { tex: { value: rtInk.texture }, px: { value: new THREE.Vector2(1e-3, 1e-3) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `
      uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
      void main() {
        const vec3 W = vec3(0.299, 0.587, 0.114);
        vec3 m = texture2D(tex, vUv).rgb;
        float lNW = dot(texture2D(tex, vUv + vec2(-1., -1.) * px).rgb, W), lNE = dot(texture2D(tex, vUv + vec2(1., -1.) * px).rgb, W);
        float lSW = dot(texture2D(tex, vUv + vec2(-1., 1.) * px).rgb, W), lSE = dot(texture2D(tex, vUv + vec2(1., 1.) * px).rgb, W);
        float lM = dot(m, W);
        float lo = min(lM, min(min(lNW, lNE), min(lSW, lSE))), hi = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float red = max((lNW + lNE + lSW + lSE) * (0.25 / 8.), 1. / 128.);
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8., 8.) * px;
        vec3 a = 0.5 * (texture2D(tex, vUv + dir * (1. / 3. - 0.5)).rgb + texture2D(tex, vUv + dir * (2. / 3. - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(tex, vUv - dir * 0.5).rgb + texture2D(tex, vUv + dir * 0.5).rgb);
        float lB = dot(b, W);
        gl_FragColor = vec4(lB < lo || lB > hi ? a : b, 1.);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const smoothQuad = new THREE.Mesh(postQuad.geometry, smooth);

  const land = new THREE.Group(), pieces = new THREE.Group(), signs = new THREE.Group(), markers = new THREE.Group(), picks = new THREE.Group();
  scene.add(land, pieces, markers, picks);
  // Number chits and harbour signs are drawn last, over the finished (inked) picture, so
  // no outline or scenery is ever drawn across them.
  const overlay = new THREE.Scene();
  overlay.add(signs);
  let sea = null, seaNear = null, surf = null;

  // ----- camera rig: a point on the ground, a distance, a turn and a tilt -----
  const cam = { x: 0, z: 0, dist: 12, yaw: 0, tilt: 0.95, minTilt: 0.12, maxTilt: 1.45, fitDist: 12, bounds: { x0: -5, x1: 5, z0: -5, z1: 5 } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let ext = { w: 10, d: 10 }, userMoved = false;
  // Far enough back to see the whole map across this screen's width and height.
  // On a tall phone screen a wide map is turned a quarter, so its long side runs down the screen.
  const turned = () => (camera.aspect < 1) === (ext.w > ext.d) && Math.abs(ext.w - ext.d) > 1;
  function fitDistance() {
    const v = (camera.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(v / 2) * camera.aspect);
    const across = turned() ? ext.d : ext.w, along = turned() ? ext.w : ext.d;
    return Math.max((along / 2) / Math.tan(v / 2) * 0.85, (across / 2) / Math.tan(hf / 2)) + 1;
  }
  function refit() {
    cam.fitDist = fitDistance();
    if (!userMoved) {
      cam.yaw = turned() ? Math.PI / 2 : 0;
      cam.dist = cam.fitDist;
      cam.x = (cam.bounds.x0 + cam.bounds.x1) / 2;
      cam.z = (cam.bounds.z0 + cam.bounds.z1) / 2;
    }
  }
  function moveCamera() {
    userMoved = true;
    placeCamera();
  }
  // Signs grow a little as you zoom out (up to 1.7x), so numbers stay readable on a
  // whole-island view without crowding each other.
  // So do the mana wards' orbs and flames, so their level reads from up there too.
  const wardGrow = { value: 1 };
  function scaleSigns() {
    const k = Math.max(1, Math.min(1.7, cam.dist / 10));
    wardGrow.value = Math.max(1, Math.min(1.6, cam.dist / 8));
    for (const sp of signs.children) {
      const b = (sp.userData.base || 0.36) * k;
      sp.scale.set(b, b * (sp.userData.aspect || 1), 1);
    }
  }
  function placeCamera() {
    if (![cam.x, cam.z, cam.dist, cam.yaw, cam.tilt].every(Number.isFinite)) { // never leave the view lost for good
      Object.assign(cam, { x: 0, z: 0, dist: 12, yaw: 0, tilt: 0.95 });
      userMoved = false;
      refit();
    }
    cam.tilt = clamp(cam.tilt, cam.minTilt, cam.maxTilt);
    cam.dist = clamp(cam.dist, 2.2, cam.fitDist * 1.8);
    cam.x = clamp(cam.x, cam.bounds.x0, cam.bounds.x1);
    cam.z = clamp(cam.z, cam.bounds.z0, cam.bounds.z1);
    const lookY = TOP * 0.5;
    const ch = Math.cos(cam.tilt);
    camera.position.set(cam.x + Math.sin(cam.yaw) * ch * cam.dist, lookY + Math.sin(cam.tilt) * cam.dist, cam.z + Math.cos(cam.yaw) * ch * cam.dist);
    camera.lookAt(cam.x, lookY, cam.z);
    camera.near = Math.max(0.2, cam.dist * 0.04); // no nearer than needs be: the depth buffer's precision depends on it
    camera.far = Math.max(cam.dist * 4 + 30, CLOUD_R + 20); // out past the clouds
    camera.updateProjectionMatrix();
    scene.fog.near = cam.dist * 1.6 + 8;
    scene.fog.far = cam.dist * 3.2 + 24;
    post.uniforms.cnear.value = camera.near;
    post.uniforms.cfar.value = camera.far;
    // Eight steps of a 24-bit depth buffer, as a change in 1/distance (what D() reads).
    post.uniforms.depthNoise.value = (8 / 16777216) * (1 / camera.near - 1 / camera.far);
    post.uniforms.fadeNear.value = scene.fog.near;
    post.uniforms.fadeFar.value = scene.fog.far;
    const span = clamp(cam.dist * 0.9, 6, 16);
    const sc = sun.shadow.camera;
    Object.assign(sc, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 60 });
    sc.updateProjectionMatrix();
    sun.shadow.normalBias = Math.max(0.02, (2 * span) / sun.shadow.mapSize.x * 1.5);
    sun.position.set(cam.x, 0, cam.z).add(SUN_OFF);
    sun.target.position.set(cam.x, 0, cam.z);
    scaleSigns();
    inkWidth();
    dirty = true;
  }

  // ----- sizing -----
  let dirty = true, width = 0, height = 0;
  // How far apart the ink pass looks: three quarters of a CSS pixel, and up to 1.7 times
  // that up close, so outlines thicken a little as you zoom in (as a drawn line would) and
  // rounded corners, whose turn spreads over more pixels up close, still get their line.
  function inkWidth() {
    const k = clamp(9 / cam.dist, 1, 1.7);
    post.uniforms.texel.value.copy(inkPx).multiplyScalar(k);
    post.uniforms.texelN.value.copy(inkPx).multiplyScalar(k);
  }
  function resize() {
    const r = el.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    rtColor.setSize(size.x, size.y);
    rtNormal.setSize(size.x, size.y);
    rtInk.setSize(size.x, size.y);
    smooth.uniforms.px.value.set(1 / size.x, 1 / size.y);
    // Three quarters of a CSS pixel (never under one real pixel): a finer line than before.
    const ip = Math.max(1, renderer.getPixelRatio() * 0.75);
    inkPx.set(ip / size.x, ip / size.y);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 60 : 42;
    lifeScale.value = size.y / (2 * Math.tan((camera.fov * Math.PI) / 360)); // point sizes in world units
    refit();
    placeCamera();
  }

  // ----- heights (Volcanic Ruin's volcano) -----
  // A raised hex stands HSTEP higher for each level; a corner stands as high as the highest
  // land hex at it (as in the rules), and an edge runs from one corner's height to the other's.
  const HSTEP = 0.84; // a Ladder's height (LADDER, nearly upright)
  let zOf = new Map(), seaKeys = new Set(), landKeys = new Set();
  const hexLift = (key) => (zOf.get(key) || 0) * HSTEP;
  const vertLift = (id) => Math.max(0, ...cornerHexes(id).map((k) => zOf.get(k) || 0)) * HSTEP;
  function setHeights(view) {
    zOf = new Map(view.board.hexes.filter((h) => h.z && h.t !== "sea" && h.t !== "fog").map((h) => [hexKey(h.q, h.r), h.z]));
    seaKeys = new Set(view.board.hexes.filter((h) => h.t === "sea").map((h) => hexKey(h.q, h.r)));
    landKeys = new Set(view.board.hexes.filter((h) => h.t !== "sea" && h.t !== "fog").map((h) => hexKey(h.q, h.r)));
  }
  // Where a building at a corner stands. On the summit (Volcanic Ruin) its corners are
  // shared with the neck and base below, so a building there is drawn pulled in onto the
  // summit's top, to stand plainly on the volcano itself.
  function standAt(id) {
    const p = cornerToPixel(id);
    const top = cornerHexes(id).find((k) => zOf.get(k) === 3);
    if (!top) return p;
    const c = hexToPixel(...top.split(",").map(Number));
    return { x: p.x + (c.x - p.x) * 0.24, y: p.y + (c.y - p.y) * 0.24 };
  }
  // An edge's middle and its turn. A hex side lies flat, at the height of the higher of its
  // land hexes; along a cliff's top it's drawn a little in from the edge, on the higher
  // hex. (An older Ladder on a slope, slope: true, is tilted from one corner's top to the other's.)
  function edgePose(id, slope = false) {
    const [ka, kb] = id.split("|");
    const a = cornerToPixel(ka), b = cornerToPixel(kb);
    const ang = -Math.atan2(b.y - a.y, b.x - a.x);
    if (slope) {
      const la = vertLift(ka), lb = vertLift(kb), len = Math.hypot(b.x - a.x, b.y - a.y);
      return { x: (a.x + b.x) / 2, z: (a.y + b.y) / 2, lift: (la + lb) / 2, ang, tilt: Math.atan2(lb - la, len) };
    }
    const hs = cornerHexes(ka).filter((x) => cornerHexes(kb).includes(x));
    const zs = hs.map((x) => zOf.get(x) || 0), z = Math.max(0, ...zs);
    let x = (a.x + b.x) / 2, zz = (a.y + b.y) / 2;
    if (hs.length === 2 && zs[0] !== zs[1]) { // along a cliff's top: onto the higher hex
      const c = hexToPixel(...hs[zs[0] > zs[1] ? 0 : 1].split(",").map(Number));
      x += (c.x - x) * 0.1; zz += (c.y - zz) * 0.1;
    }
    return { x, z: zz, lift: z * HSTEP, ang, tilt: 0 };
  }

  // A Ladder up a cliff face (King of the Hill, pieces.l): it takes no hex side but stands
  // on the vertical face of the hex over the birlinn's edge, its foot on the boat's
  // gunwale near the bow and its top at the cliff's edge, rungs along the face, so you
  // climb straight from the deck to the land above. sx: its length, against the model's.
  function cliffPose(id) {
    const [ka, kb] = id.split("|");
    const seaHex = cornerHexes(ka).find((x) => seaKeys.has(x) && cornerHexes(kb).includes(x));
    const lift = Math.max(vertLift(ka), vertLift(kb));
    const A = cornerToPixel(ka), B = cornerToPixel(kb);
    const S = seaHex ? hexToPixel(...seaHex.split(",").map(Number)) : { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    const el = Math.hypot(B.x - A.x, B.y - A.y), ex = (B.x - A.x) / el, ez = (B.y - A.y) / el;
    const px = A.x + ex * 0.3, pz = A.y + ez * 0.3; // toward the bow
    let nx = -ez, nz = ex;
    if ((S.x - px) * nx + (S.y - pz) * nz < 0) { nx = -nx; nz = -nz; } // out over the water
    const out = 0.2, foot = SEA_Y + 0.11 - TOP, top = lift + 0.02, rise = top - foot;
    return { x: px + (nx * out) / 2, z: pz + (nz * out) / 2, lift: (foot + top) / 2, ang: Math.atan2(nz, -nx), tilt: Math.atan2(rise, out), sx: Math.hypot(rise, out) / 0.86 };
  }

  // A Ladder up the cliff at a corner (King of the Hill, pieces.l by corner id): it runs up
  // the hex's vertical corner itself, from the ground below (or the water, at a shore) to
  // the cliff top, its face turned out over the lower ground. len: how long it's made.
  function cornerPose(v) {
    const P = cornerToPixel(v), lift = vertLift(v);
    const around = cornerHexes(v), seas = around.filter((x) => seaKeys.has(x));
    const lands = around.filter((x) => landKeys.has(x));
    const low = lands.length ? Math.min(...lands.map((x) => zOf.get(x) || 0)) : 0;
    const below = seas.length ? seas : lands.filter((x) => (zOf.get(x) || 0) === low); // what it stands on
    let nx = 0, nz = 1;
    if (below.length) {
      const cs = below.map((x) => hexToPixel(...x.split(",").map(Number)));
      nx = cs.reduce((t, c) => t + c.x, 0) / cs.length - P.x; nz = cs.reduce((t, c) => t + c.y, 0) / cs.length - P.y;
      const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;
    }
    const out = 0.16, foot = seas.length ? SEA_Y + 0.06 - TOP : low * HSTEP + 0.01, top = lift + 0.02, rise = top - foot;
    return { x: P.x + (nx * out) / 2, z: P.y + (nz * out) / 2, lift: (foot + top) / 2, ang: Math.atan2(nz, -nx), tilt: Math.atan2(rise, out), len: Math.hypot(rise, out) };
  }

  // Lava flows (Volcanic Ruin): from the crater's lip out across the summit, over the side
  // that has the flow (no road crosses it), down the cliff and a little way out onto the
  // hex below. A run of flattened blobs in two hot colours; part of the land's one mesh.
  function lavaFlows(vb, h, lava, lift) {
    const c = hexToPixel(h.q, h.r), key = hexKey(h.q, h.r), r = seeded(key + "lava");
    for (const id of lava) {
      const [ka, kb] = id.split("|");
      const a = cornerToPixel(ka), b = cornerToPixel(kb);
      const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      let dx = mx - c.x, dz = mz - c.y;
      const d = Math.hypot(dx, dz); dx /= d; dz /= d;
      const below = cornerHexes(ka).find((x) => x !== key && cornerHexes(kb).includes(x));
      const low = TOP + (zOf.get(below) || 0) * HSTEP, high = TOP + lift;
      const blob = (t, y, w, col) => {
        const wob = Math.sin(t * 9 + r() * 6) * 0.04; // it winds a little
        vb.ball(w, 0.022, w * 0.8, c.x + dx * t - dz * wob, y, c.y + dz * t + dx * wob, col, 0, -Math.atan2(dz, dx), 0);
      };
      for (let t = 0.44; t <= 0.9; t += 0.07) blob(t, high + 0.012, 0.11 - (t - 0.44) * 0.05, t % 0.14 < 0.07 ? LAVA : LAVA_HOT); // across the top
      for (let y = high - 0.04; y > low; y -= 0.07) // down the cliff
        vb.ball(0.07, 0.05, 0.035, c.x + dx * 0.9, y, c.y + dz * 0.9, (y * 10) % 2 < 1 ? LAVA : LAVA_HOT);
      for (let t = 1.0; t <= 1.3; t += 0.08) blob(t, low + 0.012, 0.09 - (t - 1) * 0.12, LAVA); // pooling below
    }
  }

  // Which side of its edge each birlinn floats on (the sea hex it leans into). At a shore
  // there's only the water side. Out on open water a long winding line would bunch up on
  // the hexes its edges share, like a centipede, so each birlinn takes the side fewer of
  // the birlinns already placed at its corners lean into: the sides alternate along a
  // line. Placed oldest first, so building a new one never moves the old.
  function shipSides(view) {
    const out = new Map(), lean = new Map(); // edge -> hex; hex -> [corners of birlinns leaning in]
    const ships = Object.entries(view.pieces.e).filter(([, e]) => e.kind === "ship")
      .sort(([a, x], [b, y]) => (x.turn || 0) - (y.turn || 0) || (a < b ? -1 : 1));
    for (const [id] of ships) {
      const [ka, kb] = id.split("|");
      const seas = cornerHexes(ka).filter((x) => seaKeys.has(x) && cornerHexes(kb).includes(x));
      if (!seas.length) continue;
      const crowd = (h) => (lean.get(h) || []).filter((v) => v === ka || v === kb).length;
      const pick = seas.length < 2 ? seas[0] : crowd(seas[1]) < crowd(seas[0]) ? seas[1] : seas[0];
      out.set(id, pick);
      lean.set(pick, [...(lean.get(pick) || []), ka, kb]);
    }
    return out;
  }

  // ----- building the island -----
  let builtSig = null, numbersKey = "";
  function buildLand(view, keepView = false) {
    for (const g of [land, signs]) for (const c of [...g.children]) { g.remove(c); if (!c.isSprite) c.geometry?.dispose?.(); }
    if (sea) { scene.remove(sea, seaNear, surf); seaNear.geometry.dispose(); surf.geometry.dispose(); }
    buildHaar(view);
    const vb = new VB(0.55);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const manaAt = []; // where the mana springs glow
    for (const h of view.board.hexes) {
      const c = hexToPixel(h.q, h.r);
      x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.y); z1 = Math.max(z1, c.y);
      if (h.t === "fog") continue; // open water under the haar (the fog is drawn by buildHaar)
      if (h.t === "sea") continue;
      vb.hex(1.1, 0.16, c.x, SEA_Y + 0.08, c.y, SAND); // beach, seen only along the coast
      const lift = (h.z || 0) * HSTEP, top = TOP + lift;
      // A raised hex (the volcano) stands on a column of dark basalt, banded at each level.
      vb.hex(1.0, top - SEA_Y, c.x, SEA_Y + (top - SEA_Y) / 2 - 0.03, c.y, lift ? BASALT : h.t === "crags" ? CRAG_SIDE : SOIL);
      for (let k = 1; k <= (h.z || 0); k++) vb.hex(1.005, 0.035, c.x, TOP + (k - 1) * HSTEP + 0.06, c.y, BASALT_BAND);
      // A darker bevelled rim round a slightly raised face: every hex clearly outlined.
      // Gold burns get a gold rim instead (the same width as every other).
      const gold = h.t === "gold";
      vb.dy = lift;
      vb.hex(1.0, 0.06, c.x, TOP - 0.03, c.y, gold ? GOLD_RIM : shade(GROUND[h.t], 0.6));
      vb.hex(0.9, 0.06, c.x, TOP - 0.024, c.y, GROUND[h.t]);
      const glowsBefore = manaAt.length;
      if (h.z === 3) crater(vb, h, c.x, c.y); // the summit: the volcano's crater
      else decorate(vb, h, c.x, c.y, manaAt);
      vb.dy = 0;
      if (h.z === 3 && view.board.lava) lavaFlows(vb, h, view.board.lava, lift);
      for (let k = glowsBefore; k < manaAt.length; k++) manaAt[k][1] += lift;
      vb.dy = 0;
    }
    buildMana(manaAt);
    // Harbours: a wooden jetty out from the coast, and a sign.
    for (const hb of view.board.harbors) {
      const [ka, kb] = hb.e.split("|");
      const a = cornerToPixel(ka), b = cornerToPixel(kb);
      const seaHex = view.board.hexes.find((h) => h.t === "sea" && hexCorners(h.q, h.r).includes(ka) && hexCorners(h.q, h.r).includes(kb));
      if (!seaHex) continue;
      const sc = hexToPixel(seaHex.q, seaHex.r);
      const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      const dx = sc.x - mx, dz = sc.y - mz, ang = Math.atan2(dz, dx);
      vb.rbox(0.6, 0.04, 0.16, mx + dx * 0.32, 0.02, mz + dz * 0.32, 0x9c6b3c, 0.015, 0, -ang, 0);
      for (const s of [-1, 1]) for (const f of [0.15, 0.5]) vb.cyl(0.02, 0.02, 0.26, mx + dx * f + Math.sin(ang) * s * 0.08, -0.06, mz + dz * f - Math.cos(ang) * s * 0.08, 0x6b4a2a);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: harbourSign(hb.kind), depthWrite: false, fog: false, alphaTest: 0.02, transparent: true }));
      sp.userData.base = 0.42;
      sp.userData.aspect = 0.34 / 0.42;
      sp.material.depthTest = false;
      sp.renderOrder = 19;
      sp.position.set(mx + dx * 0.62, 0.3, mz + dz * 0.62);
      sp.layers.set(GLOW_LAYER);
      signs.add(sp);
    }
    land.add(vb.mesh());
    // The sea reaches past the fog, however far out you zoom (the far isles stand on it).
    const R = Math.max(x1 - x0, z1 - z0) + 140;
    sea = new THREE.Mesh(new THREE.CircleGeometry(R, 48), seaMaterial(0x4fb4dc));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set((x0 + x1) / 2, SEA_Y, (z0 + z1) / 2);
    sea.receiveShadow = true;
    // The open sea is a flat plane with nothing on it to outline, so it stays out of the
    // ink pass altogether: seen nearly edge-on toward the horizon, the depth buffer can't
    // hold it steady (above all on phones, zoomed in close), and the ink would trace its
    // rounding as black bands. Islands and ships still get their lines against it.
    sea.layers.set(GLOW_LAYER);
    // The board's own sea (and fog) hexes lie just over the ocean in the lighter colour,
    // so the open ocean round them reads as deeper water. Same wave shader, so the
    // swell runs straight across the join.
    const nv = new VB(0.5);
    for (const h of view.board.hexes) {
      if (h.t !== "sea" && h.t !== "fog") continue;
      const c = hexToPixel(h.q, h.r);
      nv.hex(1.0, 0.002, c.x, SEA_Y + 0.002, c.y, 0xffffff);
    }
    seaNear = new THREE.Mesh(nv.geometry(), seaMaterial(0x4fb4dc));
    seaNear.receiveShadow = true;
    // Seen nearly edge-on (at eye level) a hair's height is too little for the depth buffer
    // to tell these from the ocean beneath, so they're pulled forward in depth instead of
    // relying on the height, and (like the ocean) left out of the ink pass.
    seaNear.material.polygonOffset = true;
    seaNear.material.polygonOffsetFactor = -2;
    seaNear.material.polygonOffsetUnits = -4;
    seaNear.layers.set(GLOW_LAYER);
    surf = buildSurf(view);
    scene.add(sea, seaNear, surf);
    // Faint hex lines on the sea, so birlinns and the Kraken have places to be.
    const pts = [];
    for (const h of view.board.hexes) {
      if (h.t !== "sea") continue;
      const cs = hexCorners(h.q, h.r).map((id) => cornerToPixel(id));
      for (let i = 0; i < 6; i++) {
        const p = cs[i], q = cs[(i + 1) % 6];
        pts.push(p.x, SEA_Y + 0.015, p.y, q.x, SEA_Y + 0.015, q.y);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.35 }));
    seaLines = lines;
    lines.layers.set(GLOW_LAYER);
    land.add(lines);

    cam.bounds = { x0, x1, z0, z1 };
    ext = { w: x1 - x0 + 2, d: z1 - z0 + 2 };
    numbersKey = "";
    if (!keepView) { // a new board (not just a hex found in the fog): frame it afresh
      userMoved = false;
      refit();
      knownPieces = null; // nothing on a new board pops in
    }
    applyClock();
    placeCamera();
  }

  function buildNumbers(view) {
    const key = view.board.hexes.map((h) => h.n || 0).join(",") + "|" + view.board.robber;
    if (key === numbersKey) return;
    numbersKey = key;
    for (const c of [...signs.children]) if (c.userData.number) signs.remove(c);
    for (const h of view.board.hexes) {
      if (!h.n) continue;
      const c = hexToPixel(h.q, h.r), robbed = hexKey(h.q, h.r) === view.board.robber;
      // Always drawn over the scenery, so trees and crags never hide a number.
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberSign(h.n, robbed), depthWrite: false, depthTest: false, fog: false, alphaTest: 0.02, transparent: true }));
      sp.renderOrder = 20;
      sp.userData.base = 0.36;
      sp.position.set(c.x, TOP + 0.3 + hexLift(hexKey(h.q, h.r)), c.y);
      sp.userData.number = true;
      sp.layers.set(GLOW_LAYER);
      signs.add(sp);
    }
    scaleSigns();
  }

  // Pieces glow a little against the land, and wherever scenery stands in front of one,
  // its silhouette shows through (drawn only where it is hidden), as in Farm Hop.
  // They must stand out from the land: that glow is tinted by their own colour (a grey
  // glow would wash them out), and their lit colour is 20% more saturated than the land's.
  const vivid = (mat) => {
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          #ifdef USE_COLOR
            totalEmissiveRadiance *= vColor.rgb * 1.6;
          #endif`)
        .replace("#include <opaque_fragment>", `outgoingLight = max(mix(vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))), outgoingLight, 1.2), 0.);
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => "vivid";
    return mat;
  };
  const pieceMat = vivid(toon({ vertexColors: true, emissive: 0x2a2a2a, fog: false }));
  // Hidden parts are drawn solid (never see-through); then the piece's visible pixels are
  // drawn again on top (equal depth), wiping the silhouette off its own front.
  const xrayMat = new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false });
  const redrawMat = vivid(toon({ vertexColors: true, emissive: 0x2a2a2a, fog: false, depthWrite: false, depthFunc: THREE.EqualDepth }));
  // ----- day and night: a whole day passes every 4 rounds -----
  // Dawn, day, the gloaming and night, one per round. Night stays well lit (a bright
  // moon and a blue sky-glow), so the map is always easy to read.
  const DAY = [
    { at: 0, sky: 0xf2b9a6, hemiSky: 0xffe2d0, hemiGround: 0x7a6aa0, hemi: 1.12, sun: 0xffc49a, sunI: 2.5, sunX: -9, sunY: 6, sea: 0x4a90c4, ripple: 0xc6e4f2, lines: 0xd8e4f4, grade: 0xfff2ec, emis: 0x383232, smoke: 0xf2e6e6, haar: 0xa8a6b8, cloud: 0xffeee6, night: 0.3 },
    { at: 0.25, sky: 0xa8dcff, hemiSky: 0xfff4ec, hemiGround: 0x7d6fa8, hemi: 1.15, sun: 0xfff3dc, sunI: 2.9, sunX: -5, sunY: 12, sea: 0x3e93cc, ripple: 0x9fdcf2, lines: 0xbfe9ff, grade: 0xffffff, emis: 0x2a2a2a, smoke: 0xeeeef2, haar: 0x9aa0b4, cloud: 0xffffff, night: 0 },
    { at: 0.5, sky: 0x2b2a52, hemiSky: 0xc8c0f0, hemiGround: 0x3c3070, hemi: 1.0, sun: 0xffc89a, sunI: 2.4, sunX: 8, sunY: 7, sea: 0x2c6396, ripple: 0x6fa8cf, lines: 0x8fb4e0, grade: 0xe4dcff, emis: 0x464046, smoke: 0xb8b0d0, haar: 0x6a6a8e, cloud: 0xc89ab8, night: 0.7 },
    { at: 0.75, sky: 0x18204a, hemiSky: 0xb4c0ff, hemiGround: 0x34407a, hemi: 1.2, sun: 0xc4d2ff, sunI: 1.8, sunX: -3, sunY: 11, sea: 0x21517f, ripple: 0x5a84bc, lines: 0x7a9ad0, grade: 0xcdd4f6, emis: 0x4a5066, smoke: 0x9aa4c8, haar: 0x5a6290, cloud: 0x4c5884, night: 1 },
  ];
  const _ca = new THREE.Color(), _cb = new THREE.Color();
  let clock = 0, clockTo = 0, clockSet = false, seaLines = null;
  const seaLife = { uGlint: { value: new THREE.Color(0xfff2d0) }, uNight: { value: 0 } }; // the sea's glints (seaMaterial)
  // ----- clouds -----
  // A ring of puffy clouds far out round the camera (it moves with the camera, like the
  // sky itself), low over the horizon: seen when you look out at eye level, and above the
  // top of the picture whenever you look down on the board, so they never cross it.
  // One instanced mesh with no outline, drifting slowly round: next to no cost.
  const cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const clouds = (() => {
    const v = new VB(0.45);
    const LIT = 0xffffff, SHADE = 0xe4e9f3; // sunlit tops, a cooler shade underneath
    v.ball(2.6, 1.3, 1.6, 0, 1.0, 0, LIT);
    v.ball(1.8, 1.0, 1.3, -2.4, 0.6, 0.3, SHADE);
    v.ball(2.0, 1.1, 1.4, 2.3, 0.7, -0.2, SHADE);
    v.ball(1.5, 1.2, 1.2, 0.9, 1.9, 0.1, LIT);
    v.ball(1.2, 0.9, 1.0, -1.2, 1.7, -0.2, LIT);
    v.ball(3.0, 0.55, 1.4, 0, 0.5, 0, SHADE); // a soft, flat-ish base
    const N = 16, m = new THREE.InstancedMesh(v.geometry(), cloudMat, N);
    const rnd = seeded("clouds"), o = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.3, r = CLOUD_R + (rnd() - 0.5) * 10, k = 0.8 + rnd() * 0.9;
      o.position.set(Math.cos(a) * r, 3 + rnd() * 10, Math.sin(a) * r);
      o.rotation.set(0, -a + Math.PI / 2 + (rnd() - 0.5) * 0.5, 0); // broadside to the middle
      o.scale.set(k * (1 + rnd() * 0.8) * (rnd() < 0.5 ? -1 : 1), k * (0.8 + rnd() * 0.4), k);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.layers.set(GLOW_LAYER); // no ink outline
    m.frustumCulled = false;
    scene.add(m);
    return m;
  })();

  // ----- the far horizon: a few distant isles, and now and then a tall ship -----
  // On a ring round the camera like the clouds, scaled out to the horizon (see render).
  // Drawn hazy (blended toward the sky's colour, lit by the clouds' light), with no outline,
  // as one merged mesh for the isles and one small one for the ship: next to no cost.
  // Sparse on purpose: a handful of shapes with wide open sea between them.
  const farMat = new THREE.ShaderMaterial({
    uniforms: { uSky: { value: new THREE.Color() }, uLight: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: 0.45 } },
    vertexColors: true,
    vertexShader: "varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `
      uniform vec3 uSky, uLight; uniform float uHaze; varying vec3 vC;
      void main() {
        gl_FragColor = vec4(mix(vC * uLight, uSky, uHaze), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const horizon = new THREE.Group();
  horizon.layers.set(GLOW_LAYER);
  scene.add(horizon);
  const farIsles = (() => {
    const v = new VB(0.5);
    const HILL = 0x5f7a5a, MOOR = 0x7a6f86, ROCK = 0x7d7f8c, BASE = SEA_Y - 0.6;
    const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    // A tall, jagged isle of peaks (the biggest, alone in its stretch of sky).
    { const [x, z] = at(0.5, 50), t = -0.5;
      v.cone(5.2, 6.5, x, BASE + 3.25, z, MOOR, 0, t, 0);
      v.cone(3.4, 4.6, x + Math.sin(0.5) * 3.8, BASE + 2.3, z - Math.cos(0.5) * 3.8, ROCK, 0, t, 0);
      v.cone(3.8, 3.6, x - Math.sin(0.5) * 4.6, BASE + 1.8, z + Math.cos(0.5) * 4.6, HILL, 0, t, 0); }
    // A long, low isle of rolling hills.
    { const [x, z] = at(2.3, 47);
      v.ball(7.5, 1.7, 2.4, x, BASE + 0.4, z, HILL, 0, -2.3 + Math.PI / 2, 0);
      v.ball(3.2, 1.6, 2.0, x + Math.sin(2.3) * 2.5, BASE + 1.0, z - Math.cos(2.3) * 2.5, MOOR, 0, -2.3 + Math.PI / 2, 0); }
    // Two sea stacks standing apart.
    { const [x, z] = at(3.45, 44);
      v.cyl(0.55, 0.9, 3.6, x, BASE + 1.8, z, ROCK);
      v.cyl(0.4, 0.7, 2.4, x + Math.sin(3.45) * 2.2, BASE + 1.2, z - Math.cos(3.45) * 2.2, ROCK); }
    // A small whaleback isle.
    { const [x, z] = at(4.4, 48);
      v.ball(3.4, 1.5, 2.2, x, BASE + 0.5, z, HILL, 0, -4.4 + Math.PI / 2, 0); }
    // A middling isle with a single hill and a low tail.
    { const [x, z] = at(5.55, 51);
      v.cone(3.6, 3.4, x, BASE + 1.7, z, HILL);
      v.ball(4.2, 1.1, 1.8, x - Math.sin(5.55) * 3.2, BASE + 0.4, z + Math.cos(5.55) * 3.2, MOOR, 0, -5.55 + Math.PI / 2, 0); }
    const m = new THREE.Mesh(v.geometry(), farMat);
    m.layers.set(GLOW_LAYER);
    m.frustumCulled = false;
    horizon.add(m);
    return m;
  })();
  // A tall ship: a dark hull with a high stern, three masts of pale square sails.
  const farShip = (() => {
    const v = new VB(0.5), HULL = 0x3a2c2a, SAIL = 0xf2ece0, SPAR = 0x4a3a30;
    v.rbox(4.4, 0.7, 1.0, 0, 0.35, 0, HULL, 0.2);
    v.rbox(1.1, 0.6, 0.95, -1.7, 0.95, 0, HULL, 0.1); // the stern castle
    v.cyl(0.06, 0.2, 1.4, 2.6, 0.9, 0, SPAR, 0, 0, -1.2); // bowsprit
    for (const [x, h] of [[-0.9, 3.4], [0.4, 4.0], [1.6, 3.2]]) {
      v.cyl(0.06, 0.08, h, x, 0.7 + h / 2, 0, SPAR);
      for (const [y, w] of [[0.32, 1.0], [0.62, 0.82], [0.86, 0.6]]) v.rbox(0.08, h * 0.24, w * 1.9, x + 0.05, 0.7 + h * y, 0, SAIL, 0.04);
    }
    const m = new THREE.Mesh(v.geometry(), farMat);
    m.layers.set(GLOW_LAYER);
    m.frustumCulled = false;
    m.visible = false;
    horizon.add(m);
    return m;
  })();
  // Every few minutes one sails slowly across a stretch of the horizon, then is gone.
  let shipFrom = 0, shipNext = 90 + Math.random() * 90, shipPath = null, shipAim = null;
  const SHIP_SECS = 80;
  function stepFarShip(tt) {
    if (!shipPath) {
      if (tt < shipNext) return;
      const a = shipAim ?? Math.random() * Math.PI * 2, span = 0.22, r = 44, dir = Math.random() < 0.5 ? 1 : -1;
      const a0 = a - span * dir, a1 = a + span * dir;
      shipPath = { x0: Math.cos(a0) * r, z0: Math.sin(a0) * r, x1: Math.cos(a1) * r, z1: Math.sin(a1) * r };
      farShip.rotation.y = -Math.atan2(shipPath.z1 - shipPath.z0, shipPath.x1 - shipPath.x0);
      shipFrom = tt;
      shipAim = null;
      farShip.visible = true;
    }
    const k = (tt - shipFrom) / SHIP_SECS;
    if (k >= 1) {
      shipPath = null;
      farShip.visible = false;
      shipNext = tt + 150 + Math.random() * 150;
      return;
    }
    farShip.position.set(shipPath.x0 + (shipPath.x1 - shipPath.x0) * k, SEA_Y - 0.15 + Math.sin(tt * 0.9) * 0.05, shipPath.z0 + (shipPath.z1 - shipPath.z0) * k);
    farShip.rotation.z = Math.sin(tt * 0.7) * 0.02;
    farShip.scale.setScalar(0.45); // a big ship, but a long way off
  }

  // ----- the sun and the moon -----
  // Each a glowing disc out past the clouds, crossing the sky with the day clock (one day
  // every 4 rounds): the sun rises at dawn on the side the morning light comes from, is
  // highest in the day round and sets at the end of the gloaming; the moon rises at dusk,
  // rides through the night and sets at the end of the next dawn. They keep low, as a
  // northern sun does, so they're seen at eye level and never over the board. The moon
  // waxes and wanes through its phases every 16 rounds. Two sprites: next to no cost.
  const SKY_D = 58;
  // A soft glow that fades out to nothing, as a texture. A canvas keeps its pixels
  // premultiplied by their alpha, so where a glow is all but gone it holds almost no
  // colour; read back out for the GPU, those pixels come back any colour at all (on
  // iPhones the gradient's dithering came out as a scatter of green specks round the
  // sunrise glow). So it's drawn twice, once opaque for its colours and once in white for
  // its alpha (c() gives the colour for each pass), and the two are joined straight into
  // the texture, never through a canvas again.
  const glowImage = (w, h, draw) => {
    const pass = (c) => {
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const g = cv.getContext("2d", { willReadFrequently: true });
      draw(g, c);
      return g.getImageData(0, 0, w, h).data;
    };
    const rgb = pass((r, gr, b) => `rgb(${r},${gr},${b})`);
    const alpha = pass((r, gr, b, a) => `rgba(255,255,255,${a})`);
    const out = new ImageData(w, h);
    for (let i = 0; i < out.data.length; i += 4) {
      out.data[i] = rgb[i]; out.data[i + 1] = rgb[i + 1]; out.data[i + 2] = rgb[i + 2];
      out.data[i + 3] = alpha[i + 3];
    }
    return out;
  };
  const imageTexture = (img) => {
    const tx = new THREE.Texture(img);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.needsUpdate = true;
    return tx;
  };
  const glowTexture = (w, h, draw) => imageTexture(glowImage(w, h, draw));
  const sunTex = glowTexture(128, 128, (g, c) => {
    const halo = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    halo.addColorStop(0, c(255, 246, 214, 0.9));
    halo.addColorStop(0.32, c(255, 226, 150, 0.35));
    halo.addColorStop(1, c(255, 210, 130, 0));
    g.fillStyle = halo;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = c(255, 248, 222, 1);
    g.beginPath(); g.arc(64, 64, 22, 0, Math.PI * 2); g.fill();
  });
  // The moon's face for a phase (0 new, 0.5 full): the lit part bounded by the limb on one
  // side and the terminator (an ellipse) on the other, the dark part faintly showing.
  // Its faint halo is a glow image (see glowImage); the face, drawn on a canvas, is laid
  // over it here pixel by pixel, so the halo's colour stays true however faint it gets.
  const moonFace = document.createElement("canvas");
  moonFace.width = moonFace.height = 128;
  function moonImage(p) {
    const r = 30, c = 64;
    const halo = glowImage(128, 128, (g, col) => {
      const h = g.createRadialGradient(c, c, r * 0.8, c, c, 62);
      h.addColorStop(0, col(220, 230, 255, 0.35 * Math.sin(Math.PI * p)));
      h.addColorStop(1, col(220, 230, 255, 0));
      g.fillStyle = h;
      g.fillRect(0, 0, 128, 128);
    });
    const g = moonFace.getContext("2d", { willReadFrequently: true });
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = "rgba(60,70,110,0.35)"; // the unlit face
    g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fill();
    const waxing = p < 0.5, k = Math.cos(2 * Math.PI * p); // 1 new, -1 full
    g.fillStyle = "#f4f2e6";
    g.beginPath();
    g.arc(c, c, r, -Math.PI / 2, Math.PI / 2, !waxing); // the lit limb (right while waxing)
    g.ellipse(c, c, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === waxing); // a crescent bows into the light, a gibbous into the dark
    g.fill();
    g.fillStyle = "rgba(170,175,190,0.35)"; // a few seas
    for (const [x, y, rr] of [[-8, -9, 6], [7, 4, 8], [-4, 12, 4]]) { g.beginPath(); g.arc(c + x, c + y, rr, 0, Math.PI * 2); g.fill(); }
    const face = g.getImageData(0, 0, 128, 128).data, o = halo.data;
    for (let i = 0; i < o.length; i += 4) { // the face over the halo
      const fa = face[i + 3] / 255;
      if (fa === 0) continue;
      const ha = (o[i + 3] / 255) * (1 - fa), a = fa + ha;
      for (let k = 0; k < 3; k++) o[i + k] = (face[i + k] * fa + o[i + k] * ha) / a;
      o[i + 3] = a * 255;
    }
    return halo;
  }
  const moonTex = imageTexture(moonImage(0));
  let moonDrawn = -1;
  const skyDisc = (map, size) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
    sp.scale.setScalar(size);
    sp.layers.set(GLOW_LAYER); // no ink outline
    sp.renderOrder = -1;
    sp.frustumCulled = false;
    scene.add(sp);
    return sp;
  };
  const sunDisc = skyDisc(sunTex, 13), moonDisc = skyDisc(moonTex, 8);
  // The sunrise and sunset glow: a wide, flat wash of warm light along the horizon behind
  // the sun, only there while the sun is low. One more sprite.
  const glowTex = glowTexture(256, 64, (g, c) => {
    g.setTransform(1, 0, 0, 0.25, 0, 0); // a round gradient squashed flat
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, c(255, 236, 190, 1));
    r.addColorStop(0.25, c(255, 170, 96, 0.75));
    r.addColorStop(0.6, c(240, 110, 80, 0.3));
    r.addColorStop(1, c(200, 80, 90, 0));
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
  });
  const sunGlow = skyDisc(glowTex, 1);
  sunGlow.scale.set(80, 20, 1);
  sunGlow.renderOrder = -2; // behind the sun
  const _sky = new THREE.Vector3(), _c = new THREE.Color();
  const SUN_RED = new THREE.Color(0xff4a1c), SUN_GOLD = new THREE.Color(0xffb35a), MOON_LOW = new THREE.Color(0xffd29a);
  // Where a body is along its path across the sky (0 rising, 1 setting): out past the
  // clouds from the eye, rising in the east (-x, where the morning light comes from),
  // over the south (-z) and setting in the west. They keep low, a hand or two over the
  // sea at most, so a player tilted down to eye level sees them; they start and end a
  // little under the horizon, so they climb up out of the sea and sink back into it.
  function skyDir(s, el) {
    const hx = -Math.cos(Math.PI * s), hz = -Math.sin(Math.PI * s) * 0.7, hl = Math.hypot(hx, hz);
    return _sky.set((hx / hl) * Math.cos(el), Math.sin(el), (hz / hl) * Math.cos(el));
  }
  function placeSky(sp, s, size) {
    const up = s >= 0 && s <= 1;
    sp.visible = up;
    if (!up) return 0;
    const high = Math.sin(Math.PI * s); // 0 on the horizon, 1 at the top of its path
    sp.position.copy(camera.position).addScaledVector(skyDir(s, -0.05 + high * 0.17), SKY_D);
    sp.scale.setScalar(size * (1 + 0.3 * (1 - high) ** 3)); // looking bigger down by the sea
    sp.material.opacity = Math.min(1, s / 0.03, (1 - s) / 0.03);
    return high;
  }
  function stepSky() {
    const c = ((clock % 1) + 1) % 1;
    const s = c / 0.75, high = placeSky(sunDisc, s, 13);
    // Red as it comes up out of the sea, through gold, to white by mid-morning; and back.
    const low = 1 - Math.min(1, high * 1.7);
    sunDisc.material.color.copy(low > 0.5 ? _c.copy(SUN_GOLD).lerp(SUN_RED, (low - 0.5) * 2) : _c.set(0xffffff).lerp(SUN_GOLD, low * 2));
    // The glow on the horizon under it, strongest as it rises and sets.
    const g = sunDisc.visible ? (1 - Math.min(1, high * 2.2)) ** 1.5 : 0;
    sunGlow.visible = g > 0.01;
    if (sunGlow.visible) {
      sunGlow.position.copy(camera.position).addScaledVector(skyDir(s, 0.02), SKY_D + 2);
      sunGlow.material.opacity = g * 0.85;
      sunGlow.material.color.set(0xffffff).lerp(SUN_RED, low * 0.35);
    }
    const mhigh = placeSky(moonDisc, (((c - 0.5) % 1) + 1) % 1 / 0.75, 8);
    moonDisc.material.color.set(0xffffff).lerp(MOON_LOW, 1 - Math.min(1, mhigh * 2.5)); // a harvest-gold moonrise
    const phase = Math.round((((clock / 4) % 1) + 1) % 1 * 48) / 48; // a lunar month: 16 rounds
    if (phase !== moonDrawn) {
      moonDrawn = phase;
      moonTex.image = moonImage(phase);
      moonTex.needsUpdate = true;
    }
  }
  function applyClock() {
    const c = ((clock % 1) + 1) % 1;
    let i = DAY.length - 1;
    while (i > 0 && DAY[i].at > c) i--;
    const a = DAY[i], b = DAY[(i + 1) % DAY.length];
    // Each part of the day holds for most of its round, then turns to the next during
    // the round's last turns.
    let f = (c - a.at) / (((b.at - a.at + 1) % 1) || 1);
    f = Math.min(1, Math.max(0, (f - 0.55) / 0.45));
    f = f * f * (3 - 2 * f);
    const col = (k, out) => out.copy(_ca.setHex(a[k]).lerp(_cb.setHex(b[k]), f));
    const num = (k) => a[k] + (b[k] - a[k]) * f;
    col("sky", scene.background);
    scene.fog.color.copy(scene.background);
    col("hemiSky", hemi.color);
    col("hemiGround", hemi.groundColor);
    hemi.intensity = num("hemi");
    col("sun", sun.color);
    sun.intensity = num("sunI");
    SUN_OFF.set(num("sunX"), num("sunY"), 4);
    sun.position.set(cam.x, 0, cam.z).add(SUN_OFF);
    col("grade", post.uniforms.grade.value);
    col("emis", pieceMat.emissive);
    redrawMat.emissive.copy(pieceMat.emissive);
    flagMat.emissive.copy(pieceMat.emissive);
    if (sea) {
      col("sea", seaNear.material.color);
      // The open ocean: much darker and bluer than the board's sea, as if the water
      // were far deeper (less green, the blue kept strongest).
      const deep = sea.material.color.copy(seaNear.material.color);
      deep.r *= 0.46;
      deep.g *= 0.59;
      deep.b *= 0.81;
    }
    col("ripple", surfMat.uniforms.uColor.value);
    if (seaLines) col("lines", seaLines.material.color);
    col("smoke", smokeMat.uniforms.uColor.value);
    col("cloud", cloudMat.color);
    farMat.uniforms.uLight.value.copy(cloudMat.color);
    farMat.uniforms.uSky.value.copy(scene.background);
    col("haar", haarMat.uniforms.uColor.value);
    glowMat.uniforms.uNight.value = num("night");
    seaLife.uNight.value = num("night");
    seaLife.uGlint.value.setHex(0xfff2d0).lerp(_cb.setHex(0xdfe8ff), num("night")); // warm sun, silver moon
    dirty = true;
  }
  // Where the clock should be for this view: a quarter of a day per round (each turn
  // moves it on a little): round 1 morning, 2 midday, 3 the gloaming, 4 night, and so on.
  function setClock(view) {
    const n = view.players.length || 1;
    const to = view.turn ? (view.turn.n - 1) / n / 4 : 0;
    if (!clockSet || to < clockTo) {
      clock = clockTo = to;
      clockSet = true;
      applyClock();
    } else clockTo = to;
  }
  function stepClock(dt) {
    if (clock === clockTo) return false;
    clock = clockTo - clock > 0.6 ? clockTo : Math.min(clockTo, clock + dt * 0.06);
    applyClock();
    return true;
  }

  // ----- life on the island: chimney smoke, lit windows and fires, waving flags -----
  // All cheap: smoke and lights are one point cloud each, moved entirely in their
  // shaders; the flags are one instanced mesh. Nothing here adds a draw per building.
  const lifeTime = { value: 0 }, lifeScale = { value: 400 };
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uScale: lifeScale, uColor: { value: new THREE.Color(0xeeeef2) } },
    vertexShader: `
      uniform float uTime, uScale;
      attribute float aSeed;
      varying float vA;
      void main() {
        float life = fract(uTime * 0.13 + aSeed);
        vec3 p = position;
        p.y += life * 0.7;
        p.x += life * 0.2 + sin(uTime * 0.8 + aSeed * 20.0) * 0.04 * life;
        p.z += life * 0.06;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.06 + life * 0.18) * uScale / -mv.z;
        vA = smoothstep(0.0, 0.2, life) * (1.0 - life) * 0.32;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5)) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, fog: false,
  });
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uScale: lifeScale, uNight: { value: 0 } },
    vertexShader: `
      uniform float uTime, uScale, uNight;
      attribute float aSeed, aKind, aSize;
      varying float vA, vKind;
      void main() {
        float fire = step(0.5, aKind) * step(aKind, 1.5); // kinds: 0 a window, 1 a fire, 2 a mana-lit window, 3 a mana ward's eyes, 4 the halo round its orbs
        float flick = mix(0.85 + 0.15 * sin(uTime * 2.0 + aSeed * 40.0),
          0.7 + 0.3 * sin(uTime * 13.0 + aSeed * 40.0) * sin(uTime * 7.3 + aSeed * 13.0), fire);
        vec3 p = position;
        p.y += fire * 0.012 * sin(uTime * 11.0 + aSeed * 9.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * (0.85 + 0.3 * flick) * uScale / -mv.z;
        vA = aKind > 2.5 ? flick * (0.65 + 0.35 * uNight) : flick * mix(uNight, 0.3 + 0.7 * uNight, fire); // braziers burn by day too, faintly; mana wards (kind 3) shine by day as well
        vKind = aKind;
      }`,
    fragmentShader: `
      varying float vA, vKind;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float core = smoothstep(0.5, 0.0, r);
        vec3 col = vKind > 1.5 ? mix(vec3(0.12, 0.56, 0.84), vec3(0.6, 0.86, 0.97), core * core) : vKind > 0.5 ? mix(vec3(1.0, 0.32, 0.05), vec3(1.0, 0.92, 0.55), core * core) : vec3(1.0, 0.72, 0.32);
        float a = (core * 0.55 + core * core * 0.9) * vA; // a bright heart in a soft halo
        if (vKind > 3.5) a = core * 0.42 * vA; // no heart: it would wash out the orbs it's round
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
  // The mana springs' glow: a soft, slowly breathing light over each pool and fountain, and
  // a few motes of light drifting up out of them. Faint by day, clear at night. One point
  // cloud for the whole island, moved entirely in its shader.
  const manaMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uScale: lifeScale, uNight: glowMat.uniforms.uNight },
    vertexShader: `
      uniform float uTime, uScale, uNight;
      attribute float aSeed, aKind, aSize;
      varying float vA, vKind;
      void main() {
        vec3 p = position;
        float a;
        if (aKind < 0.5) { // a pool's light, breathing
          a = (0.3 + 0.45 * uNight) * (0.8 + 0.2 * sin(uTime * 0.9 + aSeed * 30.0));
        } else { // a mote, rising and fading
          float life = fract(uTime * 0.18 + aSeed);
          p.y += life * 0.4;
          p.x += sin(aSeed * 40.0 + life * 5.0) * 0.05;
          p.z += cos(aSeed * 23.0 + life * 4.0) * 0.05;
          a = smoothstep(0.0, 0.15, life) * (1.0 - life) * (0.7 + 0.3 * uNight) * 1.4;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uScale / -mv.z;
        vA = a;
        vKind = aKind;
      }`,
    fragmentShader: `
      varying float vA, vKind;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float core = smoothstep(0.5, 0.0, r);
        vec3 col = mix(vec3(0.12, 0.56, 0.84), vec3(0.6, 0.86, 0.97), core * vKind); // the Mana blues
        float a = (vKind > 0.5 ? core * core * 1.2 : core * 0.6) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
  let mana = null;
  function buildMana(at) {
    if (mana) { scene.remove(mana); mana.geometry.dispose(); mana = null; }
    const pos = [], seed = [], kind = [], size = [];
    at.forEach(([x, y, z, sz, k], i) => {
      pos.push(x, y, z); seed.push((i * 0.618) % 1); kind.push(0); size.push(sz);
      for (let m = 0; m < (k ? 5 : 3); m++) { // motes: more from a fountain
        pos.push(x, y, z); seed.push(((i * 0.618) + m / (k ? 5 : 3)) % 1); kind.push(1); size.push(k ? 0.07 : 0.055);
      }
    });
    if (pos.length) mana = points(pos, { aSeed: seed, aKind: kind, aSize: size }, manaMat);
  }
  // ----- Gloom (the robber): a shade in a mist -----
  // A dark red and purple mist lies over her whole tile, thick enough to pick out from
  // anywhere on the island, and in it stands a woman's shade, see-through, her edges lit
  // crimson and her eyes red. She floats and sways, and always turns to face you.
  // Three small things in all: a tinted hex, one point cloud for the mist, one mesh for her.
  const gloom = new THREE.Group();
  gloom.visible = false;
  scene.add(gloom);
  const gloomTint = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.01, 6),
    new THREE.MeshBasicMaterial({ color: 0x2a0a30, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
  gloomTint.position.y = TOP + 0.012;
  gloomTint.renderOrder = 20;
  gloomTint.layers.set(GLOW_LAYER);
  gloom.add(gloomTint);
  const gloomMist = (() => {
    const r = seeded("gloom"), pos = [], seed = [], size = [];
    for (let i = 0; i < 44; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.78;
      pos.push(Math.cos(a) * d, TOP + 0.05 + r() * 0.28, Math.sin(a) * d);
      seed.push(r());
      size.push(0.42 + r() * 0.4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: lifeTime, uScale: lifeScale, uNight: glowMat.uniforms.uNight, uGhost: { value: 1 } },
      vertexShader: `
        uniform float uTime, uScale;
        attribute float aSeed, aSize;
        varying float vMix;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.25 + aSeed * 20.0) * 0.08;
          p.z += cos(uTime * 0.2 + aSeed * 13.0) * 0.08;
          p.y += sin(uTime * 0.4 + aSeed * 7.0) * 0.03;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (0.9 + 0.1 * sin(uTime * 0.5 + aSeed * 9.0)) * uScale / -mv.z;
          vMix = fract(aSeed * 3.7);
        }`,
      fragmentShader: `
        uniform float uNight, uGhost;
        varying float vMix;
        void main() {
          float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * 0.6 * uGhost;
          if (a < 0.01) discard;
          vec3 dark = mix(vec3(0.22, 0.06, 0.3), vec3(0.42, 0.05, 0.14), vMix);
          vec3 lit = mix(vec3(0.45, 0.12, 0.6), vec3(0.75, 0.1, 0.25), vMix); // by night the mist glows faintly, so it still shows
          gl_FragColor = vec4(mix(dark, lit, uNight * 0.7), a);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: false,
    }));
    m.frustumCulled = false;
    m.renderOrder = 22;
    m.layers.set(GLOW_LAYER);
    gloom.add(m);
    return m;
  })();
  const gloomFig = (() => {
    const v = new VB(0.8);
    const ROBE = 0x5a2272, ROBE_2 = 0x74307e, CRIMSON = 0xb01c48, FACE = 0xc0b0d4, EYE = 0xff2a4a;
    v.cone(0.17, 0.5, 0, 0.32, 0, ROBE); // her gown, trailing away to nothing
    for (let i = 0; i < 7; i++) { // its hem in wisps
      const a = (i / 7) * Math.PI * 2;
      v.cone(0.04, 0.16, Math.cos(a) * 0.13, 0.04, Math.sin(a) * 0.13, ROBE_2, Math.PI, 0, 0);
    }
    v.ball(0.085, 0.12, 0.07, 0, 0.58, 0, ROBE); // her body
    v.ball(0.09, 0.02, 0.075, 0, 0.5, 0, CRIMSON); // a sash
    v.ball(0.115, 0.04, 0.085, 0, 0.66, 0, CRIMSON); // a shawl over her shoulders
    for (const s of [-1, 1]) { // her arms, reaching out to you, and her pale hands
      v.cap(0.02, 0.16, s * 0.11, 0.6, 0.09, ROBE_2, 1.25, 0, s * 0.25);
      v.ball(0.025, 0.02, 0.03, s * 0.125, 0.585, 0.19, FACE);
      v.rbox(0.03, 0.3, 0.02, s * 0.06, 0.6, -0.03, CRIMSON, 0.01, 0, 0, s * 0.08); // long hair, falling from the hood
    }
    v.ball(0.05, 0.06, 0.05, 0, 0.77, 0.02, FACE); // her face...
    v.ball(0.075, 0.085, 0.07, 0, 0.79, -0.015, ROBE_2); // ...deep in a hood
    for (const s of [-1, 1]) v.ball(0.016, 0.01, 0.008, s * 0.021, 0.785, 0.068, EYE); // red eyes
    const m = new THREE.Mesh(v.geometry(), new THREE.ShaderMaterial({
      uniforms: { uTime: lifeTime, uGhost: { value: 1 } }, // uGhost: her see-through double (gloomGhost), not yet sent
      vertexShader: `
        varying vec3 vC, vN, vV;
        varying float vY;
        void main() {
          vC = color;
          vY = position.y;
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uGhost;
        varying vec3 vC, vN, vV;
        varying float vY;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
          float eye = step(0.95, vC.r);
          vec3 col = mix(vC * 1.5 + vec3(0.85, 0.06, 0.16) * rim * 1.3, vec3(1.0, 0.35, 0.45), eye);
          float a = (0.72 + 0.28 * rim) * smoothstep(0.0, 0.16, vY) * (0.85 + 0.15 * sin(uTime * 2.0 + vY * 12.0));
          gl_FragColor = vec4(col, max(a, eye) * uGhost);
          #include <colorspace_fragment>
        }`,
      vertexColors: true, transparent: true, fog: false,
    }));
    m.frustumCulled = false;
    m.renderOrder = 23; // over the mist, so her shape always shows through it
    m.layers.set(GLOW_LAYER); // no ink outline: she has no hard edges
    m.scale.setScalar(0.85);
    gloom.add(m);
    return m;
  })();
  // When she's sent to another tile she doesn't just appear there: she rises out of her old
  // tile, sweeps across in a low arc with her mist about her, and settles on the new one,
  // the tile's dark tint fading out behind her and in beneath her (gloomMove). Under a
  // second, and only moves what's already there.
  const GLOOM_MOVE_MS = 850;
  let gloomAt = null, gloomMove = null, gloomChased = false;
  // A Cleric drives her off (chaseGloom, told just before the view that moves her): not her
  // own sweep but a rout. A shaft of golden light falls on her tile and a ring of it bursts
  // across the ground; she shrinks and shudders in it, then flees high and small, and only
  // swells back to herself once she's landed well away. Made on first use: a cone and a disc.
  const CHASE_MS = 1900;
  let clericLight = null;
  function makeClericLight() {
    const gold = `
      vec3 gold(float t) { return mix(vec3(1.0, 0.78, 0.38), vec3(1.0, 0.97, 0.82), t); }`;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.8, 3.2, 20, 1, true).translate(0, 1.6, 0),
      new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uTime: lifeTime },
        vertexShader: `
          varying vec2 vUv; varying vec3 vN, vV;
          void main() {
            vUv = uv; vN = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform float uA, uTime; varying vec2 vUv; varying vec3 vN, vV;${gold}
          void main() {
            float face = abs(dot(normalize(vN), normalize(vV))); // soft at its edges, as light is
            float rays = 0.75 + 0.25 * sin(vUv.x * 62.8 + uTime * 3.0) * sin(vUv.x * 25.1 - uTime * 1.7);
            float a = uA * pow(1.0 - vUv.y, 1.4) * smoothstep(0.0, 0.6, face) * rays;
            gl_FragColor = vec4(gold(1.0 - vUv.y) * a, 1.0);
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }));
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uRing: { value: 0 } },
        vertexShader: `varying vec2 vP; void main() { vP = position.xz / 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uA, uRing; varying vec2 vP;${gold}
          void main() {
            float d = length(vP);
            float glow = uA * smoothstep(0.55, 0.0, d);                                    // the light where it falls
            float ring = (1.0 - uRing) * smoothstep(0.07, 0.0, abs(d - uRing)) * step(0.001, uRing); // and the ring it throws out
            gl_FragColor = vec4(gold(d) * (glow * 0.8 + ring), 1.0);
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      }));
    pool.position.y = TOP + 0.03;
    const g = new THREE.Group();
    g.add(shaft, pool);
    for (const o of [shaft, pool]) { o.layers.set(GLOW_LAYER); o.renderOrder = 24; o.frustumCulled = false; }
    g.visible = false;
    scene.add(g);
    return { g, shaft: shaft.material.uniforms, pool: pool.material.uniforms };
  }
  function chaseGloom() { gloomChased = true; }
  function placeGloom(key) {
    if (key === gloomAt) return;
    const was = gloomAt, chased = gloomChased;
    gloomAt = key;
    gloomChased = false;
    gloom.visible = !!key;
    gloomMove = null;
    gloom.scale.setScalar(1);
    if (clericLight) clericLight.g.visible = false;
    gloomTint.material.opacity = 0.55;
    gloomTint.position.y = TOP + 0.012;
    if (!key) return;
    const c = hexToPixel(...Object.values(splitKey(key)));
    if (was && !document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gloomMove = { fx: gloom.position.x, fz: gloom.position.z, tx: c.x, tz: c.y, fl: hexLift(was), tl: hexLift(key), t0: performance.now(), chased };
      if (chased) {
        clericLight = clericLight || makeClericLight();
        clericLight.g.position.set(gloom.position.x, hexLift(was), gloom.position.z);
        clericLight.g.visible = true;
      }
    } else gloom.position.set(c.x, hexLift(key), c.y);
  }
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)); // in and out
  const span01 = (k, a, b) => Math.min(1, Math.max(0, (k - a) / (b - a)));
  function stepGloomMove() {
    if (!gloomMove) return;
    const m = gloomMove;
    if (m.chased) return stepGloomChase(m);
    const k = Math.min(1, (performance.now() - m.t0) / GLOOM_MOVE_MS);
    const e = ease(k);
    const y = Math.sin(Math.PI * e) * 0.8; // up and over
    gloom.position.set(m.fx + (m.tx - m.fx) * e, y + m.fl + (m.tl - m.fl) * e, m.fz + (m.tz - m.fz) * e); // (from one tile's height to the other's)
    gloomTint.position.y = TOP + 0.012 - y; // the tint stays on the ground...
    gloomTint.material.opacity = 0.55 * Math.min(1, Math.max(0, 1 - k / 0.15, (k - 0.7) / 0.3)); // ...gone while she flies
    if (k >= 1) gloomMove = null;
  }
  function stepGloomChase(m) {
    const t = performance.now() - m.t0, k = Math.min(1, t / CHASE_MS), L = clericLight;
    // 0 to .32: the light comes down on her, and she cowers in it, shrinking and shaking.
    // .32 to .75: she flees, high and small. .75 to 1: she lands far off and the light fades.
    const fall = span01(k, 0, 0.14), cower = span01(k, 0.08, 0.32), flee = ease(span01(k, 0.32, 0.75)), land = span01(k, 0.75, 1);
    L.shaft.uA.value = 0.95 * fall * (1 - span01(k, 0.5, 0.85));
    L.pool.uA.value = 0.9 * fall * (1 - span01(k, 0.45, 0.8));
    L.pool.uRing.value = span01(k, 0.12, 0.5);
    const shake = (1 - flee) * cower * 0.04;
    const s = 1 - 0.55 * cower + 0.55 * land;
    const y = Math.sin(Math.PI * flee) * 1.4 + cower * 0.12 * (1 - flee) + TOP * (1 - s); // (shrunk about the tile top, not the sea floor)
    gloom.position.set(m.fx + (m.tx - m.fx) * flee + Math.sin(t * 0.09) * shake, y + m.fl + (m.tl - m.fl) * flee,
      m.fz + (m.tz - m.fz) * flee + Math.cos(t * 0.11) * shake);
    gloom.scale.setScalar(s);
    gloomTint.position.y = (TOP + 0.012 - y) / s; // her shadow-tint burns off under the light, and comes back where she lands
    gloomTint.material.opacity = 0.55 * Math.max(1 - span01(k, 0.02, 0.2), land);
    if (k >= 1) { gloomMove = null; gloom.scale.setScalar(1); L.g.visible = false; }
  }
  // Where you're about to send her (one tap; the button sends her): a faint double of her
  // on that tile over a light tint, like the see-through piece where you're about to build.
  // Shares her shape; made on first use.
  let gloomGhost = null, gloomGhostAt = null;
  function showGloomGhost(key) {
    gloomGhostAt = key;
    if (!key) { if (gloomGhost) gloomGhost.visible = false; return; }
    if (!gloomGhost) {
      const mat = gloomFig.material.clone();
      mat.uniforms.uTime = lifeTime;
      mat.uniforms.uGhost = { value: 0.65 };
      mat.depthWrite = false;
      const fig = new THREE.Mesh(gloomFig.geometry, mat);
      fig.frustumCulled = false;
      fig.renderOrder = 23;
      fig.layers.set(GLOW_LAYER);
      fig.scale.setScalar(0.85);
      const tint = new THREE.Mesh(gloomTint.geometry, gloomTint.material.clone());
      tint.material.opacity = 0.3;
      tint.position.y = TOP + 0.012;
      tint.renderOrder = 20;
      tint.layers.set(GLOW_LAYER);
      const mistMat = gloomMist.material.clone(); // her mist too, at half strength: it's what you see her by from afar
      for (const k of ["uTime", "uScale", "uNight"]) mistMat.uniforms[k] = gloomMist.material.uniforms[k];
      mistMat.uniforms.uGhost = { value: 0.5 };
      const mist = new THREE.Points(gloomMist.geometry, mistMat);
      mist.frustumCulled = false;
      mist.renderOrder = 22;
      mist.layers.set(GLOW_LAYER);
      gloomGhost = new THREE.Group();
      gloomGhost.add(tint, mist, fig);
      gloomGhost.userData.fig = fig;
      scene.add(gloomGhost);
    }
    const c = hexToPixel(...Object.values(splitKey(key)));
    gloomGhost.position.set(c.x, hexLift(key), c.y);
    gloomGhost.visible = true;
  }
  function stepGloom(tt) {
    // On your side of the number sign and off to its right (so it never hides her),
    // facing you, drifting up and down.
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    const pose = (fig, lift) => {
      fig.position.set(s * 0.3 + c * 0.38, TOP + 0.06 + lift + Math.sin(tt * 1.3) * 0.035, c * 0.3 - s * 0.38);
      fig.rotation.set(0, cam.yaw + Math.sin(tt * 0.6) * 0.15, Math.sin(tt * 0.9) * 0.04);
    };
    if (gloomGhost && gloomGhost.visible) pose(gloomGhost.userData.fig, 0.04 + Math.sin(tt * 3) * 0.02); // bobbing, as a ghost piece does
    if (!gloom.visible) return;
    stepGloomMove();
    pose(gloomFig, 0);
  }
  // ----- the Kraken (the pirate) -----
  // One mesh of its own (made once), so it can move without the pieces being rebuilt.
  // Sent elsewhere, it sinks under the waves where it is, then rises at its new hex with a
  // little overshoot and a slosh. At rest it bobs, sways and breathes: a few numbers on one
  // mesh's transform each frame, nothing rebuilt (the board's calm 15 fps is enough).
  // Sent elsewhere it rears up, slapping the water, plunges under in a burst of spray,
  // and erupts at its new hex: up out of the sea in a second burst, too high, then down
  // with a slap and a wallow. (audio.kraken() is timed to the same beats.) A splash is a
  // white ring spreading on the water and a few drops thrown up and falling: one ring and
  // one small point cloud each, gone when they land.
  const KRAKEN_MS = 2200, KRAKEN_DEEP = 1.05;
  let kraken = null, krakenAt = null, krakenMove = null;
  const splashes = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  const dropMat = new THREE.PointsMaterial({ color: 0xf4fbff, size: 0.15, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  function splash(x, z, big) {
    const g = new THREE.Group();
    g.position.set(x, SEA_Y + 0.02, z);
    const ring = new THREE.Mesh(prim("splashRing", () => new THREE.RingGeometry(0.34, 0.46, 28).rotateX(-Math.PI / 2)), ringMat.clone());
    const n = big ? 28 : 12, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, sp = 0.6 + Math.random() * 0.7;
      vel.push([Math.cos(a) * sp * 0.6, (big ? 2.2 : 1.4) + Math.random() * 1.2, Math.sin(a) * sp * 0.6]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const drops = new THREE.Points(geo, dropMat.clone());
    for (const o of [ring, drops]) { o.layers.set(GLOW_LAYER); o.renderOrder = 24; o.frustumCulled = false; }
    g.add(ring, drops);
    scene.add(g);
    splashes.push({ g, ring, drops, vel, big, t0: performance.now() });
  }
  function stepSplashes() {
    const now = performance.now();
    for (let i = splashes.length - 1; i >= 0; i--) {
      const sp = splashes[i], t = (now - sp.t0) / 1000, life = sp.big ? 1.1 : 0.8;
      if (t >= life) { scene.remove(sp.g); sp.drops.geometry.dispose(); sp.ring.material.dispose(); sp.drops.material.dispose(); splashes.splice(i, 1); continue; }
      const k = t / life;
      sp.ring.scale.setScalar((sp.big ? 0.8 : 0.5) + k * (sp.big ? 2.4 : 1.6));
      sp.ring.material.opacity = 0.8 * (1 - k);
      const p = sp.drops.geometry.attributes.position;
      sp.vel.forEach(([vx, vy, vz], j) => p.setXYZ(j, vx * t, Math.max(-0.05, vy * t - 4.9 * t * t), vz * t));
      p.needsUpdate = true;
      sp.drops.material.opacity = 0.9 * (1 - k * k);
    }
  }
  function placeKraken(key) {
    if (key === krakenAt) return;
    const was = krakenAt;
    krakenAt = key;
    if (!key) { if (kraken) kraken.visible = false; krakenMove = null; return; }
    if (!kraken) {
      kraken = new THREE.Group();
      const body = new VB(0.7).merge(krakenModel(), 0, 0, 0, 0.5, 1.5).mesh(pieceMat);
      kraken.add(body);
      kraken.userData.body = body;
      scene.add(kraken);
    }
    kraken.visible = true;
    const c = hexToPixel(...Object.values(splitKey(key)));
    if (was && !document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      krakenMove = { fx: kraken.position.x, fz: kraken.position.z, tx: c.x, tz: c.y, t0: performance.now(), fired: new Set() };
    } else {
      krakenMove = null;
      kraken.position.set(c.x, SEA_Y, c.y);
    }
  }
  function stepKraken(tt) {
    stepSplashes();
    if (!kraken || !kraken.visible) return;
    const body = kraken.userData.body;
    let lift = 0, tilt = 0, turn = 0, squash = 1;
    if (krakenMove) {
      const m = krakenMove, k = Math.min(1, (performance.now() - m.t0) / KRAKEN_MS);
      const once = (name, at, fn) => { if (k >= at && !m.fired.has(name)) { m.fired.add(name); fn(); } };
      if (k < 0.2) { // rears up, leaning back, slapping the water
        const e = k / 0.2;
        lift = Math.sin(e * Math.PI / 2) * 0.32;
        tilt = -e * 0.35;
        kraken.position.set(m.fx, SEA_Y, m.fz);
        once("slap1", 0.05, () => splash(m.fx + 0.3, m.fz + 0.1, false));
        once("slap2", 0.13, () => splash(m.fx - 0.3, m.fz - 0.05, false));
      } else if (k < 0.38) { // and plunges under, fast
        const e = (k - 0.2) / 0.18;
        lift = 0.32 - (0.32 + KRAKEN_DEEP) * e * e;
        tilt = -0.35 + e * 0.75;
        turn = e * 0.8;
        kraken.position.set(m.fx, SEA_Y, m.fz);
        once("dive", 0.27, () => splash(m.fx, m.fz, true));
      } else if (k < 0.55) { // gone under
        lift = -KRAKEN_DEEP;
        kraken.position.set(m.tx, SEA_Y, m.tz);
      } else if (k < 0.7) { // erupts at the new hex, too high
        const e = (k - 0.55) / 0.15;
        lift = -KRAKEN_DEEP + (KRAKEN_DEEP + 0.4) * Math.sin(e * Math.PI / 2);
        tilt = (1 - e) * 0.3;
        turn = (1 - e) * -0.8;
        squash = 1 + 0.15 * Math.sin(e * Math.PI);
        kraken.position.set(m.tx, SEA_Y, m.tz);
        once("rise", 0.57, () => splash(m.tx, m.tz, true));
      } else { // and down again with a slap and a wallow
        const e = (k - 0.7) / 0.3;
        lift = 0.4 * (1 - e) * Math.cos(e * Math.PI * 2.5) * (1 - e);
        tilt = Math.sin(e * Math.PI * 3) * 0.12 * (1 - e);
        squash = 1 - 0.1 * Math.sin(Math.min(1, e * 3) * Math.PI) * (1 - e);
        kraken.position.set(m.tx, SEA_Y, m.tz);
        once("land", 0.76, () => splash(m.tx + 0.25, m.tz - 0.2, false));
        once("land2", 0.86, () => splash(m.tx - 0.3, m.tz + 0.15, false));
      }
      if (k >= 1) krakenMove = null;
    }
    // While it moves, out of the ink pass (the sea isn't in it, so the outline of what's
    // under the water would show through); back in once it has settled.
    const wantLayer = krakenMove ? GLOW_LAYER : 0;
    if (body.userData.layer !== wantLayer) { body.layers.set(wantLayer); body.userData.layer = wantLayer; }
    body.position.y = lift + Math.sin(tt * 1.1) * 0.025; // bobbing in the swell
    body.rotation.set(tilt, turn + Math.sin(tt * 0.45) * 0.08, Math.sin(tt * 0.7) * 0.035); // a slow sway
    body.scale.set(1, squash * (1 + Math.sin(tt * 1.6) * 0.025), 1); // breathing
  }

  // ----- Tempest (the barbarians): a lightning dragon -----
  // She comes when her track fills. If the mana wards are strong enough they blast her
  // away (tempestPass); if not, each player who must lose a tower picks one, and she flies
  // to it and breaks it with lightning she breathes (strike). Until her bolt lands the tower is still
  // drawn standing (held), so you see it fall: a flash, the bolt, stones flying and smoke,
  // then the croft (or bare ground) the rules left. All cheap: one dragon, made once.
  // Tempest herself: a black storm dragon in faceted low-poly stone, upright and lean,
  // lightning glowing cyan in her chest, her eyes and her open jaws; bat wings of long bony
  // fingers with glowing cyan skin stretched between, scalloped at the edge; curled bony
  // horns, clawed arms and legs, a long spined tail ending in a blade.
  // Kept light: her body one faceted hull (about 400 triangles in all), two wings each
  // one small mesh of bones and a few flat triangles of skin, and four glowing points.
  const ROCK_A = 0x15171f, ROCK_B = 0x1f2331, ROCK_C = 0x33405a, CLAW = 0xcfd6e8;
  const SKIN_IN = 0x9ff0ff, SKIN_OUT = 0x2aa8e8;
  const SHARD = (() => { const g = new THREE.OctahedronGeometry(1, 0).toNonIndexed(); g.computeVertexNormals(); return g; })();
  const shard = (v, w, h, d, x, y, z, col, ax = 0, ay = 0, az = 0) => v.add(SHARD, col, x, y, z, ax, ay, az, w, h, d);
  // A shard stretched from point a to point b (thick across): for bones, claws, horns.
  const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sq = new THREE.Quaternion(), _se = new THREE.Euler(), _sy = new THREE.Vector3(0, 1, 0);
  const span = (v, a, b, thick, col) => {
    _sa.set(...a); _sb.set(...b);
    const len = _sa.distanceTo(_sb);
    _sq.setFromUnitVectors(_sy, _sb.clone().sub(_sa).normalize());
    _se.setFromQuaternion(_sq);
    const m = _sa.clone().add(_sb).multiplyScalar(0.5);
    v.add(SHARD, col, m.x, m.y, m.z, _se.x, _se.y, _se.z, thick, len / 2, thick);
  };
  const tempest = new THREE.Group();
  tempest.visible = false;
  scene.add(tempest);
  const tempestWings = [];
  const tempestGlow = [];
  {
    const v = new VB(0.6);
    // A faceted loft: a row of six-sided rings along her spine, joined into one hull.
    // Each ring is [x, y, half its height, half its width]; a ring of size 0 is a point.
    // The top corner is pushed up into a ridge down her back. Back, flanks and belly
    // each get their own shade, one per facet, so it reads as cut stone.
    const loft = (rings, { k = 6, z = 0, ridge = 1.3, tones = [ROCK_A, ROCK_B, ROCK_C] } = {}) => {
      const pts = rings.map((r, i) => {
        const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 1)];
        const tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty);
        const nx = -ty / tl, ny = tx / tl; // up, square to the spine
        return Array.from({ length: k }, (_, j) => {
          const an = (j * 2 * Math.PI) / k, up = Math.cos(an) * r[2] * (j === 0 ? ridge : 1);
          return [r[0] + nx * up, r[1] + ny * up, z + (r[4] || 0) + Math.sin(an) * r[3]];
        });
      });
      const pos = [], col = [], tone = tones.map((c) => new THREE.Color(c));
      for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < k; j++) {
        const a = pts[i][j], b = pts[i][(j + 1) % k], c = pts[i + 1][j], d = pts[i + 1][(j + 1) % k];
        const up = Math.cos(((j + 0.5) * 2 * Math.PI) / k), sh = tone[up > 0.5 ? 0 : up < -0.5 ? 2 : 1]; // back, flank or belly
        for (const t of [[a, c, b], [b, c, d]]) for (const p of t) { pos.push(...p); col.push(sh.r, sh.g, sh.b); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      v.add(g, null);
    };
    // A claw: a three-sided spike from a base point (r across) to its tip, pale as bone
    // unless given another colour.
    const claw = (base, tip, r, colour = CLAW) => {
      const clawCol = new THREE.Color(colour);
      const B = new THREE.Vector3(...base), T = new THREE.Vector3(...tip), dir = T.clone().sub(B).normalize();
      const s1 = new THREE.Vector3(0, 0, 1).cross(dir).normalize(), s2 = dir.clone().cross(s1);
      const ring = [0, 1, 2].map((j) => B.clone().addScaledVector(s1, Math.cos(j * 2.094) * r).addScaledVector(s2, Math.sin(j * 2.094) * r));
      const mid = B.clone().lerp(T, 0.3), pos = [], col = [];
      for (let j = 0; j < 3; j++) {
        let t = [ring[j], ring[(j + 1) % 3], T];
        const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0]));
        if (n.dot(t[0].clone().sub(mid)) < 0) t = [t[1], t[0], t[2]]; // face outward
        for (const p of t) { pos.push(p.x, p.y, p.z); col.push(clawCol.r, clawCol.g, clawCol.b); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      v.add(g, null);
    };
    // One hull from the tail's tip to her nose: a long tail curling under her and ending
    // in a flat spade of a blade, heavy haunches, a deep chest, a strong neck and a big
    // wedge of a skull.
    const hull = [
      [-0.2, -1.0, 0, 0], [-0.29, -0.91, 0.065, 0.012], [-0.36, -0.8, 0.012, 0.012], [-0.42, -0.64, 0.02, 0.02],
      [-0.36, -0.44, 0.03, 0.03], [-0.22, -0.26, 0.042, 0.04], [-0.06, -0.1, 0.06, 0.055], [0.08, 0.02, 0.095, 0.077],
      [0.24, 0.13, 0.12, 0.098], [0.38, 0.26, 0.095, 0.077], [0.48, 0.36, 0.062, 0.053], [0.58, 0.44, 0.085, 0.075],
      [0.68, 0.45, 0.07, 0.065], [0.8, 0.42, 0.04, 0.045], [0.88, 0.4, 0, 0],
    ];
    loft(hull);
    // Spines down the tail's ridge, raking back toward the blade.
    for (const i of [3, 4, 5]) {
      const [x, y, h] = hull[i], p = hull[i - 1], q = hull[i + 1];
      const tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty), nx = -ty / tl, ny = tx / tl;
      const bx = x + nx * h * 1.1, by = y + ny * h * 1.1, len = 0.05 + h;
      claw([bx, by, 0], [bx + nx * len - (tx / tl) * len * 0.7, by + ny * len - (ty / tl) * len * 0.7, 0], h * 0.45, ROCK_C);
    }
    // Her lower jaw, thrown open: a short hull of its own.
    loft([[0.6, 0.37, 0.03, 0.05], [0.72, 0.32, 0.025, 0.045], [0.84, 0.29, 0, 0]]);
    shard(v, 0.06, 0.035, 0.09, 0.76, 0.35, 0, CLAW, 0, 0, -0.3); // fangs
    for (const z of [-1, 1]) {
      // Horns: faceted bone, sweeping back from her brow, then curling down and forward.
      loft([
        [0.58, 0.49, 0.032, 0.03, 0.05 * z], [0.5, 0.58, 0.027, 0.026, 0.075 * z], [0.4, 0.61, 0.021, 0.021, 0.095 * z],
        [0.32, 0.56, 0.016, 0.016, 0.11 * z], [0.3, 0.48, 0.01, 0.01, 0.115 * z], [0.34, 0.43, 0, 0, 0.115 * z],
      ], { k: 4, ridge: 1, tones: [0xb8bfcf, 0x8e97ab, 0x667086] });
      // Arms: faceted like her body, high on her chest, bent at the elbow, reaching
      // forward; three hooked claws on each hand.
      loft([[0.42, 0.25, 0.045, 0.04], [0.47, 0.09, 0.032, 0.03], [0.58, 0.04, 0.022, 0.024], [0.63, 0.03, 0, 0]], { k: 4, z: z * 0.1, ridge: 1 });
      for (const d of [-1, 0, 1]) claw([0.6, 0.035, z * 0.1 + d * 0.012], [0.68, -0.02, z * 0.1 + d * 0.026], 0.011);
      // Hind legs: a heavy haunch, the shin bent back down under her, a clawed foot.
      loft([[0.03, 0.01, 0.085, 0.065], [0.16, -0.15, 0.055, 0.05], [0.07, -0.29, 0.028, 0.028], [0.12, -0.35, 0.018, 0.024], [0.16, -0.36, 0, 0]], { k: 4, z: z * 0.1, ridge: 1 });
      for (const d of [-1, 0, 1]) claw([0.13, -0.35, z * 0.1 + d * 0.016], [0.21, -0.41, z * 0.1 + d * 0.034], 0.012);
      tempestGlow.push([0.68, 0.485, z * 0.066, 0.12]); // eyes
    }
    tempestGlow.push([0.78, 0.36, 0, 0.16], [0.36, 0.16, 0, 0.22]); // the lightning in her jaws and her chest
    tempest.add(new THREE.Mesh(v.geometry(), VMAT));
    // Wings: an arm to the wrist, three long fingers, a hooked thumb; skin between them as
    // flat glowing triangles, scalloped at the trailing edge. Each its own group to beat.
    const skinMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); // one-sided: the skin carries its own back faces
    for (const side of [1, -1]) {
      const P = (x, y, z) => [x, y, z * side];
      const S = P(0, 0, 0), W = P(0.1, 0.18, 0.42);
      const F = [P(0.05, 0.42, 1.15), P(-0.42, 0.22, 1.02), P(-0.74, 0.08, 0.62)];
      const notch = [P(-0.14, 0.2, 0.84), P(-0.44, 0.1, 0.72), P(-0.62, 0.02, 0.28)];
      const back = P(-0.42, 0, 0.04);
      const b = new VB(0.6);
      span(b, S, W, 0.04, ROCK_B);
      for (const f of F) span(b, W, f, 0.022, ROCK_A);
      span(b, W, P(0.2, 0.3, 0.44), 0.02, CLAW); // the thumb's hook
      const wing = new THREE.Group();
      wing.add(new THREE.Mesh(b.geometry(), VMAT));
      // The skin: a fan of triangles from the wrist, bright by the bones, deeper outward.
      const tris = [[W, F[0], notch[0]], [W, notch[0], F[1]], [W, F[1], notch[1]], [W, notch[1], F[2]], [W, F[2], notch[2]], [W, notch[2], back], [W, back, S]];
      const pos = [], col = [], cIn = new THREE.Color(SKIN_IN), cOut = new THREE.Color(SKIN_OUT);
      for (const t of tris) for (const tt of [t, [t[0], t[2], t[1]]]) tt.forEach((p, i) => { pos.push(...p); const c = i === 0 ? cIn : cOut; col.push(c.r, c.g, c.b); }); // front and back faces
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      wing.add(new THREE.Mesh(g, skinMat));
      wing.position.set(0.3, 0.32, side * 0.07); // high on her shoulders
      wing.userData.side = side;
      tempest.add(wing);
      tempestWings.push(wing);
    }
    // The glow: a few points riding with her.
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(tempestGlow.flatMap((p) => p.slice(0, 3)), 3));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(tempestGlow.map((p) => p[3]), 1));
    const glow = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uScale: lifeScale },
      vertexShader: `
        uniform float uScale;
        attribute float aSize;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * 1.1 * uScale / -mv.z;
        }`,
      fragmentShader: `
        void main() {
          float core = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
          float a = core * 0.6 + core * core;
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(0.35, 0.85, 1.0), vec3(1.0), core * core), a);
        }`,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    glow.frustumCulled = false;
    glow.layers.set(GLOW_LAYER);
    glow.renderOrder = 26;
    tempest.add(glow);
    tempest.scale.setScalar(1.25);
    tempest.rotation.order = "YZX"; // heading (y), then pitch (z: nose up/down), then bank (x)
  }
  // Her body is built rearing (hips to chest climbing about 40 degrees): tipped nose-down
  // by this much she flies level with the ground.
  const LEVEL = -0.62;
  // Her approach: as her track fills, a second Tempest circles out over the sea, nearer
  // and lower with every step (far out on the horizon at first, close over the island by
  // the end). It shares the model's geometry and materials: no extra cost but the draw.
  const tempestFar = tempest.clone(true);
  const farWings = tempestFar.children.filter((c) => c.userData.side);
  tempestFar.visible = false;
  tempestFar.scale.setScalar(1.6);
  scene.add(tempestFar);
  // Is the circling Tempest on screen? (Then the board draws at full speed, so she flies
  // smoothly; out of view it stays at the calm idle rate.)
  const _fs = new THREE.Vector3();
  function farOnScreen() {
    if (!tempestFar.visible) return false;
    _fs.copy(tempestFar.position).project(camera);
    return _fs.z < 1 && Math.abs(_fs.x) < 1.15 && Math.abs(_fs.y) < 1.15;
  }
  function stepTempestFar(tt) {
    const pos = lastView && lastView.barbarian ? lastView.barbarian.pos : 0;
    const show = pos > 0 && !flight && !flights.length;
    tempestFar.visible = show;
    if (!show) return;
    const k = Math.min(1, pos / 6), b = cam.bounds;
    // Out beyond the island on the far side from you (so she's always somewhere ahead in
    // the sky), sweeping slowly back and forth across it.
    const R = 32 - k * 19, H = 3 + k * 1.6, w = 0.08 + k * 0.04;
    const a0 = Math.atan2(-Math.cos(cam.yaw), -Math.sin(cam.yaw)), a = a0 + Math.sin(tt * w) * Math.asin(Math.min(1, 5 / R)); // about 5 units each way: in view even on a narrow phone
    const dir = Math.cos(tt * w) >= 0 ? 1 : -1; // which way along the arc she's flying
    tempestFar.position.set((b.x0 + b.x1) / 2 + Math.cos(a) * R, H + Math.sin(tt * 0.7) * 0.25, (b.z0 + b.z1) / 2 + Math.sin(a) * R);
    tempestFar.rotation.set(0.22 * dir, Math.atan2(-Math.cos(a) * dir, -Math.sin(a) * dir), LEVEL); // level, banked into the turn
    for (const w of farWings) w.rotation.x = w.userData.side * (0.2 + Math.sin(tt * 4) * 0.5);
  }
  // A lightning bolt: a jagged chain of thin glowing rods, made fresh each flicker.
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xeaf8ff, fog: false });
  const boltBlue = new THREE.MeshBasicMaterial({ color: 0x5cc4f0, fog: false });
  const _ba = new THREE.Vector3(), _bb = new THREE.Vector3(), _up3 = new THREE.Vector3(0, 1, 0);
  const BOLT_ROD = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true); // a unit rod, scaled to each segment
  BOLT_ROD.setAttribute("color", new THREE.Float32BufferAttribute(new Array(BOLT_ROD.attributes.position.count * 3).fill(1), 3));
  function makeBolt(from, to, mat, width = 0.025) {
    const pts = [from.clone()], n = 9;
    for (let i = 1; i < n; i++) {
      const p = from.clone().lerp(to, i / n);
      const j = 0.18 * Math.sin((i / n) * Math.PI);
      p.x += (Math.random() - 0.5) * j; p.y += (Math.random() - 0.5) * j * 0.6; p.z += (Math.random() - 0.5) * j;
      pts.push(p);
    }
    pts.push(to.clone());
    const vb = new VB(0.3);
    for (let i = 0; i < pts.length - 1; i++) {
      _ba.copy(pts[i]); _bb.copy(pts[i + 1]);
      const len = _ba.distanceTo(_bb);
      _q.setFromUnitVectors(_up3, _bb.clone().sub(_ba).normalize());
      _e.setFromQuaternion(_q);
      const mid = _ba.clone().add(_bb).multiplyScalar(0.5);
      vb.add(BOLT_ROD, null, mid.x, mid.y, mid.z, _e.x, _e.y, _e.z, width, len, width);
    }
    const g = new THREE.Mesh(vb.geometry(), mat);
    g.layers.set(GLOW_LAYER);
    g.renderOrder = 40;
    g.frustumCulled = false;
    scene.add(g);
    return g;
  }
  const dropBolt = (g) => { if (!g) return; scene.remove(g); g.geometry.dispose(); };
  // A white flash over the whole picture, for the strike.
  const flashEl = document.createElement("div");
  flashEl.style.cssText = "position:absolute;inset:0;pointer-events:none;background:#eef6ff;opacity:0;transition:opacity 0.35s ease-out";
  // Soft round puffs for smoke and the glow where the bolt lands.
  const puffTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d"), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  })();
  const debris = []; // { o, vel, spin, t0, life, puff }
  const DEBRIS_BOX = new THREE.BoxGeometry(1, 1, 1), debrisMats = new Map();
  const debrisMat = (col) => { if (!debrisMats.has(col)) debrisMats.set(col, toon({ color: col, fog: false })); return debrisMats.get(col); };
  function burst(at, ownerCol, now) { // now: the scene clock, in seconds
    for (let i = 0; i < 12; i++) { // stones and roof slates flying
      const col = i % 5 === 0 ? ownerCol : i % 2 ? TOWER_STONE : shade(TOWER_STONE, 0.8);
      const m = new THREE.Mesh(DEBRIS_BOX, debrisMat(col));
      m.scale.set(0.06 + Math.random() * 0.05, 0.05 + Math.random() * 0.04, 0.05 + Math.random() * 0.04);
      m.position.set(at.x + (Math.random() - 0.5) * 0.15, TOP + 0.3 + Math.random() * 0.4, at.z + (Math.random() - 0.5) * 0.15);
      const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.2;
      scene.add(m);
      debris.push({ o: m, vel: new THREE.Vector3(Math.cos(a) * sp, 1.4 + Math.random() * 1.6, Math.sin(a) * sp), spin: (Math.random() - 0.5) * 12, t0: now, life: 2.6 });
    }
    for (let i = 0; i < 6; i++) { // smoke rising, and one bright glow where it hit
      const glow = i === 0;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: glow ? 0xbfe9ff : 0x55505f, transparent: true, depthWrite: false, fog: false,
        blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: glow ? 1 : 0.7 }));
      sp.position.set(at.x + (Math.random() - 0.5) * 0.3, TOP + 0.2 + Math.random() * 0.2, at.z + (Math.random() - 0.5) * 0.3);
      sp.scale.setScalar(glow ? 1.6 : 0.4);
      sp.layers.set(GLOW_LAYER);
      sp.renderOrder = 41;
      scene.add(sp);
      debris.push({ o: sp, vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, glow ? 0 : 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2), t0: now, life: glow ? 0.6 : 3.2, puff: glow ? "glow" : "smoke" });
    }
  }
  function stepDebris(tt, dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i], k = (tt - d.t0) / d.life;
      if (k >= 1) { scene.remove(d.o); if (d.puff) d.o.material.dispose(); debris.splice(i, 1); continue; } // stones share their box and materials
      if (d.puff) {
        d.o.position.addScaledVector(d.vel, dt);
        d.o.scale.setScalar(d.puff === "glow" ? 1.6 * (1 + k) : 0.4 + k * 1.1);
        d.o.material.opacity = d.puff === "glow" ? 1 - k : 0.7 * (1 - k);
      } else {
        d.vel.y -= 5 * dt;
        d.o.position.addScaledVector(d.vel, dt);
        if (d.o.position.y < TOP + 0.03) { d.o.position.y = TOP + 0.03; d.vel.multiplyScalar(0.3); d.vel.y = Math.abs(d.vel.y) * 0.3; d.spin *= 0.5; }
        d.o.rotation.x += d.spin * dt; d.o.rotation.z += d.spin * 0.7 * dt;
        if (k > 0.75) d.o.scale.multiplyScalar(0.92);
      }
    }
  }
  // The towers held up until their strike lands: vertex -> owner.
  const held = new Map();
  // What she's doing: a queue of flights, each { kind, ... } played one after another.
  const flights = [];
  let flight = null, lastTT = 0, posed = false;
  // For a portrait (tests and artwork): hold her still in front of the camera, three-quarter on.
  // turn: radians from side-on (0 = head to the right); lift: raised above the view line; wings: their angle.
  function poseTempest(on = true, { turn = Math.PI - 0.7, lift = 0, wings = 0.35 } = {}) {
    posed = !!on;
    tempest.visible = posed;
    signs.visible = !posed; // the number signs float over everything: out of the picture
    if (!posed) return;
    camera.updateMatrixWorld();
    tempest.position.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 6);
    tempest.position.y += lift;
    tempest.rotation.set(0, cam.yaw - Math.PI / 2 + Math.PI / 2 + turn - Math.PI / 2, 0.12);
    for (const w of tempestWings) w.rotation.x = w.userData.side * wings;
  }
  const _fp = new THREE.Vector3(), _fq = new THREE.Vector3(), _fd = new THREE.Vector3();
  const bez = (a, b, c, d, t, out) => {
    const u = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
  };
  // Where she comes from and goes to: out past the island, high up, on the far side from you.
  function farPoint(target, side = 1) {
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    return new THREE.Vector3(target.x - s * 9 + c * 6 * side, 5.5, target.z - c * 9 - s * 6 * side);
  }
  function startFlight(f) {
    flight = f;
    f.t0 = null;
    tempest.visible = true;
  }
  function stepTempest(tt) {
    const dt = Math.min(0.05, tt - lastTT || 0);
    lastTT = tt;
    stepDebris(tt, dt);
    if (!flight && flights.length) startFlight(flights.shift());
    if (posed) return;
    if (!flight) { tempest.visible = false; return; }
    const f = flight;
    if (f.t0 == null) f.t0 = tt;
    const t = tt - f.t0;
    // The path: in from afar to her hover point, a pause, then away the other side.
    const IN = 1.7, HOLD = f.kind === "strike" ? 1.3 : 1.2, OUT = 1.6;
    if (t < IN) bez(f.from, f.c1, f.c2, f.hover, (t / IN) * (2 - t / IN), _fp);
    else if (t < IN + HOLD) _fp.copy(f.hover).add(_fq.set(0, Math.sin((t - IN) * 3) * 0.06, 0));
    else if (t < IN + HOLD + OUT) { const k = (t - IN - HOLD) / OUT; bez(f.hover, f.c3, f.c4, f.to, k * k, _fp); }
    else { flight = null; f.done && f.done(); return; }
    // Face where she's going (or, hovering, the target).
    _fd.copy(_fp).sub(tempest.position);
    if (t >= IN && t < IN + HOLD) _fd.copy(f.look).sub(_fp);
    tempest.position.copy(_fp);
    if (_fd.lengthSq() > 1e-6) tempest.rotation.y = Math.atan2(-_fd.z, _fd.x);
    const rear = t >= IN && t < IN + HOLD ? 0.35 : 0;
    tempest.rotation.z += ((LEVEL + rear + (t < IN ? -0.1 : 0.08)) - tempest.rotation.z) * 0.1; // level in flight, rearing to breathe
    for (const w of tempestWings) w.rotation.x = w.userData.side * (0.2 + Math.sin(tt * (t >= IN && t < IN + HOLD ? 9 : 6)) * 0.55);
    // The moment it all happens.
    const hitAt = IN + 0.45;
    if (f.kind === "strike") {
      // She draws breath: lightning crackles at her jaws...
      const mouth = tempest.localToWorld(_fq.set(0.84, 0.36, 0)).clone();
      const slot = Math.floor(t * 12);
      if (t >= IN + 0.05 && t < hitAt && slot !== f.slot) {
        f.slot = slot;
        dropBolt(f.bolt);
        f.bolt = slot % 2 ? null : makeBolt(mouth, mouth.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, (Math.random() - 0.3) * 0.25, (Math.random() - 0.5) * 0.35)), boltMat, 0.01);
      }
      if (t >= hitAt && !f.hit) {
        f.hit = true;
        dropBolt(f.bolt); // ...then breathes it at the tower: a great bolt and a fork beside it
        f.bolt = makeBolt(mouth, f.top, boltMat, 0.06);
        f.bolt2 = makeBolt(mouth, f.top.clone().add(new THREE.Vector3(0.1, -0.2, 0.08)), boltBlue, 0.03);
        flashEl.style.transition = "none";
        flashEl.style.opacity = "0.75";
        requestAnimationFrame(() => { flashEl.style.transition = "opacity 0.5s ease-out"; flashEl.style.opacity = "0"; });
        held.delete(f.v);
        if (lastView) buildPieces(lastView, true);
        burst(f.target, f.col, tt);
        f.onHit && f.onHit();
      }
      if (f.hit && f.bolt && t > hitAt + 0.12 && !f.flick) { f.flick = true; dropBolt(f.bolt2); f.bolt2 = null; }
      if (f.hit && f.bolt && t > hitAt + 0.3) { dropBolt(f.bolt); f.bolt = null; }
    } else if (f.kind === "pass" && f.wards.length) { // the wards fire: beams of mana at her
      const fireAt = IN + 0.2;
      if (t >= fireAt && !f.fired) {
        f.fired = true;
        f.beams = f.wards.map((p) => makeBolt(p, _fp.clone(), boltBlue, 0.03));
        flashEl.style.transition = "none";
        flashEl.style.background = "#bfe6ff";
        flashEl.style.opacity = "0.35";
        requestAnimationFrame(() => { flashEl.style.transition = "opacity 0.5s ease-out"; flashEl.style.opacity = "0"; });
        setTimeout(() => { flashEl.style.background = "#eef6ff"; }, 600);
      }
      if (f.fired && f.beams && t > fireAt + 0.45) { f.beams.forEach(dropBolt); f.beams = null; }
    }
  }
  // She comes and goes over the island: driven off by the wards' mana if they're strong
  // enough (wards: where the charged ones stand), or circling off to wait for her prey.
  function tempestPass(wardSpots, driven) {
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches || !lastView) return;
    const ext = cam.bounds, mid = new THREE.Vector3((ext.x0 + ext.x1) / 2, TOP, (ext.z0 + ext.z1) / 2);
    const from = farPoint(mid, 1), to = driven ? farPoint(mid, -1).setY(9) : farPoint(mid, -1);
    const hover = mid.clone().add(new THREE.Vector3(0, 2.4, 0));
    flights.push({
      kind: "pass", from, to, hover, look: mid,
      c1: from.clone().lerp(hover, 0.4).setY(4.5), c2: hover.clone().add(new THREE.Vector3(0, 0.8, 0)),
      c3: hover.clone().add(new THREE.Vector3(0, driven ? 2.5 : 0.6, 0)), c4: to.clone().lerp(hover, 0.4),
      wards: driven ? wardSpots.map((v) => { const p = cornerToPixel(v.at); return new THREE.Vector3(p.x, TOP + vertLift(v.at) + (WARD_ORB[v.level] || 0.4), p.y); }) : [],
    });
  }
  // She breaks the tower at corner v (owner's), already turned to a croft in the view.
  function strike(v, owner) {
    const p = standAt(v);
    const target = new THREE.Vector3(p.x, TOP + vertLift(v), p.y);
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    held.set(v, owner);
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    const hover = target.clone().add(new THREE.Vector3(-s * 1.0 + c * 0.5, 1.15, -c * 1.0 - s * 0.5)); // beyond it, so you see her face
    const from = farPoint(target, 1), to = farPoint(target, -1).setY(8);
    flights.push({
      kind: "strike", v, target, top: target.clone().setY(TOP + 0.75), col: new THREE.Color(pc(owner)).getHex(),
      from, to, hover, look: target, c1: from.clone().lerp(hover, 0.5).setY(4), c2: hover.clone().add(new THREE.Vector3(0, 0.7, 0)),
      c3: hover.clone().add(new THREE.Vector3(0, 1.5, 0)), c4: to.clone().lerp(hover, 0.5),
      done: () => { if (held.delete(v) && lastView) buildPieces(lastView, true); },
    });
    focusSpot("v:" + v);
  }
  const flagGeo = new THREE.BoxGeometry(0.13, 0.08, 0.012, 3, 1, 1).translate(0.067, 0, 0);
  const flagMat = vivid(toon({ fog: false, emissive: 0x2a2a2a }));
  let smoke = null, glows = null, flags = null, flagAt = [];
  // The charged totems' and turrets' orbs, circling each other: one instanced sphere for every
  // orb on the island, moved entirely in its shader (nothing done per frame on the CPU).
  let orbs = null;
  const orbMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uGrow: wardGrow },
    vertexShader: `
      uniform float uTime, uGrow;
      attribute vec3 aCentre;
      attribute vec3 aOrb; // orbit radius, phase, orb radius
      attribute float aLit; // charged (1) or not (0)
      varying vec3 vN;
      varying float vLit;
      void main() {
        float a = uTime * 1.4 * aLit + aOrb.y;
        vec3 off = vec3(cos(a), 0.0, sin(a)) * aOrb.x; // round on the level: tilted, they'd dip into the ward
        off.y += aOrb.z * (1.0 - 1.0 / uGrow); // bigger, they ride higher, clear of the ward
        vN = normalize(normalMatrix * normal);
        vLit = aLit;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(aCentre + (off + position * aOrb.z) * uGrow, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vN;
      varying float vLit;
      void main() {
        float f = clamp(vN.z, 0.0, 1.0); // bright at its heart, inked at its rim, so each one can be counted
        vec3 col = mix(mix(vec3(0.42, 0.46, 0.54), vec3(0.74, 0.78, 0.86), f), mix(vec3(0.1, 0.55, 0.95), vec3(0.88, 0.98, 1.0), f * f), vLit);
        gl_FragColor = vec4(mix(vec3(0.05, 0.05, 0.16), col, smoothstep(0.38, 0.5, f)), 1.0);
      }`,
    fog: false,
  });
  // A charged torch's flame: raw mana, not yet tamed into an orb like a totem's or a turret's.
  // A sphere drawn up into a tongue of fire that flickers, sways and licks upward, with a
  // smaller, brighter tongue inside it, all in the shader. aFlame: flicker seed, size, inner (0/1).
  let flames = null;
  const flameMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uGrow: wardGrow },
    vertexShader: `
      uniform float uTime, uGrow;
      attribute vec3 aCentre;
      attribute vec3 aFlame;
      attribute float aLit; // charged (1) or not (0: grey and still)
      varying float vH, vLit, vIn;
      varying vec3 vN;
      void main() {
        float sd = aFlame.x * 37.0, t = uTime * aLit + sd * aLit;
        vec3 p = position;
        float h = clamp(p.y * 0.5 + 0.5, 0.0, 1.0); // 0 at its foot, 1 at its tip
        float leap = 1.0 + 0.22 * sin(t * 11.0) * sin(t * 6.7 + 1.3) + 0.12 * sin(t * 23.0); // it jumps and gutters
        p.y = p.y > 0.0 ? p.y * 2.6 * leap : p.y * 0.8;
        p.xz *= (1.0 - 0.85 * h * h) * (1.0 + 0.1 * sin(t * 17.0 + p.y * 6.0)); // a tongue, drawn to a point, ragged
        p.x += h * h * (0.45 * sin(t * 5.3 + h * 3.0) + 0.25 * sin(t * 13.1)); // its tip sways and whips about
        p.z += h * h * (0.45 * cos(t * 4.7 + h * 2.5) + 0.25 * sin(t * 11.3 + 2.0));
        vH = h;
        vLit = aLit;
        vIn = aFlame.z;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(aCentre + p * aFlame.y * uGrow, 1.0);
      }`,
    fragmentShader: `
      varying float vH, vLit, vIn;
      varying vec3 vN;
      void main() {
        float f = clamp(vN.z, 0.0, 1.0);
        vec3 col = mix(vec3(0.04, 0.3, 0.78), vec3(0.3, 0.78, 1.0), vH); // deep at its root, brighter up its tongue
        col = mix(col, vec3(0.85, 0.97, 1.0), pow(f, 4.0) * 0.6 * (1.0 - vH)); // a white-hot heart, low in the flame
        col = mix(mix(vec3(0.42, 0.46, 0.54), vec3(0.74, 0.78, 0.86), f), col, vLit);
        col = mix(vec3(0.05, 0.05, 0.16), col, max(vIn, smoothstep(0.2, 0.34, f))); // inked at its rim
        gl_FragColor = vec4(col, 1.0);
      }`,
    fog: false,
  });
  // The ink is drawn over the finished picture from the normal pass, which the glowing layer
  // isn't in: without these, the outlines of whatever stands behind an orb or a flame would be
  // drawn across it. So each is stamped into that pass too, flat and marked as glowing mana.
  const stamp = (mat) => new THREE.ShaderMaterial({ uniforms: mat.uniforms, vertexShader: mat.vertexShader, fragmentShader: "void main() { gl_FragColor = vec4(0.5, 0.5, 1.0, 0.0); }" });
  const orbStamp = stamp(orbMat), flameStamp = stamp(flameMat);
  function stampWards() {
    renderer.autoClear = false;
    camera.layers.enable(GLOW_LAYER);
    for (const [o, mat, flat] of [[orbs, orbMat, orbStamp], [flames, flameMat, flameStamp]]) {
      if (!o || !o.visible) continue;
      o.material = flat;
      renderer.render(o, camera);
      o.material = mat;
    }
    camera.layers.disable(GLOW_LAYER);
    renderer.autoClear = true;
  }
  function wardFlames(view) {
    const c = [], o = [], lit = [];
    for (const [id, k] of Object.entries(view.pieces.k || {})) {
      if (k.level !== 1) continue;
      const p = standAt(id), sd = seeded(id)(), y = TOP + vertLift(id) + WARD_ORB[1] - 0.01;
      c.push(p.x, y, p.y);
      o.push(sd, WARD_FLAME, 0);
      lit.push(k.active ? 1 : 0);
      if (!k.active) continue;
      c.push(p.x, y + 0.055, p.y);
      o.push(sd + 0.37, WARD_FLAME * 0.6, 1); // a second tongue licking up within the flame
      lit.push(1);
    }
    if (!c.length) return null;
    const g = new THREE.InstancedBufferGeometry().copy(prim("flameBall", () => new THREE.SphereGeometry(1, 12, 10)));
    g.instanceCount = c.length / 3;
    g.setAttribute("aCentre", new THREE.InstancedBufferAttribute(new Float32Array(c), 3));
    g.setAttribute("aFlame", new THREE.InstancedBufferAttribute(new Float32Array(o), 3));
    g.setAttribute("aLit", new THREE.InstancedBufferAttribute(new Float32Array(lit), 1));
    const m = new THREE.Mesh(g, flameMat);
    m.renderOrder = 32; // after the pieces' see-through copies (30, 31), or a building behind would show through it
    m.frustumCulled = false;
    m.layers.set(GLOW_LAYER); // no ink outline: it burns
    scene.add(m);
    return m;
  }
  function wardOrbs(view) {
    const c = [], o = [], lit = [];
    for (const [id, k] of Object.entries(view.pieces.k || {})) {
      const w = WARD_ORBIT[k.level];
      if (!w) continue;
      const p = standAt(id), r = seeded(id), ph = r() * 6.28;
      for (let i = 0; i < w[0]; i++) {
        c.push(p.x, TOP + vertLift(id) + WARD_ORB[k.level], p.y);
        o.push(w[1], ph + (i / w[0]) * Math.PI * 2, w[2]);
        lit.push(k.active ? 1 : 0);
      }
    }
    if (!c.length) return null;
    const g = new THREE.InstancedBufferGeometry().copy(prim("orbBall", () => new THREE.SphereGeometry(1, 14, 10)));
    g.instanceCount = c.length / 3;
    g.setAttribute("aCentre", new THREE.InstancedBufferAttribute(new Float32Array(c), 3));
    g.setAttribute("aOrb", new THREE.InstancedBufferAttribute(new Float32Array(o), 3));
    g.setAttribute("aLit", new THREE.InstancedBufferAttribute(new Float32Array(lit), 1));
    const m = new THREE.Mesh(g, orbMat);
    m.renderOrder = 32; // after the pieces' see-through copies (30, 31), or a building behind would show through it
    m.frustumCulled = false;
    m.layers.set(GLOW_LAYER); // no ink outline: they shine
    scene.add(m);
    return m;
  }
  function points(pos, attrs, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 1));
    const o = new THREE.Points(g, mat);
    o.frustumCulled = false;
    o.layers.set(GLOW_LAYER); // no ink outline
    o.renderOrder = 25;
    scene.add(o);
    return o;
  }
  function buildLife(view) {
    for (const o of [smoke, glows, flags, orbs, flames]) if (o) { scene.remove(o); if (o !== flags) o.geometry.dispose(); else o.dispose(); }
    smoke = glows = flags = orbs = flames = null;
    orbs = wardOrbs(view);
    flames = wardFlames(view);
    flagAt = [];
    const sp = [], ss = [], gp = [], gs = [], gk = [], gz = [], fc = [];
    for (const [id, b] of Object.entries(view.pieces.v)) {
      const p = standAt(id), r = seeded(id), lift = vertLift(id);
      if (b.kind === "tower") {
        flagAt.push({ at: onCorner(p, FLAG_AT, lift), seed: r() * 6 });
        fc.push(b.metro ? "#ffd23f" : pc(b.owner));
      } else {
        const at = onCorner(p, CROFT_SMOKE, lift), s0 = r();
        for (let i = 0; i < 4; i++) { sp.push(...at); ss.push(i / 4 + s0 * 0.25); }
      }
      for (const l of b.kind === "tower" ? TOWER_LIGHTS : CROFT_LIGHTS) {
        gp.push(...onCorner(p, l, lift));
        gs.push(r());
        gk.push(l[3]);
        gz.push(l[4] * BIG);
      }
    }
    for (const [id, k] of Object.entries(view.pieces.k || {})) { // charged mana wards glow
      if (!k.active) continue;
      const p = standAt(id);
      const kl = vertLift(id);
      gp.push(p.x, TOP + kl + (WARD_ORB[k.level] || 0.4), p.y);
      gs.push(seeded(id)());
      gk.push(4);
      gz.push([0, 0.55, 0.6, 0.66][k.level] || 0.55);
      if (k.level === 2) for (const [x, y, z] of WARD_EYES) { // and its eyes glow
        const c = Math.cos(0.6), sn = Math.sin(0.6); // the wards stand turned by 0.6
        gp.push(p.x + x * c + z * sn, TOP + kl + y, p.y - x * sn + z * c);
        gs.push(seeded(id + x)());
        gk.push(3);
        gz.push(0.12);
      }
    }
    if (sp.length) smoke = points(sp, { aSeed: ss }, smokeMat);
    if (gp.length) glows = points(gp, { aSeed: gs, aKind: gk, aSize: gz }, glowMat);
    if (flagAt.length) {
      flags = new THREE.InstancedMesh(flagGeo, flagMat, flagAt.length);
      fc.forEach((c, i) => flags.setColorAt(i, _ca.set(c)));
      flags.castShadow = true;
      flags.frustumCulled = false;
      scene.add(flags);
      waveFlags(lifeTime.value);
    }
  }
  function waveFlags(tt) {
    if (!flags) return;
    flagAt.forEach((f, i) => {
      const flap = Math.sin(tt * 2.4 + f.seed) * 0.35 + Math.sin(tt * 5.1 + f.seed * 2) * 0.08;
      _m4.compose(_w.set(...f.at), _q.setFromEuler(_e.set(0, RY + 0.6 + flap, 0)), _sc.set(BIG * (0.92 + 0.08 * Math.sin(tt * 6 + f.seed)), BIG, BIG));
      flags.setMatrixAt(i, _m4);
    });
    flags.instanceMatrix.needsUpdate = true;
  }

  // ----- the ocean's swell: waves from the west, breaking on the shores -----
  // One flat grid over the water round the islands (a single mesh, built once per board).
  // Swell lines roll in from one direction across it; each point also carries how far it
  // is from the nearest beach, so a swell breaks white as it meets the land and the wash
  // surges up the sand behind it. Slow on purpose: smooth even at the calm idle rate.
  const surfMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uColor: { value: new THREE.Color(0xc6e4f2) } },
    vertexShader: `
      attribute float aShore; // distance to the nearest beach (negative under land)
      varying float vShore;
      varying vec2 vXZ;
      void main() {
        vShore = aShore;
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying float vShore;
      varying vec2 vXZ;
      void main() {
        float d = vShore;
        if (d < 0.0) discard;
        // Unseen swells come in from the west-north-west, gently bending, about two units
        // apart; they only show where they reach the land and break.
        vec2 dir = normalize(vec2(1.0, 0.45));
        float along = dot(vXZ, dir), across = dot(vXZ, vec2(-dir.y, dir.x));
        float bend = 0.55 * sin(across * 0.35 + uTime * 0.05) + 0.25 * sin(across * 0.9);
        float x = fract((along + bend) * 0.5 - uTime * 0.07);
        float line = smoothstep(0.0, 0.04, x) * (1.0 - smoothstep(0.04, 0.11, x));
        // Near land the crest stands up white and breaks: a broad band of surf along every
        // beach, frothy (broken by a fine ripple pattern), that surges up bright as each
        // crest arrives and thins out again between them.
        float froth = 0.6 + 0.4 * sin(vXZ.x * 7.0 + sin(vXZ.y * 5.0) * 2.0 + uTime * 0.6) * sin(vXZ.y * 6.0 - uTime * 0.4);
        float breaking = line * (1.0 - smoothstep(0.0, 0.9, d)) * 0.95;
        float arrive = 1.0 - smoothstep(0.0, 0.35, x);              // just after a crest has passed
        float reach = mix(0.22, 0.5, arrive);                        // how far up the surf runs
        float surf = (1.0 - smoothstep(reach * 0.5, reach, d)) * (0.45 + 0.5 * arrive) * froth;
        float wash = max(surf, (1.0 - smoothstep(0.0, 0.08, d)) * 0.8); // a white edge on the sand
                float a = max(breaking, wash); // out at sea the swells stay unseen: only the surf shows
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    // The board's sea hexes are pulled toward the camera in depth (see seaNear), by more
    // the lower the view; the surf is pulled further still, or as the camera tilts down
    // toward eye level the sea would swallow it. Free: no extra drawing at all.
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
  });
  function buildSurf(view) {
    const land = view.board.hexes.filter((h) => h.t !== "sea" && h.t !== "fog").map((h) => hexToPixel(h.q, h.r));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const h of view.board.hexes) {
      const c = hexToPixel(h.q, h.r);
      x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.y); z1 = Math.max(z1, c.y);
    }
    const M = 3, STEP = 0.22; // a margin round the board, and the grid's spacing
    x0 -= M; x1 += M; z0 -= M; z1 += M;
    const nx = Math.ceil((x1 - x0) / STEP) + 1, nz = Math.ceil((z1 - z0) / STEP) + 1;
    // Distance from a point to a land hex's beach (a pointy-top hex, beach 1.1 across).
    const BEACH = 0.866 * 1.1;
    const shore = (x, z) => {
      let best = 99;
      for (const c of land) {
        const dx = Math.abs(x - c.x), dz = Math.abs(z - c.y);
        if (dx > best + 1.2 || dz > best + 1.2) continue;
        best = Math.min(best, Math.max(dx, dx * 0.5 + dz * 0.866) - BEACH);
      }
      return best;
    };
    const pos = new Float32Array(nx * nz * 3), dist = new Float32Array(nx * nz);
    const y = SEA_Y + 0.008;
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i, x = x0 + i * STEP, z = z0 + j * STEP;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        dist[k] = land.length ? shore(x, z) : 99;
      }
    const idx = [];
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
        if (Math.min(dist[a], dist[b], dist[c], dist[d]) > 5) continue; // nothing to draw out there
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aShore", new THREE.BufferAttribute(dist, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, surfMat);
    m.layers.set(GLOW_LAYER); // no ink outline
    m.renderOrder = 22;
    m.frustumCulled = false;
    return m;
  }

  // ----- now and then: a whale spouting, a skein of gannets -----
  // A few tiny meshes, shown only during a sighting (a few seconds every half minute or
  // so); the island draws at full rate only while one is under way.
  const sightings = new THREE.Group();
  scene.add(sightings);
  const whale = new THREE.Group(), spout = [];
  {
    const vb = new VB(0.6);
    vb.ball(0.45, 0.16, 0.18, 0, 0, 0, 0x2c3440); // the back
    vb.cone(0.07, 0.16, -0.32, 0.12, 0, 0x2c3440, 0, 0, 0.5); // the fin
    whale.add(vb.mesh(VMAT, false));
    const puff = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, fog: false });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(prim("spoutBall", () => new THREE.SphereGeometry(1, 10, 8)), puff);
      b.layers.set(GLOW_LAYER);
      whale.add(b);
      spout.push(b);
    }
    whale.visible = false;
    sightings.add(whale);
  }
  const skein = new THREE.Group(), birds = [];
  {
    const vb = new VB(0.6);
    vb.cap(0.035, 0.12, 0, 0, 0, 0xfbf8ee, Math.PI / 2, 0, 0); // a gannet's body
    vb.cone(0.02, 0.05, 0, 0, 0.12, 0xe8c45c, Math.PI / 2, 0, 0); // yellow head
    const wing = new VB(0.6);
    wing.rbox(0.28, 0.012, 0.08, 0.14, 0, 0, 0xfbf8ee, 0.006);
    wing.rbox(0.07, 0.014, 0.08, 0.27, 0, 0, 0x2b2233, 0.006); // black wingtips
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Group();
      b.add(vb.mesh(VMAT, false));
      const l = wing.mesh(VMAT, false), r = wing.mesh(VMAT, false);
      r.scale.x = -1;
      b.add(l, r);
      b.userData = { l, r, off: [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-1, -1], [1, -1], [-1.5, -1.5], [1.5, -1.5]][i] };
      birds.push(b);
      skein.add(b);
    }
    skein.visible = false;
    sightings.add(skein);
  }
  let nextWhale = 12000 + Math.random() * 15000, nextBirds = 25000 + Math.random() * 25000, whaleAt = null, birdsAt = null;
  const WHALE_MS = 6000, BIRDS_MS = 14000;
  function stepSightings(time) {
    const b = cam.bounds;
    if (!sea) return false;
    if (!whaleAt && time > nextWhale) { // out in the deep, just off the board
      const a = Math.random() * Math.PI * 2, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const rx = (b.x1 - b.x0) / 2 + 1.4, rz = (b.z1 - b.z0) / 2 + 1.4;
      whale.position.set(cx + Math.cos(a) * rx, SEA_Y, cz + Math.sin(a) * rz);
      whale.rotation.y = Math.random() * Math.PI * 2;
      whaleAt = time;
      whale.visible = true;
    }
    if (whaleAt) {
      const k = (time - whaleAt) / WHALE_MS;
      if (k >= 1) { whaleAt = null; whale.visible = false; nextWhale = time + 20000 + Math.random() * 30000; }
      else {
        const rise = Math.sin(Math.min(1, k * 1.25) * Math.PI); // up, and down again
        whale.children[0].position.y = -0.2 + rise * 0.24;
        const sp = Math.max(0, Math.sin(Math.min(1, Math.max(0, (k - 0.2) / 0.45)) * Math.PI));
        spout.forEach((p, i) => {
          p.position.set(-0.05 + i * 0.02, 0.1 + sp * (0.15 + i * 0.16), 0);
          p.scale.setScalar(sp * (0.05 + i * 0.03));
          p.visible = sp > 0.02;
        });
      }
    }
    if (!birdsAt && time > nextBirds) { // a skein crossing the island, high up
      const a = Math.random() * Math.PI * 2, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2 + 4;
      skein.userData = { from: new THREE.Vector3(cx + Math.cos(a) * r, 2.4, cz + Math.sin(a) * r), to: new THREE.Vector3(cx - Math.cos(a) * r, 2.6, cz - Math.sin(a) * r) };
      skein.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
      birdsAt = time;
      skein.visible = true;
    }
    if (birdsAt) {
      const k = (time - birdsAt) / BIRDS_MS;
      if (k >= 1) { birdsAt = null; skein.visible = false; nextBirds = time + 35000 + Math.random() * 40000; }
      else {
        skein.position.lerpVectors(skein.userData.from, skein.userData.to, k);
        birds.forEach((bd, i) => {
          const [ox, oz] = bd.userData.off;
          bd.position.set(ox * 0.5, Math.sin(time / 700 + i) * 0.04, oz * 0.5);
          const flap = Math.sin(time / 140 + i * 0.8) * 0.45;
          bd.userData.l.rotation.z = flap;
          bd.userData.r.rotation.z = -flap;
        });
      }
    }
    return !!(whaleAt || birdsAt);
  }

  // ----- the haar: see-through fog over hexes not yet found -----
  // Soft round puffs, always facing the camera, in one instanced draw. Each drifts slowly
  // from side to side and thins and thickens; all of it in the vertex shader. Fog hexes
  // side by side get extra puffs over their shared edge, so the fog runs on as one bank.
  const haarMat = new THREE.ShaderMaterial({
    uniforms: { uTime: lifeTime, uColor: { value: new THREE.Color(0x8a88a8) } },
    vertexShader: `
      uniform float uTime;
      attribute vec3 aCenter;
      attribute float aSeed, aSize;
      varying vec2 vUv;
      varying float vA;
      void main() {
        vec3 c = aCenter;
        c.x += sin(uTime * 0.13 + aSeed * 6.0) * 0.28;
        c.z += cos(uTime * 0.09 + aSeed * 4.0) * 0.08;
        c.y += sin(uTime * 0.2 + aSeed * 3.0) * 0.03;
        vec4 mv = modelViewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * aSize;
        gl_Position = projectionMatrix * mv;
        vUv = uv;
        vA = 0.5 + 0.18 * sin(uTime * 0.33 + aSeed * 9.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vA;
      void main() {
        float r = length(vUv - 0.5);
        float a = smoothstep(0.5, 0.18, r) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, fog: false,
  });
  // The water under the haar is a quarter darker (a see-through black over the sea, so it
  // follows the sea's colour through the day): dark patches that draw the eye.
  const haarWaterMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false, fog: false });
  let haarMesh = null, haarWater = null;
  function buildHaar(view) {
    if (haarMesh) { scene.remove(haarMesh); haarMesh.geometry.dispose(); haarMesh = null; }
    if (haarWater) { scene.remove(haarWater); haarWater.geometry.dispose(); haarWater = null; }
    const fogs = view.board.hexes.filter((h) => h.t === "fog");
    if (!fogs.length) return;
    const wv = new VB(0.5);
    for (const h of fogs) { const c = hexToPixel(h.q, h.r); wv.hex(1.0, 0.002, c.x, SEA_Y + 0.006, c.y, 0x000000); }
    haarWater = new THREE.Mesh(wv.geometry(), haarWaterMat);
    haarWater.layers.set(GLOW_LAYER); // no ink outline
    haarWater.renderOrder = 23;
    scene.add(haarWater);
    const isFog = new Set(fogs.map((h) => hexKey(h.q, h.r)));
    const centers = [], seeds = [], sizes = [];
    const puff = (x, y, z, size, seed) => { centers.push(x, y, z); sizes.push(size); seeds.push(seed); };
    for (const h of fogs) {
      const c = hexToPixel(h.q, h.r), r = seeded(h.q + "," + h.r + "haar");
      puff(c.x, SEA_Y + 0.3, c.y, 1.7, r() * 10); // one broad bank over the middle...
      for (let i = 0; i < 6; i++) { // ...and billows round it
        const a = (i / 6) * Math.PI * 2 + r() * 0.6, d = 0.35 + r() * 0.2;
        puff(c.x + Math.cos(a) * d, SEA_Y + 0.25 + r() * 0.35, c.y + Math.sin(a) * d, 1.1 + r() * 0.5, r() * 10);
      }
      for (const [dq, dr] of NEIGHBORS.slice(0, 3)) { // each shared edge once
        if (!isFog.has(hexKey(h.q + dq, h.r + dr))) continue;
        const o = hexToPixel(h.q + dq, h.r + dr);
        for (const f of [0.4, 0.6]) puff(c.x + (o.x - c.x) * f, SEA_Y + 0.3 + r() * 0.3, c.y + (o.y - c.y) * f, 1.2 + r() * 0.4, r() * 10);
      }
    }
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.attributes.position);
    g.setAttribute("uv", base.attributes.uv);
    g.setAttribute("aCenter", new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 1));
    g.setAttribute("aSize", new THREE.InstancedBufferAttribute(new Float32Array(sizes), 1));
    g.instanceCount = sizes.length;
    haarMesh = new THREE.Mesh(g, haarMat);
    haarMesh.frustumCulled = false;
    haarMesh.layers.set(GLOW_LAYER); // no ink outline
    haarMesh.renderOrder = 24;
    scene.add(haarMesh);
  }

  // ----- new pieces pop up onto the board -----
  const POP_MS = 650;
  let knownPieces = null, pops = [];
  const popGroup = new THREE.Group();
  scene.add(popGroup);
  function stepPops(time) {
    if (!pops.length) return false;
    let done = false;
    for (const p of pops) {
      const k = Math.min(1, (time - p.t0) / POP_MS);
      if (k >= 1) done = true;
      const c1 = 1.9, back = 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); // ease out, overshooting a little
      p.mesh.scale.setScalar(Math.max(0.001, back));
      p.mesh.position.y = p.y + (1 - k) * (1 - k) * 0.35;
    }
    if (done && lastView) buildPieces(lastView, true); // fold the new piece in with the rest
    return true;
  }

  // Rebuilding every piece is the costliest thing the board does (each model's vertices
  // copied into one mesh and sent to the GPU again), so it's skipped when nothing on the
  // board has changed: most redraws are a tap in a window, which moves no piece.
  let piecesKey = "";
  function buildPieces(view, force = false) {
    const key = JSON.stringify([builtSig, view.pieces, view.board.robber, view.board.pirate, view.merchant, PIECE_COLORS]);
    if (!force && key === piecesKey) return;
    piecesKey = key;
    for (const c of [...pieces.children]) { pieces.remove(c); c.geometry.dispose(); }
    for (const p of pops) { popGroup.remove(p.mesh); p.mesh.geometry.dispose(); }
    const now = performance.now();
    const live = new Map(pops.filter((p) => now - p.t0 < POP_MS).map((p) => [p.key, p.t0]));
    pops = [];
    const seen = new Set();
    const vb = new VB(0.7);
    // Each piece goes into the one merged mesh, unless it has just been built: then it
    // gets its own mesh for a moment, to pop up, and joins the rest afterwards.
    const put = (key, m, x, y, z, ry, s = 1, tilt = 0, sx = s) => {
      seen.add(key);
      if (knownPieces && !knownPieces.has(key) && !live.has(key)) live.set(key, now);
      if (!live.has(key)) return vb.add(m.geometry(), null, x, y, z, 0, ry, tilt, sx, s, s);
      const one = new VB(0.7).add(m.geometry(), null, 0, 0, 0, 0, ry, tilt, sx, s, s);
      const mesh = one.mesh(pieceMat);
      mesh.position.set(x, y, z);
      popGroup.add(mesh);
      pops.push({ key, mesh, y, t0: live.get(key) });
    };
    for (const [id, owner] of held) { // a tower Tempest is about to strike: still standing
      const p = standAt(id);
      vb.merge(towerModel(owner, false, false), p.x, TOP + vertLift(id), p.y, RY, BIG);
    }
    for (const [id, b] of Object.entries(view.pieces.v)) {
      if (held.has(id)) continue;
      const p = standAt(id);
      put("v" + id + b.kind + (b.wall ? "w" : "") + (b.metro ? "m" : ""), b.kind === "tower" ? towerModel(b.owner, b.wall, b.metro) : croftModel(b.owner), p.x, TOP + vertLift(id), p.y, RY, BIG);
    }
    const shipSide = shipSides(view);
    for (const [id, e] of Object.entries(view.pieces.e)) {
      const [ka, kb] = id.split("|");
      const a = cornerToPixel(ka), b = cornerToPixel(kb);
      const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2, ang = -Math.atan2(b.y - a.y, b.x - a.x);
      if (e.kind === "road" || e.kind === "ladder") {
        const ps = edgePose(id, e.kind === "ladder"); // flat at its height (an older slope Ladder, tilted)
        put("e" + id + e.kind, e.kind === "road" ? roadModel(e.owner) : ladderModel(e.owner), ps.x, TOP + ps.lift, ps.z, ps.ang, 1, ps.tilt);
      } else {
        // Birlinns float on the sea side of their edge (out on open water, the side shipSides picked).
        const seaHex = shipSide.get(id);
        let sx = mx, sz = mz;
        if (seaHex) {
          const c = hexToPixel(...seaHex.split(",").map(Number));
          sx += (c.x - mx) * 0.3; // clear of the cliffs, out on the water
          sz += (c.y - mz) * 0.3;
        }
        put("e" + id + "ship", shipModel(e.owner), sx, SEA_Y, sz, ang);
      }
    }
    for (const [id, l] of Object.entries(view.pieces.l || {})) { // Ladders up the cliffs: at corners (older ones on faces)
      const ps = id.includes("|") ? cliffPose(id) : cornerPose(id);
      put("l" + id, ladderModel(l.owner, ps.len), ps.x, TOP + ps.lift, ps.z, ps.ang, 1, ps.tilt, ps.sx || 1);
    }
    for (const [id, k] of Object.entries(view.pieces.k || {})) {
      const p = standAt(id);
      put("k" + id + k.level, knightModel(k.owner, k.level, k.active), p.x, TOP + vertLift(id), p.y, 0.6);
    }
    placeGloom(view.board.robber); // Gloom is drawn apart, in her mist (see "Gloom")
    placeKraken(view.board.pirate); // the Kraken is drawn apart, so it can dive and idle (see "the Kraken")
    if (view.merchant) {
      const c = hexToPixel(...Object.values(splitKey(view.merchant.hex)));
      vb.merge(chapmanModel(view.merchant.owner), c.x - 0.38, TOP + hexLift(view.merchant.hex), c.y + 0.3, -0.3);
    }
    if (vb.p.length) {
      const solid = vb.mesh(pieceMat);
      const xray = new THREE.Mesh(solid.geometry, xrayMat);
      xray.renderOrder = 30;
      xray.layers.set(GLOW_LAYER);
      const redraw = new THREE.Mesh(solid.geometry, redrawMat);
      redraw.renderOrder = 31;
      redraw.layers.set(GLOW_LAYER);
      pieces.add(solid, xray, redraw);
    }
    knownPieces = seen;
    buildLife(view);
  }
  const splitKey = (k) => {
    const [q, r] = k.split(",").map(Number);
    return { q, r };
  };

  // ----- things you can pick -----
  let select = null, hover = null;
  const MARK = 0xffe27a, MARK_HOVER = 0xffffff, MARK_PICKED = 0xff9a3c;
  const markMat = () => new THREE.MeshBasicMaterial({ color: MARK, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  function surfaceY(view, ids) {
    // A corner or edge entirely on the sea sits at sea level.
    const onLand = ids.some((c) => view.board.hexes.some((h) => h.t !== "sea" && hexCorners(h.q, h.r).includes(c)));
    if (!onLand) return SEA_Y;
    return TOP + (ids.length === 2 ? edgePose(ids.join("|")).lift : vertLift(ids[0])); // a side at its height; a corner at its top
  }
  function buildMarkers(view, sel) {
    for (const g of [markers, picks]) for (const c of [...g.children]) g.remove(c);
    select = sel;
    hover = null;
    if (!sel) return;
    const picked = sel.picked || new Set();
    for (const fullId of sel.ids) {
      let mark, hit;
      // "mixed" picks hold corners ("v:<id>") and edges ("e:<id>") together.
      const kind = sel.kind === "mixed" ? (fullId[0] === "v" ? "vertex" : "edge") : sel.kind;
      const id = sel.kind === "mixed" ? fullId.slice(2) : fullId;
      if (kind === "vertex") {
        const p = cornerToPixel(id), y = surfaceY(view, [id]) + 0.03;
        mark = new THREE.Mesh(prim("mring", () => new THREE.TorusGeometry(0.15, 0.035, 8, 24)), markMat());
        mark.rotation.x = -Math.PI / 2;
        mark.position.set(p.x, y, p.y);
        const dot = new THREE.Mesh(prim("mdot", () => new THREE.SphereGeometry(0.06, 12, 8)), mark.material);
        const ward = !sel.subtle && view.pieces.k && view.pieces.k[id]; // (its base would hide the ring, and its body the dot)
        dot.position.z = ward ? [0, 0.9, 0.95, 1.12][ward.level] : 0.12; // above the ring once turned flat
        if (ward) mark.scale.setScalar(1.6);
        mark.add(dot);
        hit = new THREE.Mesh(prim("hitV", () => new THREE.SphereGeometry(0.26, 8, 6)), pickMat);
        hit.position.set(p.x, y + 0.1, p.y);
      } else if (kind === "edge") {
        const [ka, kb] = id.split("|");
        const a = cornerToPixel(ka), b = cornerToPixel(kb), y = surfaceY(view, [ka, kb]) + 0.05;
        const ang = -Math.atan2(b.y - a.y, b.x - a.x);
        mark = new THREE.Mesh(prim("medge", () => new THREE.CapsuleGeometry(0.045, 0.5, 4, 8)), markMat());
        mark.rotation.set(0, ang, Math.PI / 2, "YXZ");
        mark.position.set((a.x + b.x) / 2, y, (a.y + b.y) / 2);
        hit = new THREE.Mesh(prim("hitE", () => new THREE.BoxGeometry(0.7, 0.3, 0.3)), pickMat);
        hit.position.copy(mark.position);
        hit.rotation.y = ang;
      } else {
        const { q, r } = splitKey(id), c = hexToPixel(q, r);
        const h = view.board.hexes.find((x) => x.q === q && x.r === r);
        const y = (h && h.t === "sea" ? SEA_Y : TOP + hexLift(id)) + 0.04;
        mark = new THREE.Mesh(prim("mhex", () => new THREE.TorusGeometry(0.82, 0.05, 6, 6)), markMat());
        mark.rotation.set(-Math.PI / 2, 0, Math.PI / 6); // corners to match the pointy-top hexes
        mark.position.set(c.x, y, c.y);
        hit = new THREE.Mesh(prim("hitH", () => new THREE.CylinderGeometry(0.95, 0.95, 0.3, 6)), pickMat);
        hit.position.set(c.x, y, c.y);
      }
      if (picked.has(fullId)) mark.material.color.setHex(MARK_PICKED);
      else if (sel.subtle) { // quiet hints: small, faint and still, until you hover or tap
        mark.scale.multiplyScalar(0.7);
        mark.userData.subtle = true;
      }
      mark.layers.set(GLOW_LAYER);
      mark.traverse((o) => o.layers.set(GLOW_LAYER));
      mark.userData.id = fullId;
      hit.userData.id = fullId;
      hit.userData.mark = mark;
      hit.layers.set(PICK_LAYER);
      markers.add(mark);
      picks.add(hit);
    }
  }

  const ray = new THREE.Raycaster();
  ray.layers.set(PICK_LAYER);
  const _p = new THREE.Vector2();
  function hitAt(clientX, clientY) {
    if (!select) return null;
    const r = canvas.getBoundingClientRect();
    _p.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    scene.updateMatrixWorld();
    ray.setFromCamera(_p, camera);
    const hits = ray.intersectObjects(picks.children, false);
    return hits.length ? hits[0].object : null;
  }
  function setHover(obj) {
    if (hover === obj) return;
    if (hover) hover.userData.mark.material.color.setHex((select.picked || new Set()).has(hover.userData.id) ? MARK_PICKED : MARK);
    hover = obj;
    if (hover) hover.userData.mark.material.color.setHex(MARK_HOVER);
    canvas.style.cursor = hover ? "pointer" : "grab";
    dirty = true;
  }

  // ----- pointer and touch controls -----
  const pointers = new Map();
  let drag = null, lastPinch = null;
  // A finger's lift can go unreported (a system swipe, a call coming in, the app switched),
  // and one left behind here would turn every later swipe into a pinch and every tap into
  // nothing. So fingers believed down are forgotten as soon as there's proof they aren't.
  function forget(keep = () => false) {
    for (const [id, p] of pointers) if (!keep(p)) pointers.delete(id);
    lastPinch = null;
    if (!pointers.size) drag = null;
  }
  let fingers = 0; // how many the browser says are on the screen
  const count = (e) => {
    fingers = e.touches.length;
    if (!fingers) setTimeout(() => { if (!fingers) forget((p) => p.type !== "touch"); }, 50); // (once the canvas has had its own pointerup)
  };
  for (const ev of ["touchstart", "touchend", "touchcancel"]) addEventListener(ev, count, { capture: true, passive: true });
  addEventListener("blur", () => forget());
  addEventListener("pagehide", () => forget());
  document.addEventListener("visibilitychange", () => { if (document.hidden) forget(); });
  // Safari's own pinch zoom would blow up the whole page if one finger lands on a panel; let
  // it only undo a zoom made before the game.
  document.addEventListener("gesturestart", (e) => {
    if (canvas.isConnected && !(window.visualViewport && visualViewport.scale > 1.01)) e.preventDefault();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    if (camMode !== "free") cine.pausedTill = performance.now() + 9000; // (the TV's camera waits while someone moves it by hand)
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ }
    if (e.isPrimary) forget((p) => p.type !== e.pointerType); // the first finger down: any other of its kind is long gone
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    drag = { x: e.clientX, y: e.clientY, moved: 0, turn: e.button === 2 || e.shiftKey || e.ctrlKey };
    lastPinch = null;
  });
  // Inverted camera controls (the in-game menu; kept on this device), for whoever finds the
  // board moving the other way more natural: x flips left-right dragging, y up-down
  // dragging and the two-finger tilt, rot the two-finger twist (turning the board round).
  const INVERT_KEY = "highlands.cameraInvert";
  let invert = { x: false, y: false, rot: false };
  try { invert = { x: false, y: false, rot: false, ...JSON.parse(localStorage.getItem(INVERT_KEY) || "{}") }; } catch {}
  const sx = () => (invert.x ? -1 : 1), sy = () => (invert.y ? -1 : 1), sr = () => (invert.rot ? -1 : 1);
  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === "mouse") setHover(hitAt(e.clientX, e.clientY));
      return;
    }
    if (e.pointerType === "mouse" && !e.buttons) { up(e); return; } // let go outside the window
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (pointers.size > 2) return; // a third finger, or a palm
    if (pointers.size === 2) { // two fingers: pinch to zoom, twist to turn, slide up/down to tilt
      const [a, b] = [...pointers.values()];
      const d = Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)), ang = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
      if (lastPinch) {
        cam.dist *= lastPinch.d / d;
        cam.yaw -= Math.atan2(Math.sin(ang - lastPinch.ang), Math.cos(ang - lastPinch.ang)) * sr(); // (the short way round)
        cam.tilt += (my - lastPinch.my) * 0.006 * sy();
        moveCamera();
      }
      lastPinch = { d, ang, my };
      if (drag) drag.moved = 99;
      return;
    }
    if (!drag) return;
    const dx = (e.clientX - prev.x) * sx(), dy = (e.clientY - prev.y) * sy();
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < 6) return;
    if (drag.turn) {
      cam.yaw -= dx * 0.008;
      cam.tilt += dy * 0.006;
    } else { // pan across the ground, in the direction you're facing
      const k = (cam.dist / height) * 1.1;
      const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
      cam.x -= (dx * c + dy * s / Math.max(0.35, Math.sin(cam.tilt))) * k;
      cam.z -= (-dx * s + dy * c / Math.max(0.35, Math.sin(cam.tilt))) * k;
    }
    moveCamera();
  });
  let lastTap = null; // for spotting a double tap on open board (touch screens)
  const up = (e) => {
    const wasTap = drag && drag.moved < 6 && pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinch = null;
    if (wasTap && e.type === "pointerup") {
      const obj = hitAt(e.clientX, e.clientY);
      if (obj && select) select.onPick(obj.userData.id);
      else if (e.pointerType === "touch") {
        const now = performance.now();
        if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
          resetView();
          lastTap = null;
        } else lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
    }
    if (!pointers.size) drag = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("lostpointercapture", (e) => { if (pointers.has(e.pointerId)) up(e); });
  canvas.addEventListener("pointerleave", () => setHover(null));
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.dist *= Math.exp(e.deltaY * 0.0012);
    moveCamera();
  }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const k = e.key, step = cam.dist * 0.06;
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    if (k === "ArrowLeft") { cam.x -= c * step; cam.z += s * step; }
    else if (k === "ArrowRight") { cam.x += c * step; cam.z -= s * step; }
    else if (k === "ArrowUp") { cam.x -= s * step; cam.z -= c * step; }
    else if (k === "ArrowDown") { cam.x += s * step; cam.z += c * step; }
    else if (k === "+" || k === "=") cam.dist *= 0.88;
    else if (k === "-") cam.dist *= 1.14;
    else if (k === "PageUp") cam.tilt += 0.08;
    else if (k === "PageDown") cam.tilt -= 0.08;
    else if (k === "q" || k === "Q") cam.yaw += 0.15;
    else if (k === "e" || k === "E") cam.yaw -= 0.15;
    else return;
    e.preventDefault();
    moveCamera();
  });

  // The camera is moved by touch, mouse and keys only (no on-screen buttons). A double tap
  // or double click on open board brings back the whole-island view.
  function resetView() {
    if (camMode !== "free") return setCameraMode(camMode); // the TV's own view
    cam.tilt = 0.95;
    userMoved = false;
    refit();
    placeCamera();
  }
  canvas.addEventListener("dblclick", (e) => {
    if (!hitAt(e.clientX, e.clientY)) resetView();
  });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "Home" || e.key === "0") { e.preventDefault(); resetView(); }
  });

  const el = document.createElement("div");
  el.className = "world";
  el.append(canvas, flashEl);
  new ResizeObserver(resize).observe(el);

  // ----- drawing -----
  // A short glide of the camera's ground point (to bring a tapped spot into view).
  let glide = null;
  function glideTo(x, z, ms = 350) {
    glide = { fx: cam.x, fz: cam.z, tx: x, tz: z, t0: performance.now(), ms };
    dirty = true;
  }
  function stepGlide(now) {
    if (!glide) return;
    const k = Math.min(1, (now - glide.t0) / glide.ms), e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
    cam.x = glide.fx + (glide.tx - glide.fx) * e;
    cam.z = glide.fz + (glide.tz - glide.fz) * e;
    placeCamera();
    if (k >= 1) glide = null;
  }
  // Bring a tapped corner or edge ("v:<id>" / "e:<id>") to the middle of the open part
  // of the screen, between the top bar and the sheet about to slide up over the bottom.
  function focusSpot(fullId, aimY = FOCUS_Y) {
    let x, z;
    if (fullId[0] === "e") {
      const [ka, kb] = fullId.slice(2).split("|").map((k) => cornerToPixel(k));
      x = (ka.x + kb.x) / 2;
      z = (ka.y + kb.y) / 2;
    } else {
      const p = cornerToPixel(fullId.slice(2));
      x = p.x;
      z = p.y;
    }
    // Centre it in the open part of the screen: below the top bar (about the top tenth)
    // and above the sheet that slides up over the bottom (about the bottom sixth). That
    // middle sits a little above the screen's own, at FOCUS_Y (in -1..1, up is +); aimY
    // puts it elsewhere, over a taller sheet.
    // For a corner, aim at the middle of the building that stands (or will stand) there.
    if (glide) { cam.x = glide.tx; cam.z = glide.tz; glide = null; placeCamera(); }
    const y = TOP + (fullId[0] === "v" ? 0.25 + vertLift(fullId.slice(2)) : 0.04 + edgePose(fullId.slice(2)).lift);
    camera.updateMatrixWorld();
    _ray.setFromCamera(_aim.set(0, aimY), camera);
    _plane.set(_up, -y);
    if (!_ray.ray.intersectPlane(_plane, _focus)) return;
    // Sliding the camera along the ground slides the whole picture with it, so moving it
    // by (spot - what's in the middle now) puts the spot exactly in the middle.
    userMoved = true;
    glideTo(cam.x + x - _focus.x, cam.z + z - _focus.z);
  }

  // ----- the big screen's camera (the shared board on a TV): static, active or cinematic -----
  //   static:    the whole board from nearly overhead, still.
  //   active:    a little closer, at the usual angle, gliding gently to each thing done.
  //   cinematic: always on the move, slowly: it circles, its angle drifts from eye level up
  //              to a bird's eye and back, closer in when low; it travels to each thing
  //              done (and to whoever's turn it is) on a soft spring with a speed limit, so
  //              a new place to go just bends its course, never jerks it; with nothing
  //              happening it drifts on to someone's buildings.
  // A drag by hand takes over for a little while. "free" (players' own screens): no rig.
  let camMode = "free";
  const cine = { x: 0, z: 0, vx: 0, vz: 0, tx: null, tz: null, lastAct: 0, wander: 0, last: 0, pausedTill: 0, rise: 0, gx: 0, gz: 0 };
  function spotXZ(id) {
    if (!id) return null;
    if (typeof id === "object") return id;
    const kind = id[0], key = id.slice(2);
    if (kind === "h") { const [q, r] = key.split(",").map(Number); const c = hexToPixel(q, r); return { x: c.x, z: c.y }; }
    if (kind === "e") { const ps = edgePose(key); return { x: ps.x, z: ps.z }; }
    const p = standAt(key);
    return { x: p.x, z: p.y };
  }
  // Where a player is: the middle of their buildings (or nothing yet).
  function playerXZ(p) {
    if (!lastView) return null;
    const ps = Object.entries(lastView.pieces.v).filter(([, b]) => b.owner === p).map(([v]) => cornerToPixel(v));
    if (!ps.length) return null;
    return { x: ps.reduce((a, q) => a + q.x, 0) / ps.length, z: ps.reduce((a, q) => a + q.y, 0) / ps.length };
  }
  function setCameraMode(mode) {
    camMode = mode;
    glide = null;
    userMoved = false;
    if (mode === "static") cam.tilt = 1.36;
    else if (mode === "active") cam.tilt = 0.95;
    refit();
    if (mode === "active") cam.dist = cam.fitDist * 0.72;
    if (mode === "cinematic") Object.assign(cine, { x: cam.x, z: cam.z, vx: 0, vz: 0, tx: cam.x, tz: cam.z, gx: cam.x, gz: cam.z, rise: 0, lastAct: performance.now(), last: 0 });
    placeCamera();
  }
  // Something done somewhere ("v:<corner>", "e:<edge>", "h:<hex>"), or whoever's turn it is.
  function cameraAction(id) {
    const at = spotXZ(id);
    if (!at) return;
    if (camMode === "active" && performance.now() > cine.pausedTill) { userMoved = true; glideTo(at.x, at.z, 900); }
    else if (camMode === "cinematic") { cine.tx = at.x; cine.tz = at.z; cine.lastAct = performance.now(); }
  }
  function cameraPlayer(p) { cameraAction(playerXZ(p)); }
  function stepCinematic(now) {
    if (camMode !== "cinematic") return;
    const dt = cine.last ? clamp((now - cine.last) / 1000, 0, 0.05) : 0; // (never backwards, never a leap)
    cine.last = Math.max(cine.last, now);
    if (![cine.x, cine.z, cine.vx, cine.vz, cine.rise].every(Number.isFinite)) Object.assign(cine, { x: cam.x, z: cam.z, vx: 0, vz: 0, rise: 0 });
    if (now < cine.pausedTill) { cine.x = cam.x; cine.z = cam.z; cine.vx = cine.vz = 0; return; } // a hand on the camera
    const t = now / 1000;
    // Nothing happening for a while: drift on to someone's buildings, in turn.
    if (now - cine.lastAct > 14000 && lastView) {
      cine.lastAct = now;
      cine.wander = (cine.wander + 1) % Math.max(1, lastView.players.length);
      const at = playerXZ(cine.wander);
      if (at) { cine.tx = at.x; cine.tz = at.z; }
    }
    if (cine.tx == null) { cine.tx = cine.x; cine.tz = cine.z; }
    if (!Number.isFinite(cine.gx) || (!cine.gx && !cine.gz)) { cine.gx = cine.x; cine.gz = cine.z; }
    // The point it heads for slides to each new target over half a second or so, so the
    // pull of the spring turns rather than flips when the action moves on.
    const ease = 1 - Math.exp(-dt * 2.2);
    cine.gx += (cine.tx - cine.gx) * ease;
    cine.gz += (cine.tz - cine.gz) * ease;
    // A long way to go (across a big map): rise and pull back like a drone, and travel
    // faster, coming down again as it nears. "rise" (0 to 1) follows how far there is to
    // go, eased over a second or so, so the climb, the speed and the descent all build
    // and fade gently.
    const gap = Math.hypot(cine.tx - cine.x, cine.tz - cine.z);
    const far = clamp((gap - cam.fitDist * 0.12) / (cam.fitDist * 0.35), 0, 1);
    cine.rise += (far - cine.rise) * (1 - Math.exp(-dt * (far > cine.rise ? 1.4 : 0.8)));
    const R = cine.rise * cine.rise * (3 - 2 * cine.rise); // (smoothed)
    // A soft spring toward the action, its speed capped: always a smooth glide, quicker on a long way.
    const K = 0.55 * (1 + 1.6 * R), D = 2 * Math.sqrt(K) * 1.05, vmax = (0.9 + cam.fitDist * 0.06) * (1 + 3 * R);
    cine.vx += (K * (cine.gx - cine.x) - D * cine.vx) * dt;
    cine.vz += (K * (cine.gz - cine.z) - D * cine.vz) * dt;
    const sp = Math.hypot(cine.vx, cine.vz);
    if (sp > vmax) { cine.vx *= vmax / sp; cine.vz *= vmax / sp; }
    cine.x += cine.vx * dt;
    cine.z += cine.vz * dt;
    cam.x = cine.x;
    cam.z = cine.z;
    // Circling slowly; the angle drifting from near eye level up to a bird's eye and back
    // (up toward a bird's eye, and further back, while it travels a long way).
    cam.yaw += dt * 0.05 * (1 - 0.6 * R);
    const tilt = clamp(0.72 + 0.46 * Math.sin(t * 0.09) + 0.1 * Math.sin(t * 0.031 + 1.3), 0.2, 1.3);
    cam.tilt = tilt + (Math.max(tilt, 1.2) - tilt) * R;
    const near = Math.max(4.5, cam.fitDist * (0.36 + 0.22 * (cam.tilt - 0.2) / 1.1) + Math.sin(t * 0.06) * 0.8);
    cam.dist = near + (cam.fitDist * 0.95 - near) * Math.max(0, R);
    placeCamera();
  }

  function render(time) {
    stepGlide(time);
    stepCinematic(time);
    const tt = time / 1000;
    lifeTime.value = tt;
    // Always above the eye (however high you zoom out), so they only come into view when
    // you look out toward the horizon, never when you look down on the board.
    clouds.position.set(camera.position.x, camera.position.y - 1, camera.position.z);
    clouds.rotation.y = tt * 0.006; // drifting slowly round the sky
    horizon.position.set(camera.position.x, 0, camera.position.z);
    // Out where the sea is fading into the sky (partway into the fog, which moves with the
    // zoom), so the isles always stand on the horizon you see, the same size to the eye.
    horizon.scale.setScalar((scene.fog.near + 0.5 * (scene.fog.far - scene.fog.near)) / 46);
    stepFarShip(tt);
    stepSky();
    stepGloom(tt);
    stepKraken(tt);
    stepTempest(tt);
    stepTempestFar(tt);
    waveFlags(tt);
    for (const m of markers.children) {
      const pulse = 0.65 + 0.3 * Math.sin(tt * 4);
      m.material.opacity = m.material.color.getHex() === MARK_HOVER ? 1 : m.userData.subtle ? 0.4 : pulse;
    }
    if (ghost) ghost.position.y = 0.04 + Math.sin(tt * 3) * 0.02;
    // Colour pass (with the glowing layer), then normals and depth for the ink.
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(rtColor);
    camera.layers.enable(GLOW_LAYER);
    renderer.render(scene, camera);
    camera.layers.disable(GLOW_LAYER);
    renderer.setRenderTarget(rtNormal);
    const bg = scene.background, fog = scene.fog;
    scene.overrideMaterial = normalMat;
    scene.background = null;
    scene.fog = null;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    scene.fog = fog;
    if (orbs || flames) stampWards();
    renderer.setRenderTarget(rtInk);
    renderer.render(postQuad, postCam);
    renderer.setRenderTarget(null);
    renderer.render(smoothQuad, postCam);
    renderer.autoClear = false;
    renderer.clearDepth();
    camera.layers.enable(GLOW_LAYER);
    renderer.render(overlay, camera);
    camera.layers.disable(GLOW_LAYER);
    renderer.autoClear = true;
    dirty = false;
  }
  let lastFrame = 0, lastTick = 0;
  function loop(time) {
    requestAnimationFrame(loop);
    if (document.hidden || !el.isConnected) return;
    const dt = Math.min(0.1, (time - (lastTick || time)) / 1000);
    lastTick = time;
    if (stepClock(dt)) dirty = true;
    if (stepPops(time)) dirty = true;
    if (stepSightings(time)) dirty = true; // a whale or the gannets: draw smoothly while they're out
    if (flight || flights.length || debris.length || farOnScreen()) dirty = true; // Tempest is about (or in view): full speed
    // Full speed while something moves; a calm 15 fps otherwise (the surf still rolls in).
    const busy = dirty || glide || camMode === "cinematic" || ghost || gloomMove || krakenMove || splashes.length || (gloomGhost && gloomGhost.visible) || markers.children.some((m) => !m.userData.subtle) || pointers.size;
    if (!busy && time - lastFrame < 66) return;
    lastFrame = time;
    resize();
    render(time);
  }
  requestAnimationFrame(loop);

  window.addEventListener("highlands-theme", (e) => setMood(e.detail));
  setMood(document.documentElement.dataset.theme || "dark");
  // The sea: a toon surface with a little life, all worked out per pixel (no geometry,
  // no work per frame): slow cloud shadows drifting over it, broad bands of lighter and
  // darker water that come and go, glints that twinkle on and off (warm by day, silver
  // at night), and whitecaps that appear and fade. Nothing travels fast, so it all
  // stays smooth at the calm idle frame rate. Surf on the shores is the swell mesh's.
  function seaMaterial(color) {
    const m = toon({ color });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = lifeTime;
      sh.uniforms.uGlint = seaLife.uGlint;
      sh.uniforms.uNight = seaLife.uNight;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vSeaXZ;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSeaXZ = (modelMatrix * vec4(position, 1.0)).xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec2 vSeaXZ;
          uniform float uTime, uNight;
          uniform vec3 uGlint;
          float seaHash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
          // A sparse field of little marks that each appear and fade in turn: returns
          // 0..1 for how much of one shows here. cells: how many per unit; rate: how
          // often; size: how big within its cell; stretch: longer one way (whitecaps).
          float seaFlecks(vec2 p, float cells, float rate, float keep, float size, float stretch) {
            vec2 q = p * cells, c = floor(q);
            float h = seaHash(c);
            if (h < keep) return 0.0;
            float life = fract(uTime * rate + h * 7.0);
            float show = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.25, 0.5, life));
            vec2 at = c + 0.25 + 0.5 * vec2(seaHash(c + 3.1), seaHash(c + 7.7));
            vec2 d = (q - at) * vec2(1.0, stretch);
            return show * (1.0 - smoothstep(size * 0.5, size, length(d)));
          }
          // Whitecaps: thin streaks of foam lying along the swell's crests (which come in
          // from the west-north-west, as the surf does), tapering to points at both ends,
          // riding in with the swell and fading. Few and far between.
          float seaCaps(vec2 p) {
            vec2 dir = normalize(vec2(1.0, 0.45));
            vec2 r = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x))); // x: the way the swell runs, y: along its crests
            r.x -= uTime * 0.14;
            vec2 q = r * vec2(0.7, 0.35), c = floor(q);
            float h = seaHash(c);
            if (h < 0.95) return 0.0;
            float life = fract(uTime * 0.07 + h * 7.0);
            float show = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.25, 0.5, life));
            vec2 d = q - (c + 0.3 + 0.4 * vec2(seaHash(c + 3.1), seaHash(c + 7.7)));
            float u = d.y / 0.2;                                    // along the crest, -1 to 1
            if (abs(u) > 1.0) return 0.0;
            float w = 0.05 * (1.0 - u * u);                         // thin, pointed at both ends
            return show * (1.0 - smoothstep(w * 0.4, w, abs(d.x + 0.05 * u * u))); // a slight curve, like a crest
          }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            vec2 p = vSeaXZ;
            // Cloud shadows: soft dark shapes drifting slowly east.
            float cl = sin(p.x * 0.16 - uTime * 0.045 + sin(p.y * 0.21) * 1.5) * sin(p.y * 0.19 + uTime * 0.02 + sin(p.x * 0.13) * 1.2);
            diffuseColor.rgb *= 1.0 - smoothstep(0.25, 0.85, cl) * 0.14;
            // The swell's tone: very broad, slow bands of lighter and darker water.
            diffuseColor.rgb *= 1.0 + 0.045 * sin(p.x * 0.09 + p.y * 0.06 + uTime * 0.11) + 0.03 * sin(p.y * 0.13 - uTime * 0.08);
            // Whitecaps: thin crest streaks along the swell, coming and going.
            float cap = seaCaps(p) * 0.8;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.97, 1.0), cap * 0.7);
          }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          // Glints: tiny points of light twinkling on and off (lit from within, so the
          // toon shading doesn't dim them). Silver and a little fewer at night.
          totalEmissiveRadiance += uGlint * seaFlecks(vSeaXZ, 2.2, 0.1225, mix(0.972, 0.9804, uNight), 0.22, 1.0) * 0.9;`);
    };
    return m;
  }

  // A see-through piece hovering where you're about to build.
  let ghost = null;
  const ghostMat = toon({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false });
  function buildGhost(view, pv) {
    if (ghost) { scene.remove(ghost); ghost.geometry.dispose(); ghost = null; }
    showGloomGhost(pv && pv.what === "gloom" ? pv.at : null);
    if (!pv || pv.what === "gloom") return;
    const vb = new VB(0.7);
    if (pv.what === "pirate") { // the Kraken, where she's about to be sent
      const c = hexToPixel(...Object.values(splitKey(pv.at)));
      vb.merge(krakenModel(), c.x, SEA_Y, c.y, 0.5, 1.5);
    } else if (pv.what === "ladder") {
      const ps = cornerPose(pv.at); // up the cliff at a corner
      vb.add(ladderModel(pv.owner, ps.len).geometry(), null, ps.x, TOP + ps.lift, ps.z, 0, ps.ang, ps.tilt);
    } else if (pv.what === "road" || pv.what === "ship") {
      const [ka, kb] = pv.at.split("|");
      const a = cornerToPixel(ka), b = cornerToPixel(kb);
      const ang = -Math.atan2(b.y - a.y, b.x - a.x);
      if (pv.what === "road") { const ps = edgePose(pv.at); vb.add(roadModel(pv.owner).geometry(), null, ps.x, TOP + ps.lift, ps.z, 0, ps.ang, ps.tilt); }
      else vb.merge(shipModel(pv.owner), (a.x + b.x) / 2, SEA_Y, (a.y + b.y) / 2, ang);
    } else {
      const p = standAt(pv.at); // (on the summit, drawn on its top)
      const m = pv.what === "croft" ? croftModel(pv.owner)
        : pv.what === "tower" || pv.what === "wall" ? towerModel(pv.owner, pv.what === "wall" || pv.wall, pv.metro)
        : knightModel(pv.owner, pv.level || 1, false, true);
      vb.merge(m, p.x, TOP + vertLift(pv.at), p.y, pv.what === "knight" ? 0.6 : 0.3, pv.what === "knight" ? 1 : BIG);
    }
    ghost = vb.mesh(ghostMat, false);
    ghost.layers.set(GLOW_LAYER);
    scene.add(ghost);
  }

  function publicUpdate(view, sel, preview) {
    lastView = view;
    setHeights(view);
    buildGhost(view, preview || null);
    if (builtSig !== view.board.sig) {
      // The same game with a hex newly found in the fog keeps the camera where it is.
      const same = !!builtSig && builtSig.split("#")[0] === view.board.sig.split("#")[0];
      builtSig = view.board.sig;
      buildLand(view, same);
    }
    setClock(view);
    buildNumbers(view);
    buildPieces(view);
    buildMarkers(view, sel || null);
    dirty = true;
  }

  return {
    el,
    setMood,
    focusSpot,
    // Tempest: she passes over (driven off by the wards at these corners, or not), and
    // breaks a tower (call strike before the update that shows it gone).
    tempestPass,
    chaseGloom, // a Cleric drives Gloom off: call before the update that moves her
    strike,
    poseTempest,
    // Photo mode: the island alone (no number chits, harbour signs, highlights, ghost or
    // x-ray outlines of buildings behind the hills).
    setPhotoMode(on) {
      on = !!on;
      if (signs.visible === !on && markers.visible === !on) return;
      signs.visible = !on;
      markers.visible = !on;
      if (ghost) ghost.visible = !on;
      if (gloomGhost && gloomGhostAt) gloomGhost.visible = !on;
      // No x-ray: buildings hidden behind hills stay hidden, for a natural picture.
      xrayMat.visible = redrawMat.visible = !on;
      dirty = true;
    },
    // The picture as it is now: a fresh frame, read straight off the canvas, as a PNG blob.
    capture() {
      resize();
      render(performance.now());
      const url = canvas.toDataURL("image/png"); // at once, before the frame is cleared
      return fetch(url).then((r) => r.blob());
    },
    // For tests: what Tempest is doing (null when she's gone), and towers still held up.
    // For tests: draw one frame at a given time (ms), even in a hidden page.
    drawFrame(time) { resize(); render(time); },
    tempestState: () => { const p = tempest.position.clone().project(camera); return { flight: flight && flight.kind, queued: flights.length, held: [...held.keys()], debris: debris.length,
      screen: [Math.round((p.x + 1) / 2 * canvas.clientWidth), Math.round((1 - p.y) / 2 * canvas.clientHeight)] }; },
    // The players' piece colours, in seat order (from their characters).
    // For tests: call up a sighting now ("whale", "birds" or "ship").
    sighting(kind) {
      if (kind === "ship") { shipNext = 0; shipAim = Math.atan2(-Math.cos(cam.yaw), -Math.sin(cam.yaw)); return; } // straight ahead
      if (kind === "whale") nextWhale = 0;
      else nextBirds = 0;
    },
    // The big screen's camera: "static", "active", "cinematic" (or "free": your own).
    setCameraMode,
    cameraMode: () => camMode,
    cameraAction, // something done at "v:<corner>", "e:<edge>" or "h:<hex>"
    cameraPlayer, // whose turn it is now
    // The inverted controls, as the menu shows them, and setting them (saved on this device).
    getInvert() { return { ...invert }; },
    setInvert(next) {
      invert = { ...invert, ...next };
      try { localStorage.setItem(INVERT_KEY, JSON.stringify(invert)); } catch {}
    },
    setColors(cols) {
      const next = (cols || []).filter(Boolean);
      if (!next.length || next.join() === PIECE_COLORS.join()) return;
      PIECE_COLORS = next;
      modelCache.clear();
      if (lastView) publicUpdate(lastView, select);
    },
    // Where a hex's centre is on screen (client pixels), e.g. for cards flying out of it.
    hexOnScreen(key) {
      const [q, r] = key.split(",").map(Number), c = hexToPixel(q, r);
      camera.updateMatrixWorld();
      _v.set(c.x, TOP + 0.3 + hexLift(key), c.y).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + ((_v.x + 1) / 2) * rect.width, y: rect.top + ((1 - _v.y) / 2) * rect.height, visible: _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 };
    },
    // Where a spot of a pick (a hex, corner or edge) is on screen (client pixels), e.g. to
    // put the ✓ and ✕ by the one you've marked.
    spotOnScreen(kind, id) {
      let x, z, y = TOP + 0.3;
      if (kind === "hex") { const [q, r] = id.split(",").map(Number); ({ x, y: z } = hexToPixel(q, r)); y += hexLift(id); }
      else if (kind === "edge") { const ps = edgePose(id); x = ps.x; z = ps.z; y += ps.lift; }
      else { ({ x, y: z } = cornerToPixel(id)); y += vertLift(id); }
      camera.updateMatrixWorld();
      _v.set(x, y, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + ((_v.x + 1) / 2) * rect.width, y: rect.top + ((1 - _v.y) / 2) * rect.height, visible: _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 };
    },
    // Where each pickable spot is on the screen (client pixels), for tests and tools.
    targetsOnScreen() {
      camera.updateMatrixWorld();
      const r = canvas.getBoundingClientRect(), out = [];
      for (const m of markers.children) {
        _v.copy(m.position).project(camera);
        if (_v.z > 1) continue;
        out.push({ id: m.userData.id, x: r.left + ((_v.x + 1) / 2) * r.width, y: r.top + ((1 - _v.y) / 2) * r.height });
      }
      return out.filter((p) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom);
    },
    update: publicUpdate,
  };
}
