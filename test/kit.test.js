// The checks every game gets from game-kit: its copy of the kit is untouched, the server serves the game and nothing
// else, the offline cache knows every file and the versions agree, the page has what an installed game needs, and
// every language has every word. Not edited in the game (see tools/kit-sync.mjs); the game's own tests sit beside it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server/server.js';
import { listAssets, readVersions } from '../tools/release.mjs';
import { hash } from '../tools/kit-sync.mjs';
import { KIT_LANGS, LANG_ORDER, pickLang } from '../public/kit/i18n.js';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const exists = (f) => fs.existsSync(path.join(ROOT, f));

test('kit: the copy of game-kit is the one in kit.lock.json, untouched', () => {
  const lock = json('kit.lock.json');
  assert.match(lock.kit, /^\d+\.\d+\.\d+$/);
  for (const [f, h] of Object.entries(lock.files)) {
    assert.ok(exists(f), `${f} is missing (node tools/kit-sync.mjs <game-kit>)`);
    assert.equal(hash(path.join(ROOT, f)), h, `${f} differs from game-kit ${lock.kit}: change it in game-kit and sync`);
  }
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  for (const f of walk('public/kit')) assert.ok(f in lock.files, `${f} is not part of game-kit: the game's own files live outside public/kit/`);
});

// ---------- server ----------
let server, base;
before(async () => {
  server = createServer();
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('server: healthz', async () => {
  const r = await fetch(base + '/healthz');
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
});

test('server: the page and the modules with the right types', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match((await fetch(base + '/kit/i18n.js')).headers.get('content-type'), /javascript/);
  assert.match((await fetch(base + '/sw.js')).headers.get('content-type'), /javascript/);
  assert.match((await fetch(base + '/manifest.webmanifest')).headers.get('content-type'), /manifest\+json/);
  assert.match((await fetch(base + '/kit/ui.css')).headers.get('content-type'), /text\/css/);
});

test('server: no files outside public/, no writes', async () => {
  assert.equal((await fetch(base + '/%2e%2e/package.json')).status, 404);
  assert.equal((await fetch(base + '/..%2fpackage.json')).status, 404);
  assert.equal((await fetch(base + '/nope.js')).status, 404);
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
});

// ---------- versions and the offline cache ----------
test('offline: the versions agree and sw.js lists every file of public/', () => {
  const v = readVersions(ROOT);
  assert.match(v.page || '', /^\d+\.\d+\.\d+$/, 'public/version.js: export const VERSION = \'X.Y.Z\';');
  assert.equal(v.sw, v.page, 'sw.js and version.js: node tools/release.mjs X.Y.Z');
  assert.equal(v.pkg, v.page, 'package.json and version.js: node tools/release.mjs X.Y.Z');
  assert.deepEqual(v.assets, listAssets(ROOT), 'the file list in sw.js is stale: node tools/release.mjs --assets');
  for (const f of v.assets) if (f !== './') assert.ok(exists('public/' + f), f);
  const sw = read('public/sw.js');
  assert.match(sw, /importScripts\('kit\/sw-core\.js'\)/);
  assert.match(sw, /kitWorker\(\{/);
});

// ---------- the page ----------
test('page: what an installed game needs is there from the first version', () => {
  const html = read('public/index.html');
  // the status bar setting is remembered at install time, till the game is installed anew (WebKit 316008)
  for (const re of [/name="viewport" content="[^"]*viewport-fit=cover/, /name="apple-mobile-web-app-status-bar-style" content="black-translucent"/,
    /name="apple-mobile-web-app-capable" content="yes"/, /name="mobile-web-app-capable" content="yes"/, /name="theme-color"/,
    /rel="manifest" href="manifest\.webmanifest"/, /rel="apple-touch-icon"/, /navigator\.standalone === true[^<]*classList\.add\('pwa'\)/,
    /<html [^>]*class="loading"/, /href="kit\/ui\.css"/]) assert.match(html, re);
  const m = json('public/manifest.webmanifest');
  assert.equal(m.display, 'standalone');
  assert.ok(m.theme_color && m.background_color && m.start_url && m.scope);
  for (const ic of m.icons) assert.ok(exists('public/' + ic.src), ic.src);
  assert.ok(m.icons.some((i) => i.sizes === '512x512') && m.icons.some((i) => i.sizes === '192x192'));
});

// ---------- languages ----------
const game = {};
before(async () => {
  for (const c of Object.keys(KIT_LANGS)) game[c] = exists(`public/lang/${c}.js`) ? (await import(`../public/lang/${c}.js`)).default : null;
});

test('i18n: the device language is picked by its base, English otherwise', () => {
  assert.equal(pickLang(['ru-RU', 'en']), 'ru');
  assert.equal(pickLang(['pt-PT']), 'pt');
  assert.equal(pickLang(['zh-Hant-TW']), 'zh');
  assert.equal(pickLang(['xx', 'de-AT']), 'de');
  assert.equal(pickLang(['xx']), 'en');
  assert.deepEqual([...LANG_ORDER].sort(), Object.keys(KIT_LANGS).sort());
});

test('i18n: every language of the kit has the game\'s words, exactly the keys of English, of the same kind', () => {
  const ref = game.en;
  assert.ok(ref, 'public/lang/en.js');
  assert.ok(typeof ref['app.name'] === 'string' && ref['app.name'] && typeof ref['app.desc'] === 'string' && ref['app.desc']);
  for (const [code, d] of Object.entries(game)) {
    assert.ok(d, `public/lang/${code}.js is missing`);
    assert.deepEqual(Object.keys(d).filter((k) => !(k in ref)), [], `${code}: unknown keys`);
    assert.deepEqual(Object.keys(ref).filter((k) => !(k in d)), [], `${code}: missing keys`);
    for (const k of Object.keys(d)) {
      assert.equal(typeof d[k], typeof ref[k], `${code}: ${k}`);
      if (typeof d[k] === 'string') assert.ok(d[k].trim(), `${code}: ${k} is empty`);
      assert.ok(!/^(kit|lang)\./.test(k), `${code}: ${k} — kit.* and lang.* are the kit's words`);
    }
  }
  for (const [code, d] of Object.entries(KIT_LANGS)) assert.deepEqual(Object.keys(d).sort(), Object.keys(KIT_LANGS.en).sort(), `kit ${code}`);
});

test('i18n: every key the page asks for exists', () => {
  const html = read('public/index.html'), words = { ...KIT_LANGS.en, ...game.en };
  for (const m of html.matchAll(/data-t(?:-aria)?="([^"]+)"/g)) assert.ok(m[1] in words, `index.html asks for ${m[1]}`);
});

test('i18n: a manifest for every language, the same as the English one but for its words', () => {
  const baseM = json('public/manifest.webmanifest');
  assert.equal(baseM.name, game.en['app.name']);
  for (const code of Object.keys(KIT_LANGS)) {
    if (code === 'en') continue;
    const f = `public/manifest.${code}.webmanifest`;
    assert.ok(exists(f), f);
    const m = json(f);
    assert.equal(m.lang, code);
    assert.equal(m.name, game[code]['app.name'], `${f}: name`);
    assert.equal(m.description, game[code]['app.desc'], `${f}: description`);
    const strip = (o) => { const { name, short_name, description, lang, ...rest } = o; return rest; };
    assert.deepEqual(strip(m), strip(baseM), `${f} differs from the English one beyond its words`);
  }
});

test('i18n: Cyrillic lives only in the Russian dictionaries and manifest — code, comments and docs are English', () => {
  const skip = /(^|\/)(node_modules|\.git)(\/|$)|\/ru\.js$|manifest\.ru\.webmanifest$/;
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })
    .flatMap((e) => { const rel = d ? `${d}/${e.name}` : e.name; return skip.test(rel) ? [] : e.isDirectory() ? walk(rel) : [rel]; });
  for (const f of walk('')) {
    if (!/\.(js|mjs|html|css|md|json|webmanifest|yml|yaml)$|Dockerfile$/.test(f)) continue;
    assert.ok(!/[\u0400-\u04FF]/.test(read(f)), `${f} has Cyrillic`);
  }
});
