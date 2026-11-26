export const publicFiles = [
  'index.html','styles.css','bootstrap.mjs','app.mjs','android-icons.mjs','data.mjs','firebase-config.mjs',
  'manifest.webmanifest','sw.js','icon-192.png','icon-512.png'
];
export const securityHeaders = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self' 'sha256-acImYmhkxfbvgjqk1yJZsL5uMgyIj7hFqfQusnFriDQ=' https://www.gstatic.com https://cdn.sheetjs.com https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://res.cloudinary.com",
    "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://api.cloudinary.com https://www.googleapis.com",
    "media-src 'self' blob:",
    "frame-src https://*.firebaseapp.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; '),
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'camera=(self), microphone=(), geolocation=()',
};