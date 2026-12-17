// Web «Mis correcciones»: marco (menú lateral, buscador), navegación y sesión.
// Lee de Supabase con la sesión del profesor; no necesita que el PC con Inventor esté encendido.
'use strict';
let YO = { nombre: 'profesor', correo: '' };

/* ---------------- Tema ---------------- */
const temaOscuro = () => document.documentElement.dataset.tema === 'oscuro';
function ponerTema(oscuro) {
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : '';
  try { localStorage.setItem('pi_tema', oscuro ? 'oscuro' : 'claro'); } catch { /* sin almacenamiento */ }
  $('#b-tema').setAttribute('aria-checked', oscuro);
  $('#b-tema').innerHTML = ico(oscuro ? 'sol' : 'luna');
  $('meta[name=theme-color]').content = oscuro ? '#0A0C11' : '#ECEDEF';
}

/* ---------------- Menú lateral ---------------- */
// Un solo menú, siempre igual: lo que hay en cada pantalla se ve dentro de ella, no en barras alrededor
const LATERAL = [['inicio', 'Inicio', 'inicio'], ['clases', 'Clases', 'birrete'], ['proyectos', 'Proyectos', 'capas'], ['correcciones', 'Correcciones', 'ok'], '-', ['ajustes', 'Ajustes', 'ajustes']];
const seccionDe = pagina => ({ alumno: 'proyectos', explorador: 'proyectos', analisis: 'ajustes', trabajos: 'ajustes', pc: 'ajustes', recursos: 'proyectos' })[pagina] || pagina;

function pintarMenus(pagina) {
  const aqui = seccionDe(pagina);
  $('#secciones').innerHTML = LATERAL.map(x => x === '-' ? '<hr>' : `<a href="#${x[0]}"${x[0] === aqui ? ' aria-current="page"' : ''}>${ico(x[2])}<span>${x[1]}</span></a>`).join('');
}
function cerrarCajon() { $('#app').classList.remove('cajon'); $('#b-menu').setAttribute('aria-expanded', 'false'); }

// El PC con Inventor, abajo del menú: encendido o apagado, y si hay algo nuevo en sus trabajos
let _pcSinLatido = 0;
async function pintarEstadoPC() {
  const pc = await estadoPC();
  const caja = $('#estado-pc');
  // Si hay una corrección en curso, el PC está claramente encendido (aunque esté tan ocupado que tarde en avisar).
  // Y un solo repaso en que parezca apagado no basta para decirlo: tiene que pasar 3 veces seguidas (sin parpadeos).
  const trabajando = _ultimosActivos.some(t => t.estado === 'en_curso');
  if (trabajando) pc.vivo = true;
  if (pc.vivo) _pcSinLatido = 0;
  else if (++_pcSinLatido < 3 && caja.classList.contains('vivo')) return;
  caja.classList.toggle('vivo', pc.vivo);
  $('small', caja).textContent = pc.vivo ? 'Encendido' : pc.ultimo ? 'Apagado · ' + cuando(pc.ultimo) : 'Sin conectar';
  // encendido: sus trabajos; apagado o sin conectar: la página para descargar el programa
  caja.setAttribute('href', pc.vivo ? '#trabajos' : '#pc');
  caja.setAttribute('aria-label', `PC con Inventor: ${pc.vivo ? 'encendido. Ver sus trabajos' : 'apagado. Descargar el programa'}`);
}

/* ---------------- Navegación ---------------- */
let turno = 0;
const ruta = () => {
  const [pagina, ...resto] = location.hash.slice(1).split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  return { pagina: Object.hasOwn(VISTAS, pagina) ? pagina : 'inicio', resto };
};

// Botón «Volver»: recuerda por dónde has ido dentro de la app. Cambiar de pestaña dentro de la misma página
// (piezas, corrección, historial de un alumno) no cuenta como un sitio nuevo, para que «Volver» salga de verdad.
const PRINCIPALES = ['inicio', 'clases', 'proyectos', 'correcciones', 'aprendizajes', 'ajustes'];
const sitioDe = hash => hash.replace(/^#/, '').split('/').slice(0, 2).join('/');
const recorrido = [];
function apuntarRecorrido() {
  const ahora = location.hash || '#inicio';
  if (recorrido.length > 1 && recorrido[recorrido.length - 2] === ahora) recorrido.pop();   // ha vuelto atrás
  else if (recorrido.length && sitioDe(recorrido[recorrido.length - 1]) === sitioDe(ahora)) recorrido[recorrido.length - 1] = ahora;
  else recorrido.push(ahora);
  if (recorrido.length > 50) recorrido.shift();
}
function botonVolver(pagina, resto, v) {
  if (PRINCIPALES.includes(pagina) && !resto.filter(Boolean).length) return;   // en las secciones del menú no hace falta
  const anterior = recorrido.length > 1 ? recorrido[recorrido.length - 2] : null;
  // sin recorrido (entraste por un enlace): sube un nivel, a la última miga o a su sección del menú
  const migaArriba = $$('.migas a', v).pop()?.getAttribute('href');
  const destino = anterior || migaArriba || '#' + seccionDe(pagina);
  const b = h(`<button type="button" class="b chico volver">${ico('izquierda', 'p')}Volver</button>`);
  b.onclick = () => { location.hash = destino; };
  const fila = h('<div class="fila-volver"></div>');
  const migas = $('.migas', v);
  if (migas) { migas.before(fila); fila.append(b, migas); } else { v.prepend(fila); fila.append(b); }
}

async function pintar(enSitio = false) {
  const { pagina, resto } = ruta();
  const v = $('#vista'), mio = ++turno;
  const arriba = v.scrollTop;
  if (!enSitio) {
    cerrarMenu();
    cerrarCajon();
    pintarMenus(pagina);
    v.replaceChildren(h('<div class="cargando" role="status"><span class="sr">Cargando…</span><i></i><i></i><i></i></div>'));
    v.scrollTop = 0;
  }
  try {
    const nodos = await VISTAS[pagina](resto);
    if (mio !== turno) return;
    // Repintado «en el sitio» (avisos en directo, cada 30 s): si lo nuevo es idéntico a lo que ya se ve, no se toca nada.
    // Así no parpadea, no se reinician las animaciones ni se pierde lo que se estaba haciendo.
    const firma = pagina + '/' + resto.join('/') + '\u0002' + nodos.map(n => n.outerHTML ?? String(n.textContent ?? n)).join('\u0001');
    if (enSitio && v._firma === firma && v.dataset.pagina === pagina) return;
    // «Trabajos» cambia cada pocos segundos mientras se corrige: se actualiza lo que cambia sin rehacer lo demás
    if (enSitio && pagina === 'trabajos' && v.dataset.pagina === pagina) {
      const actuales = [...v.children].filter(x => !x.classList.contains('fila-volver'));
      if (actuales.length === nodos.length && nodos.every((n, i) => fusionar(actuales[i], n))) { v._firma = firma; return; }
    }
    v._firma = firma;
    v.replaceChildren(...nodos);
    botonVolver(pagina, resto, v);
    v.dataset.pagina = pagina;
    if (enSitio) v.scrollTop = arriba;
    const h1 = $('h1', v)?.textContent;
    document.title = `${h1 && pagina !== 'inicio' ? h1 + ' · ' : ''}Profesor Inventor`;
  } catch (e) {
    // sin sesion la base de datos responde 'permission denied': en vez de ese error, a la pantalla de entrar
    if (await sesionCerrada()) return sinSesion();
    if (mio === turno && !enSitio) v.replaceChildren(h(`<p class="alerta" role="alert">${ico('aviso')}<span>No se ha podido cargar: ${esc(e.message)}. Recarga la página para volver a intentarlo.</span></p>`));
  }
}

/* ---------------- Buscador general (Ctrl+K) ---------------- */
function abrirBuscador() {
  const d = $('#d-buscar');
  if (d.open) return;
  d.innerHTML = `<div class="dialogo"><label class="buscar">${ico('buscar')}<span class="sr">Buscar clases, proyectos, alumnos o piezas</span><input type="search" placeholder="Clase, proyecto, código de alumno o pieza…" autocomplete="off" spellcheck="false"></label><div class="resultados" role="listbox"></div></div>`;
  const entrada = $('input', d), zona = $('.resultados', d);
  let n = 0, espera, elegido = 0;
  const marcar = i => {
    const l = $$('a', zona);
    elegido = (i + l.length) % (l.length || 1);
    l.forEach((a, k) => { a.classList.toggle('elegido', k === elegido); a.setAttribute('aria-selected', k === elegido); });
    l[elegido]?.scrollIntoView({ block: 'nearest' });
  };
  async function buscar() {
    const mio = ++n, q = entrada.value.trim().toLowerCase();
    const B = await base();
    const tiene = s => String(s || '').toLowerCase().includes(q);
    const grupos = [
      ['Alumnos', B.trabajos.filter(t => tiene(t.codigo) || tiene(t.quien) || (q && tiene(t.nombre_archivo))).map(t => ({ href: `#alumno/${t.id}/piezas`, i: 'usuario', t: t.quien, s: `${t.clase} · ${t.proyecto?.nombre || ''}` }))],
      ['Proyectos', B.proyectos.filter(p => tiene(p.nombre) || (q && tiene(p.se_reconoce_por))).map(p => ({ href: '#proyectos/' + p.id, i: 'capas', t: p.nombre, s: p.se_reconoce_por }))],
      ['Clases', B.grupos.filter(g => tiene(g.nombre)).map(g => ({ href: '#clases/' + g.id, i: 'birrete', t: g.nombre, s: g.curso }))]
    ];
    if (q.length >= 2) {
      const piezas = await pedir(db.from('analisis_piezas').select('archivo, analisis(entrega_id)').ilike('archivo', `%${q.replace(/[%_\\]/g, '\\$&')}%`).limit(15));
      grupos.push(['Piezas', piezas.map(p => ({ p, e: B.E.get(p.analisis?.entrega_id) })).filter(x => x.e).map(({ p, e }) => {
        const nombre = String(p.archivo).split(/[\\/]/).pop();
        return { href: `#alumno/${e.id}/correccion/${encodeURIComponent(nombre)}`, i: dibujoPieza(nombre), t: nombre, s: `${e.quien} · ${e.proyecto?.nombre || ''}` };
      })]);
    }
    if (mio !== n) return;
    zona.innerHTML = grupos.filter(g => g[1].length).map(([t, l]) => `<h4>${t}</h4>${l.slice(0, 8).map(r => `<a role="option" href="${esc(r.href)}">${ico(r.i)}<span>${esc(r.t)} <small>${esc(r.s || '')}</small></span></a>`).join('')}`).join('')
      || '<p class="vacio centro">No hay nada con ese nombre.</p>';
    marcar(0);
  }
  const fallo = e => { zona.innerHTML = `<p class="vacio centro">No se ha podido buscar: ${esc(e.message)}</p>`; };
  entrada.oninput = () => { clearTimeout(espera); espera = setTimeout(() => buscar().catch(fallo), 220); };
  entrada.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); marcar(elegido + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); $$('a', zona)[elegido]?.click(); }
  };
  zona.onclick = e => { if (e.target.closest('a')) d.close(); };
  d.showModal();
  entrada.focus();
  buscar().catch(fallo);
}

/* ---------------- Avisos, cuenta y «Corregir nuevo alumno» ---------------- */
function dialogo(nombre, ...cuerpo) {
  const d = $('#d-aviso');
  d.setAttribute('aria-label', nombre);
  d.innerHTML = `<div class="dialogo"><div class="dialogo-cab"><h2>${esc(nombre)}</h2><button type="button" class="b solo chico plano" aria-label="Cerrar">${ico('mal')}</button></div></div>`;
  $('button', d).onclick = () => d.close();
  $('.dialogo', d).append(...cuerpo);
  d.showModal();
}
// El botón de Inicio: se elige el proyecto y se sube la entrega (la analiza el PC con Inventor).
// En la web que abre el propio PC también se puede elegir una carpeta de ese ordenador, sin subirla.
async function corregirEntrega() {
  let B;
  try { B = await base(); } catch (e) { return fallo('Corregir una entrega', e); }
  // Primero la clase y luego su proyecto: un proyecto solo se ve dentro de su clase
  const clases = [...B.grupos.map(g => ({ id: g.id, nombre: g.nombre })), ...(B.proyectos.some(p => !p.grupo) ? [{ id: 'sin', nombre: 'Sin clase' }] : [])]
    .filter(c => B.proyectos.some(p => (p.grupo?.id || 'sin') === c.id));
  const f = h(`<form class="renombrar">
    ${clases.length
      ? `<label>Clase<select name="clase">${clases.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select></label>
         <label>Proyecto<select name="proyecto"></select></label>`
      : '<p>Primero crea una clase y, dentro de ella, su primer proyecto (ahí se sube el plano una sola vez; el modelo de referencia y la rúbrica son opcionales).</p>'}
    <div class="herramientas"><button type="submit" class="b p">${clases.length ? 'Seguir' : 'Crear una clase'}</button>
    ${PC ? '<a class="b" href="/#corregir">Elegir una carpeta de este ordenador</a>' : ''}</div></form>`);
  const llenarProyectos = () => {
    if (!f.elements.clase) return;
    f.elements.proyecto.innerHTML = B.proyectos.filter(p => (p.grupo?.id || 'sin') === f.elements.clase.value).map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('');
  };
  if (f.elements.clase) { f.elements.clase.onchange = llenarProyectos; llenarProyectos(); }
  f.onsubmit = ev => {
    ev.preventDefault();
    const p = B.P.get(f.elements.proyecto?.value);
    $('#d-aviso').close();
    if (p) subirEntrega(p); else nuevaClase();
  };
  dialogo('Corregir una entrega', f);
}

// El punto del PC se apaga al mirar sus trabajos
async function revisarAvisos() {
  try {
    const l = await pedir(db.from('trabajos').select('creado').order('creado', { ascending: false }).limit(1));
    if (l[0] && ruta().pagina === 'trabajos') guardado.poner('pi_visto', l[0].creado);
    $('#punto').hidden = !l[0] || guardado.leer('pi_visto', '') >= l[0].creado;
  } catch { /* se reintenta en el siguiente repaso */ }
  pintarEstadoPC().catch(() => {});
}

/* ---------------- Sesión ---------------- */
async function cerrarSesion() { await db.auth.signOut({ scope: 'local' }); // 'local': salir aqui no desconecta el PC ni otros navegadores
  location.hash = ''; location.reload(); }

function sinSesion() { location.hash = ''; location.reload(); }
// ¿La sesión se ha cerrado DE VERDAD? Un corte de internet momentáneo (por ejemplo mientras el PC sube archivos y llena la conexión)
// también hace que getSession() no devuelva nada al intentar renovarla, pero la sesión sigue guardada. Recargar la página por eso
// era lo que se veía como «se apaga y vuelve enseguida». Solo se da por cerrada si ya no queda rastro de ella en este navegador.
function hayRastroDeSesion() { try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch { return false; } }
async function sesionCerrada() {
  try { if ((await db.auth.getSession()).data.session) return false; } catch { /* sin red: se mira el rastro */ }
  return !hayRastroDeSesion();
}
// si la sesion se cierra o caduca con la web abierta
db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && !$('#app').hidden) sesionCerrada().then(c => { if (c) sinSesion(); }); });

const enMarcha = () => {
  const { pagina } = ruta();
  if (document.hidden || menuAbierto || $('dialog[open]')) return false;
  if (pagina === 'trabajos') return true;
  // en el inicio no se repinta mientras se está buscando algo
  return pagina === 'inicio' && !buscaInicio && !/^(INPUT|SELECT)$/.test(document.activeElement?.tagName);
};

async function empezar(sesion) {
  // Cuentas nuevas: hasta que quien mantiene la web la apruebe, no se puede usar (si el servidor aún no tiene
  // la aprobación de cuentas, la función no existe y se sigue como siempre)
  const { data: aprobada, error: eAprob } = await db.rpc('autorizada').then(r => r, () => ({}));
  if (!eAprob && aprobada === false) {
    $('#entrar').hidden = false;
    modoEntrar('entrar');
    const { data: estado } = await db.rpc('mi_estado_cuenta').then(r => r, () => ({}));
    if (estado === 'rechazada') {
      $('#h-entrar').textContent = 'Cuenta no aceptada';
      $('#t-entrar').textContent = 'Quien mantiene esta web no ha aceptado tu cuenta, así que no puedes usarla. Si crees que es un error, habla con esa persona.';
    } else {
      $('#h-entrar').textContent = 'Cuenta pendiente de aprobar';
      $('#t-entrar').textContent = 'Tu cuenta está creada, pero todavía no está aprobada. Ya se ha avisado por correo; cuando la acepten podrás entrar con tu correo y contraseña.';
    }
    await db.auth.signOut().catch(() => {});
    return;
  }
  $('#entrar').hidden = true; $('#app').hidden = false;
  YO = { correo: sesion.user.email || '', nombre: (sesion.user.email || 'profesor').split('@')[0] };
  try {
    const perfil = (await pedir(db.from('perfiles').select('nombre').eq('id', sesion.user.id).limit(1)))[0];
    if (perfil?.nombre) YO.nombre = perfil.nombre;
  } catch { /* sin perfil: se usa el correo */ }
  $('#quien').textContent = YO.nombre;
  const trozos = YO.nombre.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
  $('#iniciales').textContent = ((trozos[0]?.[0] || 'P') + (trozos[1]?.[0] || trozos[0]?.[1] || '')).toUpperCase();

  apuntarRecorrido();
  window.addEventListener('hashchange', () => { apuntarRecorrido(); pintar(); if (ruta().pagina === 'trabajos') revisarAvisos(); });
  let aplazado;
  db.channel('trabajos').on('postgres_changes', { event: '*', schema: 'public', table: 'trabajos' }, () => {
    clearTimeout(aplazado); aplazado = setTimeout(() => { revisarAvisos(); refrescarActividad().catch(() => {}); if (enMarcha()) { if (ruta().pagina !== 'trabajos') _leido = 0; pintar(true); } }, 500);
  }).subscribe();
  setInterval(() => { refrescarActividad().catch(() => {}); if (enMarcha()) { revisarAvisos(); pintar(true); } }, 30000);
  revisarAvisos();
  refrescarActividad().catch(() => {});
  pintar();
}

$$('[data-ico]').forEach(el => { el.outerHTML = ico(el.dataset.ico); });
ponerTema(temaOscuro());
$('#b-tema').onclick = () => { ponerTema(!temaOscuro()); const c = ruta().pagina === 'ajustes' && $('#vista .casilla input'); if (c) c.checked = temaOscuro(); };
$('#b-saltar').onclick = () => $('#vista').focus();
$('#b-buscar').onclick = abrirBuscador;
$('#b-cuenta').onclick = e => menu(e.currentTarget, [{ cab: YO.correo }, { t: 'Ajustes', i: 'ajustes', href: '#ajustes' }, { t: 'Análisis automático', i: 'barras', href: '#analisis' }, { t: 'Trabajos del PC', i: 'reloj', href: '#trabajos' }, { t: 'Recursos y rúbricas', i: 'libro', href: '#recursos' }, ...(PC ? [{ t: 'Herramientas del PC', i: 'ajustes', fn: () => { location.href = '/'; } }] : []), '-', { t: 'Cerrar sesión', i: 'salir', fn: cerrarSesion }]);
$('#b-menu').onclick = () => { const si = $('#app').classList.toggle('cajon'); $('#b-menu').setAttribute('aria-expanded', si); if (si) $('#secciones a')?.focus(); };
$('#vista').addEventListener('pointerdown', cerrarCajon);
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !$('#app').hidden) { e.preventDefault(); abrirBuscador(); }
  else if (e.key === 'Escape') cerrarCajon();
});
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// Entrar, crear una cuenta, pedir el enlace de recuperación o poner la contraseña nueva.
// Cada cuenta solo ve sus propios datos (lo asegura la base de datos, no esta página).
let modo = 'entrar';
const MODOS = {
  entrar: { titulo: 'Hola de nuevo', texto: 'Entra para ver tus correcciones.', boton: 'Entrar', pie: '¿No tienes cuenta?', enlace: 'Crear una cuenta' },
  alta: { titulo: 'Crea tu cuenta', texto: 'Tu cuenta tendrá que ser aprobada antes de poder usarla. Tus datos solo los ves tú.', boton: 'Crear cuenta', pie: '¿Ya tienes cuenta?', enlace: 'Entrar' },
  olvido: { titulo: 'Recupera el acceso', texto: 'Escribe tu correo y te enviamos un enlace para poner una contraseña nueva.', boton: 'Enviar enlace', pie: '¿Te acuerdas?', enlace: 'Entrar' },
  nueva: { titulo: 'Contraseña nueva', texto: 'Pon tu contraseña nueva.', boton: 'Guardar contraseña', pie: '¿No quieres cambiarla?', enlace: 'Salir' }
};
function modoEntrar(nuevo) {
  modo = nuevo;
  const f = $('#f-entrar'), alta = modo === 'alta', repite = alta || modo === 'nueva';
  $('#c-correo').hidden = modo === 'nueva'; f.correo.required = modo !== 'nueva';
  $('#c-clave').hidden = modo === 'olvido'; f.clave.required = modo !== 'olvido';
  $('#repetir').hidden = !repite; f.clave2.required = repite;
  $('#solo-alta').hidden = !alta; f.acepto.required = alta;
  $('#p-olvido').hidden = modo !== 'entrar';
  f.clave.autocomplete = repite ? 'new-password' : 'current-password';
  $('#h-entrar').textContent = MODOS[modo].titulo;
  $('#t-entrar').textContent = MODOS[modo].texto;
  $('#b-entrar').textContent = MODOS[modo].boton;
  $('#t-modo').textContent = MODOS[modo].pie;
  $('#l-modo').textContent = MODOS[modo].enlace;
  $('#e-entrar').textContent = '';
}
$('#l-modo').onclick = e => { e.preventDefault(); if (modo === 'nueva') return cerrarSesion(); modoEntrar(modo === 'entrar' ? 'alta' : 'entrar'); };
$('#l-olvido').onclick = e => { e.preventDefault(); modoEntrar('olvido'); };
$('#l-privacidad').onclick = e => { e.preventDefault(); verPrivacidad(); };
const ERRORES_CUENTA = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Todavía no has confirmado tu correo: abre el enlace que te ha llegado.',
  'User already registered': 'Ya hay una cuenta con ese correo. Entra con ella.',
  'Signups not allowed for this instance': 'Ahora mismo no se pueden crear cuentas nuevas.',
  'New password should be different from the old password.': 'La contraseña nueva tiene que ser distinta de la anterior.'
};
const errorCuenta = m => ERRORES_CUENTA[m] || (/no esta aprobada/i.test(m) ? 'Tu cuenta todavía no está aprobada.' : /rate limit|too many|security purposes/i.test(m) ? 'Demasiados intentos. Espera unos minutos y vuelve a probar.' : /sending/i.test(m) ? 'No se ha podido enviar el correo. Inténtalo más tarde.' : /password/i.test(m) ? 'La contraseña no vale: usa al menos 10 caracteres, mejor una frase.' : 'No se ha podido. Revisa los datos e inténtalo otra vez.');
$('#f-entrar').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, boton = $('#b-entrar'), decir = t => { $('#e-entrar').textContent = t; };
  decir('');
  const email = f.correo.value.trim(), password = f.clave.value, aqui = location.origin + location.pathname;
  if (modo === 'alta' || modo === 'nueva') {
    if (password.length < 10) return decir('La contraseña tiene que tener al menos 10 caracteres.');
    if (password !== f.clave2.value) return decir('Las dos contraseñas no coinciden.');
  }
  if (modo === 'alta' && !f.acepto.checked) return decir('Marca la casilla de que has leído cómo se guardan los datos.');
  boton.disabled = true;
  const { data, error } = modo === 'alta' ? await db.auth.signUp({ email, password, options: { emailRedirectTo: aqui } })
    : modo === 'olvido' ? await db.auth.resetPasswordForEmail(email, { redirectTo: aqui })
    : modo === 'nueva' ? await db.auth.updateUser({ password })
    : await db.auth.signInWithPassword({ email, password });
  boton.disabled = false; f.clave.value = ''; f.clave2.value = '';
  if (error) return decir(errorCuenta(error.message));
  // No se dice si el correo existe o no, para que nadie pueda averiguar quién tiene cuenta
  if (modo === 'olvido') { modoEntrar('entrar'); return decir('Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Mira también en spam.'); }
  if (modo === 'nueva') { const { data: s } = await db.auth.getSession(); return empezar(s.session); }
  if (!data.session) { modoEntrar('entrar'); return decir('Cuenta creada. Te ha llegado un correo: abre el enlace para confirmarla y después entra aquí.'); }
  empezar(data.session);
});

// Botones del correo «Nueva cuenta pendiente»: aceptar o rechazar sin iniciar sesión (con la clave de un solo uso del enlace)
async function decidirCuentaNueva(token, quiere) {
  history.replaceState(null, '', location.pathname + location.search);   // la clave no se queda en la barra ni en el historial
  const f = h(`<form id="f-entrar" novalidate><h1>Cuenta nueva</h1><p>Comprobando el enlace…</p>
    <div class="herramientas" hidden><button type="button" class="b grande" data-si>Aceptar</button><button type="button" class="b grande" data-no>Rechazar</button></div>
    <p class="error" role="alert"></p><p class="cambiar-modo"><a href="./">Ir a Profesor Inventor</a></p></form>`);
  f.onsubmit = ev => ev.preventDefault();
  $('#f-entrar').replaceWith(f);
  $('#entrar').hidden = false;
  const [titulo, texto, botones, error] = [$('h1', f), $('p', f), $('.herramientas', f), $('.error', f)];
  const { data: c, error: e } = await db.rpc('ver_cuenta_nueva', { p_token: token });
  if (e || !c) { titulo.textContent = 'Este enlace ya no vale'; texto.textContent = 'Ya se usó, o han pasado más de 14 días. Si hace falta, decide desde el panel de Supabase.'; return; }
  texto.textContent = `${c.email} ha creado una cuenta${c.creada ? ' el ' + new Date(c.creada).toLocaleDateString('es-ES') : ''}. ¿La aceptas? Si la aceptas podrá subir proyectos y corregir; si la rechazas no podrá usarla.`;
  const [si, no] = $$('button', botones);
  (quiere === 'rechazar' ? no : si).classList.add(quiere === 'rechazar' ? 'peligro' : 'p');
  botones.hidden = false;
  const decidir = async aceptar => {
    si.disabled = no.disabled = true; error.textContent = '';
    const { data: r, error: e2 } = await db.rpc('decidir_cuenta', { p_token: token, p_aceptar: aceptar });
    if (e2 || !r) { si.disabled = no.disabled = false; error.textContent = 'No se ha podido guardar. Inténtalo otra vez.'; return; }
    botones.hidden = true;
    titulo.textContent = r.estado === 'aceptada' ? 'Cuenta aceptada' : 'Cuenta rechazada';
    texto.textContent = r.estado === 'aceptada' ? `${r.email} ya puede entrar con su correo y contraseña.` : `${r.email} no podrá usar la cuenta. No se ha borrado nada.`;
  };
  si.onclick = () => decidir(true);
  no.onclick = () => decidir(false);
}
const CUENTA_NUEVA = /^#cuenta-nueva\/([0-9a-f]{64})(?:\/(aceptar|rechazar))?$/.exec(location.hash);

if (CUENTA_NUEVA) decidirCuentaNueva(CUENTA_NUEVA[1], CUENTA_NUEVA[2]);
else db.auth.getSession().then(({ data }) => {
  if (data.session && !window.PI_RECUPERAR) return empezar(data.session);
  $('#entrar').hidden = false;
  if (data.session) modoEntrar('nueva');
  else if (window.PI_ENLACE_MALO) { modoEntrar('olvido'); $('#e-entrar').textContent = 'Ese enlace ya no vale. Pide otro.'; }
});
