/* =========================================================
   MIS BOBINAS — pedidos.js
   Pedidos, catálogo de piezas, calculador de precios y ganancias.

   Este archivo se carga ANTES que app.js y solo define cosas.
   Usa funciones de ayuda que están en app.js:
     esc(), euros(), gramos(), numero(), avisar(), app, mostrar()
   (se pueden usar porque cuando el usuario pulsa algo, los dos
   archivos ya están cargados).

   Índice:
     1. Datos (localStorage) y limpieza
     2. Cálculos (dinero, filamento, precios)
     3. Vista: pedidos
     4. Formulario de pedido
     5. Vista: catálogo + formulario de pieza + costes
     6. Vista: ganancias
     7. Importar desde la app "Pedidos 3D" de Claude
   ========================================================= */
'use strict';


/* ---------------------------------------------------------
   1. DATOS
   Guardamos todo en otro "cajón" de localStorage distinto
   al de las bobinas: 'mis-pedidos'.
   --------------------------------------------------------- */
const CLAVE_PEDIDOS = 'mis-pedidos';

const ESTADOS = [
  ['pendiente', 'Pendiente'],
  ['imprimiendo', 'Imprimiendo'],
  ['listo', 'Listo'],
  ['entregado', 'Entregado']
];
const MATERIALES = ['PLA', 'PETG', 'TPU', 'ABS', 'ASA', 'Resina', 'Otro'];

// Valores por defecto para calcular precios (los puedes cambiar en "⚙ Costes")
const COSTES_DEF = {
  filamento_marca: 'eSUN PETG', filamento_eur_kg: 12, luz_eur_kwh: 0.15, consumo_w: 140,
  desgaste_eur_hora: 0.10, margen_fallos: 10, mano_obra_eur_hora: 10, minutos_trabajo: 10,
  embalaje_eur: 0.30, mult_competitivo: 2, mult_recomendado: 3, mult_premium: 4,
  precio_minimo: 3, boquilla: 250, cama: 85
};

function pedidosVacios() {
  return { version: 1, pedidos: [], catalogo: [], costes: { ...COSTES_DEF } };
}

// Un ID único y corto, por ejemplo "lq3k9x2ab4"
function nuevoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// La fecha de hoy como texto "2026-12-06" (en tu hora, no en la de Londres)
function hoyISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

// Pequeñas funciones para que cada dato tenga el tipo correcto
const aTexto = v => (v == null ? '' : String(v));
const aNumero = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const aNumeroONull = v => (v === '' || v == null || !isFinite(Number(v)) ? null : Number(v));
const aFecha = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const estaTerminado = estado => estado === 'listo' || estado === 'entregado';

function limpiarLinea(l) {
  return {
    piezaId: l.piezaId ? String(l.piezaId) : null, // null = pieza a medida
    nombre: aTexto(l.nombre).trim() || 'Pieza a medida',
    cantidad: Math.max(1, Math.round(aNumero(l.cantidad)) || 1),
    precio: Math.max(0, aNumero(l.precio)),  // precio de UNA unidad
    gramos: Math.max(0, aNumero(l.gramos))   // gramos de UNA unidad
  };
}

// Apunte de "ya he restado X gramos de la bobina Y" (para poder deshacerlo)
function limpiarDescontado(d) {
  if (!d || !(Number(d.bobinaId) > 0)) return null;
  return { bobinaId: Number(d.bobinaId), gramos: aNumero(d.gramos), real: aNumero(d.real) };
}

function limpiarPedido(p) {
  const estado = ESTADOS.some(e => e[0] === p.estado) ? p.estado : 'pendiente';
  const creado = aFecha(p.creado) || hoyISO();
  const pedido = {
    id: aTexto(p.id) || nuevoId(),
    cliente: aTexto(p.cliente).trim() || 'Sin nombre',
    contacto: aTexto(p.contacto),
    lineas: Array.isArray(p.lineas) ? p.lineas.map(limpiarLinea) : [],
    color: aTexto(p.color),
    material: aTexto(p.material),
    entrega: aFecha(p.entrega),
    estado,
    pagado: !!p.pagado,
    precio: Math.max(0, aNumero(p.precio)),  // lo que cobras por TODO el pedido
    gramos: Math.max(0, aNumero(p.gramos)),  // filamento de TODO el pedido
    notas: aTexto(p.notas),
    creado,
    terminadoEn: aFecha(p.terminadoEn),      // cuándo pasó a "listo"/"entregado"
    cobradoEn: aFecha(p.cobradoEn),          // cuándo lo marcaste como cobrado
    bobinaId: Number(p.bobinaId) > 0 ? Number(p.bobinaId) : null,  // con qué bobina se imprime
    precioGramo: aNumeroONull(p.precioGramo),  // €/g de esa bobina (se guarda una copia)
    descontado: limpiarDescontado(p.descontado) // gramos ya restados de la bobina, o null
  };
  // Si faltan las fechas, usamos la de creación para que cuente en algún mes
  if (estaTerminado(pedido.estado) && !pedido.terminadoEn) pedido.terminadoEn = creado;
  if (pedido.pagado && !pedido.cobradoEn) pedido.cobradoEn = creado;
  return pedido;
}

// Una foto solo es válida si es una imagen en formato "data:" (texto)
const fotoValida = f => typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f);

function limpiarPieza(x) {
  return {
    id: aTexto(x.id) || nuevoId(),
    nombre: aTexto(x.nombre).trim() || 'Sin nombre',
    descripcion: aTexto(x.descripcion),
    material: aTexto(x.material),
    precio: aNumeroONull(x.precio),
    horas: aNumeroONull(x.horas),
    gramos: aNumeroONull(x.gramos),
    tanda: Math.max(1, Math.round(aNumero(x.tanda)) || 1),
    foto: fotoValida(x.foto) ? x.foto : null,
    archivos: Array.isArray(x.archivos) ? x.archivos.map(aTexto).filter(Boolean) : []
  };
}

function limpiarCostes(c) {
  const r = { ...COSTES_DEF };
  for (const k of Object.keys(COSTES_DEF)) {
    if (c && c[k] != null) r[k] = typeof COSTES_DEF[k] === 'number' ? aNumero(c[k]) : aTexto(c[k]);
  }
  return r;
}

function limpiarPedidos(d) {
  if (!d || !Array.isArray(d.pedidos) || !Array.isArray(d.catalogo)) {
    throw new Error('No hay pedidos ni catálogo');
  }
  return {
    version: 1,
    pedidos: d.pedidos.map(limpiarPedido),
    catalogo: d.catalogo.map(limpiarPieza),
    costes: limpiarCostes(d.costes)
  };
}

function cargarPedidos() {
  let guardado = null;
  try {
    guardado = localStorage.getItem(CLAVE_PEDIDOS);
    if (guardado === null) return pedidosVacios();
    return limpiarPedidos(JSON.parse(guardado));
  } catch (error) {
    console.error('Error al cargar los pedidos:', error);
    try {
      if (guardado) localStorage.setItem(CLAVE_PEDIDOS + '-copia-rota', guardado);
    } catch (e) { /* nada más que hacer */ }
    setTimeout(() => avisar('⚠ No se pudieron leer los pedidos guardados.'), 300);
    return pedidosVacios();
  }
}

function guardarPedidos() {
  try {
    localStorage.setItem(CLAVE_PEDIDOS, JSON.stringify(datosP));
    marcarCambio(); // nube.js: avisa de que hay algo nuevo que subir
    return true;
  } catch (error) {
    console.error('Error al guardar los pedidos:', error);
    alert('No se pudieron guardar los pedidos. Puede que el almacenamiento esté lleno (las fotos ocupan mucho).');
    return false;
  }
}

// Todos los pedidos, el catálogo y los costes mientras la página está abierta
let datosP = cargarPedidos();

const buscarPedido = id => datosP.pedidos.find(p => p.id === id);
const buscarPieza = id => datosP.catalogo.find(x => x.id === id);


/* ---------------------------------------------------------
   2. CÁLCULOS
   --------------------------------------------------------- */

// Suma precio×cantidad (o gramos×cantidad) de todas las líneas
function sumaLineas(lineas, campo) {
  const total = lineas.reduce((suma, l) => suma + (aNumero(l[campo]) * aNumero(l.cantidad)), 0);
  return Math.round(total * 100) / 100;
}

// Lo que te cuesta el filamento: gramos ÷ 1000 × precio del kilo
function costeFilamento(g) {
  return (aNumero(g) / 1000) * aNumero(datosP.costes.filamento_eur_kg);
}

// Coste del filamento de UN PEDIDO: si tiene bobina, con el precio real de esa
// bobina (precio ÷ peso); si no, con el precio general de "⚙ Costes"
function costeFilamentoPedido(p) {
  return p.precioGramo != null ? p.gramos * p.precioGramo : costeFilamento(p.gramos);
}


/* ---------------------------------------------------------
   2b. CONEXIÓN PEDIDOS ↔ BOBINAS
   Cuando un pedido se TERMINA (listo o entregado) restamos sus
   gramos de la bobina elegida y lo apuntamos en su historial.
   Si vuelves atrás (pendiente/imprimiendo) o cambias la bobina
   o los gramos, deshacemos lo restado y lo volvemos a hacer.
   Usa buscarBobina(), precioPorGramo() y guardarDatos() de app.js.
   --------------------------------------------------------- */

// Quita de la bobina lo que restó este pedido (si la bobina aún existe)
function devolverFilamento(p) {
  const hecho = p.descontado;
  p.descontado = null;
  const b = buscarBobina(hecho.bobinaId);
  if (!b) return '';
  b.restantes += hecho.real;
  b.historial = b.historial.filter(h => h.pedidoId !== p.id); // borramos su apunte
  return `Devueltos ${gramos(hecho.real)} a ${b.nombre}`;
}

// Resta de la bobina los gramos del pedido y lo apunta en su historial
function restarFilamento(p) {
  const b = buscarBobina(p.bobinaId);
  const real = Math.min(p.gramos, b.restantes); // no puede quedar en negativo
  b.restantes -= real;
  b.historial.push({
    fecha: new Date().toISOString(),
    tipo: 'impresion',
    cambio: -real,
    coste: real * precioPorGramo(b),
    nota: '📦 ' + p.cliente,
    pedidoId: p.id
  });
  p.descontado = { bobinaId: b.id, gramos: p.gramos, real };
  let texto = `🧵 −${gramos(real)} de ${b.nombre} (quedan ${gramos(b.restantes)})`;
  if (real < p.gramos) texto += ' ⚠ no llegaba';
  return texto;
}

// Deja la bobina como tiene que estar según el pedido. Devuelve un texto
// para el aviso (o '' si no ha cambiado nada). Guarda las bobinas si toca.
function sincronizarBobina(p) {
  const debeRestar = estaTerminado(p.estado) && p.bobinaId && p.gramos > 0 && !!buscarBobina(p.bobinaId);
  const hecho = p.descontado;
  const mensajes = [];

  // ¿Lo restado ya no vale? (vuelve atrás, otra bobina u otros gramos) -> deshacer
  if (hecho && (!debeRestar || hecho.bobinaId !== p.bobinaId || hecho.gramos !== p.gramos)) {
    mensajes.push(devolverFilamento(p));
  }
  if (debeRestar && !p.descontado) {
    mensajes.push(restarFilamento(p));
  }
  if (hecho !== p.descontado) guardarDatos(); // ha cambiado alguna bobina
  return mensajes.filter(Boolean).join(' · ');
}

// "2026-12" -> todo lo cobrado ese mes
function cobradoEnMes(mes) {
  return datosP.pedidos
    .filter(p => p.pagado && p.cobradoEn && p.cobradoEn.startsWith(mes))
    .reduce((suma, p) => suma + p.precio, 0);
}

const kilos = g => (aNumero(g) / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' kg';

function nombreMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  // "dic 2026" (corto, para que la tabla quepa en el móvil)
  const nombre = new Date(a, m - 1, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  return nombre.charAt(0).toUpperCase() + nombre.slice(1) + ' ' + a;
}

function fechaBonita(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(a, m - 1, d);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dias = Math.round((f - hoy) / 86400000);
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'mañana';
  if (dias === -1) return 'ayer';
  return f.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

function horasBonitas(h) {
  const min = Math.round(aNumero(h) * 60);
  const hh = Math.floor(min / 60), mm = min % 60;
  return hh ? hh + ' h' + (mm ? ' ' + mm + ' min' : '') : mm + ' min';
}

// Si escribes "rojo" o "negro mate", pintamos un circulito de ese color
function colorCss(texto) {
  const colores = {
    rojo: '#d32f2f', azul: '#1e5bd6', verde: '#2e8b57', amarillo: '#f2c200', negro: '#111',
    blanco: '#fff', gris: '#888', naranja: '#f57c00', rosa: '#ec6fa7', morado: '#7b3fb5',
    lila: '#b39ddb', marron: '#7a4a26', 'marrón': '#7a4a26', dorado: '#c9a227', plata: '#c0c4c8',
    beige: '#e6d3b3', turquesa: '#1fb5ad', celeste: '#7cc4f0'
  };
  const primera = texto.trim().toLowerCase().split(/[\s,]+/)[0];
  return colores[primera] || 'transparent';
}

// Redondeo "de tienda": 4,20 -> 4,50 ; 4,70 -> 4,99 (igual que tu app de pedidos)
function redondearPrecio(x, lote) {
  if (lote) return Math.ceil(x * 20 - 1e-9) / 20;
  const base = Math.floor(x);
  if (x <= base + 0.5 + 1e-9) return base + 0.5;
  if (x <= base + 0.99 + 1e-9) return base + 0.99;
  return base + 1.5;
}

// Calculador de precio de una pieza del catálogo
function calcularPieza(pz) {
  const c = datosP.costes;
  const g = aNumero(pz.gramos), h = aNumero(pz.horas);
  if (!(g > 0) || !(h > 0)) return null;
  const tanda = Math.max(1, Math.round(aNumero(pz.tanda)) || 1);

  const material = g / 1000 * c.filamento_eur_kg;
  const luz = h * c.consumo_w / 1000 * c.luz_eur_kwh;
  const desgaste = h * c.desgaste_eur_hora;
  const fallos = (material + luz + desgaste) * c.margen_fallos / 100;
  const trabajo = c.minutos_trabajo / 60 * c.mano_obra_eur_hora / tanda;
  const embalaje = c.embalaje_eur / tanda;

  const partes = [
    [`Filamento (${c.filamento_eur_kg} €/kg)`, material],
    [`Luz (${c.consumo_w} W)`, luz],
    ['Desgaste de la impresora', desgaste],
    [`Fallos (+${c.margen_fallos} %)`, fallos],
    [`Tu trabajo (${c.minutos_trabajo} min${tanda > 1 ? ' ÷ ' + tanda : ''})`, trabajo],
    ['Embalaje' + (tanda > 1 ? ' ÷ ' + tanda : ''), embalaje]
  ];
  const coste = partes.reduce((s, p) => s + p[1], 0);
  const lote = tanda > 1;
  const nivel = mult => redondearPrecio(Math.max(coste * mult, lote ? 0 : c.precio_minimo), lote);

  return {
    partes, coste, tanda,
    niveles: [
      ['Competitivo', nivel(c.mult_competitivo)],
      ['Recomendado', nivel(c.mult_recomendado)],
      ['Premium', nivel(c.mult_premium)]
    ]
  };
}

// Un recuadro de estadística: número grande + texto pequeño
function stat(valor, etiqueta, clase = '') {
  return `<div class="stat ${clase}"><b>${valor}</b><span>${etiqueta}</span></div>`;
}

// La ventana (dialog) que usan los formularios de esta parte
const dlgPed = document.getElementById('dlg-ped');
dlgPed.addEventListener('click', e => {
  if (e.target.closest('[data-cerrar]')) dlgPed.close();
});


/* ---------------------------------------------------------
   3. VISTA: PEDIDOS
   --------------------------------------------------------- */
const FILTROS = [
  ['activos', 'Sin entregar'], ['pendiente', 'Pendientes'], ['imprimiendo', 'Imprimiendo'],
  ['listo', 'Listos'], ['entregado', 'Entregados'], ['sincobrar', 'Sin cobrar'], ['todos', 'Todos']
];
let filtroPedidos = 'activos';
let busquedaPedidos = '';

function mostrarPedidos() {
  document.title = 'Pedidos · Mis Bobinas';
  const p = datosP.pedidos;
  const cuantos = estado => p.filter(x => x.estado === estado).length;
  const porCobrar = p.filter(x => !x.pagado).reduce((s, x) => s + x.precio, 0);
  const esteMes = cobradoEnMes(hoyISO().slice(0, 7));

  app.innerHTML = `
    <div class="barra-acciones">
      <h1>Pedidos</h1>
      <button class="btn" id="btn-nuevo-pedido">+ Nuevo</button>
    </div>

    <div class="resumen">
      ${stat(cuantos('pendiente'), 'Pendientes')}
      ${stat(cuantos('imprimiendo'), 'Imprimiendo')}
      ${stat(cuantos('listo'), 'Listos')}
      ${stat(euros(porCobrar), 'Por cobrar', 'dinero')}
    </div>

    <a class="caja aviso-mes" href="#ganancias">
      💶 Este mes llevas cobrado <b>${euros(esteMes)}</b>
      <span>Ver ganancias →</span>
    </a>

    <input type="search" id="buscar-pedidos" class="buscador"
           placeholder="Buscar cliente, pieza, color…" aria-label="Buscar pedidos">
    <div class="chips" id="chips-pedidos"></div>
    <div class="lista" id="lista-pedidos"></div>
  `;

  const buscador = document.getElementById('buscar-pedidos');
  buscador.value = busquedaPedidos;
  buscador.addEventListener('input', () => {
    busquedaPedidos = buscador.value.toLowerCase();
    pintarListaPedidos(); // solo la lista, así no se pierde lo que escribes
  });
  document.getElementById('btn-nuevo-pedido').addEventListener('click', () => formPedido(null));

  pintarChips();
  pintarListaPedidos();
}

function pintarChips() {
  const zona = document.getElementById('chips-pedidos');
  zona.innerHTML = FILTROS.map(([clave, texto]) =>
    `<button class="chip" data-filtro="${clave}" aria-pressed="${filtroPedidos === clave}">${texto}</button>`
  ).join('');
  zona.querySelectorAll('[data-filtro]').forEach(b => b.addEventListener('click', () => {
    filtroPedidos = b.dataset.filtro;
    pintarChips();
    pintarListaPedidos();
  }));
}

function pintarListaPedidos() {
  const zona = document.getElementById('lista-pedidos');
  let lista = datosP.pedidos.slice();

  // 1) Filtro por estado
  if (filtroPedidos === 'activos') lista = lista.filter(p => p.estado !== 'entregado');
  else if (filtroPedidos === 'sincobrar') lista = lista.filter(p => !p.pagado);
  else if (filtroPedidos !== 'todos') lista = lista.filter(p => p.estado === filtroPedidos);

  // 2) Búsqueda por texto
  if (busquedaPedidos) {
    lista = lista.filter(p =>
      [p.cliente, p.contacto, p.color, p.material, p.notas, ...p.lineas.map(l => l.nombre)]
        .join(' ').toLowerCase().includes(busquedaPedidos));
  }

  // 3) Orden: imprimiendo, pendientes, listos, entregados; y por fecha de entrega
  const orden = { imprimiendo: 0, pendiente: 1, listo: 2, entregado: 3 };
  lista.sort((a, b) =>
    orden[a.estado] - orden[b.estado] ||
    (a.entrega || '9999').localeCompare(b.entrega || '9999'));

  if (!lista.length) {
    zona.innerHTML = datosP.pedidos.length
      ? '<p class="vacio">No hay pedidos con este filtro.</p>'
      : '<p class="vacio">Todavía no hay pedidos.<br>Pulsa <b>+ Nuevo</b> para apuntar el primero.</p>';
    return;
  }

  zona.innerHTML = lista.map(tarjetaPedido).join('');

  // Conectamos los controles de cada tarjeta
  zona.querySelectorAll('[data-estado]').forEach(sel =>
    sel.addEventListener('change', () => cambiarEstado(buscarPedido(sel.dataset.estado), sel.value)));
  zona.querySelectorAll('[data-cobrar]').forEach(b =>
    b.addEventListener('click', () => cambiarCobro(buscarPedido(b.dataset.cobrar))));
  zona.querySelectorAll('[data-editar]').forEach(b =>
    b.addEventListener('click', () => formPedido(buscarPedido(b.dataset.editar))));
  zona.querySelectorAll('[data-borrar]').forEach(b =>
    b.addEventListener('click', () => borrarPedido(buscarPedido(b.dataset.borrar))));
}

function tarjetaPedido(p) {
  const tarde = p.entrega && p.entrega < hoyISO() && p.estado !== 'entregado';
  const precioCatalogo = sumaLineas(p.lineas, 'precio');
  const especial = p.lineas.length > 0 && Math.abs(precioCatalogo - p.precio) > 0.009;

  const lineas = p.lineas.length
    ? p.lineas.map(l => `<div><span class="cant">${l.cantidad}×</span> ${esc(l.nombre)}</div>`).join('')
    : '<div>Sin piezas</div>';

  // Los datos pequeños de debajo (solo los que existan)
  const meta = [
    p.color && `<span><span class="muestra" style="background:${colorCss(p.color)}"></span>${esc(p.color)}</span>`,
    p.material && `<span>${esc(p.material)}</span>`,
    p.gramos > 0 && `<span>🧵 ${gramos(p.gramos)} · ${euros(costeFilamentoPedido(p))}${nombreBobina(p)}</span>`,
    p.entrega && `<span class="${tarde ? 'tarde' : ''}">${tarde ? 'Retrasado · ' : 'Para '}${fechaBonita(p.entrega)}</span>`
  ].filter(Boolean).join('');

  const opciones = ESTADOS.map(([clave, texto]) =>
    `<option value="${clave}" ${clave === p.estado ? 'selected' : ''}>${texto}</option>`).join('');

  return `
    <article class="pedido ${p.estado === 'entregado' ? 'hecho' : ''}">
      <div class="pedido-info">
        <div class="pedido-cliente">
          <strong>${esc(p.cliente)}</strong>
          ${p.contacto ? `<small>${esc(p.contacto)}</small>` : ''}
        </div>
        <div class="pedido-lineas">${lineas}</div>
        ${meta ? `<div class="meta">${meta}</div>` : ''}
        ${p.notas ? `<p class="notas">${esc(p.notas)}</p>` : ''}
      </div>
      <div class="pedido-lado">
        <span class="precio">${euros(p.precio)}</span>
        ${especial ? `<span class="especial">Precio especial · catálogo ${euros(precioCatalogo)}</span>` : ''}
        <select class="estado e-${p.estado}" data-estado="${esc(p.id)}" aria-label="Estado del pedido">${opciones}</select>
        <button class="cobro ${p.pagado ? 'si' : ''}" data-cobrar="${esc(p.id)}">${p.pagado ? '✓ Cobrado' : 'Sin cobrar'}</button>
        <div class="botones-mini">
          <button class="btn-mini" data-editar="${esc(p.id)}">Editar</button>
          <button class="btn-mini peligro" data-borrar="${esc(p.id)}">Borrar</button>
        </div>
      </div>
    </article>`;
}

// Texto pequeño con la bobina del pedido: " · PETG negro #2 ✓ restado"
function nombreBobina(p) {
  if (!p.bobinaId) return '';
  const b = buscarBobina(p.bobinaId);
  if (!b) return ' · (bobina borrada)';
  return ` · <a href="?b=${b.id}">${esc(b.nombre)} #${b.id}</a>${p.descontado ? ' ✓ restado' : ''}`;
}

// Apunta las fechas cuando un pedido se termina o se cobra
// (así sabemos en qué mes contarlo en "Ganancias")
function apuntarFechas(p) {
  if (estaTerminado(p.estado)) {
    if (!p.terminadoEn) p.terminadoEn = hoyISO();
  } else {
    p.terminadoEn = null;
  }
  if (p.pagado) {
    if (!p.cobradoEn) p.cobradoEn = hoyISO();
  } else {
    p.cobradoEn = null;
  }
}

function cambiarEstado(p, estado) {
  p.estado = estado;
  apuntarFechas(p);
  const bobina = sincronizarBobina(p);
  let texto = bobina || 'Estado: ' + ESTADOS.find(e => e[0] === estado)[1];
  if (estaTerminado(estado) && !p.bobinaId && p.gramos > 0 && datos.bobinas.length) {
    texto += ' · Consejo: edita el pedido y elige su bobina para restar el filamento';
  }
  if (guardarPedidos()) avisar(texto);
  mostrarPedidos();
}

function cambiarCobro(p) {
  p.pagado = !p.pagado;
  apuntarFechas(p);
  if (guardarPedidos()) {
    avisar(p.pagado
      ? `💶 +${euros(p.precio)} · Este mes llevas ${euros(cobradoEnMes(hoyISO().slice(0, 7)))}`
      : 'Marcado como sin cobrar');
  }
  mostrarPedidos();
}

function borrarPedido(p) {
  if (!confirm(`¿Borrar el pedido de "${p.cliente}"? No se puede deshacer.`)) return;
  datosP.pedidos = datosP.pedidos.filter(x => x.id !== p.id);
  if (guardarPedidos()) avisar('Pedido borrado');
  mostrarPedidos();
}


/* ---------------------------------------------------------
   4. FORMULARIO DE PEDIDO
   Eliges piezas del catálogo (o escribes una a medida).
   El precio final y los gramos se calculan solos, pero
   puedes cambiarlos (por ejemplo, precio de amigo).
   --------------------------------------------------------- */
function lineaDesdePieza(pz) {
  return { piezaId: pz.id, nombre: pz.nombre, cantidad: 1, precio: aNumero(pz.precio), gramos: aNumero(pz.gramos) };
}

function opcionesMaterial(actual) {
  const extra = actual && !MATERIALES.includes(actual) ? [actual] : [];
  return '<option value="">—</option>' + [...MATERIALES, ...extra]
    .map(m => `<option ${m === actual ? 'selected' : ''}>${esc(m)}</option>`).join('');
}

// La lista de bobinas para el selector del pedido (con lo que le queda a cada una)
function opcionesBobina(actual) {
  const opciones = datos.bobinas.map(b =>
    `<option value="${b.id}" ${b.id === actual ? 'selected' : ''}>#${b.id} ${esc(b.nombre)} · ${esc(b.material)} · quedan ${gramos(b.restantes)}</option>`);
  return `<option value="">${datos.bobinas.length ? '— Ninguna —' : '— No tienes bobinas —'}</option>` + opciones.join('');
}

function filaLinea(l, i) {
  const deCatalogo = !!l.piezaId;
  const nombre = deCatalogo
    ? `<span class="linea-nombre">${esc(l.nombre)}
         <small>${euros(l.precio)}/ud · ${l.gramos ? gramos(l.gramos) : '¿? g'}/ud</small></span>`
    : `<input class="linea-nombre" data-campo="nombre" placeholder="Pieza a medida"
              value="${esc(l.nombre)}" aria-label="Nombre de la pieza">`;
  const camposMedida = deCatalogo ? '' : `
      <label class="mini">€/ud<input type="number" data-campo="precio" min="0" step="any" inputmode="decimal" value="${l.precio || ''}"></label>
      <label class="mini">g/ud<input type="number" data-campo="gramos" min="0" step="any" inputmode="decimal" value="${l.gramos || ''}"></label>`;
  return `
    <div class="linea" data-i="${i}">
      ${nombre}
      <label class="mini">Cant.<input type="number" data-campo="cantidad" min="1" step="1" inputmode="numeric" value="${l.cantidad}"></label>
      ${camposMedida}
      <button type="button" class="quitar" data-quitar="${i}" aria-label="Quitar pieza">✕</button>
    </div>`;
}

function formPedido(p, desdePieza) {
  const nuevo = !p;
  // Trabajamos con una COPIA de las líneas; solo se guardan si pulsas "Guardar"
  const lineas = p ? p.lineas.map(l => ({ ...l })) : [];
  if (desdePieza) lineas.push(lineaDesdePieza(desdePieza));

  const piezas = datosP.catalogo.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const opcionesCatalogo = piezas.map(pz =>
    `<option value="${esc(pz.id)}">${esc(pz.nombre)}${pz.precio != null ? ' · ' + euros(pz.precio) : ''}</option>`).join('');
  const opcionesEstado = ESTADOS.map(([k, t]) =>
    `<option value="${k}" ${(p ? p.estado : 'pendiente') === k ? 'selected' : ''}>${t}</option>`).join('');

  dlgPed.innerHTML = `
    <form id="form-pedido">
      <h2>${nuevo ? 'Nuevo pedido' : 'Editar pedido'}</h2>

      <div class="fila">
        <label>Cliente <input name="cliente" required maxlength="60" placeholder="Ej: Laura (vecina)"></label>
        <label>Contacto <input name="contacto" maxlength="60" placeholder="Teléfono, Instagram…"></label>
      </div>

      <fieldset class="piezas">
        <legend>Piezas</legend>
        <div id="lineas"></div>
        <div class="fila">
          <label>Añadir del catálogo
            <select id="anadir-pieza">
              <option value="">${piezas.length ? 'Elige una pieza…' : 'El catálogo está vacío'}</option>
              ${opcionesCatalogo}
            </select>
          </label>
          <button type="button" class="btn secundario" id="btn-medida">+ A medida</button>
        </div>
      </fieldset>

      <div class="fila">
        <label>Precio final (€) <input name="precio" type="number" min="0" step="any" inputmode="decimal"></label>
        <label>Filamento (g) <input name="gramos" type="number" min="0" step="any" inputmode="decimal"></label>
      </div>
      <label>Bobina con la que lo imprimes
        <select name="bobina">${opcionesBobina(p ? p.bobinaId : null)}</select>
      </label>
      <div class="pista" id="pista-pedido"></div>

      <div class="fila">
        <label>Color <input name="color" maxlength="40" placeholder="Ej: negro mate"></label>
        <label>Material <select name="material">${opcionesMaterial(p ? p.material : 'PETG')}</select></label>
      </div>
      <div class="fila">
        <label>Para cuándo <input name="entrega" type="date"></label>
        <label>Estado <select name="estado">${opcionesEstado}</select></label>
      </div>
      <label class="casilla"><input name="pagado" type="checkbox"> Ya está cobrado</label>
      <label>Notas <textarea name="notas" rows="2" maxlength="500" placeholder="Medidas, texto grabado…"></textarea></label>

      <div class="botones derecha">
        <button type="button" class="btn secundario" data-cerrar>Cancelar</button>
        <button type="submit" class="btn">${nuevo ? 'Apuntar' : 'Guardar'}</button>
      </div>
    </form>`;

  const form = document.getElementById('form-pedido');
  const c = form.elements;
  const zonaLineas = document.getElementById('lineas');
  const pista = document.getElementById('pista-pedido');

  // Rellenamos los campos con .value (así no hace falta escapar el texto)
  if (p) {
    c.cliente.value = p.cliente; c.contacto.value = p.contacto; c.color.value = p.color;
    c.entrega.value = p.entrega || ''; c.pagado.checked = p.pagado; c.notas.value = p.notas;
    c.precio.value = p.precio; c.gramos.value = p.gramos;
  }

  // ¿Has escrito tú el precio/los gramos a mano? Entonces no los cambiamos solos.
  let precioAMano = !nuevo && Math.abs(sumaLineas(lineas, 'precio') - p.precio) > 0.009;
  let gramosAMano = !nuevo && Math.abs(sumaLineas(lineas, 'gramos') - p.gramos) > 0.09;

  function recalcular() {
    const sumaPrecio = sumaLineas(lineas, 'precio');
    const sumaGramos = Math.round(sumaLineas(lineas, 'gramos') * 10) / 10;
    if (!precioAMano) c.precio.value = sumaPrecio;
    if (!gramosAMano) c.gramos.value = sumaGramos;

    const precio = numero(c.precio.value) || 0;
    const g = numero(c.gramos.value) || 0;
    // Si has elegido bobina, el coste sale con SU precio por gramo
    const b = buscarBobina(Number(c.bobina.value));
    const coste = b ? g * precioPorGramo(b) : costeFilamento(g);
    // Lo que tendrá la bobina para este pedido (si ya restamos antes, lo contamos como suyo)
    const disponible = b ? b.restantes + (p && p.descontado && p.descontado.bobinaId === b.id ? p.descontado.real : 0) : 0;
    pista.innerHTML = `
      <span>Según el catálogo: <b>${euros(sumaPrecio)}</b> · ${gramos(sumaGramos)}</span>
      ${precioAMano ? `<button type="button" class="boton-enlace" id="volver-precio">↺ Usar ${euros(sumaPrecio)}</button>` : ''}
      ${gramosAMano ? `<button type="button" class="boton-enlace" id="volver-gramos">↺ Usar ${gramos(sumaGramos)}</button>` : ''}
      <span>Filamento: ${euros(coste)}${b ? ' (precio de tu bobina)' : ''} · <b>Te quedan ${euros(precio - coste)}</b></span>
      ${precioAMano ? '<span class="especial">Precio especial</span>' : ''}
      ${b && g > disponible ? `<span class="mal">⚠ A esa bobina solo le quedan ${gramos(disponible)}</span>` : ''}
      ${b ? '<span>Al marcarlo como <b>Listo</b> se restarán los gramos de la bobina.</span>' : ''}`;

    const volverPrecio = document.getElementById('volver-precio');
    if (volverPrecio) volverPrecio.addEventListener('click', () => { precioAMano = false; recalcular(); });
    const volverGramos = document.getElementById('volver-gramos');
    if (volverGramos) volverGramos.addEventListener('click', () => { gramosAMano = false; recalcular(); });
  }

  function pintarLineas() {
    zonaLineas.innerHTML = lineas.length
      ? lineas.map(filaLinea).join('')
      : '<p class="ayuda">Añade piezas del catálogo o una pieza a medida.</p>';
  }

  // Cuando escribes en una línea, actualizamos su dato y recalculamos
  zonaLineas.addEventListener('input', e => {
    const fila = e.target.closest('[data-i]');
    if (!fila) return;
    const l = lineas[Number(fila.dataset.i)];
    const campo = e.target.dataset.campo;
    if (campo === 'nombre') l.nombre = e.target.value;
    else if (campo === 'cantidad') l.cantidad = Math.max(1, Math.round(numero(e.target.value)) || 1);
    else l[campo] = Math.max(0, numero(e.target.value) || 0);
    recalcular();
  });

  zonaLineas.addEventListener('click', e => {
    const boton = e.target.closest('[data-quitar]');
    if (!boton) return;
    lineas.splice(Number(boton.dataset.quitar), 1); // quita 1 elemento en esa posición
    pintarLineas();
    recalcular();
  });

  document.getElementById('anadir-pieza').addEventListener('change', e => {
    const pz = buscarPieza(e.target.value);
    if (!pz) return;
    const yaEsta = lineas.find(l => l.piezaId === pz.id);
    if (yaEsta) yaEsta.cantidad++;
    else lineas.push(lineaDesdePieza(pz));
    e.target.value = '';
    pintarLineas();
    recalcular();
  });

  document.getElementById('btn-medida').addEventListener('click', () => {
    lineas.push({ piezaId: null, nombre: '', cantidad: 1, precio: 0, gramos: 0 });
    pintarLineas();
    recalcular();
    zonaLineas.querySelector('.linea:last-child input').focus();
  });

  c.precio.addEventListener('input', () => {
    precioAMano = c.precio.value !== '' && Math.abs(numero(c.precio.value) - sumaLineas(lineas, 'precio')) > 0.009;
    recalcular();
  });
  c.gramos.addEventListener('input', () => {
    gramosAMano = c.gramos.value !== '' && Math.abs(numero(c.gramos.value) - sumaLineas(lineas, 'gramos')) > 0.09;
    recalcular();
  });

  // Al elegir bobina, ponemos su material (es con lo que se va a imprimir)
  c.bobina.addEventListener('change', () => {
    const b = buscarBobina(Number(c.bobina.value));
    if (b && [...c.material.options].some(o => o.value === b.material)) {
      c.material.value = b.material;
    }
    recalcular();
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!lineas.length) {
      avisar('Añade al menos una pieza');
      return;
    }
    const valores = {
      cliente: c.cliente.value.trim(),
      contacto: c.contacto.value.trim(),
      lineas: lineas.map(limpiarLinea),
      color: c.color.value.trim(),
      material: c.material.value,
      entrega: c.entrega.value || null,
      estado: c.estado.value,
      pagado: c.pagado.checked,
      precio: Math.max(0, numero(c.precio.value) || 0),
      gramos: Math.max(0, numero(c.gramos.value) || 0),
      notas: c.notas.value.trim(),
      bobinaId: Number(c.bobina.value) || null
    };
    // Guardamos una copia del precio por gramo de la bobina, para que las
    // ganancias no cambien aunque luego edites o borres la bobina
    const b = buscarBobina(valores.bobinaId);
    valores.precioGramo = b ? precioPorGramo(b) : null;

    let pedido = p;
    if (nuevo) {
      pedido = limpiarPedido({ ...valores, id: nuevoId(), creado: hoyISO() });
      datosP.pedidos.push(pedido);
    } else {
      Object.assign(p, valores);
    }
    apuntarFechas(pedido);
    const mensajeBobina = sincronizarBobina(pedido); // resta/devuelve gramos si hace falta
    if (!guardarPedidos()) return;
    dlgPed.close();
    avisar((nuevo ? 'Pedido apuntado' : 'Pedido guardado') + (mensajeBobina ? ' · ' + mensajeBobina : ''));
    if (location.hash !== '#pedidos') location.hash = 'pedidos'; // si venías del catálogo
    else mostrar();
  });

  pintarLineas();
  recalcular();
  dlgPed.showModal();
}


/* ---------------------------------------------------------
   5. VISTA: CATÁLOGO
   --------------------------------------------------------- */
let busquedaCatalogo = '';

function mostrarCatalogo() {
  document.title = 'Catálogo · Mis Bobinas';
  app.innerHTML = `
    <div class="barra-acciones">
      <h1>Catálogo <small>(${datosP.catalogo.length})</small></h1>
      <button class="btn" id="btn-nueva-pieza">+ Pieza</button>
    </div>
    <div class="herramientas">
      <input type="search" id="buscar-catalogo" class="buscador" placeholder="Buscar en el catálogo…" aria-label="Buscar en el catálogo">
      <button class="btn secundario" id="btn-costes">⚙ Costes</button>
    </div>
    <div class="rejilla" id="rejilla-catalogo"></div>
  `;
  const buscador = document.getElementById('buscar-catalogo');
  buscador.value = busquedaCatalogo;
  buscador.addEventListener('input', () => {
    busquedaCatalogo = buscador.value.toLowerCase();
    pintarCatalogo();
  });
  document.getElementById('btn-nueva-pieza').addEventListener('click', () => formPieza(null));
  document.getElementById('btn-costes').addEventListener('click', formCostes);
  pintarCatalogo();
}

function pintarCatalogo() {
  const zona = document.getElementById('rejilla-catalogo');
  let piezas = datosP.catalogo.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (busquedaCatalogo) {
    piezas = piezas.filter(x => [x.nombre, x.descripcion, x.material].join(' ').toLowerCase().includes(busquedaCatalogo));
  }
  if (!piezas.length) {
    zona.innerHTML = datosP.catalogo.length
      ? '<p class="vacio">No hay piezas con ese nombre.</p>'
      : '<p class="vacio">El catálogo está vacío.<br>Añade las piezas que sueles imprimir, o importa tu app de pedidos.</p>';
    return;
  }
  zona.innerHTML = piezas.map(tarjetaPieza).join('');
  zona.querySelectorAll('[data-pedir]').forEach(b =>
    b.addEventListener('click', () => formPedido(null, buscarPieza(b.dataset.pedir))));
  zona.querySelectorAll('[data-editar-pieza]').forEach(b =>
    b.addEventListener('click', () => formPieza(buscarPieza(b.dataset.editarPieza))));
  zona.querySelectorAll('[data-borrar-pieza]').forEach(b =>
    b.addEventListener('click', () => {
      const pz = buscarPieza(b.dataset.borrarPieza);
      if (!confirm(`¿Borrar "${pz.nombre}" del catálogo? Los pedidos que ya la tienen no cambian.`)) return;
      datosP.catalogo = datosP.catalogo.filter(x => x.id !== pz.id);
      if (guardarPedidos()) avisar('Pieza borrada');
      pintarCatalogo();
    }));
}

function tarjetaPieza(pz) {
  const r = calcularPieza(pz);
  const specs = [
    pz.material,
    pz.horas && horasBonitas(pz.horas),
    pz.gramos && gramos(pz.gramos),
    pz.tanda > 1 && 'lote de ' + pz.tanda
  ].filter(Boolean).map(s => `<span class="spec">${esc(s)}</span>`).join('');

  let calculo = '<div class="calc">Pon gramos y horas para calcular el coste.</div>';
  if (r) {
    let aviso = '';
    if (pz.precio != null) {
      if (pz.precio < r.coste) aviso = `<span class="mal">Pierdes ${euros(r.coste - pz.precio)} por unidad</span>`;
      else if (pz.precio < r.niveles[0][1]) aviso = '<span class="mal">Por debajo del precio competitivo</span>';
      else aviso = `<span class="bien">Ganas ${euros(pz.precio - r.coste)} por unidad</span>`;
    }
    calculo = `<div class="calc">Coste <b>${euros(r.coste)}</b> · recomendado <b>${euros(r.niveles[1][1])}</b> ${aviso}</div>`;
  }

  // La foto ya está comprobada por fotoValida(), por eso se puede poner tal cual
  const foto = pz.foto ? `<img src="${pz.foto}" alt="" loading="lazy">` : '<span>📦</span>';

  return `
    <article class="pieza">
      <div class="pieza-foto ${pz.foto ? '' : 'sin-foto'}">${foto}</div>
      <div class="pieza-cuerpo">
        <strong>${esc(pz.nombre)}</strong>
        ${pz.descripcion ? `<p class="ayuda">${esc(pz.descripcion)}</p>` : ''}
        ${specs ? `<div class="specs">${specs}</div>` : ''}
        ${pz.archivos.length ? `<p class="ayuda">📎 ${pz.archivos.map(esc).join(', ')}</p>` : ''}
        <div class="pieza-pie">
          <span class="precio">${pz.precio != null ? euros(pz.precio) : '—'}</span>
          <button class="btn" data-pedir="${esc(pz.id)}">Pedir</button>
        </div>
        ${calculo}
        <div class="botones-mini">
          <button class="btn-mini" data-editar-pieza="${esc(pz.id)}">Editar</button>
          <button class="btn-mini peligro" data-borrar-pieza="${esc(pz.id)}">Borrar</button>
        </div>
      </div>
    </article>`;
}

// Reduce una foto a 480 px y la convierte en texto (data URL) para guardarla
function reducirFoto(archivo) {
  return new Promise((bien, mal) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const max = 480;
      const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(img.naturalWidth * escala);
      lienzo.height = Math.round(img.naturalHeight * escala);
      lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(url);
      let calidad = 0.75;
      let texto = lienzo.toDataURL('image/jpeg', calidad);
      while (texto.length > 100000 && calidad > 0.35) { // menos de ~100 KB
        calidad -= 0.1;
        texto = lienzo.toDataURL('image/jpeg', calidad);
      }
      bien(texto);
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('Foto no válida')); };
    img.src = url;
  });
}

function formPieza(pz) {
  const nueva = !pz;
  let foto = pz ? pz.foto : null;

  dlgPed.innerHTML = `
    <form id="form-pieza">
      <h2>${nueva ? 'Nueva pieza' : 'Editar pieza'}</h2>
      <label>Nombre <input name="nombre" required maxlength="80" placeholder="Ej: Soporte móvil"></label>
      <label>Descripción <textarea name="descripcion" rows="2" maxlength="300"></textarea></label>
      <div class="fila">
        <label>Material <select name="material">${opcionesMaterial(pz ? pz.material : 'PETG')}</select></label>
        <label>Precio (€/ud) <input name="precio" type="number" min="0" step="any" inputmode="decimal"></label>
      </div>
      <div class="fila">
        <label>Tiempo (horas) <input name="horas" type="number" min="0" step="any" inputmode="decimal" placeholder="Ej: 2,5"></label>
        <label>Filamento (g/ud) <input name="gramos" type="number" min="0" step="any" inputmode="decimal"></label>
        <label class="estrecho">Por tanda <input name="tanda" type="number" min="1" step="1" inputmode="numeric" value="1"></label>
      </div>
      <div class="calc-caja" id="calc-pieza"></div>
      <label>Foto <input name="foto" type="file" accept="image/*"></label>
      <div class="foto-previa" id="foto-previa"></div>
      <label>Archivos STL (en tu PC, uno por línea)
        <textarea name="archivos" rows="2" placeholder="soporte_movil.stl"></textarea></label>
      <div class="botones derecha">
        <button type="button" class="btn secundario" data-cerrar>Cancelar</button>
        <button type="submit" class="btn">${nueva ? 'Añadir' : 'Guardar'}</button>
      </div>
    </form>`;

  const form = document.getElementById('form-pieza');
  const c = form.elements;
  if (pz) {
    c.nombre.value = pz.nombre; c.descripcion.value = pz.descripcion;
    c.precio.value = pz.precio ?? ''; c.horas.value = pz.horas ?? ''; c.gramos.value = pz.gramos ?? '';
    c.tanda.value = pz.tanda; c.archivos.value = pz.archivos.join('\n');
  }

  // Calculador: se repinta cada vez que cambias gramos, horas o tanda
  const caja = document.getElementById('calc-pieza');
  function pintarCalculo() {
    const r = calcularPieza({ gramos: numero(c.gramos.value), horas: numero(c.horas.value), tanda: numero(c.tanda.value) });
    if (!r) {
      caja.innerHTML = '<p class="ayuda">Pon el tiempo y los gramos (salen en el laminador) y te calculo el coste y a cuánto venderla.</p>';
      return;
    }
    caja.innerHTML = `
      <table>
        ${r.partes.map(([texto, valor]) => `<tr><td>${esc(texto)}</td><td class="num">${euros(valor)}</td></tr>`).join('')}
        <tr class="total"><td>Coste por unidad</td><td class="num">${euros(r.coste)}</td></tr>
      </table>
      <div class="niveles">
        ${r.niveles.map(([nombre, valor], i) => `
          <button type="button" class="nivel ${i === 1 ? 'recomendado' : ''}" data-nivel="${valor}">
            <span>${nombre}</span><b>${euros(valor)}</b><small>ganas ${euros(valor - r.coste)}</small>
          </button>`).join('')}
      </div>
      <p class="ayuda">Pulsa uno para ponerlo de precio.</p>`;
    caja.querySelectorAll('[data-nivel]').forEach(b => b.addEventListener('click', () => {
      c.precio.value = b.dataset.nivel;
      avisar('Precio puesto: ' + euros(Number(b.dataset.nivel)));
    }));
  }
  [c.gramos, c.horas, c.tanda].forEach(campo => campo.addEventListener('input', pintarCalculo));

  const previa = document.getElementById('foto-previa');
  function pintarFoto() {
    previa.innerHTML = foto
      ? `<img src="${foto}" alt="Foto de la pieza"><button type="button" class="boton-enlace" id="quitar-foto">Quitar foto</button>`
      : '';
    const quitar = document.getElementById('quitar-foto');
    if (quitar) quitar.addEventListener('click', () => { foto = null; c.foto.value = ''; pintarFoto(); });
  }
  c.foto.addEventListener('change', async () => {
    const archivo = c.foto.files[0];
    if (!archivo) return;
    try {
      foto = await reducirFoto(archivo);
      pintarFoto();
    } catch (e) {
      avisar('No se pudo leer esa foto');
    }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const valores = limpiarPieza({
      id: pz ? pz.id : nuevoId(),
      nombre: c.nombre.value,
      descripcion: c.descripcion.value.trim(),
      material: c.material.value,
      precio: c.precio.value,
      horas: c.horas.value,
      gramos: c.gramos.value,
      tanda: c.tanda.value,
      foto,
      archivos: c.archivos.value.split('\n').map(s => s.trim())
    });
    if (nueva) datosP.catalogo.push(valores);
    else Object.assign(pz, valores);
    if (!guardarPedidos()) return;
    dlgPed.close();
    avisar(nueva ? 'Pieza añadida' : 'Pieza guardada');
    mostrar();
  });

  pintarCalculo();
  pintarFoto();
  dlgPed.showModal();
}

function formCostes() {
  const campos = [
    ['filamento_marca', 'Filamento', 'text'], ['filamento_eur_kg', 'Precio del rollo (€/kg)'],
    ['consumo_w', 'Consumo de la impresora (W)'], ['luz_eur_kwh', 'Luz (€/kWh)'],
    ['desgaste_eur_hora', 'Desgaste impresora (€/h)'], ['margen_fallos', 'Margen por fallos (%)'],
    ['mano_obra_eur_hora', 'Tu trabajo (€/h)'], ['minutos_trabajo', 'Minutos de trabajo por pieza'],
    ['embalaje_eur', 'Embalaje (€)'], ['precio_minimo', 'Precio mínimo (€)'],
    ['mult_competitivo', 'Competitivo (× coste)'], ['mult_recomendado', 'Recomendado (× coste)'],
    ['mult_premium', 'Premium (× coste)'], ['boquilla', 'Boquilla (°C)'], ['cama', 'Cama (°C)']
  ];
  dlgPed.innerHTML = `
    <form id="form-costes">
      <h2>⚙ Costes para calcular precios</h2>
      <p class="ayuda">El precio del rollo también se usa para calcular lo que te cuesta el filamento de cada pedido.</p>
      <div class="dos-columnas">
        ${campos.map(([clave, texto, tipo]) => `
          <label>${texto}<input name="${clave}" type="${tipo || 'number'}" ${tipo ? '' : 'min="0" step="any" inputmode="decimal"'}></label>`).join('')}
      </div>
      <div class="botones derecha">
        <button type="button" class="btn secundario" id="costes-defecto">Valores por defecto</button>
        <button type="button" class="btn secundario" data-cerrar>Cancelar</button>
        <button type="submit" class="btn">Guardar</button>
      </div>
    </form>`;
  const form = document.getElementById('form-costes');
  const rellenar = valores => campos.forEach(([clave]) => { form.elements[clave].value = valores[clave]; });
  rellenar(datosP.costes);
  document.getElementById('costes-defecto').addEventListener('click', () => rellenar(COSTES_DEF));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const nuevos = {};
    campos.forEach(([clave]) => { nuevos[clave] = form.elements[clave].value; });
    datosP.costes = limpiarCostes(nuevos);
    if (!guardarPedidos()) return;
    dlgPed.close();
    avisar('Costes guardados');
    mostrar();
  });
  dlgPed.showModal();
}


/* ---------------------------------------------------------
   6. VISTA: GANANCIAS
   - "Cobrado" cuenta cada pedido en el mes en que lo marcaste como cobrado.
   - "Filamento" cuenta los gramos en el mes en que terminaste el pedido.
   - "Ganancia" = lo cobrado − lo que costó el filamento de esos pedidos.
   --------------------------------------------------------- */
function resumenPorMeses() {
  const meses = {}; // { "2026-12": { cobrado, pedidos, costeFilamento, gramos } }
  const mes = clave => (meses[clave] ??= { cobrado: 0, pedidos: 0, costeFilamento: 0, gramos: 0 });

  for (const p of datosP.pedidos) {
    if (p.pagado && p.cobradoEn) {
      const m = mes(p.cobradoEn.slice(0, 7));
      m.cobrado += p.precio;
      m.pedidos++;
      m.costeFilamento += costeFilamentoPedido(p);
    }
    if (p.terminadoEn) mes(p.terminadoEn.slice(0, 7)).gramos += p.gramos;
  }
  // Del mes más nuevo al más antiguo
  return Object.entries(meses).sort((a, b) => b[0].localeCompare(a[0]));
}

function mostrarGanancias() {
  document.title = 'Ganancias · Mis Bobinas';
  const pedidos = datosP.pedidos;
  const cobrados = pedidos.filter(p => p.pagado);
  const totalCobrado = cobrados.reduce((s, p) => s + p.precio, 0);
  const totalFilamento = cobrados.reduce((s, p) => s + costeFilamentoPedido(p), 0);
  const porCobrar = pedidos.filter(p => !p.pagado).reduce((s, p) => s + p.precio, 0);
  const gramosTotales = pedidos.filter(p => p.terminadoEn).reduce((s, p) => s + p.gramos, 0);
  const sinGramos = pedidos.filter(p => p.terminadoEn && !p.gramos).length;

  const meses = resumenPorMeses();
  const maximo = Math.max(1, ...meses.map(([, m]) => m.cobrado));
  const filas = meses.map(([clave, m]) => `
    <tr>
      <td>${nombreMes(clave)}</td>
      <td class="num">${m.pedidos}</td>
      <td class="num">${euros(m.cobrado)}
        <div class="barrita"><div style="width:${(m.cobrado / maximo) * 100}%"></div></div></td>
      <td class="num">${kilos(m.gramos)}</td>
      <td class="num"><b>${euros(m.cobrado - m.costeFilamento)}</b></td>
    </tr>`).join('');

  app.innerHTML = `
    <div class="barra-acciones"><h1>Ganancias</h1></div>

    <div class="resumen">
      ${stat(euros(totalCobrado), 'Cobrado en total', 'dinero')}
      ${stat(euros(totalCobrado - totalFilamento), 'Ganancia (− filamento)')}
      ${stat(euros(porCobrar), 'Por cobrar')}
      ${stat(kilos(gramosTotales), 'Filamento gastado')}
    </div>

    <section class="caja">
      <h2>Mes a mes</h2>
      ${filas ? `
        <div class="tabla-scroll"><table class="tabla-meses">
          <thead><tr><th>Mes</th><th class="num">Ped.</th><th class="num">Cobrado</th><th class="num">Filamento</th><th class="num">Ganancia</th></tr></thead>
          <tbody>${filas}</tbody>
        </table></div>`
        : '<p class="ayuda">Aún no has terminado ni cobrado ningún pedido.</p>'}
      <p class="ayuda">
        <b>Cobrado</b>: pedidos del mes en que los marcaste como cobrados.
        <b>Filamento</b>: gramos de los pedidos terminados ese mes.
        <b>Ganancia</b>: lo cobrado menos el filamento, con el precio real de la bobina del pedido
        (o ${euros(datosP.costes.filamento_eur_kg)}/kg si no tiene bobina). Sin contar luz ni desgaste.
      </p>
      ${sinGramos ? `<p class="alerta">Hay ${sinGramos} pedido(s) terminados sin gramos apuntados.
        Edítalos y pon el filamento para que las cuentas salgan bien.</p>` : ''}
    </section>

    ${cajaCopiaSeguridad()}
  `;
  conectarCopiaSeguridad();
}


/* ---------------------------------------------------------
   7. IMPORTAR DESDE LA APP "PEDIDOS 3D" DE CLAUDE
   Esa app guardaba los datos de otra forma; aquí los
   convertimos a nuestro formato.
   --------------------------------------------------------- */
function desdeAppPedidos3D(d) {
  // Aquella app guardaba las fechas en milisegundos
  const msAFecha = ms => {
    const n = Number(ms);
    if (!n) return null;
    const f = new Date(n);
    f.setMinutes(f.getMinutes() - f.getTimezoneOffset());
    return f.toISOString().slice(0, 10);
  };

  const catalogo = (Array.isArray(d.catalogo) ? d.catalogo : []).map(x => limpiarPieza({
    ...x,
    archivos: Array.isArray(x.archivos) ? x.archivos.map(a => a && a.nombre) : []
  }));
  const pieza = id => catalogo.find(x => x.id === id);

  const pedidos = (Array.isArray(d.pedidos) ? d.pedidos : []).map(o => {
    const lineas = [];
    (Array.isArray(o.items) ? o.items : []).forEach(i => {
      const pz = pieza(i.id);
      lineas.push({ piezaId: i.id, nombre: i.nombre, cantidad: i.cantidad,
                    precio: i.precio ?? (pz && pz.precio), gramos: pz && pz.gramos });
    });
    if (o.piezaId || o.pieza) {
      const pz = pieza(o.piezaId);
      lineas.push({ piezaId: o.piezaId, nombre: o.pieza, cantidad: o.cantidad,
                    precio: pz && pz.precio, gramos: pz && pz.gramos });
    }
    const total = o.precio == null ? sumaLineas(lineas.map(limpiarLinea), 'precio') : aNumero(o.precio);
    if (o.extra) {
      // A la pieza "a medida" le damos el precio que falta para llegar al total
      const resto = Math.max(0, total - sumaLineas(lineas.map(limpiarLinea), 'precio'));
      const cantidad = Math.max(1, Math.round(aNumero(o.extraCant)) || 1);
      lineas.push({ piezaId: null, nombre: o.extra, cantidad, precio: resto / cantidad, gramos: 0 });
    }
    const fechaCambio = msAFecha(o.actualizado) || msAFecha(o.creado);
    const limpias = lineas.map(limpiarLinea);
    return limpiarPedido({
      ...o,
      lineas: limpias,
      precio: total,
      gramos: sumaLineas(limpias, 'gramos'),
      creado: msAFecha(o.creado),
      terminadoEn: estaTerminado(o.estado) ? fechaCambio : null,
      cobradoEn: o.pagado ? fechaCambio : null
    });
  });

  return { version: 1, pedidos, catalogo, costes: limpiarCostes(d.costes) };
}
