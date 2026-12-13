// FitMon pixel hoppers: Betty Lou's Farm Hop cast, redrawn as little pixel sprites in
// Fantasy Radio Companion's style (chunky chibi, plum ink outline on every part).
// No image files: each frame is drawn from layers of pixels, so the arms and legs can
// move for any exercise. Colours come from the Farm Hop models (farmhop/game.js).
//
//   drawHopper(id, pose, face) -> Uint8ClampedArray RGBA, SW x SH
//   pose(move, t) -> joint angles for a rep phase t in [0, 1)
//   moveFor(exerciseName) -> which move a name gets

export const SW = 40, SH = 46;
const INK = '#2e2230';
const RAINBOW = ['#ff4b4b', '#ff9a2e', '#ffd93b', '#5fd35f', '#46a6ff', '#9b6bff'];

// ---------- pixel layers ----------
const layer = () => new Array(SW * SH).fill(null);
function P(l, x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= SW || y >= SH || !c) return;
  l[y * SW + x] = typeof c === 'function' ? c(x, y) : c;
}
function E(l, cx, cy, rx, ry, c) {                 // filled ellipse
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / (rx + 0.5), dy = (y - cy) / (ry + 0.5);
      if (dx * dx + dy * dy <= 1) P(l, x, y, c);
    }
}
function R(l, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(l, x + i, y + j, c); }
function Ln(l, x0, y0, x1, y1, w, c) {             // thick line: a w x w block along the way
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  const o = (w - 1) / 2;
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
    R(l, Math.round(x - o), Math.round(y - o), w, w, c);
  }
}
const TRI = (l, x, y, w, h, c, dir = 1) => { for (let j = 0; j < h; j++) { const half = Math.round((w / 2) * (j + 1) / h); R(l, x - half + (dir < 0 ? 0 : 0), y + (dir > 0 ? j : -j), half * 2 || 1, 1, c); } };
function outline(l) {
  const o = l.slice();
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    if (l[y * SW + x]) continue;
    if ((x > 0 && l[y * SW + x - 1]) || (x < SW - 1 && l[y * SW + x + 1]) || (y > 0 && l[(y - 1) * SW + x]) || (y < SH - 1 && l[(y + 1) * SW + x])) o[y * SW + x] = INK;
  }
  return o;
}

// ---------- the rig (pixel coordinates) ----------
const HEAD = [20, 19], BODY = [20, 32], SHOULDER = [[14, 29], [26, 29]], HIP = [[17, 36], [23, 36]];
const UPPER = 4, FORE = 4, THIGH = 3, SHIN = 3;
const rad = d => d * Math.PI / 180;
// Angle 0 hangs straight down; + swings outward, away from the body (mirrored on the right side).
const dirOf = (side, a) => [side * Math.sin(rad(a)), Math.cos(rad(a))];

// Default face: two eyes, cheeks, a mouth; d = how the set felt (1 easy .. 5 fail).
function face(l, hx, hy, d, o = {}) {
  const ey = hy + (o.ey ?? 1), ex = o.ex ?? 4, eye = o.eye || '#222';
  const my = hy + (o.my ?? 5), mouth = o.mouth || '#c2475f';
  if (!o.noEyes) {
    if (d === 5) for (const s of [-1, 1]) { const x = hx + s * ex; P(l, x - 1, ey - 1, eye); P(l, x + 1, ey - 1, eye); P(l, x, ey, eye); P(l, x - 1, ey + 1, eye); P(l, x + 1, ey + 1, eye); }
    else if (d === 4) for (const s of [-1, 1]) { const x = hx + s * ex; P(l, x - s, ey - 1, eye); P(l, x, ey, eye); P(l, x - s, ey + 1, eye); }
    else for (const s of [-1, 1]) { const x = hx + s * ex; R(l, x, ey - 1, 1, 2, eye); if (o.glint !== false) P(l, x + (s > 0 ? 0 : 0), ey - 1, o.eyeHi || eye); }
  }
  if (o.cheek !== false) for (const s of [-1, 1]) R(l, hx + s * (ex + 2) - (s < 0 ? 1 : 0), ey + 2, 2, 1, o.cheek || '#ff9eb5');
  if (o.noMouth) return;
  if (d === 5) R(l, hx - 1, my, 2, 2, '#3a1020');
  else if (d === 4) { for (let i = -2; i <= 2; i++) P(l, hx + i, my + (i % 2 ? 0 : 1), mouth); }
  else if (d === 3) R(l, hx - 1, my, 3, 1, mouth);
  else { P(l, hx - 2, my - 1, mouth); R(l, hx - 1, my, 3, 1, mouth); P(l, hx + 2, my - 1, mouth); if (d === 1) R(l, hx - 1, my + 1, 3, 1, '#ff7fb8'); }
}
function sweat(l, hx, hy, d) {
  if (d < 4) return;
  const drop = (x, y) => { P(l, x, y, '#cfeaff'); R(l, x - 1, y + 1, 3, 2, '#7fc6ff'); };
  drop(hx + 9, hy - 5);
  if (d === 5) drop(hx - 10, hy - 3);
}
const rainbowX = (x0, w) => x => RAINBOW[Math.max(0, Math.min(5, Math.floor((x - x0) / w * 6)))];

// ---------- the cast ----------
// legs/foot/arm/hand colours, plus draw functions for what sits behind, the body and the head.
const C = {
  betty: {
    name: 'Betty Lou', leg: '#3e6fd8', foot: '#ff5fa2', arm: '#ffd3b4', hand: '#ffd3b4', sleeve: '#ff8fc8',
    back(l, hx, hy) {                                // rainbow pigtails, high on the head
      for (const s of [-1, 1]) {
        P(l, hx + s * 7, hy - 6, '#ff5fa2');
        [[9, -7, 1.5], [12, -7, 1.5], [14, -5, 1.4], [15, -2, 1.3], [15, 1, 1.2], [14, 4, 1]].forEach(([x, y, r], i) => E(l, hx + s * x, hy + y, r, r, RAINBOW[i]));
      }
    },
    body(l, bx, by) {
      E(l, bx, by, 6, 5, (x, y) => (y >= by - 1 ? '#3e6fd8' : '#ff8fc8'));
      R(l, bx - 3, by - 4, 7, 3, '#3e6fd8');           // bib
      P(l, bx - 3, by - 4, '#ffd23f'); P(l, bx + 3, by - 4, '#ffd23f');
      R(l, bx - 1, by - 3, 3, 1, '#2c56b0');
    },
    head(l, hx, hy, d) {
      E(l, hx, hy, 8, 7, '#ffd3b4');
      E(l, hx, hy - 4, 8.4, 4, rainbowX(hx - 9, 18));  // rainbow hair
      for (const x of [-6, -3, 0, 3, 6]) P(l, hx + x, hy, rainbowX(hx - 9, 18));   // fringe
      for (const s of [-1, 1]) R(l, hx + s * 8 - (s < 0 ? 0 : 0), hy - 1, 1, 5, rainbowX(hx - 9, 18));   // side hair
      face(l, hx, hy, d, { ey: 2, my: 5 });
    },
  },
  axolotl: {
    name: 'Axolotl Princess', leg: '#ffb3d1', foot: '#ff8fbf', arm: '#ffb3d1', hand: '#ff8fbf',
    back(l, hx, hy) {                                // three frilly gill fronds a side
      for (const s of [-1, 1]) for (const [dx, dy] of [[3, -6], [5, -2], [4, 2]]) { Ln(l, hx + s * 9, hy, hx + s * (9 + dx), hy + dy, 1, '#ff4f9a'); E(l, hx + s * (9 + dx), hy + dy, 1, 1, '#ff8cc0'); }
      E(l, BODY[0] + 6, BODY[1] + 3, 2, 1.5, '#ffb3d1');   // tail
    },
    body(l, bx, by) { E(l, bx, by, 6, 5, '#ffb3d1'); E(l, bx, by + 1, 3, 3, '#ffe0ec'); },
    head(l, hx, hy, d) {
      E(l, hx, hy + 1, 10, 6, '#ffb3d1');
      R(l, hx - 3, hy - 6, 7, 1, '#ffd23f'); for (const x of [-3, 0, 3]) P(l, hx + x, hy - 7, '#ffd23f'); P(l, hx, hy - 8, '#ffd23f'); P(l, hx, hy - 6, '#46a6ff');
      face(l, hx, hy, d, { ex: 6, ey: 1, my: 5, cheek: '#ff7aa8' });
    },
  },
  catstar: {
    name: 'Catstar', leg: '#262630', foot: '#ffffff', arm: '#262630', hand: '#ffffff',
    back(l, hx, hy) {
      const sx = BODY[0], sy = BODY[1];
      for (const s of [-1, 1]) { Ln(l, sx + s * 6, sy - 4, sx + s * 8, sy, 2, '#ffcf2a'); }   // star backpack points
      Ln(l, sx + 6, sy + 3, sx + 9, sy - 4, 2, '#262630'); P(l, sx + 9, sy - 5, '#fff'); P(l, sx + 10, sy - 5, '#fff');  // tail, white tip
      Ln(l, hx, hy - 7, hx, hy - 11, 1, '#cfd6e0');     // spring
      for (let y = -11; y >= -12; y--) R(l, hx - 1, hy + y, 3, 1, '#cfd6e0');
      E(l, hx, hy - 15, 2.6, 2.6, '#ffcf2a'); P(l, hx, hy - 19, '#ffcf2a'); P(l, hx - 4, hy - 16, '#ffcf2a'); P(l, hx + 4, hy - 16, '#ffcf2a');
      P(l, hx - 1, hy - 15, INK); P(l, hx + 1, hy - 15, INK);
    },
    body(l, bx, by) { E(l, bx, by, 6, 5, '#262630'); E(l, bx, by, 3, 3, '#fff'); for (const s of [-1, 1]) Ln(l, bx + s * 3, by - 4, bx + s * 3, by - 1, 1, '#e2412f'); },
    head(l, hx, hy, d) {
      for (const s of [-1, 1]) { TRI(l, hx + s * 5, hy - 10, 6, 5, '#262630'); P(l, hx + s * 5, hy - 7, '#ff8fb0'); }
      E(l, hx, hy, 8, 7, '#262630');
      E(l, hx, hy - 6, 5, 2, '#8a5cff');                // little cap
      R(l, hx - 1, hy - 3, 2, 3, '#fff');               // blaze
      E(l, hx, hy + 4, 3, 2, '#fff');                   // muzzle
      P(l, hx, hy + 2, '#ff8fb0');
      face(l, hx, hy, d, { ex: 4, ey: 1, my: 5, eye: '#9ee34a', cheek: false, mouth: '#c2475f' });
      if (d < 4) for (const s of [-1, 1]) P(l, hx + s * 4, hy, '#111');
      for (const s of [-1, 1]) { R(l, hx + s * 6 - (s < 0 ? 2 : 0), hy + 3, 3, 1, '#fff'); }   // whiskers
    },
  },
  leafwish: {
    name: 'LeafWish', leg: '#6b4a2a', foot: '#6b4a2a', arm: '#6b4a2a', hand: '#6b4a2a', thin: true,
    back(l, hx, hy) { Ln(l, hx, hy - 13, hx, hy - 16, 1, '#4c7a2a'); P(l, hx + 1, hy - 17, '#4c7a2a'); P(l, hx + 2, hy - 16, '#4c7a2a'); },
    body() {},
    head(l, hx, hy, d) {                             // the whole leaf: pointed tip, round bottom
      const top = hy - 13, bot = BODY[1] + 5;
      for (let y = top; y <= bot; y++) {
        const t = (y - top) / (bot - top), w = Math.round(Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.95) * 9 + (t > 0.8 ? -((t - 0.8) * 25) : 0));
        R(l, hx - w, y, w * 2 + 1, 1, t < 0.5 ? '#7ad653' : '#5fbd45');
      }
      Ln(l, hx, top + 2, hx, bot - 2, 1, '#c4f59a');
      for (const s of [-1, 1]) for (const y of [hy - 6, BODY[1]]) Ln(l, hx, y + 2, hx + s * 4, y - 1, 1, '#c4f59a');
      face(l, hx, hy + 1, d, { ex: 3, ey: 1, my: 4 });
    },
    front(l, P2) { const [x, y] = P2.handR; Ln(l, x, y, x + 1, y - 8, 1, '#b48cff'); E(l, x + 1, y - 10, 2, 2, (px, py) => RAINBOW[(px + py) % 6]); },
  },
  tuko: {
    name: 'Tuko', leg: '#ff8a2a', foot: '#2e2230', arm: '#ff8a2a', hand: '#2e2230',
    back(l, hx, hy) {
      const sx = BODY[0] + 6, sy = BODY[1] + 2;
      E(l, sx + 2, sy - 1, 2.5, 3, '#e0661a'); E(l, sx + 4, sy - 5, 2.5, 2.5, '#e0661a'); E(l, sx + 4, sy - 8, 2, 2, '#fff4e6');
    },
    body(l, bx, by) { E(l, bx, by, 6, 5, '#ff8a2a'); E(l, bx, by, 3, 3, '#fff4e6'); },
    head(l, hx, hy, d) {
      for (const s of [-1, 1]) { TRI(l, hx + s * 6, hy - 13, 7, 7, '#ff8a2a'); R(l, hx + s * 6 - 1, hy - 13, 2, 2, '#2e2230'); P(l, hx + s * 6, hy - 9, '#fff4e6'); }
      E(l, hx, hy, 8, 7, '#ff8a2a');
      E(l, hx, hy - 5, 7.5, 3, '#3f8fe0'); R(l, hx - 3, hy - 3, 7, 1, '#2c6fc0'); P(l, hx, hy - 8, '#2c6fc0');   // cap, worn backwards
      for (const s of [-1, 1]) E(l, hx + s * 4, hy + 4, 2.5, 2, '#fff4e6');
      E(l, hx, hy + 3, 2, 2, '#fff4e6'); R(l, hx - 1, hy + 2, 2, 1, '#2e2230');
      face(l, hx, hy, d, { ex: 4, ey: 0, my: 5, cheek: false });
    },
  },
  spider: {
    name: 'Spicy Spider', leg: '#3d2f52', foot: '#5a4774', arm: '#3d2f52', hand: '#5a4774', sleeve: '#f6f2ff',
    back(l, hx, hy, pz) {                            // four more legs, waving
      const w = Math.round(Math.sin((pz || 0) * Math.PI * 2) * 1.5);
      for (const s of [-1, 1]) for (const dy of [-1, 3]) { const x0 = BODY[0] + s * 5, y0 = BODY[1] + dy; Ln(l, x0, y0, x0 + s * 5, y0 - 3 + w * s, 1, '#3d2f52'); Ln(l, x0 + s * 5, y0 - 3 + w * s, x0 + s * 8, y0 + 2, 1, '#3d2f52'); }
    },
    body(l, bx, by) {
      E(l, bx, by, 6, 5, '#f6f2ff');
      const heart = (x, y) => { P(l, x - 1, y, '#3f7fe0'); P(l, x + 1, y, '#3f7fe0'); R(l, x - 1, y + 1, 3, 1, '#3f7fe0'); P(l, x, y + 2, '#3f7fe0'); };
      heart(bx, by - 3); heart(bx - 3, by + 1); heart(bx + 3, by + 1);
    },
    head(l, hx, hy, d) {
      E(l, hx, hy, 8, 7, '#3d2f52');
      R(l, hx - 4, hy - 8, 9, 2, '#ffd23f'); for (const x of [-4, -2, 0, 2, 4]) P(l, hx + x, hy - 9, '#ffd23f'); P(l, hx, hy - 7, '#ff5f9e');
      for (const s of [-1, 1]) { P(l, hx + s * 2, hy - 3, '#ff5f9e'); P(l, hx + s * 5, hy - 2, '#ff5f9e'); }
      if (d < 4) for (const s of [-1, 1]) { E(l, hx + s * 3, hy + 1, 1.5, 1.6, '#fff'); R(l, hx + s * 3, hy + 1, 1, 2, '#1a1020'); }
      face(l, hx, hy, d, { ex: 3, ey: 1, my: 5, mouth: '#ff7fb8', noEyes: d < 4, cheek: '#ff9ec4' });
      P(l, hx - 1, hy + 6, '#fff'); P(l, hx + 1, hy + 6, '#fff');
    },
  },
  lyla: {
    name: 'Lyla', leg: '#5fbf5a', foot: '#46a043', arm: '#5fbf5a', hand: '#a9a9b6',
    back(l) { E(l, BODY[0] + 6, BODY[1] + 2, 1.5, 1.5, '#5fbf5a'); },
    body(l, bx, by) { E(l, bx, by, 6.5, 5, '#5fbf5a'); R(l, bx - 2, by - 4, 5, 2, '#f6f4f2'); for (const y of [0, 2]) P(l, bx, by + y, '#f6f4f2'); },
    head(l, hx, hy, d) {
      R(l, hx - 9, hy - 6, 19, 13, '#a9a9b6'); for (const [x, y] of [[-9, -6], [9, -6], [-9, 6], [9, 6]]) P(l, hx + x, hy + y, null);
      for (const s of [-1, 1]) R(l, hx + s * 8 - (s < 0 ? 1 : 1), hy - 5, 3, 3, '#80808f');   // folded ears
      R(l, hx - 1, hy - 4, 2, 5, '#f6f4f2');            // blaze
      R(l, hx - 5, hy + 2, 11, 5, '#f6f4f2');           // square muzzle
      R(l, hx - 1, hy + 2, 3, 2, '#2e2230');            // big nose
      R(l, hx - 4, hy - 9, 9, 2, '#4cc35a'); for (const x of [-4, -2, 0, 2, 4]) P(l, hx + x, hy - 10, '#4cc35a'); P(l, hx, hy - 8, '#ffd23f');
      face(l, hx, hy, d, { ex: 5, ey: 0, my: 6, cheek: false });
      if (d < 4) for (const s of [-1, 1]) R(l, hx + s * 5 - 1, hy - 2, 3, 1, '#80808f');   // a frowny brow
    },
  },
  carla: {
    name: 'Carla', leg: '#a8754a', foot: '#ffc61a', arm: '#a8754a', hand: '#86593a', sleeve: '#ffd84a',
    back() {},
    body(l, bx, by) {
      E(l, bx, by - 1, 6, 4, '#ffd84a');
      for (let y = 0; y < 5; y++) R(l, bx - 6 - Math.floor(y / 2), by + 1 + y, 13 + Math.floor(y / 2) * 2, 1, y === 4 ? '#f2b52a' : '#ffd84a');   // skirt
      R(l, bx - 5, by + 1, 11, 1, '#f2b52a');
      R(l, bx - 1, by - 3, 3, 1, '#ff7fb8');           // bow
    },
    head(l, hx, hy, d) {
      for (const s of [-1, 1]) E(l, hx + s * 6, hy - 6, 1.5, 1.5, '#86593a');
      E(l, hx, hy, 8, 7, '#a8754a');
      E(l, hx, hy + 3, 5, 3.5, '#a8754a'); R(l, hx - 3, hy + 1, 7, 2, '#9a6a42');   // the big blunt snout
      P(l, hx - 1, hy + 1, INK); P(l, hx + 1, hy + 1, INK);
      for (const x of [-2, 0, 2]) P(l, hx + x, hy - 8, '#ffcf2a'); R(l, hx - 3, hy - 7, 7, 1, '#ffcf2a'); P(l, hx, hy - 9, '#ff7fb8');
      if (d < 4) for (const s of [-1, 1]) R(l, hx + s * 4 - 1, hy - 2, 3, 1, INK);   // calm, half-closed eyes
      face(l, hx, hy, d, { ex: 4, ey: -2, my: 5, noEyes: d < 4, cheek: '#ff9ec4' });
    },
  },
  siracha: {
    name: 'Sir Racha', leg: '#ffc21a', foot: '#ffc21a', arm: '#24222c', hand: '#ffffff', cuff: '#e53935', thinLegs: true,
    back(l) { P(l, BODY[0] + 7, BODY[1] - 1, '#fff'); P(l, BODY[0] + 8, BODY[1] - 2, '#fff'); },
    body(l, bx, by) { E(l, bx, by, 6, 5, '#24222c'); R(l, bx - 2, by + 2, 5, 2, '#3a3846'); R(l, bx - 4, by - 5, 9, 1, '#e53935'); P(l, bx - 1, by - 3, '#fff'); P(l, bx + 1, by - 3, '#fff'); },
    head(l, hx, hy, d) {
      E(l, hx, hy, 7.5, 7, '#ffffff');
      E(l, hx, hy - 5, 8, 3.5, '#24222c'); R(l, hx - 8, hy - 3, 17, 2, '#3a3846');   // beanie
      R(l, hx - 6, hy, 13, 2, '#24222c'); P(l, hx - 5, hy, '#8a8aa0'); P(l, hx + 2, hy, '#8a8aa0');   // shades
      E(l, hx, hy + 4, 4.5, 1.6, '#ffc21a'); R(l, hx - 3, hy + 5, 7, 1, '#f2a20a');   // wide bill
      if (d === 5) R(l, hx - 1, hy + 5, 3, 2, '#3a1020');
      if (d >= 4) sweat(l, hx, hy, d);
    },
    noFaceSweat: true,
  },
  ribbit: {
    name: 'DJ Ribbit', leg: '#6fd24a', foot: '#4fae36', arm: '#6fd24a', hand: '#4fae36',
    back(l, hx, hy, pz) { const b = Math.round(Math.sin((pz || 0) * Math.PI * 2)); Ln(l, hx + 12, hy - 9 + b, hx + 12, hy - 13 + b, 1, INK); R(l, hx + 10, hy - 9 + b, 2, 2, INK); P(l, hx + 13, hy - 13 + b, INK); },
    body(l, bx, by) { E(l, bx, by, 6, 5, '#6fd24a'); E(l, bx, by + 1, 3.5, 3.5, '#e9f7b0'); },
    head(l, hx, hy, d) {
      E(l, hx, hy + 1, 9, 6, '#6fd24a');
      Ln(l, hx - 10, hy, hx - 7, hy - 8, 2, '#5a3cc0'); Ln(l, hx + 10, hy, hx + 7, hy - 8, 2, '#5a3cc0'); Ln(l, hx - 7, hy - 8, hx + 7, hy - 8, 2, '#5a3cc0');   // headband
      for (const s of [-1, 1]) { E(l, hx + s * 4, hy - 5, 3, 3, '#6fd24a'); E(l, hx + s * 4, hy - 5, 2, 2, '#fff'); }   // eyes up on top
      for (const s of [-1, 1]) { E(l, hx + s * 10, hy + 1, 2, 3, '#8a5cff'); R(l, hx + s * 10 - (s > 0 ? 0 : 0), hy, 1, 3, '#ff7fb8'); }   // headphone cups
      if (d < 4) for (const s of [-1, 1]) R(l, hx + s * 4, hy - 6, 1, 2, INK);
      face(l, hx, hy - 6, d, { ex: 4, ey: 1, my: 11, noEyes: d < 4, cheek: false });
      for (const s of [-1, 1]) R(l, hx + s * 6 - (s < 0 ? 1 : 0), hy + 3, 2, 1, '#ff9eb5');
      if (d < 3) R(l, hx - 3, hy + 4, 7, 1, '#c2475f');   // a big wide grin
    },
  },
  moonbun: {
    name: 'Moonbun', leg: '#cdb8ff', foot: '#fff8ff', arm: '#cdb8ff', hand: '#fff8ff',
    back(l, hx, hy) {
      for (const s of [-1, 1]) { E(l, hx + s * 3, hy - 12, 2.2, 6, '#cdb8ff'); R(l, hx + s * 3, hy - 15, 1, 7, '#ff9ec4'); }
      E(l, BODY[0] + 6, BODY[1] + 2, 2, 2, '#fff8ff');
    },
    body(l, bx, by) { E(l, bx, by, 6, 5, '#cdb8ff'); E(l, bx, by, 3, 3, '#fff8ff'); },
    head(l, hx, hy, d) {
      E(l, hx, hy, 8, 7, '#cdb8ff');
      E(l, hx, hy - 7, 2, 1.5, '#a98be8');
      for (const s of [-1, 1]) E(l, hx + s * 2, hy + 4, 2, 1.6, '#fff8ff');
      P(l, hx, hy + 2, '#ff9ec4');
      P(l, hx + 5, hy - 6, '#ffd23f'); P(l, hx + 6, hy - 5, '#ffd23f'); P(l, hx + 6, hy - 4, '#ffd23f'); P(l, hx + 5, hy - 3, '#ffd23f');   // crescent clip
      face(l, hx, hy, d, { ex: 4, ey: 0, my: 6, cheek: '#ff9ec4' });
    },
  },
  captain: {
    name: 'Captain Awesome', leg: '#3d5f9a', foot: '#6b4226', arm: '#f5caa8', hand: '#f5caa8', sleeve: '#2a2a30',
    back(l) { Ln(l, BODY[0] - 9, BODY[1] + 4, BODY[0] + 4, BODY[1] - 12, 2, '#6b4226'); E(l, BODY[0] - 8, BODY[1] + 3, 3.5, 3, '#d9984e'); },   // guitar on his back
    body(l, bx, by) { E(l, bx, by - 1, 7, 4, '#2a2a30'); E(l, bx, by + 2, 6.5, 3, '#3d5f9a'); R(l, bx - 6, by + 1, 13, 1, '#5a3a24'); P(l, bx, by + 1, '#d8b04a'); },
    head(l, hx, hy, d) {
      E(l, hx, hy, 8, 7, '#f5caa8');
      for (const s of [-1, 1]) E(l, hx + s * 7, hy + 1, 1.5, 3, '#f6f4ef');   // white hair at the sides
      E(l, hx, hy + 4, 6, 3.5, '#f6f4ef');              // big white beard
      R(l, hx - 3, hy + 3, 7, 1, '#e4e0d8');
      E(l, hx, hy - 5, 8.4, 3.2, '#2f4566'); R(l, hx - 6, hy - 3, 13, 1, '#22344f');   // cap and bill
      R(l, hx - 1, hy - 6, 3, 2, '#f4ead8'); P(l, hx, hy - 5, '#3a7fc0');
      for (const s of [-1, 1]) R(l, hx + s * 3 - 1, hy - 1, 3, 1, '#f6f4ef');   // bushy brows
      face(l, hx, hy, d, { ex: 3, ey: 1, my: 5, cheek: '#ff9e9e', mouth: '#8a3a3a' });
      P(l, hx, hy + 2, '#eeac8c');
    },
  },
  pumpking: {
    name: 'Pumpking', leg: '#4f8a2f', foot: '#2e2633', arm: '#4f8a2f', hand: '#6fb84a', thin: true,
    back(l) { R(l, BODY[0] - 7, BODY[1] - 5, 15, 11, '#a3122e'); },   // red cape
    body(l, bx, by) {
      for (let y = -5; y <= 5; y++) R(l, bx - 4 - Math.floor((y + 5) / 3), by + y, 9 + Math.floor((y + 5) / 3) * 2, 1, '#5b2a8a');   // robe
      R(l, bx - 1, by - 4, 2, 9, '#45206a');
      R(l, bx - 4, by - 5, 9, 1, '#f6f2ea'); R(l, bx - 7, by + 5, 15, 1, '#f6f2ea');   // ermine
    },
    head(l, hx, hy, d) {
      E(l, hx, hy, 9, 7, (x) => ((x - hx + 40) % 4 < 2 ? '#ff8a1a' : '#e0670c'));   // ribbed pumpkin
      R(l, hx - 3, hy - 9, 7, 2, '#ffcf3a'); for (const x of [-3, 0, 3]) P(l, hx + x, hy - 10, '#ffcf3a'); P(l, hx - 1, hy - 8, '#d8233a'); P(l, hx + 1, hy - 8, '#3a7fe0');
      const G = '#ffd25a';                            // the carved face, lit from inside
      for (const s of [-1, 1]) { R(l, hx + s * 4 - 1, hy - 1, 3, 1, G); P(l, hx + s * 4, hy, G); }
      if (d >= 4) for (const s of [-1, 1]) P(l, hx + s * 4, hy - 1, '#2a1838');
      P(l, hx, hy + 2, G);
      R(l, hx - 4, hy + 4, 9, 2, G); for (const x of [-3, 0, 3]) P(l, hx + x, hy + (d >= 4 ? 5 : 4), '#e0670c');
    },
    front(l, P2) { const [x, y] = P2.handR; Ln(l, x, y, x, y - 8, 1, '#ffcf3a'); E(l, x, y - 10, 1.6, 1.4, '#ff8a1a'); },
    noFaceSweat: false,
  },
};
export const HOPPERS = Object.entries(C).map(([id, c]) => ({ id, name: c.name }));
export const hopperName = id => (C[id] || C.betty).name;

// ---------- moves ----------
export function moveFor(name) {
  const n = (name || '').toLowerCase();
  const RULES = [
    [/pull ?up|chin|pulldown|lat /, 'pulldown'], [/shoulder press|overhead|military/, 'overhead'],
    [/tricep|dip/, 'triceps'], [/curl(?!.*leg)/, 'curl'], [/leg curl|hamstring/, 'legcurl'], [/lateral|rear delt|raise/, 'raise'],
    [/fly|pec/, 'fly'], [/rowing|rower|erg/, 'rowing'], [/row|back ext/, 'row'],
    [/press|push/, 'press'], [/crunch|sit ?up|\bab/, 'crunch'], [/rotary|torso|twist|oblique/, 'twist'],
    [/leg ext|kickback|kick/, 'kick'], [/calf/, 'calf'], [/abduct|adduct|hip/, 'abduct'],
    [/squat|leg press|lunge|smith/, 'squat'],
    [/bike|cycle|spin/, 'bike'],
    [/tread|run|jog|walk|ellip|stair|cardio/, 'run'],
  ];
  for (const [re, m] of RULES) if (re.test(n)) return m;
  return 'flex';
}
const ease = t => (1 - Math.cos(t * Math.PI * 2)) / 2;   // 0 -> 1 -> 0 over a rep
export const PERIOD = { run: 640, bike: 900, idle: 2400, cheer: 900 };   // ms per loop; everything else 1600
export function pose(move, t) {
  const s = ease(t), alt = Math.sin(t * Math.PI * 2), bob = Math.sin(t * Math.PI * 4);
  const P = { sh: [14, 14], el: [6, 6], hip: [0, 0], kn: [0, 0], y: 0, head: 0, lean: 0, db: false, bar: false };
  const set = o => Object.assign(P, o);
  switch (move) {
    case 'curl': set({ sh: [8, 8], el: [-10 - 140 * s, -10 - 140 * s], db: true }); break;   // forearms come up in front, toward the shoulders
    case 'raise': set({ sh: [12 + 78 * s, 12 + 78 * s], el: [6, 6], db: true }); break;
    case 'overhead': set({ sh: [95 + 70 * s, 95 + 70 * s], el: [85 - 75 * s, 85 - 75 * s], db: true, y: -s }); break;
    case 'press': set({ sh: [55 - 25 * s, 55 - 25 * s], el: [-95 - 45 * s, -95 - 45 * s], db: true }); break;   // elbows out, hands push in front of the chest
    case 'fly': set({ sh: [95 - 20 * s, 95 - 20 * s], el: [-10 - 100 * s, -10 - 100 * s] }); break;   // arms open wide, then hug in front
    case 'pulldown': set({ sh: [170 - 70 * s, 170 - 70 * s], el: [5 + 95 * s, 5 + 95 * s], bar: true, y: -s }); break;
    case 'row': set({ sh: [40 - 25 * s, 40 - 25 * s], el: [-30 - 100 * s, -30 - 100 * s], head: s }); break;
    case 'triceps': set({ sh: [8, 8], el: [-115 + 110 * s, -115 + 110 * s] }); break;   // a pushdown: elbows by the sides, hands press down
    case 'crunch': set({ sh: [30, 30], el: [-115, -115], head: 3 * s, y: 2 * s }); break;
    case 'twist': set({ sh: [45, 45], el: [-120, -120], lean: 2 * alt }); break;
    case 'squat': set({ sh: [35, 35], el: [-125, -125], y: 4 * s, hip: [40 * s, 40 * s], kn: [-75 * s, -75 * s] }); break;
    case 'kick': { const a = Math.max(0, alt), b = Math.max(0, -alt); set({ kn: [100 * a, 100 * b], hip: [10 * a, 10 * b], sh: [25, 25], el: [-60, -60], y: 1 }); } break;
    case 'legcurl': { const a = Math.max(0, alt), b = Math.max(0, -alt); set({ kn: [-90 * a, -90 * b], sh: [25, 25], el: [-60, -60] }); } break;
    case 'calf': set({ y: -3 * s, sh: [20, 20], el: [-30, -30] }); break;
    case 'abduct': set({ hip: [5 + 38 * s, 5 + 38 * s], kn: [-8 * s, -8 * s], sh: [25, 25], el: [-60, -60] }); break;
    case 'run': {   // jogging toward you: knees take turns coming up, bent arms pump opposite, a bounce each stride
      const L = Math.max(0, alt), R = Math.max(0, -alt);
      set({ lift: [4 * L, 4 * R], hip: [4, 4], kn: [0, 0],
        sh: [12 + 26 * R, 12 + 26 * L], el: [-75 - 55 * R, -75 - 55 * L],
        y: -Math.round(Math.abs(alt) * 1.4) });
    } break;
    case 'bike': {   // seated, hands on the bars, feet going round
      const c = Math.cos(t * Math.PI * 2);
      set({ lift: [2 + 2 * c, 2 - 2 * c], hip: [6, 6], kn: [0, 0], sh: [28, 28], el: [-95, -95], y: 1 });
    } break;
    case 'rowing': set({ sh: [15 + 40 * s, 15 + 40 * s], el: [-15 - 100 * s, -15 - 100 * s], y: 4 * (1 - s), hip: [35 * (1 - s), 35 * (1 - s)], kn: [-60 * (1 - s), -60 * (1 - s)] }); break;
    case 'flex': set({ sh: [95, 95], el: [85 + 40 * s, 85 + 40 * s], y: -s }); break;
    case 'cheer': set({ sh: [150 + 20 * s, 150 + 20 * s], el: [0, 0], y: -4 * s }); break;
    default: set({ sh: [14 + 4 * alt, 14 - 4 * alt], el: [6, 6], y: Math.round(bob * 0.6) });
  }
  return P;
}

// ---------- drawing ----------
const RGBA = new Map();
function rgba(c) {
  if (!RGBA.has(c)) {
    let h = c.slice(1);
    if (h.length === 3) h = h.replace(/./g, ch => ch + ch);
    const n = parseInt(h, 16);
    RGBA.set(c, [n >> 16, (n >> 8) & 255, n & 255]);
  }
  return RGBA.get(c);
}
export function drawHopper(id, P, d = 0, t = 0) {
  const c = C[id] || C.betty;
  const oy = Math.round(P.y), lx = Math.round(P.lean || 0);
  const hx = HEAD[0] + lx, hy = HEAD[1] + oy + Math.round(P.head || 0);
  const bx = BODY[0] + Math.round(lx / 2), by = BODY[1] + oy;
  const back = layer(), legs = layer(), body = layer(), head = layer(), arms = layer(), front = layer();
  c.back?.(back, hx, hy, t);
  // legs: from the hips, which ride with the body
  for (const [i, side] of [[0, -1], [1, 1]]) {
    const [x0, y0] = [HIP[i][0] + Math.round(lx / 2), HIP[i][1] + oy];
    const d1 = dirOf(side, P.hip[i]), d2 = dirOf(side, P.hip[i] + P.kn[i]);
    let kx = x0 + d1[0] * THIGH, ky = y0 + d1[1] * THIGH, fx = kx + d2[0] * SHIN, fy = ky + d2[1] * SHIN;
    const lift = P.lift?.[i] || 0;   // a knee coming up toward the camera: foot rises, knee rises and bows out a little
    if (lift) { fy -= lift; ky -= lift * 0.6; kx += side * lift * 0.35; fx += side * lift * 0.15; }
    if (fy > 42) { const k = fy - 42; fy -= k; ky -= k / 2; }   // feet stay on the floor
    const w = c.thinLegs ? 1 : 2;
    Ln(legs, x0, y0, kx, ky, w, c.leg); Ln(legs, kx, ky, fx, fy, w, c.leg);
    E(legs, fx + side * 0.5, Math.min(43, fy + 1), 1.6, 1, c.foot);
  }
  c.body(body, bx, by);
  c.head(head, hx, hy, d);
  if (!c.noFaceSweat && c !== C.siracha) sweat(head, hx, hy, d);
  // arms: shoulder -> elbow -> hand, over the body
  const hands = [];
  for (const [i, side] of [[0, -1], [1, 1]]) {
    const x0 = SHOULDER[i][0] + Math.round(lx / 2), y0 = SHOULDER[i][1] + oy;
    const d1 = dirOf(side, P.sh[i]), d2 = dirOf(side, P.sh[i] + P.el[i]);
    const ex = x0 + d1[0] * UPPER, ey = y0 + d1[1] * UPPER, hxx = ex + d2[0] * FORE, hyy = ey + d2[1] * FORE;
    const w = c.thin ? 1 : 2;
    Ln(arms, x0, y0, ex, ey, w, c.arm); Ln(arms, ex, ey, hxx, hyy, w, c.arm);
    if (c.sleeve) E(arms, x0, y0, 1.5, 1.5, c.sleeve);
    if (c.cuff) E(arms, hxx, hyy, 1, 1, c.cuff);
    E(arms, hxx, hyy, 1.2, 1.2, c.hand);
    hands.push([Math.round(hxx), Math.round(hyy)]);
  }
  if (P.db) for (const [x, y] of hands) { R(front, x - 3, y, 7, 1, '#9a9ab8'); R(front, x - 4, y - 1, 2, 3, '#4a4a66'); R(front, x + 3, y - 1, 2, 3, '#4a4a66'); }
  if (P.bar) { const y = Math.min(hands[0][1], hands[1][1]); R(front, 4, y - 1, 32, 1, '#9a9ab8'); }
  if (!P.db && !P.bar && hands[1][1] >= 33) c.front?.(front, { handL: hands[0], handR: hands[1] });
  const out = new Uint8ClampedArray(SW * SH * 4);
  for (const l of [back, legs, body, head, arms, front].map(outline)) {
    for (let k = 0; k < l.length; k++) if (l[k]) { const [r, g, b] = rgba(l[k]); out[k * 4] = r; out[k * 4 + 1] = g; out[k * 4 + 2] = b; out[k * 4 + 3] = 255; }
  }
  return out;
}
