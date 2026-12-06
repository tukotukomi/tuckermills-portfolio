/* Orbit Timer alarm tones.
 *
 * Ten gentle phrases drawn from two of our soundsets: Blue Marble Forecast's
 * ambient song (glass bells, planing major-9th electric piano, slow pads, a big
 * reverb, a dotted-eighth echo and a worn-tape wobble) and Betty Lou's Farm Hop
 * (a thin-pulse banjo roll, pentatonic hops, the porch fiddle tune and soft
 * chiptune voices).
 *
 * Everything is synthesized in plain JavaScript, straight at the alarm track's
 * 8 kHz rate. Voices are additive (every partial is kept under the Nyquist
 * limit, so nothing aliases), and each phrase is rendered as one seamless loop:
 * notes that ring past the end wrap around to the start, and the echo and
 * reverb run over three copies so the loop we keep is in its steady state.
 */
(() => {
  'use strict';
  const R = 8000;
  const NY = R / 2 - 200;
  const TAU = Math.PI * 2;
  const midi = (n) => 440 * 2 ** ((n - 69) / 12);

  // ---------- partial recipes: [ratio, gain, extra decay per second] ----------
  const series = (fn, count = 24) => Array.from({ length: count }, (_, i) => fn(i + 1)).filter(Boolean);
  const SAW = series((n) => [n, 1 / n]);
  const SQUARE = series((n) => (n % 2 ? [n, 1 / n] : null));
  const TRI = series((n) => (n % 2 ? [n, (n % 4 === 1 ? 1 : -1) / (n * n)] : null));
  const PULSE = series((n) => [n, (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.2)]);   // Betty Lou's banjo-ish pulse
  const SINE = [[1, 1]];

  function mix(seconds) {
    const N = Math.round(seconds * R);
    return { N, dry: new Float32Array(N), rev: new Float32Array(N), echo: new Float32Array(N) };
  }

  // One additive voice, written into the loop (wrapping past the end).
  function voice(mx, t, f, o) {
    const {
      dur = 1, amp = 0.2, attack = 0.005, decay = 0, partials = SINE, rev = 0.4, echo = 0,
      vib = 0, vibRate = 5.5, vibDelay = 0.2, wow = 0, glide = 0, glideTime = 0.04,
      wobble = 0, cutoff = null, release = 0.04
    } = o;
    const n0 = Math.round(t * R), n = Math.round(dur * R), rn = release * R;
    const ph = new Float64Array(partials.length);
    for (let i = 0; i < n; i++) {
      const ts = i / R;
      let env = (ts < attack ? ts / attack : 1) * Math.exp(-ts * decay);
      if (n - i < rn) env *= (n - i) / rn;
      let fm = 1;
      if (vib) fm *= 1 + vib * Math.min(1, Math.max(0, (ts - vibDelay) / 0.3)) * Math.sin(TAU * vibRate * ts);
      if (wow) fm *= 1 + wow * Math.sin(TAU * 0.31 * ((n0 + i) / R));
      if (glide) fm *= 1 + glide * Math.exp(-ts / glideTime);
      if (wobble) fm *= 1 + wobble * Math.exp(-ts * 7) * Math.sin(TAU * 17 * ts);
      const fc = cutoff ? cutoff(ts) : 0;
      let v = 0;
      for (let k = 0; k < partials.length; k++) {
        const p = partials[k], fk = f * p[0] * fm;
        if (fk > NY) continue;
        ph[k] += (TAU * fk) / R;
        let w = p[1];
        if (p[2]) w *= Math.exp(-ts * p[2]);
        if (fc) { const x = fk / fc; w /= Math.sqrt(1 + x * x * x * x); }
        v += w * Math.sin(ph[k]);
      }
      v *= amp * env;
      const j = (n0 + i) % mx.N;
      mx.dry[j] += v;
      if (rev) mx.rev[j] += v * rev;
      if (echo) mx.echo[j] += v * echo;
    }
  }

  // ---------- instruments ----------
  // Blue Marble's glass bell: sine plus a soft triangle an octave up, long ring.
  const bell = (mx, t, n, amp = 0.16, o = {}) => voice(mx, t, midi(n), {
    dur: 2.6, amp, attack: 0.008, decay: 1.6, rev: 0.8, echo: 0.55, wow: 0.0012,
    partials: [[1, 1], ...TRI.slice(0, 3).map(([r, g]) => [r * 2, g * 0.3, 1.5])], ...o
  });
  // Mellow electric piano: sine body and a quick tine at 3.01x.
  const epiano = (mx, t, n, amp = 0.09, o = {}) => voice(mx, t, midi(n), {
    dur: 2.2, amp, attack: 0.012, decay: 1.5, rev: 0.6, echo: 0.2, wow: 0.0015,
    partials: [[1, 1], [3.01, 0.28, 9], [2, 0.12, 3]], ...o
  });
  // Wide, slow-blooming pad: two detuned saws through an opening filter.
  function pad(mx, t, notes, dur, amp = 0.035) {
    for (const n of notes) for (const d of [-0.0045, 0.0045]) {
      voice(mx, t, midi(n) * (1 + d), {
        dur: dur + 1.6, amp, attack: 1.1, release: 1.6, rev: 0.9, wow: 0.0015, partials: SAW,
        cutoff: (ts) => 500 + 900 * Math.min(1, ts / (dur * 0.6))
      });
    }
  }
  // Music box: a pure tine with a bright 4x overtone that fades fast.
  const tine = (mx, t, n, amp = 0.14, o = {}) => voice(mx, t, midi(n), {
    dur: 1.8, amp, attack: 0.003, decay: 2.2, rev: 0.5, echo: 0.45,
    partials: [[1, 1], [4, 0.35, 14], [2, 0.08, 4]], ...o
  });
  // Betty Lou's banjo: a thin pulse whose brightness falls away after the pick.
  const banjo = (mx, t, n, amp = 0.16) => voice(mx, t, midi(n), {
    dur: 0.55, amp, attack: 0.002, decay: 4.5, rev: 0.3, echo: 0.15, partials: PULSE, glide: 0.008, glideTime: 0.02,
    cutoff: (ts) => 700 + 2600 * Math.exp(-ts * 9)
  });
  // A hopper's boing: rises onto the note, then a wobble that dies away.
  const boing = (mx, t, n, amp = 0.17) => voice(mx, t, midi(n), {
    dur: 0.42, amp, attack: 0.004, decay: 5, rev: 0.35, echo: 0.3, partials: [[1, 1], [2, 0.12, 6]],
    glide: -0.25, glideTime: 0.025, wobble: 0.035
  });
  // The porch fiddle, on a soft chiptune triangle with a bow swell and late vibrato.
  const fiddle = (mx, t, n, dur, amp = 0.15) => voice(mx, t, midi(n), {
    dur, amp, attack: 0.05, decay: 0.35, release: 0.06, rev: 0.45, echo: 0.2, partials: TRI,
    vib: 0.0045, vibRate: 5.6, vibDelay: 0.12
  });
  // Triangle bass, boom-chick style.
  const bass = (mx, t, n, dur, amp = 0.16) => voice(mx, t, midi(n), {
    dur, amp, attack: 0.006, decay: 3, rev: 0.05, partials: TRI
  });
  // Kalimba: a round body and a woody overtone near 5.4x that vanishes quickly.
  const kalimba = (mx, t, n, amp = 0.15) => voice(mx, t, midi(n), {
    dur: 1.4, amp, attack: 0.002, decay: 3.2, rev: 0.55, echo: 0.25,
    partials: [[1, 1], [5.4, 0.3, 30], [2.01, 0.06, 8]]
  });
  // A low, warm chime for Tide.
  const chime = (mx, t, n, amp = 0.15) => voice(mx, t, midi(n), {
    dur: 3.6, amp, attack: 0.02, decay: 0.9, rev: 1, echo: 0.2, wow: 0.002,
    partials: [[1, 1], [2, 0.22, 1.5], [3, 0.07, 3], [4.2, 0.04, 6]]
  });
  // A soft chiptune square, filtered so it twinkles instead of buzzing.
  const chip = (mx, t, n, amp = 0.09) => voice(mx, t, midi(n), {
    dur: 0.32, amp, attack: 0.003, decay: 6, rev: 0.35, echo: 0.6, partials: SQUARE,
    cutoff: (ts) => 1400 + 1600 * Math.exp(-ts * 12)
  });

  // ---------- the ten tones ----------
  const beat70 = 60 / 70, beat84 = 60 / 84;
  const TONES = {
    // Blue Marble's bells over an Fmaj9, falling back down into an Ebmaj9.
    glass: { len: beat70 * 8, echo: beat70 * 0.75, build(mx, b) {
      [57, 60, 64, 67].forEach((n, i) => epiano(mx, i * 0.02, n, 0.05));
      [55, 58, 62, 65].forEach((n, i) => epiano(mx, b * 4 + i * 0.02, n, 0.05));
      [[0, 76], [0.75, 79], [1.5, 84], [3, 81], [4, 79], [4.75, 77], [5.5, 74], [7, 70]].forEach(([at, n]) => bell(mx, at * b, n));
    } },
    // Planing major-9th piano stabs, lazy and pushed, like the ambient song.
    drift: { len: beat70 * 8, echo: beat70 * 0.75, build(mx, b) {
      const A = [57, 60, 64, 67], B = [53, 56, 60, 63];
      const stab = (at, ch, v) => ch.forEach((n, i) => epiano(mx, at * b + i * 0.02, n, v));
      stab(0, A, 0.1); stab(1.75, A, 0.07); stab(4, B, 0.1); stab(5.5, B, 0.07);
      bell(mx, 2.5 * b, 79, 0.08); bell(mx, 6.5 * b, 75, 0.08);
    } },
    // A slow pad bloom with bells drifting over it.
    aurora: { len: 9.6, echo: 0.64, build(mx) {
      pad(mx, 0, [61, 65, 68, 72], 4.4);
      pad(mx, 4.8, [60, 63, 67, 70], 4.4);
      [[0.4, 80], [1.6, 84], [2.6, 77], [3.4, 80], [5.2, 79], [6.4, 82], [7.4, 75], [8.2, 79]].forEach(([at, n]) => bell(mx, at, n, 0.12));
    } },
    // A music box climbing a D major 9 and answering itself lower down.
    musicbox: { len: 4.8, echo: 0.45, build(mx) {
      const s = 0.15;
      [74, 78, 81, 85, 88, 85, 81, 78].forEach((n, i) => tine(mx, i * s, n, 0.13));
      [71, 74, 78, 81].forEach((n, i) => tine(mx, 2.4 + i * s * 2, n, 0.12));
    } },
    // Betty Lou's forward roll: D major 7 into G major 7, boom-chick underneath.
    banjo: { len: beat84 * 8, echo: beat84 * 0.75, build(mx, b) {
      const ROLL = [0, 1, 2, 0, 1, 2, 0, 3, 1, 2, 3, 1, 2, 3, 1, 2];
      const chords = [[62, 66, 69, 73], [67, 71, 74, 78]];
      chords.forEach((ch, bar) => {
        ROLL.forEach((k, i) => banjo(mx, (bar * 16 + i) * b / 4, ch[k], i % 4 === 0 ? 0.17 : 0.12));
        const root = bar ? 55 : 50;
        bass(mx, bar * 4 * b, root, b * 0.9);
        bass(mx, (bar * 4 + 2) * b, root + 7, b * 0.9, 0.12);
      });
    } },
    // The hoppers: a pentatonic climb and fall, one boing per step.
    hop: { len: beat84 * 9, beat: beat84, echo: beat84 * 0.75, build(mx, b) {
      const PENT = [0, 2, 4, 7, 9];
      const step = (k) => 74 + PENT[k % 5] + 12 * Math.floor(k / 5);
      [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0].forEach((k, i) => boing(mx, i * b / 2, step(k)));
    } },
    // The opening of Betty Lou's fiddle tune, over soft piano.
    fiddle: { len: beat84 * 8, echo: beat84 * 0.75, build(mx, b) {
      const s = b / 4;
      const TUNE = [
        [0, 74, 4], [4, 73, 2], [6, 71, 2], [8, 69, 6], [14, 66, 2],
        [16, 66, 3], [19, 69, 1], [20, 71, 4], [24, 74, 4], [28, 73, 4]
      ];
      TUNE.forEach(([at, n, len]) => fiddle(mx, at * s, n, len * s * 0.95));
      [50, 54, 57, 61].forEach((n, i) => epiano(mx, i * 0.02, n + 12, 0.05));
      [47, 50, 54, 57].forEach((n, i) => epiano(mx, 4 * b + i * 0.02, n + 12, 0.05));
    } },
    // Kalimba over G major 7, A sus and home to D.
    kalimba: { len: 5.6, echo: 0.47, build(mx) {
      const s = 0.31;
      const notes = [67, 71, 74, 78, 69, 74, 76, 79, 74, 78, 81, 86];
      notes.forEach((n, i) => kalimba(mx, i * s, n, i % 4 === 0 ? 0.16 : 0.12));
      kalimba(mx, 12 * s + 0.15, 74, 0.1);
    } },
    // Slow, low chimes washing in and out.
    tide: { len: 6.4, echo: 0.8, build(mx) {
      [[0, 69], [0.8, 74], [1.6, 78], [3.2, 76], [4.0, 71]].forEach(([at, n]) => chime(mx, at, n));
    } },
    // A soft chiptune twinkle through a B minor 9, twice.
    firefly: { len: 4.2, echo: 0.33, build(mx) {
      const s = 0.09;
      const up = [71, 74, 78, 81, 85, 81, 78, 74];
      up.forEach((n, i) => chip(mx, i * s, n + 12));
      up.forEach((n, i) => chip(mx, 2.1 + i * s, n + 7, 0.08));
    } }
  };

  // ---------- effects ----------
  function echoFx(x, delay, fb) {
    const D = Math.round(delay * R), out = new Float32Array(x.length), line = new Float32Array(x.length);
    let lp = 0;
    for (let i = 0; i < x.length; i++) {
      const d = i >= D ? line[i - D] : 0;
      lp += 0.45 * (d - lp);                   // each repeat a little darker
      line[i] = x[i] + fb * lp;
      out[i] = lp;
    }
    return out;
  }
  function reverbFx(x) {
    const combs = [277, 311, 337, 359].map((d) => ({ d, buf: new Float32Array(d), i: 0, lp: 0 }));
    const aps = [97, 37].map((d) => ({ d, buf: new Float32Array(d), i: 0 }));
    const out = new Float32Array(x.length);
    for (let n = 0; n < x.length; n++) {
      let y = 0;
      for (const c of combs) {
        const v = c.buf[c.i];
        c.lp += 0.35 * (v - c.lp);
        c.buf[c.i] = x[n] * 0.2 + c.lp * 0.86;
        c.i = (c.i + 1) % c.d;
        y += v;
      }
      for (const a of aps) {
        const v = a.buf[a.i];
        a.buf[a.i] = y + v * 0.5;
        y = v - y * 0.5;
        a.i = (a.i + 1) % a.d;
      }
      out[n] = y;
    }
    return out;
  }
  const triple = (a) => { const o = new Float32Array(a.length * 3); o.set(a, 0); o.set(a, a.length); o.set(a, a.length * 2); return o; };

  const cache = {};
  function render(name) {
    if (!TONES[name]) name = 'glass';
    if (cache[name]) return cache[name];
    const tone = TONES[name];
    const mx = mix(tone.len);
    tone.build(mx, tone.beat || tone.len / 8);
    const N = mx.N;
    const dry = triple(mx.dry), echoIn = triple(mx.echo);
    const echoed = echoFx(echoIn, tone.echo, 0.38);
    const revIn = triple(mx.rev);
    for (let i = 0; i < revIn.length; i++) revIn[i] += echoed[i] * 0.5;
    const wet = reverbFx(revIn);
    const out = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const j = i + N;
      out[i] = dry[j] + echoed[j] * 0.45 + wet[j] * 0.55;
    }
    // Even loudness across tones, then a soft limit on the peaks.
    let sum = 0;
    for (const v of out) sum += v * v;
    const g = 0.17 / Math.sqrt(sum / N || 1);
    for (let i = 0; i < N; i++) {
      const v = out[i] * g, a = Math.abs(v);
      out[i] = a < 0.6 ? v : Math.sign(v) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38));
    }
    return (cache[name] = out);
  }

  window.OrbitTones = { RATE: R, names: Object.keys(TONES), render };
})();
