// Sound, shared by the games: effects synthesized with Web Audio, background music and vibration. The game builds its
// own effects out of note() and burst() (its sounds.js); nothing here knows about any one game. `cfg` is the game's
// settings object ({ vol, music, haptic }, volumes 0..1), read on every sound, so a slider works at once.
//
// Rules from the earlier games (Roll 0.22–0.26: crackle; snake: silence on iPhone):
// - iPhone: sound turns on only from a "real" gesture (touch released, click, key), not from pointerdown; after
//   minimizing or a phone call the context may report 'running' and stay silent, so it is replaced on the next
//   gesture (iOS keeps about four contexts, so the old one is closed). Web Audio obeys the silent switch on the side
//   (the owner's choice: navigator.audioSession is left alone).
// - Chrome and other WKWebView browsers on iPhone stay silent until the page has played a regular <audio>, so a
//   silent clip is looped there.
// - Against crackle: a new GainNode starts at 0 before its envelope; every sound starts LEAD ahead of now; attacks
//   of at least 2–3 ms; volume changes glide; finished nodes leave the graph at once.
// - The chain: effects → high-pass (a phone speaker does not play the lows, it rattles) → compressor → a step down →
//   the last guard for everything, the music too.
let cfg = { vol: 0.6, music: 0.4, haptic: true };
let actx = null, bus = null, master = null, busComp = null, fxOut = null, stale = false, stuckAt = 0, resumeBusy = false, resumeTry = 0;
const UA = navigator.userAgent || '';
const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IOS_WEBVIEW = /iPhone|iPad|iPod/.test(UA) && (/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|GSA\//.test(UA) || !/Safari\//.test(UA));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const soundOn = () => cfg.vol > 0;
const canSound = () => soundOn() && actx && (actx.state === 'running' || resumeBusy);
const gainOf = () => cfg.vol * cfg.vol;   // squared: the slider feels more even
const FX_TRIM = 0.7;   // the effects' level after their compressor
// Every effect starts this far ahead of now. Asked for "now" with a short attack, a sound that reached the audio
// thread late (the phone busy with a heavy frame) had its attack in the past and started at full level: a click.
const LEAD = 0.02;
const FX_LOWCUT = 130;
let onNewContext = () => {};

function newAudio() {
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { actx = null; return; }
  const ctx = actx; let ran = ctx.state === 'running';
  ctx.onstatechange = () => {
    if (ctx.state === 'running') ran = true;
    else if (ran && ctx === actx && ctx.state !== 'closed') stale = true;
  };
  try {   // the last guard: whatever piles up never goes past full scale (that crackles)
    master = actx.createDynamicsCompressor();
    master.threshold.value = -3; master.knee.value = 0; master.ratio.value = 20; master.attack.value = 0.001; master.release.value = 0.1;
    master.connect(actx.destination);
  } catch { master = null; }
  try {   // a compressor: louder on a quiet phone speaker, and overlapping sounds don't distort
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.15;
    const trim = actx.createGain(); trim.gain.value = FX_TRIM;
    const low = actx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = FX_LOWCUT; low.Q.value = 0.6;
    bus = actx.createGain(); bus.connect(low); low.connect(comp); comp.connect(trim); trim.connect(master || actx.destination); busComp = comp; fxOut = trim;
  } catch { bus = null; }
  try {   // an empty clip inside the gesture, or old iOS doesn't open the output
    const src = actx.createBufferSource();
    src.buffer = actx.createBuffer(1, 1, 22050); src.connect(actx.destination); src.start(0);
  } catch { /* */ }
  noiseBuf = null;
  onNewContext(actx);
}

let htmlAudio = null;
function silentWav() {   // 0.25 s of silence, 8 kHz, 8 bit
  const n = 2000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
function unlockHtmlAudio() {
  if (!IOS_WEBVIEW || document.hidden) return;
  if (!soundOn()) { if (htmlAudio) htmlAudio.pause(); return; }   // sound is off: don't mute other apps' music
  if (!htmlAudio) {
    try {
      htmlAudio = document.createElement('audio');
      htmlAudio.setAttribute('x-webkit-airplay', 'deny'); htmlAudio.setAttribute('playsinline', '');
      htmlAudio.loop = true; htmlAudio.preload = 'auto'; htmlAudio.src = silentWav();
    } catch { htmlAudio = null; return; }
  }
  if (htmlAudio.paused) { const p = htmlAudio.play(); if (p && p.catch) p.catch(() => {}); }
}
function wake() {
  if (!actx || actx.state === 'running' || resumeBusy) return;
  // an interrupted iOS context may never answer resume(): wait a second at most, or gestures stop helping
  const n = ++resumeTry, done = () => { if (n === resumeTry) resumeBusy = false; };
  resumeBusy = true; setTimeout(done, 1000);
  try { Promise.resolve(actx.resume()).catch(() => {}).finally(done); } catch { done(); }
}
function replaceAudio() {   // only from a gesture
  const old = actx; actx = null;
  if (old) { try { Promise.resolve(old.close()).catch(() => {}); } catch { /* */ } }
  newAudio(); stuckAt = 0; stale = false; resumeTry++; resumeBusy = false;
}
function ensure() {   // only from gestures
  unlockHtmlAudio();
  if (!soundOn()) return;
  if (!actx || (stale && !document.hidden)) replaceAudio();
  if (!actx || actx.state === 'running') { stuckAt = 0; return; }
  const now = performance.now();
  if (!stuckAt) stuckAt = now;
  else if (!resumeBusy && now - stuckAt > 1500) replaceAudio();   // resume() answered, yet gestures don't wake it
  wake();
}

// for test scripts: the nodes the sound goes through
export const audioTap = () => ({ actx, master, busComp, fxOut });
// For a game's own long-running sounds (a hum, a wind): the context when sound can play now (null otherwise), the bus
// the effects go into, the shared looping noise and the master level (squared volume). Nodes made on a context die
// with it: rebuild them in initAudio's onContext.
export const live = () => (canSound() ? actx : null);
export const fxBus = () => out();
export const noiseBuffer = () => noise();
export const level = () => gainOf();

// settings: the game's settings object; tracks: ids of the music files (public/music/<id>.mp3), none — no music;
// onContext(ctx): called for every new audio context (a game with its own long-running nodes rebuilds them there)
export function initAudio(settings, { tracks = [], onContext = () => {} } = {}) {
  cfg = settings; onNewContext = onContext; music.list = tracks;
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown'])
    window.addEventListener(ev, () => { ensure(); musicGesture(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (htmlAudio) htmlAudio.pause();
      musicPause();
      if (actx && IOS) stale = true;
    } else { wake(); musicPlay(); }
  });
  window.addEventListener('online', () => { music.miss.clear(); music.retryAt = 0; });
}

// a setting changed: the volume of what is already sounding follows
export function applyVolume() {
  if (music.gain) {   // glides to the new level (a jump of the gain clicks, and would cut a fade-in short)
    try { const p = music.gain.gain, t = music.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(musicVol(), t, 0.03); } catch { /* */ }
  }
  if (!musicOn()) musicPause(); else if (actx && !document.hidden) musicGesture();
  if (!soundOn() && htmlAudio) htmlAudio.pause();
}

// ---- building blocks ----
const out = () => bus || actx.destination;
function panned(node, pan) {
  if (!pan || !actx.createStereoPanner) { node.connect(out()); return null; }
  const p = actx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); p.connect(out());
  return p;
}
// A sound that has played out is taken out of the graph at once (Safari is known to keep such nodes around).
function unplug(src, ...nodes) {
  src.onended = () => { for (const n of [src, ...nodes]) if (n) try { n.disconnect(); } catch { /* */ } };
}
// A note: f in Hz; attack a, decay until dur (seconds); `to` — where the pitch glides; lp — a low-pass filter for
// softer saws and squares; pan: -1 left … 1 right, where the thing happens; delay — from now.
export function note(f, { type = 'sine', vol = 0.2, a = 0.004, dur = 0.2, delay = 0, to = 0, lp = 0, detune = 0, pan = 0 } = {}) {
  if (!canSound()) return;
  const t = actx.currentTime + LEAD + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f, t);
  g.gain.value = 0;   // silent until its envelope starts (a new gain is at 1: its first sample slipped through at full level)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * gainOf(), t + Math.min(Math.max(a, 0.002), dur * 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let src = o, fl = null;
  if (lp) { fl = actx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); src = fl; }
  src.connect(g); unplug(o, fl, g, panned(g, pan));
  o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise() {   // two seconds of brownish noise, shared by every burst; it loops with no step at the seam
  if (noiseBuf && noiseBuf.ctx === actx) return noiseBuf.buf;
  const n = actx.sampleRate * 2, m = Math.floor(actx.sampleRate * 0.05), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
  const raw = new Float32Array(n + m);
  let last = 0;
  for (let i = 0; i < n + m; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; raw[i] = last * 6; }
  for (let i = 0; i < n; i++) d[i] = i < m ? raw[i] * (i / m) + raw[n + i] * (1 - i / m) : raw[i];
  noiseBuf = { ctx: actx, buf };
  return buf;
}
// a burst of filtered noise: f0 → f1 is the filter sweep
export function burst({ type = 'lowpass', f0 = 800, f1 = 0, q = 0.7, vol = 0.3, a = 0.005, dur = 0.2, delay = 0, pan = 0 } = {}) {
  if (!canSound()) return;
  const t = actx.currentTime + LEAD + delay, s = actx.createBufferSource(), fl = actx.createBiquadFilter(), g = actx.createGain();
  s.buffer = noise(); s.loop = true; g.gain.value = 0;
  fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t);
  if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * gainOf(), t + Math.min(Math.max(a, 0.003), dur * 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); unplug(s, fl, g, panned(g, pan));
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
export const semi = (f, n) => f * Math.pow(2, n / 12);
// the same sound a little different every time: a repeated identical sample reads as a machine
export const vary = (k = 0.05) => 1 + (Math.random() * 2 - 1) * k;
// A knock a phone speaker can actually play: most give almost nothing below 200–300 Hz, so the weight comes from a
// short click (the moment of contact) and a body of 180–400 Hz falling in pitch.
export function knock(k = 1, { f = 260, pan = 0, delay = 0 } = {}) {
  const m = vary(0.06);
  burst({ type: 'highpass', f0: 2500, q: 0.5, vol: 0.3 * k, a: 0.003, dur: 0.03, delay, pan });
  note(f * m, { type: 'triangle', vol: 0.3 * k, a: 0.002, dur: 0.09, to: f * 0.45 * m, lp: 1400, delay, pan });
}

// ---- vibration: Android only, the web cannot vibrate an iPhone ----
const CAN_VIBRATE = !IOS && typeof navigator.vibrate === 'function';
export const canHaptic = () => CAN_VIBRATE && matchMedia('(pointer: coarse)').matches;
// pattern: milliseconds, or an array of on/off milliseconds
export function haptic(pattern) {
  if (!canHaptic() || !cfg.haptic || document.hidden) return;
  try { navigator.vibrate(pattern); } catch { /* */ }
}

// ---- background music ----
// MP3 files in public/music/ (their licences in the game's CREDITS.md). A track is fetched whole, decoded and played
// by an AudioBufferSourceNode: with no <audio> element, phones show no "now playing" card on the lock screen and the
// silent switch is obeyed. Only one track is kept decoded; when it ends, another one starts. Fetched files stay in
// the service worker's music cache, so they keep playing offline.
const MUSIC_K = 3, MUSIC_SR = 32000, MUSIC_FADE = 0.1;
const music = { list: [], buf: null, id: null, src: null, gain: null, ctx: null, t0: 0, off: 0, loading: 0, bad: new Set(), miss: new Set(), retryAt: 0 };
const musicVol = () => Math.min(1, gainOf() * cfg.music * cfg.music * MUSIC_K);   // never past full scale: it bypasses the compressor
const musicOn = () => music.list.length > 0 && musicVol() > 0;
let muffle = null, muffled = false;
function musicOut() {
  if (muffle && muffle.ctx === actx) return muffle.fl;
  try {
    const fl = actx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 0.7; fl.frequency.value = muffled ? 450 : 20000;
    fl.connect(master || actx.destination); muffle = { ctx: actx, fl };
    return fl;
  } catch { return actx.destination; }
}
// the music as if from behind a wall (a lost game), and back
export function muffleMusic(on) {
  muffled = on;
  if (!muffle || muffle.ctx !== actx) return;
  try {
    const t = actx.currentTime, p = muffle.fl.frequency;
    p.cancelScheduledValues(t); p.setValueAtTime(p.value, t);
    p.exponentialRampToValueAtTime(on ? 450 : 20000, t + (on ? 0.35 : 0.6));
  } catch { /* */ }
}
function musicGesture() {
  if (!musicOn() || document.hidden || !actx) { musicPause(); return; }
  if (!music.id && !music.loading) musicNext(); else musicPlay();
}
function musicPlay() {
  if (!music.buf || !actx || !musicOn() || document.hidden || (music.src && music.ctx === actx)) return;
  musicPause();
  try {
    const g = actx.createGain(), s = actx.createBufferSource(), off = music.off % music.buf.duration, t = actx.currentTime;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(musicVol(), t + MUSIC_FADE); g.connect(musicOut());
    s.buffer = music.buf; s.connect(g);
    s.onended = () => { if (s === music.src) musicEnded(); };
    s.start(0, off);
    Object.assign(music, { src: s, gain: g, ctx: actx, t0: actx.currentTime - off });
  } catch { music.src = null; }
}
function musicPause() {
  const s = music.src;
  if (!s) return;
  music.src = null;
  let at = 0;
  try { at = music.ctx.currentTime - music.t0; } catch { /* */ }
  const g = music.gain;
  try {   // fades out instead of stopping dead in the middle of the waveform (that clicked)
    const t = music.ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + MUSIC_FADE);
    s.onended = () => { try { g.disconnect(); } catch { /* */ } };
    s.stop(t + MUSIC_FADE + 0.02);
  } catch { try { s.onended = null; s.stop(); g.disconnect(); } catch { /* */ } }
  music.gain = null;
  if (music.buf && at >= music.buf.duration - 0.05) musicEnded(); else music.off = at;
}
function musicEnded() {
  music.src = null; music.buf = null; music.off = 0;
  musicNext();
}
function musicNext() {
  if (!musicOn() || performance.now() < music.retryAt) return;
  const ok = music.list.filter((id) => !music.bad.has(id) && !music.miss.has(id) && (id !== music.id || music.list.length === 1));
  if (!ok.length) {   // nothing could be fetched: try again in half a minute, on a gesture
    music.id = null; music.miss.clear(); music.retryAt = performance.now() + 30000;
    return;
  }
  musicLoad(ok[Math.floor(Math.random() * ok.length)]);
}
const decodeWith = (c, ab) => new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); });
let musicDec = null;
function decodeMusic(ab) {   // at 32 kHz when the browser can: two thirds of the memory
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  try { if (!musicDec && OAC) musicDec = new OAC(2, 1, MUSIC_SR); } catch { musicDec = null; }
  const viaCtx = () => (actx ? decodeWith(actx, ab) : Promise.reject(new Error('no context')));
  if (!musicDec) return viaCtx();
  let first;
  try { first = decodeWith(musicDec, ab.slice(0)); } catch (e) { first = Promise.reject(e); }
  return first.catch(viaCtx);
}
function musicLoad(id) {
  const n = ++music.loading;
  const fail = (set) => {
    if (n !== music.loading) return;
    music.loading = 0; set.add(id);
    if (set === music.bad) musicNext(); else music.id = null;   // no network: try again on a later gesture
  };
  fetch(`music/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer().catch(() => Promise.reject('net')) : Promise.reject(r.status)), () => Promise.reject('net'))
    .then((ab) => {
      if (n !== music.loading) return null;
      musicPause(); music.buf = null;
      return decodeMusic(ab).catch(() => Promise.reject('decode'));
    })
    .then((b) => {
      if (!b || n !== music.loading) return;
      music.loading = 0;
      Object.assign(music, { buf: b, id, off: 0 });
      musicPlay();
    }, (why) => fail(why === 'decode' ? music.bad : music.miss));   // a server error may pass; a broken file won't
}
