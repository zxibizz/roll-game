// The screen, shared by the games: the window's size on phones and tablets, the canvas, the frame loop. Each rule
// here cost a round of screenshots from a phone in an earlier game (snake, Roll, Fruit Defense); read the comments
// before changing one.
//
// - Installed on an iPhone (a home-screen app), iOS makes the window shorter than the screen by the status bar, and
//   the page can't draw below the window unless it is itself as tall as the screen. So then the page, the canvas and
//   the screens take the screen's height (--app-h and the `tall` class; inside the page, absolute: iOS clips fixed
//   elements at the short window's edge, kit/ui.css). Only when the width matches the screen and the difference is a
//   strip, not a keyboard. The window height itself is not watched: iOS switches it back and forth; the loop looks
//   twice a second instead, and the page's events only ask for a look.
// - On newer iOS (26.x, seen 2026-11-20) the window may start below the status bar (its safe-area top is 0): the
//   page is stretched only when it really lies under the status bar (safe-area top > 20), or its bottom goes off the
//   screen.
// - The status bar over the page frosts what is under it: the `pwa` class (set by the line in index.html before the
//   first paint) moves the top row down 16 px more (kit/ui.css).
// - iOS takes two quick taps for its double-tap gesture and shifts or zooms the page even with touch-action: none:
//   a second tap soon after the first is not the browser's, and the page never stays scrolled.
// - The canvas is made by the script and made anew on every new size: a canvas from the markup came out blurry in
//   Chrome on iOS at any size. At most 2 device pixels per CSS pixel and MAX_PX pixels in all (a tablet at full
//   density cost two to three times a phone's frame for a picture one hardly sees as sharper).
const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
export const IOS = /iPhone|iPad|iPod/.test(UA) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const IOS_PWA = typeof navigator !== 'undefined' && navigator.standalone === true && /iPhone|iPod/.test(UA);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// The phone's safe areas (notch, home bar) in CSS px, read from CSS env() through a probe element.
// For checks: ?insets=top,right,bottom,left in the address fakes them.
export function safeInsets() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(d);
  const cs = getComputedStyle(d), v = (k) => parseFloat(cs[k]) || 0;
  const r = { t: v('paddingTop'), r: v('paddingRight'), b: v('paddingBottom'), l: v('paddingLeft') };
  d.remove();
  const fake = new URLSearchParams(location.search).get('insets');
  if (fake) { const f = fake.split(',').map((x) => parseFloat(x) || 0); [r.t, r.r, r.b, r.l] = [0, 1, 2, 3].map((k) => f[k] || 0); }
  return r;
}

let underBar = true;
// the page's height: the window's, or the screen's in the current orientation (iOS reports the screen in portrait)
export function fullHeight() {
  const iw = innerWidth, ih = innerHeight;
  if (!IOS_PWA || !underBar || !screen.width || !screen.height) return ih;
  const portrait = ih >= iw, sh = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const sw = portrait ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  return Math.abs(sw - iw) < 2 && sh > ih && sh - ih < 120 ? sh : ih;
}

// The view: its size in CSS px, the safe areas, the top offset under a frosted status bar, the scale of the
// interface on tablets (`ui`, 1 to uiMax, CSS --ui). onResize(view) is called after every new layout.
export const view = { w: 0, h: 0, portrait: true, insets: { t: 0, r: 0, b: 0, l: 0 }, top: 0, ui: 1, tall: false, pwa: false };
let onResize = () => {}, uiOf = null, sizeAt = -Infinity;

function layout() {
  const root = document.documentElement;
  view.pwa = root.classList.contains('pwa');
  underBar = !IOS_PWA || safeInsets().t > 20 || innerWidth > innerHeight;   // (on its side the status bar is hidden)
  const w = innerWidth, h = fullHeight();
  const sh = h > w ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  view.tall = IOS_PWA && (h !== innerHeight || h === sh);
  root.style.setProperty('--app-h', view.tall ? `${h}px` : '');
  root.classList.toggle('tall', view.tall);
  if (view.tall) scrollTo(0, 0);
  view.w = w; view.h = h; view.portrait = h >= w;
  view.insets = safeInsets();
  view.top = view.insets.t + (view.pwa && view.portrait ? 16 : 0);
  view.ui = uiOf ? uiOf(view) : clamp(Math.min(Math.min(w, h) / 480, (h - 40) / 420), 1, 1.5);
  root.style.setProperty('--ui', String(view.ui));
  onResize(view);
}

// the loop calls this every frame; it looks at most twice a second (force: now)
export function checkSize(t = performance.now(), force = false) {
  if (!force && t - sizeAt < 500) return;
  sizeAt = t;
  if (innerWidth !== view.w || fullHeight() !== view.h) layout();
}
const sizeNow = () => checkSize(performance.now(), true);

// Call once, before the first frame. resize(view) — the game lays itself out; ui(view) — its own scale for the
// interface, if the default (bigger on tablets) does not suit it.
export function initShell({ resize = () => {}, ui = null } = {}) {
  onResize = resize; uiOf = ui;
  if (navigator.standalone === true) document.documentElement.classList.add('pwa');
  addEventListener('resize', () => layout());
  if (window.visualViewport) visualViewport.addEventListener('resize', sizeNow);
  addEventListener('pageshow', sizeNow);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(sizeNow, 300); });   // the canvas may have been dropped meanwhile
  const unscroll = () => { if (scrollX || scrollY) scrollTo(0, 0); };
  addEventListener('scroll', unscroll);
  if (window.visualViewport) visualViewport.addEventListener('scroll', unscroll);
  let lastEnd = 0;
  document.addEventListener('touchend', (e) => {
    const t = performance.now();
    // (not on controls: there it would swallow the second click, and they have touch-action: manipulation; nor on an
    // element marked data-tap, which counts quick taps of its own — a hidden developer gesture, say)
    if (t - lastEnd < 400 && !e.target.closest('button, a, label, input, select, textarea, [data-tap]')) e.preventDefault();
    lastEnd = t;
  }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });   // no pinch-zoom of the page
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault(); });   // a long press is the game's
  layout();
  return view;
}

// The canvas: made anew for every size (see the top of the file). quality (0..1, from Quality below) scales the
// density down on slow devices. Returns { cv, ctx, dpr, W, H } — W and H in device pixels.
export const MAX_PX = 2.5e6;
export function makeCanvas(host, old = null, { quality = 1, maxPx = MAX_PX, maxDpr = 2, id = 'cv' } = {}) {
  const w = view.w, h = view.h;
  const dpr = Math.min(maxDpr, devicePixelRatio || 1, Math.sqrt(maxPx / Math.max(1, w * h))) * quality;
  const cv = document.createElement('canvas');
  cv.id = id;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  if (old && old.cv && old.cv.parentNode) {
    old.cv.replaceWith(cv);
    old.cv.width = old.cv.height = 0;   // Safari keeps the memory of a dropped canvas until its size is zero
  } else host.prepend(cv);
  return { cv, ctx: cv.getContext('2d'), dpr, W: cv.width, H: cv.height };
}

// The frame loop. The next frame is requested first, and every frame runs inside try: an error in one frame must
// not stop the game for good, nor leave the canvas turned or transparent (frame() starts from a clean state: the
// game sets its transform every frame). dt is in seconds, at most 1/20 (a hidden tab comes back without a leap).
export function loop(frame) {
  let last = performance.now();
  function tick(t) {
    requestAnimationFrame(tick);
    const dt = clamp((t - last) / 1000, 0, 1 / 20);
    last = t;
    try {
      checkSize(t);
      frame(dt, t);
    } catch (e) {
      console.error(e);
    }
  }
  requestAnimationFrame(tick);
}

// Slow frames lower the resolution a step (to min at most) for the rest of the visit. Only when the script's own work
// is heavy too: a screen held to 30 frames a second (a phone saving its battery) with cheap frames is left alone. A
// step that did not make the frames at least a tenth quicker is taken back, and then nothing is tried any more: the
// time goes somewhere the resolution does not help. Never back up otherwise: a picture going sharp and soft by turns
// is worse than either. The game calls watch(gap, work) for frames that matter (the game running, not a menu) and
// makes a new canvas when it returns true.
export class Quality {
  constructor({ window = 90, slow = 22, work = 9, step = 0.85, gain = 0.9, min = 0.6 } = {}) {
    Object.assign(this, { win: window, slow, workMin: work, step, gain, min, value: 1, done: false, n: 0, gap: 0, work: 0, before: null });
  }
  reset() { this.n = this.gap = this.work = 0; }
  watch(gap, work) {
    if (this.done || document.hidden || gap <= 0 || gap > 200) { this.reset(); return false; }
    this.n++; this.gap += gap; this.work += work;
    if (this.n < this.win) return false;
    const avg = this.gap / this.n, slow = avg > this.slow && this.work / this.n > this.workMin;
    this.reset();
    if (this.before && avg > this.before.gap * this.gain) { this.value = this.before.value; this.done = true; return true; }   // it did not help
    this.before = null;
    if (!slow || this.value <= this.min) return false;
    this.before = { value: this.value, gap: avg };
    this.value = Math.max(this.min, this.value * this.step);
    return true;
  }
}
