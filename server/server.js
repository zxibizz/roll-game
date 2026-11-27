// The game's web server: static files and /healthz (server/kit-server.js, from game-kit).
import { createServer, main } from './kit-server.js';

export { createServer };
main(import.meta.url, 'roll-game');
