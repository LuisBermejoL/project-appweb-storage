import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { publicFiles, securityHeaders } from './security-headers.mjs';
import { uploadSignature } from './upload-signature.mjs';

const files = new Map([['/','index.html'],...publicFiles.map(file => ['/' + file,file])]);
const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  mjs: 'text/javascript', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json'
};

const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/api/upload-signature' && req.method === 'POST') return await uploadSignature(req,res,securityHeaders);
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405,securityHeaders).end(); return; }
    const file = files.get(path);
    if (!file) { res.writeHead(404,securityHeaders).end(); return; }
    const body = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, {
      'Content-Type': mime[file.split('.').pop()],
      'Cache-Control': 'no-store',
      ...securityHeaders
    }).end(body);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500,securityHeaders).end();
  }
});
server.listen(Number(process.env.STOCK_WEB_PORT ?? 4173), '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port));
