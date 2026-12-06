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
   * The same system, seen first person: the camera rides one of the planets
   * (o.ride: its index, inner to outer; a new one each time a timer starts), a
   * little above its orbital plane, looking ahead and turned
   * in toward the star so the star, the other orbits and the route ahead are all
   * in view. One lap per timer, like Classic: the start gate sits just behind
   * you when the timer starts, and you fly back through it as it reaches zero.
   * The route still to fly glows; inner planets overtake you on their faster
   * orbits. The whole system is scaled so the ridden orbit has radius 1 (so the
   * framing is the same whichever planet you ride: an inner planet sees a big
   * star and wide rings outside it, the outer one looks in at all of them), and
   * the ridden planet makes exactly one lap per timer, the others keeping their
   * Kepler speeds relative to it.
   * layer: 'back' = everything farther than NEAR (lines, far bodies, stars);
   * 'front' = bodies and the gate closer than that, which pass over the digits.
   */
  const NEAR = 0.45;
  // Ten made-up runes for the gate's band, each a few strokes in a unit cell:
  // [u1, v1, u2, v2], u along the ring, v outward across it.
  const RUNES = [
    [[-0.25, -0.5, -0.25, 0.5], [-0.25, 0.1, 0.25, 0.5]],
    [[0, -0.5, 0, 0.5], [-0.3, -0.1, 0.3, -0.1]],
    [[-0.3, -0.4, 0, 0.4], [0, 0.4, 0.3, -0.4]],
    [[-0.3, 0.5, -0.3, -0.5], [-0.3, -0.5, 0.3, -0.5], [0.3, -0.5, 0.3, 0.1]],
    [[0, -0.5, 0, 0.5], [0, 0.5, 0.3, 0.25], [0, 0, -0.3, -0.25]],
    [[-0.3, -0.5, -0.3, 0.5], [0.3, -0.5, 0.3, 0.5], [-0.3, 0, 0.3, 0]],
    [[-0.3, 0.4, 0.3, 0.4], [0, 0.4, 0, -0.5], [-0.2, -0.2, 0.2, -0.2]],
    [[-0.25, -0.5, 0.25, -0.1], [0.25, -0.1, -0.25, 0.3], [-0.25, 0.3, 0.25, 0.5]],
    [[0, -0.5, 0, 0.2], [-0.3, 0.5, 0, 0.2], [0.3, 0.5, 0, 0.2]],
    [[-0.3, -0.5, 0.3, -0.5], [0, -0.5, 0, 0.5], [-0.3, 0.5, 0.3, 0.5]]
  ];
  const HEIGHT = 0.06;   // just above the orbit: riding on the planet
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // The camera rides low on the planet, looking down its own orbit: the route runs
  // up the middle of the view from just under you, curving away toward the star's
  // side. It isn't locked there: over a slow ~50 s cycle it drifts a little to
  // either side, it banks into the turn of the orbit with a gentle sway, and it bobs
  // and nods slightly. All of that runs on real time (seconds), while its place on
  // the orbit follows the timer.
  function flyCamera(w, h, p, time = 0) {
    const look = Math.sin((time * TAU) / 50);
    const yaw = 0.13 + 0.13 * look + 0.04 * Math.sin((time * TAU) / 17);   // the route drifts either side of centre
    const pitch = 0.13 + 0.025 * Math.sin((time * TAU) / 13);
    const height = HEIGHT + 0.006 * Math.sin((time * TAU) / 9);
    const roll = 0.06 + 0.025 * Math.sin((time * TAU) / 7.5);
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

  function drawFlying(g, w, h, cfg, p, o = {}) {
    const stars = clamp(cfg.stars ?? 1, LIMITS.stars);
    const size = clamp(cfg.size ?? 3, LIMITS.size);
    const n = clamp(cfg.bodies ?? 5, LIMITS.bodies);
    const back = o.layer !== 'front', front = o.layer !== 'back';
    const ringing = !!o.ringing;
    const time = o.time ?? 0;
    const cam = flyCamera(w, h, p, time);
    const cx = w / 2, cy = h / 2;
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
    const ride = Math.max(0, Math.min(n - 1, Math.round(o.ride ?? n - 1) % n));
    const base = [];
    for (let i = 0; i < n; i++) base.push(n === 1 ? 1 : 0.3 + 0.7 * (i / (n - 1)));
    const radii = base.map((r) => r / base[ride]);
    const lookOf = (i) => (i === n - 1 ? { c: '#34beed', r: 5.4 } : BODY[i]);
    const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return `${v >> 16}, ${(v >> 8) & 255}, ${v & 255}`; };
    const mine = rgb(lookOf(ride).c);   // the route glows in the colour of the planet you're riding
    if (back) {
      g.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        if (i === ride) continue;
        g.strokeStyle = 'rgba(150, 200, 255, 0.16)';
        orbitPath(radii[i], 0, TAU); g.stroke();
      }
      // Your own orbit: the route still to fly glows, back to the gate; the
      // stretch already flown is faint.
      const end = Math.PI / 2 + TAU;       // the gate, one lap on
      const here = cam.a;
      const done = Math.min(1, Math.max(0, p));
      g.strokeStyle = `rgba(${mine}, 0.16)`;
      orbitPath(1, end - TAU, here); g.stroke();
      if (done < 1) {
        const hue = ringing ? '255, 154, 107' : mine;
        g.strokeStyle = `rgba(${hue}, 0.22)`; g.lineWidth = 7;
        orbitPath(1, here, end); g.stroke();
        g.strokeStyle = ringing ? 'rgba(255, 210, 184, 0.9)' : `rgba(${mine}, 0.95)`; g.lineWidth = 1.6;
        orbitPath(1, here, end); g.stroke();
        g.strokeStyle = 'rgba(255, 255, 255, 0.35)'; g.lineWidth = 0.7;   // a bright core, whatever the colour
        orbitPath(1, here, end); g.stroke();
      }
    }

    // Everything round: other bodies, the star(s) and the gate, far to near.
    const items = [];
    for (let i = 0; i < n; i++) {
      if (i === ride) continue;   // that's you
      const speed = Math.max(0.08, Math.min(10, (1 / radii[i]) ** 1.5));
      const ang = i * 2.39996 + TAU * p * speed;
      const P = [radii[i] * Math.cos(ang), 0, radii[i] * Math.sin(ang)];
      const q = proj(P);
      if (q) items.push({ kind: 'body', i, q });
    }
    // Closer in, the star looms larger (capped so the innermost ride isn't all star).
    const starR = (4 + size * 3.2) / 320 / Math.max(0.5, base[ride]);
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

    // The gate: a ringed portal standing across the route, square to the direction
    // of travel. An outer rim, a band between two inner rims carrying a slowly
    // turning ring of glowing runes and four bright nodes, and inside, the faintest
    // glow with a slow swirl, like the mouth of a wormhole. Detail fades in as you
    // approach; from far off it's just the rim.
    const gateAt = (x, y) => [0, GATE_Y + y, 1 - x];   // the gate's own plane: x across the route, y up
    const ringPath = (rad, steps = 48) => {
      g.beginPath();
      let pen = false, any = false;
      for (let k2 = 0; k2 <= steps; k2++) {
        const t2 = (k2 / steps) * TAU;
        const q = proj(gateAt(rad * Math.cos(t2), rad * Math.sin(t2)));
        if (!q) { pen = false; continue; }
        if (pen) g.lineTo(q.x, q.y); else { g.moveTo(q.x, q.y); pen = true; }
        any = true;
      }
      return any;
    };
    function drawGate(c, k) {
      const R = GATE_R, px = R * k;                    // the gate's radius on screen
      const hue = ringing ? '255, 154, 107' : '52, 190, 237';
      const pale = ringing ? '255, 226, 210' : '196, 240, 255';
      const detail = Math.max(0, Math.min(1, (px - 16) / 50));
      // Inside: a faint glow and three slow spiral arms.
      if (detail > 0 && ringPath(R * 0.78)) {
        const glow = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, px * 0.8);
        glow.addColorStop(0, `rgba(${pale}, ${(0.1 * detail).toFixed(3)})`);
        glow.addColorStop(0.55, `rgba(${hue}, ${(0.05 * detail).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${hue}, 0)`);
        g.fillStyle = glow; g.fill();
        g.lineWidth = Math.max(0.6, 0.0012 * k);
        g.strokeStyle = `rgba(${pale}, ${(0.12 * detail).toFixed(3)})`;
        for (let arm = 0; arm < 3; arm++) {
          g.beginPath();
          let pen = false;
          for (let j = 0; j <= 24; j++) {
            const sj = j / 24, rad = R * 0.74 * (1 - sj) ** 0.8;
            const ang = -time * 0.35 + (arm * TAU) / 3 + sj * 2.6;
            const q = proj(gateAt(rad * Math.cos(ang), rad * Math.sin(ang)));
            if (!q) { pen = false; continue; }
            if (pen) g.lineTo(q.x, q.y); else { g.moveTo(q.x, q.y); pen = true; }
          }
          g.stroke();
        }
      }
      // The rims: a glowing outer ring, and the two thin inner edges of the rune band.
      if (ringPath(R)) {
        g.strokeStyle = `rgba(${hue}, 0.3)`; g.lineWidth = Math.max(2.5, 0.006 * k); g.stroke();
        g.strokeStyle = ringing ? '#ffd2b8' : '#9ae6ff'; g.lineWidth = Math.max(1, 0.0022 * k); g.stroke();
      }
      if (detail <= 0) return;
      g.lineWidth = Math.max(0.6, 0.001 * k);
      g.strokeStyle = `rgba(${pale}, ${(0.4 * detail).toFixed(3)})`;
      if (ringPath(R * 0.94)) g.stroke();
      if (ringPath(R * 0.78)) g.stroke();
      // The runes, turning slowly round the band, with four nodes at the quarters.
      const N = 20, band = R * 0.86, cell = R * 0.062, spin = time * 0.12;
      g.lineCap = 'round';
      g.lineWidth = Math.max(0.6, 0.0011 * k);
      for (let slot = 0; slot < N; slot++) {
        const th = spin + (slot * TAU) / N;
        const tx = -Math.sin(th), ty = Math.cos(th), rx = Math.cos(th), ry = Math.sin(th);
        const at = (u, v) => gateAt(band * rx + (tx * u + rx * v) * cell, band * ry + (ty * u + ry * v) * cell);
        if (slot % 5 === 0) {
          // A node: a small bright lozenge across the band.
          const pts = [[0, -0.7], [0.45, 0], [0, 0.7], [-0.45, 0]].map(([u, v]) => proj(at(u, v)));
          if (pts.some((q) => !q)) continue;
          g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath();
          g.fillStyle = `rgba(${pale}, ${(0.75 * detail).toFixed(3)})`; g.fill();
          continue;
        }
        const strokes = RUNES[(slot * 7 + 3) % RUNES.length];   // 7 steps through all ten
        g.strokeStyle = `rgba(${pale}, ${(0.7 * detail).toFixed(3)})`;
        g.beginPath();
        for (const [u1, v1, u2, v2] of strokes) {
          const a1 = proj(at(u1, v1)), a2 = proj(at(u2, v2));
          if (!a1 || !a2) continue;
          g.moveTo(a1.x, a1.y); g.lineTo(a2.x, a2.y);
        }
        g.stroke();
      }
    }

    const origin = raw([0, 0, 0]);
    // When the star is out of frame to the side, its light still spills in from that edge.
    if (back && origin.z > 0 && (origin.x < 0 || origin.x > w)) {
      const ex = Math.max(0, Math.min(w, origin.x)), ey = Math.max(0, Math.min(h, origin.y));
      const reach = Math.min(1, w / Math.abs(origin.x - w / 2));   // fainter the farther out it is
      const warm = ringing ? '255, 150, 100' : '255, 214, 150';
      const spill = g.createRadialGradient(ex, ey, 0, ex, ey, h * 1.1);
      spill.addColorStop(0, `rgba(${warm}, ${(0.3 * reach).toFixed(3)})`);
      spill.addColorStop(0.4, `rgba(${warm}, ${(0.08 * reach).toFixed(3)})`);
      spill.addColorStop(1, `rgba(${warm}, 0)`);
      g.fillStyle = spill; g.fillRect(0, 0, w, h);
    }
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
        const look = lookOf(it.i);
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
        drawGate(it.q, k);
      }
      g.restore();
    }
    g.restore();
  }

  window.Orrery = { draw, drawFlying, flyCamera, LIMITS, TILT };
})();
