// El resto de pantallas: inicio, proyecto, clases, correcciones, aprendizajes, recursos, ajustes, análisis y trabajos.
'use strict';
const ESTADO_TRABAJO = { pendiente: ['Esperando', 'gris', 'reloj'], en_curso: ['En marcha', 'azul', 'rotar'], ok: ['Hecho', 'ok', 'check'], error: ['Error', 'mal', 'mal'], cancelado: ['Cancelado', 'gris', 'mal'], interrumpido: ['Interrumpido', 'aviso', 'aviso'] };
const media = l => l.length ? (Math.round(10 * l.reduce((s, n) => s + Number(n), 0) / l.length) / 10) : null;
const tanto = (n, total) => total ? `${Math.round(100 * n / total)} % del total` : '';
const claveAlumno = e => e.alumno_id || e.id;
const cabeceraPagina = (icono, nombre, sub, ...acciones) => titulo(icono, nombre, sub, ...acciones);
// Celda de un alumno: el nombre (o su código si no tiene nombre) con el mismo estilo siempre, y su código SIEMPRE debajo.
// href = enlace a su trabajo (si todavía no ha entregado, no hay enlace).
const celdaAlumno = (quien, codigo, tieneNombre, href) =>
  `<span class="celda-alumno">${href ? `<a class="nombre" href="${esc(href)}">${esc(quien)}</a>` : `<span class="nombre">${esc(quien)}</span>`}${tieneNombre && codigo ? `<small class="suave">${esc(codigo)}</small>` : ''}</span>`;
const tarjetaAprendizaje = (a, B, entero) => {
  const origen = a.tipo === 'profesor' ? 'Criterio del profesor' : a.tipo === 'inventor' ? 'Conocimiento de Inventor' : `Proyecto: ${B.P.get(a.proyecto_id)?.nombre || '?'}`;
  return `<span class="cuadro">${ico(a.clase === 'Criterio' ? 'birrete' : 'bombilla', 'p')}</span><div><h4>${esc(a.titulo)}</h4>${a.texto && a.texto !== a.titulo ? `<p>${esc(a.texto)}</p>` : ''}
    <small><span>${esc(origen)}</span>${a.pieza ? `<span>${esc(a.pieza)}</span>` : ''}${a.fecha ? `<span>${esc(cuando(a.fecha))}</span>` : ''}</small></div>`;
};

/* ---------------- Inicio ---------------- */
// Poco y claro: lo que falta por corregir, cómo van las notas, la semana y las últimas correcciones.
let buscaInicio = '';   // el repaso automático no repinta mientras se busca (ver enMarcha)
const COLORES_FALLO = [['graves', 'c-grave', 'graves'], ['medios', 'c-medio', 'medios'], ['leves', 'c-leve', 'leves']];

// Franja de colores con los fallos de una corrección: rojo, naranja, amarillo; verde si no tiene
function franja(c) {
  if (!c) return '<div class="franja vacia" aria-hidden="true"><i style="--n:1"></i></div>';
  const partes = COLORES_FALLO.filter(([k]) => c[k] > 0);
  if (!partes.length) return '<div class="franja" aria-hidden="true"><i class="c-ok" style="--n:1"></i></div>';
  return `<div class="franja" aria-hidden="true">${partes.map(([k, cls]) => `<i class="${cls}" style="--n:${Number(c[k])}"></i>`).join('')}</div>`;
}
const textoFallos = c => {
  const l = COLORES_FALLO.filter(([k]) => c?.[k] > 0).map(([k, , n]) => `${c[k]} ${c[k] === 1 ? n.replace(/s$/, '') : n}`);
  return l.length ? l.join(', ') : 'sin fallos';
};

function anillo(valor, max, texto, sub) {
  const r = 58, l = +(2 * Math.PI * r).toFixed(1);
  const resto = valor == null ? l : +(l * (1 - Math.min(1, valor / max))).toFixed(1);
  const el = h(`<div class="anillo" style="--l:${l};--resto:${l}"><svg viewBox="0 0 136 136" aria-hidden="true"><circle class="pista" cx="68" cy="68" r="${r}"/><circle class="valor" cx="68" cy="68" r="${r}"/></svg><b>${esc(texto)}<small>${esc(sub)}</small></b></div>`);
  requestAnimationFrame(() => requestAnimationFrame(() => el.style.setProperty('--resto', resto)));   // se dibuja al entrar
  return el;
}

VISTAS.inicio = async () => {
  const B = await base();
  const corregidos = B.trabajos.filter(t => t.corr);
  const notas = corregidos.map(t => t.corr.nota).filter(n => n != null).map(Number);
  const ahora = new Date().getHours();
  const saludo = ahora < 14 ? 'Buenos días' : ahora < 21 ? 'Buenas tardes' : 'Buenas noches';
  const hoyTxt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  const nombre = YO.nombre.split(/\s+/)[0];
  const cab = h(`<header class="saludo entra"><div><h1>${esc(saludo)}, ${esc(nombre)}</h1><p>${esc(hoyTxt.charAt(0).toUpperCase() + hoyTxt.slice(1))}</p></div></header>`);

  // 1. Lo que falta por corregir: lo más importante, en negro
  // (sin contador de pendientes: al subir una entrega, cómo va se ve en el panel de abajo a la izquierda)
  const foco = h(`<section class="foco entra" style="--i:1"><h2>Corregir</h2>
    <p class="titulo-foco">Sube una entrega y la corrijo<small>Mientras tanto, mira cómo va abajo a la izquierda.</small></p>
    <div class="pie"><button type="button" class="b grande">${ico('subir', 'p')}Corregir una entrega</button></div></section>`);
  $('button', foco).onclick = () => corregirEntrega();

  // 2. Nota media, en un anillo
  const media = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null;
  const tNota = h(`<a class="tarjeta entra" style="--i:2" href="#correcciones"><div class="tarjeta-cab"><h2>Nota media</h2>${ico('flecha')}</div></a>`);
  tNota.append(anillo(media, 10, media == null ? '—' : nota(media.toFixed(1)), notas.length ? `de ${plural(notas.length, 'nota', 'notas')}` : 'sin notas'));

  // 3. Correcciones de los últimos 7 días, en barras
  const dias = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6 + i); return d; });
  const actuales = B.correcciones.filter(c => c.estado !== 'superada');
  const porDia = dias.map(d => actuales.filter(c => { const f = new Date(c.creado || c.fecha); return f >= d && f < new Date(d.getTime() + 86400000); }).length);
  const tope = Math.max(1, ...porDia), semana = porDia.reduce((s, n) => s + n, 0);
  const letra = new Intl.DateTimeFormat('es-ES', { weekday: 'narrow' });
  const tSemana = h(`<a class="tarjeta entra" style="--i:3" href="#correcciones"><div class="tarjeta-cab"><h2>Esta semana</h2>${ico('flecha')}</div>
    <p class="total">${semana}<small>${semana === 1 ? 'corregida' : 'corregidas'}</small></p>
    <div class="semana" role="img" aria-label="${esc(porDia.map((n, i) => `${letra.format(dias[i])}: ${n}`).join(', '))}">${porDia.map((n, i) => `<div${i === 6 ? ' class="hoy"' : ''}><i class="${n ? 'lleno' : ''}" style="--a:${Math.round(100 * n / tope)}%;--i:${i}"></i><span>${esc(letra.format(dias[i]).toUpperCase())}</span></div>`).join('')}</div></a>`);

  const portada = h('<div class="portada"></div>');
  portada.append(foco, tNota, tSemana);

  // 4. Últimas correcciones: una tarjeta por alumno, con su nota y la franja de fallos
  const ultimos = [...corregidos].sort((a, b) => String(b.corr.creado || b.corr.fecha).localeCompare(String(a.corr.creado || a.corr.fecha))).slice(0, 8);
  const lista = h(`<div class="ultimas"></div>`);
  ultimos.forEach((t, i) => lista.append(h(`<a class="alumno-tarjeta entra" style="--i:${4 + i}" href="#alumno/${esc(t.id)}/piezas" aria-label="${esc(`${t.quien}, ${t.proyecto?.nombre || ''}: ${t.corr.nota != null ? 'nota ' + nota(t.corr.nota) : 'sin nota'}, ${textoFallos(t.corr)}`)}">
    <div class="arriba"><div class="quien"><b>${esc(t.quien)}</b><small>${esc(t.proyecto?.nombre || 'Sin proyecto')} · ${esc(t.clase)}</small></div>
      <span class="calif${t.corr.nota == null ? ' sin' : ''}">${t.corr.nota == null ? '—' : esc(nota(t.corr.nota))}</span></div>
    ${franja(t.corr)}
    <div class="abajo"><span>${esc(cuando(t.corr.creado || t.corr.fecha))}</span><span>${t.corr.estado === 'borrador' ? 'Borrador' : 'Definitiva'}</span></div></a>`)));
  const cabLista = h(`<div class="seccion-cab"><h2>Últimas correcciones</h2>${corregidos.length > 8 ? '<a class="enlace" href="#correcciones">Ver todas</a>' : ''}</div>`);
  const leyenda = h('<p class="leyenda" style="margin:-6px 0 14px"><span class="c-grave">Grave</span><span class="c-medio">Medio</span><span class="c-leve">Leve</span><span class="c-ok">Sin fallos</span></p>');
  const nada = vacio('Cuando corrijas la primera entrega, aparecerá aquí.', 'centro');
  return [cab, portada, cabLista, ...(ultimos.length ? [leyenda, lista] : [nada])];
};

/* ---------------- Explorador: abre el último alumno corregido ---------------- */
VISTAS.explorador = async () => {
  const B = await base();
  const ultimo = [...B.trabajos].filter(t => t.corr).sort((a, b) => String(b.corr.fecha).localeCompare(String(a.corr.fecha)))[0] || B.trabajos[0];
  if (ultimo) { location.replace(`#alumno/${ultimo.id}/piezas`); return []; }
  return [cabeceraPagina('carpeta', 'Explorador', 'Todavía no hay entregas.'), vacio('Cuando subas la primera entrega aparecerá aquí.')];
};

/* ---------------- Proyectos ---------------- */
const estadoProyecto = t => !t.corr ? 'entregado' : t.corr.estado === 'borrador' ? 'revisar' : 'corregido';
const ESTADO_ALUMNO = { corregido: ['Corregido', 'ok', 'check', 0], revisar: ['Revisar', 'aviso', 'aviso', 1], entregado: ['Entregado', 'azul', 'subir', 2], sin: ['Pendiente', 'gris', 'reloj', 3] };
const insigniaDe = (mapa, k) => { const [n, c, i] = mapa[k] || [k, 'gris', 'info']; return `<span class="insig ${c}">${ico(i)}${esc(n)}</span>`; };

// La tarjeta de un proyecto (en la lista de proyectos y dentro de su clase)
function fichaProyecto(B, p, conClase) {
  const t = B.trabajos.filter(x => x.proyecto_id === p.id);
  const hechas = t.filter(x => x.corr).length;
  // la barra dice de un vistazo cuánto falta: negro lo corregido, gris lo que espera
  return h(`<a class="ficha" href="#proyectos/${esc(p.id)}"><b>${ico('capas', 'g')}${esc(p.nombre)}</b>
    <small>${conClase ? esc(p.grupo?.nombre || 'Sin clase') + ' · ' : ''}${plural(Number(p.piezas_plano?.[0]?.count ?? 0), 'pieza en el plano', 'piezas en el plano')}</small>
    <div class="avance" role="img" aria-label="${hechas} de ${t.length} corregidas"><i style="--n:${hechas}"></i><i class="falta" style="--n:${t.length - hechas}"></i></div>
    <small>${t.length ? `${hechas} de ${plural(t.length, 'entrega corregida', 'entregas corregidas')}` : 'Sin entregas todavía'}</small></a>`);
}

async function listaProyectos() {
  const B = await base();
  const rejilla = h('<div class="rejilla"></div>');
  const fichas = B.proyectos.map(p => fichaProyecto(B, p, true));
  const busca = h(`<div class="herramientas" style="margin-bottom:14px"><label class="buscar">${ico('buscar', 'p')}<span class="sr">Buscar proyecto</span><input type="search" placeholder="Buscar proyecto…" autocomplete="off"></label><a class="b" href="#recursos">${ico('libro', 'p')}Recursos y rúbricas</a><a class="b p" href="#clases">${ico('birrete', 'p')}Ir a las clases</a></div>`);
  const llenar = () => {
    const q = $('input', busca).value.trim().toLowerCase();
    const v = fichas.filter(f => !q || f.textContent.toLowerCase().includes(q));
    rejilla.replaceChildren(...(v.length ? v : [vacio(fichas.length ? 'No hay nada con ese filtro.' : 'Todavía no hay proyectos.')]));
  };
  $('input', busca).oninput = llenar;
  llenar();
  return [cabeceraPagina('capas', 'Proyectos', 'Todos tus proyectos. Para crear uno nuevo, entra en su clase.'), busca, rejilla];
}

VISTAS.proyectos = async ([id, tab = 'resumen']) => {
  if (!id) return listaProyectos();
  const B = await base();
  const p = B.P.get(id);
  if (!p) return [vacio('Ese proyecto ya no existe.', 'centro')];
  const trabajos = B.trabajos.filter(t => t.proyecto_id === id);
  const corrs = B.correcciones.filter(c => c.entrega?.proyecto_id === id);
  const claseNombre = p.grupo?.nombre || '';
  const grupos = new Set(trabajos.map(t => t.grupo?.id).filter(Boolean));
  if (p.grupo?.id) grupos.add(p.grupo.id);
  const entregados = new Set(trabajos.map(claveAlumno));
  const alumnos = [
    ...trabajos.map(t => ({ codigo: t.codigo, quien: t.quien, al: t.alumno, clase: t.clase, t, estado: estadoProyecto(t), version: B.entregas.filter(e => e.proyecto_id === id && claveAlumno(e) === claveAlumno(t)).length, nota: t.corr?.nota ?? null, actividad: t.corr?.creado || t.corr?.fecha || t.creado })),
    ...B.alumnos.filter(a => grupos.has(a.grupo_id) && !entregados.has(a.id)).map(a => ({ codigo: a.codigo, quien: quienEs(a), al: a, clase: B.G.get(a.grupo_id)?.nombre, estado: 'sin', version: 0, nota: null, actividad: null }))
  ].sort((a, b) => a.quien.localeCompare(b.quien, "es", { numeric: true }));
  const hechos = trabajos.filter(t => t.corr), cola = trabajos.filter(t => !t.corr);
  const notas = hechos.map(t => t.corr.nota).filter(n => n != null);
  const url = t => `#proyectos/${id}/${t}`;
  const t = ['resumen', 'estudiantes', 'entregas', 'correcciones', 'rubrica', 'recursos'].includes(tab) ? tab : 'resumen';

  const estado = !trabajos.length ? '<span class="insig gris">' + ico('reloj') + 'Sin entregas</span>' : cola.length ? '<span class="insig azul">' + ico('reloj') + 'En curso</span>' : '<span class="insig ok">' + ico('check') + 'Al día</span>';
  const todosPdf = h(`<button type="button" class="b p">${ico('descargar', 'p')}Descargar todas las correcciones</button>`);
  todosPdf.onclick = () => descargarTodas(p, hechos, todosPdf);
  const subir = h(`<button type="button" class="b p">${ico('subir', 'p')}Subir entrega</button>`);
  subir.onclick = () => subirEntrega(p);
  // lo que se usa poco va en «Más opciones», para que la cabecera no se llene de botones
  const mas = botonMas([{ t: 'Mover a otra clase', i: 'birrete', fn: () => moverProyecto(p) }, { t: 'Recursos y rúbricas', i: 'libro', href: '#recursos' }, '-', { t: 'Eliminar proyecto', i: 'papelera', peligro: true, fn: () => eliminarProyecto(p) }]);
  if (hechos.length) todosPdf.classList.remove('p');
  const out = [
    migas([['Clases', '#clases', 'birrete'], [claseNombre || 'Sin clase', '#clases/' + (p.grupo?.id || 'sin'), 'birrete'], [p.nombre, null, 'capas']]),
    lapiz(cabeceraPagina('cubo', p.nombre, [claseNombre || 'Sin clase todavía', p.se_reconoce_por].filter(Boolean).join(' · '),
      estado, hechos.length ? todosPdf : null, subir, mas), 'Cambiar el nombre del proyecto', () => cambiarNombre('proyectos', p.id, p.nombre, 'Nombre del proyecto')),
    pestanas([['resumen', 'Resumen', 'barras', url('resumen')], ['estudiantes', 'Estudiantes', 'usuarios', url('estudiantes')], ['entregas', 'Entregas', 'archivo', url('entregas')], ['correcciones', 'Correcciones', 'ok', url('correcciones')], ['rubrica', 'Rúbrica', 'rejilla', url('rubrica')], ['recursos', 'Recursos', 'capas', url('recursos')]], t)
  ];

  const tablaAlumnos = porPagina => listado({
    nombre: 'Estudiantes', icono: null, filas: alumnos, porPagina, pista: 'Buscar estudiante…',
    texto: a => `${a.quien} ${a.codigo} ${a.clase}`,
    filtro: { nombre: 'Estado', opciones: [['', 'Todos'], ...Object.entries(ESTADO_ALUMNO).map(([k, v]) => [k, v[0]])], pasa: (a, o) => !o || a.estado === o },
    columnas: [
      { t: "Estudiante", valor: a => a.quien, pinta: a => celdaAlumno(a.quien, a.codigo, !!a.al?.nombre, a.t ? `#alumno/${a.t.id}/piezas` : '') },
      { t: 'Estado', valor: a => ESTADO_ALUMNO[a.estado][3], pinta: a => insigniaDe(ESTADO_ALUMNO, a.estado) },
      { t: 'Entrega', clase: 'menos', valor: a => a.version, pinta: a => a.version ? `v${a.version}` : '<span class="suave">—</span>' },
      { t: 'Nota', valor: a => a.nota ?? -1, pinta: a => a.nota != null ? `<span class="nota-chip">${esc(nota(a.nota))}</span>` : '<span class="suave">—</span>' },
      { t: 'Última actividad', clase: 'menos', valor: a => a.actividad || '', pinta: a => a.actividad ? esc(cuando(a.actividad)) : '<span class="suave">Aún sin entrega</span>' }
    ],
    alPulsar: a => { if (a.t) location.hash = `#alumno/${a.t.id}/piezas`; },
    menuFila: a => [...(a.t ? [{ t: "Ver las piezas", i: 'cubo', href: `#alumno/${a.t.id}/piezas` }, { t: 'Ver la corrección', i: 'ok', href: `#alumno/${a.t.id}/correccion` }, { t: 'Ver el historial', i: 'historial', href: `#alumno/${a.t.id}/historial` }] : [{ cab: "Todavía sin entrega" }]), ...(a.al ? [{ t: "Cambiar nombre", i: "lapiz", fn: () => cambiarNombre("alumnos", a.al.id, a.al.nombre, "Nombre del alumno", a.codigo) }] : []), ...(a.t ? [{ t: "Borrar la entrega", i: "papelera", peligro: true, fn: () => borrarEntregasAlumno(p, a) }] : []), ...(a.al ? [{ t: "Eliminar alumno", i: "papelera", peligro: true, fn: () => eliminarAlumno(a.al) }] : [])],
    nadaTxt: 'Todavía no hay estudiantes en este proyecto.'
  });

  if (t === 'estudiantes') {
    const anadir = h(`<button type="button" class="b p">${ico('sumar', 'p')}Añadir alumno</button>`);
    anadir.onclick = () => anadirAlumnos(p);
    return [...out, h('<div class="barra-estudiantes"></div>').appendChild(anadir).parentNode, tablaAlumnos(25)];
  }

  if (t === 'entregas') {
    const todas = B.entregas.filter(e => e.proyecto_id === id);
    return [...out, listado({
      nombre: 'Entregas', filas: todas, pista: 'Buscar entrega o alumno…', texto: e => `${e.nombre_archivo} ${e.quien} ${e.codigo}`,
      columnas: [
        { t: 'Archivo', valor: e => e.nombre_archivo || '', pinta: e => `<a class="nombre" href="#alumno/${esc(e.id)}/historial">${ico('archivo')}<span>${esc(e.nombre_archivo || 'Entrega')}</span></a>` },
        { t: 'Estudiante', valor: e => e.quien, pinta: e => celdaAlumno(e.quien, e.codigo, !!e.alumno?.nombre, '') },
        { t: 'Recibida', clase: 'menos', valor: e => e.recibida || e.creado || '', pinta: e => esc(cuando(e.recibida || e.creado)) },
        { t: 'Estado', valor: e => e.corr ? 0 : 1, pinta: e => insigniaDe(ESTADO_ALUMNO, e.corr ? 'corregido' : 'entregado') }
      ],
      menuFila: e => [{ t: 'Ver las piezas', i: 'cubo', href: `#alumno/${e.id}/piezas` }, { t: 'Ver el historial', i: 'historial', href: `#alumno/${e.id}/historial` }, { t: 'Borrar esta entrega', i: 'papelera', peligro: true, fn: () => borrarUnaEntrega(e) }],
      alPulsar: e => { location.hash = `#alumno/${e.id}/piezas`; }, nadaTxt: 'Todavía no hay entregas.'
    })];
  }

  if (t === 'correcciones') return [...out, tablaCorrecciones(corrs)];
  if (t === 'rubrica') return [...out, ...await rubricaProyecto(p)];
  if (t === 'recursos') return [...out, ...await recursosProyecto(p)];

  // Resumen
  const cifras = h('<div class="cifras"></div>');
  const conEntrega = alumnos.filter(a => a.t).length;
  cifras.append(
    cifra({ icono: 'usuarios', nombre: 'Estudiantes', valor: alumnos.length, alReves: true, href: url('estudiantes') }),
    cifra({ icono: 'archivo', nombre: 'Entregas', valor: conEntrega, sub: tanto(conEntrega, alumnos.length), alReves: true, href: url('entregas') }),
    cifra({ icono: 'ok', tono: 'ok', nombre: 'Corregidas', valor: hechos.length, sub: tanto(hechos.length, alumnos.length), alReves: true, href: url('correcciones') }),
    cifra({ icono: 'reloj', tono: 'aviso', nombre: 'Pendientes', valor: cola.length, sub: tanto(cola.length, alumnos.length), alReves: true }),
    cifra({ icono: 'estrella', nombre: 'Calificación media', valor: media(notas) == null ? '—' : media(notas).toFixed(1).replace('.', ','), sub: notas.length ? 'Sobre 10' : 'Sin notas todavía', alReves: true })
  );

  const [rubrica, archivos] = await Promise.all([
    pedir(db.from('rubrica_apartados').select('apartado, puntos').eq('proyecto_id', id)),
    pedir(db.from('proyecto_archivos').select('nombre').eq('proyecto_id', id))
  ]);
  const info = panel('Información del proyecto', 'cubo', `<dl class="info">
    <div>${ico('archivo', 'p')}<dt>Se reconoce por</dt><dd>${esc(p.se_reconoce_por || '—')}</dd></div>
    <div>${ico('cubo', 'p')}<dt>Piezas del plano</dt><dd>${Number(p.piezas_plano?.[0]?.count ?? 0)}</dd></div>
    <div>${ico('calendario', 'p')}<dt>Creado</dt><dd>${esc(fecha(p.creado) || '—')}</dd></div>
    <div>${ico('capas', 'p')}<dt>Archivos</dt><dd><a href="${url('recursos')}">${plural(archivos.length, 'archivo', 'archivos')}</a></dd></div>
    <div>${ico('trofeo', 'p')}<dt>Rúbrica</dt><dd><a href="${url('rubrica')}">${p.rubrica_puntos ? 'Puntos puestos para la nota' : rubrica.length ? `${plural(rubrica.length, 'apartado', 'apartados')} · ${nota(rubrica.reduce((s, r) => s + Number(r.puntos || 0), 0))} puntos` : 'Sin rúbrica'}</a></dd></div></dl>`);
  const colaPanel = panel(`Cola de correcciones (${cola.length})`, 'ok', cola.length
    ? `<ul class="lista-simple">${cola.slice(0, 5).map(e => `<li><span class="cuadro">${ico('archivo', 'p')}</span><a class="texto" href="#alumno/${esc(e.id)}/piezas"><b>${esc(e.quien)}</b><small>Entrega · ${esc(cuando(e.recibida || e.creado))}</small></a></li>`).join('')}</ul>`
    : '<p class="vacio">No hay entregas esperando corrección.</p>');

  const eventos = [
    ...B.entregas.filter(e => e.proyecto_id === id).map(e => ({ f: e.recibida || e.creado, i: 'subir', tono: '', quien: e.quien, que: 'Entrega recibida', extra: e.nombre_archivo, id: e.id })),
    ...corrs.map(c => ({ f: c.creado || c.fecha, i: 'check', tono: 'ok', quien: c.entrega.quien, que: c.estado === 'superada' ? 'Corrección anterior' : 'Entrega corregida', extra: c.nota != null ? `Calificación: ${nota(c.nota)}` : c.nota_texto, id: c.entrega.id }))
  ].sort((a, b) => (Date.parse(b.f) || 0) - (Date.parse(a.f) || 0)).slice(0, 5);
  const actividad = panel('Actividad reciente', 'reloj', eventos.length
    ? `<ul class="lista-simple">${eventos.map(v => `<li><span class="cuadro ${v.tono}">${ico(v.i, 'p')}</span><a class="texto" href="#alumno/${esc(v.id)}/historial"><b>${esc(v.quien)}</b> · ${esc(v.que)}${v.extra ? `<small>${esc(v.extra)}</small>` : ''}</a><span class="suave">${esc(cuando(v.f))}</span></li>`).join('')}</ul>`
    : '<p class="vacio">Todavía no hay actividad.</p>');

  const rejilla = h('<div class="proyecto-rejilla"><div></div><div></div></div>');
  // sin plano no se puede corregir a nadie: se pide aquí, una sola vez
  const faltan = await faltaBaseProyecto(p).catch(() => []);
  if (faltan.length) {
    const aviso = h(`<div class="alerta" role="alert">${ico('aviso')}<span>Este proyecto todavía no tiene su plano: sin él no se puede corregir a ningún alumno.</span><button type="button" class="b p">${ico('subir', 'p')}Subirlo ahora</button></div>`);
    $('button', aviso).onclick = () => subirBaseProyecto(p, faltan, () => pintar(true));
    out.push(aviso);
  }
  rejilla.children[0].append(tablaAlumnos(8));
  rejilla.children[1].append(colaPanel, info, actividad);
  return [...out, cifras, rejilla];
};

const tablaSimple = (cabeceras, filas) => `<div class="tabla-caja"><table><thead><tr>${cabeceras.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>`;
const GRAVEDAD_TXT = g => ({ grave: 'Alta', medio: 'Media', leve: 'Baja' })[g] ? `<span class="gravedad ${({ grave: 'Alta', medio: 'Media', leve: 'Baja' })[g]}">${({ grave: 'Alta', medio: 'Media', leve: 'Baja' })[g]}</span>` : '';

async function rubricaProyecto(p) {
  const id = p.id;
  const [archivos, rubrica, criterios, errores] = await Promise.all([
    pedir(db.from('proyecto_archivos').select('nombre, ruta_almacen').eq('proyecto_id', id).eq('tipo', 'rubrica')),
    pedir(db.from('rubrica_apartados').select('apartado, que_mide, puntos, reparto').eq('proyecto_id', id).order('orden')),
    pedir(db.from('criterios').select('texto').eq('proyecto_id', id).order('orden')),
    pedir(db.from('catalogo_errores').select('pieza, error, como_arreglar, gravedad_habitual').eq('proyecto_id', id).order('orden'))
  ]);
  const reglas = await panelReglas(p, () => pintar(true));
  return [
    panelPuntos(p, archivos),
    ...(reglas ? [reglas] : []),
    ...(rubrica.length ? [panel('Rúbrica leída en el PC', 'rejilla', tablaSimple(['Apartado', 'Qué mide', 'Puntos', 'Reparto'], rubrica.map(r => `<tr><td>${esc(r.apartado)}</td><td>${esc(r.que_mide)}</td><td>${esc(nota(r.puntos))}</td><td>${esc(r.reparto)}</td></tr>`)))] : []),
    panel('Criterios del proyecto', 'birrete', criterios.length ? `<ul class="md">${criterios.map(c => `<li>${esc(c.texto)}</li>`).join('')}</ul>` : '<p class="vacio">Ninguno.</p>'),
    panel('Errores aprendidos', 'bombilla', errores.length ? tablaSimple(['Pieza', 'Error', 'Cómo se arregla', 'Gravedad'], errores.map(e => `<tr><td>${esc(e.pieza)}</td><td>${esc(e.error)}</td><td>${esc(e.como_arreglar)}</td><td>${GRAVEDAD_TXT(e.gravedad_habitual)}</td></tr>`)) : '<p class="vacio">Ninguno.</p>')
  ];
}

async function recursosProyecto(p) {
  const id = p.id;
  const [piezas, archivos] = await Promise.all([
    pedir(db.from('piezas_plano').select('numero, denominacion, cantidad, material, hoja, operaciones, volumen_referencia, notas, cotas_plano(orden, cota, valor, que_mide, donde, duda)').eq('proyecto_id', id).order('orden')),
    pedir(db.from('proyecto_archivos').select('id, tipo, nombre, ruta_almacen, bytes').eq('proyecto_id', id).order('nombre'))
  ]);
  // Enlaces que caducan en una hora: el almacén es privado
  const enlaces = await Promise.all(archivos.map(async a => (await db.storage.from('proyectos').createSignedUrl(a.ruta_almacen, 3600)).data?.signedUrl));
  const ficheros = h('<div></div>');
  for (const [tipo, t] of Object.entries(TIPOS_PROYECTO)) {
    const deTipo = archivos.map((a, i) => [a, enlaces[i]]).filter(([a]) => a.tipo === tipo);
    const lista = h(`<div><h4>${esc(t.nombre)}</h4><ul class="lista-simple"></ul></div>`);
    for (const [a, enlace] of deTipo) {
      const li = h(`<li><span class="cuadro">${ico('archivo', 'p')}</span><span class="texto">${enlace ? `<a href="${esc(enlace)}" target="_blank" rel="noopener"><b>${esc(a.nombre)}</b></a>` : `<b>${esc(a.nombre)}</b> <small>no disponible</small>`}<small>${(Number(a.bytes || 0) / 1048576).toFixed(1)} MB</small></span><button type="button" class="b chico">${ico('papelera', 'p')}Quitar</button></li>`);
      const quitar = $('button', li);
      quitar.onclick = () => quitarArchivoProyecto(a, quitar);
      $('ul', lista).append(li);
    }
    if (!deTipo.length) $('ul', lista).append(h(`<li class="vacio">${tipo === 'rubrica' ? 'Sin rúbrica.' : tipo === 'plano' ? 'Sin plano no se puede corregir: súbelo para poder corregir a los alumnos.' : 'Sin modelo de referencia se corrige igual, pero no se comprueban las medidas ni sale nota.'}</li>`));
    ficheros.append(lista);
  }
  const subirArch = h(`<button type="button" class="b p">${ico('subir', 'p')}Subir archivos</button>`);
  subirArch.onclick = () => subirArchivosProyecto(p);
  ficheros.prepend(h('<div class="herramientas"></div>'));
  ficheros.firstChild.append(subirArch);
  // los otros tipos que hubiera (p. ej. imágenes sacadas del plano) se listan aparte, sin botón
  const otros = archivos.filter(a => !TIPOS_PROYECTO[a.tipo]);
  if (otros.length) ficheros.append(h(`<p class="suave">Otros: ${otros.map(a => esc(a.nombre)).join(', ')}</p>`));
  const det = piezas.map(z => `<details class="pliegue"><summary>${esc(z.numero)} ${esc(z.denominacion)}</summary>
    <p class="suave">${[['Cantidad', z.cantidad], ['Material', z.material], ['Hoja', z.hoja], ['Volumen', z.volumen_referencia]].filter(x => x[1]).map(x => `${x[0]}: ${esc(x[1])}`).join(' · ')}</p>
    ${z.operaciones ? `<p><b>Operaciones:</b> ${esc(z.operaciones)}</p>` : ''}
    ${z.cotas_plano?.length ? tablaSimple(['Cota', 'Valor', 'Qué mide', 'Dónde'], [...z.cotas_plano].sort((a, b) => a.orden - b.orden).map(c => `<tr><td>${c.duda ? ico('aviso', 'p') + ' ' : ''}${esc(c.cota)}</td><td>${esc(c.valor)}</td><td>${esc(c.que_mide)}</td><td>${esc(c.donde)}</td></tr>`)) : ''}
    ${z.notas ? `<p>${esc(z.notas)}</p>` : ''}</details>`).join('');
  return [panel('Archivos', 'archivo', ficheros), panel(`Piezas del plano (${piezas.length})`, 'cubo', det || '<p class="vacio">Ninguna.</p>')];
}

VISTAS.clases = async ([id]) => {
  const B = await base();
  const sinClase = B.proyectos.filter(p => !p.grupo);
  const proyectosDe = c => B.proyectos.filter(p => (p.grupo?.id || 'sin') === c);

  /* ---- Dentro de una clase: sus proyectos ---- */
  if (id) {
    const g = B.G.get(id);
    if (!g && id !== 'sin') return [vacio('Esa clase ya no existe.', 'centro')];
    const lista = proyectosDe(id);
    const alumnos = B.alumnos.filter(a => id === 'sin' ? !a.grupo_id : a.grupo_id === id);
    const nuevo = g ? h(`<button type="button" class="b p">${ico('sumar', 'p')}Nuevo proyecto</button>`) : null;
    if (nuevo) nuevo.onclick = () => nuevoProyectoEn(g);
    const cab = cabeceraPagina('birrete', g ? g.nombre : 'Sin clase',
      g ? `${plural(lista.length, 'proyecto', 'proyectos')} · ${plural(alumnos.length, 'alumno', 'alumnos')}` : 'Proyectos que todavía no están en ninguna clase. Puedes moverlos desde su página.', nuevo, g ? botonMas([{ t: 'Eliminar clase', i: 'papelera', peligro: true, fn: () => eliminarClase(g) }]) : null);
    if (g) lapiz(cab, 'Cambiar el nombre de la clase', () => cambiarNombre('grupos', g.id, g.nombre, 'Nombre de la clase'));
    const rejilla = h('<div class="rejilla"></div>');
    rejilla.append(...(lista.length ? lista.map(p => fichaProyecto(B, p, false)) : [vacio(g ? 'Esta clase todavía no tiene proyectos. Crea el primero con «Nuevo proyecto».' : 'No hay proyectos sin clase.')]));
    return [migas([['Clases', '#clases', 'birrete'], [g ? g.nombre : 'Sin clase', null, 'birrete']]), cab, rejilla];
  }

  /* ---- Todas las clases ---- */
  const nueva = h(`<button type="button" class="b p">${ico('sumar', 'p')}Nueva clase</button>`);
  nueva.onclick = nuevaClase;
  const cab = cabeceraPagina('birrete', 'Clases', 'Entra en una clase para ver sus proyectos.', nueva);
  const rejilla = h('<div class="rejilla"></div>');
  const ficha = (g, nombre, lista, alumnos) => {
    const corregidos = B.trabajos.filter(t => lista.some(p => p.id === t.proyecto_id) && t.corr).length;
    return h(`<a class="ficha" href="#clases/${esc(g)}"><b>${ico('birrete', 'g')}${esc(nombre)}</b>
      <small>${plural(lista.length, 'proyecto', 'proyectos')} · ${plural(alumnos, 'alumno', 'alumnos')}</small>
      <small>${plural(corregidos, 'trabajo corregido', 'trabajos corregidos')}</small></a>`);
  };
  for (const g of B.grupos) rejilla.append(ficha(g.id, g.nombre, proyectosDe(g.id), B.alumnos.filter(a => a.grupo_id === g.id).length));
  if (sinClase.length) rejilla.append(ficha('sin', 'Sin clase', sinClase, B.alumnos.filter(a => !a.grupo_id).length));
  if (!rejilla.children.length) rejilla.append(vacio('Todavía no hay clases. Crea la primera con «Nueva clase»: te pido su primer proyecto y su plano (el modelo de referencia y la rúbrica son opcionales).'));
  return [cab, rejilla];
};

/* ---------------- Correcciones ---------------- */
function tablaCorrecciones(corrs) {
  return listado({
    nombre: 'Correcciones', filas: corrs, porPagina: 25, pista: 'Buscar alumno o proyecto…',
    texto: c => `${c.entrega?.quien} ${c.entrega?.codigo} ${c.entrega?.proyecto?.nombre} ${c.entrega?.clase} ${c.entrega?.nombre_archivo}`,
    filtro: { nombre: 'Ver', inicial: 'actuales', opciones: [['actuales', 'Actuales'], ['graves', 'Con fallos graves'], ['dudas', 'Con dudas'], ['', 'Todas las versiones']], pasa: (c, o) => !o || (o === 'actuales' ? c.estado !== 'superada' : c.estado !== 'superada' && c[o] > 0) },
    columnas: [
      { t: 'Alumno', valor: c => c.entrega?.quien || '', pinta: c => celdaAlumno(c.entrega?.quien || 'Sin alumno', c.entrega?.codigo, !!c.entrega?.alumno?.nombre, `#correcciones/${c.id}`) },
      { t: 'Proyecto', valor: c => c.entrega?.proyecto?.nombre || '', pinta: c => `${esc(c.entrega?.proyecto?.nombre || '—')}<br><span class="suave">${esc(c.entrega?.clase || '')}</span>` },
      { t: 'Nota', valor: c => c.nota ?? -1, pinta: c => c.nota != null ? `<span class="nota-chip">${esc(nota(c.nota))}</span>` : '<span class="suave">—</span>' },
      { t: 'Fallos', valor: c => (c.graves || 0) * 10000 + (c.medios || 0) * 100 + (c.leves || 0), pinta: c => `<div class="fallos-fila">${franja(c)}<span>${esc(textoFallos(c))}${c.dudas > 0 ? ` · ${plural(Number(c.dudas), 'duda', 'dudas')}` : ''}</span></div>` },
      { t: 'Fecha', clase: 'menos', valor: c => c.fecha || '', pinta: c => `${esc(cuando(c.fecha))}${c.estado === 'superada' ? '<br><span class="suave">Versión antigua</span>' : ''}` }
    ],
    alPulsar: c => { location.hash = '#correcciones/' + c.id; },
    nadaTxt: 'Todavía no hay correcciones.'
  });
}

VISTAS.correcciones = async ([id]) => {
  const B = await base();
  if (id) {
    const c = B.correcciones.find(x => x.id === id);
    if (!c?.entrega) return [vacio('Esa corrección ya no existe.', 'centro')];
    return VISTAS.alumno([c.entrega.id, 'correccion'], id);
  }
  return [cabeceraPagina('ok', 'Correcciones', 'Pulsa una para verla fallo por fallo.'), tablaCorrecciones(B.correcciones)];
};

/* ---------------- Criterios (lo aprendido) ---------------- */
let tipoAprendizaje = '';
VISTAS.aprendizajes = async () => {
  const [B, ap, frecuentes] = await Promise.all([base(), aprendizajes(),
    pedir(db.from('errores_frecuentes').select('error, pieza, gravedad_habitual, veces').order('veces', { ascending: false }).limit(10))]);
  const tipos = [['', 'Todos'], ['profesor', 'Criterios del profesor'], ['proyecto', 'De cada proyecto'], ['inventor', 'Conocimiento de Inventor']];
  const barra = h('<div class="pestanas" role="tablist" aria-label="Tipo de criterio"></div>');
  const busca = h(`<div class="herramientas" style="margin-bottom:12px"><label class="buscar">${ico('buscar', 'p')}<span class="sr">Buscar criterio</span><input type="search" placeholder="Buscar criterio…" autocomplete="off"></label>
    <select aria-label="Proyecto"><option value="">Todos los proyectos</option>${B.proyectos.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></div>`);
  const zona = h('<div class="rejilla" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:0 12px;align-items:start"></div>');
  const mas = h('<p></p>');
  let cuantos = 30;
  const llenar = () => {
    const q = $('input', busca).value.trim().toLowerCase(), p = $('select', busca).value;
    const v = ap.filter(a => (!tipoAprendizaje || a.tipo === tipoAprendizaje) && (!p || a.proyecto_id === p) && (!q || `${a.titulo} ${a.texto} ${a.pieza || ''}`.toLowerCase().includes(q)));
    zona.replaceChildren(...v.slice(0, cuantos).map(a => h(`<article class="aprendizaje entero">${tarjetaAprendizaje(a, B, true)}</article>`)));
    if (!v.length) zona.replaceChildren(vacio(ap.length ? 'No hay nada con ese filtro.' : 'Todavía no hay criterios guardados.'));
    mas.replaceChildren();
    if (v.length > cuantos) {
      const b = h(`<button type="button" class="b">Ver más (${v.length - cuantos})</button>`);
      b.onclick = () => { cuantos += 30; llenar(); };
      mas.append(b);
    }
  };
  for (const [k, n] of tipos) {
    const b = h(`<button type="button" role="tab" aria-selected="${k === tipoAprendizaje}">${esc(n)}</button>`);
    b.onclick = () => { tipoAprendizaje = k; cuantos = 30; $$('button', barra).forEach(x => x.setAttribute('aria-selected', x === b)); llenar(); };
    barra.append(b);
  }
  $('input', busca).oninput = () => { cuantos = 30; llenar(); };
  $('select', busca).onchange = () => { cuantos = 30; llenar(); };
  llenar();
  const maximo = Math.max(1, ...frecuentes.map(e => Number(e.veces) || 0));
  const color = { grave: 'var(--mal)', medio: 'var(--aviso)', leve: '#EAB308' };
  const ranking = panel('Errores que más se repiten', 'barras', frecuentes.length
    ? `<ol class="lista-simple">${frecuentes.map(e => `<li><span class="texto">${esc(e.error)}${e.pieza ? `<small>${esc(e.pieza)}</small>` : ''}</span>${GRAVEDAD_TXT(e.gravedad_habitual)}<span class="suave">${plural(Number(e.veces), 'vez', 'veces')}</span>
        <div class="reparto"><i style="width:${Math.round(100 * (Number(e.veces) || 0) / maximo)}%;background:${color[e.gravedad_habitual] || 'var(--suave)'}"></i></div></li>`).join('')}</ol>`
    : '<p class="vacio">Todavía no hay errores guardados.</p>');
  ranking.style.marginTop = '14px';
  return [cabeceraPagina('libro', 'Criterios', 'Lo que se tiene en cuenta al corregir.'),
    barra, busca, zona, mas, ranking];
};

/* ---------------- Recursos y rúbricas ---------------- */
VISTAS.recursos = async () => {
  const [B, criterios, generales] = await Promise.all([base(),
    pedir(db.from('criterios').select('texto').is('proyecto_id', null).order('orden')),
    pedir(db.from('catalogo_errores').select('error, como_arreglar, gravedad_habitual').is('proyecto_id', null).order('orden'))]);
  return [cabeceraPagina('libro', 'Recursos y rúbricas', 'Planos, rúbricas y criterios que se reutilizan.'),
    panel('Por proyecto', 'capas', B.proyectos.length ? `<ul class="lista-simple">${B.proyectos.map(p => `<li><span class="cuadro">${ico('capas', 'p')}</span><span class="texto"><b>${esc(p.nombre)}</b><small>${esc(p.se_reconoce_por || '')}</small></span><a class="b chico" href="#proyectos/${esc(p.id)}/rubrica">Rúbrica</a><a class="b chico" href="#proyectos/${esc(p.id)}/recursos">Planos y archivos</a></li>`).join('')}</ul>` : '<p class="vacio">Todavía no hay proyectos.</p>'),
    panel('Criterios generales', 'birrete', criterios.length ? `<ul class="md">${criterios.map(c => `<li>${esc(c.texto)}</li>`).join('')}</ul>` : '<p class="vacio">Ninguno.</p>'),
    panel('Errores generales de Inventor', 'bombilla', generales.length ? tablaSimple(['Error', 'Cómo se arregla', 'Gravedad'], generales.map(e => `<tr><td>${esc(e.error)}</td><td>${esc(e.como_arreglar)}</td><td>${GRAVEDAD_TXT(e.gravedad_habitual)}</td></tr>`)) : '<p class="vacio">Ninguno.</p>')];
};

/* ---------------- Ajustes ---------------- */
VISTAS.ajustes = async () => {
  const pc = await estadoPC();
  const cuenta = panel('Tu cuenta', 'usuario', `<dl class="info"><div>${ico('usuario', 'p')}<dt>Nombre</dt><dd>${esc(YO.nombre)}</dd></div><div>${ico('archivo', 'p')}<dt>Correo</dt><dd>${esc(YO.correo)}</dd></div></dl>`);
  const renombrar = h(`<button type="button" class="b">${ico('lapiz', 'p')}Cambiar mi nombre</button>`);
  renombrar.onclick = cambiarMiNombre;
  const salir = h(`<button type="button" class="b">${ico('salir', 'p')}Cerrar sesión</button>`);
  salir.onclick = cerrarSesion;
  const privacidad = h(`<button type="button" class="b">${ico('info', 'p')}Tus datos y la privacidad</button>`);
  privacidad.onclick = verPrivacidad;
  const borrar = h(`<button type="button" class="b peligro">${ico('mal', 'p')}Borrar mi cuenta</button>`);
  borrar.onclick = borrarCuenta;
  cuenta.append(h('<div class="herramientas"></div>'));
  $('.herramientas', cuenta).append(renombrar, salir, privacidad, borrar);
  cuenta.append(h('<p class="suave">Si no usas la web en 2 horas, la sesión se cierra sola.</p>'));
  const apariencia = panel('Apariencia', 'sol');
  const modo = h('<label class="casilla"><input type="checkbox">Modo oscuro (se recuerda en este ordenador)</label>');
  $('input', modo).checked = temaOscuro();
  $('input', modo).onchange = e => ponerTema(e.target.checked);
  apariencia.append(modo);
  // Consumo de la nota con IA (si el servidor ya tiene el control de consumo; si no, no se enseña nada)
  const { data: ia } = await db.rpc('mi_consumo_ia').then(r => r, () => ({}));
  const consumo = ia ? panel('Corrección con IA', 'info', `<p>Hoy: <b>${esc(ia.hoy)}</b> de ${esc(ia.tope_dia)} · Este mes: <b>${esc(ia.mes)}</b></p>
    ${!ia.activa || ia.agotado ? '<p class="error">La IA no está disponible ahora mismo. La nota por reglas sigue funcionando igual.</p>' : ia.aviso ? '<p class="suave">Aviso: la web está cerca de su límite de gasto en IA de este mes. Si se agota, la nota seguirá saliendo por reglas.</p>' : ''}
    <p class="suave">La IA propone los fallos y la nota con tu rúbrica, el plano y lo que le has enseñado; tú la confirmas. Si no está disponible, la nota sale por reglas.</p>`) : null;
  return [cabeceraPagina('ajustes', 'Ajustes', 'Tu cuenta y la aplicación.'), cuenta, apariencia, ...(consumo ? [consumo] : []),
    panel('PC con Inventor', 'ajustes', `<p>${pc.vivo ? `<span class="insig ok">${ico('check')}Encendido</span> ${esc(pc.nombre)} está cogiendo trabajos.` : `<span class="insig gris">${ico('reloj')}Apagado</span> ${pc.ultimo ? 'Visto por última vez: ' + esc(hora(pc.ultimo)) : 'Todavía no se ha conectado ninguno.'}`}</p>
      <p class="suave">Consultar las correcciones no necesita el PC. Analizar una entrega nueva sí.</p>`),
    panel('Más', 'rejilla', `<ul class="lista-simple"><li><span class="texto"><b>Análisis automático</b><small>Lo que Inventor sacó de cada entrega.</small></span><a class="b chico" href="#analisis">Abrir</a></li><li><span class="texto"><b>Trabajos del PC</b><small>Lo que está esperando, en marcha o terminado.</small></span><a class="b chico" href="#trabajos">Abrir</a></li></ul>`)];
};

/* ---------------- Análisis automático ---------------- */
VISTAS.analisis = async ([id]) => {
  const B = await base();
  if (!id) {
    const l = await pedirTodo(() => db.from('analisis').select('id, fecha, entrega_id, analisis_piezas(count), analisis_ensamblajes(count)').order('fecha', { ascending: false }).order('id'));
    return [cabeceraPagina('ajustes', 'Análisis', 'Lo que Inventor sacó de cada entrega.'), listado({
      nombre: 'Análisis', filas: l, pista: 'Buscar alumno, proyecto o entrega…',
      texto: a => { const e = B.E.get(a.entrega_id); return `${e?.quien} ${e?.codigo} ${e?.proyecto?.nombre} ${e?.nombre_archivo}`; },
      columnas: [
        { t: 'Proyecto', valor: a => B.E.get(a.entrega_id)?.proyecto?.nombre || '', pinta: a => `<a class="nombre" href="#analisis/${esc(a.id)}">${esc(B.E.get(a.entrega_id)?.proyecto?.nombre || 'Sin proyecto')}</a>` },
        { t: 'Alumno', valor: a => B.E.get(a.entrega_id)?.quien || '', pinta: a => esc(B.E.get(a.entrega_id)?.quien || '—') },
        { t: 'Entrega', clase: 'menos', pinta: a => esc(B.E.get(a.entrega_id)?.nombre_archivo || '—') },
        { t: 'Piezas', pinta: a => `${Number(a.analisis_piezas?.[0]?.count ?? 0)} · ${plural(Number(a.analisis_ensamblajes?.[0]?.count ?? 0), 'ensamblaje', 'ensamblajes')}` },
        { t: 'Fecha', valor: a => a.fecha || '', pinta: a => esc(cuando(a.fecha)) }
      ],
      alPulsar: a => { location.hash = '#analisis/' + a.id; }, nadaTxt: 'Todavía no hay análisis.'
    })];
  }
  const [[a], piezas, ens] = await Promise.all([
    pedir(db.from('analisis').select('fecha, patrones, entrega_id').eq('id', id).limit(1)),
    pedir(db.from('analisis_piezas').select('archivo, part_number, material, volumen_cm3, n_operaciones, nota_preliminar, avisos, arbol, geometria').eq('analisis_id', id).order('archivo')),
    pedir(db.from('analisis_ensamblajes').select('archivo, n_ocurrencias, n_restricciones, n_uniones, informe').eq('analisis_id', id).order('archivo'))
  ]);
  // un enlace viejo a algo que ya se ha borrado: se dice en palabras normales
  if (!a) return [h('<p class="vacio">Ese análisis ya no existe. <a href="#analisis">Ver todos</a></p>')];
  const e = B.E.get(a.entrega_id);
  const out = [migas([['Análisis', '#analisis', 'ajustes'], [e?.quien || 'Entrega', null, 'archivo']]),
    cabeceraPagina('ajustes', `${e?.proyecto?.nombre || 'Análisis'} · ${e?.quien || 'sin alumno'}`, `${e?.nombre_archivo || ''} · ${fecha(a.fecha)}`,
      e ? `<a class="b" href="#alumno/${esc(e.id)}/piezas">${ico('cubo', 'p')}Ver la corrección</a>` : null)];
  if (a.patrones?.length) out.push(panel('Se repite', 'aviso', `<ul class="md">${a.patrones.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`));
  const caja = panel(`Piezas (${piezas.length})`, 'cubo', `<div class="herramientas" style="margin-bottom:10px"><label class="buscar">${ico('buscar', 'p')}<span class="sr">Buscar pieza</span><input type="search" placeholder="Buscar pieza…" autocomplete="off"></label><label class="casilla"><input type="checkbox">Solo con avisos</label></div>`,
    `<div>${piezas.map(p => `<details class="pliegue" data-avisos="${p.avisos?.length || 0}"><summary>${esc(p.part_number || p.archivo)}${p.avisos?.length ? ` · <span class="insig aviso">${plural(p.avisos.length, 'aviso', 'avisos')}</span>` : ''}</summary>
      <p class="suave">${esc(p.archivo)} · ${esc(p.material)} · ${p.volumen_cm3 ?? '?'} cm³ · ${p.n_operaciones ?? '?'} operaciones · nota preliminar ${esc(p.nota_preliminar ?? '—')}</p>
      ${p.avisos?.length ? `<ul>${p.avisos.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}
      ${p.geometria ? `<pre class="log">${esc(p.geometria)}</pre>` : ''}
      ${p.arbol?.length ? `<pre class="log">${esc(p.arbol.join('\n'))}</pre>` : ''}</details>`).join('') || '<p class="vacio">Sin piezas.</p>'}</div>`);
  const buscar = $('input[type=search]', caja), solo = $('input[type=checkbox]', caja);
  const filtrar = () => {
    const q = buscar.value.trim().toLowerCase();
    $$('details', caja).forEach(d => { d.hidden = (!!q && !$('summary', d).textContent.toLowerCase().includes(q)) || (solo.checked && d.dataset.avisos === '0'); });
  };
  buscar.oninput = filtrar; solo.onchange = filtrar;
  out.push(caja, panel(`Ensamblajes (${ens.length})`, 'capas', ens.map(x => `<details class="pliegue"><summary>${esc(x.archivo)}</summary>
    <p class="suave">${x.n_ocurrencias ?? '?'} componentes · ${x.n_restricciones ?? '?'} restricciones · ${x.n_uniones ?? '?'} uniones</p><pre class="log">${esc(x.informe)}</pre></details>`).join('') || '<p class="vacio">Sin ensamblajes.</p>'));
  return out;
};

/* ---------------- Trabajos del PC ---------------- */
const abiertos = new Set();   // trabajos desplegados, para no cerrarlos al refrescar
VISTAS.trabajos = async () => {
  const [l, pc] = await Promise.all([
    pedir(db.from('trabajos').select('id, titulo, script, estado, creado, empezado, terminado, error, salida, resultado').order('creado', { ascending: false }).limit(50)),
    estadoPC()
  ]);
  const aviso = h(`<p class="alerta">${ico(pc.vivo ? 'ok' : 'reloj')}<span>${pc.vivo ? `El PC ${esc(pc.nombre)} está encendido y cogiendo trabajos.` : 'El PC con Inventor está apagado (o la app cerrada). Lo que esté «Esperando» se hará cuando se encienda.'}</span></p>`);
  const cuerpo = h('<section class="panel"></section>');
  if (!l.length) cuerpo.append(vacio('No hay trabajos.'));
  const ultimo = l.find(t => t.estado === 'ok' && t.resultado?.entrega_id);
  for (const t of l) {
    const abierto = t.estado === 'pendiente' || t.estado === 'en_curso';
    const ver = t.estado === 'ok' && t.resultado?.entrega_id ? `<p><a class="b p" href="#alumno/${esc(t.resultado.entrega_id)}/correccion">Ver la corrección y descargarla</a></p>` : '';
    // Sin el texto técnico del PC: en marcha se ve el progreso paso a paso; al acabar, cuánto tardó y la corrección
    const ini = Date.parse(t.empezado), fin = Date.parse(t.terminado);
    const duro = !abierto && ini && fin && fin >= ini ? `<p class="suave">${t.estado === 'ok' ? 'Terminó' : 'Paró'} tras ${enTiempo(fin - ini)}.</p>` : '';
    // si algo falla y no hay un motivo claro, el texto técnico queda recogido para quien lo necesite
    const tecnico = t.estado === 'error' && t.salida ? `<details class="pliegue"><summary class="suave">Detalles técnicos</summary><pre class="log">${esc(t.salida)}</pre></details>` : '';
    const d = h(`<details class="pliegue"><summary>${insigniaDe(ESTADO_TRABAJO, t.estado)} ${esc(t.titulo || t.script)} <span class="suave">${esc(hora(t.creado))}</span></summary>
      ${abierto ? htmlProgreso(t, true) : ''}${duro}${ver}${t.error ? `<p class="error">${esc(t.error)}</p>` : ''}${tecnico}
      ${abierto ? '<p><button type="button" class="b">Cancelar</button></p>' : ''}</details>`);
    if (abiertos.has(t.id) || abierto || t === ultimo) d.open = true;   // lo que está en marcha se ve desplegado, con su progreso
    d.ontoggle = () => { if (d.open) abiertos.add(t.id); else abiertos.delete(t.id); };
    const b = $('button', d);
    if (b) b.onclick = async () => {
      b.disabled = true;
      const cambio = { estado: 'cancelado' };
      if (t.estado === 'pendiente') cambio.terminado = new Date().toISOString();
      try { await pedir(db.from('trabajos').update(cambio).eq('id', t.id).in('estado', ['pendiente', 'en_curso'])); await pintar(true); }
      catch (e) { b.disabled = false; alert(e.message); }
    };
    cuerpo.append(d);
  }
  return [cabeceraPagina('reloj', 'Trabajos', 'Se actualiza solo.'), aviso, cuerpo];
};

/* ---------------- PC con Inventor: descargar el programa (a esta página lleva el cuadro «PC con Inventor» cuando está apagado) ---------------- */
VISTAS.pc = async () => {
  const pc = await estadoPC();
  const bajar = h(`<button type="button" class="b p grande">${ico('descargar', 'p')}Descargar para Windows</button>`);
  bajar.onclick = () => descargarPrograma(bajar);
  const cuerpo = h(`<section class="panel"><div class="herramientas"></div><div class="md" style="margin-top:18px"><ol>
    <li>Pulsa <b>Descargar para Windows</b>.</li>
    <li>Abre el zip y haz doble clic en <b>INSTALAR.bat</b>.</li>
    <li>Espera a que acabe. El cuadro «PC con Inventor» pasará a «Encendido».</li></ol>
    <p class="suave">Hace falta Windows con Autodesk Inventor. Si Windows avisa, pulsa «Más información» y «Ejecutar de todas formas».</p></div></section>`);
  $('.herramientas', cuerpo).append(bajar);
  return [cabeceraPagina('cubo', 'PC con Inventor', pc.vivo ? 'Tu PC con Inventor está encendido.' : 'Todavía no hay ningún PC con Inventor encendido.'), cuerpo];
};
