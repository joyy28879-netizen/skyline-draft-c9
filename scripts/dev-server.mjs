/**
 * Zero-dependency local HTTP static server for Skyline Blitz.
 * Launches directly from JetBrains WebStorm Run Configuration (`Dev Server (Skyline Blitz)`)
 * or via `npm run dev` / `PORT=4173 node scripts/dev-server.mjs`.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Creates a configured Node HTTP static file server for the Skyline Blitz workspace.
 * @param {string} [rootDir]
 * @returns {http.Server}
 */
export function createStaticServer(rootDir = ROOT_DIR) {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

    if (reqUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ status: 'ok', app: 'skyline-blitz-c9' }));
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/') relPath = '/index.html';

    const safePath = path.normalize(path.join(rootDir, relPath));
    if (!safePath.startsWith(rootDir)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    fs.stat(safePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(safePath).pipe(res);
    });
  });
}

// Direct CLI execution guard
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number.parseInt(process.env.PORT || '4173', 10);
  const host = process.env.HOST || '127.0.0.1';
  const server = createStaticServer(ROOT_DIR);
  server.listen(port, host, () => {
    console.log(`Skyline Blitz booth server running at http://${host}:${port}/`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
