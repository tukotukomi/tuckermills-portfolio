/* Orbit Timer: the solar system behind the big view.
 *
 * One orbit plays out over the timer: the outermost body (the cyan one, "your"
 * timer) sets off from the bright marker when the timer starts and comes back
 * round as it ends. Every other motion keeps pace with that one lap, so a
 * 1-minute timer spins and an hour-long one drifts. Everything is a pure function
 * of the timer's progress, so pausing freezes it and it never drifts or flings a
 * planet out of view.
 *
 * One star: neat circles (Kepler speeds), as a lone star allows.
 * Two or three stars: the stars pull on each other, and on everything else. Each
 * pair swings round its centre of mass on a stretched (eccentric) orbit, the
 * heavier star moving less. Planets' orbits are ellipses that keep being tugged:
 * how stretched they are rises and falls as the stars swing near and far, their
 * long axes slowly turn (so over a timer the paths trace rosettes), and planets
 * circling a pair ripple twice a turn as the pair spins inside them. These are the
 * effects real binaries show, written as smooth formulas rather than a full
 * gravity simulation, so they stay stable and timer-shaped.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const TILT = 0.36;                 // how flat Classic's orbits look (1 = seen from directly above)
  const LIMITS = { stars: [1, 3], size: [1, 5], bodies: [1, 8] };
  // Planet looks, inner to outer, in the kit's palette. The last one is always the
  // timer's own body (cyan); index 4 wears a ring when it isn't.
  const BODY = [
    { c: '#c9b6a2', r: 2.6 }, { c: '#ffd166', r: 3.6 }, { c: '#7fe0a0', r: 4.4 }, { c: '#f2622e', r: 3.6 },
    { c: '#e8c48f', r: 7.2, ring: true }, { c: '#9ae6ff', r: 5.6 }, { c: '#845cff', r: 5 }, { c: '#ff8cc8', r: 3.4 }
  ];
  const TIMER_LOOK = { c: '#34beed', r: 5.4 };
  const STAR = [['#fffaf0', '#ffd98a', 'rgba(255, 200, 110,'], ['#f4fbff', '#9ae6ff', 'rgba(110, 200, 255,'], ['#fff4fa', '#ffb3d9', 'rgba(255, 140, 200,']];
  const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, Math.round(v)));
  const lookOf = (n, i) => (i === n - 1 ? TIMER_LOOK : BODY[i]);

  function shade(hex, k) {   // lighten (k > 0) or darken (k < 0) a #rrggbb colour
    const v = parseInt(hex.slice(1), 16);
    const ch = [v >> 16, (v >> 8) & 255, v & 255].map((c) => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)));
    return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`;
  }
  const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return `${v >> 16}, ${(v >> 8) & 255}, ${v & 255}`; };

  /* ---------- orbital mechanics ---------- */
  // Position on an ellipse round its focus: semi-major axis a, eccentricity e,
  // long axis turned to w, mean anomaly M (which grows steadily with time).
  function kepler(a, e, w, M) {
    let E = M + e * Math.sin(M);
    for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const c = Math.cos(w), s = Math.sin(w);
    return [x * c - y * s, x * s + y * c];
  }
  // The whole ellipse (focus at the origin), for drawing a path.
  function ellipse(a, e, w, steps = 72) {
    const pts = [], c = Math.cos(w), s = Math.sin(w), b = a * Math.sqrt(1 - e * e);
    for (let k = 0; k <= steps; k++) {
      const E = (k / steps) * TAU, x = a * (Math.cos(E) - e), y = b * Math.sin(E);
      pts.push([x * c - y * s, x * s + y * c]);
    }
    return pts;
  }
  const spread = (m, lo, hi) => (m <= 0 ? [] : m === 1 ? [hi] : Array.from({ length: m }, (_, k) => lo + ((hi - lo) * k) / (m - 1)));
  const kep = (a) => Math.min(10, (1 / a) ** 1.5);   // laps per timer for an orbit of radius a round the centre

  /* A system: how its stars move, and every planet's orbit. World units: the
   * timer's orbit is about radius 1; the origin is the centre of mass.
   * Planet: host ('c' the centre, 'ab' a triple's inner pair, or a star's index),
   * a, eccentricity e0 rising and falling by ef at the stars' rhythm ff, long axis
   * w0 turning prec laps per timer, lap laps per timer, phase m0, and wob, the
   * twice-a-turn ripple of an orbit round a spinning pair. */
  const systems = new Map();
  function system(stars, n) {
    const key = stars + '|' + n;
    if (systems.has(key)) return systems.get(key);
    let mass, motion, starPaths, bodies;
    const P = (host, a, o = {}) => ({ host, a, e0: 0, ef: 0, ff: 0, w0: 0, prec: 0, lap: kep(a), wob: 0, ...o });

    if (stars === 1) {
      mass = [1];
      motion = () => ({ s: [[0, 0]], ab: [0, 0], beat: 0 });
      starPaths = () => [];
      bodies = spread(n, 0.3, 1).map((a) => P('c', a));
    } else if (stars === 2) {
      // Unequal pair on a stretched orbit: the heavier star (0) swings less.
      const mA = 1, mB = 0.6, M = mA + mB, O = { a: 0.32, e: 0.42, w: 0.6, lap: 3 };
      motion = (t) => {
        const r = kepler(O.a, O.e, O.w, TAU * O.lap * t);
        return { s: [[(-mB / M) * r[0], (-mB / M) * r[1]], [(mA / M) * r[0], (mA / M) * r[1]]], ab: [0, 0], beat: TAU * O.lap * t };
      };
      starPaths = () => [
        { j: 0, centre: [0, 0], pts: ellipse((O.a * mB) / M, O.e, O.w + Math.PI) },
        { j: 1, centre: [0, 0], pts: ellipse((O.a * mA) / M, O.e, O.w) }
      ];
      mass = [mA, mB];
      const own = [];
      if (n >= 3) own.push(P(0, 0.075, { e0: 0.1, ef: 0.14, ff: O.lap, w0: 0.3, prec: 0.5, lap: 7 }));
      if (n >= 6) own.push(P(1, 0.06, { e0: 0.16, ef: 0.16, ff: O.lap, w0: 2.1, prec: -0.6, lap: 8 }));
      const outer = spread(n - own.length, 0.62, 1).map((a, k, all) => {
        const timer = k === all.length - 1, near = (0.62 / a) ** 2;
        return P('c', a, timer ? { e0: 0.06, ef: 0.02, ff: O.lap, w0: 1.2, prec: 0.04, wob: 0.02 }
          : { e0: [0.12, 0.07, 0.17, 0.09, 0.14][k % 5], ef: 0.05, ff: O.lap, w0: k * 1.9, prec: 0.22 * near, wob: 0.045 * near });
      });
      bodies = [...own, ...outer];
    } else {
      // Hierarchical triple: a tight inner pair (0, 1), and star 2 on a wide,
      // stretched orbit round them, all round one centre of mass.
      const mA = 1, mB = 0.7, mC = 0.8, mAB = mA + mB, M = mAB + mC;
      const IN = { a: 0.13, e: 0.3, w: 1.1, lap: 5 }, OUT = { a: 0.58, e: 0.38, w: -0.4, lap: 1.6, m0: 0.8 };
      motion = (t) => {
        const ro = kepler(OUT.a, OUT.e, OUT.w, OUT.m0 + TAU * OUT.lap * t);
        const ab = [(-mC / M) * ro[0], (-mC / M) * ro[1]];
        const ri = kepler(IN.a, IN.e, IN.w, TAU * IN.lap * t);
        return {
          s: [[ab[0] - (mB / mAB) * ri[0], ab[1] - (mB / mAB) * ri[1]], [ab[0] + (mA / mAB) * ri[0], ab[1] + (mA / mAB) * ri[1]], [(mAB / M) * ro[0], (mAB / M) * ro[1]]],
          ab, beat: TAU * IN.lap * t
        };
      };
      starPaths = (t) => {
        const ab = motion(t).ab;
        return [
          { j: 0, centre: ab, pts: ellipse((IN.a * mB) / mAB, IN.e, IN.w + Math.PI) },
          { j: 1, centre: ab, pts: ellipse((IN.a * mA) / mAB, IN.e, IN.w) },
          { j: 2, centre: [0, 0], pts: ellipse((OUT.a * mAB) / M, OUT.e, OUT.w) }
        ];
      };
      mass = [mA, mB, mC];
      const own = [], inner = [];
      if (n >= 2) own.push(P(2, 0.085, { e0: 0.15, ef: 0.2, ff: OUT.lap, w0: 0.5, prec: 0.7, lap: 7 }));
      if (n >= 6) own.push(P(2, 0.13, { e0: 0.1, ef: 0.25, ff: OUT.lap, w0: 2.4, prec: -0.5, lap: 5.5 }));
      if (n >= 4) inner.push(P('ab', 0.26, { e0: 0.12, ef: 0.08, ff: OUT.lap, w0: 0.9, prec: 0.4, wob: 0.05, lap: 3.5 }));
      if (n >= 7) inner.push(P('ab', 0.34, { e0: 0.08, ef: 0.1, ff: OUT.lap, w0: 2.6, prec: 0.3, wob: 0.04, lap: 2.6 }));
      const outer = spread(n - own.length - inner.length, 0.8, 1).map((a, k, all) => {
        const timer = k === all.length - 1;
        return P('c', a, timer ? { e0: 0.07, ef: 0.03, ff: OUT.lap, w0: 2.0, prec: 0.05, wob: 0.025 }
          : { e0: [0.16, 0.1, 0.2][k % 3], ef: 0.06, ff: OUT.lap, w0: k * 2.3, prec: 0.15, wob: 0.05 });
      });
      bodies = [...own, ...inner, ...outer];
    }
    bodies.forEach((b, i) => { b.i = i; b.m0 = i === n - 1 ? Math.PI / 2 : i * 2.39996; });   // the timer's body starts at the front

    const host = (b, mot) => (b.host === 'c' ? [0, 0] : b.host === 'ab' ? mot.ab : mot.s[b.host]);
    // Osculating elements now: how stretched, and which way the long axis points.
    const elements = (b, t) => ({ e: Math.max(0, Math.min(0.7, b.e0 + b.ef * Math.sin(TAU * b.ff * t + b.i))), w: b.w0 + TAU * b.prec * t });
    // A planet's place relative to what it circles.
    const rel = (b, t, mot) => {
      const { e, w } = elements(b, t);
      const r = kepler(b.a, e, w, b.m0 + TAU * b.lap * t);
      if (!b.wob) return r;
      const k = 1 + b.wob * Math.cos(2 * (Math.atan2(r[1], r[0]) - mot.beat));
      return [r[0] * k, r[1] * k];
    };
    const sys = { stars, n, mass, motion, starPaths, bodies, host, elements, rel };
    systems.set(key, sys);
    return sys;
  }

  // Everything's place at progress t, in world units.
  function snapshot(sys, t) {
    const mot = sys.motion(t);
    const bodies = sys.bodies.map((b) => {
      const h = sys.host(b, mot), r = sys.rel(b, t, mot);
      const { e, w } = sys.elements(b, t);
      return { b, i: b.i, hx: h[0], hz: h[1], x: h[0] + r[0], z: h[1] + r[1], e, w };
    });
    return { mot, stars: mot.s.map((s, j) => ({ j, x: s[0], z: s[1] })), bodies };
  }

  const drawStarDisc = (g, x, y, rr, j, ringing) => {
    const [core, mid, glow] = ringing ? ['#fff4ec', '#ffb48a', 'rgba(255, 140, 90,'] : STAR[j];
    const corona = g.createRadialGradient(x, y, rr * 0.4, x, y, rr * 4.3);
    corona.addColorStop(0, glow + ' 0.5)');
    corona.addColorStop(0.35, glow + ' 0.14)');
    corona.addColorStop(1, glow + ' 0)');
    g.fillStyle = corona; g.beginPath(); g.arc(x, y, rr * 4.3, 0, TAU); g.fill();
    const face = g.createRadialGradient(x - rr * 0.25, y - rr * 0.25, 0, x, y, rr);
    face.addColorStop(0, '#ffffff'); face.addColorStop(0.45, core); face.addColorStop(1, mid);
    g.fillStyle = face; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
  };
  const drawPlanet = (g, x, y, rad, look, lx, ly, ringTilt, col = look.c) => {
    // Lit from (lx, ly): highlight on that side.
    const dx = lx - x, dy = ly - y, d = Math.hypot(dx, dy) || 1;
    const hx = x + (dx / d) * rad * 0.45, hy = y + (dy / d) * rad * 0.45;
    if (look.ring) {   // the back half of the ring goes behind the planet
      g.strokeStyle = 'rgba(232, 196, 143, 0.55)'; g.lineWidth = Math.max(1, rad * 0.27);
      g.beginPath(); g.ellipse(x, y, rad * 2.05, rad * 0.5, ringTilt, Math.PI, TAU); g.stroke();
    }
    const grad = g.createRadialGradient(hx, hy, rad * 0.1, x, y, rad * 1.05);
    grad.addColorStop(0, shade(col, 0.55)); grad.addColorStop(0.5, col); grad.addColorStop(1, shade(col, -0.7));
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    if (look.ring) { g.beginPath(); g.ellipse(x, y, rad * 2.05, rad * 0.5, ringTilt, 0, Math.PI); g.stroke(); }
  };
  const polyline = (g, pts) => {
    g.beginPath();
    let pen = false;
    for (const q of pts) {
      if (!q) { pen = false; continue; }
      if (pen) g.lineTo(q[0], q[1]); else { g.moveTo(q[0], q[1]); pen = true; }
    }
  };

  /* ---------- Classic Orbit ----------
   * g: 2D context; w, h: CSS pixels; cfg: { stars, size, bodies };
   * p: timer progress in orbits (0 at start, 1 at the end, beyond while ringing);
   * o: { alpha, ringing, pulse (0..1), cx, cy, radius } */
  function draw(g, w, h, cfg, p, o = {}) {
    const stars = clamp(cfg.stars ?? 1, LIMITS.stars);
    const size = clamp(cfg.size ?? 3, LIMITS.size);
    const n = clamp(cfg.bodies ?? 5, LIMITS.bodies);
    const cx = o.cx ?? w / 2, cy = o.cy ?? h / 2;
    const R = o.radius ?? Math.min(w * 0.46, (h * 0.44) / TILT);
    const scale = Math.max(0.55, R / 320);
    const ringing = !!o.ringing;
    const sys = system(stars, n);
    const W = snapshot(sys, p);
    const sx = (x) => cx + x * R, sy = (z) => cy + z * R * TILT;
    const scr = (x, z) => [sx(x), sy(z)];
    g.save();
    g.globalAlpha = o.alpha ?? 1;

    // Paths: the stars' own orbits as faint dotted trails; each planet's orbit as
    // it is right now (stretched and turned by the stars' pull), round what it circles.
    g.lineWidth = 1;
    g.setLineDash([2, 5]);
    g.strokeStyle = 'rgba(255, 220, 170, 0.14)';
    for (const sp of sys.starPaths(p)) { polyline(g, sp.pts.map(([x, z]) => scr(sp.centre[0] + x, sp.centre[1] + z))); g.stroke(); }
    g.setLineDash([]);
    for (const B of W.bodies) {
      g.strokeStyle = B.i === n - 1 ? 'rgba(52, 190, 237, 0.16)' : 'rgba(150, 200, 255, 0.1)';
      polyline(g, ellipse(B.b.a, B.e, B.w).map(([x, z]) => scr(B.hx + x, B.hz + z))); g.stroke();
    }
    // The timer's actual track so far, lit up; the marker where it set off.
    const timer = sys.bodies[n - 1];
    const trackAt = (t) => { const mot = sys.motion(t), hh = sys.host(timer, mot), r = sys.rel(timer, t, mot); return scr(hh[0] + r[0], hh[1] + r[1]); };
    const travelled = Math.min(1, Math.max(0, p));
    if (travelled > 0) {
      const steps = Math.max(8, Math.round(140 * travelled)), pts = [];
      for (let k = 0; k <= steps; k++) pts.push(trackAt((travelled * k) / steps));
      g.save();
      g.strokeStyle = ringing ? 'rgba(255, 154, 107, 0.85)' : 'rgba(110, 215, 255, 0.75)';
      g.lineWidth = 2; g.shadowColor = ringing ? '#ff9a6b' : '#34beed'; g.shadowBlur = 10;
      polyline(g, pts); g.stroke();
      g.restore();
    }
    const [mx, my] = trackAt(0);
    g.save();
    g.strokeStyle = ringing ? '#ffd2b8' : '#9ae6ff';
    g.shadowColor = ringing ? '#ff9a6b' : '#34beed'; g.shadowBlur = 8; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(mx, my - 7 * scale); g.lineTo(mx, my + 7 * scale); g.stroke();
    // Where the lap ends, when the stars' pull means that isn't quite where it began.
    const [ex, ey] = trackAt(1);
    if (Math.hypot(ex - mx, ey - my) > 6) { g.lineWidth = 1.5; g.beginPath(); g.arc(ex, ey, 5 * scale, 0, TAU); g.stroke(); }
    g.restore();

    // Stars and planets together, far to near.
    const pulse = ringing ? 1 + 0.18 * (o.pulse ?? 0) : 1;
    const starR = (4 + size * 3.2) * scale;
    const things = [
      ...W.stars.map((st) => ({ z: st.z, draw: () => drawStarDisc(g, sx(st.x), sy(st.z), starR * sys.mass[st.j] * pulse * (1 + 0.06 * st.z), st.j, ringing) })),
      ...W.bodies.map((B) => ({
        z: B.z,
        draw: () => {
          const outer = B.i === n - 1, look = lookOf(n, B.i);
          const depth = Math.max(-1, Math.min(1, B.z)), x = sx(B.x), y = sy(B.z);
          const rad = look.r * scale * (1 + 0.12 * depth);   // a touch bigger in front
          g.save();
          g.globalAlpha *= depth < 0 ? 0.75 + 0.25 * (1 + depth) : 1;
          if (outer) {
            const halo = g.createRadialGradient(x, y, 0, x, y, rad * 4);
            halo.addColorStop(0, ringing ? 'rgba(255, 154, 107, 0.45)' : 'rgba(52, 190, 237, 0.45)');
            halo.addColorStop(1, 'rgba(52, 190, 237, 0)');
            g.fillStyle = halo; g.beginPath(); g.arc(x, y, rad * 4, 0, TAU); g.fill();
          }
          drawPlanet(g, x, y, rad, look, sx(B.hx), sy(B.hz), -0.25, outer && ringing ? '#ff9a6b' : look.c);
          g.restore();
        }
      }))
    ].sort((a, b) => a.z - b.z);
    for (const t of things) t.draw();
    g.restore();
  }

  /* ---------- Flying Orbit ----------
   * First person, riding one of the planets (o.ride: its index; a new one each
   * time a timer starts). The view is drawn in that planet's own frame: centred
   * on what it circles (the centre, its own star, or a triple's inner pair) and
   * scaled to its orbit. The camera rides the planet's actual track, whatever
   * shape the stars' pull gives it, a little above the plane, looking ahead; the
   * route still to fly glows ahead, and the gate stands where the lap ends, so you
   * fly through it at zero. The system's clock runs so the ridden planet makes one
   * lap per timer, everything else keeping pace.
   */
  // Eleven little sky pictures for the gate's band: no letters, no runes, no crosses.
  // The first four are the motifs on the Clerics' robes in Hearth & Highlands (a sun
  // with straight rays, a mana orb, a mana drop, a small sun: a dot in a ring), then
  // seven more from the sky. Each is a list of polylines in a unit cell, [u, v]
  // points with u along the ring and v outward across it, all within about ±0.5.
  // Rays stay straight, never bent or hooked.
  const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const ring = (cx, cy, r, n = 18) => arc(cx, cy, r, 0, TAU, n);
  const GLYPHS = [
    // a sun with straight rays
    [ring(0, 0, 0.17), ...Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return [[0.27 * Math.cos(a), 0.27 * Math.sin(a)], [0.45 * Math.cos(a), 0.45 * Math.sin(a)]]; })],
    // a mana orb: a ring with a wave across it
    [ring(0, 0, 0.4), Array.from({ length: 13 }, (_, k) => { const u = -0.3 + (0.6 * k) / 12; return [u, 0.08 * Math.sin((u + 0.3) * (TAU / 0.3))]; })],
    // a mana drop, its point outward
    [[[0, 0.48], ...arc(0, -0.14, 0.26, Math.PI * 0.18, Math.PI * 0.82 - TAU, 16).reverse(), [0, 0.48]]],
    // a small sun: a dot in a ring
    [ring(0, 0, 0.38), ring(0, 0, 0.07, 8)],
    // a crescent moon
    [[...arc(0, 0, 0.42, Math.PI * 0.3, Math.PI * 1.7), ...arc(0.16, 0, 0.33, Math.PI * 1.62, Math.PI * 0.38), [0.42 * Math.cos(Math.PI * 0.3), 0.42 * Math.sin(Math.PI * 0.3)]]],
    // a half moon: a ring split down the middle, one half shaded with two strokes
    [ring(0, 0, 0.4), [[0, -0.4], [0, 0.4]], [[-0.13, -0.38], [-0.13, 0.38]], [[-0.26, -0.3], [-0.26, 0.3]]],
    // a ringed planet
    [ring(0, 0, 0.2), arc(0, 0, 1, 0, TAU, 24).map(([x, y]) => [0.47 * x * Math.cos(-0.35) - 0.13 * y * Math.sin(-0.35), 0.47 * x * Math.sin(-0.35) + 0.13 * y * Math.cos(-0.35)])],
    // a four-point star
    [[[0, 0.5], [0.09, 0.09], [0.4, 0], [0.09, -0.09], [0, -0.5], [-0.09, -0.09], [-0.4, 0], [-0.09, 0.09], [0, 0.5]]],
    // a comet: a small head with three straight tails
    [ring(0.2, 0.22, 0.12, 12), [[0.1, 0.12], [-0.42, -0.4]], [[0.2, 0.08], [-0.25, -0.46]], [[0.06, 0.24], [-0.46, -0.22]]],
    // an orbit: a small world on a tilted path round a dot
    [arc(0, 0, 1, 0, TAU, 24).map(([x, y]) => [0.46 * x, 0.2 * y]), ring(0, 0, 0.06, 8), ring(0.33, 0.14, 0.07, 8)],
    // a constellation: three stars joined by straight lines
    [[[-0.36, -0.28], [0.02, 0.3], [0.36, -0.12]], ring(-0.36, -0.28, 0.07, 8), ring(0.02, 0.3, 0.07, 8), ring(0.36, -0.12, 0.07, 8)]
  ];
  const HEIGHT = 0.06;   // just above the orbit: riding on the planet
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // The ride: which planet, and its track in its own frame (relative to what it
  // circles, scaled by its orbit) at timer progress p.
  function rideOf(cfg, o) {
    const stars = clamp(cfg.stars ?? 1, LIMITS.stars), n = clamp(cfg.bodies ?? 5, LIMITS.bodies);
    const sys = system(stars, n);
    const b = sys.bodies[Math.max(0, Math.round(o.ride ?? n - 1)) % n];
    const clock = (p) => p / b.lap;   // timer progress -> the system's clock, so this planet makes one lap per timer
    const at = (p) => { const t = clock(p), r = sys.rel(b, t, sys.motion(t)); return [r[0] / b.a, r[1] / b.a]; };
    return { sys, b, n, clock, at, bound: b.host !== 'c' };
  }
  const tangentAt = (ride, p) => { const d = 0.002, A = ride.at(p - d), B = ride.at(p + d); return [B[0] - A[0], B[1] - A[1]]; };

  // The camera rides low on the planet looking down its route, which runs up the
  // middle of the view from just under you, drifting a little either side over a
  // slow ~50 s cycle, banking into the turn with a gentle sway, bobbing slightly.
  // Riding a planet bound to one star (bound), it sits higher and turns toward that
  // star, so the star looms beside the route and the wider system opens out beyond.
  // Motion runs on real time (seconds); the place on the track follows the timer.
  function flyCamera(w, h, pos2, tan2, time = 0, bound = false) {
    const look = Math.sin((time * TAU) / 50);
    const yaw = bound ? 0.92 + 0.12 * look + 0.04 * Math.sin((time * TAU) / 17)
      : 0.13 + 0.13 * look + 0.04 * Math.sin((time * TAU) / 17);
    const pitch = (bound ? 0.3 : 0.13) + 0.025 * Math.sin((time * TAU) / 13);
    const height = (bound ? 0.3 : HEIGHT) + 0.006 * Math.sin((time * TAU) / 9);
    const roll = 0.06 + 0.025 * Math.sin((time * TAU) / 7.5);
    const pos = [pos2[0], height, pos2[1]];
    const tl = Math.hypot(tan2[0], tan2[1]) || 1, il = Math.hypot(pos2[0], pos2[1]) || 1;
    const tangent = [tan2[0] / tl, 0, tan2[1] / tl], inward = [-pos2[0] / il, 0, -pos2[1] / il];
    const fh = norm([tangent[0] * Math.cos(yaw) + inward[0] * Math.sin(yaw), 0, tangent[2] * Math.cos(yaw) + inward[2] * Math.sin(yaw)]);
    const f = norm([fh[0] * Math.cos(pitch), -Math.sin(pitch), fh[2] * Math.cos(pitch)]);
    const r0 = norm(cross([0, 1, 0], f)), u0 = cross(f, r0);
    const cr = Math.cos(roll), sr = Math.sin(roll);   // bank: roll the right and up axes about the view direction
    const r = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr];
    const u = [u0[0] * cr - r0[0] * sr, u0[1] * cr - r0[1] * sr, u0[2] * cr - r0[2] * sr];
    const focal = Math.max(w, h) / 2;   // 90 degrees across the longer side
    return { pos, f, r, u, focal, roll, heading: Math.atan2(fh[2], fh[0]) };
  }
  // For the app: the camera for this config and ride (its heading and roll move the sky).
  function flyCam(w, h, cfg, p, o = {}) {
    const ride = rideOf(cfg, o);
    return flyCamera(w, h, ride.at(p), tangentAt(ride, p), o.time ?? 0, ride.bound);
  }

  function drawFlying(g, w, h, cfg, p, o = {}) {
    const size = clamp(cfg.size ?? 3, LIMITS.size);
    const ringing = !!o.ringing;
    const time = o.time ?? 0;
    const ride = rideOf(cfg, o);
    const { sys, b: me, n } = ride;
    const cam = flyCamera(w, h, ride.at(p), tangentAt(ride, p), time, ride.bound);
    const cx = w / 2, cy = h / 2;
    const raw = (P) => {
      const v = sub(P, cam.pos);
      const z = dot(v, cam.f);
      return { x: cx + (dot(v, cam.r) / z) * cam.focal, y: cy - (dot(v, cam.u) / z) * cam.focal, z };
    };
    const proj = (P) => { const q = raw(P); return q.z > 0.02 && Math.abs(q.x - cx) < w * 3 && Math.abs(q.y - cy) < h * 3 ? q : null; };
    const flat = (x, z) => { const q = proj([x, 0, z]); return q ? [q.x, q.y] : null; };
    const fog = (z) => Math.max(0.3, Math.min(1, 1.3 - z * 0.42));
    g.save();
    g.globalAlpha = o.alpha ?? 1;

    // The frame: everything now, relative to what the ridden planet circles, over its orbit.
    const t = ride.clock(p);
    const W = snapshot(sys, t);
    const host = sys.host(me, W.mot);
    const F = (x, z) => [(x - host[0]) / me.a, (z - host[1]) / me.a];

    // Paths: the stars' own orbits (dotted), every other planet's orbit as it is
    // now, then your route: the stretch already flown faint, the rest glowing.
    g.lineWidth = 1;
    g.setLineDash([2, 6]);
    g.strokeStyle = 'rgba(255, 220, 170, 0.18)';
    for (const sp of sys.starPaths(t)) { polyline(g, sp.pts.map(([x, z]) => flat(...F(sp.centre[0] + x, sp.centre[1] + z)))); g.stroke(); }
    g.setLineDash([]);
    g.strokeStyle = 'rgba(150, 200, 255, 0.16)';
    for (const B of W.bodies) {
      if (B.i === me.i) continue;
      polyline(g, ellipse(B.b.a, B.e, B.w, 96).map(([x, z]) => flat(...F(B.hx + x, B.hz + z)))); g.stroke();
    }
    const mine = rgbOf(lookOf(n, me.i).c);   // the route glows in the colour of the planet you're riding
    const route = (p0, p1) => {
      const steps = Math.max(2, Math.round(180 * Math.abs(p1 - p0)));
      const pts = [];
      for (let k = 0; k <= steps; k++) { const q = ride.at(p0 + ((p1 - p0) * k) / steps); pts.push(flat(q[0], q[1])); }
      return pts;
    };
    const done = Math.min(1, Math.max(0, p));
    g.strokeStyle = `rgba(${mine}, 0.16)`;
    polyline(g, route(0, done)); g.stroke();
    if (done < 1) {
      const ahead = route(done, 1);
      g.strokeStyle = `rgba(${ringing ? '255, 154, 107' : mine}, 0.22)`; g.lineWidth = 7;
      polyline(g, ahead); g.stroke();
      g.strokeStyle = ringing ? 'rgba(255, 210, 184, 0.9)' : `rgba(${mine}, 0.95)`; g.lineWidth = 1.6;
      polyline(g, ahead); g.stroke();
      g.strokeStyle = 'rgba(255, 255, 255, 0.35)'; g.lineWidth = 0.7;   // a bright core, whatever the colour
      polyline(g, ahead); g.stroke();
    }

    // Everything round: other planets, the stars and the gate, far to near.
    const items = [];
    for (const B of W.bodies) {
      if (B.i === me.i) continue;   // that's you
      const [x, z] = F(B.x, B.z), q = proj([x, 0, z]);
      if (q) items.push({ kind: 'body', i: B.i, q, light: F(B.hx, B.hz) });
    }
    // Closer in, the stars loom larger (capped so the innermost ride isn't all star).
    const starR = (4 + size * 3.2) / 320 / Math.max(0.5, me.a);
    for (const st of W.stars) {
      const [x, z] = F(st.x, st.z), q = proj([x, 0, z]);
      if (q) items.push({ kind: 'star', j: st.j, q });
    }
    // The gate stands across the route where the lap ends, square to the direction of travel.
    const gH = ride.bound ? 0.3 : HEIGHT;   // matches the camera's height for this ride
    const GATE_Y = gH * 0.55, GATE_R = gH * 0.72;
    const gEnd = ride.at(1), gTan = tangentAt(ride, 1), gl = Math.hypot(gTan[0], gTan[1]) || 1;
    const gAcross = [-gTan[1] / gl, gTan[0] / gl];
    const gateAt = (x, y) => [gEnd[0] + gAcross[0] * x, GATE_Y + y, gEnd[1] + gAcross[1] * x];
    const gq = proj(gateAt(0, 0));
    if (gq) items.push({ kind: 'gate', q: gq });
    items.sort((A, B) => B.q.z - A.q.z);

    // The gate: a ringed portal. An outer rim, a band between two inner rims carrying
    // a slowly turning ring of glowing sky pictures and four bright nodes, and inside, the
    // faintest glow with a slow swirl, like the mouth of a wormhole. Detail fades in
    // as you approach; from far off it's just the rim.
    const ringPath = (rad, steps = 48) => {
      const pts = [];
      for (let k2 = 0; k2 <= steps; k2++) {
        const t2 = (k2 / steps) * TAU, q = proj(gateAt(rad * Math.cos(t2), rad * Math.sin(t2)));
        pts.push(q ? [q.x, q.y] : null);
      }
      polyline(g, pts);
      return pts.some(Boolean);
    };
    function drawGate(c, k) {
      const R = GATE_R, px = R * k;   // the gate's radius on screen
      const hue = ringing ? '255, 154, 107' : '52, 190, 237';
      const pale = ringing ? '255, 226, 210' : '196, 240, 255';
      const detail = Math.max(0, Math.min(1, (px - 16) / 50));
      if (detail > 0 && ringPath(R * 0.78)) {
        const glow = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, px * 0.8);
        glow.addColorStop(0, `rgba(${pale}, ${(0.1 * detail).toFixed(3)})`);
        glow.addColorStop(0.55, `rgba(${hue}, ${(0.05 * detail).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${hue}, 0)`);
        g.fillStyle = glow; g.fill();
        g.lineWidth = Math.max(0.6, 0.0012 * k);
        g.strokeStyle = `rgba(${pale}, ${(0.12 * detail).toFixed(3)})`;
        for (let arm = 0; arm < 3; arm++) {
          const pts = [];
          for (let j = 0; j <= 24; j++) {
            const sj = j / 24, rad = R * 0.74 * (1 - sj) ** 0.8, ang = -time * 0.35 + (arm * TAU) / 3 + sj * 2.6;
            const q = proj(gateAt(rad * Math.cos(ang), rad * Math.sin(ang)));
            pts.push(q ? [q.x, q.y] : null);
          }
          polyline(g, pts); g.stroke();
        }
      }
      if (ringPath(R)) {
        g.strokeStyle = `rgba(${hue}, 0.3)`; g.lineWidth = Math.max(2.5, 0.006 * k); g.stroke();
        g.strokeStyle = ringing ? '#ffd2b8' : '#9ae6ff'; g.lineWidth = Math.max(1, 0.0022 * k); g.stroke();
      }
      if (detail <= 0) return;
      g.lineWidth = Math.max(0.6, 0.001 * k);
      g.strokeStyle = `rgba(${pale}, ${(0.4 * detail).toFixed(3)})`;
      if (ringPath(R * 0.94)) g.stroke();
      if (ringPath(R * 0.78)) g.stroke();
      const N = 16, band = R * 0.86, cell = R * 0.085, spin = time * 0.12;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.lineWidth = Math.max(0.5, 0.0008 * k);
      for (let slot = 0; slot < N; slot++) {
        const th = spin + (slot * TAU) / N;
        const tx = -Math.sin(th), ty = Math.cos(th), rx = Math.cos(th), ry = Math.sin(th);
        const at = (u, v) => gateAt(band * rx + (tx * u + rx * v) * cell, band * ry + (ty * u + ry * v) * cell);
        if (slot % 4 === 0) {   // a node: a small bright lozenge across the band
          const pts = [[0, -0.55], [0.34, 0], [0, 0.55], [-0.34, 0]].map(([u, v]) => proj(at(u, v)));
          if (pts.some((q) => !q)) continue;
          g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath();
          g.fillStyle = `rgba(${pale}, ${(0.75 * detail).toFixed(3)})`; g.fill();
          continue;
        }
        const glyph = GLYPHS[(slot * 7 + 3) % GLYPHS.length];   // 7 steps through all eleven
        g.strokeStyle = `rgba(${pale}, ${(0.7 * detail).toFixed(3)})`;
        g.beginPath();
        for (const line of glyph) {
          let pen = false;
          for (const [u, v] of line) {
            const q = proj(at(u, v));
            if (!q) { pen = false; continue; }
            if (pen) g.lineTo(q.x, q.y); else { g.moveTo(q.x, q.y); pen = true; }
          }
        }
        g.stroke();
      }
    }

    // When your star is out of frame to the side, its light still spills in from that edge.
    const sunW = W.stars[typeof me.host === 'number' ? me.host : 0];
    const [sunX, sunZ] = F(sunW.x, sunW.z);
    const sun = raw([sunX, 0, sunZ]);
    if (sun.z > 0 && (sun.x < 0 || sun.x > w)) {
      const ex = Math.max(0, Math.min(w, sun.x)), ey = Math.max(0, Math.min(h, sun.y));
      const reach = Math.min(1, w / Math.abs(sun.x - w / 2));   // fainter the farther out it is
      const warm = ringing ? '255, 150, 100' : '255, 214, 150';
      const spill = g.createRadialGradient(ex, ey, 0, ex, ey, h * 1.1);
      spill.addColorStop(0, `rgba(${warm}, ${(0.3 * reach).toFixed(3)})`);
      spill.addColorStop(0.4, `rgba(${warm}, ${(0.08 * reach).toFixed(3)})`);
      spill.addColorStop(1, `rgba(${warm}, 0)`);
      g.fillStyle = spill; g.fillRect(0, 0, w, h);
    }
    for (const it of items) {
      const { x, y, z } = it.q;
      const k = cam.focal / z;
      g.save();
      g.globalAlpha *= fog(z);
      if (it.kind === 'star') {
        drawStarDisc(g, x, y, starR * sys.mass[it.j] * k * (ringing ? 1 + 0.18 * (o.pulse ?? 0) : 1), it.j, ringing);
      } else if (it.kind === 'body') {
        const look = lookOf(n, it.i);
        const lit = raw([it.light[0], 0, it.light[1]]);
        const lx = lit.z > 0 ? lit.x : 2 * x - lit.x, ly = lit.z > 0 ? lit.y : 2 * y - lit.y;   // behind us: light from the other side
        drawPlanet(g, x, y, Math.max(1.2, (look.r / 320) * k), look, lx, ly, 0);
      } else {
        drawGate(it.q, k);
      }
      g.restore();
    }
    g.restore();
  }

  window.Orrery = { draw, drawFlying, flyCam, GLYPHS, LIMITS, TILT };
})();
