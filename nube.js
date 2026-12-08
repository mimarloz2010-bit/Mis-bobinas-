/* =========================================================
   MIS BOBINAS — nube.js
   Sincroniza tus datos con Supabase (plan gratis) para tenerlos
   iguales en el PC y en el móvil.

   Idea sencilla:
   - En Supabase hay una tabla "datos_app" con UNA fila por usuario.
     Esa fila guarda todas tus bobinas y todos tus pedidos (en JSON).
   - Cada vez que cambias algo, a los 2 segundos subimos todo.
   - Cada vez que abres la app (o vuelves a ella), miramos si la nube
     tiene algo más nuevo y, si es así, lo bajamos.
   - Si hay cambios en los dos sitios a la vez, te preguntamos.

   Para saber "qué es más nuevo" guardamos en localStorage:
     visto      -> la fecha de la última versión de la nube que conocemos
     pendientes -> true si hay cambios aquí que aún no se han subido

   Usa cosas de los otros archivos: datos, datosP, guardarDatos(),
   guardarPedidos(), limpiarDatos(), limpiarPedidos(), mostrar(), avisar(), esc().
   ========================================================= */
'use strict';

const CLAVE_NUBE = 'mis-bobinas-nube';
const TABLA = 'datos_app';

let nube = null;          // el "cliente" de Supabase (null si no está configurado)
let usuario = null;       // quién ha iniciado sesión (null si nadie)
let estadoNube = 'apagada';
let ultimoErrorNube = '';
let trabajandoNube = false;   // ¿hay una sincronización en marcha?
let repetirNube = false;      // ¿ha llegado otro cambio mientras sincronizábamos?
let aplicandoNube = false;    // true mientras guardamos lo que viene de la nube
let contadorCambios = 0;      // sube con cada cambio local
let temporizadorNube = null;

const ESTADOS_NUBE = {
  apagada: 'Sincronización sin configurar',
  'sin-sesion': 'Sin iniciar sesión',
  pendiente: 'Hay cambios por subir',
  sincronizando: 'Sincronizando…',
  ok: 'Todo sincronizado',
  'sin-internet': 'Sin internet: se subirá cuando vuelva',
  error: 'Error al sincronizar'
};


/* ---------- 1. Configuración ---------- */

// La clave secreta NUNCA debe estar en una web pública. Si alguien la pone
// por error, nos negamos a usarla.
function esClaveSecreta(clave) {
  if (clave.startsWith('sb_secret_')) return true;
  try {
    const parte = clave.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(parte)).role === 'service_role';
  } catch (e) {
    return false;
  }
}

function nubeConfigurada() {
  if (typeof SUPABASE_URL !== 'string' || !SUPABASE_URL || !SUPABASE_KEY) return false;
  if (esClaveSecreta(SUPABASE_KEY)) {
    console.error('⛔ config.js tiene la clave SECRETA de Supabase. Pon la "publishable" y borra la secreta de GitHub.');
    return false;
  }
  return !!(window.supabase && window.supabase.createClient);
}


/* ---------- 2. Lo que recordamos en este aparato ---------- */
function leerNube() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_NUBE)) || { visto: null, pendientes: false };
  } catch (e) {
    return { visto: null, pendientes: false };
  }
}

function escribirNube(estado) {
  try {
    localStorage.setItem(CLAVE_NUBE, JSON.stringify(estado));
  } catch (e) {
    console.error('No se pudo guardar el estado de la nube:', e);
  }
}

// Postgres devuelve "…+00:00" y JavaScript "…Z": comparamos como fechas
function mismoMomento(a, b) {
  return !!a && !!b && new Date(a).getTime() === new Date(b).getTime();
}

const hayDatosLocales = () =>
  datos.bobinas.length > 0 || datosP.pedidos.length > 0 || datosP.catalogo.length > 0;


/* ---------- 3. Avisar de cambios (lo llaman guardarDatos y guardarPedidos) ---------- */
function marcarCambio() {
  if (aplicandoNube) return; // lo que viene de la nube no hay que volver a subirlo
  contadorCambios++;
  const estado = leerNube();
  estado.pendientes = true;
  escribirNube(estado);
  if (!nube || !usuario) return;
  ponerEstadoNube('pendiente');
  // Esperamos 2 segundos: si haces varios cambios seguidos, se sube una sola vez
  clearTimeout(temporizadorNube);
  temporizadorNube = setTimeout(sincronizar, 2000);
}


/* ---------- 4. Sincronizar ---------- */
async function sincronizar() {
  if (!nube || !usuario) return;
  if (trabajandoNube) { repetirNube = true; return; }

  // Si tienes un formulario abierto, esperamos (para no cambiarte los datos debajo)
  if (document.querySelector('dialog[open]:not(#dlg-nube)')) {
    clearTimeout(temporizadorNube);
    temporizadorNube = setTimeout(sincronizar, 5000);
    return;
  }
  if (!navigator.onLine) { ponerEstadoNube('sin-internet'); return; }

  trabajandoNube = true;
  ponerEstadoNube('sincronizando');
  try {
    // Primero solo pedimos la FECHA (así no descargamos las fotos cada vez)
    const { data: fila, error } = await nube.from(TABLA)
      .select('actualizado').eq('user_id', usuario.id).maybeSingle();
    if (error) throw error;

    const local = leerNube();
    const cambioEnNube = !!fila && !mismoMomento(fila.actualizado, local.visto);
    const cambioAqui = local.pendientes || (!local.visto && hayDatosLocales());

    if (!fila) {
      // Primera vez: la nube está vacía. Solo subimos si aquí HAY datos
      // (un aparato vacío no debe "estrenar" la nube con nada).
      if (hayDatosLocales()) await subirANube();
    } else if (cambioEnNube && cambioAqui) {  // cambios en los dos sitios
      const usarNube = confirm(
        'Hay cambios en este aparato Y en la nube (de otro aparato).\n\n' +
        'Aceptar → quedarte con los de la NUBE (se pierden los de aquí).\n' +
        'Cancelar → quedarte con los de ESTE aparato (se pierden los de la nube).\n\n' +
        'Si dudas, pulsa Cancelar en el otro aparato antes, o exporta una copia.');
      if (usarNube) await bajarDeNube();
      else await subirANube();
    } else if (cambioEnNube) {
      await bajarDeNube();
    } else if (cambioAqui) {
      await subirANube();
    }
    ultimoErrorNube = '';
    ponerEstadoNube(leerNube().pendientes ? 'pendiente' : 'ok');
  } catch (error) {
    console.error('Error al sincronizar:', error);
    ultimoErrorNube = error.message || String(error);
    ponerEstadoNube('error');
  } finally {
    trabajandoNube = false;
    if (repetirNube) { repetirNube = false; sincronizar(); }
  }
}

async function subirANube() {
  const antes = contadorCambios;
  const ahora = new Date().toISOString();
  // upsert = "inserta la fila, o si ya existe, cámbiala"
  const { error } = await nube.from(TABLA).upsert({
    user_id: usuario.id,
    bobinas: datos,
    pedidos: datosP,
    actualizado: ahora
  });
  if (error) throw error;
  // Si has cambiado algo MIENTRAS se subía, sigue habiendo cambios pendientes
  const quedan = contadorCambios !== antes;
  escribirNube({ visto: ahora, pendientes: quedan, ultima: ahora });
  if (quedan) repetirNube = true;
}

async function bajarDeNube() {
  const { data: fila, error } = await nube.from(TABLA)
    .select('bobinas, pedidos, actualizado').eq('user_id', usuario.id).single();
  if (error) throw error;

  // Las mismas funciones de "limpiar" que usamos al importar un archivo
  const nuevasBobinas = limpiarDatos(fila.bobinas);
  const nuevosPedidos = limpiarPedidos(fila.pedidos);

  aplicandoNube = true;
  try {
    datos = nuevasBobinas;
    datosP = nuevosPedidos;
    guardarDatos();
    guardarPedidos();
  } finally {
    aplicandoNube = false;
  }
  escribirNube({ visto: fila.actualizado, pendientes: false, ultima: new Date().toISOString() });
  mostrar();
  avisar('☁ Datos actualizados desde la nube');
}


/* ---------- 5. El botón ☁ de arriba y su ventana ---------- */
const dlgNube = document.getElementById('dlg-nube');

function ponerEstadoNube(estado) {
  estadoNube = estado;
  const boton = document.getElementById('btn-nube');
  boton.dataset.estado = estado;
  boton.title = ESTADOS_NUBE[estado];
  boton.setAttribute('aria-label', 'Sincronización: ' + ESTADOS_NUBE[estado]);
  if (dlgNube.open) pintarVentanaNube(); // si la ventana está abierta, la actualizamos
}

function pintarVentanaNube() {
  let contenido;

  if (!nube) {
    contenido = `
      <p>Para tener los <b>mismos datos en el PC y en el móvil</b>, la app se puede conectar
      a <b>Supabase</b> (gratis).</p>
      <p class="ayuda">Todavía no está configurado: hay que rellenar <code>config.js</code>.
      Los pasos están en el README.</p>`;
  } else if (!usuario) {
    contenido = `
      <p>Inicia sesión con el usuario que creaste en Supabase. Hazlo en cada aparato
      (PC y móvil) y los datos se mantendrán iguales.</p>
      <form id="form-entrar">
        <label>Email <input name="email" type="email" required autocomplete="username"></label>
        <label>Contraseña <input name="clave" type="password" required autocomplete="current-password"></label>
        <p class="mal" id="error-entrar"></p>
        <div class="botones derecha">
          <button type="button" class="btn secundario" data-cerrar-nube>Cerrar</button>
          <button type="submit" class="btn">Entrar</button>
        </div>
      </form>`;
  } else {
    const info = leerNube();
    contenido = `
      <p>Conectado como <b>${esc(usuario.email || '')}</b></p>
      <p class="estado-nube" data-estado="${estadoNube}">${ESTADOS_NUBE[estadoNube]}</p>
      ${info.ultima ? `<p class="ayuda">Última sincronización: ${fecha(info.ultima)}</p>` : ''}
      ${estadoNube === 'error' ? `<p class="alerta">${esc(ultimoErrorNube)}</p>` : ''}
      <div class="botones">
        <button type="button" class="btn" id="btn-sincronizar">↻ Sincronizar ahora</button>
        <button type="button" class="btn secundario" id="btn-salir">Cerrar sesión</button>
        <button type="button" class="btn secundario" data-cerrar-nube>Cerrar</button>
      </div>`;
  }

  dlgNube.innerHTML = `<h2>☁ Sincronizar PC y móvil</h2>${contenido}
    ${!nube ? '<div class="botones derecha"><button type="button" class="btn" data-cerrar-nube>Vale</button></div>' : ''}`;

  dlgNube.querySelectorAll('[data-cerrar-nube]').forEach(b => b.addEventListener('click', () => dlgNube.close()));

  const formEntrar = document.getElementById('form-entrar');
  if (formEntrar) formEntrar.addEventListener('submit', entrar);
  const botonSync = document.getElementById('btn-sincronizar');
  if (botonSync) botonSync.addEventListener('click', sincronizar);
  const botonSalir = document.getElementById('btn-salir');
  if (botonSalir) botonSalir.addEventListener('click', salir);
}

function abrirNube() {
  pintarVentanaNube();
  dlgNube.showModal();
}

async function entrar(evento) {
  evento.preventDefault();
  const form = evento.target;
  const zonaError = document.getElementById('error-entrar');
  zonaError.textContent = 'Entrando…';
  const { data, error } = await nube.auth.signInWithPassword({
    email: form.elements.email.value.trim(),
    password: form.elements.clave.value
  });
  if (error) {
    zonaError.textContent = error.message === 'Invalid login credentials'
      ? 'Email o contraseña incorrectos.'
      : 'No se pudo entrar: ' + error.message;
    return;
  }
  usuario = data.user;
  ponerEstadoNube('sincronizando');
  pintarVentanaNube();
  sincronizar();
}

async function salir() {
  if (!confirm('¿Cerrar sesión? Tus datos se quedan en este aparato, pero dejarán de sincronizarse.')) return;
  await nube.auth.signOut();
  usuario = null;
  // Al volver a entrar, comprobaremos otra vez qué es más nuevo
  escribirNube({ visto: null, pendientes: true });
  ponerEstadoNube('sin-sesion');
}


/* ---------- 6. Arranque (lo llama app.js al final) ---------- */
async function iniciarNube() {
  document.getElementById('btn-nube').addEventListener('click', abrirNube);

  if (!nubeConfigurada()) {
    ponerEstadoNube('apagada');
    return;
  }

  nube = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  try {
    // Supabase recuerda la sesión en el navegador: no hay que entrar cada vez
    const { data } = await nube.auth.getSession();
    usuario = data.session ? data.session.user : null;
  } catch (e) {
    console.error('No se pudo leer la sesión:', e);
  }
  nube.auth.onAuthStateChange((evento, sesion) => {
    usuario = sesion ? sesion.user : null;
    if (!usuario) ponerEstadoNube('sin-sesion');
  });

  ponerEstadoNube(usuario ? 'ok' : 'sin-sesion');
  if (usuario) sincronizar();

  // Al volver a la app (por ejemplo, al abrirla en el móvil) miramos si hay novedades
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sincronizar();
  });
  // Al recuperar internet, subimos lo pendiente
  window.addEventListener('online', sincronizar);
}
