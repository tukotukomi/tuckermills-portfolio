// The playable characters of Betty Lou's Farm Hop, lifted straight from Farm Hop's
// game.js (github.com/tukotukomi/farmhop) so they look exactly the same here: the
// same toy-shape builder, toon material and models. Only the plumbing around them
// is new (the list at the bottom, with each character's piece colours).
//
//   buildAvatar(id) -> { group, inner, tails }   (a THREE.Group, ~1.3 units tall, facing -z)
//
// Keep the copied block below in step with Farm Hop when its characters change.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { dressHighland } from "./highland.js";
import { avatarById } from "./avatar-list.js";

// ---------- from Farm Hop: palette, helpers, toon material ----------
const RAINBOW = [0xff4b4b, 0xff9a2e, 0xffd93b, 0x5fd35f, 0x46a6ff, 0x9b6bff];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function ramp(levels) {
  const t = new THREE.DataTexture(new Uint8Array(levels), levels.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
// The look: a soft three-band toon with plum ink.
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: ramp([95, 175, 255]), ...opts });
const PUMPKIN = (cx, cz) => (x, y, z) => (Math.floor((Math.atan2(z - cz, x - cx) + Math.PI) * 8 / Math.PI) % 2 ? 0xff8a1a : 0xe0670c);

// ---------- voxel builder: many boxes -> one vertex-coloured mesh ----------
const FACES = [
  { n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  { n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  { n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _w = new THREE.Vector3(), _sc = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _nm = new THREE.Matrix3();
const PRIMS = {};
const prim = (key, make) => (PRIMS[key] ||= make());
// Flat outline -> soft-edged solid, centred on z = 0 (stars, the leaf).
function extrudeShape(shape, depth, bevelSize, bevelThickness, curveSegments = 12) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, curveSegments, bevelEnabled: true, bevelSize, bevelThickness, bevelSegments: 3 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const leafGeo = () => prim('leaf', () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42);
  s.bezierCurveTo(0.36, -0.3, 0.32, 0.22, 0, 0.5);
  s.bezierCurveTo(-0.32, 0.22, -0.36, -0.3, 0, -0.42);
  return extrudeShape(s, 0.07, 0.03, 0.03);
});
const VMAT = toon({ vertexColors: true });

class VB {
  // d = detail: 1 for the hoppers, lower for traffic and scenery (fewer facets per curve)
  constructor(d = 1) { this.p = []; this.n = []; this.c = []; this.i = []; this.d = d; }
  seg(n, min = 5) { return Math.max(min, Math.round(n * this.d)); }
  box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    _c.set(color);
    const rot = rx || ry || rz;
    if (rot) _q.setFromEuler(_e.set(rx, ry, rz));
    for (const f of FACES) {
      const base = this.p.length / 3;
      _n.fromArray(f.n);
      if (rot) _n.applyQuaternion(_q);
      for (const k of f.c) {
        _v.set(k[0] * w / 2, k[1] * h / 2, k[2] * d / 2);
        if (rot) _v.applyQuaternion(_q);
        this.p.push(_v.x + x, _v.y + y, _v.z + z);
        this.n.push(_n.x, _n.y, _n.z);
        this.c.push(_c.r, _c.g, _c.b);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat = VMAT) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  // Append any geometry, placed, turned and scaled. `color` is a hex, or
  // (x, y, z) => hex | THREE.Color in model space, for stripes and gradients.
  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _m4.compose(_w.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _sc.set(sx, sy, sz));
    _nm.getNormalMatrix(_m4);
    const pos = g.attributes.position, nor = g.attributes.normal, base = this.p.length / 3;
    const fn = typeof color === 'function';
    if (!fn) _c.set(color);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(_m4);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      if (fn) { const k = color(_v.x, _v.y, _v.z); if (typeof k === 'number') _c.set(k); else _c.copy(k); }
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
    return this;
  }
  // Rounded primitives. Shared geometry is cached by size, so repeated parts are cheap to build.
  ball(rx, ry, rz, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(20, 8), b = this.seg(14, 5); return this.add(prim(`ball${a}`, () => new THREE.SphereGeometry(1, a, b)), color, x, y, z, ax, ay, az, rx, ry, rz); }
  hiBall(rx, ry, rz, x, y, z, color, ax = 0, ay = 0, az = 0) { return this.add(prim('hiBall', () => new THREE.SphereGeometry(1, 40, 28)), color, x, y, z, ax, ay, az, rx, ry, rz); }
  cap(r, len, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(6, 2), b = this.seg(14, 6); return this.add(prim(`cap${r}/${len}/${b}`, () => new THREE.CapsuleGeometry(r, len, a, b)), color, x, y, z, ax, ay, az); }
  rbox(w, h, d, x, y, z, color, rad, ax = 0, ay = 0, az = 0) { const a = this.seg(4, 2); return this.add(prim(`rbox${w}/${h}/${d}/${rad}/${a}`, () => new RoundedBoxGeometry(w, h, d, a, rad)), color, x, y, z, ax, ay, az); }
  cone(r, h, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(18, 6); return this.add(prim(`cone${r}/${h}/${a}`, () => new THREE.ConeGeometry(r, h, a)), color, x, y, z, ax, ay, az); }
  cyl(rt, rb, h, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(20, 7); return this.add(prim(`cyl${rt}/${rb}/${h}/${a}`, () => new THREE.CylinderGeometry(rt, rb, h, a)), color, x, y, z, ax, ay, az); }
  // Gable roof: a triangular prism, ridge along x, apex up; flat-shaded. h squashes its height.
  roof(w, len, h, x, y, z, color) { return this.add(prim(`roof${w}`, () => { const g = new THREE.CylinderGeometry(w / Math.sqrt(3), w / Math.sqrt(3), 1, 3).toNonIndexed(); g.computeVertexNormals(); return g; }), color, x, y, z, -Math.PI / 2, 0, Math.PI / 2, 1, len, h); }
  torus(R, tube, arc, x, y, z, color, ax = 0, ay = 0, az = 0) { const a = this.seg(10, 4), b = this.seg(28, 8); return this.add(prim(`torus${R}/${tube}/${arc}/${b}`, () => new THREE.TorusGeometry(R, tube, a, b, arc)), color, x, y, z, ax, ay, az); }
}
const shade = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();

const GIRL_MAT = toon({ vertexColors: true });
const hairAt = x => RAINBOW[clamp(Math.floor((x + 0.27) / 0.54 * 6), 0, 5)];   // rainbow stripes, side to side

// ---------- from Farm Hop: the characters ----------
function buildGirl() {
  const SKIN = 0xffd3b4, DENIM = 0x3e6fd8, DENIM_D = 0x2c56b0, SHIRT = 0xff8fc8;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.075, 0.05, 0.1, s * 0.09, 0.05, -0.03, 0xffffff);          // sneakers
    b.ball(0.08, 0.022, 0.105, s * 0.09, 0.022, -0.03, 0xff5fa2);
    b.cap(0.055, 0.1, s * 0.09, 0.18, 0, DENIM);                        // legs
    b.rbox(0.13, 0.045, 0.13, s * 0.09, 0.115, 0, DENIM_D, 0.02);      // rolled cuffs
    b.ball(0.065, 0.06, 0.07, s * 0.19, 0.53, 0, SHIRT);               // puffy sleeves
    b.cap(0.038, 0.09, s * 0.2, 0.43, 0, SKIN, 0, 0, s * 0.12);        // arms
    b.ball(0.048, 0.05, 0.048, s * 0.21, 0.35, -0.01, SKIN);           // hands
    b.cap(0.022, 0.2, s * 0.08, 0.59, 0, DENIM, Math.PI / 2, 0, 0);    // straps over the shoulders
    b.ball(0.022, 0.022, 0.012, s * 0.075, 0.53, -0.148, 0xffd23f);   // buttons
    b.ball(0.032, 0.046, 0.02, s * 0.085, 0.8, -0.222, 0x222222);      // eyes
    b.ball(0.012, 0.014, 0.008, s * 0.085 + 0.01, 0.818, -0.24, 0xffffff);
    b.ball(0.04, 0.022, 0.01, s * 0.15, 0.73, -0.178, 0xff9eb5);       // cheeks
    b.ball(0.065, 0.12, 0.09, s * 0.23, 0.82, 0.08, hairAt);            // side hair, behind the cheeks
  }
  b.ball(0.2, 0.16, 0.16, 0, 0.34, 0, DENIM);                          // overalls
  b.ball(0.17, 0.13, 0.14, 0, 0.48, 0, SHIRT);                         // shirt
  b.rbox(0.2, 0.15, 0.05, 0, 0.47, -0.12, DENIM, 0.022);               // bib
  b.rbox(0.09, 0.05, 0.02, 0, 0.455, -0.146, DENIM_D, 0.008);          // bib pocket
  b.hiBall(0.25, 0.23, 0.23, 0, 0.8, 0, SKIN);                         // head
  b.hiBall(0.268, 0.17, 0.25, 0, 0.93, 0.02, hairAt);                   // rainbow hair, hairline above the eyes
  for (const x of [-0.12, -0.04, 0.04, 0.12]) b.ball(0.06, 0.04, 0.04, x, 0.885, -0.2, hairAt);  // little fringe
  b.torus(0.035, 0.009, Math.PI, 0, 0.712, -0.214, 0xc2475f, 0, 0, Math.PI); // smile
  inner.add(b.mesh());
  const tails = [];                                                    // high pigtails, puffs of rainbow
  for (const s of [-1, 1]) {
    const t = new VB();
    t.ball(0.055, 0.055, 0.055, 0, 0, 0, 0xff5fa2);
    [[0.07, 0.09, 0.075], [0.15, 0.13, 0.072], [0.23, 0.12, 0.068], [0.29, 0.06, 0.063], [0.32, -0.03, 0.058], [0.33, -0.13, 0.05]]
      .forEach(([x, y, r], i) => t.ball(r, r, r * 0.9, s * x, y, 0, RAINBOW[i]));
    tails.push(wobble(inner, t, s * 0.25, 1.0, 0.03, s));
  }
  return finishHero(group, inner, tails);
}

// Shared by every playable character: scale and material.
// `wobbles` are pivoted meshes that bounce when hopping (pigtails, tails...);
// userData.side sets direction and userData.axis the rotation axis (default z).
function finishHero(group, inner, wobbles) {
  group.scale.setScalar(1.3);
  const meshes = [];
  group.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    m.material = GIRL_MAT;
    m.castShadow = true;
  }
  return { group, inner, tails: wobbles };
}
// Free a hopper's GPU buffers once it leaves the scene (every hopper is built fresh, so nothing is shared).
function disposeHero(model) {
  model.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
}
function wobble(inner, vb, x, y, z, side, axis = 'z') {
  const m = vb.mesh();
  m.position.set(x, y, z);
  m.userData.side = side;
  m.userData.axis = axis;
  inner.add(m);
  return m;
}
// A plump cartoon star: five rounded tips, soft valleys, bevelled edges.
// `color` is a hex, or (x, y) => THREE.Color for gradients such as rainbowAt.
function starMesh(r, depth, color) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r;
    pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  const s = new THREE.Shape();
  pts.forEach((p, i) => {
    const k = i % 2 ? 0.22 : 0.2;   // how much each corner is rounded off
    const a = p.clone().lerp(pts[(i + 9) % 10], k), b = p.clone().lerp(pts[(i + 1) % 10], k);
    if (i === 0) s.moveTo(a.x, a.y); else s.lineTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  s.closePath();
  return new VB().add(extrudeShape(s, depth, r * 0.07, depth * 0.4, 4), color).mesh();   // finishHero gives it the hero material
}
const rainbowAt = (x, y) => new THREE.Color().setHSL((Math.atan2(y, x) / (2 * Math.PI) + 1.25) % 1, 0.95, 0.58);

function buildAxolotl() {
  const PINK = 0xffb3d1, PINK_D = 0xff8fbf, BELLY = 0xffe0ec, GILL = 0xff4f9a, GOLD = 0xffd23f;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.04, 0.09, s * 0.1, 0.04, -0.03, PINK_D);            // feet
    b.cap(0.05, 0.06, s * 0.1, 0.12, 0, PINK);                          // legs
    b.cap(0.04, 0.1, s * 0.2, 0.37, -0.02, PINK, 0, 0, s * 0.5);       // arms
    b.ball(0.045, 0.045, 0.045, s * 0.245, 0.29, -0.03, PINK_D);       // hands
    b.ball(0.035, 0.042, 0.02, s * 0.165, 0.745, -0.198, 0x222222);    // eyes, set wide
    b.ball(0.012, 0.014, 0.008, s * 0.165 + 0.01, 0.762, -0.215, 0xffffff);
    b.ball(0.045, 0.022, 0.01, s * 0.22, 0.665, -0.163, 0xff7aa8);    // cheeks
    b.cone(0.026, 0.1, s * 0.075, 0.95, -0.085, GOLD, -0.2, 0, -s * 0.15); // tiara side points
    b.ball(0.022, 0.022, 0.014, s * 0.075, 0.915, -0.11, GILL);
  }
  b.ball(0.2, 0.19, 0.17, 0, 0.32, 0, PINK);                           // body
  b.ball(0.13, 0.14, 0.05, 0, 0.31, -0.135, BELLY);
  b.hiBall(0.32, 0.2, 0.24, 0, 0.7, 0, PINK);                          // wide, round head
  b.torus(0.06, 0.01, Math.PI, 0, 0.655, -0.228, 0xc2475f, 0, 0, Math.PI); // wide smile
  b.torus(0.1, 0.02, Math.PI * 2, 0, 0.885, -0.01, GOLD, Math.PI / 2, 0, 0);  // tiara band
  b.cone(0.032, 0.14, 0, 0.97, -0.095, GOLD, -0.2, 0, 0);
  b.ball(0.032, 0.032, 0.02, 0, 0.93, -0.12, 0x46a6ff);                // gem
  inner.add(b.mesh());
  const wob = [];
  for (const s of [-1, 1]) {                                          // three frilly gill fronds a side
    const g = new VB();
    for (const [a, len] of [[0.9, 0.13], [0.25, 0.15], [-0.4, 0.12]]) {
      const dx = s * Math.cos(a), dy = Math.sin(a), rz = Math.atan2(-dx, dy);
      g.cap(0.03, len, dx * (len / 2 + 0.03), dy * (len / 2 + 0.03), 0, GILL, 0, 0, rz);
      g.ball(0.042, 0.042, 0.036, dx * (len + 0.06), dy * (len + 0.06), 0, 0xff8cc0);
    }
    wob.push(wobble(inner, g, s * 0.3, 0.72, 0.04, s));
  }
  const t = new VB();                                                 // wagging tail with a fin
  t.ball(0.07, 0.075, 0.16, 0, 0, 0.12, PINK);
  t.ball(0.022, 0.1, 0.13, 0, 0.03, 0.2, PINK_D);
  wob.push(wobble(inner, t, 0, 0.26, 0.13, 1, 'y'));
  return finishHero(group, inner, wob);
}

function buildCatstar() {
  const K = 0x262630, W = 0xffffff, PINK = 0xff8fb0, STAR = 0xffcf2a, CAP = 0x8a5cff;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.1, s * 0.09, 0.045, -0.03, W);               // white feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, K);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, K, 0, 0, s * 0.25);      // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, W);             // paws
    b.ball(0.07, 0.055, 0.05, s * 0.05, 0.645, -0.185, W);             // muzzle puffs
    b.ball(0.044, 0.05, 0.02, s * 0.1, 0.77, -0.187, 0x9ee34a);        // green eyes
    b.ball(0.012, 0.04, 0.01, s * 0.1, 0.77, -0.205, 0x111111);        // slit pupils
    b.ball(0.01, 0.012, 0.006, s * 0.1 + 0.015, 0.785, -0.208, W);
    b.cap(0.006, 0.13, s * 0.17, 0.65, -0.17, W, 0, 0, Math.PI / 2 + s * 0.12);  // whiskers
    b.cap(0.006, 0.13, s * 0.17, 0.625, -0.17, W, 0, 0, Math.PI / 2 - s * 0.08);
    b.cone(0.075, 0.15, s * 0.14, 0.92, 0, K, 0, 0, -s * 0.3);         // ears
    b.cone(0.045, 0.09, s * 0.14, 0.905, -0.04, PINK, 0, 0, -s * 0.3);
    b.cap(0.02, 0.22, s * 0.09, 0.5, 0, 0xe2412f, Math.PI / 2, 0, 0);  // backpack straps
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, K);                             // body
  b.ball(0.1, 0.12, 0.04, 0, 0.38, -0.115, W);                         // white chest
  b.hiBall(0.25, 0.2, 0.21, 0, 0.72, 0, K);                            // head
  b.ball(0.05, 0.035, 0.04, 0, 0.6, -0.17, W);                         // chin
  b.ball(0.035, 0.07, 0.02, 0, 0.76, -0.2, W);                         // blaze
  b.ball(0.026, 0.018, 0.015, 0, 0.675, -0.228, PINK);                 // nose
  b.ball(0.13, 0.055, 0.13, 0, 0.915, 0, CAP);                         // little cap for the spring
  b.ball(0.09, 0.015, 0.07, 0, 0.9, -0.115, CAP);
  inner.add(b.mesh());
  const pack = starMesh(0.2, 0.07, STAR);                             // star backpack
  pack.position.set(0, 0.4, 0.17);
  inner.add(pack);
  const t = new VB();                                                 // swishy tail, white tip
  for (const [y, z] of [[0.02, 0.06], [0.1, 0.11], [0.19, 0.14], [0.28, 0.14]]) t.ball(0.05, 0.055, 0.05, 0, y, z, K);
  t.ball(0.055, 0.06, 0.055, 0, 0.36, 0.12, W);
  const sp = new VB();                                                // coiled spring on the cap
  for (let i = 0; i < 5; i++) sp.torus(0.045, 0.012, Math.PI * 2, i % 2 ? 0.008 : -0.008, 0.03 + i * 0.045, 0, 0xcfd6e0, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) sp.ball(0.016, 0.022, 0.01, s * 0.032, 0.315, -0.045, 0x111111);  // the star's eyes
  const spring = wobble(inner, sp, 0, 0.95, 0, 1, 'x');
  spring.userData.boing = true;                                       // stretches as well as sways
  const hatStar = starMesh(0.11, 0.05, STAR);
  hatStar.position.set(0, 0.3, 0);
  spring.add(hatStar);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.24, 0.12, 1), spring]);
}

function buildLeafWish() {
  const LEAF = 0x7ad653, LEAF_D = 0x4fa83a, VEIN = 0xc4f59a, TWIG = 0x6b4a2a, STEM = 0x4c7a2a;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  const leafShade = (x, y) => new THREE.Color(LEAF_D).lerp(new THREE.Color(LEAF), clamp((y - 0.24) / 0.9, 0, 1));
  b.add(leafGeo(), leafShade, 0, 0.66, 0);                            // the leaf itself: pointed tip, soft edges
  for (const s of [-1, 1]) {
    b.cap(0.025, 0.14, s * 0.08, 0.12, 0, TWIG);                       // twig legs
    b.ball(0.05, 0.03, 0.065, s * 0.08, 0.03, -0.02, TWIG);
    b.ball(0.033, 0.045, 0.015, s * 0.095, 0.76, -0.068, 0x222222);    // eyes
    b.ball(0.012, 0.014, 0.006, s * 0.095 + 0.01, 0.777, -0.08, 0xffffff);
    b.ball(0.04, 0.02, 0.008, s * 0.155, 0.69, -0.066, 0xff9eb5);      // cheeks
    for (const y of [0.5, 0.66, 0.82]) b.cap(0.009, 0.14, s * 0.07, y, 0.062, VEIN, 0, 0, -s * 0.9); // back veins
  }
  b.cap(0.012, 0.7, 0, 0.67, 0.064, VEIN);                             // midrib on the back
  b.torus(0.035, 0.009, Math.PI, 0, 0.685, -0.07, 0xc2475f, 0, 0, Math.PI); // smile
  b.cap(0.02, 0.16, -0.27, 0.58, -0.02, TWIG, 0, 0, -0.6);             // left arm
  b.cap(0.02, 0.14, 0.28, 0.52, -0.04, TWIG, 0, 0, 0.9);               // right arm, holding the wand
  inner.add(b.mesh());
  const st = new VB();                                                // curly stem on top
  st.cap(0.018, 0.06, 0, 0.04, 0, STEM);
  st.torus(0.045, 0.016, Math.PI * 1.3, 0.045, 0.1, 0, STEM, 0, 0, Math.PI * 0.6);
  const w = new VB();                                                 // wishing wand
  w.cap(0.018, 0.38, 0, 0.19, 0, 0xb48cff);
  for (const [x, y] of [[0.12, 0.52], [-0.1, 0.56], [0.08, 0.32]]) w.ball(0.022, 0.022, 0.022, x, y, 0, 0xffffff);
  const wand = wobble(inner, w, 0.34, 0.45, -0.06, -1, 'x');
  const wishStar = starMesh(0.14, 0.05, rainbowAt);                    // rainbow star tip
  wishStar.position.set(0, 0.46, 0);
  wand.add(wishStar);
  return finishHero(group, inner, [wobble(inner, st, 0, 1.15, 0, 1), wand]);
}

function buildTuko() {
  const FOX = 0xff8a2a, FOX_D = 0xe0661a, W = 0xfff4e6, K = 0x2e2230, HAT = 0x3f8fe0, HAT_D = 0x2c6fc0;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.1, s * 0.09, 0.045, -0.03, K);               // dark socks
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, FOX);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, FOX, 0, 0, s * 0.25);    // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, K);             // paws
    b.ball(0.07, 0.05, 0.05, s * 0.07, 0.64, -0.17, W);                // white cheeks
    b.ball(0.034, 0.044, 0.02, s * 0.095, 0.765, -0.19, 0x222222);     // eyes
    b.ball(0.012, 0.014, 0.008, s * 0.095 + 0.01, 0.782, -0.208, 0xffffff);
    b.cone(0.1, 0.22, s * 0.15, 0.95, 0.02, FOX, 0, 0, -s * 0.28);     // big pointed ears, poking through the cap
    b.cone(0.06, 0.13, s * 0.145, 0.93, -0.03, W, 0, 0, -s * 0.28);
    b.cone(0.048, 0.08, s * 0.172, 1.024, 0.02, K, 0, 0, -s * 0.28);    // dark ear tips
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, FOX);                           // body
  b.ball(0.1, 0.12, 0.04, 0, 0.37, -0.115, W);                         // white chest
  b.hiBall(0.25, 0.2, 0.21, 0, 0.72, 0, FOX);                          // head
  b.ball(0.08, 0.06, 0.12, 0, 0.64, -0.14, W);                         // pointy snout
  b.ball(0.03, 0.022, 0.02, 0, 0.66, -0.265, K);                       // nose
  b.torus(0.028, 0.008, Math.PI, 0, 0.605, -0.21, 0xc2475f, 0, 0, Math.PI); // grin
  b.ball(0.2, 0.09, 0.19, 0, 0.87, 0.01, HAT);                         // baseball cap, worn backwards
  b.ball(0.025, 0.02, 0.025, 0, 0.958, 0.01, HAT_D);                   // button on top
  b.ball(0.15, 0.02, 0.13, 0.1, 0.85, 0.19, HAT_D, 0, 0.5, 0);        // brim out the back, a little to one side
  b.ball(0.07, 0.05, 0.03, -0.05, 0.9, 0.16, 0xffffff, 0, 0.5, 0);    // the white front panel ends up at the back too
  b.torus(0.05, 0.012, Math.PI, 0, 0.83, -0.185, HAT_D, 0, 0, 0);      // snapback strap across the forehead
  inner.add(b.mesh());
  const t = new VB();                                                 // big bushy tail, white tip
  for (const [y, z, r] of [[0.0, 0.06, 0.07], [0.07, 0.13, 0.09], [0.16, 0.18, 0.1], [0.26, 0.2, 0.095]]) t.ball(r, r, r, 0, y, z, FOX_D);
  t.ball(0.085, 0.09, 0.085, 0, 0.35, 0.19, W);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.24, 0.12, 1)]);
}

// The Pumpking: a little gold crown, a royal purple robe trimmed with ermine, vine arms
// and a pumpkin sceptre. His head is a ribbed pumpkin carved like a jack-o'-lantern: triangle eyes and nose and a
// blocky grin with square teeth left in, lit from inside. The carving is real 3D (raised a
// touch off the pumpkin and following its curve), so it gets ink outlines like every other
// hopper's face; the ribs are painted on.
let pumpkingSkin = null;
function pumpkingHeadMat() {
  if (pumpkingSkin) return pumpkingSkin;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 64;
  g.fillStyle = '#ff8a1a';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#e0670c';
  for (let i = 0; i < 16; i++) g.fillRect((i + 0.5) * 32 - 4, 0, 8, 64);   // ribs
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (pumpkingSkin = toon({ map: t }));
}
// The carving's shapes, in face units (1 = about 0.0017 world units across, 0.00155 down,
// from the middle of the face), extruded and bent onto the pumpkin's front.
const PK_TRI = (w, h, dx, dy) => [[-w, h], [w, h], [0, -h]].map(([x, y]) => [x + dx, y + dy]);
const PK_GLOW = [
  PK_TRI(26, 23, -62, -52), PK_TRI(26, 23, 62, -52),   // eyes
  PK_TRI(11, 10, 0, -12),                               // nose
  [[-105, 10], [-60, 22], [-44, 22], [-44, 40], [-20, 40], [-20, 24], [20, 24], [20, 40], [44, 40], [44, 22], [60, 22], [105, 10],   // the grin's top edge, two teeth hanging in...
    [90, 40], [55, 68], [16, 78], [16, 58], [-16, 58], [-16, 78], [-55, 68], [-90, 40]].map(([x, y]) => [x, y + 12]),            // ...its bottom, one tooth standing up
];
const PK_PUPILS = [PK_TRI(10, 9, -62, -45), PK_TRI(10, 9, 62, -45)];
// Split the carving's big flat front and back into small triangles, so once bent onto the
// pumpkin they follow its curve (a big flat one cuts across it, and the pumpkin shows through).
function pkSubdivide(geo) {
  const src = geo.toNonIndexed(), p = src.attributes.position, out = [];
  const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
  const split = (a, b, c, n) => {
    if (!n) { out.push(...a, ...b, ...c); return; }
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    split(a, ab, ca, n - 1); split(ab, b, bc, n - 1); split(ca, bc, c, n - 1); split(ab, bc, ca, n - 1);
  };
  for (let i = 0; i < p.count; i += 3) {
    const v = [0, 1, 2].map(j => [p.getX(i + j), p.getY(i + j), p.getZ(i + j)]);
    split(v[0], v[1], v[2], v[0][2] === v[1][2] && v[1][2] === v[2][2] ? 4 : 0);   // the flat front and back; the side walls run front to back already
  }
  geo.dispose();
  src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}
function pumpkingFace(shapes, out) {   // flat shapes -> 3D pieces standing `out` proud of the pumpkin's surface
  const front = (x, y) => -0.29 * Math.sqrt(Math.max(0.02, 1 - (x / 0.3) ** 2 - ((y - 0.8) / 0.26) ** 2));
  const geos = shapes.map(pts => {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * 0.0017, 0.8 - y * 0.00155)));
    const g = pkSubdivide(new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 1 })), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), k = p.getZ(i);   // k: 0 at the face side, 1 at the back
      p.setZ(i, front(x, y) - out * (1 - k) + 0.02 * k);   // its face just off the surface, its back sunk inside
    }
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    return g;
  });
  return geos;
}
let PK_GLOW_MAT = null, PK_PUPIL_MAT = null;
function buildPumpking() {
  const ROBE = 0x5b2a8a, ROBE_D = 0x45206a, ERM = 0xf6f2ea, VINE = 0x4f8a2f, GOLD = 0xffcf3a;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.08, 0.06, 0.11, s * 0.09, 0.05, -0.02, 0x2e2633);              // boots
    b.cap(0.055, 0.08, s * 0.09, 0.15, 0, VINE);                            // legs
    b.cap(0.04, 0.22, s * 0.22, 0.4, -0.02, VINE, 0, 0, s * 0.5);           // vine arms
    b.ball(0.06, 0.03, 0.08, s * 0.31, 0.29, -0.04, 0x6fb84a, 0.3, 0, s * 0.3);   // leaf hands
  }
  b.cyl(0.15, 0.25, 0.42, 0, 0.36, 0, ROBE);                                // robe
  b.rbox(0.08, 0.36, 0.03, 0, 0.36, -0.2, ROBE_D, 0.02);                    // a front panel
  b.torus(0.235, 0.035, Math.PI * 2, 0, 0.16, 0, ERM, Math.PI / 2, 0, 0);   // ermine hem...
  b.torus(0.15, 0.04, Math.PI * 2, 0, 0.56, 0, ERM, Math.PI / 2, 0, 0);     // ...and collar
  for (const [x, y, z] of [[-0.12, 0.16, -0.19], [0.12, 0.16, -0.19], [0, 0.16, -0.235], [0.07, 0.565, -0.15], [-0.07, 0.565, -0.15]]) b.ball(0.012, 0.018, 0.01, x, y, z, 0x2a2033);   // its black tips
  b.rbox(0.42, 0.44, 0.03, 0, 0.36, 0.235, 0xa3122e, 0.04, -0.26, 0, 0);   // a red cape behind: from under the collar, flaring out clear of the robe
  b.cyl(0.13, 0.12, 0.08, 0, 1.08, 0, GOLD);                              // crown band, straight and centred on top of his head
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    b.cone(0.03, 0.08, Math.cos(a) * 0.115, 1.15, Math.sin(a) * 0.11, GOLD);
    b.ball(0.018, 0.018, 0.018, Math.cos(a) * 0.125, 1.08, Math.sin(a) * 0.12, i % 2 ? 0xd8233a : 0x3a7fe0);   // jewels
  }
  b.cap(0.018, 0.4, 0.33, 0.42, -0.06, GOLD, 0, 0, -0.1);                   // the sceptre...
  b.ball(0.06, 0.05, 0.06, 0.35, 0.66, -0.06, PUMPKIN(0.35, -0.06));        // ...topped with a little pumpkin
  inner.add(b.mesh());
  const hg = new THREE.SphereGeometry(1, 48, 32);
  hg.scale(0.3, 0.26, 0.29).translate(0, 0.8, 0);   // sized and placed in the shape itself, so sitting on the swing (bendBody) reads it right
  const head = new THREE.Mesh(hg, pumpkingHeadMat());   // the carved pumpkin head
  const hero = finishHero(group, inner, []);
  head.castShadow = true;
  inner.add(head);   // (after finishHero, which gives every mesh the shared hopper material: these keep their own)
  PK_GLOW_MAT ??= toon({ color: 0xffd25a, emissive: 0xffa21a, emissiveIntensity: 0.85 });
  PK_PUPIL_MAT ??= toon({ color: 0x2a1838 });
  for (const g of pumpkingFace(PK_GLOW, 0.012)) inner.add(new THREE.Mesh(g, PK_GLOW_MAT));     // the carving, lit from inside
  for (const g of pumpkingFace(PK_PUPILS, 0.02)) inner.add(new THREE.Mesh(g, PK_PUPIL_MAT));   // and little black triangle pupils on top
  return hero;
}

// Captain Awesome: a big 55-year-old with a white beard and a stern brow who turns out
// to be the friendliest guy on the farm. A baseball cap worn forwards, a black shirt,
// jeans and work boots, and his acoustic guitar slung on his back.
function buildCaptain() {
  const SKIN = 0xf5caa8, DENIM = 0x3d5f9a, DENIM_D = 0x2e4a7a, BOOT = 0x6b4226, W = 0xf6f4ef, W_D = 0xe4e0d8;
  const HAT = 0x2f4566, HAT_D = 0x22344f, SHIRT = 0x2a2a30;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.085, 0.055, 0.115, s * 0.095, 0.05, -0.03, BOOT);           // work boots
    b.cap(0.06, 0.1, s * 0.095, 0.18, 0, DENIM);                         // jeans
    b.rbox(0.135, 0.04, 0.135, s * 0.095, 0.115, 0, DENIM_D, 0.02);      // turned-up cuffs
    b.cap(0.043, 0.12, s * 0.22, 0.42, 0, SKIN, 0, 0, s * 0.18);         // bare forearms...
    b.cap(0.058, 0.03, s * 0.2, 0.51, 0, SHIRT, 0, 0, s * 0.18);         // ...under short sleeves
    b.ball(0.055, 0.055, 0.055, s * 0.245, 0.31, -0.01, SKIN);           // big hands
    b.ball(0.034, 0.037, 0.02, s * 0.085, 0.785, -0.214, 0x2a2420);      // eyes, round and kind under the brows
    b.ball(0.014, 0.014, 0.008, s * 0.085 + 0.011, 0.796, -0.231, 0xffffff);
    b.rbox(0.095, 0.034, 0.034, s * 0.088, 0.838, -0.21, W, 0.014, 0, 0, s * 0.12);   // bushy white brows, a little stern
    b.ball(0.042, 0.024, 0.01, s * 0.155, 0.725, -0.188, 0xff9e9e);     // rosy cheeks: a big softie really
    b.ball(0.07, 0.11, 0.1, s * 0.215, 0.79, 0.05, W);                   // white hair round the sides...
    b.ball(0.075, 0.042, 0.04, s * 0.058, 0.69, -0.214, W, 0, 0, s * 0.25);   // moustache
    b.cone(0.05, 0.07, s * 0.07, 0.635, -0.135, SHIRT, Math.PI / 2 - 0.5, 0, s * 0.4);   // shirt collar points
  }
  b.ball(0.14, 0.1, 0.1, 0, 0.8, 0.165, W);                               // ...and round the back
  b.ball(0.22, 0.12, 0.17, 0, 0.28, 0, DENIM);                           // jeans
  b.cyl(0.2, 0.2, 0.04, 0, 0.36, 0, 0x5a3a24);                      // belt
  b.rbox(0.07, 0.05, 0.02, 0, 0.36, -0.195, 0xd8b04a, 0.01);              // buckle
  b.ball(0.215, 0.19, 0.17, 0, 0.49, 0, SHIRT);                          // black shirt, a big frame
  for (const y of [0.42, 0.48, 0.54, 0.6]) b.ball(0.014, 0.014, 0.01, 0, y, -0.168, 0xf4ead8);   // buttons
  b.hiBall(0.235, 0.225, 0.215, 0, 0.79, 0, SKIN);                       // head: mostly bald
  b.ball(0.036, 0.032, 0.03, 0, 0.75, -0.232, 0xeeac8c);                 // nose
  b.ball(0.19, 0.125, 0.12, 0, 0.66, -0.085, W);                         // big white beard
  b.ball(0.12, 0.08, 0.09, 0, 0.61, -0.11, W_D);
  b.torus(0.03, 0.008, Math.PI, 0, 0.665, -0.205, 0x8a3a3a, 0, 0, Math.PI);   // a smile peeking out of the beard
  // a baseball cap, worn forwards, a button on top and a little patch on the front
  b.ball(0.245, 0.165, 0.232, 0, 0.935, 0.005, HAT);                        // crown
  b.ball(0.022, 0.014, 0.022, 0, 1.099, 0.005, HAT_D);                    // button
  b.ball(0.175, 0.018, 0.125, 0, 0.9, -0.245, HAT_D, -0.12, 0, 0);       // bill, curved down at the front
  b.ball(0.055, 0.045, 0.012, 0, 0.99, -0.218, 0xf4ead8, -0.35, 0, 0);    // patch
  b.ball(0.03, 0.016, 0.01, 0, 0.99, -0.226, 0x3a7fc0, -0.35, 0, 0);     // a little fish on it
  b.cap(0.018, 0.4, 0.005, 0.49, -0.168, 0x5a3a24, 0, 0, 0.87);          // guitar strap, shoulder to hip, under the beard
  inner.add(b.mesh());
  const gm = guitarMesh();                                              // the acoustic guitar on his back
  gm.name = 'backGuitar';                                               // (swung round to his front on the Jam Stage)
  gm.position.set(0.02, 0.5, 0.2);
  gm.rotation.set(0.12, 0, -0.55);
  inner.add(gm);
  return finishHero(group, inner, []);
}

// Captain Awesome's acoustic guitar: the sound hole faces +z, the neck points up.
function guitarMesh() {
  const WOOD = 0xd9984e, WOOD_D = 0x8a5a2b, NECK = 0x6b4226, g = new VB();
  g.ball(0.17, 0.19, 0.06, 0, 0, 0, WOOD);                              // lower bout
  g.ball(0.13, 0.13, 0.06, 0, 0.2, 0, WOOD);                            // upper bout
  g.cyl(0.05, 0.05, 0.01, 0, 0.06, 0.06, 0x2a1a10, Math.PI / 2, 0, 0);  // sound hole
  g.rbox(0.08, 0.03, 0.02, 0, -0.08, 0.06, WOOD_D, 0.008);              // bridge
  g.rbox(0.055, 0.42, 0.04, 0, 0.5, 0.01, NECK, 0.012);                 // neck
  g.rbox(0.085, 0.12, 0.04, 0, 0.75, 0.0, WOOD_D, 0.015);               // headstock
  for (const s of [-1, 1]) for (const y of [0.71, 0.75, 0.79]) g.ball(0.012, 0.012, 0.012, s * 0.055, y, 0, 0xd8d8d8);   // tuning pegs
  for (const x of [-0.015, -0.005, 0.005, 0.015]) g.cyl(0.003, 0.003, 0.74, x, 0.29, 0.045, 0xe8e8f0);   // strings
  return g.mesh();
}

// A little heart, facing out from the front (for Spicy Spider's shirt).
function heartOn(v, x, y, z, s, color) {
  for (const side of [-1, 1]) v.ball(s * 0.55, s * 0.55, s * 0.3, x + side * s * 0.42, y + s * 0.22, z, color);
  v.cone(s * 0.7, s * 1.0, x, y - s * 0.38, z, color, Math.PI, 0, 0);
}

function buildSpicySpider() {   // Spicy Spider: a spider queen in a shirt covered in blue hearts
  const K = 0x3d2f52, K2 = 0x5a4774, SHIRT = 0xf6f2ff, HEART = 0x3f7fe0, GOLD = 0xffd23f, W = 0xffffff;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.1, s * 0.09, 0.045, -0.03, K2);               // feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, K);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, K, 0, 0, s * 0.25);       // arms
    b.ball(0.065, 0.06, 0.065, s * 0.16, 0.48, -0.01, SHIRT);           // short sleeves
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, K2);             // hands
    b.ball(0.052, 0.06, 0.025, s * 0.09, 0.74, -0.188, W);              // two big eyes...
    b.ball(0.027, 0.034, 0.015, s * 0.09, 0.735, -0.208, 0x1a1020);
    b.ball(0.01, 0.012, 0.006, s * 0.09 + 0.012, 0.75, -0.22, W);
    b.ball(0.022, 0.024, 0.012, s * 0.055, 0.845, -0.168, 0xff5f9e);    // ...and four little ones above
    b.ball(0.016, 0.018, 0.01, s * 0.14, 0.825, -0.16, 0xff5f9e);
    b.ball(0.036, 0.018, 0.01, s * 0.16, 0.66, -0.172, 0xff9ec4);       // cheeks
    b.cone(0.012, 0.045, s * 0.032, 0.615, -0.188, W, Math.PI, 0, 0);    // two tiny fangs
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, SHIRT);                         // the shirt
  heartOn(b, 0, 0.42, -0.142, 0.05, HEART);                            // blue hearts all over it
  heartOn(b, -0.075, 0.3, -0.128, 0.035, HEART);
  heartOn(b, 0.08, 0.31, -0.128, 0.035, HEART);
  heartOn(b, -0.12, 0.43, -0.09, 0.03, HEART);
  heartOn(b, 0.125, 0.42, -0.09, 0.03, HEART);
  b.hiBall(0.25, 0.21, 0.21, 0, 0.72, 0, K);                           // head
  b.torus(0.035, 0.009, Math.PI, 0, 0.665, -0.198, 0xff7fb8, 0, 0, Math.PI);   // smile
  b.cyl(0.095, 0.105, 0.06, 0, 0.955, 0, GOLD);                        // a queen's crown
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 - Math.PI / 2;
    b.cone(0.024, 0.07, Math.cos(a) * 0.088, 1.02, Math.sin(a) * 0.088, GOLD);
  }
  b.ball(0.022, 0.022, 0.014, 0, 0.955, -0.104, 0xff5f9e);              // its jewel
  inner.add(b.mesh());
  const wob = [];
  for (const s of [-1, 1]) {                                          // four more legs, waving
    const L = new VB();
    for (const [dy, dz] of [[0.05, -0.04], [-0.07, 0.05]]) {
      L.cap(0.02, 0.15, s * 0.1, dy + 0.05, dz, K, 0, 0, -s * 1.05);
      L.cap(0.018, 0.11, s * 0.2, dy - 0.02, dz, K, 0, 0, s * 0.45);
      L.ball(0.025, 0.025, 0.025, s * 0.225, dy - 0.085, dz, K2);
    }
    wob.push(wobble(inner, L, s * 0.13, 0.38, 0.02, s));
  }
  return finishHero(group, inner, wob);
}

function buildLyla() {   // Lyla: a grey American bulldog in a green onesie and a green crown
  const FUR = 0xa9a9b6, FUR_D = 0x80808f, W = 0xf6f4f2, K = 0x2e2230, SUIT = 0x5fbf5a, SUIT_D = 0x46a043, CROWN = 0x4cc35a, GEM = 0xffd23f;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.075, 0.045, 0.1, s * 0.1, 0.045, -0.03, SUIT_D);           // onesie feet
    b.cap(0.06, 0.08, s * 0.1, 0.16, 0, SUIT);                          // sturdy legs
    b.cap(0.045, 0.12, s * 0.2, 0.41, -0.02, SUIT, 0, 0, s * 0.25);     // arms
    b.ball(0.05, 0.048, 0.05, s * 0.225, 0.31, -0.03, FUR);             // paws
    b.ball(0.075, 0.06, 0.05, s * 0.085, 0.585, -0.235, W);             // droopy jowls either side of the jaw
    b.ball(0.034, 0.04, 0.02, s * 0.12, 0.77, -0.19, 0x222222);         // wide-set eyes
    b.ball(0.012, 0.014, 0.008, s * 0.12 + 0.011, 0.785, -0.208, 0xffffff);
    b.ball(0.06, 0.022, 0.04, s * 0.115, 0.815, -0.175, FUR_D, 0, 0, -s * 0.25);   // a frowny bulldog brow
    b.ball(0.085, 0.07, 0.025, s * 0.2, 0.85, -0.09, FUR_D, -0.7, 0, s * 0.5);     // ears folding forward at the corners
    b.cone(0.012, 0.03, s * 0.055, 0.59, -0.27, W);                      // an underbite
  }
  b.ball(0.19, 0.17, 0.15, 0, 0.36, 0, SUIT);                          // a stocky chest, in the onesie
  b.ball(0.09, 0.07, 0.04, 0, 0.47, -0.13, W);                         // white chest peeking out
  for (const y of [0.4, 0.33, 0.26]) b.ball(0.017, 0.017, 0.01, 0, y, -0.15, W);   // the onesie's buttons
  b.ball(0.2, 0.13, 0.1, 0, 0.6, 0.13, SUIT_D);                        // its hood, down at the back
  b.rbox(0.46, 0.33, 0.38, 0, 0.72, 0, FUR, 0.13);                    // a broad, square bulldog head
  b.rbox(0.07, 0.2, 0.03, 0, 0.78, -0.19, W, 0.03);                    // white blaze
  b.rbox(0.26, 0.15, 0.14, 0, 0.635, -0.2, W, 0.06);                   // short, square muzzle
  b.ball(0.06, 0.04, 0.035, 0, 0.7, -0.275, K);                        // big black nose
  b.ball(0.028, 0.016, 0.012, 0, 0.575, -0.27, 0xff7fa0);              // tongue
  b.cyl(0.11, 0.12, 0.06, 0, 0.92, 0.01, CROWN);                       // a green crown
  for (let i = 0; i < 5; i++) {
    const ang = i / 5 * Math.PI * 2 - Math.PI / 2;
    b.cone(0.026, 0.07, Math.cos(ang) * 0.1, 0.985, 0.01 + Math.sin(ang) * 0.1, CROWN);
  }
  b.ball(0.024, 0.024, 0.014, 0, 0.92, -0.11, GEM);
  inner.add(b.mesh());
  const t = new VB();                                                 // a little stub of a tail
  t.ball(0.04, 0.04, 0.045, 0, 0, 0.03, SUIT);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.26, 0.14, 1)]);
}

// Ollie, the fun by tuko astronaut: a retro space suit gone hippie. His mirrored visor stays shut,
// so nobody has ever seen his face. He comes from Cosmic Ollie (bytuko.fun/cosmicollie, ollie.js
// there); keep the copies in step.
const OL = { SUIT: 0xfff1d8, SUIT_D: 0xecd6b0, ORANGE: 0xff8a3d, YEL: 0xffc93c, TEAL: 0x35b8a8, TEAL_D: 0x23897f, PINK: 0xff6fa8, PURPLE: 0x9b6bff, GOLD: 0xe8a92e, K: 0x3a2430, W: 0xffffff };
const OL_DYE = [0xff7a4a, 0xffc93c, 0x5fcf8a, 0x3fb4e8, 0x9b6bff, 0xff6fa8];
// a daisy lying flat on a surface that faces -z (dir -1) or +z (dir 1)
function daisy(b, x, y, z, r, dir = -1, petal = OL.W) {
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.ball(r * 0.42, r * 0.42, r * 0.16, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, z, petal); }
  b.ball(r * 0.36, r * 0.36, r * 0.22, x, y, z + dir * r * 0.1, OL.YEL);
}
// the same daisy on a surface that faces sideways (s: -1 left, 1 right)
function daisySide(b, s, x, y, z, r) {
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.ball(r * 0.18, r * 0.42, r * 0.42, x, y + Math.sin(a) * r * 0.62, z + Math.cos(a) * r * 0.62, OL.W); }
  b.ball(r * 0.24, r * 0.36, r * 0.36, x + s * r * 0.1, y, z, OL.YEL);
}
// one leg: moon boot and flared bell-bottom, with the foot at (x, y)
function ollieLeg(b, x, y, lean = 0) {
  b.ball(0.078, 0.05, 0.11, x, y + 0.045, -0.03, OL.ORANGE).ball(0.082, 0.02, 0.114, x, y + 0.015, -0.03, OL.K);
  const cx = x - Math.sin(lean) * 0.07;
  b.cyl(0.058, 0.108, 0.15, cx, y + 0.145, 0, (px, py, pz) => OL_DYE[((Math.floor(Math.atan2(pz, px - cx) / Math.PI * 5 + 10.2) % 6) + 6) % 6], 0, 0, lean);   // rainbow stripes down the flare
  b.torus(0.1, 0.016, Math.PI * 2, x, y + 0.08, 0, OL.SUIT, Math.PI / 2, 0, 0);
}
function ollieBody(b, y = 0.36) {
  // the tie-dye: a rainbow swirl that starts at his heart
  b.hiBall(0.18, 0.18, 0.15, 0, y, 0, (px, py) => { const dx = px + 0.03, dy = py - y - 0.03, s = Math.atan2(dy, dx) / (Math.PI * 2) + Math.hypot(dx, dy) * 5.5; return OL_DYE[((Math.floor(s * 6) % 6) + 6) % 6]; });
  b.torus(0.165, 0.026, Math.PI * 2, 0, y - 0.105, 0, OL.K, Math.PI / 2, 0, 0, 1, 0.84, 1).ball(0.035, 0.03, 0.02, 0, y - 0.105, -0.15, OL.GOLD);    // belt
  b.torus(0.125, 0.034, Math.PI * 2, 0, y + 0.17, 0, OL.SUIT_D, Math.PI / 2, 0, 0);                             // the neck ring his helmet locks onto
  b.rbox(0.27, 0.27, 0.13, 0, y + 0.03, 0.18, OL.TEAL, 0.045).rbox(0.2, 0.05, 0.14, 0, y + 0.17, 0.18, OL.TEAL_D, 0.02);                    // life-support pack
  for (const s of [-1, 1]) b.cap(0.035, 0.16, s * 0.155, y + 0.03, 0.19, OL.ORANGE).cap(0.018, 0.17, s * 0.1, y + 0.07, -0.115, OL.TEAL_D, 0.25, 0, -s * 0.12);
  daisy(b, 0, y + 0.02, 0.25, 0.095, 1);
}
// one arm hanging from the shoulder; (x, y) is its middle
function ollieArm(b, s, x, y, lean = s * 0.25) {
  const c = Math.cos(lean), n = Math.sin(lean), at = (d) => [x - n * d, y + c * d];
  b.cap(0.05, 0.12, x, y, -0.02, OL.SUIT, 0, 0, lean);
  [[0.045, OL.PINK], [0.018, OL.ORANGE], [-0.009, OL.YEL], [-0.036, OL.TEAL]].forEach(([d, col]) => { const [ax, ay] = at(d); b.torus(0.047, 0.013, Math.PI * 2, ax, ay, -0.02, col, Math.PI / 2, lean, 0); });
  const [hx, hy] = at(-0.11); b.ball(0.052, 0.052, 0.052, hx, hy, -0.025, OL.ORANGE);
}
function ollieHead(b, y = 0.74) {
  b.hiBall(0.275, 0.26, 0.255, 0, y + 0.03, 0.065, 0xfffaf0);                             // the helmet shell
  const SUNSET = [0x5b3fd0, 0xa845d8, 0xff5f9e, 0xff8a3d, 0xffd24a].map(c => new THREE.Color(c));
  b.hiBall(0.216, 0.19, 0.175, 0, y + 0.005, -0.085, (px, py) => { const k = Math.min(3.999, Math.max(0, (y + 0.17 - py) / 0.34 * 4)), n = Math.floor(k); return SUNSET[n].clone().lerp(SUNSET[n + 1], k - n); });   // the visor: a mirrored cosmic sunset
  b.torus(0.216, 0.032, Math.PI * 2, 0, y + 0.01, -0.105, OL.YEL, 0, 0, 0, 1, 0.94, 1);        // its rim
  b.ball(0.062, 0.028, 0.012, -0.085, y + 0.1, -0.222, OL.W, -0.5, 0.35, 0.5).ball(0.018, 0.016, 0.01, -0.148, y + 0.045, -0.212, OL.W, -0.2, 0.6, 0);        // two glints
  [[-0.052, OL.PINK], [0, OL.ORANGE], [0.052, OL.TEAL]].forEach(([x, col]) => b.torus(0.264, 0.022, Math.PI * 0.72, x, y + 0.03, 0.068, col, 0, -Math.PI / 2, 0));   // racing stripes over the top
  for (const s of [-1, 1]) { b.ball(0.035, 0.09, 0.09, s * 0.262, y + 0.03, 0.05, OL.PURPLE); daisySide(b, s, s * 0.3, y + 0.03, 0.05, 0.075); }      // daisies over his ears
}
// the daisy on a spring that he uses for an antenna; it wobbles, so it is its own mesh, rooted at 0
function ollieAntenna(b) { b.cap(0.01, 0.13, 0, 0.07, 0, OL.K); daisy(b, 0, 0.17, 0, 0.055, -1); daisy(b, 0, 0.17, 0.008, 0.055, 1); }
function buildOllie() {
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) { ollieLeg(b, s * 0.095, 0); ollieArm(b, s, s * 0.205, 0.41); }
  ollieBody(b);
  ollieHead(b);
  inner.add(b.mesh());
  const a = new VB();
  ollieAntenna(a);
  return finishHero(group, inner, [wobble(inner, a, 0.2, 0.92, 0.12, 1, 'x')]);
}

function buildCarla() {   // Carla: a capybara in a yellow princess dress and yellow heels
  const FUR = 0xa8754a, FUR_D = 0x86593a, K = 0x2e2230, DRESS = 0xffd84a, DRESS_D = 0xf2b52a, HEEL = 0xffc61a, GOLD = 0xffcf2a, GEM = 0xff7fb8;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.cap(0.042, 0.09, s * 0.08, 0.13, 0, FUR);                         // capybara legs below the skirt
    b.ball(0.05, 0.03, 0.085, s * 0.08, 0.035, -0.03, HEEL);            // yellow heels...
    b.cyl(0.012, 0.008, 0.06, s * 0.08, 0.03, 0.045, HEEL);             // ...with a little heel at the back
    b.cap(0.042, 0.12, s * 0.2, 0.41, -0.02, FUR, 0, 0, s * 0.25);      // arms
    b.ball(0.085, 0.072, 0.08, s * 0.2, 0.5, 0, DRESS);                 // puffy sleeves
    b.ball(0.042, 0.042, 0.042, s * 0.225, 0.31, -0.03, FUR_D);         // paws
    b.ball(0.034, 0.02, 0.015, s * 0.105, 0.85, -0.172, K);             // calm, half-closed eyes, up above the snout
    b.ball(0.01, 0.008, 0.005, s * 0.105 + 0.012, 0.857, -0.185, 0xffffff);
    b.ball(0.042, 0.036, 0.03, s * 0.15, 0.91, 0.04, FUR_D);            // little round ears
    b.ball(0.012, 0.009, 0.006, s * 0.032, 0.745, -0.262, K);            // nostrils
    b.ball(0.035, 0.018, 0.01, s * 0.15, 0.75, -0.17, 0xff9ec4);         // cheeks
  }
  b.ball(0.2, 0.18, 0.17, 0, 0.4, 0, FUR);                             // a round, barrel-shaped capybara body
  b.cyl(0.2, 0.27, 0.26, 0, 0.28, 0, DRESS);                           // the princess skirt, flaring from the waist, legs showing below
  b.torus(0.27, 0.03, Math.PI * 2, 0, 0.16, 0, DRESS_D, Math.PI / 2, 0, 0);     // its ruffled hem
  b.torus(0.205, 0.024, Math.PI * 2, 0, 0.36, 0, DRESS_D, Math.PI / 2, 0, 0);    // a sash at the waist
  b.ball(0.214, 0.17, 0.195, 0, 0.41, 0, DRESS);                       // the bodice, up to a modest neckline
  b.torus(0.15, 0.02, Math.PI * 2, 0, 0.555, -0.005, DRESS_D, Math.PI / 2, 0, 0);   // its neckline trim
  b.ball(0.055, 0.032, 0.02, 0, 0.45, -0.2, GEM);                      // a pink bow
  b.hiBall(0.22, 0.2, 0.22, 0, 0.77, 0, FUR);                          // head
  b.ball(0.13, 0.1, 0.14, 0, 0.71, -0.12, FUR);                        // the big blunt capybara snout
  b.ball(0.085, 0.045, 0.05, 0, 0.74, -0.215, 0x9a6a42);              // its darker nose pad
  b.torus(0.028, 0.008, Math.PI, 0, 0.665, -0.24, 0xc2475f, 0, 0, Math.PI);  // a small smile
  inner.add(b.mesh());
  const tiara = new VB();                                             // a tiara, bobbing a little
  tiara.torus(0.075, 0.014, Math.PI, 0, 0, 0, GOLD, -0.3, 0, 0);
  for (const [x, h] of [[-0.05, 0.05], [0, 0.08], [0.05, 0.05]]) tiara.cone(0.018, h, x, 0.06 + h / 2 - 0.02, -0.02, GOLD);
  tiara.ball(0.02, 0.02, 0.012, 0, 0.06, -0.035, GEM);
  return finishHero(group, inner, [wobble(inner, tiara, 0, 0.95, 0.02, 1, 'x')]);
}

function buildSiracha() {   // Sir Racha: a cool white duck in shades, a black beanie and a black hoodie lined in red
  const W = 0xffffff, K = 0x24222c, K2 = 0x3a3846, RED = 0xe53935, BILL = 0xffc21a, BILL_D = 0xf2a20a;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.09, 0.022, 0.12, s * 0.095, 0.022, -0.06, BILL);            // yellow webbed feet...
    for (const dx of [-0.045, 0, 0.045]) b.cap(0.012, 0.07, s * 0.095 + dx, 0.03, -0.13, BILL_D, Math.PI / 2, 0, 0);   // ...with their toes
    b.cap(0.026, 0.09, s * 0.09, 0.12, 0, BILL);                        // thin duck legs
    b.cap(0.045, 0.12, s * 0.19, 0.41, -0.02, K, 0, 0, s * 0.25);       // hoodie sleeves
    b.ball(0.05, 0.026, 0.05, s * 0.212, 0.34, -0.03, RED);             // red cuffs
    b.ball(0.045, 0.05, 0.045, s * 0.222, 0.3, -0.03, W);               // white wing tips for hands
    b.rbox(0.12, 0.08, 0.03, s * 0.078, 0.775, -0.2, K, 0.025, 0, s * 0.35, 0);   // cool black sunglasses, wrapping round the face
    b.rbox(0.03, 0.012, 0.01, s * 0.064, 0.795, -0.218, 0x8a8aa0, 0.004, 0, s * 0.35, 0);   // a glint on each lens
    b.cap(0.01, 0.12, s * 0.15, 0.785, -0.1, K, Math.PI / 2, 0, 0);      // their arms back to the ears
    b.cap(0.007, 0.07, s * 0.04, 0.45, -0.152, W);                       // hoodie drawstrings
  }
  b.ball(0.17, 0.18, 0.15, 0, 0.37, 0, K);                             // the black hoodie
  b.ball(0.1, 0.05, 0.03, 0, 0.29, -0.135, K2);                        // its front pocket
  b.ball(0.18, 0.11, 0.1, 0, 0.55, 0.12, K);                           // the hood, down at the back...
  b.ball(0.135, 0.08, 0.07, 0, 0.58, 0.1, RED);                        // ...showing its red lining
  b.torus(0.13, 0.024, Math.PI * 2, 0, 0.55, 0.02, RED, Math.PI / 2, 0, 0);   // the red-lined edge of the hood, round his neck
  b.hiBall(0.21, 0.21, 0.2, 0, 0.74, 0, W);                            // white duck head
  b.ball(0.13, 0.045, 0.1, 0, 0.665, -0.18, BILL);                     // a wide yellow bill
  b.ball(0.11, 0.03, 0.08, 0, 0.625, -0.165, BILL_D);
  b.rbox(0.05, 0.015, 0.02, 0, 0.79, -0.213, K, 0.006);                // the shades' bridge
  b.ball(0.205, 0.12, 0.195, 0, 0.88, 0.01, K);                        // a black beanie
  b.cyl(0.2, 0.21, 0.06, 0, 0.84, 0.01, K2);                           // its folded brim
  inner.add(b.mesh());
  const t = new VB();                                                 // a perky white tail tuft
  t.cone(0.06, 0.12, 0, 0.03, 0.05, W, -1.1, 0, 0);
  return finishHero(group, inner, [wobble(inner, t, 0, 0.3, 0.13, 1)]);
}

function buildRibbit() {   // DJ Ribbit: a frog in big headphones
  const FROG = 0x6fd24a, FROG_D = 0x4fae36, BELLY = 0xe9f7b0, W = 0xffffff, K = 0x2e2230, PHONE = 0x8a5cff, PHONE_D = 0x5a3cc0, PAD = 0xff7fb8;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  for (const s of [-1, 1]) {
    b.ball(0.09, 0.035, 0.12, s * 0.1, 0.035, -0.04, FROG_D);           // big flat feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, FROG);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, FROG, 0, 0, s * 0.25);    // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, FROG_D);         // hands
    b.ball(0.085, 0.085, 0.08, s * 0.12, 0.86, -0.05, FROG);            // eyes up on top
    b.ball(0.062, 0.064, 0.03, s * 0.12, 0.87, -0.115, W);
    b.ball(0.03, 0.036, 0.015, s * 0.12, 0.865, -0.142, K);
    b.ball(0.011, 0.013, 0.006, s * 0.12 + 0.012, 0.882, -0.156, W);
    b.ball(0.042, 0.022, 0.01, s * 0.17, 0.655, -0.185, 0xff9eb5);      // cheeks
    b.ball(0.07, 0.09, 0.09, s * 0.275, 0.73, 0.03, PHONE);             // headphone cups
    b.ball(0.025, 0.065, 0.065, s * 0.33, 0.73, 0.03, PAD);
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, FROG);                          // body
  b.ball(0.11, 0.12, 0.04, 0, 0.36, -0.115, BELLY);                    // pale tummy
  b.hiBall(0.27, 0.17, 0.21, 0, 0.7, 0, FROG);                         // wide head
  b.torus(0.08, 0.011, Math.PI, 0, 0.665, -0.19, 0xc2475f, 0, 0, Math.PI);   // a big wide grin
  b.torus(0.285, 0.024, Math.PI, 0, 0.73, 0.06, PHONE_D);             // the headband, over the top
  inner.add(b.mesh());
  const n = new VB();                                                 // a music note bobbing over one ear
  n.cap(0.008, 0.11, 0, 0.06, 0, K);
  n.ball(0.03, 0.022, 0.02, -0.024, 0, 0, K, 0, 0, 0.4);
  n.cap(0.008, 0.035, 0.02, 0.105, 0, K, 0, 0, -1.2);
  return finishHero(group, inner, [wobble(inner, n, 0.36, 0.9, 0.04, 1, 'x')]);
}

function buildMoonbun() {   // Moonbun: a lavender bunny with a crescent-moon clip
  const FUR = 0xcdb8ff, FUR_D = 0xa98be8, W = 0xfff8ff, PINK = 0xff9ec4, MOON = 0xffd23f;
  const group = new THREE.Group(), inner = new THREE.Group();
  group.add(inner);
  const b = new VB();
  const wob = [];
  for (const s of [-1, 1]) {
    b.ball(0.07, 0.045, 0.13, s * 0.09, 0.045, -0.05, W);               // big bunny feet
    b.cap(0.055, 0.08, s * 0.09, 0.16, 0, FUR);
    b.cap(0.04, 0.12, s * 0.185, 0.41, -0.02, FUR, 0, 0, s * 0.25);     // arms
    b.ball(0.045, 0.045, 0.045, s * 0.21, 0.31, -0.03, W);              // paws
    b.ball(0.06, 0.045, 0.04, s * 0.04, 0.645, -0.18, W);               // muzzle
    b.ball(0.033, 0.043, 0.02, s * 0.095, 0.765, -0.19, 0x2e2230);      // eyes
    b.ball(0.012, 0.014, 0.008, s * 0.095 + 0.01, 0.782, -0.208, W);
    b.ball(0.04, 0.02, 0.01, s * 0.16, 0.67, -0.17, PINK);              // cheeks
    const e = new VB();                                               // long ears that flop as she hops
    e.ball(0.06, 0.21, 0.04, 0, 0.2, 0, FUR, 0, 0, -s * 0.12);
    e.ball(0.034, 0.15, 0.01, 0, 0.2, -0.035, PINK, 0, 0, -s * 0.12);
    wob.push(wobble(inner, e, s * 0.1, 0.86, 0.02, s));
  }
  b.ball(0.17, 0.17, 0.14, 0, 0.36, 0, FUR);                           // body
  b.ball(0.1, 0.12, 0.04, 0, 0.37, -0.115, W);                         // white tummy
  b.hiBall(0.24, 0.2, 0.2, 0, 0.72, 0, FUR);                           // head
  b.ball(0.026, 0.018, 0.015, 0, 0.68, -0.215, PINK);                  // nose
  b.cap(0.012, 0.03, -0.012, 0.62, -0.19, W, 0, 0, 0.2);               // two front teeth
  b.cap(0.012, 0.03, 0.012, 0.62, -0.19, W, 0, 0, -0.2);
  b.torus(0.055, 0.02, Math.PI * 1.25, 0.15, 0.86, -0.1, MOON, 0, 0, -0.5);   // crescent-moon hair clip
  b.ball(0.05, 0.04, 0.05, 0, 0.92, 0.0, FUR_D);                       // a little tuft
  inner.add(b.mesh());
  const t = new VB();                                                 // cotton tail
  t.ball(0.075, 0.075, 0.075, 0, 0, 0.06, W);
  wob.push(wobble(inner, t, 0, 0.26, 0.12, 1));
  return finishHero(group, inner, wob);
}

// ---------- for Hearth & Highlands ----------
const BUILDERS = {
  betty: () => buildGirl(), axolotl: buildAxolotl, catstar: buildCatstar, leafwish: buildLeafWish, tuko: buildTuko, ollie: buildOllie,
  spider: buildSpicySpider, lyla: buildLyla, carla: buildCarla, siracha: buildSiracha, ribbit: buildRibbit,
  moonbun: buildMoonbun, captain: buildCaptain, pumpking: buildPumpking,
};
// A fresh model of one character: { group, inner, tails } (see finishHero above).
// With { highland: true } they wear Highland dress in their own tartan (highland.js).
export function buildAvatar(id, opts = {}) {
  const key = BUILDERS[id] ? id : "betty";
  const m = BUILDERS[key]();
  if (opts.highland) dressHighland(m, avatarById(key), key);
  return m;
}
export { disposeHero as disposeAvatar };
