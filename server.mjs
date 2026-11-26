import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'], ['/styles.css', 'styles.css'],
  ['/app.mjs', 'app.mjs'], ['/android-icons.mjs', 'android-icons.mjs'], ['/data.mjs', 'data.mjs'], ['/firebase-config.mjs', 'firebase-config.mjs'],
  ['/manifest.webmanifest', 'manifest.webmanifest'], ['/sw.js', 'sw.js'],
  ['/icon-192.png', 'icon-192.png'], ['/icon-512.png', 'icon-512.png'],
]);
const mime = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  mjs: 'text/javascript', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };

const server = createServer(async (req, res) => {
  try {
    const file = files.get(new URL(req.url, 'http://localhost').pathname);
    if (!file) { res.writeHead(404).end(); return; }
    const body = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, {
      'Content-Type': mime[file.split('.').pop()],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    }).end(body);
  } catch {
    res.writeHead(500).end();
  }
});
server.listen(Number(process.env.STOCK_WEB_PORT ?? 4173), '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port));
