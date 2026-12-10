/* Orbit Timer
 *
 * How it rings with the screen locked: iOS freezes a web app's JavaScript soon
 * after the phone locks, so a setTimeout can't sound an alarm. An <audio>
 * element keeps playing, though. So whenever a timer runs, we build one WAV
 * track that is silence for exactly as long as the soonest timer has left and
 * then the alarm, and start it playing from the tap that started the timer.
 * The alarm is baked into the track, so it sounds on time with no JavaScript
 * running at all. Every change (new timer, pause, restart, stop) happens on a
 * tap, which is what iOS needs to let us swap the track and keep playing.
 */
(() => {
  'use strict';

  const RATE = 8000;            // 8-bit mono 8 kHz: 8 KB per second of track
  const MAX_BAKE = 3 * 3600;    // longest silence we bake (~86 MB); longer timers re-arm later
  const ALARM_SEC = 600;        // ring for ten minutes if nobody answers
  const OVERDUE_FORGET = 60 * 60 * 1000;
  const KEY = 'orbit-timer-v1';
  const PRESETS = [60, 180, 300, 600, 900, 1200, 1800, 2700, 3600];

  // ---------- strings ----------
  const L = {
    en: {
      newTimer: 'New timer', settings: 'Settings', start: 'Start', timesUp: 'Orbit complete', silenced: 'Silenced', bigView: 'Big view', solar: 'Solar system', oStars: 'Stars', oSize: 'Star size', oBodies: 'Bodies',
      solarNote: 'In the big view, the cyan body makes one full orbit over the timer. Short timers spin fast; long ones drift.',
      timerVis: 'Transparent Timer', timerVisNote: 'At 100% the big view always shows the time. Lower it and the time fades into the sky over the first 10 seconds, down to this level, and comes back for the last 10. Tap to peek.',
      flyNote: 'In the big view, you ride one of the planets, first person: a different one each time you start a timer. It makes one full orbit as the timer runs, back through the start gate at zero.',
      vClassic: 'Classic Orbit', vFlying: 'Flying Orbit', exitBig: 'Exit big view', pause: 'Pause', resume: 'Resume', update: 'Update ready · tap to refresh', restart: 'Restart',
      plusMin: '+1 min', stop: 'Stop', paused: 'Paused', tapStart: 'Tap to start', tapRestart: 'Tap to restart',
      endsAt: 'ends {0}', labelPh: 'Label (optional)', sound: 'Alarm sound', awake: 'Keep screen on while timing',
      arm: 'Tap to arm the alarm sound', tipsTitle: 'Ringing on the lock screen', of: '{0} of {1}',
      toneNames: { glass: 'Glass Bells', drift: 'Drift', aurora: 'Aurora', musicbox: 'Music Box', banjo: 'Banjo Roll', hop: 'Hop', fiddle: 'Porch Fiddle', kalimba: 'Kalimba', tide: 'Tide', firefly: 'Firefly' },
      min: 'min', hr: 'hr', sec: 'sec', timer: 'Timer',
      tips: [
        'Add this page to your Home Screen (Share → Add to Home Screen) and open it from there.',
        'Locking the phone is fine. Don’t swipe the app away in the app switcher — that stops the alarm.',
        'The alarm plays through your media volume, even with the ringer switch on silent. Keep the volume up.',
        'Music or video from another app takes over the audio and silences the alarm. Starting a timer pauses other audio.',
        'Your lock screen shows Orbit as “Now Playing”. Its ⏭ button restarts a ringing timer; ⏸ silences it.',
        'If Orbit is on screen when a timer rings, tap anywhere or press the side button to silence it. (The volume buttons can’t: iPhone doesn’t tell web apps about them.) If the phone was already locked, use ⏸ on the lock screen.'
      ]
    },
    es: {
      newTimer: 'Nuevo temporizador', settings: 'Ajustes', start: 'Iniciar', timesUp: 'Órbita completa', silenced: 'Silenciado', bigView: 'Vista grande', solar: 'Sistema solar', oStars: 'Estrellas', oSize: 'Tamaño de estrella', oBodies: 'Cuerpos',
      solarNote: 'En la vista grande, el cuerpo cian da una órbita completa durante el temporizador. Los cortos giran rápido; los largos, despacio.',
      timerVis: 'Temporizador transparente', timerVisNote: 'Al 100 % la vista grande siempre muestra la hora. Si lo bajas, el tiempo se funde con el cielo durante los primeros 10 segundos, hasta este nivel, y vuelve en los últimos 10. Toca para verlo.',
      flyNote: 'En la vista grande, viajas en primera persona sobre uno de los planetas: uno distinto cada vez que inicias un temporizador. Da una órbita completa mientras corre el tiempo y vuelve a cruzar la puerta de salida en cero.',
      vClassic: 'Órbita clásica', vFlying: 'Órbita en vuelo', exitBig: 'Salir de la vista grande', pause: 'Pausar', resume: 'Reanudar', update: 'Nueva versión · toca para actualizar', restart: 'Reiniciar',
      plusMin: '+1 min', stop: 'Detener', paused: 'En pausa', tapStart: 'Toca para iniciar', tapRestart: 'Toca para reiniciar',
      endsAt: 'termina {0}', labelPh: 'Etiqueta (opcional)', sound: 'Sonido de alarma', awake: 'Pantalla encendida mientras cuenta',
      arm: 'Toca para activar el sonido', tipsTitle: 'Sonar con la pantalla bloqueada', of: '{0} de {1}',
      toneNames: { glass: 'Campanas de cristal', drift: 'Deriva', aurora: 'Aurora', musicbox: 'Caja de música', banjo: 'Banjo', hop: 'Saltitos', fiddle: 'Violín del porche', kalimba: 'Kalimba', tide: 'Marea', firefly: 'Luciérnaga' },
      min: 'min', hr: 'h', sec: 's', timer: 'Temporizador',
      tips: [
        'Añade esta página a tu pantalla de inicio (Compartir → Añadir a inicio) y ábrela desde allí.',
        'Puedes bloquear el teléfono. No cierres la app en el selector de apps: eso detiene la alarma.',
        'La alarma usa el volumen multimedia, incluso en modo silencio. Mantén el volumen alto.',
        'La música o el vídeo de otra app toma el audio y silencia la alarma. Iniciar un temporizador pausa otro audio.',
        'La pantalla bloqueada muestra Orbit en «Reproduciendo». ⏭ reinicia el temporizador que suena; ⏸ lo silencia.',
        'Si Orbit está en pantalla cuando suena un temporizador, toca en cualquier parte o pulsa el botón lateral para silenciarlo. (Los botones de volumen no pueden: el iPhone no se los comunica a las apps web.) Si el teléfono ya estaba bloqueado, usa ⏸ en la pantalla bloqueada.'
      ]
    },
    zh: {
      newTimer: '新计时器', settings: '设置', start: '开始', timesUp: '轨道完成', silenced: '已静音', bigView: '大字视图', solar: '太阳系', oStars: '恒星', oSize: '恒星大小', oBodies: '天体',
      solarNote: '在大字视图中，青色天体会在计时期间绕行一整圈。短计时转得快，长计时转得慢。',
      timerVis: '透明计时器', timerVisNote: '设为 100% 时，大字视图始终显示时间。调低后，时间会在开始的 10 秒内淡入星空、降到这个程度，并在最后 10 秒重新出现。轻点即可查看。',
      flyNote: '在大字视图中，你以第一人称乘着其中一颗行星飞行：每次开始计时都会换一颗。计时期间它绕行一整圈，归零时重新穿过起点之门。',
      vClassic: '经典轨道', vFlying: '飞行轨道', exitBig: '退出大字视图', pause: '暂停', resume: '继续', update: '有新版本 · 轻点更新', restart: '重新开始',
      plusMin: '+1 分钟', stop: '停止', paused: '已暂停', tapStart: '轻点开始', tapRestart: '轻点重新开始',
      endsAt: '{0} 结束', labelPh: '标签（可选）', sound: '提示音', awake: '计时时保持屏幕常亮',
      arm: '轻点以启用提示音', tipsTitle: '锁屏时响铃', of: '{0} / {1}',
      toneNames: { glass: '玻璃钟', drift: '漂流', aurora: '极光', musicbox: '音乐盒', banjo: '班卓琴', hop: '蹦跳', fiddle: '门廊小提琴', kalimba: '拇指琴', tide: '潮汐', firefly: '萤火虫' },
      min: '分', hr: '时', sec: '秒', timer: '计时器',
      tips: [
        '将此页面添加到主屏幕（分享 → 添加到主屏幕），并从主屏幕打开。',
        '可以锁屏。不要在应用切换器中把它划掉，否则提示音会停止。',
        '提示音使用媒体音量，静音模式下也会响。请保持音量。',
        '其他应用的音乐或视频会占用音频并使提示音静音。开始计时会暂停其他音频。',
        '锁屏会将 Orbit 显示为“正在播放”。⏭ 重新开始正在响的计时器，⏸ 将其静音。',
        '计时器响起时如果 Orbit 正在屏幕上，轻点任意位置或按侧边按钮即可静音。（音量键不行：iPhone 不会把它们告诉网页应用。）如果手机已经锁屏，请使用锁屏上的 ⏸。'
      ]
    }
  };
  const navLang = (navigator.language || 'en').toLowerCase();
  const lang = navLang.startsWith('es') ? 'es' : navLang.startsWith('zh') ? 'zh' : 'en';
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  const T = (k, ...a) => {
    let s = L[lang][k] ?? L.en[k];
    a.forEach((v, i) => { s = s.replace('{' + i + '}', v); });
    return s;
  };

  // ---------- state ----------
  const defaults = () => ({ timers: [], sound: 'glass', awake: true, recents: [], orrery: { mode: 'flying', stars: 1, size: 3, bodies: 5 }, timerVis: 1 });
  let S = (() => {
    try {
      const o = JSON.parse(localStorage.getItem(KEY));
      if (o && Array.isArray(o.timers)) return Object.assign(defaults(), o);
    } catch (e) { /* fresh start */ }
    return defaults();
  })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };

  S.orrery = Object.assign({ mode: 'flying', stars: 1, size: 3, bodies: 5 }, S.orrery);
  // Flying Orbit is the default. Earlier versions saved 'classic' as the default
  // without anyone choosing it, so switch everyone who hasn't picked one themselves.
  if (!S.orrery.picked) S.orrery.mode = 'flying';
  if (typeof S.timerVis !== 'number') S.timerVis = 1;
  if (!window.OrbitTones.names.includes(S.sound)) S.sound = 'glass';   // the first three tones were retired

  // Timers that finished while the app was closed: ring if recent, otherwise just reset.
  for (const t of S.timers) {
    if (t.status === 'run' && t.end <= Date.now()) {
      if (Date.now() - t.end > OVERDUE_FORGET) { t.status = 'idle'; }
      else { t.status = 'ring'; t.rangAt = t.end; }
    }
  }

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const now = () => Date.now();
  const uid = () => Math.random().toString(36).slice(2, 9);

  const left = (t) => t.status === 'run' ? Math.max(0, t.end - now()) : t.status === 'pause' ? t.left : t.status === 'ring' ? 0 : t.dur;

  function fmt(ms, ceil = true) {
    let s = ceil ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    const p = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
  }
  function words(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const parts = [];
    if (h) parts.push(`${h} ${T('hr')}`);
    if (m) parts.push(`${m} ${T('min')}`);
    if (s) parts.push(`${s} ${T('sec')}`);
    return parts.join(' ') || `0 ${T('sec')}`;
  }
  const clockFmt = new Intl.DateTimeFormat(document.documentElement.lang, { hour: 'numeric', minute: '2-digit' });
  // Time since a timer went off, as a running count past zero: −0:00, −0:01, …
  const overtime = (t, t0) => '−' + fmt(Math.max(0, t0 - t.rangAt), false);
  const labelOf = (t) => t.label || words(Math.round(t.dur / 1000));

  // ---------- alarm sounds (see tones.js) ----------
  // The track is G.711 mu-law: still one byte a sample, but with the quiet detail
  // of 14-bit audio, so soft tones and their reverb tails don't hiss the way plain
  // 8-bit did. If this browser can't decode mu-law WAV we fall back to 8-bit.
  let FORMAT = 'pcm8';
  function mulaw(x) {
    let s = Math.max(-32635, Math.min(32635, Math.round(x * 32767)));
    const sign = s < 0 ? 0x80 : 0;
    if (sign) s = -s;
    s += 0x84;
    let exp = 7;
    for (let mask = 0x4000; (s & mask) === 0 && exp > 0; exp--, mask >>= 1);
    return ~(sign | (exp << 4) | ((s >> (exp + 3)) & 0x0f)) & 0xff;
  }
  function encode(f, gain = 1) {
    const u = new Uint8Array(f.length);
    if (FORMAT === 'ulaw') for (let i = 0; i < f.length; i++) u[i] = mulaw(f[i] * gain);
    else for (let i = 0; i < f.length; i++) u[i] = Math.max(0, Math.min(255, Math.round(128 + 127 * f[i] * gain + (Math.random() - Math.random()) * 0.5)));
    return u;
  }
  // The alarm fades in over its first few loops, then holds at full volume.
  const RAMP = [0.25, 0.4, 0.6, 0.8];
  const alarmCache = {};
  function alarmLoops(name) {
    const key = name + FORMAT;
    if (!alarmCache[key]) {
      const f = window.OrbitTones.render(name);
      alarmCache[key] = { ramp: RAMP.map((g) => encode(f, g)), full: encode(f) };
    }
    return alarmCache[key];
  }

  // ---------- the baked track ----------
  const silentSec = {};
  const silence = () => silentSec[FORMAT] || (silentSec[FORMAT] = new Uint8Array(RATE).fill(FORMAT === 'ulaw' ? 0xff : 0x80));
  function wavHeader(n, format = FORMAT) {
    const ulaw = format === 'ulaw';
    const fmtLen = ulaw ? 18 : 16, size = 12 + 8 + fmtLen + (ulaw ? 12 : 0) + 8;
    const v = new DataView(new ArrayBuffer(size));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, size - 8 + n, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, fmtLen, true); v.setUint16(20, ulaw ? 7 : 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    let o = 36;
    if (ulaw) { v.setUint16(36, 0, true); o = 38; str(o, 'fact'); v.setUint32(o + 4, 4, true); v.setUint32(o + 8, n, true); o += 12; }
    str(o, 'data'); v.setUint32(o + 4, n, true);
    return v.buffer;
  }
  function buildTrack(silenceSec, withAlarm) {
    const parts = [], sil = silence();
    let n = 0;
    const whole = Math.floor(silenceSec);
    for (let i = 0; i < whole; i++) parts.push(sil);
    n += whole * RATE;
    const frac = Math.round((silenceSec - whole) * RATE);
    if (frac > 0) { parts.push(sil.subarray(0, frac)); n += frac; }
    if (withAlarm) {
      const a = alarmLoops(S.sound);
      for (const r of a.ramp) { parts.push(r); n += r.length; }
      const reps = Math.ceil((ALARM_SEC * RATE) / a.full.length);
      for (let i = 0; i < reps; i++) parts.push(a.full);
      n += reps * a.full.length;
    }
    return new Blob([wavHeader(n), ...parts], { type: 'audio/wav' });
  }
  // Can this browser decode mu-law WAV? Safari and Chrome can; check rather than trust.
  (function probe() {
    try {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OAC) return;
      const ctx = new OAC(1, 4410, 44100);
      const bytes = new Uint8Array(RATE / 4);
      for (let i = 0; i < bytes.length; i++) bytes[i] = mulaw(0.5 * Math.sin(i / 3));
      const blobBuf = new Uint8Array(58 + bytes.length);
      blobBuf.set(new Uint8Array(wavHeader(bytes.length, 'ulaw')), 0);
      blobBuf.set(bytes, 58);
      const ok = (b) => {
        const d = b && b.getChannelData(0);
        let peak = 0;
        if (d) for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
        if (peak > 0.3 && peak < 0.7) FORMAT = 'ulaw';
      };
      const p = ctx.decodeAudioData(blobBuf.buffer, ok, () => {});
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* stay on 8-bit */ }
  })();

  const audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  audio.setAttribute('x-webkit-airplay', 'deny');
  // Ignore the ringer switch and play like media (Safari 16.4+).
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ }

  // kind: 'alarm' (silence then alarm), 'hold' (looping silence for timers beyond MAX_BAKE), 'none'
  let track = { url: null, t0: 0, ringAt: Infinity, kind: 'none' };
  let armed = true;

  const loud = (t) => t.status === 'ring' && !t.muted;
  function plan() {
    if (S.timers.some(loud)) return { kind: 'alarm', at: now() };
    const ends = S.timers.filter((t) => t.status === 'run').map((t) => t.end);
    if (!ends.length) return { kind: 'none' };
    const at = Math.min(...ends);
    return { kind: at - now() > MAX_BAKE * 1000 ? 'hold' : 'alarm', at };
  }

  /* ---------- the alarm on a computer ----------
   * Phones need the audio track above: they freeze a web app in the background, so
   * only already-playing audio can sound on time, and iPhone gives audio to one app
   * at a time. A computer needs none of that. Its browser keeps the page running,
   * and it mixes every app's audio, so music elsewhere is never interrupted. So
   * there the timer is just a clock: one timeout for the soonest end (a single
   * timeout fires within about a second even in a background tab), and at zero the
   * chosen tone plays through Web Audio, fading in over its first loops like the
   * track does, until it's answered (or for ten minutes). */
  const PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const pc = {
    ctx: null, timeout: 0, sources: [], sound: null,
    ready() {
      // Browsers only let audio start after a click on the page; any click calls this.
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        // A context made during a click starts out running; one made earlier needs resuming.
        if (this.ctx.state === 'running') setArmed(true);
        else this.ctx.resume().then(() => setArmed(true)).catch(() => {});
      } catch (e) { /* no Web Audio */ }
      return this.ctx;
    },
    sync() {
      clearTimeout(this.timeout);
      const ends = S.timers.filter((t) => t.status === 'run').map((t) => t.end);
      if (ends.length) {
        const wait = Math.max(0, Math.min(...ends) - now()) + 25;
        this.timeout = setTimeout(() => { tick(); this.sync(); }, Math.min(wait, 2 ** 31 - 1));
      }
      if (S.timers.some(loud)) this.ring(); else this.quiet();
      const active = ends.length > 0 || S.timers.some(loud);
      setArmed(!active || (this.ctx && this.ctx.state === 'running'));
    },
    ring() {
      if (this.sources.length && this.sound === S.sound) return;   // already ringing with this tone
      this.quiet();
      const ctx = this.ready();
      if (!ctx) return;
      const f = window.OrbitTones.render(S.sound);
      const loop = (gains) => {
        const buf = ctx.createBuffer(1, f.length * gains.length, RATE), ch = buf.getChannelData(0);
        gains.forEach((g, k) => { for (let i = 0; i < f.length; i++) ch[k * f.length + i] = f[i] * g; });
        return buf;
      };
      const t0 = ctx.currentTime + 0.05;
      const ramp = ctx.createBufferSource(), full = ctx.createBufferSource();
      ramp.buffer = loop(RAMP); full.buffer = loop([1]); full.loop = true;
      ramp.connect(ctx.destination); full.connect(ctx.destination);
      ramp.start(t0);
      full.start(t0 + ramp.buffer.duration);
      full.stop(t0 + ramp.buffer.duration + ALARM_SEC);
      this.sources = [ramp, full];
      this.sound = S.sound;
    },
    quiet() {
      for (const s of this.sources) { try { s.stop(); } catch (e) { /* already stopped */ } }
      this.sources = [];
    }
  };

  function syncAudio() {
    if (!PHONE) return pc.sync();
    const p = plan();
    if (p.kind === 'none') {
      audio.pause();
      if (track.url) { URL.revokeObjectURL(track.url); audio.removeAttribute('src'); audio.load(); }
      track = { url: null, t0: 0, ringAt: Infinity, kind: 'none' };
      setArmed(true);
      updateMedia();
      return;
    }
    const ringingNow = S.timers.some(loud);
    const same = track.kind === p.kind && (p.kind === 'hold' || (ringingNow ? track.ringAt <= now() + 50 : Math.abs(track.ringAt - p.at) < 30));
    if (same && !audio.paused && !audio.ended) { updateMedia(); return; }

    const t0 = now();
    const blob = p.kind === 'hold' ? buildTrack(10, false) : buildTrack(Math.max(0, (p.at - t0) / 1000), true);
    const url = URL.createObjectURL(blob);
    const old = track.url;
    track = { url, t0, ringAt: p.kind === 'hold' ? Infinity : Math.max(t0, p.at), kind: p.kind };
    audio.loop = p.kind === 'hold';
    audio.src = url;
    const pr = audio.play();
    if (pr && pr.then) pr.then(() => { setArmed(true); align(true); }).catch(() => setArmed(false));
    if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
    updateMedia();
  }

  // Keep the track's playhead on the wall clock (loading takes a moment, and a phone
  // call can pause it). A seek is a small audible gap, and iPhone Safari's reported
  // playhead lags when the page is busy, so: only during the silent lead-in (never
  // once the alarm is sounding or about to), never mid-seek, and only for a real
  // drift (a quarter second right after starting a track, a full second otherwise).
  function align(fresh = false) {
    if (track.kind !== 'alarm' || audio.paused || audio.seeking) return;
    const want = (now() - track.t0) / 1000;
    const ringIn = (track.ringAt - now()) / 1000;
    if (ringIn < 2 || !isFinite(audio.duration) || want >= audio.duration) return;
    if (Math.abs(audio.currentTime - want) > (fresh ? 0.25 : 1)) {
      try { audio.currentTime = want; } catch (e) { /* not seekable yet */ }
    }
  }
  audio.addEventListener('playing', () => align());
  window.__orbit = { audio, pc, PHONE, get track() { return track; } }; // for debugging from the console

  function setArmed(v) {
    armed = v;
    $('#arm').hidden = v || plan().kind === 'none';
  }
  // Any tap re-arms the sound if iOS stopped it (reopened app, phone call, another app's
  // audio), or on a computer, lets the browser start audio at all.
  document.addEventListener('pointerdown', () => {
    if (!PHONE) { pc.ready(); return; }
    if (plan().kind !== 'none' && (audio.paused || !armed)) syncAudio();
  }, true);

  // ---------- lock screen (Now Playing) ----------
  const ms = navigator.mediaSession;
  function updateMedia() {
    if (!ms || !PHONE) return;   // nothing is playing on a computer
    const ringing = S.timers.filter((t) => t.status === 'ring');
    const running = S.timers.filter((t) => t.status === 'run').sort((a, b) => a.end - b.end);
    if (!ringing.length && !running.length) { ms.metadata = null; ms.playbackState = 'none'; return; }
    let title;
    if (ringing.length) title = `${T('timesUp')} · ${labelOf(ringing[0])}`;
    else title = `${labelOf(running[0])} · ${T('endsAt', clockFmt.format(running[0].end))}`;
    try {
      ms.metadata = new MediaMetadata({
        title, artist: 'Orbit Timer',
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }]
      });
      ms.playbackState = 'playing';
      // The lock screen's progress bar counts down to the soonest timer.
      if (!ringing.length && track.kind === 'alarm' && ms.setPositionState) {
        const dur = Math.max(1, (track.ringAt - track.t0) / 1000);
        ms.setPositionState({ duration: dur, playbackRate: 1, position: Math.min(dur, (now() - track.t0) / 1000) });
      }
    } catch (e) { /* partial support */ }
  }
  if (ms) {
    const on = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) { /* unsupported action */ } };
    // Pausing from the lock screen answers a ringing timer, but never silences a pending one.
    on('pause', () => { if (S.timers.some(loud)) act.silence(); else if (audio.paused) syncAudio(); });
    on('play', () => syncAudio());
    on('nexttrack', () => { const r = firstRinging(); if (r) act.restart(r); });
    on('previoustrack', () => { const r = firstRinging(); if (r) act.restart(r); });
    on('seekto', () => align());
    on('seekbackward', null);
    on('seekforward', null);
  }

  // ---------- keep the screen on ----------
  let wake = null;
  async function syncWake() {
    const want = !document.hidden && (S.timers.some(loud) || (S.awake && S.timers.some((t) => t.status === 'run' || t.status === 'ring')));
    if (want && !wake && 'wakeLock' in navigator) {
      try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch (e) { /* denied */ }
    } else if (!want && wake) { wake.release().catch(() => {}); wake = null; }
  }

  // ---------- actions ----------
  // Flying Orbit: each run of a timer rides a planet picked at random, never the
  // same one twice in a row (stored as its index, inner to outer).
  function pickRide(t) {
    const n = Math.max(1, S.orrery.bodies || 5);
    const prev = t.ride ?? S.lastRide;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === prev) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
    t.ride = S.lastRide = i;
    return t;
  }
  const firstRinging = () => S.timers.filter((t) => t.status === 'ring').sort((a, b) => a.rangAt - b.rangAt)[0];
  function changed() { save(); render(); syncAudio(); syncWake(); }
  const act = {
    add(durMs, label) {
      S.timers.push(pickRide({ id: uid(), label: label || '', dur: durMs, status: 'run', end: now() + durMs, left: durMs }));
      const sec = Math.round(durMs / 1000);
      S.recents = [sec, ...S.recents.filter((s) => s !== sec)].slice(0, 6);
      changed();
      requestAnimationFrame(() => { const o = $('#orbs').lastElementChild?.previousElementSibling; o?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'center' }); });
    },
    toggle(t) {
      if (t.status === 'idle') { t.status = 'run'; t.end = now() + t.dur; pickRide(t); }
      else if (t.status === 'run') { t.status = 'pause'; t.left = Math.max(0, t.end - now()); }
      else if (t.status === 'pause') { t.status = 'run'; t.end = now() + t.left; }
      else if (t.status === 'ring') return act.restart(t);
      changed();
    },
    restart(t) { t.status = 'run'; t.end = now() + t.dur; delete t.rangAt; delete t.muted; pickRide(t); changed(); },
    snooze(t) { t.status = 'run'; t.end = now() + 60000; delete t.rangAt; delete t.muted; changed(); },
    stop(t) { t.status = 'idle'; delete t.rangAt; delete t.muted; changed(); },
    // Quiet every ringing timer but leave it on screen, so Restart is still one tap away.
    silence() { for (const t of S.timers) if (loud(t)) t.muted = true; changed(); },
    focus(t) { openFocus(t); },
    remove(t) { S.timers = S.timers.filter((x) => x !== t); changed(); }
  };

  // ---------- rendering ----------
  const C = 2 * Math.PI * 90;
  const ICON_RESTART = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.5h-4.5"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  const ICON_EXPAND = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
  let views = new Map();
  let shape = '';

  function render() {
    const orbs = $('#orbs');
    const key = S.timers.map((t) => t.id + t.status).join('|');
    $('#empty').hidden = S.timers.length > 0;
    orbs.hidden = S.timers.length === 0;
    $('#btn-add-top').hidden = S.timers.length === 0;
    if (!S.timers.length) { renderChips($('#empty-chips'), (sec) => act.add(sec * 1000, '')); }
    if (key !== shape) {
      shape = key;
      orbs.textContent = '';
      views = new Map();
      for (const t of S.timers) {
        const o = el('div', 'orb is-' + t.status);
        o.innerHTML = `
          <svg class="orb-ring" viewBox="0 0 200 200" aria-hidden="true">
            <circle class="track" cx="100" cy="100" r="90"/>
            <circle class="ticks" cx="100" cy="100" r="80"/>
            <circle class="prog" cx="100" cy="100" r="90" stroke-dasharray="${C} ${C}"/>
            <circle class="head" r="4.5" cx="100" cy="10"/>
          </svg>
          <button class="orb-hit" aria-label="${labelOf(t)}"></button>
          <div class="orb-face"><div class="orb-label"></div><div class="orb-time"></div><div class="orb-sub"></div></div>
          <div class="orb-actions">
            ${t.status !== 'idle' ? `<button class="mini" data-a="focus" aria-label="${T('bigView')}">${ICON_EXPAND}</button>` : ''}
            ${t.status === 'run' || t.status === 'pause' ? `<button class="mini" data-a="restart" aria-label="${T('restart')}">${ICON_RESTART}</button>` : ''}
            <button class="mini" data-a="remove" aria-label="×">${ICON_X}</button>
          </div>`;
        o.querySelector('.orb-hit').addEventListener('click', () => act.toggle(t));
        o.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); act[b.dataset.a](t); }));
        orbs.append(o);
        views.set(t.id, {
          o, prog: o.querySelector('.prog'), head: o.querySelector('.head'), time: o.querySelector('.orb-time'),
          label: o.querySelector('.orb-label'), sub: o.querySelector('.orb-sub'), last: {}
        });
      }
      const add = el('button', 'add-orb', `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" class="add-ring"/><path d="M100 72v56M72 100h56" class="add-plus"/></svg>`);
      add.setAttribute('aria-label', T('newTimer'));
      add.addEventListener('click', openAdd);
      orbs.append(add);
      layout();
    }
    renderRinger();
    renderFocus();
    tick(true);
  }

  function layout() {
    const stage = $('#stage').getBoundingClientRect();
    const n = S.timers.length;
    if (!n) return;
    const portrait = stage.height > stage.width;
    const gap = Math.round(Math.max(14, Math.min(stage.width, stage.height) * 0.05));
    let s;
    if (portrait) {
      s = Math.min(stage.width * 0.8, (stage.height - gap * (n + 1) - 70) / n);
    } else {
      const pad = 40;
      s = Math.min(stage.height * 0.86, (stage.width - pad - gap * n - 80) / n);
    }
    s = Math.round(Math.max(170, Math.min(s, 560)));
    const orbs = $('#orbs');
    orbs.style.setProperty('--gap', gap + 'px');
    orbs.querySelectorAll('.orb').forEach((o) => o.style.setProperty('--s', s + 'px'));
    const a = Math.round(Math.max(56, Math.min(96, s * 0.3)));
    orbs.querySelector('.add-orb')?.style.setProperty('--a', a + 'px');
  }

  function setText(v, k, node, text) { if (v.last[k] !== text) { v.last[k] = text; node.textContent = text; } }

  function tick(force) {
    const t0 = now();
    let rang = false;
    for (const t of S.timers) {
      if (t.status === 'run' && t.end <= t0) { t.status = 'ring'; t.rangAt = t.end; rang = true; }
    }
    if (rang) { save(); render(); syncAudio(); syncWake(); return; }

    const clockText = clockFmt.format(t0);
    if (clockText !== lastClock) { lastClock = clockText; $('#clock').textContent = clockText; }
    // A long timer that started as a 'hold' is now close enough to bake.
    if (track.kind === 'hold' && !document.hidden && plan().kind === 'alarm') syncAudio();
    for (const t of S.timers) {
      const v = views.get(t.id);
      if (!v) continue;
      const ms = left(t);
      const frac = t.status === 'idle' ? 1 : t.status === 'ring' ? 0 : Math.max(0, Math.min(1, ms / t.dur));
      // Only touch the SVG when it actually moves: every write repaints its glow filters.
      const dash = (C * (1 - frac)).toFixed(1);
      if (v.last.dash !== dash) {
        v.last.dash = dash;
        v.prog.style.strokeDashoffset = dash;
        const ang = -Math.PI / 2 + frac * 2 * Math.PI;
        v.head.setAttribute('cx', (100 + 90 * Math.cos(ang)).toFixed(1));
        v.head.setAttribute('cy', (100 + 90 * Math.sin(ang)).toFixed(1));
      }
      const headOn = t.status === 'idle' || frac <= 0 ? '0' : '1';
      if (v.last.headOn !== headOn) { v.last.headOn = headOn; v.head.style.opacity = headOn; }
      const timeText = t.status === 'ring' ? fmt(t0 - t.rangAt, false) : fmt(ms);
      setText(v, 'time', v.time, t.status === 'ring' ? overtime(t, t0) : timeText);
      v.time.classList.toggle('long', timeText.length > 5);
      setText(v, 'label', v.label, labelOf(t));
      const sub = t.status === 'run' ? T('endsAt', clockFmt.format(t.end))
        : t.status === 'pause' ? T('paused') : t.status === 'ring' ? T('tapRestart') : T('tapStart');
      setText(v, 'sub', v.sub, sub);
    }
    tickFocus(t0);
    const r = firstRinging();
    if (r) {
      const over = $('#ring-over'), count = overtime(r, t0);
      if (over.dataset.count !== count || over.dataset.muted !== String(!!r.muted)) {
        over.dataset.count = count; over.dataset.muted = String(!!r.muted);
        over.textContent = r.muted ? `${T('silenced')} · ${count}` : count;
      }
    }
    if (force !== true && t0 - lastAlign > 30000) { lastAlign = t0; align(); }
  }
  let lastAlign = 0;
  let lastClock = '';

  // ---------- big view ----------
  // One timer, as large as the screen allows, over a slowly drifting starfield:
  // for keeping an eye on it from across the room.
  let focusId = null, fsky = null, fskyRaf = 0, controlsT = 0;
  const focusBox = $('#focus'), focusTime = $('#focus-time');
  const focusTimer = () => S.timers.find((t) => t.id === focusId);

  function openFocus(t) {
    focusId = t.id;
    focusBox.hidden = false;
    focusTime.dataset.len = '';
    renderFocus();
    tickFocus(now());
    showControls();
    startSky();
    // Once the rounded font is in, re-fit and re-render the digits with it.
    if (document.fonts) document.fonts.ready.then(() => { glyph.key = ''; fitFocus(); });
    // Real full screen where the browser allows it (not iPhone Safari, where the home-screen
    // app already is). The whole page, so the ringing screen can still appear on top.
    const root = document.documentElement;
    if (root.requestFullscreen && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
      root.requestFullscreen().catch(() => {});
    }
  }
  function closeFocus() {
    if (!focusId) return;
    focusId = null;
    focusBox.hidden = true;
    cancelAnimationFrame(fskyRaf); fskyRaf = 0;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  function renderFocus() {
    if (!focusId) return;
    const t = focusTimer();
    if (!t || t.status === 'idle') { closeFocus(); return; }
    focusBox.className = 'focus is-' + t.status + (focusBox.classList.contains('controls-off') ? ' controls-off' : '');
    $('#focus-label').textContent = labelOf(t);
    const tg = $('#focus-toggle');
    tg.innerHTML = t.status === 'run' ? ICON_PAUSE : ICON_PLAY;
    tg.setAttribute('aria-label', t.status === 'run' ? T('pause') : t.status === 'pause' ? T('resume') : T('restart'));
  }
  function tickFocus(t0) {
    if (!focusId) return;
    const t = focusTimer();
    if (!t) return;
    const ms = left(t);
    const text = t.status === 'ring' ? overtime(t, t0) : fmt(ms);
    if (focusTime.textContent !== text) {
      focusTime.textContent = text;
      if (focusTime.dataset.len !== String(text.length)) { focusTime.dataset.len = String(text.length); fitFocus(); }
    }
    const sub = t.status === 'run' ? T('endsAt', clockFmt.format(t.end))
      : t.status === 'pause' ? T('paused') : t.muted ? T('silenced') : T('timesUp');
    const subEl = $('#focus-sub');
    if (subEl.textContent !== sub) subEl.textContent = sub;
    const frac = t.status === 'ring' ? 0 : Math.max(0, Math.min(1, ms / t.dur));
    $('#focus-fill').style.transform = `scaleX(${frac})`;
  }
  // The big view's digits, as light in the background sky: soft, solid, pale
  // numerals (solid shapes read from across a kitchen far better than outlines),
  // drawn behind the whole solar system so the orbits stay front and centre. Each character
  // gets a fixed-width cell so the digits don't shuffle as they change. Rendered
  // to its own canvas only when the text, size or state changes (once a second),
  // then stamped each frame; the glow blur is too costly to redraw 30 times a second.
  const glyph = { key: '', cv: document.createElement('canvas'), w: 0, h: 0, ox: 0, oy: 0 };
  function drawDigits(g, t, box, ts, vis = 1) {
    const text = focusTime.textContent;
    if (!text) return;
    const size = parseFloat(focusTime.style.fontSize) || 100;
    const state = t.status === 'ring' ? 'ring' : t.status === 'pause' ? 'pause' : 'run';
    const dpr = Math.min(2, devicePixelRatio || 1);
    const key = [text, size, state, dpr].join('|');
    if (glyph.key !== key) {
      glyph.key = key;
      const font = `500 ${size}px 'M PLUS Rounded 1c', ui-rounded, system-ui, sans-serif`;
      const m = glyph.cv.getContext('2d');
      m.font = font;
      let adv = 0;
      for (const d of '0123456789') adv = Math.max(adv, m.measureText(d).width);
      const cell = (ch) => ('0123456789'.includes(ch) ? adv : m.measureText(ch).width);
      const total = [...text].reduce((sum, ch) => sum + cell(ch), 0);
      const asc = m.measureText('0').actualBoundingBoxAscent || size * 0.72;
      const pad = size * 0.3;
      glyph.w = total + pad * 2; glyph.h = asc + pad * 2;
      glyph.cv.width = Math.ceil(glyph.w * dpr); glyph.cv.height = Math.ceil(glyph.h * dpr);
      m.setTransform(dpr, 0, 0, dpr, 0, 0);
      m.font = font; m.textAlign = 'center'; m.textBaseline = 'alphabetic';
      m.lineJoin = 'round';
      // [top colour, bottom colour, haze] for each state.
      const look = {
        run: ['rgba(214, 238, 255, 0.62)', 'rgba(140, 196, 236, 0.46)', 'rgba(120, 190, 255, 0.35)'],
        pause: ['rgba(184, 206, 228, 0.55)', 'rgba(130, 160, 194, 0.42)', 'rgba(110, 150, 196, 0.25)'],
        ring: ['rgba(255, 236, 224, 0.95)', 'rgba(255, 172, 130, 0.85)', 'rgba(255, 140, 90, 0.55)']
      }[state];
      const top = pad, base = pad + asc;
      const fill = m.createLinearGradient(0, top, 0, base);
      fill.addColorStop(0, look[0]);
      fill.addColorStop(1, look[1]);
      const pass = (fn) => { let x = pad; for (const ch of text) { const wch = cell(ch); fn(ch, x + wch / 2, base); x += wch; } };
      // A soft haze round the numerals, like light scattering in the sky, then the numerals.
      m.save();
      m.shadowColor = look[2]; m.shadowBlur = size * 0.06;
      m.fillStyle = fill;
      pass((ch, x, y) => m.fillText(ch, x, y));
      m.restore();
      // A faint light edge keeps the shapes crisp where a star's glow crosses them.
      m.strokeStyle = state === 'ring' ? 'rgba(255, 240, 230, 0.5)' : 'rgba(235, 248, 255, 0.22)';
      m.lineWidth = Math.max(1, size * 0.006);
      pass((ch, x, y) => m.strokeText(ch, x, y));
      glyph.ox = glyph.w / 2; glyph.oy = pad + asc / 2;
    }
    const blink = state === 'pause' ? 0.8 + 0.2 * Math.cos(ts / 255) : state === 'ring' ? 0.75 + 0.25 * Math.cos(ts / 160) : 1;
    g.save();
    if (vis < 0.01) { g.restore(); return; }
    g.globalAlpha = blink * 0.75 * vis;   // a quarter more see-through, so they sit back in the sky
    g.drawImage(glyph.cv, box.left + box.width / 2 - glyph.ox, box.top + box.height / 2 - glyph.oy, glyph.w, glyph.h);
    g.restore();
  }
  // How far round its one orbit the timer is: 0 at the start, 1 at the end, on past 1 while ringing.
  function orbitProgress(t) {
    const t0 = now();
    if (t.status === 'run') return 1 - Math.max(0, t.end - t0) / t.dur;
    if (t.status === 'pause') return 1 - t.left / t.dur;
    if (t.status === 'ring') return 1 + (t0 - t.rangAt) / t.dur;
    return 0;
  }
  // Size the digits to fill the screen: measure at 100px, then scale.
  function fitFocus() {
    if (!focusId) return;
    focusTime.style.fontSize = '100px';
    const w = focusTime.scrollWidth || 1;
    const size = Math.min((innerWidth * 0.9) / w * 100, innerHeight * 0.62);
    focusTime.style.fontSize = Math.max(40, Math.floor(size)) + 'px';
  }
  function showControls() {
    focusBox.classList.remove('controls-off');
    clearTimeout(controlsT);
    controlsT = setTimeout(() => { focusBox.classList.add('controls-off'); peekEnd = now(); }, 4000);
  }
  let peekEnd = 0;
  // Transparent Timer: how visible the big view's time should be right now. At
  // 100% always fully. Lower, it fades over 10 s (from the timer's start, or the
  // last time you tapped to peek) down to the chosen level, and comes back over the
  // timer's last 10 s. While paused, ringing or with the controls up it shows in full.
  function timerVisibility(t) {
    const v = Math.max(0, Math.min(1, S.timerVis ?? 1));
    if (v >= 1 || t.status !== 'run' || !focusBox.classList.contains('controls-off')) return 1;
    const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const t0 = now(), since = (t0 - Math.max(t.end - t.dur, peekEnd)) / 1000, left = (t.end - t0) / 1000;
    const out = 1 - (1 - v) * ease(since / 10);    // fading out over the first 10 s
    const back = 1 - (1 - v) * ease(left / 10);    // and back in over the last 10 s
    return Math.max(out, back);   // short timers never fade far
  }
  focusBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    const hidden = focusBox.classList.contains('controls-off');
    showControls();
    if (!b || hidden) return;   // the first tap only wakes the controls
    const t = focusTimer();
    if (b.dataset.f === 'close') closeFocus();
    else if (t && b.dataset.f === 'toggle') act.toggle(t);
    else if (t && b.dataset.f === 'restart') act.restart(t);
  });

  // Three layers of stars drifting slowly sideways, each twinkling, with now and
  // then a shooting star.
  function startSky() {
    const cv = $('#focus-sky'), g = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function size() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    if (!fsky) {
      let seed = 3;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      fsky = { stars: [], shoot: null, nextShoot: 0, last: 0, size };
      for (let i = 0; i < 260; i++) {
        const z = rnd() < 0.6 ? 0 : rnd() < 0.7 ? 1 : 2;
        fsky.stars.push({ x: rnd(), y: rnd(), z, r: [0.6, 1, 1.6][z] * (0.7 + rnd() * 0.6), tw: rnd() * Math.PI * 2, sp: 0.6 + rnd() * 1.6, hue: rnd() });
      }
    }
    fsky.size = size;
    const draw = (ts) => {
      if (!focusId) return;
      fskyRaf = requestAnimationFrame(draw);
      if (document.body.classList.contains('ringing')) return;   // hidden under the ringing screen
      if (ts - fsky.last < 33) return;   // ~30 fps is plenty for drifting stars
      const dt = Math.min(0.1, (ts - (fsky.last || ts)) / 1000);
      fsky.last = ts;
      const w = innerWidth, h = innerHeight;
      g.clearRect(0, 0, w, h);
      const t = focusTimer();
      const flying = S.orrery.mode === 'flying';
      // Flying Orbit: the distant stars pan as the camera turns and tilt with it as it banks.
      let pan = 0, roll = 0;
      if (flying && t) {
        const cam = window.Orrery.flyCam(w, h, S.orrery, orbitProgress(t), { time: reduce ? 0 : ts / 1000, ride: t.ride });
        pan = (cam.heading * cam.focal) / w;
        roll = cam.roll;
      }
      g.save();
      if (roll) { g.translate(w / 2, h / 2); g.rotate(roll); g.scale(1.12, 1.12); g.translate(-w / 2, -h / 2); }
      for (const s of fsky.stars) {
        if (!reduce) s.x -= dt * [0.002, 0.005, 0.011][s.z];
        if (s.x < -0.01) s.x += 1.02;
        const sx = ((((s.x + pan) % 1.02) + 1.02) % 1.02) * w;
        const a = (0.35 + 0.2 * s.z) * (0.65 + 0.35 * Math.sin(ts / 1000 * s.sp + s.tw));
        g.fillStyle = s.hue < 0.15 ? `rgba(255, 214, 190, ${a})` : s.hue < 0.35 ? `rgba(190, 200, 255, ${a})` : `rgba(210, 236, 255, ${a})`;
        g.beginPath(); g.arc(sx, s.y * h, s.r, 0, Math.PI * 2); g.fill();
        if (s.z === 2) {   // a soft halo on the nearest stars
          g.fillStyle = `rgba(140, 210, 255, ${a * 0.15})`;
          g.beginPath(); g.arc(sx, s.y * h, s.r * 4, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
      if (!reduce) {
        if (!fsky.shoot && ts > fsky.nextShoot) {
          fsky.shoot = { x: Math.random() * w * 0.8 + w * 0.2, y: Math.random() * h * 0.4, life: 0 };
          fsky.nextShoot = ts + 9000 + Math.random() * 16000;
        }
        const sh = fsky.shoot;
        if (sh) {
          sh.life += dt;
          const p = sh.life / 0.9, x = sh.x - p * w * 0.35, y = sh.y + p * h * 0.18;
          const grad = g.createLinearGradient(x, y, x + 90, y - 46);
          grad.addColorStop(0, `rgba(220, 245, 255, ${0.8 * (1 - p)})`);
          grad.addColorStop(1, 'rgba(220, 245, 255, 0)');
          g.strokeStyle = grad; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90, y - 46); g.stroke();
          if (p >= 1) sh_done();
        }
      }
      if (t) {
        // The digits are part of the sky and the whole solar system sits in front
        // of them. At the ring, the ringing screen takes over front and centre.
        const box = focusTime.getBoundingClientRect();
        const cy = box.top + box.height / 2;
        const o = { alpha: 1, ringing: t.status === 'ring', pulse: 0.5 + 0.5 * Math.sin(ts / 160), cy, time: reduce ? 0 : ts / 1000, ride: t.ride };   // Reduce Motion: a still camera
        const scene = flying ? window.Orrery.drawFlying : window.Orrery.draw;
        // Ease toward the Transparent Timer level, so peeks and pauses glide too.
        const vis = timerVisibility(t);
        // Timed from the clock, not the frame count, so a slow frame rate can't make it lag.
        const visDt = fsky.visTs == null ? 1 : Math.min(1, (ts - fsky.visTs) / 1000);
        fsky.visTs = ts;
        fsky.vis = fsky.vis == null ? vis : fsky.vis + (vis - fsky.vis) * (1 - Math.exp(-visDt * 4));
        const head = fsky.vis.toFixed(2);
        if (focusBox.style.getPropertyValue('--timer-vis') !== head) focusBox.style.setProperty('--timer-vis', head);
        drawDigits(g, t, box, ts, fsky.vis);
        scene(g, w, h, S.orrery, orbitProgress(t), o);
      }
    };
    const sh_done = () => { fsky.shoot = null; };
    cancelAnimationFrame(fskyRaf);
    fskyRaf = requestAnimationFrame(draw);
  }

  // ---------- ringing overlay ----------
  let ringId = null;
  function renderRinger() {
    const ringing = S.timers.filter((t) => t.status === 'ring').sort((a, b) => a.rangAt - b.rangAt);
    const box = $('#ringer');
    // While the ringing screen is up, everything under it is frozen (see .ringing in the CSS
    // and the big view's draw loop): on iPhone the audio shares a process with the page's
    // compositing, and a busy frame budget made the alarm cut in and out.
    document.body.classList.toggle('ringing', ringing.length > 0);
    if (!ringing.length) { box.hidden = true; ringId = null; return; }
    const r = ringing[0];
    ringId = r.id;
    closeSheets();
    box.hidden = false;
    $('#ring-label').textContent = labelOf(r);
    $('#ring-dur').textContent = fmt(r.dur);
    $('#ring-count').textContent = ringing.length > 1 ? T('of', 1, ringing.length) : '';
    box.classList.toggle('is-muted', ringing.every((t) => t.muted));
  }
  const ringTimer = () => S.timers.find((t) => t.id === ringId);

  // The star gate round the ringing screen's circle: the same sky pictures, nodes and
  // rims as Flying Orbit's gate, drawn once into two SVGs (the CSS turns them).
  (function buildPortal() {
    const NS = 'http://www.w3.org/2000/svg';
    const add = (svg, tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.append(e); return e; };
    const band = $('.portal-glyphs'), ticks = $('.portal-ticks');
    const C = 100, BAND = 89, CELL = 6.2, N = 24;
    add(band, 'circle', { cx: C, cy: C, r: 97, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 });
    add(band, 'circle', { cx: C, cy: C, r: 81.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.6, opacity: 0.7 });
    let d = '';
    const pt = (th, u, v) => {
      const tx = -Math.sin(th), ty = Math.cos(th), rx = Math.cos(th), ry = Math.sin(th);
      return [(C + BAND * rx + (tx * u + rx * v) * CELL).toFixed(2), (C + BAND * ry + (ty * u + ry * v) * CELL).toFixed(2)];
    };
    for (let slot = 0; slot < N; slot++) {
      const th = (slot * Math.PI * 2) / N;
      if (slot % 6 === 0) {   // a node: a small bright lozenge
        const q = [[0, -0.75], [0.48, 0], [0, 0.75], [-0.48, 0]].map(([u, v]) => pt(th, u, v).join(','));
        add(band, 'polygon', { points: q.join(' '), fill: 'currentColor' });
        continue;
      }
      for (const line of window.Orrery.GLYPHS[(slot * 7 + 3) % window.Orrery.GLYPHS.length]) {
        d += line.map(([u, v], i) => (i ? 'L' : 'M') + pt(th, u, v).join(' ')).join('');
      }
    }
    add(band, 'path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    let t = '';
    for (let k = 0; k < 96; k++) {
      const th = (k * Math.PI * 2) / 96, r1 = 76.5, r2 = k % 8 === 0 ? 72 : 74.5;
      t += `M${(C + r1 * Math.cos(th)).toFixed(2)} ${(C + r1 * Math.sin(th)).toFixed(2)}L${(C + r2 * Math.cos(th)).toFixed(2)} ${(C + r2 * Math.sin(th)).toFixed(2)}`;
    }
    add(ticks, 'path', { d: t, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.8, 'stroke-linecap': 'round' });
  })();
  $('#ring-restart').addEventListener('click', () => { const t = ringTimer(); if (t) act.restart(t); });
  $('#ring-snooze').addEventListener('click', () => { const t = ringTimer(); if (t) act.snooze(t); });
  $('#ring-stop').addEventListener('click', () => { const t = ringTimer(); if (t) act.stop(t); });
  // A tap anywhere else on the ringing screen silences it; the timer stays up, so
  // Restart is still one tap away. (iPhone gives web apps no volume-button events.)
  $('#ringer').addEventListener('click', (e) => {
    if (!e.target.closest('button') && S.timers.some(loud)) act.silence();
  });

  // ---------- chips ----------
  function chipSecs() {
    const list = [...S.recents];
    for (const p of PRESETS) if (!list.includes(p)) list.push(p);
    return list.slice(0, 9);
  }
  function renderChips(box, onPick, selected) {
    box.textContent = '';
    for (const sec of chipSecs()) {
      const c = el('button', 'chip' + (sec === selected ? ' on' : ''));
      c.textContent = sec % 60 === 0 && sec < 3600 ? `${sec / 60} ${T('min')}` : words(sec);
      c.addEventListener('click', () => onPick(sec));
      box.append(c);
    }
  }

  // ---------- new timer sheet ----------
  let digits = '';
  function entrySeconds() {
    const d = digits.padStart(6, '0');
    return (+d.slice(0, 2)) * 3600 + (+d.slice(2, 4)) * 60 + (+d.slice(4, 6));
  }
  function renderEntry() {
    const d = digits.padStart(6, '0');
    const setFrom = 6 - digits.length;
    const html = [0, 2, 4].map((i, gi) => {
      const pair = [0, 1].map((j) => `<b class="${i + j >= setFrom ? 'set' : ''}">${d[i + j]}</b>`).join('');
      return pair + `<small class="${i + 1 >= setFrom ? 'set' : ''}">${['h', 'm', 's'][gi]}</small>`;
    }).join('');
    $('#entry').innerHTML = html;
    $('#btn-start').disabled = entrySeconds() === 0;
    const sel = entrySeconds();
    renderChips($('#sheet-chips'), (sec) => {
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      digits = (String(h).padStart(2, '0') + String(m).padStart(2, '0') + String(s).padStart(2, '0')).replace(/^0+/, '');
      renderEntry();
    }, sel);
  }
  function openAdd() {
    digits = '';
    $('#label').value = '';
    renderEntry();
    $('#sheet-add').hidden = false;
  }
  $('#keypad').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    if (k === 'del') digits = digits.slice(0, -1);
    else if (digits.length < 6) digits = (digits + k).slice(0, 6).replace(/^0+/, '');
    renderEntry();
  });
  $('#btn-start').addEventListener('click', () => {
    const sec = Math.min(entrySeconds(), 99 * 3600 + 59 * 60 + 59);
    if (!sec) return;
    const label = $('#label').value.trim();
    $('#label').blur();
    closeSheets();
    act.add(sec * 1000, label);
  });
  $('#label').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-start').click(); });
  $('#btn-add-empty').addEventListener('click', openAdd);
  $('#btn-add-top').addEventListener('click', openAdd);

  // ---------- settings sheet ----------
  let previewCtx = null, previewSrc = null;
  function stopPreview() { try { previewSrc && previewSrc.stop(); } catch (e) { /* already stopped */ } previewSrc = null; }
  function preview(name) {
    try {
      previewCtx = previewCtx || new (window.AudioContext || window.webkitAudioContext)();
      previewCtx.resume();
      stopPreview();
      const f = window.OrbitTones.render(name);
      const buf = previewCtx.createBuffer(1, f.length, RATE);
      buf.getChannelData(0).set(f);
      const src = previewCtx.createBufferSource(), g = previewCtx.createGain();
      g.gain.value = 0.8;
      g.gain.setValueAtTime(0.8, previewCtx.currentTime + buf.duration - 0.4);
      g.gain.linearRampToValueAtTime(0, previewCtx.currentTime + buf.duration);
      src.buffer = buf; src.connect(g).connect(previewCtx.destination); src.start();
      previewSrc = src;
    } catch (e) { /* no Web Audio */ }
  }
  function renderSettings() {
    const box = $('#sound-chips');
    box.textContent = '';
    for (const name of window.OrbitTones.names) {
      const c = el('button', 'chip' + (S.sound === name ? ' on' : ''));
      c.textContent = T('toneNames')[name];
      c.addEventListener('click', () => {
        S.sound = name; save(); renderSettings(); preview(name);
        if (track.kind === 'alarm') { track.kind = 'stale'; syncAudio(); }
        if (!PHONE) pc.sync();   // a ringing alarm switches to the new tone
      });
      box.append(c);
    }
    renderOrreryControls();
    renderTimerVis();
    $('#awake').checked = !!S.awake;
    const ul = $('#tips');
    ul.textContent = '';
    for (const tip of T('tips')) { const li = el('li'); li.textContent = tip; ul.append(li); }
  }
  $('#awake').addEventListener('change', (e) => { S.awake = e.target.checked; save(); syncWake(); });
  $('#btn-settings').addEventListener('click', () => { renderSettings(); $('#sheet-settings').hidden = false; startPreviewSky(); });

  function renderTimerVis() {
    const pct = Math.round((S.timerVis ?? 1) * 100), el = $('#timer-vis');
    el.value = pct;
    el.style.setProperty('--fill', pct + '%');
    $('#timer-vis-val').textContent = pct + '%';
  }
  $('#timer-vis').addEventListener('input', (e) => { S.timerVis = +e.target.value / 100; save(); renderTimerVis(); });
  function renderOrreryControls() {
    const modes = $('#orrery-modes');
    modes.textContent = '';
    for (const [mode, label] of [['classic', 'vClassic'], ['flying', 'vFlying']]) {
      const c = el('button', 'chip' + (S.orrery.mode === mode ? ' on' : ''));
      c.textContent = T(label);
      c.addEventListener('click', () => { S.orrery.mode = mode; S.orrery.picked = true; save(); renderOrreryControls(); });
      modes.append(c);
    }
    $('#orrery-note').textContent = T(S.orrery.mode === 'flying' ? 'flyNote' : 'solarNote');
    const box = $('#orrery-controls');
    box.textContent = '';
    for (const [key, label] of [['stars', 'oStars'], ['size', 'oSize'], ['bodies', 'oBodies']]) {
      const [lo, hi] = window.Orrery.LIMITS[key];
      const row = el('div', 'stepper');
      row.innerHTML = `<span class="stepper-label"></span>
        <button class="stepper-btn" data-d="-1" aria-label="−"><svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg></button>
        <output class="stepper-value"></output>
        <button class="stepper-btn" data-d="1" aria-label="+"><svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg></button>`;
      row.querySelector('.stepper-label').textContent = T(label);
      row.querySelector('.stepper-value').textContent = S.orrery[key];
      row.querySelectorAll('[data-d]').forEach((b) => {
        const v = S.orrery[key] + +b.dataset.d;
        b.disabled = v < lo || v > hi;
        b.addEventListener('click', () => {
          S.orrery[key] = Math.max(lo, Math.min(hi, S.orrery[key] + +b.dataset.d));
          save(); renderOrreryControls();
        });
      });
      box.append(row);
    }
  }
  // A small live preview in Settings: one orbit every 12 seconds.
  let previewSkyRaf = 0;
  function startPreviewSky() {
    const cv = $('#orrery-preview'), g = cv.getContext('2d');
    cancelAnimationFrame(previewSkyRaf);
    const t0 = performance.now();
    const frame = (ts) => {
      if ($('#sheet-settings').hidden) return;
      previewSkyRaf = requestAnimationFrame(frame);
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, r.width, r.height);
      const p = ((ts - t0) / 12000) % 1;
      // The preview rides a different planet each loop.
      if (S.orrery.mode === 'flying') window.Orrery.drawFlying(g, r.width, r.height, S.orrery, p, { time: ts / 1000, ride: Math.floor((ts - t0) / 12000) % S.orrery.bodies });
      else window.Orrery.draw(g, r.width, r.height, S.orrery, p, { radius: Math.min(r.width * 0.46, (r.height * 0.42) / window.Orrery.TILT) });
    };
    previewSkyRaf = requestAnimationFrame(frame);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!document.querySelectorAll('.sheet:not([hidden])').length) closeFocus();
    closeSheets();
  });
  function closeSheets() { stopPreview(); document.querySelectorAll('.sheet').forEach((s) => { s.hidden = true; }); }
  document.querySelectorAll('.sheet').forEach((s) => {
    s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) closeSheets(); });
  });

  // ---------- static strings ----------
  document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = T(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach((n) => { n.setAttribute('aria-label', T(n.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-ph]').forEach((n) => { n.placeholder = T(n.dataset.i18nPh); });

  // ---------- starfield ----------
  function drawSky() {
    const c = $('#sky'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = innerWidth, h = innerHeight;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const count = Math.round((w * h) / 2600);
    for (let i = 0; i < count; i++) {
      const x = rnd() * w, y = rnd() * h, r = rnd() < 0.08 ? 1.3 : 0.6 + rnd() * 0.5;
      g.fillStyle = `rgba(${200 + rnd() * 55 | 0}, ${225 + rnd() * 30 | 0}, 255, ${0.15 + rnd() * 0.55})`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }

  // ---------- updates ----------
  // A home-screen app reopened from the app switcher just resumes the old page, so
  // it never sees a new deploy on its own. Every commit that touches timer/ stamps a
  // version into index.html and version.json (.githooks/pre-commit); when the live
  // version.json differs from the one this page was built with, we reload. With a
  // timer running or ringing a reload would stop its alarm until the next tap, so
  // then we only offer a refresh button instead.
  const BUILD = document.querySelector('meta[name="orbit-version"]')?.content || '';
  let pendingVersion = null;
  async function checkUpdate() {
    if (!BUILD || !/^https?:$/.test(location.protocol)) return;
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const v = String((await r.json()).version || '');
      if (v && v !== BUILD) { pendingVersion = v; applyUpdate(false); }
    } catch (e) { /* offline */ }
  }
  function applyUpdate(force) {
    if (!pendingVersion || document.hidden) return;
    const busy = S.timers.some((t) => t.status === 'run' || t.status === 'ring');
    // If we already reloaded for this version and still got the old page (a CDN copy
    // up to 10 minutes old), don't loop: leave it to the button.
    const tried = sessionStorage.getItem('orbit-tried') === pendingVersion;
    if (!force && (busy || tried)) { $('#update').hidden = false; return; }
    sessionStorage.setItem('orbit-tried', pendingVersion);
    // A fresh URL gets past the CDN's cached page; it then asks for assets by the new ?v=.
    location.replace(location.pathname + '?v=' + encodeURIComponent(pendingVersion));
  }
  $('#update').addEventListener('click', () => applyUpdate(true));
  setInterval(() => { if (!document.hidden) checkUpdate(); }, 15 * 60 * 1000);
  setTimeout(checkUpdate, 1500);

  // ---------- loop & lifecycle ----------
  let raf = 0;
  function frame() { tick(); raf = document.hidden ? 0 : requestAnimationFrame(frame); }
  setInterval(() => { if (document.hidden) tick(); }, 1000);
  document.addEventListener('visibilitychange', () => {
    // The side button locks the screen, which hides the page. If an alarm is ringing
    // on screen, treat that press as "silence it", the way the Clock app does.
    // (iOS tells web apps nothing about the buttons themselves, and nothing at all
    // when the phone was already locked; the lock screen's pause button covers that.)
    // (Phones only: on a computer, switching tabs while it rings shouldn't silence it.)
    if (PHONE && document.hidden && S.timers.some(loud)) act.silence();
    if (!document.hidden) {
      if (!raf) raf = requestAnimationFrame(frame);
      tick();
      align();
      if (PHONE && plan().kind !== 'none' && audio.paused) setArmed(false);
      checkUpdate();
    }
    syncWake();
  });
  audio.addEventListener('pause', () => { if (PHONE && plan().kind !== 'none' && !document.hidden) setArmed(false); });
  let resizeT = 0;
  addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { drawSky(); layout(); if (focusId) { fsky?.size(); fitFocus(); } }, 80); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  drawSky();
  render();
  // Render the chosen tone ahead of time so starting a timer stays instant.
  setTimeout(() => window.OrbitTones.render(S.sound), 300);
  // After a reload, playback needs a fresh tap.
  if (!PHONE) syncAudio();   // a computer schedules its countdown right away
  else if (plan().kind !== 'none') setArmed(false);
  // The lock-screen tips are about phones.
  const tipsBox = document.querySelector('details.tips');
  if (tipsBox) tipsBox.hidden = !PHONE;
  raf = requestAnimationFrame(frame);
})();
