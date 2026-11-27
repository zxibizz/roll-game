// New versions (see kit/sw-core.js). A new version downloads in the background and waits for the player: the home
// screen shows the update button, and a tap lets it take over and reloads the page. The game also asks for a new
// version itself — on start, when it comes back to the screen on the home screen, and on the way home — at most once
// a minute: an app kept open in the background would otherwise only hear of one when it is started anew. Should a
// new version take over some other way (every other window closed), the page reloads as soon as it is safe: on the
// home screen with no sheet open (`idle()`), or when the game calls home() on its way there.
//
// The game gives: button — its update button (hidden until a version waits); idle() — true when a reload now loses
// nothing. It calls home() whenever it shows the home screen.
let reg = null, checkedAt = -Infinity, asked = false, wanted = false, opts = null;

function check() {
  if (!reg || performance.now() - checkedAt < 60e3) return;
  checkedAt = performance.now();
  reg.update().catch(() => {});   // offline: next time
}

function show() {
  const b = opts.button;
  if (!b) return;
  b.hidden = !(reg && reg.waiting && navigator.serviceWorker.controller);
  if (!asked) { b.disabled = false; b.classList.remove('busy'); }
}

function watch(r) {
  const follow = (sw) => { if (sw) sw.addEventListener('statechange', show); };
  r.addEventListener('updatefound', () => follow(r.installing));
  follow(r.installing);   // one may be on its way already (the browser checks on load by itself)
  show();
}

export function initUpdate({ button = null, idle = () => true, script = 'sw.js' } = {}) {
  opts = { button, idle };
  if (button) {
    button.hidden = true;
    button.addEventListener('click', () => {
      const w = reg && reg.waiting;
      if (!w || !navigator.serviceWorker.controller) { button.hidden = true; return; }
      asked = true; button.disabled = true; button.classList.add('busy');
      w.postMessage('skip');   // it takes over, controllerchange reloads the page
      setTimeout(() => location.reload(), 3000);   // should that not come (the worker was replaced meanwhile): reload anyway
    });
  }
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController && !asked) return;   // the very first install: nothing old is running
    if (asked || opts.idle()) location.reload(); else wanted = true;
  });
  navigator.serviceWorker.register(script).then((r) => { reg = r; watch(r); check(); }).catch(() => {});
  // back on the screen: only on the home screen, never in the middle of a game (an install downloads every file)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && opts.idle()) check(); });
}

// a new version has taken over or the button was tapped: the page reloads soon (a game starting a new round from
// somewhere else than home can reload instead, as home() does)
export const updateWanted = () => wanted || asked;
// ask for a new version now, whenever the last check was (for test scripts)
export function checkNow() { checkedAt = -Infinity; check(); }

// the game is on its way to the home screen: a version that took over meanwhile reloads now, otherwise ask for one
export function home() {
  if (wanted) { location.reload(); return; }
  check();
}
