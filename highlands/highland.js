// "Highland dress": an outfit any Farm Hop character can wear in Hearth & Highlands.
// A pleated kilt, a plaid sash across the chest held by a round brooch, and a sporran
// with white tassels, all in the character's own tartan, woven from their two piece
// colours (see avatar-list.js), so the outfit matches their pieces on the board.
//
//   dressHighland(model, { major, minor }, fit?)   // model from buildAvatar; adds to model.inner
//
// The outfit is sized to each body from the model's own shape: where the hips are, how
// wide and deep, and where the chest's front is. FITS below adjusts any that need it.

import * as THREE from "three";

const INK = 0x1d1424;
const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
// Two-sided, so the inside of the kilt shows when looking up under it.
const CLOTH = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, side: THREE.DoubleSide });
const SOLID = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true });

// Per-character adjustments (in model units): kilt top and bottom as a fraction of
// height, extra radius, and whether to wear the sash (some bodies have no chest for it).
const FITS = {
  betty: {},
  axolotl: { top: 0.36, bottom: 0.17 },
  catstar: { grow: 0.72 }, // her measured width includes a full skirt of fur: rein the kilt in
  leafwish: { top: 0.3, bottom: 0.12, grow: 1.05 },
  tuko: {},
  spider: { top: 0.34, bottom: 0.16 },
  lyla: {},
  carla: { grow: 1.04 },
  siracha: {},
  ribbit: {},
  moonbun: {},
  captain: { top: 0.38, bottom: 0.19 },
  pumpking: { top: 0.34, bottom: 0.15, grow: 1.05 },
};

// ---------- a tartan from two colours ----------
const col = (hex) => new THREE.Color(hex);
function sett(major, minor) {
  const base = col(major).multiplyScalar(0.42), main = col(major), thin = col(minor), dark = col(INK), light = col(minor).lerp(col(0xffffff), 0.35);
  // Across one repeat of the pattern (0..1): ground, broad band, dark line, fine line, ground.
  const stripe = (t) => {
    t = ((t % 1) + 1) % 1;
    if (t < 0.3) return base;
    if (t < 0.5) return main;
    if (t < 0.54) return dark;
    if (t < 0.6) return base;
    if (t < 0.65) return thin;
    if (t < 0.7) return base;
    if (t < 0.72) return light;
    return base;
  };
  // Where warp and weft cross, the colours mix: that's what makes it read as plaid.
  return (u, v) => stripe(u).clone().lerp(stripe(v), 0.5);
}

function paint(geo, colorAt) {
  const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = colorAt(v);
    c[i * 3] = k.r;
    c[i * 3 + 1] = k.g;
    c[i * 3 + 2] = k.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return geo;
}
const solid = (geo, hex) => paint(geo, () => col(hex));

// ---------- reading a body's shape ----------
function measure(inner) {
  const pts = [];
  const v = new THREE.Vector3();
  inner.updateMatrixWorld(true);
  const toInner = new THREE.Matrix4().copy(inner.matrixWorld).invert();
  inner.traverse((o) => {
    if (!o.isMesh || o.userData.side !== undefined) return; // skip tails, pigtails and other wobbly bits
    const m = new THREE.Matrix4().multiplyMatrices(toInner, o.matrixWorld);
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 2) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(m).clone());
  });
  const H = Math.max(...pts.map((p) => p.y));
  // Depth of the body at a height (arms hang to the sides, so front-to-back is reliable),
  // and where its front is: characters face -z.
  const band = (y, dy = 0.035) => pts.filter((p) => Math.abs(p.y - y) < dy && Math.abs(p.x) < 0.32);
  const depth = (y) => {
    const b = band(y).map((p) => Math.abs(p.z)).sort((a, c) => a - c);
    return b.length ? b[Math.floor(b.length * 0.95)] : 0.15;
  };
  const front = (y) => {
    const b = band(y).filter((p) => Math.abs(p.x) < 0.1).map((p) => p.z);
    return b.length ? Math.min(...b) : -0.15;
  };
  return { H, depth, front };
}

// ---------- the outfit ----------
export function dressHighland(model, { major, minor }, id) {
  const fit = { top: 0.38, bottom: 0.17, grow: 1, sash: true, ...(FITS[id] || {}) };
  const { H, depth, front } = measure(model.inner);
  const tartan = sett(major, minor);
  const yTop = H * fit.top, yBot = H * fit.bottom, h = yTop - yBot;
  const r = Math.max(0.1, depth(yTop - h * 0.15)) * 1.12 * fit.grow;
  const parts = new THREE.Group();
  parts.userData.highland = true;

  // Kilt: an open, gently flared tube with knife pleats rippling round it.
  const kg = new THREE.CylinderGeometry(r, r * 1.22, h, 48, 3, true);
  const p = kg.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const a = Math.atan2(q.z, q.x), low = 0.5 - q.y / h; // pleats deepen toward the hem
    const k = 1 + 0.035 * Math.sin(a * 18) * (0.4 + low);
    p.setXYZ(i, q.x * k, q.y, q.z * k);
  }
  kg.computeVertexNormals();
  paint(kg, (v) => tartan((Math.atan2(v.z, v.x) / (Math.PI * 2)) * 7, (v.y / h) * 2.2));
  const kilt = new THREE.Mesh(kg, CLOTH);
  kilt.position.y = yBot + h / 2;
  // A belt at the waistband.
  const belt = new THREE.Mesh(solid(new THREE.TorusGeometry(r * 1.01, 0.018, 6, 40), 0x3a2418), SOLID);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = yTop - 0.005;
  const buckle = new THREE.Mesh(solid(new THREE.BoxGeometry(0.05, 0.04, 0.012), 0xd6b254), SOLID);
  buckle.position.set(0, yTop - 0.005, -r * 1.02);
  parts.add(kilt, belt, buckle);

  // Sporran: a leather pouch hanging at the front, with a pale face and three tassels.
  const spY = yTop - h * 0.42, spZ = -r * 1.18;
  const pouch = new THREE.Mesh(solid(new THREE.SphereGeometry(1, 14, 10), 0x4a2c1c), SOLID);
  pouch.scale.set(0.07, 0.075, 0.03);
  pouch.position.set(0, spY, spZ);
  const face = new THREE.Mesh(solid(new THREE.SphereGeometry(1, 14, 10), 0xf4eedf), SOLID);
  face.scale.set(0.055, 0.045, 0.012);
  face.position.set(0, spY + 0.012, spZ - 0.022);
  parts.add(pouch, face);
  for (const dx of [-0.028, 0, 0.028]) {
    const tassel = new THREE.Mesh(solid(new THREE.CapsuleGeometry(0.009, 0.035, 2, 6), INK), SOLID);
    tassel.position.set(dx, spY - 0.045, spZ - 0.03);
    parts.add(tassel);
  }

  // Sash: a band of tartan over the right shoulder to the left hip, across the chest's front.
  if (fit.sash) {
    const yC = Math.min(H * 0.62, yTop + h * 0.9), zF = front(yC);
    if (zF < -0.05) {
      const len = Math.max(0.22, (yC - yTop) * 1.9);
      const sg = new THREE.BoxGeometry(0.075, len, 0.016, 1, 6, 1);
      paint(sg, (v) => tartan((v.x / 0.075) * 0.6 + 0.2, (v.y / len) * 2.5));
      const sash = new THREE.Mesh(sg, SOLID);
      sash.position.set(0, (yC + yTop) / 2 + h * 0.15, zF - 0.012);
      sash.rotation.z = 0.62;
      const brooch = new THREE.Mesh(solid(new THREE.TorusGeometry(0.03, 0.009, 6, 16), 0xd6b254), SOLID);
      brooch.position.set(-len * 0.24, (yC + yTop) / 2 + h * 0.15 + len * 0.36, zF - 0.024);
      const stone = new THREE.Mesh(solid(new THREE.SphereGeometry(0.014, 8, 6), 0x8a2f6a), SOLID);
      stone.position.copy(brooch.position).add(new THREE.Vector3(0, 0, -0.006));
      parts.add(sash, brooch, stone);
    }
  }

  parts.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  model.inner.add(parts);
  return model;
}
