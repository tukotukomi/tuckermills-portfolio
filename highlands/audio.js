// Hearth & Highlands sound: an original pipe air and the game's sound effects,
// synthesized live with WebAudio (no audio files), in the manner of Farm Hop's music.js.
//
// The music: a slow air in 3/4 on the Great Highland pipe's nine-note scale (low G to
// high A, Mixolydian on A), played by a chanter that never stops sounding (like real
// pipes) with high-G gracenotes, over three drones (bass A and two tenors), a soft harp
// (clarsach) and a gentle bodhran. 96 BPM, 48 bars = 90 s, on a loop:
//   A (theme) · A' (variation) · B (rising) · B' · A (with harp) · coda (fades to drones).
//
// Browsers only allow sound after a tap or key press, so nothing plays until then.

const KEY = "highlands.audio";
const prefs = (() => {
  try { return { music: true, sfx: true, volume: 0.6, song: "pipes", ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { music: true, sfx: true, volume: 0.6 }; }
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} };
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- the tune ----------
// Pipe scale as MIDI: low G 67, A 69, B 71, C# 73, D 74, E 76, F# 78, high G 79, high A 81.
// Per bar: [eighth (0-5), note, length in eighths]. An empty bar is a rest.
const T = (...notes) => notes;
const A1 = [
  T([0, 69, 4], [4, 71, 1], [5, 73, 1]), T([0, 76, 3], [3, 74, 1], [4, 73, 2]), T([0, 71, 2], [2, 69, 2], [4, 67, 2]), T([0, 69, 6]),
  T([0, 73, 2], [2, 76, 2], [4, 81, 2]), T([0, 78, 3], [3, 76, 1], [4, 74, 2]), T([0, 73, 2], [2, 71, 2], [4, 73, 1], [5, 76, 1]), T([0, 69, 6]),
];
const A2 = [
  T([0, 69, 2], [2, 73, 2], [4, 76, 2]), T([0, 78, 4], [4, 76, 2]), T([0, 74, 2], [2, 73, 2], [4, 71, 2]), T([0, 73, 4], [4, 69, 2]),
  T([0, 67, 2], [2, 71, 2], [4, 74, 2]), T([0, 76, 3], [3, 74, 1], [4, 73, 2]), T([0, 71, 2], [2, 69, 1], [3, 71, 1], [4, 67, 2]), T([0, 69, 6]),
];
const B1 = [
  T([0, 76, 2], [2, 81, 4]), T([0, 79, 2], [2, 78, 2], [4, 76, 2]), T([0, 78, 4], [4, 74, 2]), T([0, 76, 6]),
  T([0, 81, 2], [2, 79, 2], [4, 78, 2]), T([0, 76, 2], [2, 73, 2], [4, 76, 2]), T([0, 74, 2], [2, 71, 2], [4, 73, 1], [5, 74, 1]), T([0, 76, 6]),
];
const B2 = [
  T([0, 76, 2], [2, 81, 3], [5, 79, 1]), T([0, 78, 2], [2, 81, 2], [4, 78, 2]), T([0, 76, 3], [3, 73, 1], [4, 69, 2]), T([0, 71, 6]),
  T([0, 73, 2], [2, 74, 2], [4, 76, 2]), T([0, 78, 2], [2, 76, 2], [4, 73, 2]), T([0, 71, 2], [2, 67, 2], [4, 71, 2]), T([0, 69, 6]),
];
const CODA = [T([0, 81, 6]), T([0, 79, 3], [3, 76, 3]), T([0, 73, 6]), T([0, 69, 6]), T(), T(), T(), T()];
const TUNE = [...A1, ...A2, ...B1, ...B2, ...A1, ...CODA];
const BARS = TUNE.length; // 48
// Harp chord per bar: a root (MIDI, low) and whether it's major (3rd above) or minor.
const chordFor = (bar) => {
  const first = (TUNE[bar][0] || [0, 69])[1] % 12;
  // A / C# / E -> A major; B / G / D -> G major; F# -> D major; otherwise A
  return { 9: [45, 4], 1: [45, 4], 4: [45, 4], 11: [43, 4], 7: [43, 4], 2: [50, 4], 6: [50, 4] }[first] || [45, 4];
};

// ---------- the war drums ----------
// A pipe-band drum corps, no pipes: 2/4 at 96 BPM, 72 bars = 90 s, on a loop. Each bar is
// a string of eight sixteenths. Snare: S accent, s tap, f flam, r press roll, R swelling
// roll, c rim click. Tenors: h/m/l (high, middle, low drum). Bass: B, b (soft).
// Sections: a heartbeat intro, the street march, tenor flourishes, a quiet break,
// a rolling build, and the full finale.
const MARCH_SN = ["f.ss.sS.", "S.s.rrS.", "f.ssf.s.", "rrrrS.S."];
const DRUM_PARTS = [
  { bars: 8, vol: 0.6, rise: 0.25,
    snare: ["........", "........", "........", "........", "c...c...", "c...c.c.", "RRRRRRRR", "RRRRRRS."],
    tenor: ["........", "........", "........", "........", "........", "........", "l.......", "l.m.h..."],
    bass: ["B...b...", "B...b...", "B...b...", "B...b...", "B...b...", "B...b...", "B...B...", "B.B.B..."] },
  { bars: 16, vol: 0.95,
    snare: MARCH_SN,
    tenor: ["h.......", "....m...", "h...l...", "h.m.l.h."],
    bass: ["B...B...", "B...B...", "B...B...", "B.B.B..."] },
  { bars: 16, vol: 0.85,
    snare: ["s.s.s.s.", "s..ss.s.", "s.s.s.s.", "s..ss.rr"],
    tenor: ["h.m.l.m.", "h.h.m.l.", "m.l.m.h.", "l...l..."],
    bass: ["B.......", "B...b...", "B.......", "B...B..."] },
  { bars: 8, vol: 0.6,
    snare: ["..c...c.", "..c...c.", "..c...c.", "..c.c.c.", "..c...c.", "..c...c.", "..c.c.c.", "......rr"],
    tenor: ["........"],
    bass: ["B..b....", "B..b....", "B..b....", "B..b...."] },
  { bars: 8, vol: 0.7, rise: 0.4,
    snare: ["r.r.r.r.", "r.r.r.r.", "r.r.r.r.", "rrr.rrr.", "rrrrrrrr", "rrrrrrrr", "RRRRRRRR", "RRRRS.S."],
    tenor: ["........", "........", "........", "........", "l.m.h.m.", "l.m.h.m.", "l.m.h.m.", "h.h.h..."],
    bass: ["B...B...", "B...B...", "B...B...", "B...B...", "B.B.B.B.", "B.B.B.B.", "B.B.B.B.", "B.B.B..."] },
  { bars: 16, vol: 1.05,
    snare: [...MARCH_SN.slice(0, 3), "rrrrS.S.", ...MARCH_SN.slice(0, 3), "RRRRS.S.", ...MARCH_SN, "f.ssf.s.", "S.s.rrS.", "rrrrrrrr", "S.S.S..."],
    tenor: ["h.m.l.h.", "h...m...", "h.m.l.m.", "h.h.l.l."],
    bass: ["B.b.B.b.", "B...B...", "B.b.B.b.", "B.B.B..."] },
];
const DRUM_BARS = DRUM_PARTS.reduce((a, p) => a + p.bars, 0); // 72
function drumPart(bar) {
  for (const p of DRUM_PARTS) {
    if (bar < p.bars) return [p, bar];
    bar -= p.bars;
  }
  return [DRUM_PARTS[0], 0];
}
const SONGS = {
  pipes: { step: 60 / 96 / 2, steps: BARS * 6 },       // eighth notes, 48 bars of 3/4
  drums: { step: 60 / 96 / 4, steps: DRUM_BARS * 8 },  // sixteenth notes, 72 bars of 2/4
};

export function createAudio() {
  let ctx = null, master, musicBus, sfxBus, verb, started = false, playing = false;
  let chanter = null, timer = null, step = 0, next = 0;
  const BPM = 96, STEP = 60 / BPM / 2; // one eighth note

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); // keeps sudden drums from clipping on phones
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = prefs.sfx ? 0.8 : 0;
    musicBus.connect(master);
    sfxBus.connect(master);
    verb = ctx.createConvolver();
    verb.buffer = impulse(ctx, 2.2);
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.32;
    verb.connect(verbOut).connect(master);
    return ctx;
  }
  const out = (bus, wet = 0.25) => {
    const g = ctx.createGain();
    g.connect(bus);
    if (wet) {
      const s = ctx.createGain();
      s.gain.value = wet;
      g.connect(s).connect(verb);
    }
    return g;
  };

  // ---------- voices ----------
  // The chanter: a bright reed (saw + square) through two vowel-like resonances.
  function makeChanter(dest, level = 0.11) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = "sawtooth";
    o2.type = "square";
    o2.detune.value = 4;
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    f1.type = "peaking"; f1.frequency.value = 1150; f1.Q.value = 1.4; f1.gain.value = 9;
    f2.type = "peaking"; f2.frequency.value = 2600; f2.Q.value = 2; f2.gain.value = 6;
    lp.type = "lowpass"; lp.frequency.value = 3600;
    const amp = ctx.createGain();
    amp.gain.value = 0;
    o1.connect(mix); o2.connect(mix);
    mix.connect(f1).connect(f2).connect(lp).connect(amp).connect(dest);
    const t = ctx.currentTime;
    o1.start(t); o2.start(t);
    return {
      note(m, at) { for (const o of [o1, o2]) o.frequency.setValueAtTime(hz(m), at); },
      // A gracenote: a flick up to high G (or high A over G) just before the note.
      // oct: a phrase played octaves away (-12: one lower) takes its flicks with it.
      grace(m, at, oct = 0) {
        const g = (m - oct >= 79 ? 81 : 79) + oct;
        for (const o of [o1, o2]) { o.frequency.setValueAtTime(hz(g), at - 0.045); o.frequency.setValueAtTime(hz(m), at); }
      },
      level(v, at, tc = 0.08) { amp.gain.setTargetAtTime(v * level, at, tc); },
      stop(at) { amp.gain.setTargetAtTime(0, at, 0.1); o1.stop(at + 1); o2.stop(at + 1); },
    };
  }
  function makeDrones(dest, level = 0.045) {
    const g = ctx.createGain();
    g.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900;
    lp.connect(g).connect(dest);
    const os = [[45, 0], [57, -3], [57, 3]].map(([m, d]) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = hz(m);
      o.detune.value = d;
      o.connect(lp);
      o.start();
      return o;
    });
    return {
      level(v, at, tc = 0.6) { g.gain.setTargetAtTime(v * level, at, tc); },
      stop(at) { g.gain.setTargetAtTime(0, at, 0.2); os.forEach((o) => o.stop(at + 1.5)); },
    };
  }
  function pluck(m, at, dest, vol = 0.12, decay = 1.4, type = "triangle") {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = hz(m);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, at + decay);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + decay + 0.05);
  }
  let noise = null;
  function noiseBuf() {
    if (noise) return noise;
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  }
  function burst(at, dest, { vol = 0.2, dur = 0.08, freq = 1800, q = 0.8, type = "bandpass" } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(at, Math.random() * 0.5);
    s.stop(at + dur + 0.02);
  }
  function thump(at, dest, { vol = 0.5, from = 120, to = 45, dur = 0.35 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur * 0.8);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  // ---------- the music ----------
  let mOut = null, drones = null, harpOut = null, drumOut = null;
  const song = () => (prefs.song === "drums" ? SONGS.drums : SONGS.pipes);
  function playStep(k, at) {
    if (song() === SONGS.drums) return playDrums(k, at);
    return playPipes(k, at);
  }
  function playPipes(k, at) {
    const bar = Math.floor(k / 6) % BARS, e = k % 6;
    const notes = TUNE[bar];
    // Chanter: sound through the tune, rest in the empty bars of the coda.
    const n = notes.find((x) => x[0] === e);
    if (n) {
      chanter.level(1, at - 0.02);
      const prev = e === 0 ? (TUNE[(bar + BARS - 1) % BARS].slice(-1)[0] || [])[1] : (notes.find((x) => x[0] + x[2] === e) || [])[1];
      if (prev === n[1] || e === 0) chanter.grace(n[1], at); // repeated notes are split with a gracenote
      else chanter.note(n[1], at);
    } else if (!notes.length && e === 0) chanter.level(0, at, 0.4);
    // Harp: a rolling arpeggio, louder in the theme's return and the coda.
    const [root] = chordFor(bar);
    const arp = [0, 7, 12, 16, 12, 7][e];
    const harpVol = bar >= 32 ? 0.07 : bar >= 8 ? 0.045 : 0.03;
    pluck(root + arp, at, harpOut, harpVol, 1.6);
    // Bodhran: a soft heartbeat on the first beat, a lighter tap on the third.
    if (bar < 44) {
      if (e === 0) thump(at, drumOut, { vol: 0.16, from: 95, to: 50, dur: 0.4 });
      if (e === 4) thump(at, drumOut, { vol: 0.07, from: 140, to: 70, dur: 0.2 });
    }
  }
  // ---------- the war drums: a pipe-band drum corps, no pipes ----------
  // Snares (side drums) with flams and press rolls, three tuned tenor drums and the bass.
  function snare(at, vol, accent = false) {
    burst(at, drumOut, { vol: vol * (accent ? 0.5 : 0.32), dur: accent ? 0.16 : 0.11, freq: 2300, q: 0.7 });
    burst(at, drumOut, { vol: vol * 0.18, dur: 0.05, freq: 5200, q: 0.5, type: "highpass" });
    pluck(54, at, drumOut, vol * 0.22, 0.08, "triangle"); // the drum's body
  }
  function roll(at, dur, vol, swell = 0) {
    for (let t0 = 0; t0 < dur; t0 += 0.031) {
      const v = vol * (0.45 + 0.25 * Math.random()) * (1 + swell * (t0 / dur));
      burst(at + t0, drumOut, { vol: v * 0.3, dur: 0.05, freq: 2400, q: 0.6 });
    }
  }
  const TENOR = { h: 196, m: 147, l: 110 };
  function tenor(at, which, vol) {
    const f = TENOR[which], o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f * 1.35, at);
    o.frequency.exponentialRampToValueAtTime(f, at + 0.05);
    g.gain.setValueAtTime(vol * 0.42, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + 0.5);
    o.connect(g).connect(drumOut);
    o.start(at);
    o.stop(at + 0.55);
    burst(at, drumOut, { vol: vol * 0.08, dur: 0.04, freq: 900, q: 1 });
  }
  function bass(at, vol) {
    thump(at, drumOut, { vol: vol * 0.7, from: 92, to: 44, dur: 0.6 });
    burst(at, drumOut, { vol: vol * 0.07, dur: 0.05, freq: 300, q: 1, type: "lowpass" });
  }
  function rim(at, vol) {
    burst(at, drumOut, { vol: vol * 0.16, dur: 0.025, freq: 4200, q: 2 });
    pluck(90, at, drumOut, vol * 0.05, 0.03, "square");
  }
  function playDrums(k, at) {
    const bar = Math.floor(k / 8) % DRUM_BARS, s = k % 8;
    const [part, i] = drumPart(bar);
    const vol = part.vol + (part.rise || 0) * (i / part.bars);
    const sn = part.snare[i % part.snare.length][s], te = part.tenor[i % part.tenor.length][s], bd = part.bass[i % part.bass.length][s];
    const step16 = song().step;
    if (sn === "S") snare(at, vol, true);
    else if (sn === "s") snare(at, vol * 0.7);
    else if (sn === "f") { snare(at - 0.024, vol * 0.35); snare(at, vol, true); } // flam: a grace stroke just before
    else if (sn === "r") roll(at, step16, vol * 0.8);
    else if (sn === "R") roll(at, step16, vol, 0.8);
    else if (sn === "c") rim(at, vol);
    if (te !== ".") tenor(at, te, vol);
    if (bd === "B") bass(at, vol);
    else if (bd === "b") bass(at, vol * 0.55);
  }

  // The current song's step length, loop length and voices.
  function tick() {
    if (next < ctx.currentTime - 0.2) next = ctx.currentTime + 0.05; // fell behind (tab hidden): carry on from now
    while (next < ctx.currentTime + 0.3) {
      playStep(step, next);
      next += song().step;
      step = (step + 1) % song().steps;
    }
  }
  function startMusic() {
    if (playing || !ensure() || !prefs.music) return;
    playing = true;
    mOut = out(musicBus, 0.35);
    harpOut = out(musicBus, 0.45);
    drumOut = out(musicBus, song() === SONGS.drums ? 0.18 : 0.1);
    chanter = drones = null;
    if (song() === SONGS.pipes) {
      chanter = makeChanter(mOut);
      drones = makeDrones(mOut);
      drones.level(1, ctx.currentTime);
    }
    musicBus.gain.setTargetAtTime(prefs.volume * 0.55, ctx.currentTime, 1.5);
    step = 0;
    next = ctx.currentTime + 0.4;
    timer = setInterval(tick, 50);
    tick();
  }
  function stopMusic() {
    if (!playing) return;
    playing = false;
    clearInterval(timer);
    const t = ctx.currentTime;
    musicBus.gain.setTargetAtTime(0, t, 0.3);
    if (chanter) chanter.stop(t + 0.6);
    if (drones) drones.stop(t + 0.6);
  }
  // Duck the music under a big moment.
  function duck(secs) {
    if (!playing) return;
    const t = ctx.currentTime, v = prefs.volume * 0.55;
    musicBus.gain.setTargetAtTime(v * 0.25, t, 0.05);
    musicBus.gain.setTargetAtTime(v, t + secs, 0.6);
  }

  // ---------- sound effects ----------
  const fx = () => (ctx && prefs.sfx && started ? out(sfxBus, 0.2) : null);
  const SFX = {
    tap() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      pluck(84, t, d, 0.05, 0.07, "sine");
      burst(t, d, { vol: 0.03, dur: 0.02, freq: 3000 });
    },
    // One card landing; i makes a run of them climb the pentatonic scale.
    card(i = 0) {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime, pent = [69, 71, 73, 76, 78, 81, 83, 85];
      burst(t, d, { vol: 0.05, dur: 0.04, freq: 2400, q: 1.5 });
      pluck(pent[i % pent.length] + 12, t + 0.01, d, 0.06, 0.5, "triangle");
    },
    // The dice, in step with their animation (table.js showRoll), land = seconds until they
    // come to rest: a clatter as they tumble across, a knock as each first touches down
    // (55% and 58% of the way, as in the keyframes), and a solid clack for each as it
    // settles and the total pops up. land 0: just the clacks. Light on phones: a dozen
    // short blips on the one shared noise buffer, much as the old roll was.
    roll(land = 0.75) {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime, L = land;
      const knock = (at, vol) => burst(at, d, { vol: 0.2 * vol, dur: 0.06, freq: 900, q: 1 });
      const clack = (at, vol) => { knock(at, vol); thump(at, d, { vol: 0.12 * vol, from: 300, to: 160, dur: 0.08 }); };
      if (L > 0) {
        for (let k = 0.08 * L; k < 0.5 * L; k += 0.04 + Math.random() * 0.015)
          burst(t + k, d, { vol: 0.07 + 0.06 * (k / L), dur: 0.03, freq: 2500 + Math.random() * 1500, q: 2 });
        knock(t + 0.55 * L, 0.8);
        knock(t + 0.58 * L, 0.7);
      }
      clack(t + L, 1);
      knock(t + L + 0.03, 0.85);
    },
    build() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      thump(t, d, { vol: 0.35, from: 220, to: 110, dur: 0.12 });
      burst(t, d, { vol: 0.15, dur: 0.06, freq: 700, q: 1.2 });
      thump(t + 0.11, d, { vol: 0.25, from: 200, to: 100, dur: 0.1 });
      pluck(88, t + 0.2, d, 0.05, 0.9, "sine");
      pluck(95, t + 0.2, d, 0.025, 0.7, "sine");
    },
    yourTurn() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      pluck(76, t, d, 0.1, 1.2);
      pluck(81, t + 0.14, d, 0.1, 1.6);
    },
    playCard() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      burst(t, d, { vol: 0.08, dur: 0.25, freq: 4000, q: 0.5, type: "highpass" });
      [81, 85, 88, 93].forEach((m, i) => pluck(m, t + i * 0.06, d, 0.05, 0.8, "sine"));
    },
    trade() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      for (const [k, f] of [[0, 2600], [0.07, 3500]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.06, t + k);
        g.gain.exponentialRampToValueAtTime(0.0005, t + k + 0.25);
        o.connect(g).connect(d);
        o.start(t + k);
        o.stop(t + k + 0.3);
      }
    },
    error() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      thump(t, d, { vol: 0.12, from: 230, to: 170, dur: 0.14 });
    },
    // Gloom drifts in (the robber moves): a cold wind rising and falling, and over it a
    // woman's wordless wail that climbs, then sinks away, with a hollow voice a fifth below.
    // (Still called reiver(): the Reiver was the robber before Gloom.)
    // The Kraken moving (world.js stepKraken keeps the same beats, 2.2 s): a low rumble as
    // it rears, two tentacle slaps, a heavy plunge, bubbles under the water, a burst as it
    // erupts at its new hex with a growl, and two slaps as it settles. All noise and a
    // couple of oscillators, nothing loaded.
    kraken() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      duck(2.6);
      const splash = (at, { vol = 0.3, from = 1500, to = 320, dur = 0.5, weight = 0.35 } = {}) => {
        const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        n.buffer = noiseBuf();
        f.type = "bandpass"; f.Q.value = 0.9;
        f.frequency.setValueAtTime(from, at);
        f.frequency.exponentialRampToValueAtTime(to, at + dur);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol, at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
        n.connect(f).connect(g).connect(d);
        n.start(at, Math.random() * 0.4);
        n.stop(at + dur + 0.05);
        if (weight) thump(at, d, { vol: weight, from: 110, to: 40, dur: dur * 0.8 }); // the body of the water
      };
      const slap = (at) => { // a tentacle smacking the surface: sharp, short, wet
        burst(at, d, { vol: 0.32, dur: 0.07, freq: 2600, q: 1.2 });
        splash(at + 0.01, { vol: 0.16, from: 1900, to: 600, dur: 0.28, weight: 0.12 });
      };
      // The rumble, under it all: a low sawtooth growl through a dark filter.
      const growl = (at, len, vol) => {
        const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(52, at);
        o.frequency.linearRampToValueAtTime(41, at + len);
        lp.type = "lowpass"; lp.frequency.value = 260;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol, at + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0005, at + len);
        o.connect(lp).connect(g).connect(d);
        o.start(at);
        o.stop(at + len + 0.05);
      };
      growl(t, 0.9, 0.12);
      slap(t + 0.11);
      slap(t + 0.29);
      splash(t + 0.6, { vol: 0.42, from: 1300, to: 180, dur: 0.75, weight: 0.55 }); // the plunge
      for (let i = 0; i < 6; i++) { // bubbles coming up
        const at = t + 0.85 + i * 0.06 + Math.random() * 0.03, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(260 + Math.random() * 260, at);
        o.frequency.exponentialRampToValueAtTime(700 + Math.random() * 400, at + 0.06);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.05, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0005, at + 0.07);
        o.connect(g).connect(d);
        o.start(at);
        o.stop(at + 0.08);
      }
      splash(t + 1.24, { vol: 0.4, from: 900, to: 2200, dur: 0.6, weight: 0.45 }); // the eruption
      growl(t + 1.26, 0.8, 0.16);
      slap(t + 1.67);
      slap(t + 1.9);
    },
    reiver() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      duck(2.6);
      // The wind: looped noise through a slowly sweeping band.
      const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
      n.buffer = noiseBuf();
      n.loop = true;
      nf.type = "bandpass"; nf.Q.value = 0.7;
      nf.frequency.setValueAtTime(380, t);
      nf.frequency.linearRampToValueAtTime(950, t + 1.1);
      nf.frequency.linearRampToValueAtTime(300, t + 2.6);
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.07, t + 0.9);
      ng.gain.linearRampToValueAtTime(0.0001, t + 2.7);
      n.connect(nf).connect(ng).connect(d);
      n.start(t);
      n.stop(t + 2.8);
      // The wail: a sine and a soft triangle, a little apart, with a slow tremble.
      const lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = "lowpass"; lp.frequency.value = 2200;
      g.gain.setValueAtTime(0.0001, t + 0.2);
      g.gain.linearRampToValueAtTime(0.06, t + 0.6);
      g.gain.setValueAtTime(0.06, t + 1.4);
      g.gain.linearRampToValueAtTime(0.0001, t + 2.6);
      lp.connect(g).connect(d);
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 5.2; depth.gain.value = 7;
      lfo.connect(depth);
      for (const [type, m, vol] of [["sine", 74, 1], ["triangle", 74.1, 0.5], ["sine", 67, 0.45]]) {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(hz(m - 2), t + 0.2);
        o.frequency.linearRampToValueAtTime(hz(m + 3), t + 0.9); // up...
        o.frequency.linearRampToValueAtTime(hz(m + 1), t + 1.4);
        o.frequency.linearRampToValueAtTime(hz(m - 7), t + 2.6); // ...and sinking away
        depth.connect(o.frequency);
        og.gain.value = vol;
        o.connect(og).connect(lp);
        o.start(t + 0.2);
        o.stop(t + 2.7);
      }
      lfo.start(t + 0.2);
      lfo.stop(t + 2.7);
      thump(t + 0.15, d, { vol: 0.25, from: 70, to: 35, dur: 0.9 }); // a low, cold thud as she arrives
    },
    // Tempest beaten off: a snare roll and a short battle phrase on the pipes, pitched low.
    // (This was the Reiver's call, before Gloom; now it's the islanders' cheer of victory.)
    tempestBeaten() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      duck(2.2);
      for (let i = 0; i < 14; i++) burst(t + i * 0.04 * (1 - i / 30), d, { vol: 0.07 + i * 0.006, dur: 0.05, freq: 1800, q: 0.7 });
      const c = makeChanter(d, 0.13), dr = makeDrones(d, 0.05);
      dr.level(1, t, 0.05);
      // An octave below the chanter's own range, so it doesn't shrill.
      [[69, 0.5], [67, 0.72], [64, 0.86], [69, 1.0], [57, 1.25]].forEach(([m, k]) => (k === 0.5 ? c.note(m, t + k) : c.grace(m, t + k, -12)));
      c.level(1, t + 0.48, 0.02);
      c.stop(t + 1.9);
      dr.stop(t + 1.9);
      thump(t + 0.5, d, { vol: 0.4 });
    },
    // Tempest draws one step nearer: thunder rolling in the distance. (Still called
    // longships(): the longships were the raiders before Tempest.)
    longships() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = noiseBuf();
      n.loop = true;
      f.type = "lowpass"; f.Q.value = 0.5;
      f.frequency.setValueAtTime(120, t);
      f.frequency.linearRampToValueAtTime(320, t + 0.5);
      f.frequency.linearRampToValueAtTime(90, t + 2.2);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.35);
      for (const k of [0.7, 1.1, 1.5]) g.gain.linearRampToValueAtTime(0.12 + Math.random() * 0.1, t + k); // rolling
      g.gain.linearRampToValueAtTime(0.0001, t + 2.4);
      n.connect(f).connect(g).connect(d);
      n.start(t);
      n.stop(t + 2.5);
    },
    // Tempest strikes: a crack of lightning, a great boom, and his roar under the thunder.
    attack() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      duck(3.5);
      burst(t, d, { vol: 0.5, dur: 0.18, freq: 3200, q: 0.4, type: "highpass" }); // the crack
      burst(t + 0.03, d, { vol: 0.3, dur: 0.3, freq: 1400, q: 0.5 });
      thump(t + 0.05, d, { vol: 0.7, from: 90, to: 30, dur: 1.2 }); // the boom
      // The roar: a rough, falling growl with a shudder in it.
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      o.type = "sawtooth"; o2.type = "square";
      o.frequency.setValueAtTime(140, t + 0.35); o.frequency.exponentialRampToValueAtTime(62, t + 1.9);
      o2.frequency.setValueAtTime(143, t + 0.35); o2.frequency.exponentialRampToValueAtTime(60, t + 1.9);
      lfo.frequency.value = 23; depth.gain.value = 9;
      lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency);
      lp.type = "lowpass"; lp.frequency.setValueAtTime(900, t + 0.35); lp.frequency.linearRampToValueAtTime(350, t + 1.9);
      g.gain.setValueAtTime(0.0001, t + 0.35);
      g.gain.linearRampToValueAtTime(0.12, t + 0.55);
      g.gain.linearRampToValueAtTime(0.0001, t + 2.0);
      o.connect(lp); o2.connect(lp); lp.connect(g).connect(d);
      for (const x of [o, o2, lfo]) { x.start(t + 0.35); x.stop(t + 2.1); }
      setTimeout(() => SFX.longships(), 900); // and the thunder rolling away after
    },
    win() {
      const d = fx(); if (!d) return;
      const t = ctx.currentTime;
      duck(4);
      const c = makeChanter(d, 0.13), dr = makeDrones(d, 0.06);
      dr.level(1, t, 0.05);
      [[69, 0], [73, 0.35], [76, 0.7], [81, 1.05], [79, 1.6], [81, 1.8]].forEach(([m, k]) => c.grace(m, t + 0.1 + k));
      c.level(1, t + 0.05, 0.02);
      c.stop(t + 3.4);
      dr.stop(t + 3.6);
      [0, 0.35, 0.7, 1.05].forEach((k) => thump(t + 0.1 + k, d, { vol: 0.4 }));
    },
  };

  // Sound starts with the first tap or key press anywhere.
  const unlock = () => {
    if (started) return;
    if (!ensure()) return;
    started = true;
    ctx.resume();
    if (prefs.music) startMusic();
  };
  addEventListener("pointerdown", unlock, { capture: true });
  addEventListener("keydown", unlock, { capture: true });
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  return {
    ...SFX,
    get prefs() { return { ...prefs }; },
    setMusic(on) {
      prefs.music = !!on;
      save();
      if (on && started) startMusic(); else stopMusic();
    },
    setSfx(on) {
      prefs.sfx = !!on;
      save();
      if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
    },
    // "pipes" (the slow air) or "drums" (the war drums). Starts the new one from its opening.
    setSong(name) {
      prefs.song = name === "drums" ? "drums" : "pipes";
      save();
      if (playing) {
        stopMusic();
        setTimeout(startMusic, 450);
      }
    },
    setVolume(v) {
      prefs.volume = Math.max(0, Math.min(1, v));
      save();
      if (ctx && playing) musicBus.gain.setTargetAtTime(prefs.volume * 0.55, ctx.currentTime, 0.2);
    },
  };
}

// A soft stereo reverb tail: decaying noise, like a stone hall.
function impulse(ctx, secs) {
  const len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return b;
}
