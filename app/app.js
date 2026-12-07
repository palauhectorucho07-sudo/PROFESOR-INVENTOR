// Web «Mis correcciones»: marco (barra, menús, explorador, buscador), navegación y sesión.
// Lee de Supabase con la sesión del profesor; no necesita que el PC con Inventor esté encendido.
'use strict';
let YO = { nombre: 'profesor', correo: '' };

/* ---------------- Tema ---------------- */
const temaOscuro = () => document.documentElement.dataset.tema === 'oscuro';
function ponerTema(oscuro) {
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : '';
  try { localStorage.setItem('pi_tema', oscuro ? 'oscuro' : 'claro'); } catch { /* sin almacenamiento */ }
  $('#b-tema').setAttribute('aria-checked', oscuro);
  $('meta[name=theme-color]').content = oscuro ? '#111A2B' : '#FFFFFF';
}

/* ---------------- Menús y explorador ---------------- */
const LATERAL = [['inicio', 'Inicio', 'inicio'], ['clases', 'Clases', 'carpeta'], ['proyectos', 'Proyectos', 'capas'], ['correcciones', 'Correcciones', 'ok'], ['aprendizajes', 'Criterios', 'libro'], '-', ['ajustes', 'Ajustes', 'ajustes']];
const ARRIBA = [['explorador', 'Explorador', 'carpeta'], ['correcciones', 'Correcciones', 'ok'], ['aprendizajes', 'Criterios', 'libro']];

// Qué se ve alrededor de cada pantalla, como en el diseño
function marcoDe(pagina, id) {
  if (pagina === 'alumno' || pagina === 'explorador' || (pagina === 'correcciones' && id)) return { arriba: true, explorador: 'Explorador' };
  if (pagina === 'proyectos' && id) return { arriba: true, lateral: true, explorador: 'Explorador de proyectos' };
  return { lateral: true };
}
const seccionDe = pagina => ({ alumno: 'explorador', analisis: 'ajustes', trabajos: 'ajustes', recursos: 'proyectos' })[pagina] || pagina;

function pintarMenus(pagina, marco) {
  const aqui = seccionDe(pagina);
  const actual = k => k === aqui ? ' aria-current="page"' : '';
  const lateral = $('#lateral'), plegado = guardado.leer('pi_lateral', false);
  lateral.hidden = !marco.lateral;
  lateral.classList.toggle('plegado', plegado);
  lateral.innerHTML = LATERAL.map(x => x === '-' ? '<hr>' : `<a href="#${x[0]}" title="${x[1]}"${actual(x[0])}>${ico(x[2])}<span>${x[1]}</span></a>`).join('')
    + `<button type="button" class="plegar" aria-expanded="${!plegado}" aria-label="${plegado ? 'Abrir' : 'Plegar'} el menú">${ico(plegado ? 'desplegar' : 'plegar')}<span>Plegar menú</span></button>`;
  $('.plegar', lateral).onclick = () => { guardado.poner('pi_lateral', !plegado); pintarMenus(pagina, marco); };
  const arriba = $('#arriba');
  arriba.hidden = !marco.arriba;
  arriba.innerHTML = ARRIBA.map(([k, t, i]) => k ? `<a href="#${k}" title="${t}"${actual(k)}>${ico(i)}<span>${t}</span></a>` : pronto(`${ico(i)}<span>${t}</span>`, '')).join('');
}

async function pintarExplorador(pagina, id, marco, mio) {
  const caja = $('#explorador');
  caja.hidden = !marco.explorador;
  $('#app').classList.toggle('con-lateral', !!marco.lateral);
  if (!marco.explorador) { caja.innerHTML = ''; return; }
  const B = await base();
  if (mio !== turno) return;
  const plegado = guardado.leer('pi_explorador', false);
  const scroll = caja.scrollTop;
  const entrega = pagina === 'alumno' ? id : pagina === 'correcciones' ? B.correcciones.find(c => c.id === id)?.entrega?.id : null;
  caja.classList.toggle('plegado', plegado);
  caja.innerHTML = `<div class="explorador-cab"><h2>${ico('carpeta', 'g')}${esc(marco.explorador)}</h2>
    <button type="button" class="b solo chico suave plegar-explorador" aria-expanded="${!plegado}" aria-label="${plegado ? 'Abrir' : 'Plegar'} el explorador">${ico(plegado ? 'desplegar' : 'plegar', 'p')}</button></div>`;
  $('.plegar-explorador', caja).onclick = () => { guardado.poner('pi_explorador', !plegado); pintarExplorador(pagina, id, marco, turno); };
  caja.append(arbol(B, { alumno: entrega, proyecto: pagina === 'proyectos' ? id : null }));
  if (marco.explorador === 'Explorador de proyectos') {
    const fechaDe = p => Math.max(0, ...B.entregas.filter(e => e.proyecto_id === p.id).map(e => Date.parse(e.creado || e.recibida) || 0));
    const recientes = [...B.proyectos].sort((a, b) => fechaDe(b) - fechaDe(a)).slice(0, 3);
    caja.append(h('<hr>'), h(`<div class="recientes"><div class="explorador-cab"><h2>${ico('reloj', 'g')}Proyectos recientes</h2></div>${recientes.map(p => {
      const clases = [...new Set(B.trabajos.filter(t => t.proyecto_id === p.id).map(t => t.clase))];
      return `<a href="#proyectos/${esc(p.id)}">${ico('cubo')}<span>${esc(p.nombre)}<small>${esc(clases.join(', ') || 'Sin entregas')}</small></span></a>`;
    }).join('')}</div>`));
  } else {
    caja.append(h('<hr>'), h(`<ul class="arbol">
      <li><div class="nodo"><span class="hueco"></span><a href="#recursos">${ico('capas')}<span>Recursos</span></a></div></li></ul>`));
  }
  caja.scrollTop = scroll;
}

/* ---------------- Navegación ---------------- */
let turno = 0;
const ruta = () => {
  const [pagina, ...resto] = location.hash.slice(1).split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  return { pagina: Object.hasOwn(VISTAS, pagina) ? pagina : 'inicio', resto };
};

async function pintar(enSitio = false) {
  const { pagina, resto } = ruta();
  const v = $('#vista'), mio = ++turno;
  const marco = marcoDe(pagina, resto[0]);
  cerrarMenu();
  const arriba = v.scrollTop;
  if (!enSitio) {
    $('#app').classList.remove('cajon');
    pintarMenus(pagina, marco);
    v.replaceChildren(vacio('Cargando…'));
    v.scrollTop = 0;
  }
  try {
    const partes = pintarExplorador(pagina, resto[0], marco, mio);
    const nodos = await VISTAS[pagina](resto);
    await partes;
    if (mio !== turno) return;
    v.replaceChildren(...nodos);
    if (enSitio) v.scrollTop = arriba;
    const h1 = $('h1', v)?.textContent;
    document.title = `${h1 && pagina !== 'inicio' ? h1 + ' · ' : ''}Profesor Inventor`;
  } catch (e) {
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
      ['Alumnos', B.trabajos.filter(t => tiene(t.codigo) || (q && tiene(t.nombre_archivo))).map(t => ({ href: `#alumno/${t.id}/piezas`, i: 'usuario', t: t.codigo, s: `${t.clase} · ${t.proyecto?.nombre || ''}` }))],
      ['Proyectos', B.proyectos.filter(p => tiene(p.nombre) || (q && tiene(p.se_reconoce_por))).map(p => ({ href: '#proyectos/' + p.id, i: 'capas', t: p.nombre, s: p.se_reconoce_por }))],
      ['Clases', B.grupos.filter(g => tiene(g.nombre)).map(g => ({ href: '#clases', i: 'birrete', t: g.nombre, s: g.curso }))]
    ];
    if (q.length >= 2) {
      const piezas = await pedir(db.from('analisis_piezas').select('archivo, analisis(entrega_id)').ilike('archivo', `%${q.replace(/[%_\\]/g, '\\$&')}%`).limit(15));
      grupos.push(['Piezas', piezas.map(p => ({ p, e: B.E.get(p.analisis?.entrega_id) })).filter(x => x.e).map(({ p, e }) => {
        const nombre = String(p.archivo).split(/[\\/]/).pop();
        return { href: `#alumno/${e.id}/piezas/${encodeURIComponent(nombre)}`, i: 'cubo', t: nombre, s: `${e.codigo} · ${e.proyecto?.nombre || ''}` };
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
  const f = h(`<form class="renombrar">
    ${B.proyectos.length
      ? `<label>Proyecto<select name="proyecto">${B.proyectos.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></label>`
      : '<p>Primero crea un proyecto y sube su modelo de referencia.</p>'}
    <div class="herramientas"><button type="submit" class="b p">${B.proyectos.length ? 'Seguir' : 'Crear proyecto'}</button>
    ${PC ? '<a class="b" href="/#corregir">Elegir una carpeta de este ordenador</a>' : ''}</div></form>`);
  f.onsubmit = ev => {
    ev.preventDefault();
    const p = B.P.get(f.elements.proyecto?.value);
    $('#d-aviso').close();
    if (p) subirEntrega(p); else nuevoProyecto();
  };
  dialogo('Corregir una entrega', f);
}

async function verAvisos(boton) {
  const l = await pedir(db.from('trabajos').select('id, titulo, script, estado, creado').order('creado', { ascending: false }).limit(5));
  $('#punto').hidden = true;
  if (l[0]) guardado.poner('pi_visto', l[0].creado);
  menu(boton, [{ cab: 'Actividad del PC' },
    ...(l.length ? l.map(t => ({ t: t.titulo || t.script, sub: `${ESTADO_TRABAJO[t.estado]?.[0] || t.estado} · ${cuando(t.creado)}`, i: ESTADO_TRABAJO[t.estado]?.[2] || 'info', href: '#trabajos' })) : [{ t: 'No hay trabajos todavía', apagado: true }]),
    '-', { t: 'Ver todos los trabajos', i: 'derecha', href: '#trabajos' }]);
}
async function revisarAvisos() {
  try {
    const l = await pedir(db.from('trabajos').select('creado').order('creado', { ascending: false }).limit(1));
    $('#punto').hidden = !l[0] || guardado.leer('pi_visto', '') >= l[0].creado;
  } catch { /* se reintenta en el siguiente repaso */ }
}

/* ---------------- Sesión ---------------- */
async function cerrarSesion() { await db.auth.signOut(); location.hash = ''; location.reload(); }

const enMarcha = () => {
  const { pagina } = ruta();
  if (document.hidden || menuAbierto || $('dialog[open]')) return false;
  if (pagina === 'trabajos') return true;
  // en el inicio no se repinta mientras se está buscando algo
  return pagina === 'inicio' && !buscaInicio && !/^(INPUT|SELECT)$/.test(document.activeElement?.tagName);
};

async function empezar(sesion) {
  $('#entrar').hidden = true; $('#app').hidden = false;
  YO = { correo: sesion.user.email || '', nombre: (sesion.user.email || 'profesor').split('@')[0] };
  try {
    const perfil = (await pedir(db.from('perfiles').select('nombre').eq('id', sesion.user.id).limit(1)))[0];
    if (perfil?.nombre) YO.nombre = perfil.nombre;
  } catch { /* sin perfil: se usa el correo */ }
  $('#quien').textContent = YO.nombre;
  const trozos = YO.nombre.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
  $('#iniciales').textContent = ((trozos[0]?.[0] || 'P') + (trozos[1]?.[0] || trozos[0]?.[1] || '')).toUpperCase();

  window.addEventListener('hashchange', () => pintar());
  let aplazado;
  db.channel('trabajos').on('postgres_changes', { event: '*', schema: 'public', table: 'trabajos' }, () => {
    clearTimeout(aplazado); aplazado = setTimeout(() => { revisarAvisos(); refrescarActividad().catch(() => {}); if (enMarcha()) { _leido = 0; pintar(true); } }, 500);
  }).subscribe();
  setInterval(() => { refrescarActividad().catch(() => {}); if (enMarcha()) { revisarAvisos(); pintar(true); } }, 30000);
  revisarAvisos();
  refrescarActividad().catch(() => {});
  pintar();
}

$$('[data-ico]').forEach(el => { el.outerHTML = ico(el.dataset.ico); });
$('#b-tema').setAttribute('aria-checked', temaOscuro());
$('#b-tema').onclick = () => { ponerTema(!temaOscuro()); const c = ruta().pagina === 'ajustes' && $('#vista .casilla input'); if (c) c.checked = temaOscuro(); };
$('meta[name=theme-color]').content = temaOscuro() ? '#111A2B' : '#FFFFFF';
$('#b-saltar').onclick = () => $('#vista').focus();
$('#b-buscar').onclick = abrirBuscador;
$('#b-avisos').onclick = e => verAvisos(e.currentTarget).catch(x => alert(x.message));
$('#b-cuenta').onclick = e => menu(e.currentTarget, [{ cab: YO.correo }, { t: 'Ajustes', i: 'ajustes', href: '#ajustes' }, { t: 'Análisis automático', i: 'ajustes', href: '#analisis' }, { t: 'Trabajos del PC', i: 'reloj', href: '#trabajos' }, { t: 'Recursos y rúbricas', i: 'libro', href: '#recursos' }, ...(PC ? [{ t: 'Herramientas del PC', i: 'ajustes', fn: () => { location.href = '/'; } }] : []), '-', { t: 'Cerrar sesión', i: 'salir', fn: cerrarSesion }]);
$('#b-menu').onclick = () => $('#app').classList.toggle('cajon');
$('#vista').addEventListener('pointerdown', () => $('#app').classList.remove('cajon'));
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !$('#app').hidden) { e.preventDefault(); abrirBuscador(); }
  else if (e.key === 'Escape') $('#app').classList.remove('cajon');
});
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// Entrar, crear una cuenta, pedir el enlace de recuperación o poner la contraseña nueva.
// Cada cuenta solo ve sus propios datos (lo asegura la base de datos, no esta página).
let modo = 'entrar';
const MODOS = {
  entrar: { texto: 'Entra para ver tus correcciones.', boton: 'Entrar', pie: '¿No tienes cuenta?', enlace: 'Crear una cuenta' },
  alta: { texto: 'Crea tu cuenta. Tus datos solo los ves tú.', boton: 'Crear cuenta', pie: '¿Ya tienes cuenta?', enlace: 'Entrar' },
  olvido: { texto: 'Escribe tu correo y te enviamos un enlace para poner una contraseña nueva.', boton: 'Enviar enlace', pie: '¿Te acuerdas?', enlace: 'Entrar' },
  nueva: { texto: 'Pon tu contraseña nueva.', boton: 'Guardar contraseña', pie: '¿No quieres cambiarla?', enlace: 'Salir' }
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
const errorCuenta = m => ERRORES_CUENTA[m] || (/rate limit|too many|security purposes/i.test(m) ? 'Demasiados intentos. Espera unos minutos y vuelve a probar.' : /sending/i.test(m) ? 'No se ha podido enviar el correo. Inténtalo más tarde.' : /password/i.test(m) ? 'La contraseña no vale: usa al menos 10 caracteres, mejor una frase.' : 'No se ha podido. Revisa los datos e inténtalo otra vez.');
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

db.auth.getSession().then(({ data }) => {
  if (data.session && !window.PI_RECUPERAR) return empezar(data.session);
  $('#entrar').hidden = false;
  if (data.session) modoEntrar('nueva');
  else if (window.PI_ENLACE_MALO) { modoEntrar('olvido'); $('#e-entrar').textContent = 'Ese enlace ya no vale. Pide otro.'; }
});
