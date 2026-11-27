#!/usr/bin/env node
// The game's version and its offline file list (from game-kit).
//   node tools/release.mjs X.Y.Z   — a new version: public/version.js, public/sw.js and package.json, and the file list
//   node tools/release.mjs --assets — only the file list in public/sw.js (after adding or removing a file in public/)
// Devices stay on the old version until sw.js changes, so every change in public/ needs a new version before its
// release; test/kit.test.js checks that the three versions agree and that the list matches public/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
// not part of a version: music has its own cache (kit/sw-core.js); the worker itself; hidden files
const SKIP = [/^music\//, /^sw\.js$/, /(^|\/)\./];

export function listAssets(root = ROOT) {
  const pub = path.join(root, 'public'), out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name), rel = path.relative(pub, abs).split(path.sep).join('/');
      if (SKIP.some((r) => r.test(rel + (e.isDirectory() ? '/' : '')))) continue;
      if (e.isDirectory()) walk(abs); else out.push(rel);
    }
  };
  walk(pub);
  return ['./', ...out.sort()];
}

export function readVersions(root = ROOT) {
  const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
  const ver = fs.readFileSync(path.join(root, 'public/version.js'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const assets = /const ASSETS = \[([\s\S]*?)\];/.exec(sw);
  return {
    sw: (/const VERSION = '([^']+)';/.exec(sw) || [])[1],
    page: (/export const VERSION = '([^']+)';/.exec(ver) || [])[1],
    pkg: pkg.version,
    assets: assets ? [...assets[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : null,
  };
}

function writeAssets(root, version) {
  const file = path.join(root, 'public/sw.js');
  let sw = fs.readFileSync(file, 'utf8');
  const list = listAssets(root).map((f) => `  '${f}',`).join('\n');
  if (!/const ASSETS = \[[\s\S]*?\];/.test(sw)) throw new Error('public/sw.js has no `const ASSETS = [...];`');
  sw = sw.replace(/const ASSETS = \[[\s\S]*?\];/, `const ASSETS = [\n${list}\n];`);
  if (version) sw = sw.replace(/const VERSION = '[^']+';/, `const VERSION = '${version}';`);
  fs.writeFileSync(file, sw);
}

export function release(root, version) {
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version: ${version} (X.Y.Z)`);
  if (version) {
    const vf = path.join(root, 'public/version.js');
    fs.writeFileSync(vf, fs.readFileSync(vf, 'utf8').replace(/export const VERSION = '[^']+';/, `export const VERSION = '${version}';`));
    const pf = path.join(root, 'package.json'), pkg = JSON.parse(fs.readFileSync(pf, 'utf8'));
    pkg.version = version;
    fs.writeFileSync(pf, JSON.stringify(pkg, null, 2) + '\n');
  }
  writeAssets(root, version);
  return readVersions(root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (!arg) { console.error('usage: node tools/release.mjs X.Y.Z | --assets'); process.exit(2); }
  try {
    const v = release(ROOT, arg === '--assets' ? null : arg);
    console.log(`version ${v.sw}, ${v.assets.length} files offline`);
    if (arg !== '--assets') console.log(`next: commit, then git tag v${arg} && git push origin v${arg}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
