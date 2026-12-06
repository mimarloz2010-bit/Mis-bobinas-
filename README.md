# 🧵 Mis Bobinas

Web sencilla para controlar el filamento que queda en mis bobinas de impresión 3D.
HTML + CSS + JavaScript, sin frameworks, sin servidor y gratis.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | El "esqueleto": cabecera, hueco para el contenido y las ventanas (formularios). |
| `style.css` | El aspecto. Primero para móvil, luego ajustes para pantallas grandes. |
| `app.js` | Toda la lógica: guardar datos, dibujar la lista y la ficha, QR, exportar... |
| `manifest.json` | Nombre, icono y colores para poder instalarla como app (PWA). |
| `sw.js` | Service worker: guarda una copia de la web para que funcione sin internet. |
| `icons/` | Iconos de la app (192 y 512 px). |

## Cómo funciona (resumen)

1. **Datos**: todo está en la variable `datos` (en `app.js`). Cada vez que cambia algo,
   `guardarDatos()` lo convierte a texto con `JSON.stringify` y lo mete en `localStorage`.
   Al abrir la página, `cargarDatos()` hace lo contrario con `JSON.parse`.
   Las dos funciones usan `try/catch` para que un error no rompa la web.
2. **Vistas**: `mostrar()` mira la URL. Si lleva `?b=3` llama a `mostrarFicha(3)`;
   si no, a `mostrarLista()`. Cada vista escribe su HTML dentro de `<main id="app">`.
3. **Seguridad**: todo texto que escribe el usuario pasa por `esc()` antes de meterlo
   en el HTML.
4. **Coste**: `precio de la bobina ÷ peso inicial = precio por gramo`.
   Coste de la pieza = `gramos × precio por gramo`.
5. **Báscula**: `filamento = peso en la báscula − peso del carrete vacío (tara)`.

## Probar en local

El service worker no funciona abriendo el archivo con doble clic (`file://`),
así que hace falta un pequeño servidor. Dos opciones:

- **VS Code**: instala la extensión **Live Server**, abre la carpeta, clic derecho en
  `index.html` → *Open with Live Server*. Se recarga sola al guardar.
- **Python** (desde la carpeta del proyecto): `python -m http.server 8000`
  y abre <http://localhost:8000>.

En Chrome/Edge: `F12` → pestaña **Application** para ver `Local storage`,
el `Manifest` y el `Service worker`.

## Subir a GitHub Pages

1. Crea un repositorio público en GitHub (por ejemplo `mis-bobinas`).
2. Sube los archivos (botón *Add file → Upload files*, o con `git push`).
3. *Settings → Pages* → *Source: Deploy from a branch* → rama `main`, carpeta `/ (root)` → *Save*.
4. En un minuto estará en `https://TU-USUARIO.github.io/mis-bobinas/`.

## Pegatinas NFC

Con la web ya en GitHub Pages, abre una bobina, pulsa **Copiar enlace**
(o escanea su QR con el móvil). En **NFC Tools**: *Escribir → Añadir un registro → URL*,
pega el enlace y acerca la pegatina (NTAG213 tiene sitio de sobra).

⚠ Cada navegador guarda sus propios datos. Para tener las bobinas en el móvil:
**Exportar** en el PC → pasa el `.json` al móvil → **Importar**.

## Ideas para el futuro

- Sincronizar entre dispositivos (Firebase / Supabase, plan gratis).
- Script en Python para Raspberry Pi que lea Klipper/Moonraker u OctoPrint.
