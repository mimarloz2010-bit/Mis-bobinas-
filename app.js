/* =========================================================
   MIS BOBINAS — app.js
   Índice:
     1. Guardar y cargar datos (localStorage)
     2. Utilidades (formatos, cálculos, avisos)
     3. Vista: lista de bobinas
     4. Vista: ficha de una bobina
     5. Ventanas: nueva/editar bobina y pesar en báscula
     6. Exportar e importar (copia de seguridad)
     7. Arranque
   ========================================================= */
'use strict'; // modo estricto: el navegador nos avisa de más errores


/* ---------------------------------------------------------
   1. GUARDAR Y CARGAR DATOS
   localStorage es un "cajón" del navegador que solo guarda TEXTO.
   Por eso convertimos los datos a texto con JSON.stringify()
   y los recuperamos con JSON.parse().
   --------------------------------------------------------- */
const CLAVE = 'mis-bobinas'; // nombre del cajón

// Así son los datos cuando todavía no hay nada guardado
function datosVacios() {
  return { version: 1, siguienteId: 1, bobinas: [] };
}

// Repasa una bobina y se asegura de que cada campo tiene el tipo correcto.
// Sirve para no romper la web si un archivo importado viene "raro".
function limpiarBobina(b) {
  return {
    id: Number(b.id),
    nombre: String(b.nombre ?? 'Sin nombre'),
    material: String(b.material ?? ''),
    color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#888888',
    pesoInicial: Number(b.pesoInicial) > 0 ? Number(b.pesoInicial) : 1000,
    restantes: Math.max(0, Number(b.restantes) || 0),
    precio: Math.max(0, Number(b.precio) || 0),
    tara: Math.max(0, Number(b.tara) || 0),
    notas: String(b.notas ?? ''),
    creada: String(b.creada ?? new Date().toISOString()),
    historial: Array.isArray(b.historial) ? b.historial : []
  };
}

function limpiarDatos(d) {
  if (!d || !Array.isArray(d.bobinas)) {
    throw new Error('No hay una lista de bobinas');
  }
  const bobinas = d.bobinas.map(limpiarBobina).filter(b => b.id > 0);
  // El siguiente ID siempre tiene que ser mayor que el más alto que exista
  const idMasAlto = bobinas.reduce((max, b) => Math.max(max, b.id), 0);
  return {
    version: 1,
    siguienteId: Math.max(Number(d.siguienteId) || 1, idMasAlto + 1),
    bobinas
  };
}

function cargarDatos() {
  let texto = null;
  try {
    texto = localStorage.getItem(CLAVE);
    if (texto === null) return datosVacios(); // primera vez que se abre
    return limpiarDatos(JSON.parse(texto));
  } catch (error) {
    console.error('Error al cargar los datos:', error);
    // Guardamos el texto roto aparte para no perderlo del todo
    try {
      if (texto) localStorage.setItem(CLAVE + '-copia-rota', texto);
    } catch (e) { /* si tampoco se puede, no hacemos nada más */ }
    setTimeout(() => avisar('⚠ No se pudieron leer los datos guardados.'), 300);
    return datosVacios();
  }
}

// Devuelve true si se guardó bien y false si falló
function guardarDatos() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
    return true;
  } catch (error) {
    // Puede fallar si el almacenamiento está lleno o bloqueado
    console.error('Error al guardar:', error);
    alert('No se pudieron guardar los cambios. ¿Está el almacenamiento lleno o en modo privado?');
    return false;
  }
}

// Esta variable tiene TODOS los datos mientras la página está abierta
let datos = cargarDatos();


/* ---------------------------------------------------------
   2. UTILIDADES
   --------------------------------------------------------- */
const formatoEuros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

function euros(n) {
  return formatoEuros.format(n);
}

function gramos(n) {
  // 1234.5 -> "1.234,5 g" (con un decimal como mucho)
  return n.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' g';
}

function fecha(iso) {
  return new Date(iso).toLocaleString('es-ES', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit'
  });
}

// Convierte lo que escribe el usuario en número (acepta "12,5" y "12.5")
function numero(texto) {
  return parseFloat(String(texto).replace(',', '.'));
}

// MUY IMPORTANTE: "escapar" el texto antes de meterlo en el HTML.
// Si alguien llama a una bobina "<b>hola</b>", se verá tal cual
// en vez de convertirse en HTML (evita errores y trucos maliciosos).
function esc(texto) {
  return String(texto)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buscarBobina(id) {
  return datos.bobinas.find(b => b.id === id);
}

// Cuánto cuesta 1 gramo: precio de la bobina / gramos que traía
function precioPorGramo(b) {
  return b.pesoInicial > 0 ? b.precio / b.pesoInicial : 0;
}

// Porcentaje que queda, siempre entre 0 y 100
function porcentaje(b) {
  const p = (b.restantes / b.pesoInicial) * 100;
  return Math.min(100, Math.max(0, p));
}

// El enlace que se graba en la pegatina NFC o en el QR
function enlaceBobina(id) {
  return location.origin + location.pathname + '?b=' + id;
}

// Dibuja una barra de progreso (devuelve el HTML como texto)
function barra(b, extra = '') {
  const p = porcentaje(b);
  const clase = p < 15 ? 'bajo' : '';
  return `
    <div class="progreso ${clase} ${extra}" role="progressbar"
         aria-valuenow="${Math.round(p)}" aria-valuemin="0" aria-valuemax="100">
      <div style="width:${p}%"></div>
    </div>`;
}

// Muestra un mensaje abajo durante 3 segundos
let temporizadorAviso;
function avisar(mensaje) {
  const caja = document.getElementById('aviso');
  caja.textContent = mensaje;
  caja.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => caja.classList.remove('visible'), 3000);
}

const app = document.getElementById('app');


/* ---------------------------------------------------------
   3. VISTA: LISTA DE BOBINAS
   --------------------------------------------------------- */
function mostrarLista() {
  document.title = 'Mis Bobinas';

  // Para cada bobina creamos una "tarjeta" (un enlace a su ficha)
  const tarjetas = datos.bobinas.map(b => `
    <a class="tarjeta" href="?b=${b.id}">
      <span class="punto" style="background:${esc(b.color)}"></span>
      <span class="tarjeta-info">
        <strong>${esc(b.nombre)}</strong>
        <small>#${b.id} · ${esc(b.material)}</small>
        ${barra(b)}
      </span>
      <span class="tarjeta-gramos">${gramos(b.restantes)}</span>
    </a>
  `).join('');

  const contenidoLista = datos.bobinas.length > 0
    ? `<div class="lista">${tarjetas}</div>`
    : `<p class="vacio">Aún no tienes bobinas.<br>Pulsa <b>+ Nueva</b> para añadir la primera.</p>`;

  app.innerHTML = `
    <div class="barra-acciones">
      <h1>Mis bobinas <small>(${datos.bobinas.length})</small></h1>
      <button class="btn" id="btn-nueva">+ Nueva</button>
    </div>

    ${contenidoLista}

    <section class="caja">
      <h2>Copia de seguridad</h2>
      <p class="ayuda">
        Los datos se guardan solo en este navegador. Exporta un archivo JSON
        para tener una copia o para pasar tus bobinas del PC al móvil.
      </p>
      <div class="botones">
        <button class="btn secundario" id="btn-exportar">⬇ Exportar</button>
        <button class="btn secundario" id="btn-importar">⬆ Importar</button>
      </div>
    </section>
  `;

  // Después de crear el HTML, conectamos los botones
  document.getElementById('btn-nueva').addEventListener('click', () => abrirFormulario(null));
  document.getElementById('btn-exportar').addEventListener('click', exportar);
  document.getElementById('btn-importar').addEventListener('click', () => {
    document.getElementById('archivo-importar').click();
  });
}


/* ---------------------------------------------------------
   4. VISTA: FICHA DE UNA BOBINA
   --------------------------------------------------------- */
function mostrarFicha(id) {
  const b = buscarBobina(id);

  // Si el ID no existe (por ejemplo, en el móvil sin importar los datos)
  if (!b) {
    document.title = 'Bobina no encontrada';
    app.innerHTML = `
      <a href="./" class="volver">← Todas las bobinas</a>
      <section class="caja">
        <h1>No encuentro la bobina #${id}</h1>
        <p>No existe en <b>este</b> dispositivo. Recuerda que cada navegador
        guarda sus propios datos: exporta el JSON en el PC e impórtalo aquí.</p>
      </section>`;
    return;
  }

  document.title = b.nombre + ' · Mis Bobinas';
  const ppg = precioPorGramo(b);
  const pct = porcentaje(b);
  const enlace = enlaceBobina(b.id);
  const esLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);

  // Historial: lo más nuevo primero (slice() hace una copia antes de darle la vuelta)
  const filas = b.historial.slice().reverse().map(h => {
    const cambio = Number(h.cambio) || 0;
    const esAjuste = h.tipo === 'ajuste';
    const concepto = esAjuste ? '⚖ Ajuste báscula' : esc(h.nota || 'Impresión');
    const signo = cambio > 0 ? '+' : '';
    return `
      <tr>
        <td>${fecha(h.fecha)}</td>
        <td>${concepto}</td>
        <td class="num ${cambio > 0 ? 'mas' : 'menos'}">${signo}${gramos(cambio)}</td>
        <td class="num">${esAjuste ? '—' : euros(Number(h.coste) || 0)}</td>
      </tr>`;
  }).join('');

  // Total gastado en piezas (suma de los costes de las impresiones)
  const totalGastado = b.historial
    .filter(h => h.tipo === 'impresion')
    .reduce((suma, h) => suma + (Number(h.coste) || 0), 0);

  const tablaHistorial = filas
    ? `<div class="tabla-scroll"><table>
         <thead><tr><th>Fecha</th><th>Pieza</th><th class="num">Gramos</th><th class="num">Coste</th></tr></thead>
         <tbody>${filas}</tbody>
       </table></div>
       <p class="ayuda">Total gastado en piezas: <b>${euros(totalGastado)}</b></p>`
    : `<p class="ayuda">Todavía no hay impresiones.</p>`;

  app.innerHTML = `
    <a href="./" class="volver">← Todas las bobinas</a>

    <section class="caja ficha-cabecera">
      <span class="punto grande" style="background:${esc(b.color)}"></span>
      <div>
        <h1>${esc(b.nombre)}</h1>
        <p class="sub">#${b.id} · ${esc(b.material)}</p>
      </div>
    </section>

    <section class="caja">
      <p class="quedan ${pct < 15 ? 'bajo' : ''}">
        <strong>${gramos(b.restantes)}</strong>
        quedan de ${gramos(b.pesoInicial)} · ${Math.round(pct)} %
      </p>
      ${barra(b, 'grande')}
      <p class="sub">Bobina: ${euros(b.precio)} · ${euros(ppg * 1000)}/kg</p>
      ${b.notas ? `<p class="notas">${esc(b.notas)}</p>` : ''}
      <div class="botones">
        <button class="btn secundario" id="btn-pesar">⚖ Pesar en báscula</button>
        <button class="btn secundario" id="btn-editar">✏ Editar</button>
      </div>
    </section>

    <section class="caja">
      <h2>Restar una impresión</h2>
      <p class="ayuda">Copia los gramos que te dice el laminador (Cura, OrcaSlicer...).</p>
      <form id="form-gastar">
        <div class="fila">
          <label>Gramos usados
            <input name="gramos" type="number" min="0.1" step="any" required inputmode="decimal">
          </label>
          <label>Pieza (opcional)
            <input name="nota" maxlength="60" placeholder="Soporte móvil">
          </label>
        </div>
        <p>Coste de la pieza: <span class="coste" id="coste-previo">${euros(0)}</span></p>
        <button class="btn" type="submit">− Restar</button>
      </form>
    </section>

    <section class="caja">
      <h2>Historial</h2>
      ${tablaHistorial}
    </section>

    <section class="caja">
      <h2>Etiqueta QR / NFC</h2>
      <div class="etiqueta">
        <div id="qr"></div>
        <strong>${esc(b.nombre)}</strong>
        <span>#${b.id} · ${esc(b.material)}</span>
      </div>
      <p class="enlace"><code>${esc(enlace)}</code></p>
      ${esLocal ? `<p class="alerta">Este enlace es de tu PC (localhost) y no funcionará en el móvil.
        Graba las pegatinas cuando la web esté subida a GitHub Pages.</p>` : ''}
      <div class="botones">
        <button class="btn secundario" id="btn-copiar">📋 Copiar enlace</button>
        <button class="btn secundario" id="btn-imprimir">🖨 Imprimir QR</button>
      </div>
      <p class="ayuda">Pegatina NFC: en la app NFC Tools → Escribir → Añadir un registro → URL,
        pega el enlace y acerca la pegatina.</p>
    </section>

    <div class="botones derecha">
      <button class="btn peligro" id="btn-borrar">🗑 Borrar bobina</button>
    </div>
  `;

  dibujarQR(enlace, document.getElementById('qr'));

  // --- Formulario para restar gramos ---
  const form = document.getElementById('form-gastar');
  const costePrevio = document.getElementById('coste-previo');

  // Cada vez que escribes, recalculamos el coste de la pieza
  form.elements.gramos.addEventListener('input', () => {
    const g = numero(form.elements.gramos.value) || 0;
    costePrevio.textContent = euros(g * ppg);
  });

  form.addEventListener('submit', (evento) => {
    evento.preventDefault(); // sin esto, la página se recargaría
    const g = numero(form.elements.gramos.value);
    if (!(g > 0)) {
      avisar('Escribe cuántos gramos has usado');
      return;
    }
    const habia = b.restantes;
    b.restantes = Math.max(0, b.restantes - g);
    b.historial.push({
      fecha: new Date().toISOString(),
      tipo: 'impresion',
      cambio: -g,
      coste: g * ppg,
      nota: form.elements.nota.value.trim()
    });
    if (guardarDatos()) {
      avisar(g > habia
        ? '⚠ Has restado más de lo que quedaba. ¿Pesas la bobina?'
        : `Restados ${gramos(g)} · ${euros(g * ppg)}`);
    }
    mostrarFicha(id); // volvemos a dibujar la ficha con los datos nuevos
  });

  // --- Resto de botones ---
  document.getElementById('btn-pesar').addEventListener('click', () => abrirPesar(b));
  document.getElementById('btn-editar').addEventListener('click', () => abrirFormulario(b));

  document.getElementById('btn-copiar').addEventListener('click', () => {
    navigator.clipboard.writeText(enlace)
      .then(() => avisar('Enlace copiado'))
      .catch(() => prompt('Copia este enlace:', enlace)); // plan B
  });

  document.getElementById('btn-imprimir').addEventListener('click', () => window.print());

  document.getElementById('btn-borrar').addEventListener('click', () => {
    if (!confirm(`¿Borrar "${b.nombre}" y todo su historial? No se puede deshacer.`)) return;
    datos.bobinas = datos.bobinas.filter(x => x.id !== b.id);
    if (guardarDatos()) location.href = './'; // volvemos a la lista
  });
}

// Usa la librería qrcode-generator para crear el QR como imagen
function dibujarQR(texto, contenedor) {
  if (typeof qrcode !== 'function') {
    contenedor.innerHTML = '<p class="ayuda">No se pudo cargar el generador de QR (¿sin internet?).</p>';
    return;
  }
  const qr = qrcode(0, 'M'); // 0 = tamaño automático, 'M' = corrección de errores media
  qr.addData(texto);
  qr.make();
  contenedor.innerHTML = qr.createImgTag(4, 8); // 4 px por cuadrito, 8 px de margen
  contenedor.querySelector('img').alt = 'Código QR: ' + texto;
}


/* ---------------------------------------------------------
   5. VENTANAS (dialog): NUEVA/EDITAR BOBINA Y PESAR
   --------------------------------------------------------- */
const dlgBobina = document.getElementById('dlg-bobina');
const formBobina = document.getElementById('form-bobina');
let idEditando = null; // null = estamos creando una bobina nueva

function abrirFormulario(b) {
  formBobina.reset(); // vuelve a los valores por defecto del HTML
  const campos = formBobina.elements;

  if (b) {
    idEditando = b.id;
    document.getElementById('titulo-form').textContent = 'Editar bobina #' + b.id;
    campos.nombre.value = b.nombre;
    campos.material.value = b.material;
    campos.color.value = b.color;
    campos.pesoInicial.value = b.pesoInicial;
    campos.restantes.value = b.restantes;
    campos.precio.value = b.precio;
    campos.tara.value = b.tara;
    campos.notas.value = b.notas;
  } else {
    idEditando = null;
    document.getElementById('titulo-form').textContent = 'Nueva bobina';
  }
  dlgBobina.showModal();
}

formBobina.addEventListener('submit', (evento) => {
  evento.preventDefault();
  const c = formBobina.elements;
  const pesoInicial = numero(c.pesoInicial.value);

  // Si "Quedan" está vacío, suponemos que la bobina está nueva (llena)
  const restantes = c.restantes.value === '' ? pesoInicial : numero(c.restantes.value);

  const valores = {
    nombre: c.nombre.value.trim(),
    material: c.material.value.trim(),
    color: c.color.value,
    pesoInicial,
    restantes: Math.max(0, restantes),
    precio: numero(c.precio.value) || 0,
    tara: numero(c.tara.value) || 0,
    notas: c.notas.value.trim()
  };

  let idParaAbrir;
  if (idEditando) {
    // Object.assign copia los valores nuevos encima de la bobina existente
    Object.assign(buscarBobina(idEditando), valores);
    idParaAbrir = idEditando;
  } else {
    const nueva = {
      id: datos.siguienteId,
      creada: new Date().toISOString(),
      historial: [],
      ...valores // los "..." copian todos los campos de valores aquí
    };
    datos.siguienteId++;
    datos.bobinas.push(nueva);
    idParaAbrir = nueva.id;
  }

  if (!guardarDatos()) return;
  dlgBobina.close();
  avisar('Guardado');

  // Abrimos la ficha de la bobina (cambiando la URL a ?b=ID)
  history.pushState(null, '', '?b=' + idParaAbrir);
  mostrar();
});

// --- Pesar en báscula ---
const dlgPesar = document.getElementById('dlg-pesar');
const formPesar = document.getElementById('form-pesar');
const resultadoPesar = document.getElementById('pesar-resultado');
let bobinaPesando = null;

function abrirPesar(b) {
  bobinaPesando = b;
  formPesar.reset();
  formPesar.elements.tara.value = b.tara;
  actualizarResultadoPesar();
  dlgPesar.showModal();
}

// Filamento = lo que marca la báscula − lo que pesa el carrete vacío
function calcularFilamento() {
  const peso = numero(formPesar.elements.peso.value);
  const tara = numero(formPesar.elements.tara.value) || 0;
  if (!(peso >= 0)) return null;
  return Math.max(0, peso - tara);
}

function actualizarResultadoPesar() {
  const f = calcularFilamento();
  resultadoPesar.textContent = f === null
    ? ''
    : `Quedarán ${gramos(f)} de filamento (ahora pone ${gramos(bobinaPesando.restantes)}).`;
}

formPesar.addEventListener('input', actualizarResultadoPesar);

formPesar.addEventListener('submit', (evento) => {
  evento.preventDefault();
  const f = calcularFilamento();
  if (f === null) return;
  const b = bobinaPesando;
  const diferencia = f - b.restantes;

  b.tara = numero(formPesar.elements.tara.value) || 0; // recordamos la tara
  b.restantes = f;
  b.historial.push({
    fecha: new Date().toISOString(),
    tipo: 'ajuste',
    cambio: diferencia,
    coste: 0
  });

  if (!guardarDatos()) return;
  dlgPesar.close();
  avisar('Peso corregido');
  mostrar();
});

// Todos los botones "Cancelar" cierran su ventana
document.querySelectorAll('[data-cerrar]').forEach(boton => {
  boton.addEventListener('click', () => boton.closest('dialog').close());
});


/* ---------------------------------------------------------
   6. EXPORTAR E IMPORTAR
   --------------------------------------------------------- */
function exportar() {
  const texto = JSON.stringify(datos, null, 2); // el 2 lo deja bonito, con sangría
  const archivo = new Blob([texto], { type: 'application/json' });
  const url = URL.createObjectURL(archivo);

  // Truco: creamos un enlace invisible con "download" y lo pulsamos
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'bobinas-' + new Date().toISOString().slice(0, 10) + '.json';
  enlace.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000); // liberamos memoria
  avisar('Copia descargada');
}

const inputImportar = document.getElementById('archivo-importar');

inputImportar.addEventListener('change', async () => {
  const archivo = inputImportar.files[0];
  if (!archivo) return;

  try {
    const texto = await archivo.text(); // "await" espera a que se lea el archivo
    const nuevos = limpiarDatos(JSON.parse(texto));

    const ok = confirm(
      `Vas a sustituir tus ${datos.bobinas.length} bobinas por las ` +
      `${nuevos.bobinas.length} del archivo. ¿Seguro?`
    );
    if (!ok) return;

    datos = nuevos;
    if (guardarDatos()) avisar(`Importadas ${datos.bobinas.length} bobinas`);
    mostrar();
  } catch (error) {
    console.error(error);
    alert('Ese archivo no es una copia de seguridad válida.');
  } finally {
    inputImportar.value = ''; // permite volver a elegir el mismo archivo
  }
});


/* ---------------------------------------------------------
   7. ARRANQUE
   --------------------------------------------------------- */

// Mira la URL: si lleva ?b=ID muestra esa ficha; si no, la lista
function mostrar() {
  const id = Number(new URLSearchParams(location.search).get('b'));
  if (id > 0) {
    mostrarFicha(id);
  } else {
    mostrarLista();
  }
  window.scrollTo(0, 0);
}

// Cuando se pulsa "atrás" en el navegador después de un pushState
window.addEventListener('popstate', mostrar);

mostrar();

// Registramos el service worker (sw.js) para que la web sea instalable
// y funcione sin internet. Solo funciona en http(s), no abriendo el archivo.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js')
    .catch(error => console.warn('No se pudo registrar el service worker:', error));
}
