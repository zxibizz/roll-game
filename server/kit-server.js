// The game's web server (from game-kit): the static files of public/ and /healthz. The game itself runs entirely in
// the browser. A game with more to do (a room server, say) passes its own handlers: routes — path → (req, res, url);
// upgrade — (req, socket, head) for WebSockets; health() — extra fields for /healthz.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};
export const log = (...a) => console.log(new Date().toISOString(), ...a);

export function createServer({ root = new URL('../public/', import.meta.url), routes = {}, upgrade = null, health = () => ({}) } = {}) {
  const PUBLIC = path.resolve(fileURLToPath(root));
  const server = http.createServer(async (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); res.end(); return; }
    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, ...health() }));
      return;
    }
    if (routes[url.pathname]) { routes[url.pathname](req, res, url); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.resolve(PUBLIC, '.' + p);
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(404); res.end(); return; }
    try {
      const data = await fs.readFile(file);
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
        'cache-control': 'no-cache',   // the service worker keeps the files offline; the server always says what is newest
        'x-content-type-options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  });
  if (upgrade) server.on('upgrade', upgrade);
  return server;
}

// start the server when the game's server.js is run as a script (not when a test imports it)
export function main(moduleUrl, name, opts = {}) {
  if (!process.argv[1] || moduleUrl !== pathToFileURL(process.argv[1]).href) return null;
  const PORT = Number(process.env.PORT) || 8080;
  const server = createServer(opts);
  server.listen(PORT, () => log(`${name} on :${PORT}`));
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => { log(`${sig}, exit`); server.close(); process.exit(0); });
  }
  return server;
}
