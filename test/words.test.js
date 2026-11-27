// The game's words: every one is used by the page, the title's letters aside (the shell's words are game-kit's).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import en from '../public/lang/en.js';

test('words: every key of the game is asked for by the page or the script', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/client.js', import.meta.url), 'utf8');
  const used = new Set([...html.matchAll(/data-t(?:-aria)?="([^"]+)"/g), ...js.matchAll(/\bt\('([^']+)'\)/g)].map((m) => m[1]));
  for (const k of Object.keys(en)) assert.ok(used.has(k) || ['app.name', 'app.desc'].includes(k), `${k} is not used`);
});
