# Project AppWeb Storage

Aplicación web instalable para gestionar el inventario de un almacén de confección. Adapta la aplicación Android a ordenadores, móviles y tablets táctiles. Está desarrollada con HTML, CSS y JavaScript, y usa Firebase Authentication, Cloud Firestore y Cloudinary.

## Características principales

- **Catálogo en tiempo real.** Búsqueda por artículo, referencia, color o ubicación, filtros por categoría y avisos de stock agotado o bajo mínimos.
- **Movimientos de almacén.** Entradas, consumos, préstamos, devoluciones y ajustes. Una transacción de Firestore actualiza el stock y registra el movimiento. Las salidas y los préstamos validan las existencias antes de descontarlas.
- **Fotografías.** Captura desde cámara o galería y compresión en el navegador antes de subir la imagen a Cloudinary.
- **Escáner y etiquetas QR.** Lectura mediante cámara, archivo de imagen o referencia manual. Etiquetas individuales y hojas PDF A4 con ocho etiquetas por página.
- **Excel y CSV.** Exportación del catálogo completo e importación con resumen de altas y actualizaciones antes de guardar.
- **Historial y usuarios.** Historial filtrable, edición de perfil, recuperación y cambio de contraseña y gestión del acceso.

### Roles

| Rol | Permisos en la aplicación |
| --- | --- |
| `LECTOR` | Consultar catálogo e historial, escanear, generar etiquetas y exportar. Es el rol inicial del registro. |
| `PROFESORA` | Además, registrar movimientos y actualizar fotografías de artículos. |
| `ADMIN` | Además, crear, editar y archivar artículos, importar inventario y gestionar usuarios, roles y estados. |

Desactivar una cuenta conserva la autoría de los movimientos anteriores.

## Configuración local

1. Copia `firebase-config.example.mjs` como `firebase-config.mjs`.
2. En la consola de Firebase, registra una aplicación web en tu **proyecto de desarrollo**. Copia su configuración de cliente en el objeto exportado por defecto y establece `developmentProjectId` con el identificador de ese proyecto. La aplicación comprueba que ambos valores coincidan y espera el dominio de autenticación estándar `<proyecto>.firebaseapp.com`.
3. Activa la autenticación por correo y contraseña. La aplicación usa las colecciones `usuarios`, `articulos` y `movimientos`. Para acceder al inventario, la cuenta debe tener un perfil activo en `usuarios/{uid}`. Aplica en desarrollo las reglas de Firestore correspondientes al modelo y los roles de la aplicación Android.
4. Para habilitar las subidas de fotos, rellena `cloudinary.cloudName` y `cloudinary.uploadPreset` con el nombre de tu entorno de desarrollo y su preset de subida sin firma. Limita los formatos y el tamaño en el preset. El cliente web solo necesita esos dos valores.

La autorización de Firebase depende de Authentication y las reglas de Firestore. La configuración del SDK de navegador identifica el proyecto y será visible para quien visite una instancia desplegada. Guarda las cuentas de servicio, las contraseñas y los secretos de Cloudinary fuera del cliente. [Documentación de Firebase sobre claves de API](https://firebase.google.com/docs/projects/api-keys)

## Arranque local

Desde la carpeta del proyecto, con Node.js 22:

```powershell
node server.mjs
```

Abre [la aplicación local](http://127.0.0.1:4173/). El servidor usa módulos nativos de Node.js y el navegador carga las bibliotecas externas desde sus CDN. Para acceder a la cámara o instalar la aplicación desde otro dispositivo, sirve la web mediante HTTPS.

## Archivos excluidos del repositorio

El archivo `firebase-config.mjs`, los ajustes locales de Firebase, las cuentas de servicio, los archivos de entorno, las credenciales y los ficheros de inventario quedan excluidos mediante `.gitignore`. El repositorio incluye una plantilla vacía para la configuración. Antes del primer commit, revisa los archivos preparados con `git diff --cached --name-only`. Si un archivo ya está bajo seguimiento, `.gitignore` no lo retira del índice ni del historial.

## Licencia

Copyright © 2026 Luis Bermejo. Todos los derechos reservados. Consulta [LICENSE.md](LICENSE.md). Los recursos de Android Open Source Project conservan sus avisos y su licencia en [android-icons-NOTICE.txt](android-icons-NOTICE.txt).
