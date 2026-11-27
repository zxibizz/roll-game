// The shell's screens, shared by the games: a sheet over the game (a glass card), the language sheet and the
// settings sheet. They build their own markup (kit/ui.css styles it), so a game only adds a button that opens them.
import { LANGS, LANG_ORDER, lang, pinned, deviceLang, setLang, t } from './i18n.js';
import { icon } from './icons.js';
import { canHaptic, applyVolume, note } from './audio.js';

export const $ = (id) => document.getElementById(id);
export const on = (id, fn) => $(id).addEventListener('click', fn);

// Sheets open one over another; Escape and a tap beside the card close the top one (unless it is `modal`).
const stack = [];
// (the key is the sheet's alone: a game's own keydown listener, added later, does not see it)
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !stack.length || stack[stack.length - 1].modal) return;
  stack[stack.length - 1].close();
  e.preventDefault(); e.stopImmediatePropagation();
});

export function sheet(id, { label = '', modal = false, onClose = () => {}, cls = '' } = {}) {
  const el = document.createElement('section');
  el.className = 'screen tint ' + cls; el.id = id; el.hidden = true;
  const card = document.createElement('div');
  card.className = 'card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  if (label) card.setAttribute('aria-label', label);
  el.append(card);
  document.body.append(el);
  const s = {
    el, card, modal,
    get open() { return !el.hidden; },
    show() { if (!el.hidden) return; el.hidden = false; stack.push(s); },
    close() {
      if (el.hidden) return;
      el.hidden = true;
      const i = stack.indexOf(s); if (i >= 0) stack.splice(i, 1);
      onClose();
    },
  };
  el.addEventListener('click', (e) => { if (e.target === el && !modal) s.close(); });
  return s;
}
export const anySheetOpen = () => stack.length > 0;
// close the top sheet (a game's own key for "back"); false when none is open
export function closeTopSheet() {
  if (!stack.length) return false;
  stack[stack.length - 1].close();
  return true;
}

// a round "done" button for the bottom of a card
export function doneButton(onClick) {
  const b = document.createElement('button');
  b.className = 'ob'; b.setAttribute('aria-label', t('kit.done')); b.innerHTML = icon('done');
  b.addEventListener('click', onClick);
  return b;
}

// The language sheet: the device's language across the top, then every language by its own name. A pick reloads
// the page (every text is put in at startup); beforeReload() — the game saves what it must first; words: false — the
// device's language as the globe and its name only, for a game with no words in its interface.
export function langSheet({ beforeReload = () => {}, drop = [], words = true } = {}) {
  const s = sheet('kitLangs', { label: t('lang.title'), cls: 'langs-sheet' });
  const list = document.createElement('div');
  list.className = 'langs';
  s.card.append(list, doneButton(() => s.close()));
  // (lang= on each: the name is drawn with the fonts of its own script)
  const opt = (code, html, isOn, cls = '') => `<button class="${cls}${isOn ? ' on' : ''}" data-lang="${code}"${code ? ` lang="${code}"` : ''} aria-pressed="${isOn}">${html}</button>`;
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lang]');
    if (!b) return;
    const code = b.dataset.lang || null;
    if (code === (pinned ? lang : null)) { s.close(); return; }
    beforeReload(); setLang(code, { drop });
  });
  return {
    sheet: s,
    open() {
      const auto = words ? `${t('lang.auto')} · ${LANGS[deviceLang]['lang.name']}` : LANGS[deviceLang]['lang.name'];
      list.innerHTML = opt('', `${icon('globe')}<span>${auto}</span>`, !pinned, 'auto') +
        LANG_ORDER.map((c) => opt(c, LANGS[c]['lang.name'], !!pinned && c === lang)).join('');
      s.show();
    },
  };
}

// The settings sheet: volume, music (when the game has any), vibration (only where the web can vibrate: Android),
// then the game's own rows, then Done. settings — the game's settings object ({ vol, music, haptic, …}, changed in
// place); save() — store it; rows — elements (or functions returning one) the game adds; preview — a sound for the
// volume slider.
export function settingsSheet(settings, { save = () => {}, music = false, rows = [], preview = null, onClose = () => {} } = {}) {
  const s = sheet('kitSettings', { label: t('kit.settings'), onClose: () => { save(); onClose(); } });
  const slider = (key, ic, label) => {
    const l = document.createElement('label');
    l.className = 'sl';
    l.innerHTML = `${icon(ic)}<input type="range" min="0" max="100" step="5" aria-label="${label}">`;
    const input = l.querySelector('input');
    input.dataset.key = key;
    input.value = String(Math.round(settings[key] * 100));
    input.addEventListener('input', () => { settings[key] = Number(input.value) / 100; applyVolume(); });
    input.addEventListener('change', () => {
      save();
      if (key === 'vol') (preview || (() => note(523, { type: 'triangle', vol: 0.2, dur: 0.2, lp: 2400 })))();
    });
    return l;
  };
  s.card.append(slider('vol', 'vol', t('kit.volume')));
  if (music) s.card.append(slider('music', 'music', t('kit.music')));
  // (where the web can vibrate: decided at every opening, the primary pointer of a tablet may change)
  const vibe = switchRow('vibe', t('kit.vibration'), () => settings.haptic, (v) => { settings.haptic = v; save(); });
  s.card.append(vibe);
  for (const r of rows) s.card.append(typeof r === 'function' ? r() : r);
  s.card.append(doneButton(() => s.close()));
  return {
    sheet: s,
    open() {
      // the values may have changed meanwhile
      for (const input of s.card.querySelectorAll('input[data-key]')) input.value = String(Math.round(settings[input.dataset.key] * 100));
      vibe.hidden = !canHaptic();
      for (const sw of s.card.querySelectorAll('.sw')) sw.sync();
      s.show();
    },
    close: () => s.close(),
  };
}

// a row with an icon and an on/off switch
export function switchRow(ic, label, get, set) {
  const row = document.createElement('div');
  row.className = 'sl';
  row.innerHTML = `${icon(ic)}<span class="gap"></span><button class="sw" role="switch" aria-label="${label}"></button>`;
  const sw = row.querySelector('.sw');
  sw.sync = () => sw.setAttribute('aria-checked', String(!!get()));
  sw.addEventListener('click', () => { set(!get()); sw.sync(); });
  sw.sync();
  return row;
}

// a small version label in a corner of the home screen (kept tappable for a developer's secret, if the game wants)
export function versionLabel(host, version) {
  const v = document.createElement('div');
  v.className = 'ver'; v.textContent = 'v' + version; v.dataset.tap = '';
  host.append(v);
  return v;
}
