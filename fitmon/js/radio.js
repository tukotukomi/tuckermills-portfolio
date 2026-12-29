// The radio: Fantasy Radio Companion's built-in stations (fantasyradiocompanion/js/player.js), played
// on one plain <audio> element. FitMon doesn't analyse the music the way FRC's scene does, so every
// https station simply plays; Final Fantasy Radio streams over plain http only, which a secure page
// can't play, so (as in FRC) it's listed but only plays in the Windows app.

export const STATIONS = [
  { name: 'Final Fantasy Radio', url: 'http://finalfantasystation.com:8000/stream', blocked: true, note: 'http only: plays in the Windows app' },
  { name: 'Materia FM', url: 'https://radiohimura.ice.infomaniak.ch/radiohimura-192.aac' },
  { name: 'Folk Alley - Main', url: 'https://freshgrass.streamguys1.com/folkalley-128mp3' },
  { name: 'Folk Alley - Folk', url: 'https://freshgrass.streamguys1.com/ss1-128mp3' },
  { name: 'Folk Alley - Irish', url: 'https://freshgrass.streamguys1.com/irish-128mp3' },
  { name: 'Folk Alley - Fresh Cuts', url: 'https://freshgrass.streamguys1.com/freshcuts-128mp3' },
  { name: 'DNBRadio - Main (MP3)', url: 'https://azura.drmnbss.org/listen/dnbradio/radio.mp3' },
  { name: 'DNBRadio - Main (AAC)', url: 'https://azura.drmnbss.org/listen/dnbradio/radio.aac' },
  { name: 'DNBRadio - Plush Recordings', url: 'https://azura.drmnbss.org/listen/plushrecs/radio.mp3' },
  { name: 'DNBRadio - Section 8 Recordings', url: 'https://azura.drmnbss.org/listen/section8recs/radio.mp3' },
  { name: 'DNBRadio - Darkstep', url: 'https://azura.drmnbss.org/listen/darkstep/radio.mp3' },
  { name: 'Radio Rivendell', url: 'https://play.radiorivendell.com/radio/8000/radio.mp3', metaUrl: 'https://play.radiorivendell.com/api/nowplaying/1' },
  { name: 'Radio Rivendell - Lothlórien', url: 'https://play.radiorivendell.com/radio/8020/radio.mp3', metaUrl: 'https://play.radiorivendell.com/api/nowplaying/3' },
  { name: 'Radio Rivendell - The Green Dragon', url: 'https://play.radiorivendell.com/radio/8010/radio.mp3', metaUrl: 'https://play.radiorivendell.com/api/nowplaying/5' },
];

// The station's own "now playing" feed, as FRC reads it: an explicit metaUrl, or an AzuraCast
// station's /api/nowplaying/<shortcode> worked out from its stream address (the DNBRadio channels).
function metaUrl(s) {
  if (s.metaUrl) return s.metaUrl;
  const m = /^(https?:\/\/[^\/]+)\/listen\/([^\/]+)\//.exec(s.url || '');
  return m ? m[1] + '/api/nowplaying/' + m[2] : '';
}

const KEY = 'fitmon-radio';   // { url, name, volume }: the last station and volume, on this phone

export class Radio {
  // `stations` gives the whole list, your own included (account/tuko-stations.js), as it is now.
  constructor(stations = () => STATIONS) {
    this.stations = stations;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { }
    this.station = stations().find(s => (saved.url ? s.url === saved.url : s.name === saved.name) && !s.blocked) || null;   // the one tuned in (playing or paused)
    this.volume = typeof saved.volume === 'number' ? saved.volume : 0.8;
    this.status = 'off';      // 'off' | 'connecting' | 'playing' | 'buffering' | 'paused' | 'error'
    this.song = '';           // what the station says is on, when it publishes that
    this.onChange = null;     // () => void
    this.el = null;
    this._meta = 0;
    this._media();
  }
  get playing() { return this.status === 'playing' || this.status === 'buffering' || this.status === 'connecting'; }
  _save() { try { localStorage.setItem(KEY, JSON.stringify({ url: this.station?.url, name: this.station?.name, volume: this.volume })); } catch { } }
  _set(status) { this.status = status; this._mediaState(); this.onChange?.(); }

  // A fresh element for every station: switching sources on one element is where mobile browsers get flaky.
  _element() {
    this.el?.pause();
    if (this.el) { this.el.removeAttribute('src'); this.el.load(); }
    const a = new Audio();
    a.preload = 'none';
    a.volume = this.volume;
    a.addEventListener('playing', () => a === this.el && this._set('playing'));
    a.addEventListener('waiting', () => a === this.el && this.status !== 'paused' && this._set('buffering'));
    a.addEventListener('pause', () => a === this.el && this.status !== 'off' && this._set('paused'));
    a.addEventListener('error', () => a === this.el && this._set('error'));
    this.el = a;
    return a;
  }

  play(station = this.station) {   // call it from a tap: browsers only start sound for one
    if (!station || station.blocked) return;
    const same = station.url === this.station?.url && this.el;
    this.station = station; this._save();
    if (!same) { this.song = ''; const a = this._element(); a.src = station.url; this._startMeta(); }
    this._set('connecting');
    this.el.play().catch(() => this._set('error'));
    this._mediaInfo();
  }
  pause() { this.el?.pause(); }   // the 'pause' event sets the status
  toggle() { this.playing ? this.pause() : this.play(); }
  stop() {
    this._stopMeta();
    if (this.el) { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); this.el = null; }
    this.song = '';
    this._set('off');
  }
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.el) this.el.volume = this.volume;   // iPhones ignore this; the side buttons set the level there
    this._save();
    this.onChange?.();
  }

  _startMeta() {
    this._stopMeta();
    const s = this.station, url = metaUrl(s);
    if (!url) return;
    const poll = async () => {
      try {
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json(), x = j?.now_playing?.song;
        const title = x ? (x.text || [x.artist, x.title].filter(Boolean).join(' - ')) : '';
        if (this.station === s && title !== this.song) { this.song = title; this._mediaInfo(); this.onChange?.(); }
      } catch { /* no feed, or not allowed: the station's name is enough */ }
    };
    poll();
    this._meta = setInterval(poll, 15000);
  }
  _stopMeta() { clearInterval(this._meta); this._meta = 0; }

  // The phone's lock screen and headphone buttons.
  _media() {
    const ms = navigator.mediaSession;
    if (!ms) return;
    try {
      ms.setActionHandler('play', () => this.play());
      ms.setActionHandler('pause', () => this.pause());
      ms.setActionHandler('stop', () => this.stop());
      const step = d => { const ok = this.stations().filter(s => !s.blocked), i = ok.findIndex(s => s.url === this.station?.url); this.play(ok[(i + d + ok.length) % ok.length]); };
      ms.setActionHandler('previoustrack', () => step(-1));
      ms.setActionHandler('nexttrack', () => step(1));
    } catch { }
  }
  _mediaInfo() {
    const ms = navigator.mediaSession;
    if (!ms || !this.station || typeof MediaMetadata === 'undefined') return;
    ms.metadata = new MediaMetadata({ title: this.song || this.station.name, artist: this.song ? this.station.name : 'FitMon radio', album: 'FitMon',
      artwork: [{ src: 'assets/tuko-lift2-512.png', sizes: '512x512', type: 'image/png' }] });
  }
  _mediaState() { if (navigator.mediaSession) navigator.mediaSession.playbackState = this.playing ? 'playing' : this.status === 'paused' ? 'paused' : 'none'; }
}
