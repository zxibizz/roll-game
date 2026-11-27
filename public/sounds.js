// Sound: the game's own effects, the hum of the rolling ball and the wind in the air, built of the kit's notes and
// noise (kit/audio.js: the audio context, its waking on iPhones, the chain against crackle, the music and vibration).
// The page calls sfx.*; nothing here knows about the game's state. `settings` is the page's settings object
// ({ vol, music, haptic }, 0..1), read on every sound, so a slider works at once.
import { initAudio as kitInit, applyVolume, note, burst, knock, semi, vary, haptic as buzz, canHaptic, muffleMusic,
  audioTap as kitTap, live, fxBus, noiseBuffer, level } from './kit/audio.js';

export { applyVolume, canHaptic, muffleMusic };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// background music: MP3 recordings (CC0, sources in the README), played by the kit
export const MUSIC = ['run', 'adventure', 'chase', 'sport', 'space'];

export function initAudio(settings) {
  kitInit(settings, { tracks: MUSIC, onContext: () => { hum = null; } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setHum(0, 0); });
}

// for the test scripts: the nodes the sound goes through, and the parts a script can play by hand
export const audioTap = () => ({ ...kitTap(), setHum, sfx });

// ---- the hum of the rolling ball: noise through a low-pass filter, louder and brighter with the speed ----
// In the air the hum fades out (over a fifth of a second: cut at once, it left a hole of silence) and a soft wind
// takes over: noise through a band-pass at 400–900 Hz, louder with the speed and with `air` (1 for a jump, less in a
// flight), rising and fading smoothly. It stays a little quieter than the hum on a phone speaker (measured in the
// 300–4000 Hz band, ~/scripts/roll-sound/wind.py): at 0.55 it was over 4 dB louder and drowned the rolling.
let hum = null;
const WIND = 0.13;
export function setHum(speed, onGround, air = 0) {   // speed 0..1 of the top speed
  const actx = live();
  if (!actx || document.hidden) { if (hum) { try { hum.g.gain.value = 0; hum.wg.gain.value = 0; } catch { /* */ } hum.k = -1; hum.w = -1; } return; }
  if (!hum || hum.ctx !== actx) {
    try {
      const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), g = actx.createGain();
      s.buffer = noiseBuffer(); s.loop = true; fl.type = 'lowpass'; fl.Q.value = 0.8; g.gain.value = 0;
      s.connect(fl); fl.connect(g); g.connect(fxBus()); s.start();
      const ws = actx.createBufferSource(), wf = actx.createBiquadFilter(), wg = actx.createGain();
      ws.buffer = noiseBuffer(); ws.loop = true; wf.type = 'bandpass'; wf.Q.value = 0.7; wg.gain.value = 0;
      ws.connect(wf); wf.connect(wg); wg.connect(fxBus()); ws.start(0, 0.9);   // (another place in the noise than the hum)
      hum = { ctx: actx, s, fl, g, ws, wf, wg, k: -1, vol: -1, w: -1 };
    } catch { hum = null; return; }
  }
  wind(speed, air);
  // called every frame, but the sound is only told when it should really change: every call added two events to
  // the parameters' timelines, a hundred and twenty a second for the whole run
  const t = actx.currentTime, k = onGround ? clamp(speed, 0, 1) : 0;
  const vol = level();
  if (Math.abs(k - hum.k) < 0.02 && (k > 0) === (hum.k > 0) && vol === hum.vol) return;
  hum.k = k; hum.vol = vol;
  hum.g.gain.setTargetAtTime(k > 0 ? (0.05 + 0.13 * k) * vol : 0, t, k > 0 ? 0.08 : 0.07);
  hum.fl.frequency.setTargetAtTime(160 + 520 * k, t, 0.1);
}
function wind(speed, air) {
  const t = hum.ctx.currentTime, w = clamp(air, 0, 1) * (0.45 + 0.55 * clamp(speed, 0, 1.5)), vol = level();
  if (Math.abs(w - hum.w) < 0.02 && (w > 0) === (hum.w > 0) && vol === hum.wvol) return;
  const up = w > hum.w;
  hum.w = w; hum.wvol = vol;
  hum.wg.gain.setTargetAtTime(w > 0 ? WIND * w * vol : 0, t, up ? 0.1 : 0.15);
  hum.wf.frequency.setTargetAtTime(400 + 500 * Math.min(1, w), t, 0.15);
}

// ---- effects ----
// Everything sits low (150–800 Hz): high beeps tire on a phone speaker.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];   // a pentatonic ladder for stars taken in a row
let combo = 0, run = 0, comboAt = 0;
export const sfx = {
  tap() { note(420, { type: 'triangle', vol: 0.12, dur: 0.07, to: 300, lp: 1500 }); },
  // Stars taken in a row climb a pentatonic ladder; every fifth in a row adds a glint on top. Returns how many in a
  // row this one makes, so the picture can follow.
  star(pan = 0) {
    const now = performance.now();
    run = now - comboAt < 900 ? run + 1 : 1;
    combo = Math.min(SCALE.length - 1, run - 1);
    comboAt = now;
    const f = semi(330, SCALE[combo]);
    note(f, { type: 'triangle', vol: 0.2, dur: 0.22, lp: 2400, pan: pan * 0.5 });
    note(f * 2, { vol: 0.07, dur: 0.3, delay: 0.015, pan: pan * 0.5 });
    if (run % 5 === 0) [12, 19, 24].forEach((n, i) => note(semi(330, SCALE[combo] + n), { vol: 0.06, dur: 0.25, delay: 0.05 + i * 0.045 }));
    return run;
  },
  preview() { note(330, { type: 'triangle', vol: 0.2, dur: 0.22, lp: 2400 }); note(660, { vol: 0.07, dur: 0.3, delay: 0.015 }); },   // the volume slider: the first star's note
  move(dir = 0) {   // a lane change: something heavy starts rolling sideways, heard on the side it goes to
    const m = vary();
    burst({ type: 'bandpass', f0: 340 * m, f1: 760 * m, q: 0.9, vol: 0.22, a: 0.025, dur: 0.13, pan: dir * 0.45 });
    note(110 * m, { vol: 0.07, dur: 0.12, to: 150 * m });
  },
  settle(dir = 0) {   // and drops into its lane
    note(120 * vary(), { vol: 0.16, dur: 0.1, to: 70 });
    burst({ f0: 380 * vary(), f1: 130, vol: 0.14, dur: 0.07, pan: dir * 0.4 });
    knock(0.35, { f: 230, pan: dir * 0.4 });
  },
  bump(dir = 0) {   // no lane there: a dull knock against the edge
    note(150, { vol: 0.25, dur: 0.1, to: 90 });
    knock(0.7, { f: 200, pan: dir * 0.7 });
  },
  drop() { burst({ type: 'bandpass', f0: 1000, f1: 300, q: 1, vol: 0.3, a: 0.01, dur: 0.12 }); },   // thrown down out of the air
  // something rushed past close by: air torn on that side, from far to near
  whoosh(pan = 0, k = 1) {
    const m = vary(0.1);
    burst({ type: 'bandpass', f0: 500 * m, f1: 2200 * m, q: 1.6, vol: 0.28 * k, a: 0.05, dur: 0.16, pan });
    burst({ type: 'bandpass', f0: 2000 * m, f1: 600 * m, q: 1.4, vol: 0.22 * k, a: 0.01, dur: 0.14, delay: 0.12, pan });
  },
  bonus() {
    [0, 4, 7].forEach((n, i) => note(semi(440, n), { type: 'triangle', vol: 0.2, dur: 0.16, delay: i * 0.06, lp: 2600 }));
    burst({ type: 'bandpass', f0: 600, f1: 3000, q: 1, vol: 0.25, a: 0.02, dur: 0.25 });
    note(semi(440, 12), { vol: 0.08, dur: 0.5, delay: 0.18 });
  },
  pop() {   // the shield bursts
    burst({ type: 'bandpass', f0: 1800, f1: 500, q: 1.5, vol: 0.5, dur: 0.16 });
    note(520, { type: 'triangle', vol: 0.22, dur: 0.18, to: 180, lp: 2000 });
    knock(0.8, { f: 300 });
  },
  fly() {   // off the ground
    burst({ type: 'bandpass', f0: 250, f1: 1600, q: 0.8, vol: 0.5, a: 0.2, dur: 0.7 });
    [0, 4, 7, 12, 16, 19].forEach((n, i) => note(semi(330, n), { type: 'triangle', vol: 0.18, dur: i === 5 ? 0.6 : 0.16, delay: i * 0.07, lp: 2800 }));
  },
  flyEnd() { burst({ type: 'bandpass', f0: 1300, f1: 280, q: 0.8, vol: 0.4, a: 0.05, dur: 0.5 }); },
  jump() {
    const m = vary();
    burst({ type: 'bandpass', f0: 300 * m, f1: 1100 * m, q: 1.2, vol: 0.5, a: 0.05, dur: 0.32 });
    note(190 * m, { type: 'triangle', vol: 0.16, dur: 0.2, to: 330 * m, lp: 1200 });
    knock(0.3, { f: 280 });   // the push off the ground
  },
  land(k = 0.5) {
    note(120 * vary(), { vol: 0.35 * (0.5 + k), dur: 0.16, to: 55 });
    burst({ f0: 500 * vary(), f1: 120, vol: 0.5 * (0.4 + k), dur: 0.14 });
    knock(0.4 + 0.6 * k, { f: 300 - 90 * k });   // the harder, the lower
  },
  crash() {
    note(150, { vol: 0.6, dur: 0.35, to: 40 });
    knock(1, { f: 240 }); knock(0.6, { f: 170, delay: 0.06 });
    burst({ f0: 2200, f1: 200, vol: 0.9, dur: 0.3 });
    for (let k = 0; k < 4; k++) burst({ type: 'bandpass', f0: 500 + Math.random() * 700, q: 3, vol: 0.3, dur: 0.06, delay: 0.1 + k * 0.07 + Math.random() * 0.03 });
  },
  fall() {
    note(520, { type: 'triangle', vol: 0.22, dur: 0.75, to: 90, lp: 1600 });
    burst({ type: 'bandpass', f0: 900, f1: 200, q: 1, vol: 0.25, a: 0.1, dur: 0.7 });
  },
  section() {
    burst({ type: 'bandpass', f0: 250, f1: 1400, q: 1, vol: 0.35, a: 0.12, dur: 0.4 });
    knock(0.5, { f: 330, delay: 0.1 });
    note(392, { type: 'triangle', vol: 0.16, dur: 0.18, lp: 2000 });
    note(587, { type: 'triangle', vol: 0.16, dur: 0.3, delay: 0.1, lp: 2400 });
  },
  count(last) { note(last ? 587 : 392, { type: 'triangle', vol: 0.2, dur: last ? 0.3 : 0.12, lp: 2200 }); },
  best() { [0, 4, 7, 12, 16].forEach((n, i) => note(semi(330, n), { type: 'triangle', vol: 0.2, dur: i === 4 ? 0.6 : 0.2, delay: i * 0.09, lp: 2600 })); },
  unlock() { [0, 7, 12].forEach((n, i) => note(semi(294, n), { type: 'triangle', vol: 0.18, dur: 0.35, delay: 0.5 + i * 0.12, lp: 2400 })); },
  over() { note(294, { type: 'triangle', vol: 0.14, dur: 0.25, to: 220, lp: 1500 }); },
};

// ---- vibration: Android only, the web cannot vibrate an iPhone ----
const HAPTIC = { tick: 6, land: 10, section: 14, crash: [60, 40, 120], fall: [20, 60, 80], best: [12, 50, 12, 50, 50] };
export function haptic(kind) { buzz(HAPTIC[kind]); }
