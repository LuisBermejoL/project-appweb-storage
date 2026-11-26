import { createServer } from 'node:http';
import { uploadSignature } from './upload-signature.mjs';
import { securityHeaders } from './security-headers.mjs';

createServer((req,res) => {
  if (req.method === 'POST' && req.url === '/api/upload-signature') {
    return uploadSignature(req,res,securityHeaders);
  }
  res.writeHead(404,securityHeaders).end();
}).listen(Number(process.env.PORT || 8080),'0.0.0.0');