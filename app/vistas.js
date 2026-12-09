// El resto de pantallas: inicio, proyecto, clases, correcciones, aprendizajes, recursos, ajustes, análisis y trabajos.
'use strict';
const ESTADO_TRABAJO = { pendiente: ['Esperando', 'gris', 'reloj'], en_curso: ['En marcha', 'azul', 'rotar'], ok: ['Hecho', 'ok', 'check'], error: ['Error', 'mal', 'mal'], cancelado: ['Cancelado', 'gris', 'mal'], interrumpido: ['Interrumpido', 'aviso', 'aviso'] };
const media = l => l.length ? (Math.round(10 * l.reduce((s, n) => s + Number(n), 0) / l.length) / 10) : null;
const tanto = (n, total) => total ? `${Math.round(100 * n / total)} % del total` : '';
const claveAlumno = e => e.alumno_id || e.id;
const cabeceraPagina = (icono, nombre, sub, ...acciones) => titulo(icono, nombre, sub, ...acciones);
const tarjetaAprendizaje = (a, B, entero) => {
  const origen = a.tipo === 'profesor' ? 'Criterio del profesor' : a.tipo === 'inventor' ? 'Conocimiento de Inventor' : `Proyecto: ${B.P.get(a.proyecto_id)?.nombre || '?'}`;
  return `<span class="cuadro">${ico(a.clase === 'Criterio' ? 'birrete' : 'bombilla', 'p')}</span><div><h4>${esc(a.titulo)}</h4>${a.texto && a.texto !== a.titulo ? `<p>${esc(a.texto)}</p>` : ''}
    <small><span>${esc(origen)}</span>${a.pieza ? `<span>${esc(a.pieza)}</span>` : ''}${a.fecha ? `<span>${esc(cuando(a.fecha))}</span>` : ''}</small></div>`;
};

/* ---------------- Inicio ---------------- */
let elegidaInicio = null, buscaInicio = '', filtroInicio = '';

VISTAS.inicio = async () => {
  const [B, ap] = await Promise.all([base(), aprendizajes()]);
  const corregidos = B.trabajos.filter(t => t.corr);
  const pendientes = B.trabajos.filter(t => !t.corr);
  const hoy = corregidos.filter(t => [t.corr.fecha, t.corr.creado].some(f => f && new Date(f).toDateString() === new Date().toDateString())).length;

  const nuevo = h(`<button type="button" class="b p">${ico('mas1', 'p')}Corregir una entrega</button>`);
  nuevo.onclick = () => corregirEntrega();
  const saludo = cabeceraPagina('inicio', 'Inicio', 'Tus clases y correcciones.', nuevo);

  const cifras = h('<div class="cifras"></div>');
  cifras.append(
    cifra({ icono: 'birrete', nombre: 'Mis clases', valor: B.grupos.length, sub: plural(B.alumnos.length, 'alumno', 'alumnos'), href: '#clases' }),
    cifra({ icono: 'archivo', tono: 'mal', nombre: 'Entregas pendientes', valor: pendientes.length, sub: pendientes.length ? 'Requieren corrección' : 'Todo corregido', href: '#proyectos' }),
    cifra({ icono: 'ok', tono: 'ok', nombre: 'Corregidas hoy', valor: hoy, sub: plural(corregidos.length, 'trabajo corregido', 'trabajos corregidos') + ' en total', href: '#correcciones' }),
    cifra({ icono: 'libro', nombre: 'Criterios', valor: ap.length, sub: 'Criterios y errores guardados', href: '#aprendizajes' })
  );

  // Columna 1: árbol de trabajos corregidos
  const izquierda = h(`<section class="panel"><div class="panel-cab"><h2>Corregidos</h2></div>
    <div class="herramientas"><label class="buscar">${ico('buscar', 'p')}<span class="sr">Buscar alumno o proyecto</span><input type="search" placeholder="Buscar alumno o proyecto…" autocomplete="off"></label>
    <select aria-label="Filtrar trabajos"><option value="">Todos</option><option value="graves">Con graves</option><option value="dudas">Con dudas</option></select></div>
    <div class="zona-arbol"></div></section>`);
  const centro = h(`<section class="panel" aria-live="polite"></section>`);
  const entrada = $('input', izquierda), selector = $('select', izquierda), zona = $('.zona-arbol', izquierda);
  entrada.value = buscaInicio; selector.value = filtroInicio;

  const visibles = () => corregidos.filter(t =>
    (!buscaInicio || `${t.codigo} ${t.clase} ${t.proyecto?.nombre} ${t.nombre_archivo}`.toLowerCase().includes(buscaInicio)) &&
    (!filtroInicio || t.corr[filtroInicio] > 0));
  if (!corregidos.some(t => t.id === elegidaInicio)) elegidaInicio = [...corregidos].sort((a, b) => String(b.corr.fecha).localeCompare(String(a.corr.fecha)))[0]?.id || null;

  function pintarArbol() {
    const lista = visibles();
    const ul = h('<ul class="arbol"></ul>');
    const clases = porClases(B, lista).filter(c => c.proyectos.size);
    const buscando = !!(buscaInicio || filtroInicio);
    const e = B.E.get(elegidaInicio);
    for (const c of clases) {
      const total = [...c.proyectos.values()].reduce((s, p) => s + p.trabajos.length, 0);
      ul.append(nodo({
        clave: 'h:' + c.id, texto: c.nombre, num: total, abierto: buscando || idClase(e?.grupo) === c.id,
        hijos: () => [...c.proyectos.values()].map(p => nodo({
          clave: `h:${c.id}:${p.id}`, texto: p.nombre, num: p.trabajos.length, abierto: buscando || e?.proyecto_id === p.id,
          hijos: () => p.trabajos.map(t => nodo({
            texto: `${t.codigo} — ${t.nombre_archivo || 'entrega'}`, icono: 'archivo', ok: true, actual: t.id === elegidaInicio,
            alPulsar: () => { elegidaInicio = t.id; pintarArbol(); pintarCentro(); }
          }))
        }))
      }));
    }
    zona.replaceChildren(clases.length ? ul : vacio(corregidos.length ? 'No hay nada con ese filtro.' : 'Todavía no hay trabajos corregidos.'));
  }
  entrada.oninput = () => { buscaInicio = entrada.value.trim().toLowerCase(); pintarArbol(); };
  selector.onchange = () => { filtroInicio = selector.value; pintarArbol(); };

  // Columna 2: revisión de la corrección elegida
  let turnoCentro = 0;
  async function pintarCentro() {
    const mio = ++turnoCentro;
    const lista = visibles().length ? visibles() : corregidos;
    const e = B.E.get(elegidaInicio);
    const i = lista.findIndex(t => t.id === elegidaInicio);
    const flecha = (paso, icono, etiqueta) => {
      const b = h(`<button type="button" class="b solo chico" aria-label="${etiqueta}">${ico(icono, 'p')}</button>`);
      b.disabled = !lista[i + paso];
      b.onclick = () => { elegidaInicio = lista[i + paso].id; pintarArbol(); pintarCentro(); };
      return b;
    };
    const cab = h(`<div class="panel-cab"><h2>Última corrección</h2></div>`);
    if (!e) { centro.replaceChildren(cab, vacio('Cuando haya una corrección, aquí verás su resumen.', 'centro')); return; }
    cab.append(flecha(-1, 'izquierda', 'Corrección anterior'), flecha(1, 'derecha', 'Corrección siguiente'), botonMas([
      { t: 'Abrir la corrección', i: 'ok', href: `#alumno/${e.id}/correccion` },
      { t: 'Ver las piezas', i: 'cubo', href: `#alumno/${e.id}/piezas` },
      { t: 'Ver el proyecto', i: 'capas', href: '#proyectos/' + e.proyecto_id }
    ], 'Más opciones', 'b solo chico'));
    const finalizada = e.corr.estado === 'borrador' ? '<span class="insig aviso">' + ico('reloj') + 'Borrador</span>' : '<span class="insig ok">' + ico('check') + 'Corrección finalizada</span>';
    const ficha = h(`<div class="alumno-ficha"><div class="texto">Alumno: <b>${esc(e.codigo)}</b><small>${esc(e.clase)} · ${esc(e.proyecto?.nombre || '')}</small></div>
      <span class="suave">${esc(cuando(e.corr.fecha))}</span>${finalizada}</div>`);
    centro.replaceChildren(cab, ficha, vacio('Cargando…'));
    let d;
    try { d = await detalleEntrega(e); } catch (err) { if (mio === turnoCentro) centro.replaceChildren(cab, ficha, h(`<p class="alerta">No se ha podido cargar: ${esc(err.message)}</p>`)); return; }
    if (mio !== turnoCentro) return;
    const r = recuento(d.filas);
    const malas = d.filas.filter(f => f.errores.length);
    const resumen = h(`<dl class="recuento">
        <div><dt>Nota</dt><dd>${esc(nota(e.corr.nota))}</dd></div>
        <div><dt>Piezas</dt><dd>${r.evaluadas}</dd></div>
        <div><dt>Correctas</dt><dd>${r.correctas}</dd></div>
        <div><dt>Con errores</dt><dd>${r.conErrores}</dd></div>
        ${r.sinAnotar ? `<div><dt>Sin anotar</dt><dd>${r.sinAnotar}</dd></div>` : ''}</dl>`);
    const tabla = h(`<div><h3>Piezas con errores (${malas.length})</h3>${malas.length
      ? `<div class="tabla-caja"><table><thead><tr><th>Pieza</th><th>Estado</th><th class="menos">Error detectado</th><th>Gravedad</th></tr></thead><tbody>${malas.slice(0, 5).map(f => `<tr>
          <td><a class="nombre" href="#alumno/${esc(e.id)}/piezas/${encodeURIComponent(f.nombre)}">${esc(f.nombre)}</a></td><td>${insignia(f.estado)}</td>
          <td class="menos">${esc(enTexto(f.errores[0].titulo))}${f.errores.length > 1 ? ` <span class="suave">(+${f.errores.length - 1})</span>` : ''}</td><td>${gravedad(f.estado)}</td></tr>`).join('')}</tbody></table></div>
          ${malas.length > 5 ? `<p><a class="enlace" href="#alumno/${esc(e.id)}/piezas">Ver las ${malas.length}${ico('derecha', 'p')}</a></p>` : ''}`
      : '<p class="vacio">No hay errores anotados.</p>'}</div>`);
    const consejo = d.parsed.tareas?.[0] || malas.flatMap(f => f.errores).find(x => x.arreglo)?.arreglo;
    centro.replaceChildren(cab, ficha, resumen, tabla);
    if (consejo) centro.append(h(`<section class="bloque"><div><h4>Lo primero que tiene que hacer</h4><div class="md">${markdown(consejo)}</div></div></section>`));
  }
  pintarArbol();
  pintarCentro();

  // Columna 3: últimos aprendizajes
  const derecha = h(`<section class="panel"><div class="panel-cab"><h2>Últimos criterios</h2></div></section>`);
  if (!ap.length) derecha.append(vacio('Todavía no hay criterios guardados.'));
  for (const a of ap.slice(0, 4)) derecha.append(h(`<a class="aprendizaje" href="#aprendizajes">${tarjetaAprendizaje(a, B)}</a>`));
  derecha.append(h(`<a class="b ancho" href="#aprendizajes">Ver todos (${ap.length})</a>`));

  const tres = h('<div class="tres"></div>');
  tres.append(izquierda, centro, derecha);
  return [saludo, cifras, tres];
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

async function listaProyectos() {
  const B = await base();
  const rejilla = h('<div class="rejilla"></div>');
  const fichas = B.proyectos.map(p => {
    const t = B.trabajos.filter(x => x.proyecto_id === p.id);
    return h(`<a class="ficha" href="#proyectos/${esc(p.id)}"><b>${ico('capas', 'g')}${esc(p.nombre)}</b><small>${esc(p.se_reconoce_por || '')}</small>
      <small>${plural(Number(p.piezas_plano?.[0]?.count ?? 0), 'pieza en el plano', 'piezas en el plano')}</small><small>${plural(t.length, 'entrega', 'entregas')} · ${plural(t.filter(x => x.corr).length, 'corregida', 'corregidas')}</small></a>`);
  });
  const busca = h(`<div class="herramientas" style="margin-bottom:14px"><label class="buscar">${ico('buscar', 'p')}<span class="sr">Buscar proyecto</span><input type="search" placeholder="Buscar proyecto…" autocomplete="off"></label><a class="b" href="#recursos">${ico('libro', 'p')}Recursos y rúbricas</a><button type="button" class="b p">${ico('sumar', 'p')}Nuevo proyecto</button></div>`);
  $('button', busca).onclick = nuevoProyecto;
  const llenar = () => {
    const q = $('input', busca).value.trim().toLowerCase();
    const v = fichas.filter(f => !q || f.textContent.toLowerCase().includes(q));
    rejilla.replaceChildren(...(v.length ? v : [vacio(fichas.length ? 'No hay nada con ese filtro.' : 'Todavía no hay proyectos.')]));
  };
  $('input', busca).oninput = llenar;
  llenar();
  return [cabeceraPagina('capas', 'Proyectos', 'Cada proyecto guarda sus planos, su rúbrica y lo aprendido.'), busca, rejilla];
}

VISTAS.proyectos = async ([id, tab = 'resumen']) => {
  if (!id) return listaProyectos();
  const B = await base();
  const p = B.P.get(id);
  if (!p) return [vacio('Ese proyecto ya no existe.', 'centro')];
  const trabajos = B.trabajos.filter(t => t.proyecto_id === id);
  const corrs = B.correcciones.filter(c => c.entrega?.proyecto_id === id);
  const clases = [...new Set(trabajos.map(t => t.clase))];
  const grupos = new Set(trabajos.map(t => t.grupo?.id).filter(Boolean));
  const entregados = new Set(trabajos.map(claveAlumno));
  const alumnos = [
    ...trabajos.map(t => ({ codigo: t.codigo, clase: t.clase, t, estado: estadoProyecto(t), version: B.entregas.filter(e => e.proyecto_id === id && claveAlumno(e) === claveAlumno(t)).length, nota: t.corr?.nota ?? null, actividad: t.corr?.creado || t.corr?.fecha || t.creado })),
    ...B.alumnos.filter(a => grupos.has(a.grupo_id) && !entregados.has(a.id)).map(a => ({ codigo: a.codigo, clase: B.G.get(a.grupo_id)?.nombre, estado: 'sin', version: 0, nota: null, actividad: null }))
  ].sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const hechos = trabajos.filter(t => t.corr), cola = trabajos.filter(t => !t.corr);
  const notas = hechos.map(t => t.corr.nota).filter(n => n != null);
  const url = t => `#proyectos/${id}/${t}`;
  const t = ['resumen', 'estudiantes', 'entregas', 'correcciones', 'rubrica', 'recursos'].includes(tab) ? tab : 'resumen';

  const estado = !trabajos.length ? '<span class="insig gris">' + ico('reloj') + 'Sin entregas</span>' : cola.length ? '<span class="insig azul">' + ico('reloj') + 'En curso</span>' : '<span class="insig ok">' + ico('check') + 'Al día</span>';
  const todosPdf = h(`<button type="button" class="b p">${ico('descargar', 'p')}Descargar todas las correcciones</button>`);
  todosPdf.onclick = () => descargarTodas(p, hechos, todosPdf);
  const subir = h(`<button type="button" class="b p">${ico('subir', 'p')}Subir entrega</button>`);
  subir.onclick = () => subirEntrega(p);
  const renombrar = h('<button type="button" class="b">Cambiar nombre</button>');
  renombrar.onclick = () => cambiarNombre('proyectos', p.id, p.nombre, 'Nombre del proyecto');
  const out = [
    migas([['Clases', '#clases'], ...(clases.length === 1 ? [[clases[0], '#clases']] : []), [p.nombre, null, 'capas']]),
    cabeceraPagina('cubo', p.nombre, [clases.join(', ') || 'Sin clase todavía', p.se_reconoce_por].filter(Boolean).join(' · '),
      estado, subir, renombrar, hechos.length ? todosPdf : null),
    pestanas([['resumen', 'Resumen', 'barras', url('resumen')], ['estudiantes', 'Estudiantes', 'usuarios', url('estudiantes')], ['entregas', 'Entregas', 'archivo', url('entregas')], ['correcciones', 'Correcciones', 'ok', url('correcciones')], ['rubrica', 'Rúbrica', 'rejilla', url('rubrica')], ['recursos', 'Recursos', 'capas', url('recursos')]], t)
  ];

  const tablaAlumnos = porPagina => listado({
    nombre: 'Estudiantes', icono: null, filas: alumnos, porPagina, pista: 'Buscar estudiante…',
    texto: a => `${a.codigo} ${a.clase}`,
    filtro: { nombre: 'Estado', opciones: [['', 'Todos'], ...Object.entries(ESTADO_ALUMNO).map(([k, v]) => [k, v[0]])], pasa: (a, o) => !o || a.estado === o },
    columnas: [
      { t: 'Estudiante', valor: a => a.codigo, pinta: a => a.t ? `<a class="nombre" href="#alumno/${esc(a.t.id)}/piezas">${esc(a.codigo)}</a>` : `<span>${esc(a.codigo)}</span>` },
      { t: 'Estado', valor: a => ESTADO_ALUMNO[a.estado][3], pinta: a => insigniaDe(ESTADO_ALUMNO, a.estado) },
      { t: 'Entrega', clase: 'menos', valor: a => a.version, pinta: a => a.version ? `v${a.version}` : '<span class="suave">—</span>' },
      { t: 'Nota', valor: a => a.nota ?? -1, pinta: a => a.nota != null ? `<span class="nota-chip">${esc(nota(a.nota))}</span>` : '<span class="suave">—</span>' },
      { t: 'Última actividad', clase: 'menos', valor: a => a.actividad || '', pinta: a => a.actividad ? esc(cuando(a.actividad)) : '<span class="suave">Aún sin entrega</span>' }
    ],
    alPulsar: a => { if (a.t) location.hash = `#alumno/${a.t.id}/piezas`; },
    menuFila: a => a.t ? [{ t: 'Ver las piezas', i: 'cubo', href: `#alumno/${a.t.id}/piezas` }, { t: 'Ver la corrección', i: 'ok', href: `#alumno/${a.t.id}/correccion` }, { t: 'Ver el historial', i: 'historial', href: `#alumno/${a.t.id}/historial` }] : [{ cab: 'Todavía sin entrega' }],
    nadaTxt: 'Todavía no hay estudiantes en este proyecto.'
  });

  if (t === 'estudiantes') return [...out, tablaAlumnos(25)];

  if (t === 'entregas') {
    const todas = B.entregas.filter(e => e.proyecto_id === id);
    return [...out, listado({
      nombre: 'Entregas', filas: todas, pista: 'Buscar entrega o alumno…', texto: e => `${e.nombre_archivo} ${e.codigo}`,
      columnas: [
        { t: 'Archivo', valor: e => e.nombre_archivo || '', pinta: e => `<a class="nombre" href="#alumno/${esc(e.id)}/historial">${ico('archivo')}<span>${esc(e.nombre_archivo || 'Entrega')}</span></a>` },
        { t: 'Estudiante', valor: e => e.codigo, pinta: e => esc(e.codigo) },
        { t: 'Recibida', clase: 'menos', valor: e => e.recibida || e.creado || '', pinta: e => esc(cuando(e.recibida || e.creado)) },
        { t: 'Estado', valor: e => e.corr ? 0 : 1, pinta: e => insigniaDe(ESTADO_ALUMNO, e.corr ? 'corregido' : 'entregado') }
      ],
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
    ? `<ul class="lista-simple">${cola.slice(0, 5).map(e => `<li><span class="cuadro">${ico('archivo', 'p')}</span><a class="texto" href="#alumno/${esc(e.id)}/piezas"><b>${esc(e.codigo)}</b><small>Entrega · ${esc(cuando(e.recibida || e.creado))}</small></a></li>`).join('')}</ul>`
    : '<p class="vacio">No hay entregas esperando corrección.</p>');

  const eventos = [
    ...B.entregas.filter(e => e.proyecto_id === id).map(e => ({ f: e.recibida || e.creado, i: 'subir', tono: '', quien: e.codigo, que: 'Entrega recibida', extra: e.nombre_archivo, id: e.id })),
    ...corrs.map(c => ({ f: c.creado || c.fecha, i: 'check', tono: 'ok', quien: c.entrega.codigo, que: c.estado === 'superada' ? 'Corrección anterior' : 'Entrega corregida', extra: c.nota != null ? `Calificación: ${nota(c.nota)}` : c.nota_texto, id: c.entrega.id }))
  ].sort((a, b) => (Date.parse(b.f) || 0) - (Date.parse(a.f) || 0)).slice(0, 5);
  const actividad = panel('Actividad reciente', 'reloj', eventos.length
    ? `<ul class="lista-simple">${eventos.map(v => `<li><span class="cuadro ${v.tono}">${ico(v.i, 'p')}</span><a class="texto" href="#alumno/${esc(v.id)}/historial"><b>${esc(v.quien)}</b> · ${esc(v.que)}${v.extra ? `<small>${esc(v.extra)}</small>` : ''}</a><span class="suave">${esc(cuando(v.f))}</span></li>`).join('')}</ul>`
    : '<p class="vacio">Todavía no hay actividad.</p>');

  const rejilla = h('<div class="proyecto-rejilla"><div></div><div></div></div>');
  rejilla.children[0].append(tablaAlumnos(8));
  rejilla.children[1].append(info, colaPanel);
  return [...out, cifras, rejilla, actividad];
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
  return [
    panelPuntos(p, archivos),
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
    if (!deTipo.length) $('ul', lista).append(h(`<li class="vacio">${tipo === 'rubrica' ? 'Sin rúbrica.' : tipo === 'plano' ? 'Sin planos: el PC no puede corregir sin plano ni modelo de referencia.' : 'Sin modelo de referencia: se revisan los fallos, pero no sale nota.'}</li>`));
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

/* ---------------- Clases ---------------- */
VISTAS.clases = async () => {
  const B = await base();
  const rejilla = h('<div class="rejilla"></div>');
  for (const c of porClases(B)) {
    const g = B.G.get(c.id);
    const alumnos = B.alumnos.filter(a => (a.grupo_id || 'sin') === c.id);
    const entregas = [...c.proyectos.values()].flatMap(p => p.trabajos);
    const seccion = h(`<section class="panel"><div class="panel-cab"><h2>${ico('birrete', 'g')}${esc(c.nombre)}</h2><span class="suave">${esc(g?.curso || '')}</span></div>
      <p class="suave">${plural(alumnos.length, 'alumno', 'alumnos')} · ${plural(entregas.filter(e => e.corr).length, 'trabajo corregido', 'trabajos corregidos')}</p>
      ${g ? '<p class="renombrar-fila"><button type="button" class="b chico" data-renombrar>Cambiar nombre</button></p>' : ''}
      ${[...c.proyectos.values()].map(p => `<h3 style="margin:12px 0 6px"><a href="#proyectos/${esc(p.id)}">${esc(p.nombre)}</a></h3><div class="etiquetas">${p.trabajos.map(t => `<a href="#alumno/${esc(t.id)}/piezas">${esc(t.codigo)}</a>`).join('')}</div>`).join('') || '<p class="vacio">Sin entregas todavía.</p>'}</section>`);
    const renombrar = $('[data-renombrar]', seccion);
    if (renombrar) renombrar.onclick = () => cambiarNombre('grupos', g.id, g.nombre, 'Nombre de la clase');
    rejilla.append(seccion);
  }
  if (!rejilla.children.length) rejilla.append(vacio('Todavía no hay clases.'));
  return [cabeceraPagina('birrete', 'Clases', 'Tus grupos, sus proyectos y los alumnos identificados por código.'), rejilla];
};

/* ---------------- Correcciones ---------------- */
function tablaCorrecciones(corrs) {
  return listado({
    nombre: 'Correcciones', filas: corrs, porPagina: 25, pista: 'Buscar alumno o proyecto…',
    texto: c => `${c.entrega?.codigo} ${c.entrega?.proyecto?.nombre} ${c.entrega?.clase} ${c.entrega?.nombre_archivo}`,
    filtro: { nombre: 'Ver', inicial: 'actuales', opciones: [['actuales', 'Actuales'], ['graves', 'Con fallos graves'], ['dudas', 'Con dudas'], ['', 'Todas las versiones']], pasa: (c, o) => !o || (o === 'actuales' ? c.estado !== 'superada' : c.estado !== 'superada' && c[o] > 0) },
    columnas: [
      { t: 'Alumno', valor: c => c.entrega?.codigo || '', pinta: c => `<a class="nombre" href="#correcciones/${esc(c.id)}">${esc(c.entrega?.codigo || 'Sin alumno')}</a>` },
      { t: 'Proyecto', valor: c => c.entrega?.proyecto?.nombre || '', pinta: c => `${esc(c.entrega?.proyecto?.nombre || '—')}<br><span class="suave">${esc(c.entrega?.clase || '')}</span>` },
      { t: 'Nota', valor: c => c.nota ?? -1, pinta: c => c.nota != null ? `<span class="nota-chip">${esc(nota(c.nota))}</span>` : '<span class="suave">—</span>' },
      { t: 'Fallos', valor: c => (c.graves || 0) * 10000 + (c.medios || 0) * 100 + (c.leves || 0), pinta: c => [['graves', 'mal'], ['medios', 'aviso'], ['leves', 'leve'], ['dudas', 'gris']].filter(([k]) => c[k] > 0).map(([k, t]) => `<span class="insig ${t}">${Number(c[k])} ${k}</span>`).join(' ') || '<span class="suave">Sin fallos apuntados</span>' },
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
  const salir = h(`<button type="button" class="b">${ico('salir', 'p')}Cerrar sesión</button>`);
  salir.onclick = cerrarSesion;
  const privacidad = h(`<button type="button" class="b">${ico('info', 'p')}Tus datos y la privacidad</button>`);
  privacidad.onclick = verPrivacidad;
  const borrar = h(`<button type="button" class="b peligro">${ico('mal', 'p')}Borrar mi cuenta</button>`);
  borrar.onclick = borrarCuenta;
  cuenta.append(h('<div class="herramientas"></div>'));
  $('.herramientas', cuenta).append(salir, privacidad, borrar);
  cuenta.append(h('<p class="suave">Si no usas la web en 2 horas, la sesión se cierra sola.</p>'));
  const apariencia = panel('Apariencia', 'sol');
  const modo = h('<label class="casilla"><input type="checkbox">Modo oscuro (se recuerda en este ordenador)</label>');
  $('input', modo).checked = temaOscuro();
  $('input', modo).onchange = e => ponerTema(e.target.checked);
  apariencia.append(modo);
  return [cabeceraPagina('ajustes', 'Ajustes', 'Tu cuenta y la aplicación.'), cuenta, apariencia,
    panel('PC con Inventor', 'ajustes', `<p>${pc.vivo ? `<span class="insig ok">${ico('check')}Encendido</span> ${esc(pc.nombre)} está cogiendo trabajos.` : `<span class="insig gris">${ico('reloj')}Apagado</span> ${pc.ultimo ? 'Visto por última vez: ' + esc(hora(pc.ultimo)) : 'Todavía no se ha conectado ninguno.'}`}</p>
      <p class="suave">Consultar las correcciones no necesita el PC. Analizar una entrega nueva sí.</p>`),
    panel('Todavía no se puede hacer desde la web', 'info', '<p class="suave">Cambiar el texto de una corrección, añadir criterios, crear clases, ver capturas o el modelo en 3D y las estadísticas. Los proyectos se crean en «Proyectos» y sus planos, rúbrica y modelo de referencia se suben en su página «Recursos». Las entregas se suben desde cada proyecto («Subir entrega»); el análisis lo hace el PC con Inventor.</p>'),
    panel('Más', 'rejilla', `<ul class="lista-simple"><li><span class="texto"><b>Análisis automático</b><small>Lo que Inventor sacó de cada entrega.</small></span><a class="b chico" href="#analisis">Abrir</a></li><li><span class="texto"><b>Trabajos del PC</b><small>Lo que está esperando, en marcha o terminado.</small></span><a class="b chico" href="#trabajos">Abrir</a></li></ul>`)];
};

/* ---------------- Análisis automático ---------------- */
VISTAS.analisis = async ([id]) => {
  const B = await base();
  if (!id) {
    const l = await pedirTodo(() => db.from('analisis').select('id, fecha, entrega_id, analisis_piezas(count), analisis_ensamblajes(count)').order('fecha', { ascending: false }).order('id'));
    return [cabeceraPagina('ajustes', 'Análisis', 'Lo que Inventor sacó de cada entrega.'), listado({
      nombre: 'Análisis', filas: l, pista: 'Buscar alumno, proyecto o entrega…',
      texto: a => { const e = B.E.get(a.entrega_id); return `${e?.codigo} ${e?.proyecto?.nombre} ${e?.nombre_archivo}`; },
      columnas: [
        { t: 'Proyecto', valor: a => B.E.get(a.entrega_id)?.proyecto?.nombre || '', pinta: a => `<a class="nombre" href="#analisis/${esc(a.id)}">${esc(B.E.get(a.entrega_id)?.proyecto?.nombre || 'Sin proyecto')}</a>` },
        { t: 'Alumno', valor: a => B.E.get(a.entrega_id)?.codigo || '', pinta: a => esc(B.E.get(a.entrega_id)?.codigo || '—') },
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
  const out = [migas([['Análisis', '#analisis', 'ajustes'], [e?.codigo || 'Entrega', null, 'archivo']]),
    cabeceraPagina('ajustes', `${e?.proyecto?.nombre || 'Análisis'} · ${e?.codigo || 'sin alumno'}`, `${e?.nombre_archivo || ''} · ${fecha(a.fecha)}`,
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
    const d = h(`<details class="pliegue"><summary>${insigniaDe(ESTADO_TRABAJO, t.estado)} ${esc(t.titulo || t.script)} <span class="suave">${esc(hora(t.creado))}</span></summary>
      ${abierto ? htmlProgreso(t) : ''}${ver}${t.error ? `<p class="error">${esc(t.error)}</p>` : ''}${t.salida ? `<pre class="log">${esc(t.salida)}</pre>` : '<p class="vacio">Sin salida todavía.</p>'}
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
