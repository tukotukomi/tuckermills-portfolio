/* Orbit Timer: the solar system behind the big view.
 *
 * One orbit plays out over the timer: the outermost body (the cyan one, "your"
 * timer) leaves the bright marker at the front of its path when the timer starts
 * and arrives back at it when the timer ends. Inner bodies follow Kepler's third
 * law (period ~ radius^1.5, capped so the innermost never gets frantic), and
 * binary and triple stars dance round their centre of mass (see layout). So every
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

  /* ---------- the system: where every star and planet is ----------
   * World units: the outermost orbit (the timer's) has radius 1, and the origin
   * is the system's centre of mass. Shared by Classic and Flying.
   *
   * 1 star: planets on circles from 0.3 to 1, as before.
   * Binary: two unequal stars waltz round their centre of mass (the heavier one
   * nearer it), four times per timer. Like real binaries, some planets orbit just
   * one star, close in (S-type), and the rest orbit both from a safe distance
   * outside the pair (circumbinary, P-type).
   * Triple: a hierarchical triple, the arrangement real ones settle into: a tight
   * inner pair at the centre, and a third star on a wide orbit with its own
   * planets. Some planets circle the inner pair inside the third star's orbit;
   * the outermost ones, the timer's included, circle all three.
   * Orbits are circles; star and planet speeds follow Kepler (period ~ r^1.5)
   * relative to the timer's one lap, capped so nothing gets frantic.
   */
  const MASS = [1, 0.72, 0.85];   // star sizes, by index
  const spread = (m, lo, hi) => (m <= 0 ? [] : m === 1 ? [hi] : Array.from({ length: m }, (_, k) => lo + ((hi - lo) * k) / (m - 1)));
  function layout(stars, n) {
    const S = stars === 1 ? [{ j: 0, r: 0, rate: 0, ph: 0 }]
      : stars === 2 ? [{ j: 0, r: 0.11, rate: 3.5, ph: 0 }, { j: 1, r: 0.17, rate: 3.5, ph: Math.PI }]
      : [{ j: 0, r: 0.045, rate: 5, ph: 0 }, { j: 1, r: 0.075, rate: 5, ph: Math.PI }, { j: 2, r: 0.55, rate: (1 / 0.55) ** 1.5, ph: 0.8 }];
    const own = [], inner = [];   // [host star, orbit radius] for S-types; radii round the inner pair
    let outer;
    if (stars === 1) outer = spread(n, 0.3, 1);
    else if (stars === 2) {
      if (n >= 3) own.push([0, 0.068]);
      if (n >= 6) own.push([1, 0.055]);
      outer = spread(n - own.length, 0.56, 1);   // circumbinary: kept 2x the pair's width out
    } else {
      if (n >= 2) own.push([2, 0.07]);
      if (n >= 6) own.push([2, 0.11]);
      if (n >= 4) inner.push(0.27);
      if (n >= 7) inner.push(0.36);
      outer = spread(n - own.length - inner.length, 0.78, 1);
    }
    const B = [];
    for (const [host, a] of own) B.push({ host, a, speed: 8 - a * 20 });
    for (const a of [...inner, ...outer]) B.push({ host: -1, a, speed: Math.min(10, (1 / a) ** 1.5) });
    B.forEach((b, i) => { b.i = i; b.ph = i === n - 1 ? Math.PI / 2 : i * 2.39996; });   // the timer's starts at the front
    return { S, B };
  }
  // Positions at progress p, in world units, scaled by k (Flying zooms to the ridden orbit).
  function positions(L, p, k = 1) {
    const stars = L.S.map((s) => {
      const ang = s.ph + TAU * p * s.rate;
      return { j: s.j, x: s.r * Math.cos(ang) * k, z: s.r * Math.sin(ang) * k, orbit: s.r * k };
    });
    const bodies = L.B.map((b) => {
      const ox = b.host < 0 ? 0 : stars[b.host].x, oz = b.host < 0 ? 0 : stars[b.host].z;
      const ang = b.ph + TAU * p * b.speed;
      return { ...b, ox, oz, a: b.a * k, ang, x: ox + b.a * k * Math.cos(ang), z: oz + b.a * k * Math.sin(ang) };
    });
    return { stars, bodies };
  }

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

    const L = layout(stars, n);
    const W = positions(L, p);
    const sx = (x) => cx + x * R, sy = (z) => cy + z * R * TILT;   // world -> screen

    // Orbit paths: faint, each centred on what it circles; the stars' own paths
    // (a binary's waltz, a triple's wide third star) as fainter dotted trails; the
    // timer's own path lit up to where it has travelled. Each layer clips to its
    // half of the picture.
    g.save();
    g.beginPath();
    if (back) g.rect(0, 0, w, cy);
    if (front) g.rect(0, cy, w, h - cy);
    g.clip();
    g.lineWidth = 1;
    g.setLineDash([2, 5]);
    g.strokeStyle = 'rgba(255, 220, 170, 0.12)';
    for (const st of W.stars) if (st.orbit) { g.beginPath(); g.ellipse(cx, cy, st.orbit * R, st.orbit * R * TILT, 0, 0, TAU); g.stroke(); }
    g.setLineDash([]);
    for (const b of W.bodies) {
      g.strokeStyle = b.i === n - 1 ? 'rgba(52, 190, 237, 0.16)' : 'rgba(150, 200, 255, 0.09)';
      g.beginPath(); g.ellipse(sx(b.ox), sy(b.oz), b.a * R, b.a * R * TILT, 0, 0, TAU); g.stroke();
    }
    const travelled = Math.min(1, Math.max(0, p));
    if (travelled > 0) {
      g.save();
      g.strokeStyle = ringing ? 'rgba(255, 154, 107, 0.85)' : 'rgba(110, 215, 255, 0.75)';
      g.lineWidth = 2;
      g.shadowColor = ringing ? '#ff9a6b' : '#34beed';
      g.shadowBlur = 10;
      g.beginPath(); g.ellipse(cx, cy, R, R * TILT, 0, Math.PI / 2, Math.PI / 2 + TAU * travelled); g.stroke();
      g.restore();
    }
    g.restore();
    // The start-and-finish marker at the front of the timer's orbit.
    if (front) {
      const mx = cx, my = cy + R * TILT;
      g.save();
      g.strokeStyle = ringing ? '#ffd2b8' : '#9ae6ff';
      g.shadowColor = ringing ? '#ff9a6b' : '#34beed'; g.shadowBlur = 8; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(mx, my - 7 * scale); g.lineTo(mx, my + 7 * scale); g.stroke();
      g.restore();
    }

    const pulse = ringing ? 1 + 0.18 * (o.pulse ?? 0) : 1;
    const starR = (4 + size * 3.2) * scale;
    const drawStar = (st) => {
      const x = sx(st.x), y = sy(st.z), depth = st.z;
      const [core, mid, glow] = ringing ? ['#fff4ec', '#ffb48a', 'rgba(255, 140, 90,'] : STAR[st.j];
      const rr = starR * MASS[st.j] * pulse * (1 + 0.06 * depth);
      const corona = g.createRadialGradient(x, y, rr * 0.4, x, y, rr * 4.2);
      corona.addColorStop(0, glow + ' 0.5)');
      corona.addColorStop(0.35, glow + ' 0.14)');
      corona.addColorStop(1, glow + ' 0)');
      g.fillStyle = corona; g.beginPath(); g.arc(x, y, rr * 4.2, 0, TAU); g.fill();
      const face = g.createRadialGradient(x - rr * 0.25, y - rr * 0.25, 0, x, y, rr);
      face.addColorStop(0, '#ffffff');
      face.addColorStop(0.45, core);
      face.addColorStop(1, mid);
      g.fillStyle = face; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
    };
    const drawBody = (b) => {
      const outer = b.i === n - 1;
      const look = outer ? { c: '#34beed', r: 5.4 } : BODY[b.i];
      const x = sx(b.x), y = sy(b.z), depth = Math.max(-1, Math.min(1, b.z));
      const rad = look.r * scale * (1 + 0.12 * depth);   // a touch bigger in front
      const dim = depth < 0 ? 0.75 + 0.25 * (1 + depth) : 1;
      // Lit from what it circles (its own star, or the centre): highlight on that side.
      const lx = sx(b.ox), ly = sy(b.oz);
      const dx = lx - x, dy = ly - y, d = Math.hypot(dx, dy) || 1;
      const hx = x + (dx / d) * rad * 0.45, hy = y + (dy / d) * rad * 0.45;
      g.save();
      g.globalAlpha *= dim;
      if (outer) {
        const halo = g.createRadialGradient(x, y, 0, x, y, rad * 4);
        halo.addColorStop(0, ringing ? 'rgba(255, 154, 107, 0.45)' : 'rgba(52, 190, 237, 0.45)');
        halo.addColorStop(1, 'rgba(52, 190, 237, 0)');
        g.fillStyle = halo; g.beginPath(); g.arc(x, y, rad * 4, 0, TAU); g.fill();
      }
      if (look.ring) {   // the back half of the ring goes behind the planet
        g.strokeStyle = 'rgba(232, 196, 143, 0.55)'; g.lineWidth = Math.max(1, rad * 0.28);
        g.beginPath(); g.ellipse(x, y, rad * 2, rad * 0.55, -0.25, Math.PI, TAU); g.stroke();
      }
      const col = outer && ringing ? '#ff9a6b' : look.c;
      const grad = g.createRadialGradient(hx, hy, rad * 0.1, x, y, rad * 1.05);
      grad.addColorStop(0, shade(col, 0.55));
      grad.addColorStop(0.5, col);
      grad.addColorStop(1, shade(col, -0.7));
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
      if (look.ring) {
        g.beginPath(); g.ellipse(x, y, rad * 2, rad * 0.55, -0.25, 0, Math.PI); g.stroke();
      }
      g.restore();
    };

    // Stars and planets together, far to near; a layer keeps only its half.
    const things = [...W.stars.map((st) => ({ z: st.z, draw: () => drawStar(st) })), ...W.bodies.map((b) => ({ z: b.z, draw: () => drawBody(b) }))]
      .filter((t) => (t.z < 0 ? back : front))
      .sort((a, b) => a.z - b.z);
    for (const t of things) t.draw();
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
  // Riding a planet bound to one star of a binary or triple (bound = true), the
  // camera sits higher and turns toward that star: its orbit is tiny beside the rest
  // of the system, so from down low everything else would flatten onto the horizon.
  // This way your star looms beside the route and the wider system opens out beyond.
  function flyCamera(w, h, p, time = 0, bound = false) {
    const look = Math.sin((time * TAU) / 50);
    const yaw = bound ? 0.92 + 0.12 * look + 0.04 * Math.sin((time * TAU) / 17)
      : 0.13 + 0.13 * look + 0.04 * Math.sin((time * TAU) / 17);   // the route drifts either side of centre
    const pitch = (bound ? 0.3 : 0.13) + 0.025 * Math.sin((time * TAU) / 13);
    const height = (bound ? 0.3 : HEIGHT) + 0.006 * Math.sin((time * TAU) / 9);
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
    const L = layout(stars, n);
    const ridden = L.B[Math.max(0, Math.round(o.ride ?? n - 1)) % L.B.length];
    const cam = flyCamera(w, h, p, time, ridden.host >= 0);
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
    const orbitPath = (rad, from, to, ox = 0, oz = 0) => {
      g.beginPath();
      let pen = false;
      const steps = Math.max(2, Math.round(SEG * Math.abs(to - from) / TAU));
      for (let k = 0; k <= steps; k++) {
        const ang = from + ((to - from) * k) / steps;
        const q = proj([ox + rad * Math.cos(ang), 0, oz + rad * Math.sin(ang)]);
        if (!q || Math.abs(q.x - cx) > w * 3 || Math.abs(q.y - cy) > h * 3) { pen = false; continue; }
        if (pen) g.lineTo(q.x, q.y); else { g.moveTo(q.x, q.y); pen = true; }
      }
    };
    // Any planet can be ridden. The view is drawn in that planet's own frame: centred
    // on what it circles (the system's centre, or its own star in a binary or
    // triple) and scaled so its orbit has radius 1. Ride a planet bound to one star
    // and the rest of the system (the partner star, the centre of mass, the other
    // planets) swings round you as your star waltzes. The system's clock runs so the
    // ridden planet makes exactly one lap per timer, everything else keeping pace.
    const ride = ridden.i;
    const raw0 = positions(L, p / ridden.speed);
    const hx = ridden.host < 0 ? 0 : raw0.stars[ridden.host].x, hz = ridden.host < 0 ? 0 : raw0.stars[ridden.host].z;
    const fx = (x) => (x - hx) / ridden.a, fz = (z) => (z - hz) / ridden.a;
    const W = {
      centre: [fx(0), fz(0)],   // the system's centre of mass, which the stars circle
      stars: raw0.stars.map((st) => ({ ...st, x: fx(st.x), z: fz(st.z), orbit: st.orbit / ridden.a })),
      bodies: raw0.bodies.map((b) => ({ ...b, x: fx(b.x), z: fz(b.z), ox: fx(b.ox), oz: fz(b.oz), a: b.a / ridden.a }))
    };
    const lookOf = (i) => (i === n - 1 ? { c: '#34beed', r: 5.4 } : BODY[i]);
    const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return `${v >> 16}, ${(v >> 8) & 255}, ${v & 255}`; };
    const mine = rgb(lookOf(ride).c);   // the route glows in the colour of the planet you're riding
    if (back) {
      g.lineWidth = 1;
      g.setLineDash([2, 6]);
      g.strokeStyle = 'rgba(255, 220, 170, 0.18)';   // the stars' own paths
      for (const st of W.stars) if (st.orbit) { orbitPath(st.orbit, 0, TAU, W.centre[0], W.centre[1]); g.stroke(); }
      g.setLineDash([]);
      for (const b of W.bodies) {
        if (b.i === ride) continue;
        g.strokeStyle = 'rgba(150, 200, 255, 0.16)';
        orbitPath(b.a, 0, TAU, b.ox, b.oz); g.stroke();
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
    for (const b of W.bodies) {
      if (b.i === ride) continue;   // that's you
      const q = proj([b.x, 0, b.z]);
      if (q) items.push({ kind: 'body', i: b.i, q, light: [b.ox, 0, b.oz] });
    }
    // Closer in, the stars loom larger (capped so the innermost ride isn't all star).
    const starR = (4 + size * 3.2) / 320 / Math.max(0.5, ridden.a);
    for (const st of W.stars) {
      const q = proj([st.x, 0, st.z]);
      if (q) items.push({ kind: 'star', j: st.j, q });
    }
    const camH = ridden.host >= 0 ? 0.3 : HEIGHT;   // matches flyCamera's height for this ride
    const GATE_Y = camH * 0.55, GATE_R = camH * 0.72;   // an arch standing on the orbit line, tall enough to fly through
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

    const sun = W.stars[Math.max(0, ridden.host)];   // the star you circle (or the main one)
    const origin = raw([sun.x, 0, sun.z]);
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
        const rr = starR * MASS[it.j] * k * (ringing ? 1 + 0.18 * (o.pulse ?? 0) : 1);
        const corona = g.createRadialGradient(x, y, rr * 0.4, x, y, rr * 4.5);
        corona.addColorStop(0, glow + ' 0.5)'); corona.addColorStop(0.35, glow + ' 0.14)'); corona.addColorStop(1, glow + ' 0)');
        g.fillStyle = corona; g.beginPath(); g.arc(x, y, rr * 4.5, 0, TAU); g.fill();
        const face = g.createRadialGradient(x - rr * 0.25, y - rr * 0.25, 0, x, y, rr);
        face.addColorStop(0, '#ffffff'); face.addColorStop(0.45, core); face.addColorStop(1, mid);
        g.fillStyle = face; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
      } else if (it.kind === 'body') {
        const look = lookOf(it.i);
        const rad = Math.max(1.2, (look.r / 320) * k);
        // Lit from what it circles: highlight on the side facing it (or away, if that's behind us).
        const lit = raw(it.light);
        let dx = lit.x - x, dy = lit.y - y;
        if (lit.z <= 0) { dx = -dx; dy = -dy; }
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
