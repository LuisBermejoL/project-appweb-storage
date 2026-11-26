# Project AppWeb Storage

Aplicación web progresiva (PWA) instalable para gestionar el inventario de un almacén de confección. Adapta la aplicación Android a ordenadores, móviles y tablets táctiles sin necesidad de proceso de compilación (*build*), utilizando HTML, CSS, JavaScript (ES Modules), **Firebase Authentication**, **Cloud Firestore** y **Cloudinary**.

## Características principales

- **Catálogo en tiempo real:** búsqueda instantánea por artículo, referencia, color, proveedor o ubicación; filtros por categoría y avisos de stock agotado o bajo mínimos.
- **Movimientos de almacén:** entradas, consumos, préstamos, devoluciones y ajustes. Cada movimiento actualiza las existencias y registra el historial mediante una transacción de Firestore, validando el stock antes de descontarlo.
- **Fotografías:** captura desde cámara o galería con compresión automática en el navegador (JPEG hasta 1600 px) antes de subir la imagen a Cloudinary.
- **Escáner y etiquetas QR:** lectura mediante cámara, archivo de imagen o referencia manual. Generación de etiquetas individuales (PNG/PDF) y hojas PDF A4 con ocho etiquetas por página.
- **Importación y exportación (Excel y CSV):** exportación del catálogo completo y por categorías, e importación con vista previa de altas y actualizaciones antes de aplicar los cambios.
- **Historial y gestión de usuarios:** historial filtrable de los últimos 200 movimientos, edición de perfil, restablecimiento y cambio de contraseña, y administración de cuentas y roles.

## Roles y permisos

| Rol | Permisos en la aplicación |
| --- | --- |
| `LECTOR` | Consultar catálogo e historial, escanear QR, generar etiquetas y exportar Excel/CSV. Es el rol asignado por defecto al registrarse. |
| `PROFESORA` | Todo lo anterior, más registrar movimientos de almacén y actualizar fotografías de artículos. |
| `ADMIN` | Todo lo anterior, más crear, editar y archivar artículos, importar inventario masivo y gestionar usuarios, roles y activación de cuentas. |

> Desactivar una cuenta retira el acceso a la aplicación conservando la autoría de sus movimientos anteriores.

## Tecnologías utilizadas

- **Frontend:** HTML5, CSS3, JavaScript nativo (ES Modules), PWA (`manifest.webmanifest` + Service Worker).
- **Backend como servicio:** Firebase Authentication (correo y contraseña) y Cloud Firestore (`usuarios`, `articulos`, `movimientos`).
- **Almacenamiento de imágenes:** Cloudinary (subida directa desde cliente con *upload preset*).
- **Bibliotecas externas (cargadas bajo demanda vía CDN):**
  - `SheetJS (xlsx)` para lectura y generación de archivos `.xlsx` y `.csv`.
  - `qrcode-generator` y `html5-qrcode` para generación y lectura de códigos QR.
  - `jsPDF` para la generación de hojas de etiquetas en PDF.

## Estructura del proyecto

| Archivo | Descripción |
| --- | --- |
| `index.html` | Punto de entrada HTML, estructura base y carga del módulo principal. |
| `app.mjs` | Lógica de interfaz, vistas, modales, escáner QR, exportación/importación y eventos. |
| `data.mjs` | Conexión con Firebase/Firestore, transacciones de stock, subida a Cloudinary y parser de catálogos. |
| `styles.css` | Estilos adaptativos para escritorio y dispositivos táctiles. |
| `android-icons.mjs` | Iconos vectoriales adaptados de Android Open Source Project. |
| `server.mjs` | Servidor HTTP local de desarrollo en Node.js (sin dependencias externas). |
| `sw.js` | Service Worker para soporte offline del *app shell*. |
| `manifest.webmanifest` | Manifiesto PWA para instalación en escritorio y móvil. |
| `firebase-config.example.mjs` | Plantilla de configuración local para Firebase y Cloudinary. |

## Requisitos previos

- **Node.js 22** o superior (solo para el servidor local y comprobación de sintaxis; el proyecto no tiene dependencias `npm`).
- Un proyecto de **Firebase** con Authentication y Cloud Firestore habilitados.
- Una cuenta de **Cloudinary** (opcional, necesaria para subir fotografías).

## Configuración local

1. Copia `firebase-config.example.mjs` como `firebase-config.mjs`:

   ```powershell
   Copy-Item firebase-config.example.mjs firebase-config.mjs
   ```

2. En la consola de Firebase, registra una aplicación web en tu **proyecto de desarrollo**. Copia su configuración en el objeto exportado por defecto de `firebase-config.mjs` y establece `developmentProjectId` con el ID de ese proyecto. La aplicación comprueba que ambos valores coincidan y espera el dominio `<proyecto>.firebaseapp.com`.
3. Activa la autenticación por **correo y contraseña** en Firebase Authentication. La aplicación utiliza las colecciones `usuarios`, `articulos` y `movimientos`. Para acceder al inventario, cada cuenta debe tener un documento activo (`activo: true`) en `usuarios/{uid}`. Aplica las reglas de Firestore correspondientes a los roles definidos.
4. Para habilitar la subida de fotografías, rellena `cloudinary.cloudName` y `cloudinary.uploadPreset` con un *preset* de subida sin firma (*unsigned*) configurado en Cloudinary, limitando formatos de imagen y tamaño máximo.

## Arranque y comprobación

Desde la raíz del proyecto:

```powershell
# Arrancar servidor de desarrollo local
npm run dev
# o directamente: node server.mjs
```

Abre [http://127.0.0.1:4173/](http://127.0.0.1:4173/) en el navegador.

Para comprobar la sintaxis de todos los módulos JavaScript:

```powershell
npm run check
```

> **Nota para producción:** para usar la cámara del escáner QR o instalar la PWA desde otros dispositivos, sirve la aplicación bajo **HTTPS**.

## Seguridad y archivos excluidos

- La autorización real depende de **Firebase Authentication** y las **reglas de seguridad de Cloud Firestore**, ya que las comprobaciones en el cliente solo controlan la interfaz.
- La configuración del SDK web identifica el proyecto y es pública en una instancia desplegada; guarda las cuentas de servicio, contraseñas y secretos de Cloudinary fuera del cliente ([documentación de Firebase](https://firebase.google.com/docs/projects/api-keys)).
- El archivo `firebase-config.mjs`, los ajustes locales de Firebase (`.firebaserc`, `firebase.json`), credenciales y ficheros de inventario quedan excluidos mediante `.gitignore`. Antes de hacer un commit, puedes verificar los archivos preparados con `git diff --cached --name-only`.

## Licencia

Copyright © 2026 Luis Bermejo. Todos los derechos reservados. Consulta [LICENSE.md](LICENSE.md). Los recursos de Android Open Source Project conservan sus avisos y su licencia en [android-icons-NOTICE.txt](android-icons-NOTICE.txt).
