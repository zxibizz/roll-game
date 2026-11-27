#!/usr/bin/env node
// Brings the game's copy of game-kit up to a version of it (from game-kit).
//   node tools/kit-sync.mjs <game-kit checkout> [--ref vX.Y.Z]
// Without --ref the checkout's working tree is taken as it is; with it, that tag or commit of the checkout.
// The kit's files land in public/kit/ (replaced whole) and in the shared places (server/kit-server.js,
// test/kit.test.js, tools/, Dockerfile, CI); kit.lock.json records their version and hashes. Those files are not
// edited in the game: test/kit.test.js fails if one differs from the lock. A change to them is made in game-kit and
// synced into every game. The offline file list is rewritten afterwards (tools/release.mjs --assets).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
export const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function filesUnder(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...filesUnder(abs, base)); else out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out.sort();
}

// copy kit/ and shared/ of a game-kit tree into a game; returns the lock written
export function sync(kitRoot, gameRoot = ROOT) {
  const version = fs.readFileSync(path.join(kitRoot, 'VERSION'), 'utf8').trim();
  // the files of the old version go first: one the new version no longer has must not stay behind unchecked
  const lockFile = path.join(gameRoot, 'kit.lock.json');
  if (fs.existsSync(lockFile)) {
    for (const rel of Object.keys(JSON.parse(fs.readFileSync(lockFile, 'utf8')).files || {})) {
      if (rel.startsWith('/') || rel.split('/').includes('..')) continue;
      fs.rmSync(path.join(gameRoot, rel), { force: true });
    }
  }
  const kitDst = path.join(gameRoot, 'public/kit');
  fs.rmSync(kitDst, { recursive: true, force: true });
  const files = {};
  const put = (src, rel) => {
    const dst = path.join(gameRoot, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    files[rel] = hash(dst);
  };
  for (const f of filesUnder(path.join(kitRoot, 'kit'))) put(path.join(kitRoot, 'kit', f), 'public/kit/' + f);
  for (const f of filesUnder(path.join(kitRoot, 'shared'))) put(path.join(kitRoot, 'shared', f), f);
  const lock = { kit: version, files };
  fs.writeFileSync(path.join(gameRoot, 'kit.lock.json'), JSON.stringify(lock, null, 2) + '\n');
  return lock;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), at = args.indexOf('--ref');
  const ref = at >= 0 ? args.splice(at, 2)[1] : null, src = args[0];
  if (!src) { console.error('usage: node tools/kit-sync.mjs <game-kit checkout> [--ref vX.Y.Z]'); process.exit(2); }
  let kitRoot = path.resolve(src), tmp = null;
  if (ref) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
    const tar = execFileSync('git', ['-C', kitRoot, 'archive', '--format=tar', ref, 'VERSION', 'kit', 'shared'], { maxBuffer: 64 << 20 });
    execFileSync('tar', ['-x', '-C', tmp], { input: tar });
    kitRoot = tmp;
  }
  const lock = sync(kitRoot);
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  const { release } = await import('./release.mjs');   // the copy just written
  const v = release(ROOT, null);
  console.log(`game-kit ${lock.kit}: ${Object.keys(lock.files).length} files; ${v.assets.length} files offline`);
  console.log('bump the game version before releasing: node tools/release.mjs X.Y.Z');
}
