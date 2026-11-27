// Localization shared by the games. The language follows the device by default (navigator.languages, the first
// supported one wins); the player can pick another one in the language sheet (setLang, remembered on the device),
// and `?lang=xx` in the address does the same (`?lang=auto` goes back to the device language). English is the
// fallback for unknown locales and for keys a language lacks.
//
// Two layers of words: the kit's own (kit/lang/*.js: the shell — pause, settings, language, update…) and the game's
// (public/lang/*.js, given to initI18n). A game's key wins over a kit key of the same name, but a game must not
// define `kit.*` keys (test/kit.test.js checks that).
// A dictionary value is either a string or a function of the call's arguments (numbers, names).
import en from './lang/en.js';
import de from './lang/de.js';
import es from './lang/es.js';
import fr from './lang/fr.js';
import it from './lang/it.js';
import ja from './lang/ja.js';
import ko from './lang/ko.js';
import nl from './lang/nl.js';
import pl from './lang/pl.js';
import pt from './lang/pt.js';
import ru from './lang/ru.js';
import tr from './lang/tr.js';
import zh from './lang/zh.js';

// Portuguese is Brazilian, Chinese is Simplified: other variants of these languages get them too
export const KIT_LANGS = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
// the language list for the picker: Latin script alphabetically by native name, then the others
export const LANG_ORDER = ['de', 'en', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'tr', 'ru', 'ja', 'ko', 'zh'];

export function pickLang(wanted, langs = KIT_LANGS) {
  for (const tag of wanted) {
    const base = String(tag || '').toLowerCase().split(/[-_]/)[0];
    if (langs[base]) return base;
  }
  return 'en';
}

// filled in by initI18n (live bindings: modules that import them see the values once it has run)
export let LANGS = KIT_LANGS;   // code → merged dictionary (kit words under the game's)
export let lang = 'en';         // the language in use
export let pinned = null;       // the language the player picked, or null — follow the device
export let deviceLang = 'en';
let dict = en, base = en, store = 'game.lang';

function chosen() {
  if (typeof location === 'undefined') return null;
  const q = new URLSearchParams(location.search).get('lang');
  try {
    if (q === 'auto') localStorage.removeItem(store);
    else if (q) localStorage.setItem(store, pickLang([q]));
    return localStorage.getItem(store);
  } catch { return q && q !== 'auto' ? q : null; }   // no storage (private mode): the URL alone carries the choice
}

// app: the game's id (the storage key is `<app>.lang`); langs: code → the game's dictionary, for every kit language
export function initI18n({ app, langs }) {
  store = `${app}.lang`;
  LANGS = Object.fromEntries(Object.keys(KIT_LANGS).map((c) => [c, { ...KIT_LANGS[c], ...(langs[c] || {}) }]));
  const fromBrowser = typeof navigator === 'undefined' ? [] : (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]);
  pinned = chosen();
  deviceLang = pickLang(fromBrowser);
  lang = pinned ? pickLang([pinned, ...fromBrowser]) : deviceLang;
  dict = LANGS[lang]; base = LANGS.en;
  if (typeof document !== 'undefined') translatePage();
  return { lang, pinned, deviceLang };
}

// pick a language (null — follow the device) and reload: every text is put in from the dictionary at startup.
// drop: query parameters that must not survive the reload (an invite already answered, say)
export function setLang(code, { drop = [] } = {}) {
  let stored = true;
  try { if (code) localStorage.setItem(store, code); else localStorage.removeItem(store); } catch { stored = false; }
  const q = new URLSearchParams(location.search);
  q.delete('lang');
  for (const k of drop) q.delete(k);
  if (!stored && code) q.set('lang', code);   // without storage the URL keeps the choice
  location.replace(location.pathname + (q.toString() ? '?' + q : ''));
}

export const has = (key) => key in dict || key in base;

export function t(key, ...args) {
  const v = dict[key] ?? base[key];
  if (v === undefined) return key;
  return typeof v === 'function' ? v(...args) : v;
}

// Static page text: data-t → text, data-t-aria → aria-label; the page title, the install name, the manifest of the
// language and <html lang>. Last of all the `loading` class goes: until then the page stays hidden (kit/ui.css), so
// there is no flash of the wrong language.
export function translatePage(doc = document) {
  const name = t('app.name');
  doc.title = name;
  doc.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', name);
  doc.querySelector('meta[name="description"]')?.setAttribute('content', t('app.desc'));
  if (lang !== 'en') doc.querySelector('link[rel="manifest"]')?.setAttribute('href', `manifest.${lang}.webmanifest`);
  for (const el of doc.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of doc.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  doc.documentElement.lang = lang;
  doc.documentElement.classList.remove('loading');
}
