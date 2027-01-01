// Minimaler statischer Server für die gebaute Parallelleben-App (dist/sim), nur auf diesem Rechner erreichbar.
// Aufruf: node scripts/sim-server.mjs   (Port per PORT änderbar, Standard 3010)
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = '127.0.0.1';
const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../dist/sim');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8',
};
const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    "connect-src 'self' http://127.0.0.1:11434 data: blob:", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache',
};

export function createSimServer(root = DEFAULT_ROOT) {
  return createServer(async (req, res) => {
    const send = (status, body, type = MIME['.txt']) => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    // Fremde Hostnamen abweisen (Schutz vor DNS-Rebinding)
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host ?? '')) return send(403, 'Nicht erlaubt.');
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Nicht erlaubt.');
    let path;
    try { path = decodeURIComponent((req.url ?? '/').split(/[?#]/)[0]); } catch { return send(400, 'Ungültige Adresse.'); }
    if (/[\0\\]/.test(path) || path.split('/').some((part) => part === '..' || part.startsWith('.'))) return send(404, 'Nicht gefunden.');
    try {
      const base = await realpath(root);
      let file = resolve(base, `.${path.endsWith('/') ? `${path}index.html` : path}`);
      file = await realpath(file);
      if (!file.startsWith(base + sep) || !(await stat(file)).isFile()) return send(404, 'Nicht gefunden.');
      return send(200, await readFile(file), MIME[extname(file).toLowerCase()] ?? 'application/octet-stream');
    } catch {
      return send(404, 'Nicht gefunden.');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3010;
  const server = createSimServer();
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} ist belegt. Laeuft Parallelleben schon?` : e.message);
    process.exit(1);
  });
  server.listen(port, HOST, () => console.log(`Parallelleben laeuft unter http://${HOST}:${port}  (Beenden: Strg+C)`));
}
