# NubeBox

Prototipo móvil de administración local de archivos, publicado con GitHub Pages. Permite seleccionar o arrastrar archivos, buscarlos, filtrarlos, marcarlos como favoritos, descargarlos y eliminarlos.

## Importante: prototipo local

Los archivos se guardan en IndexedDB dentro del navegador. No se suben a un servidor, no se comparten entre dispositivos y la aplicación no crea enlaces públicos. Borrar los datos del navegador puede eliminar los archivos. Para convertirlo en un servicio real de almacenamiento y enlaces compartidos hace falta un backend (por ejemplo, almacenamiento de objetos y una API) y definir límites, privacidad, seguridad y costos.

## Publicación

El workflow de GitHub Actions publica el contenido de la raíz del repositorio en GitHub Pages al actualizar `main`.
