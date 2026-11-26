# Control de Stock Textil Web (PWA) 🧵🌐

Aplicación web progresiva (PWA) e instalable diseñada para la gestión integral y en tiempo real del inventario en almacenes y talleres de **Confección, Moda y Diseño Textil**, adaptada a ordenadores, móviles y tablets táctiles sin necesidad de proceso de compilación (*build*).

Desarrollada con **HTML5, CSS3, JavaScript nativo (ES Modules), Firebase (Cloud Firestore y Authentication), Cloudinary (subida firmada) y Cloudflare Pages Functions**.

---

## 🚀 Características Principales

### 1. Catálogo e Inventario en Tiempo Real
* **Consumo continuo y discreto:** Gestión de telas y entretelas en metros (con precisión decimal), hilos por bobinas y fornituras/accesorios por unidades.
* **Alertas visuales de stock:** Indicadores automáticos de agotado (`Agotado`) o stock bajo mínimos (`Bajo mínimos`).
* **Buscador y filtros reactivos:** Filtrado en tiempo real por categoría (`HILOS`, `TEJIDO`, `ENTRETELA`, `BOTONES`, `CREMALLERAS`, etc.), ubicación, color o proveedor, y filtro dedicado a artículos bajo mínimos.
* **Fotografía de tejidos y productos:** Captura desde cámara o galería con compresión automática en el navegador (JPEG hasta 1600 px) y subida firmada a Cloudinary CDN.

### 2. Concurrencia y Transacciones Atómicas
* **Garantía ACID en Firestore:** Todas las modificaciones de stock se realizan mediante transacciones atómicas (`runTransaction(...)`) para prevenir condiciones de carrera cuando múltiples usuarios registran entradas o salidas simultáneamente.
* **Prevención de stock negativo y sobrescrituras:** Validación atómica en servidor antes de autorizar cualquier salida o préstamo, y bloqueo de edición directa de `stockActual` al modificar la ficha de un artículo existente.

### 3. Escáner de Códigos QR y Generador de Etiquetas
* **Escaneo multiplataforma:** Lectura mediante cámara web (`html5-qrcode`), archivo de imagen o búsqueda manual por referencia.
* **Etiqueta QR individual:** Vista previa y descarga en PNG o PDF individual con referencia, nombre y ubicación física.
* **Hojas de etiquetas para estanterías (PDF):** Generador masivo de hojas tamaño A4 en PDF (`jsPDF`, 8 etiquetas por hoja) listas para imprimir y pegar en baldas o piezas.

### 4. Historial Inmutable de Movimientos
* **Trazabilidad completa:** Registro detallado y filtrable de los últimos 200 movimientos (`ENTRADA`, `SALIDA_CONSUMO`, `PRESTAMO`, `DEVOLUCION` y `AJUSTE`).
* **Inmutabilidad estricta:** Protegido por reglas de seguridad en Firestore (no permite edición ni borrado).

### 5. Carga y Descarga en Excel y CSV
* **Exportación (`.xlsx` y `.csv`):** Descarga del inventario completo y por categorías mediante SheetJS.
* **Importación masiva (`.xlsx` / `.csv`):** Vista previa de altas y actualizaciones antes de confirmar, usando transacciones con detección de cambios concurrentes de stock (`stockBefore`).
* **Protección contra inyección de fórmulas:** Sanitización de celdas en CSV (CWE-1236) manteniendo intactas las referencias de texto en XLSX.

### 6. Roles y Gestión de Usuarios (Principio de Mínimo Privilegio)
* **Tres niveles de acceso:**
  - `LECTOR`: Rol asignado por defecto en el autoregistro. Permite consultar el catálogo, ver el historial, escanear QR y exportar Excel, CSV o etiquetas.
  - `PROFESOR/A` (`PROFESORA`): Asignado por un administrador; habilita el registro de movimientos de stock y la edición de fotografías de artículos.
  - `ADMIN`: Control total sobre el catálogo, importación masiva y gestión de usuarios, roles y activación de cuentas.
* **Desactivación lógica:** Nunca se eliminan usuarios físicamente para preservar la autoría histórica de todos los movimientos.

---

## 🔒 Auditoría de Seguridad y Buenas Prácticas

1. **Reglas de Seguridad de Cloud Firestore:**
   - Validación obligatoria de cuenta activa (`activo == true`) en servidor para todas las operaciones.
   - Autoregistro restringido a rol `LECTOR` y `activo == true` (imposibilita escalada de privilegios).
   - Actualización de artículos por `PROFESORA` limitada únicamente a `stockActual` (>= 0) e `imagenUrl`.
   - Historial de movimientos estrictamente inmutable (`allow update, delete: if false`) con verificación de identidad (`usuarioId == request.auth.uid`).
2. **Seguridad en el Cliente Web:**
   - **Subresource Integrity (SRI):** Hashes `sha384` verificados en `<script type="importmap">` (Firebase SDK) y en la carga dinámica de librerías externas (`SheetJS`, `qrcode-generator`, `html5-qrcode`, `jsPDF`).
   - **Content Security Policy (CSP) y cabeceras HTTP:** Política estricta (`default-src 'none'`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`) aplicada tanto en local (`server.mjs`) como en producción (`_headers` / `firebase.json`).
   - **Prevención XSS:** Escape sistemático de todos los datos dinámicos renderizados en el DOM (`esc(...)`) y validación estricta de URLs de imagen (`isTrustedImageUrl`) al dominio Cloudinary configurado.
   - **Subida firmada a Cloudinary:** El endpoint `/api/upload-signature` valida el token JWT de Firebase Auth y el perfil activo en Firestore antes de firmar la subida con `API Secret` en servidor, sin exponer secretos en el cliente.

---

## ⚙️ Configuración del Entorno y Archivos No Incluidos

Por motivos de seguridad y buenas prácticas, ciertos archivos con configuración local o credenciales han sido excluidos mediante `.gitignore` (`firebase-config.mjs`, `.firebaserc`, `firebase.json`, `firestore.rules`, `build/`, `.wrangler/`).

### 1. Configuración de Firebase y Cloudinary (`firebase-config.mjs`)
1. Copia `firebase-config.example.mjs` como `firebase-config.mjs`:
   ```powershell
   Copy-Item firebase-config.example.mjs firebase-config.mjs
   ```
2. En la [Consola de Firebase](https://console.firebase.google.com/), registra una aplicación web en tu **proyecto de desarrollo**, copia su configuración en `firebase-config.mjs` y establece `developmentProjectId` con el identificador de ese proyecto.
3. Activa **Authentication** por correo y contraseña y rellena `cloudinary.cloudName` con el nombre de tu entorno de Cloudinary.

### 2. Reglas de Seguridad de Cloud Firestore (`firestore.rules`)
En **Firestore Database > Reglas**, aplica las mismas reglas que la aplicación Android:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function currentUserDoc() {
      return get(/databases/$(database)/documents/usuarios/$(request.auth.uid));
    }

    function isActiveUser() {
      return isSignedIn() &&
        exists(/databases/$(database)/documents/usuarios/$(request.auth.uid)) &&
        currentUserDoc().data.activo == true;
    }

    function isAdmin() {
      return isActiveUser() && currentUserDoc().data.rol == 'ADMIN';
    }

    function canModifyStock() {
      return isActiveUser() && (
        currentUserDoc().data.rol == 'ADMIN' ||
        currentUserDoc().data.rol == 'PROFESORA'
      );
    }

    match /usuarios/{userId} {
      allow read: if isSignedIn() && (request.auth.uid == userId || isAdmin());
      allow create: if isSignedIn() && (
        (request.auth.uid == userId &&
         request.resource.data.rol == 'LECTOR' &&
         request.resource.data.activo == true) ||
        isAdmin()
      );
      allow update: if isAdmin() ||
                       (isActiveUser() &&
                        request.auth.uid == userId &&
                        request.resource.data.diff(resource.data).affectedKeys().hasOnly(['nombre', 'fotoUrl']) &&
                        request.resource.data.rol == resource.data.rol &&
                        request.resource.data.activo == resource.data.activo);
      allow delete: if isAdmin();
    }

    match /articulos/{articuloId} {
      allow read: if isActiveUser();
      allow create, delete: if isAdmin();
      allow update: if isAdmin() ||
                       (canModifyStock() &&
                        request.resource.data.diff(resource.data).affectedKeys().hasOnly(['stockActual', 'imagenUrl']) &&
                        request.resource.data.stockActual >= 0);
    }

    match /movimientos/{movimientoId} {
      allow read: if isActiveUser();
      allow create: if canModifyStock() &&
                       request.resource.data.usuarioId == request.auth.uid &&
                       request.resource.data.stockResultante >= 0;
      allow update, delete: if false;
    }
  }
}
```

### 3. Variables de Servidor para Firma de Imágenes
Tanto en local (`server.mjs`) como en producción (`functions/api/upload-signature.js` o `serve-signer.mjs`), el firmante requiere las claves de Cloudinary en variables de entorno:
- `STOCK_CLOUDINARY_API_KEY`
- `STOCK_CLOUDINARY_API_SECRET`
- *(En Cloudflare Pages también: `STOCK_FIREBASE_PROJECT_ID`, `STOCK_FIREBASE_API_KEY`, `STOCK_CLOUDINARY_CLOUD_NAME`)*

---

## 🛠️ Arranque Local y Despliegue

### Opción A: Desarrollo Local (Node.js 22+)
```powershell
# Opcional: habilitar firma de fotos en local
$env:STOCK_CLOUDINARY_API_KEY="tu_api_key"
$env:STOCK_CLOUDINARY_API_SECRET="tu_api_secret"

# Arrancar servidor local en http://127.0.0.1:4173/
npm run dev

# Comprobar sintaxis de todos los módulos
npm run check
```

### Opción B: Despliegue Gratuito en Cloudflare Pages (con HTTPS y firma)
1. Genera la carpeta aislada con solo los archivos públicos y `_headers`:
   ```powershell
   node prepare-hosting.mjs
   ```
2. Configura las 5 variables/secretos en **Cloudflare Pages > Settings > Variables and secrets**.
3. Despliega incluyendo `functions/api/upload-signature.js`:
   ```powershell
   npx wrangler pages deploy build/hosting-<id> --project-name <tu-proyecto>
   ```
4. Añade `<tu-proyecto>.pages.dev` en **Firebase Console > Authentication > Settings > Authorized domains**.

---

## 📄 Licencia

Copyright (c) 2026 Luis Bermejo. Todos los derechos reservados.  
Consulta el archivo [LICENSE.md](LICENSE.md) para más detalles. Los recursos de Android Open Source Project conservan sus avisos y su licencia en [android-icons-NOTICE.txt](android-icons-NOTICE.txt).
