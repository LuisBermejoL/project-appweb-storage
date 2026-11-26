const recent = new Map();

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  const {
    STOCK_CLOUDINARY_API_KEY: key,
    STOCK_CLOUDINARY_API_SECRET: secret,
    STOCK_CLOUDINARY_CLOUD_NAME: cloudName,
    STOCK_FIREBASE_API_KEY: firebaseApiKey,
    STOCK_FIREBASE_PROJECT_ID: projectId,
  } = env;

  if (!key || !secret) {
    return jsonResponse(503, { error: 'La firma de imágenes todavía no está configurada en el servidor.' });
  }
  if (!/^[a-z0-9-]+$/.test(projectId || '') || !firebaseApiKey || !/^[a-z0-9_-]+$/i.test(cloudName || '')) {
    return jsonResponse(503, { error: 'Configuración de imágenes incorrecta.' });
  }

  const token = request.headers.get('authorization')?.match(/^Bearer ([^ ]{1,8192})$/)?.[1];
  if (!token) {
    return jsonResponse(401, { error: 'Inicia sesión para subir fotos.' });
  }

  try {
    const authUrl = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(firebaseApiKey);
    const auth = await fetch(authUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(6000),
    });
    const uid = auth.ok ? (await auth.json()).users?.[0]?.localId : '';
    if (!uid) {
      return jsonResponse(401, { error: 'La sesión ya no es válida.' });
    }

    const profileUrl = 'https://firestore.googleapis.com/v1/projects/' + projectId +
      '/databases/(default)/documents/usuarios/' + encodeURIComponent(uid);
    const profile = await fetch(profileUrl, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(6000),
    });
    const fields = profile.ok ? (await profile.json()).fields : undefined;
    if (fields?.activo?.booleanValue !== true || !['ADMIN', 'PROFESORA', 'LECTOR'].includes(fields?.rol?.stringValue)) {
      return jsonResponse(403, { error: 'Tu cuenta necesita acceso activo para subir imágenes.' });
    }

    const now = Math.floor(Date.now() / 1000);
    for (const [id, entry] of recent) if (entry.until <= now) recent.delete(id);
    const current = recent.get(uid) || { count: 0, until: now + 60 };
    if (current.count >= 10 || (!recent.has(uid) && recent.size >= 2000)) {
      return jsonResponse(429, { error: 'Espera antes de subir otra imagen.' });
    }
    current.count++;
    recent.set(uid, current);

    const parameters = {
      allowed_formats: 'jpg',
      overwrite: 'false',
      public_id: 'stock/' + crypto.randomUUID(),
      timestamp: String(now),
    };
    const signed = Object.entries(parameters).map(([name, value]) => name + '=' + value).sort().join('&');
    const signature = await sha256Hex(signed + secret);
    return jsonResponse(200, { ...parameters, api_key: key, signature });
  } catch {
    return jsonResponse(502, { error: 'No se pudo validar la sesión para subir la imagen.' });
  }
}
