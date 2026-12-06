# 🧵 Mis Bobinas

Web sencilla para controlar el filamento que queda en mis bobinas de impresión 3D.
HTML + CSS + JavaScript, sin frameworks, sin servidor y gratis.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | El "esqueleto": cabecera, hueco para el contenido y las ventanas (formularios). |
| `style.css` | El aspecto. Primero para móvil, luego ajustes para pantallas grandes. |
| `app.js` | Bobinas: guardar datos, lista, ficha, QR, exportar/importar y las pestañas. |
| `pedidos.js` | Pedidos, catálogo, calculador de precios y ganancias por mes. |
| `nube.js` | Sincronizar PC y móvil con Supabase (botón ☁️ de arriba). |
| `config.js` | Dirección y clave **pública** de tu proyecto de Supabase. |
| `supabase.sql` | La tabla y las reglas de seguridad para pegar en Supabase. |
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

- Script en Python para Raspberry Pi que lea Klipper/Moonraker u OctoPrint.

## Pedidos, catálogo y ganancias

Pestañas de abajo: **Bobinas · Pedidos · Catálogo · Ganancias**.

- **Pedidos**: eliges piezas del catálogo; el precio y los gramos se calculan solos,
  pero puedes cambiar el **precio final** (precio de amigo). Cada pedido muestra
  el filamento que gasta y lo que cuesta.
- **Cobrar**: al marcar un pedido como cobrado te dice cuánto llevas este mes.
- **Ganancias**: total cobrado, ganancia (cobrado − filamento), y una tabla mes a mes
  con lo cobrado y los kilos de filamento gastados.
- **Pasar los datos de la app «Pedidos 3D» de Claude**: allí pulsa
  *⬇ Exportar a Mis Bobinas* y aquí *⬆ Importar* el archivo `pedidos-3d.json`.

- **Bobina del pedido**: si eliges una bobina, al marcar el pedido como *listo* se restan
  sus gramos de esa bobina (y se devuelven si vuelves atrás).

## Sincronizar PC y móvil (Supabase)

1. Crea una cuenta gratis en <https://supabase.com> y un proyecto nuevo.
2. *SQL Editor → New query*: pega todo `supabase.sql` y pulsa **Run**.
3. *Authentication → Users → Add user*: tu email y una contraseña (marca *Auto Confirm*).
4. *Authentication → Sign In / Providers*: desactiva **Allow new users to sign up**
   (así nadie más puede crearse una cuenta en tu proyecto).
5. *Project Settings → API Keys*: copia la **Project URL** y la **publishable key**
   (`sb_publishable_...`) en `config.js`. ⚠ **Nunca** la *secret key*: el repositorio es público.
6. Sube los cambios a GitHub. En el PC y en el móvil pulsa ☁️ e inicia sesión.

El puntito del botón ☁️: gris = apagada, verde = todo al día, naranja = pendiente o sin internet,
rojo = error. Los datos siguen guardándose en el aparato, así que sin internet
también funciona; al volver la conexión se sincroniza solo.
