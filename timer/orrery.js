/* Orbit Timer: the solar system behind the big view.
 *
 * One orbit plays out over the timer: the outermost body (the cyan one, "your"
 * timer) leaves the bright marker at the front of its path when the timer starts
 * and arrives back at it when the timer ends. Inner bodies follow Kepler's third
 * law (period ~ radius^1.5, capped so the innermost never gets frantic), and
 * a binary or triple star circles its centre three times per timer. So every
 * motion scales with the timer: a 1-minute timer spins, an hour-long one drifts.
 *
 * Kept deliberately simple: flat circular orbits seen from slightly above
 * (a tilted ellipse), with depth only in draw order, a little scale and shading
 * that faces the star(s). Pure function of progress, so pausing freezes it.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const TILT = 0.36;                 // how flat the orbits look (1 = seen from directly above)
  const LIMITS = { stars: [1, 3], size: [1, 5], bodies: [1, 8] };
  // Planet looks, inner to outer, in the kit's palette. The last one drawn is
  // always the timer's own body (cyan); index 4 wears a ring when it isn't.
  const BODY = [
    { c: '#c9b6a2', r: 2.6 }, { c: '#ffd166', r: 3.6 }, { c: '#7fe0a0', r: 4.4 }, { c: '#f2622e', r: 3.6 },
    { c: '#e8c48f', r: 7.2, ring: true }, { c: '#9ae6ff', r: 5.6 }, { c: '#845cff', r: 5 }, { c: '#ff8cc8', r: 3.4 }
  ];
  const STAR = [['#fffaf0', '#ffd98a', 'rgba(255, 200, 110,'], ['#f4fbff', '#9ae6ff', 'rgba(110, 200, 255,'], ['#fff4fa', '#ffb3d9', 'rgba(255, 140, 200,']];
  const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, Math.round(v)));

  function shade(hex, k) {   // lighten (k > 0) or darken (k < 0) a #rrggbb colour
    const n = parseInt(hex.slice(1), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
    return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`;
  }

  /**
   * g: 2D context; w, h: CSS pixels; cfg: { stars, size, bodies };
   * p: timer progress in orbits (0 at start, 1 at the end, beyond while ringing);
   * o: { alpha, ringing, pulse (0..1), cx, cy, radius, layer }
   * layer: 'back' draws the far half (orbit arcs above the centre line, bodies
   * behind, and the star(s)); 'front' draws the near half (arcs below it, the
   * start marker, bodies in front). Something drawn between the two calls, like
   * the big view's digits, sits inside the system. Omit it to draw everything.
   */
  function draw(g, w, h, cfg, p, o = {}) {
    const stars = clamp(cfg.stars ?? 1, LIMITS.stars);
    const size = clamp(cfg.size ?? 3, LIMITS.size);
    const n = clamp(cfg.bodies ?? 5, LIMITS.bodies);
    const cx = o.cx ?? w / 2, cy = o.cy ?? h / 2;
    const R = o.radius ?? Math.min(w * 0.46, (h * 0.44) / TILT);
    const scale = Math.max(0.55, R / 320);
    const ringing = !!o.ringing;
    const back = o.layer !== 'front', front = o.layer !== 'back';
    g.save();
    g.globalAlpha = o.alpha ?? 1;

    // Radii spread from 30% to 100% of R; inner speeds by Kepler, capped at 10x.
    const bodies = [];
    for (let i = 0; i < n; i++) {
      const outer = i === n - 1;
      const look = outer ? { c: '#34beed', r: 5.4 } : BODY[i];
      const r = R * (n === 1 ? 1 : 0.3 + 0.7 * (i / (n - 1)));
      const speed = Math.min(10, (R / r) ** 1.5);
      const a0 = outer ? Math.PI / 2 : i * 2.39996;   // the timer's body starts at the front
      const a = a0 + TAU * p * speed;
      bodies.push({ i, outer, look, r, a, x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) * TILT, depth: Math.sin(a) });
    }

    // Orbit paths: faint, with the timer's own path lit up to where it has travelled.
    // Each layer clips to its half of the picture, so the far arcs pass behind
    // whatever sits between the layers and the near arcs in front of it.
    g.save();
    g.beginPath();
    if (back) g.rect(0, 0, w, cy);
    if (front) g.rect(0, cy, w, h - cy);
    g.clip();
    g.lineWidth = 1;
    for (const b of bodies) {
      g.strokeStyle = b.outer ? 'rgba(52, 190, 237, 0.16)' : 'rgba(150, 200, 255, 0.09)';
      g.beginPath(); g.ellipse(cx, cy, b.r, b.r * TILT, 0, 0, TAU); g.stroke();
    }
    const timer = bodies[n - 1];
    const travelled = Math.min(1, Math.max(0, p));
    if (travelled > 0) {
      g.save();
      g.strokeStyle = ringing ? 'rgba(255, 154, 107, 0.85)' : 'rgba(110, 215, 255, 0.75)';
      g.lineWidth = 2;
      g.shadowColor = ringing ? '#ff9a6b' : '#34beed';
      g.shadowBlur = 10;
      g.beginPath(); g.ellipse(cx, cy, timer.r, timer.r * TILT, 0, Math.PI / 2, Math.PI / 2 + TAU * travelled); g.stroke();
      g.restore();
    }
    g.restore();
    // The start-and-finish marker at the front of the timer's orbit.
    const mx = cx, my = cy + timer.r * TILT;
    if (front) {
    g.save();
    g.strokeStyle = ringing ? '#ffd2b8' : '#9ae6ff';
    g.shadowColor = ringing ? '#ff9a6b' : '#34beed'; g.shadowBlur = 8; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(mx, my - 7 * scale); g.lineTo(mx, my + 7 * scale); g.stroke();
    g.restore();
    }

    const drawBody = (b) => {
      const k = 1 + 0.12 * b.depth;                 // a touch bigger in front
      const rad = b.look.r * scale * k;
      const dim = b.depth < 0 ? 0.75 + 0.25 * (1 + b.depth) : 1;
      // Light comes from the centre: put the highlight on the star-facing side.
      const dx = cx - b.x, dy = cy - b.y, d = Math.hypot(dx, dy) || 1;
      const hx = b.x + (dx / d) * rad * 0.45, hy = b.y + (dy / d) * rad * 0.45;
      g.save();
      g.globalAlpha *= dim;
      if (b.outer) {
        const halo = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad * 4);
        halo.addColorStop(0, ringing ? 'rgba(255, 154, 107, 0.45)' : 'rgba(52, 190, 237, 0.45)');
        halo.addColorStop(1, 'rgba(52, 190, 237, 0)');
        g.fillStyle = halo; g.beginPath(); g.arc(b.x, b.y, rad * 4, 0, TAU); g.fill();
      }
      if (b.look.ring) {   // the back half of the ring goes behind the planet
        g.strokeStyle = 'rgba(232, 196, 143, 0.55)'; g.lineWidth = Math.max(1, rad * 0.28);
        g.beginPath(); g.ellipse(b.x, b.y, rad * 2, rad * 0.55, -0.25, Math.PI, TAU); g.stroke();
      }
      const col = b.outer && ringing ? '#ff9a6b' : b.look.c;
      const body = g.createRadialGradient(hx, hy, rad * 0.1, b.x, b.y, rad * 1.05);
      body.addColorStop(0, shade(col, 0.55));
      body.addColorStop(0.5, col);
      body.addColorStop(1, shade(col, -0.7));
      g.fillStyle = body; g.beginPath(); g.arc(b.x, b.y, rad, 0, TAU); g.fill();
      if (b.look.ring) {
        g.beginPath(); g.ellipse(b.x, b.y, rad * 2, rad * 0.55, -0.25, 0, Math.PI); g.stroke();
      }
      g.restore();
    };

    // Behind the star(s) first, then the stars, then the bodies in front.
    const behind = bodies.filter((b) => b.depth < 0).sort((a, b) => a.depth - b.depth);
    const ahead = bodies.filter((b) => b.depth >= 0).sort((a, b) => a.depth - b.depth);
    if (back) behind.forEach(drawBody);

    const starR = (4 + size * 3.2) * scale;
    const spin = TAU * p * 3;
    const sep = stars === 1 ? 0 : starR * (stars === 2 ? 1.9 : 2.2);
    const pulse = ringing ? 1 + 0.18 * (o.pulse ?? 0) : 1;
    const sList = [];
    for (let j = 0; j < stars; j++) {
      const a = spin + (j * TAU) / stars;
      sList.push({ j, x: cx + sep * Math.cos(a), y: cy + sep * Math.sin(a) * TILT, depth: Math.sin(a) });
    }
    sList.sort((a, b) => a.depth - b.depth);
    if (back) for (const s of sList) {
      const [core, mid, glow] = ringing ? ['#fff4ec', '#ffb48a', 'rgba(255, 140, 90,'] : STAR[s.j];
      const rr = starR * (stars > 1 ? 0.8 : 1) * pulse * (1 + 0.06 * s.depth);
      const corona = g.createRadialGradient(s.x, s.y, rr * 0.4, s.x, s.y, rr * 4.2);
      corona.addColorStop(0, glow + ' 0.5)');
      corona.addColorStop(0.35, glow + ' 0.14)');
      corona.addColorStop(1, glow + ' 0)');
      g.fillStyle = corona; g.beginPath(); g.arc(s.x, s.y, rr * 4.2, 0, TAU); g.fill();
      const face = g.createRadialGradient(s.x - rr * 0.25, s.y - rr * 0.25, 0, s.x, s.y, rr);
      face.addColorStop(0, '#ffffff');
      face.addColorStop(0.45, core);
      face.addColorStop(1, mid);
      g.fillStyle = face; g.beginPath(); g.arc(s.x, s.y, rr, 0, TAU); g.fill();
    }
    if (front) ahead.forEach(drawBody);
    g.restore();
  }

  /* ---------- Flying Orbit ----------
   * The same system, seen first person: the camera rides the timer's own orbit
   * (it *is* the cyan body), a little above the plane, looking ahead and turned
   * in toward the star so the star, the other orbits and the route ahead are all
   * in view. One lap per timer, like Classic: the start gate sits just behind
   * you when the timer starts, and you fly back through it as it reaches zero.
   * The route still to fly glows; inner planets overtake you on their faster
   * orbits. World units: the timer's orbit has radius 1.
   * layer: 'back' = everything farther than NEAR (lines, far bodies, stars);
   * 'front' = bodies and the gate closer than that, which pass over the digits.
   */
  const NEAR = 0.45;
  const HEIGHT = 0.22;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // The camera is alive, like a pilot's head: over a slow ~50 s cycle it looks from
  // nearly straight down the route out toward the star and back, it banks into the
  // turn of the orbit (sways a little), and it bobs and nods gently. All of that runs
  // on real time (seconds), while its place on the orbit follows the timer.
  function flyCamera(w, h, p, time = 0) {
    const land = w >= h;
    const look = Math.sin((time * TAU) / 50);
    const yaw = (land ? 0.62 : 1.1) + (land ? 0.32 : 0.22) * look;   // toward the star at the top of the swing
    const pitch = 0.34 + 0.035 * Math.sin((time * TAU) / 13);
    const height = HEIGHT + 0.014 * Math.sin((time * TAU) / 9);
    const roll = 0.075 + 0.03 * Math.sin((time * TAU) / 7.5) - 0.025 * look;
    const a = Math.PI / 2 + TAU * p;
    const pos = [Math.cos(a), height, Math.sin(a)];
    const tangent = [-Math.sin(a), 0, Math.cos(a)], inward = [-Math.cos(a), 0, -Math.sin(a)];
    const fh = [tangent[0] * Math.cos(yaw) + inward[0] * Math.sin(yaw), 0, tangent[2] * Math.cos(yaw) + inward[2] * Math.sin(yaw)];
    const f = norm([fh[0] * Math.cos(pitch), -Math.sin(pitch), fh[2] * Math.cos(pitch)]);
    const r0 = norm(cross([0, 1, 0], f)), u0 = cross(f, r0);
    // Bank: roll the right and up axes about the view direction.
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const r = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr];
    const u = [u0[0] * cr - r0[0] * sr, u0[1] * cr - r0[1] * sr, u0[2] * cr - r0[2] * sr];
    const focal = Math.max(w, h) / 2;        // 90 degrees across the longer side
    return { a, pos, f, r, u, focal, roll, tangent, inward, heading: Math.atan2(fh[2], fh[0]) };
  }

  // Space dust streaming past: the thing that makes it feel like flying. Each grain
  // rides its own circle round the star, parallel to the timer's orbit (s: how far
  // ahead of you round that circle, in radians; side: how far inside or outside your
  // orbit; up: above or below the plane), so the warp streaks curve into the
  // distance with the route instead of rushing at a straight-line vanishing point
  // the orbit never goes to. Grains drift back toward you and are reborn far ahead.
  const DUST = 150;
  let dust = null, dustTime = null;
  function stepDust(time, speed) {
    if (!dust) {
      dust = [];
      for (let i = 0; i < DUST; i++) dust.push(newGrain(Math.random() * 2.2));
    }
    const dt = dustTime == null ? 0 : Math.max(0, Math.min(0.1, time - dustTime));
    dustTime = time;
    for (const d of dust) {
      d.s -= dt * speed * 0.55;
      if (d.s < 0.03) Object.assign(d, newGrain(2.2));
    }
  }
  function newGrain(s) {
    return { s, side: (Math.random() * 2 - 1) * 0.6, up: (Math.random() * 2 - 1) * 0.38, b: 0.4 + Math.random() * 0.6 };
  }

  function drawFlying(g, w, h, cfg, p, o = {}) {
    const stars = clamp(cfg.stars ?? 1, LIMITS.stars);
    const size = clamp(cfg.size ?? 3, LIMITS.size);
    const n = clamp(cfg.bodies ?? 5, LIMITS.bodies);
    const back = o.layer !== 'front', front = o.layer !== 'back';
    const ringing = !!o.ringing;
    const time = o.time ?? 0, speed = o.speed ?? 1;
    const cam = flyCamera(w, h, p, time);
    const cx = w / 2, cy = h / 2;
    if (back) stepDust(time, speed);
    const raw = (P) => {
      const v = sub(P, cam.pos);
      const z = dot(v, cam.f);
      return { x: cx + (dot(v, cam.r) / z) * cam.focal, y: cy - (dot(v, cam.u) / z) * cam.focal, z };
    };
    const proj = (P) => { const q = raw(P); return q.z > 0.02 ? q : null; };
    const fog = (z) => Math.max(0.3, Math.min(1, 1.3 - z * 0.42));
    g.save();
    g.globalAlpha = o.alpha ?? 1;

    // Orbits: polylines, broken wherever they pass behind the camera.
    const SEG = 160;
    const orbitPath = (rad, from, to) => {
      g.beginPath();
      let pen = false;
      const steps = Math.max(2, Math.round(SEG * Math.abs(to - from) / TAU));
      for (let k = 0; k <= steps; k++) {
        const ang = from + ((to - from) * k) / steps;
        const q = proj([rad * Math.cos(ang), 0, rad * Math.sin(ang)]);
        if (!q || Math.abs(q.x - cx) > w * 3 || Math.abs(q.y - cy) > h * 3) { pen = false; continue; }
        if (pen) g.lineTo(q.x, q.y); else { g.moveTo(q.x, q.y); pen = true; }
      }
    };
    const radii = [];
    for (let i = 0; i < n; i++) radii.push(n === 1 ? 1 : 0.3 + 0.7 * (i / (n - 1)));
    if (back) {
      g.lineWidth = 1;
      for (let i = 0; i < n - 1; i++) {
        g.strokeStyle = 'rgba(150, 200, 255, 0.16)';
        orbitPath(radii[i], 0, TAU); g.stroke();
      }
      // The timer's own orbit: the route still to fly glows, back to the gate;
      // the stretch already flown is faint.
      const end = Math.PI / 2 + TAU;       // the gate, one lap on
      const here = cam.a;
      const done = Math.min(1, Math.max(0, p));
      g.strokeStyle = 'rgba(52, 190, 237, 0.14)';
      orbitPath(1, end - TAU, here); g.stroke();
      if (done < 1) {
        const hue = ringing ? '255, 154, 107' : '52, 190, 237';
        g.strokeStyle = `rgba(${hue}, 0.22)`; g.lineWidth = 7;
        orbitPath(1, here, end); g.stroke();
        g.strokeStyle = ringing ? 'rgba(255, 210, 184, 0.9)' : 'rgba(154, 230, 255, 0.9)'; g.lineWidth = 1.6;
        orbitPath(1, here, end); g.stroke();
      }
    }

    // Dust: a short streak from where each grain was a moment ago to where it is,
    // longer and brighter as it nears. Far grains behind the digits, near ones over.
    const drawDust = (wantNear) => {
      g.save();
      g.lineCap = 'round';
      const tint = ringing ? '255, 214, 190' : '200, 236, 255';
      for (const d of dust) {
        const ring = 1 + d.side, ang = cam.a + d.s, y = HEIGHT + d.up;
        const P = [ring * Math.cos(ang), y, ring * Math.sin(ang)];
        const a = proj(P);
        if (!a || (a.z < NEAR) !== wantNear) continue;
        // The streak trails back along the grain's own circle, so it bends with the orbit.
        const tail = (0.004 + 0.11 * speed) / ring;   // points when stopped, streaks at speed
        const b = proj([ring * Math.cos(ang + tail), y, ring * Math.sin(ang + tail)]);
        if (!b) continue;
        const fade = Math.min(1, (2.2 - d.s) * 1.5) * Math.min(1, d.s * 6);   // fade in far away, out as it passes
        const alpha = d.b * fade * Math.min(0.9, 0.18 + 0.5 / (a.z + 0.25));
        if (alpha < 0.02) continue;
        g.strokeStyle = `rgba(${tint}, ${alpha.toFixed(3)})`;
        g.lineWidth = Math.max(0.6, Math.min(3.2, 2.2 / (a.z + 0.3)));
        g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(a.x, a.y); g.stroke();
      }
      g.restore();
    };
    if (back) drawDust(false);

    // Everything round: other bodies, the star(s) and the gate, far to near.
    const items = [];
    for (let i = 0; i < n - 1; i++) {
      const speed = Math.min(10, (1 / radii[i]) ** 1.5);
      const ang = i * 2.39996 + TAU * p * speed;
      const P = [radii[i] * Math.cos(ang), 0, radii[i] * Math.sin(ang)];
      const q = proj(P);
      if (q) items.push({ kind: 'body', i, q });
    }
    const starR = (4 + size * 3.2) / 320;
    const sep = stars === 1 ? 0 : starR * (stars === 2 ? 1.9 : 2.2);
    for (let j = 0; j < stars; j++) {
      const ang = TAU * p * 3 + (j * TAU) / stars;
      const q = proj([sep * Math.cos(ang), 0, sep * Math.sin(ang)]);
      if (q) items.push({ kind: 'star', j, q });
    }
    const GATE_Y = HEIGHT * 0.55, GATE_R = HEIGHT * 0.72;   // an arch standing on the orbit line, tall enough to fly through
    const gq = proj([0, GATE_Y, 1]);
    if (gq) items.push({ kind: 'gate', q: gq });
    items.sort((A, B) => B.q.z - A.q.z);

    const origin = raw([0, 0, 0]);
    for (const it of items) {
      const near = it.q.z < NEAR;
      if ((near && !front) || (!near && !back)) continue;
      const { x, y, z } = it.q;
      const k = cam.focal / z;
      g.save();
      g.globalAlpha *= fog(z);
      if (it.kind === 'star') {
        const [core, mid, glow] = ringing ? ['#fff4ec', '#ffb48a', 'rgba(255, 140, 90,'] : STAR[it.j];
        const rr = starR * (stars > 1 ? 0.8 : 1) * k * (ringing ? 1 + 0.18 * (o.pulse ?? 0) : 1);
        const corona = g.createRadialGradient(x, y, rr * 0.4, x, y, rr * 4.5);
        corona.addColorStop(0, glow + ' 0.5)'); corona.addColorStop(0.35, glow + ' 0.14)'); corona.addColorStop(1, glow + ' 0)');
        g.fillStyle = corona; g.beginPath(); g.arc(x, y, rr * 4.5, 0, TAU); g.fill();
        const face = g.createRadialGradient(x - rr * 0.25, y - rr * 0.25, 0, x, y, rr);
        face.addColorStop(0, '#ffffff'); face.addColorStop(0.45, core); face.addColorStop(1, mid);
        g.fillStyle = face; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
      } else if (it.kind === 'body') {
        const look = BODY[it.i];
        const rad = Math.max(1.2, (look.r / 320) * k);
        // Lit from the star: highlight on the side facing it (or away, if it's behind us).
        let dx = origin.x - x, dy = origin.y - y;
        if (origin.z <= 0) { dx = -dx; dy = -dy; }
        const d = Math.hypot(dx, dy) || 1;
        const hx = x + (dx / d) * rad * 0.45, hy = y + (dy / d) * rad * 0.45;
        if (look.ring) {
          g.strokeStyle = 'rgba(232, 196, 143, 0.55)'; g.lineWidth = Math.max(1, rad * 0.25);
          g.beginPath(); g.ellipse(x, y, rad * 2.1, rad * 0.4, 0, Math.PI, TAU); g.stroke();
        }
        const body = g.createRadialGradient(hx, hy, rad * 0.1, x, y, rad * 1.05);
        body.addColorStop(0, shade(look.c, 0.55)); body.addColorStop(0.5, look.c); body.addColorStop(1, shade(look.c, -0.7));
        g.fillStyle = body; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
        if (look.ring) { g.beginPath(); g.ellipse(x, y, rad * 2.1, rad * 0.4, 0, 0, Math.PI); g.stroke(); }
      } else {
        // The gate: an upright ring across the route, square to the direction of travel.
        const gr = GATE_R, inw = [0, 0, -1], up = [0, 1, 0];
        g.beginPath();
        let pen = false;
        for (let k2 = 0; k2 <= 32; k2++) {
          const t2 = (k2 / 32) * TAU;
          const P = [inw[0] * gr * Math.cos(t2), GATE_Y + up[1] * gr * Math.sin(t2), 1 + inw[2] * gr * Math.cos(t2)];
          const q = proj(P);
          if (!q) { pen = false; continue; }
          if (pen) g.lineTo(q.x, q.y); else { g.moveTo(q.x, q.y); pen = true; }
        }
        g.strokeStyle = ringing ? 'rgba(255, 154, 107, 0.35)' : 'rgba(52, 190, 237, 0.35)'; g.lineWidth = Math.max(3, 0.012 * k);
        g.stroke();
        g.strokeStyle = ringing ? '#ffd2b8' : '#9ae6ff'; g.lineWidth = Math.max(1.2, 0.004 * k);
        g.stroke();
      }
      g.restore();
    }
    if (front) drawDust(true);
    g.restore();
  }

  window.Orrery = { draw, drawFlying, flyCamera, LIMITS, TILT };
})();
