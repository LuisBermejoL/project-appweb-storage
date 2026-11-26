import { createHash, randomUUID } from 'node:crypto';

const recent = new Map();

export async function uploadSignature(req,res,headers) {
  const send = (status,payload) => res.writeHead(status,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(payload));
  const { STOCK_CLOUDINARY_API_KEY:key, STOCK_CLOUDINARY_API_SECRET:secret } = process.env;
  if (!key || !secret) return send(503,{error:'La firma de imágenes todavía no está configurada en el servidor.'});
  const token = req.headers.authorization?.match(/^Bearer ([^ ]{1,8192})$/)?.[1];
  if (!token) return send(401,{error:'Inicia sesión para subir fotos.'});
  try {
    const {default:config,developmentProjectId,cloudinary} = await import('./firebase-config.mjs');
    if (config.projectId !== developmentProjectId || !/^[a-z0-9-]+$/.test(developmentProjectId) ||
        !/^[a-z0-9_-]+$/i.test(cloudinary?.cloudName || '')) return send(503,{error:'Configuración de imágenes incorrecta.'});
    const authUrl = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(config.apiKey);
    const auth = await fetch(authUrl,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({idToken:token}),signal:AbortSignal.timeout(6000)});
    const uid = auth.ok ? (await auth.json()).users?.[0]?.localId : '';
    if (!uid) return send(401,{error:'La sesión ya no es válida.'});
    const url = 'https://firestore.googleapis.com/v1/projects/' + developmentProjectId + '/databases/(default)/documents/usuarios/' + encodeURIComponent(uid);
    const profile = await fetch(url,{headers:{Authorization:'Bearer ' + token},signal:AbortSignal.timeout(6000)});
    const fields = profile.ok ? (await profile.json()).fields : undefined;
    if (fields?.activo?.booleanValue !== true || !['ADMIN','PROFESORA','LECTOR'].includes(fields?.rol?.stringValue)) {
      return send(403,{error:'Tu cuenta necesita acceso activo para subir imágenes.'});
    }
    const now = Math.floor(Date.now()/1000);
    for (const [id,entry] of recent) if (entry.until <= now) recent.delete(id);
    const current = recent.get(uid) || {count:0,until:now+60};
    if (current.count >= 10 || (!recent.has(uid) && recent.size >= 2000)) return send(429,{error:'Espera antes de subir otra imagen.'});
    current.count++;
    recent.set(uid,current);
    const parameters = {allowed_formats:'jpg',overwrite:'false',public_id:'stock/' + randomUUID(),timestamp:String(now)};
    const signed = Object.entries(parameters).map(([name,value]) => name + '=' + value).sort().join('&');
    const signature = createHash('sha256').update(signed + secret).digest('hex');
    return send(200,{...parameters,api_key:key,signature});
  } catch {
    return send(502,{error:'No se pudo validar la sesión para subir la imagen.'});
  }
}