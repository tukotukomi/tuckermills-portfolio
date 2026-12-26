// "Highland dress": an outfit any Farm Hop character can wear in Hearth & Highlands, in
// the character's own tartan, woven from their two piece colours (see avatar-list.js),
// so it matches their pieces on the board. Not everyone wears the same thing: as in the
// old Highlands, there's the kilt with a plaid over the shoulder (pinned with a brooch)
// and a sporran, but also trews (tartan trousers) and the long tartan gown and robe.
// Where a character already wears clothes, those are woven in tartan instead of
// piling a kilt on top: see FITS.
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

// What each character wears, and how it fits (model units):
//   kilt: wear a kilt (top and bottom as a fraction of height, grow: extra width);
//   sash: the plaid over the shoulder, from the waist up to `neck` (the top of the
//         body, kept below the face, which on these big-headed folk starts low);
//   weave: colours of their own clothes to weave in tartan instead (dark: the shade
//          colours, woven darker so the clothes keep their shape).
const FITS = {
  betty: { kilt: false, sash: false, weave: [0x3e6fd8], dark: [0x2c56b0] }, // tartan dungarees
  axolotl: { top: 0.36, bottom: 0.17, neck: 0.46 },
  catstar: { top: 0.3, bottom: 0.135, grow: 0.74, neck: 0.5 }, // her height counts the star on her spring, her depth the star on her back: kilt as Tuko's
  leafwish: { top: 0.3, bottom: 0.12, grow: 1.05, sash: false }, // a green sash vanishes on a green leaf: the kilt alone
  tuko: { neck: 0.5 },
  ollie: { kilt: false, sash: false, weave: [0xfff1d8, 0xff7a4a, 0xffc93c, 0x5fcf8a, 0x3fb4e8, 0x9b6bff, 0xff6fa8], dark: [0xecd6b0] }, // a tartan space suit
  spider: { top: 0.34, bottom: 0.16, neck: 0.5 },
  lyla: { kilt: false, sash: false, weave: [0x5fbf5a], dark: [0x46a043] }, // a tartan onesie
  carla: { kilt: false, sash: false, weave: [0xffd84a], dark: [0xf2b52a] }, // a tartan gown
  siracha: { neck: 0.5 },
  ribbit: { neck: 0.5 },
  moonbun: { neck: 0.5 },
  captain: { kilt: false, sash: false, weave: [0x3d5f9a], dark: [0x2e4a7a] }, // tartan trews (his guitar strap crosses his chest already)
  pumpking: { kilt: false, sash: false, weave: [0x5b2a8a], dark: [0x45206a] }, // a royal tartan robe, ermine and all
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

// Weave a character's own clothes in tartan. Their models are a few big merged meshes with
// a colour per vertex, too coarse to carry a check, so the garment's triangles (those in
// the given colours) are lifted out into a mesh of their own wearing a tartan cloth,
// wrapped round the body (and down it). Shade colours keep their shading, a little darker.
const CLOTHS = new Map();
function tartanCloth(major, minor, tartan) {
  const key = major + "/" + minor;
  if (CLOTHS.has(key)) return CLOTHS.get(key);
  const N = 64, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d"), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const hex = tartan(x / N, y / N).getHex(), i = (y * N + x) * 4;
      img.data[i] = hex >> 16; img.data[i + 1] = (hex >> 8) & 255; img.data[i + 2] = hex & 255; img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshToonMaterial({ gradientMap: ramp, map: tex, vertexColors: true });
  CLOTHS.set(key, mat);
  return mat;
}
function weave(inner, cloth, light, dark) {
  const near = (c, list) => list.some((x) => Math.abs(c.r - x.r) + Math.abs(c.g - x.g) + Math.abs(c.b - x.b) < 0.004);
  const L = light.map(col), D = dark.map(col), c = new THREE.Color();
  const meshes = [];
  inner.traverse((o) => { if (o.isMesh && o.geometry.index && o.geometry.attributes.color && !o.userData.highland) meshes.push(o); });
  for (const o of meshes) {
    const geo = o.geometry, idx = geo.index, cs = geo.attributes.color, ps = geo.attributes.position, ns = geo.attributes.normal;
    const kind = new Int8Array(cs.count); // 0 not cloth, 1 cloth, 2 cloth in shade
    for (let i = 0; i < cs.count; i++) { c.fromBufferAttribute(cs, i); kind[i] = near(c, L) ? 1 : near(c, D) ? 2 : 0; }
    const keep = [], P = [], Nn = [], UV = [], C = [];
    for (let t = 0; t < idx.count; t += 3) {
      const v = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (!v.every((i) => kind[i])) { keep.push(...v); continue; }
      // Round the body for u (unwrapped across the seam at the back), up it for v.
      const us = v.map((i) => Math.atan2(ps.getZ(i), ps.getX(i)) / (Math.PI * 2));
      if (Math.max(...us) - Math.min(...us) > 0.5) for (let k = 0; k < 3; k++) if (us[k] < 0) us[k] += 1;
      v.forEach((i, k) => {
        P.push(ps.getX(i), ps.getY(i), ps.getZ(i));
        Nn.push(ns.getX(i), ns.getY(i), ns.getZ(i));
        UV.push(us[k] * 3, ps.getY(i) * 4.5);
        const sh = kind[i] === 2 ? 0.78 : 1;
        C.push(sh, sh, sh);
      });
    }
    if (!P.length) continue;
    geo.setIndex(keep);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    const m = new THREE.Mesh(g, cloth);
    m.castShadow = true;
    m.userData.highland = true;
    o.add(m);
  }
}

// ---------- the outfit ----------
export function dressHighland(model, { major, minor }, id) {
  const fit = { top: 0.38, bottom: 0.17, grow: 1, kilt: true, sash: true, neck: 0.5, weave: [], dark: [], ...(FITS[id] || {}) };
  const { H, depth, front } = measure(model.inner);
  const tartan = sett(major, minor);
  if (fit.weave.length) weave(model.inner, tartanCloth(major, minor, tartan), fit.weave, fit.dark);
  const yTop = H * fit.top, yBot = H * fit.bottom, h = yTop - yBot;
  const r = Math.max(0.1, depth(yTop - h * 0.15)) * 1.12 * fit.grow;
  const parts = new THREE.Group();
  parts.userData.highland = true;

  if (fit.kilt) {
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

  }

  // Sash: the plaid over the shoulder, from the waist on one side up across the chest to
  // the other shoulder, pinned there with a brooch. It stops at the top of the body
  // (fit.neck), clear of the face, and is sized to run just that far.
  if (fit.sash) {
    const wy = fit.waist ?? yTop, ny = fit.neck;
    const hip = new THREE.Vector2(0.12, wy), shoulder = new THREE.Vector2(-0.1, ny);
    const d = shoulder.clone().sub(hip), len = d.length() + 0.03, mid = hip.clone().add(shoulder).multiplyScalar(0.5);
    const zF = Math.min(front(mid.y), front(wy + 0.02), -0.05);
    const W = 0.052;
    const sg = new THREE.BoxGeometry(W, len, 0.014, 1, 6, 1);
    paint(sg, (v) => tartan((v.x / W) * 0.5 + 0.2, (v.y / len) * len * 7));
    const sash = new THREE.Mesh(sg, SOLID);
    sash.position.set(mid.x, mid.y, zF - 0.014);
    sash.rotation.z = Math.atan2(-d.x, d.y);
    const top = mid.clone().add(d.clone().normalize().multiplyScalar(len / 2 - 0.035));
    const brooch = new THREE.Mesh(solid(new THREE.TorusGeometry(0.022, 0.007, 6, 16), 0xd6b254), SOLID);
    brooch.position.set(top.x, top.y, zF - 0.026);
    const stone = new THREE.Mesh(solid(new THREE.SphereGeometry(0.01, 8, 6), 0x8a2f6a), SOLID);
    stone.position.copy(brooch.position).add(new THREE.Vector3(0, 0, -0.005));
    parts.add(sash, brooch, stone);
  }

  parts.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  model.inner.add(parts);
  return model;
}
