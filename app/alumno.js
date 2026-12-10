// Pantalla de corrección de un alumno: piezas a la izquierda y detalle de la pieza elegida a la derecha.
// Solo enseña lo que dice la corrección guardada: lo que no conste se dice, no se inventa.
'use strict';
const VISTAS = {};
const FALLO = ['grave', 'medio', 'leve'];
const gravedad = k => ESTADOS[k]?.g ? `<span class="gravedad ${ESTADOS[k].g}">${ESTADOS[k].g}</span>` : '<span class="suave">—</span>';

function recuento(filas) {
  const piezas = filas.filter(f => !f.general);
  const resultado = [...filas].sort((a, b) => ESTADOS[a.estado].p - ESTADOS[b.estado].p)[0]?.estado || 'pendiente';
  return {
    evaluadas: piezas.length,
    correctas: piezas.filter(f => f.estado === 'correcta').length,
    conErrores: piezas.filter(f => f.n > 0 || f.ausente).length,
    sinAnotar: piezas.filter(f => f.estado === 'sinanotar').length,
    resultado
  };
}
const enTexto = s => String(s || '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();

// Detalle de una fila (pieza) de la corrección
function detallePieza(caja, f, ctx) {
  let n = 0;
  caja.innerHTML = '';
  if (!f) { caja.append(vacio('Elige una pieza de la lista.', 'centro')); return; }
  caja.append(h(`<div class="detalle-cab"><h2>${f.general ? ico('capas', 'g') : miniPieza(f.nombre, f.pieza?.descripcion, f.pieza?.part_number)}<span>${esc(f.nombre)}</span></h2>${insignia(f.estado)}</div>`));
  if (!f.ausente) {
    const abrir = h(`<button type="button" class="b p ancho abrir-pieza">${ico('fuera', 'p')}${f.general ? 'Abrir la entrega en Inventor' : 'Abrir en Inventor'}</button>`);
    abrir.onclick = () => abrirEnInventor(ctx.e, f.general ? '' : f.pieza?.archivo || f.nombre, abrir);
    caja.append(abrir);
  }
  if (!f.general && !f.ausente) {
    const p = f.pieza || {};
    const datos = [p.part_number && `Nº de pieza: ${p.part_number}`, p.descripcion, p.material && `Material: ${p.material}`, p.volumen_cm3 != null && `Volumen: ${nota(p.volumen_cm3)} cm³`, p.n_operaciones != null && `${p.n_operaciones} operaciones`].filter(Boolean);
    if (datos.length) caja.append(h(`<p class="datos-pieza">${datos.map(d => `<span>${esc(d)}</span>`).join('')}</p>`));
  }
  const zona = h('<div></div>');
  caja.append(zona);

  const bloque = (icono, nombre, html, clase = '') => h(`<section class="bloque ${clase}">${ico(icono)}<div><h4>${esc(nombre)}</h4>${html}</div></section>`);
  const texto = s => `<div class="md">${markdown(s)}</div>`;
  const avisos = f.pieza?.avisos?.length
    ? `<p>Datos del análisis automático de la pieza:</p><ol class="numeros">${f.pieza.avisos.map(a => `<li><span>${esc(a)}</span></li>`).join('')}</ol>` : '';

  function pintar() {
    zona.innerHTML = '';
    const e = f.errores[n];
    if (!e) {
      if (f.estado === 'correcta') zona.append(bloque('ok', 'Correcta', '<p>La corrección la da por buena.</p>', 'ok'));
      else if (f.estado === 'pendiente') zona.append(bloque('reloj', 'Pendiente de revisión', '<p>Esta entrega todavía no tiene corrección.</p>'));
      else zona.append(bloque('info', 'Sin anotar', '<p>La corrección no nombra esta pieza. No se da por correcta ni por incorrecta.</p>'));
      if (avisos) zona.append(bloque('ajustes', 'Análisis automático', avisos));
      return;
    }
    if (f.errores.length > 1) {
      const cual = h(`<div class="cual"><span>${f.errores.length} fallos:</span></div>`);
      f.errores.forEach((x, i) => {
        const color = window.Correccion.TIPOS[x.tipo]?.c || '';
        const b = h(`<button type="button" aria-pressed="${i === n}" style="--c:${color}" title="${esc(enTexto(x.titulo))}">${i + 1}</button>`);
        b.onclick = () => { n = i; pintar(); $$('.cual button', zona)[i]?.focus(); };
        cual.append(b);
      });
      zona.append(cual);
    }
    const grave = FALLO.includes(e.tipo);
    zona.append(
      bloque(grave ? 'mal' : 'info', grave ? 'Qué está mal' : 'Por comprobar',
        `${e.grupo ? `<p class="suave">${esc(e.grupo)}</p>` : ''}<div class="md">${markdown(e.titulo)}</div>${e.resto ? `<div class="md">${markdown(e.resto)}</div>` : ''}`, grave ? 'mal' : ''),
      ...(e.pasa ? [bloque('info', 'Por qué está mal', texto(e.pasa))] : []),
      ...(e.donde ? [bloque('buscar', 'Dónde verlo', texto(e.donde))] : []),
      ...(e.arreglo ? [bloque('birrete', 'Cómo corregirlo', texto(e.arreglo))] : []),
      ...(avisos ? [bloque('ajustes', 'Cómo se ha detectado', avisos)] : [])
    );
  }
  pintar();

  const acciones = h(`<div class="acciones-profe"><label class="casilla"><input type="checkbox" class="revisada"><span>Ya la he revisado (se recuerda en este ordenador)</span></label></div>`);
  const marca = $('.revisada', acciones);
  marca.checked = ctx.revisadas.has(f.nombre);
  marca.onchange = () => ctx.marcar(f, marca.checked);
  caja.append(acciones);
}

let filtroPiezas = '';   // lo que se pide al venir desde el resumen

function pestanaPiezas(e, d, archivo) {
  const clave = 'pi_piezas_' + (d.corr?.id || e.id);
  const revisadas = new Set(guardado.leer(clave, []));
  let sel = d.filas.find(f => f.nombre === archivo) || d.filas.find(f => f.errores.length) || d.filas[0];
  const caja = h('<aside class="panel detalle" aria-label="Detalle de la pieza"></aside>');
  let tabla, repintar = () => {};
  const guarda = (f, si) => { if (si) revisadas.add(f.nombre); else revisadas.delete(f.nombre); guardado.poner(clave, [...revisadas]); };
  const ctx = { e, revisadas, marcar: (f, si) => { guarda(f, si); repintar(); } };
  const elegir = f => {
    sel = f;
    detallePieza(caja, f, ctx);
    history.replaceState(null, '', `#alumno/${e.id}/piezas/${encodeURIComponent(f.nombre)}`);
    if (caja.getBoundingClientRect().top > innerHeight - 120) caja.scrollIntoView({ block: 'start' });
  };
  tabla = listado({
    nombre: 'Piezas del alumno', filas: d.filas, pista: 'Buscar pieza…',
    texto: f => `${f.nombre} ${f.pieza?.part_number || ''} ${f.errores.map(x => x.titulo).join(' ')}`,
    filtro: {
      nombre: 'Estado', inicial: filtroPiezas,
      opciones: [['', 'Todos'], ['errores', 'Con errores'], ...Object.entries(ESTADOS).map(([k, v]) => [k, v.n]), ['sinver', 'Sin revisar por mí']],
      pasa: (f, o) => !o || (o === 'errores' ? f.n > 0 || !!f.ausente : o === 'sinver' ? !revisadas.has(f.nombre) : f.estado === o)
    },
    casillas: { todas: 'Marcar todas las piezas como revisadas', nombre: f => 'Revisada: ' + f.nombre, tiene: f => revisadas.has(f.nombre), poner: (f, si) => { guarda(f, si); if (f === sel) detallePieza(caja, sel, ctx); } },
    columnas: [
      { t: 'Pieza', valor: f => f.nombre, pinta: f => `<button type="button" class="nombre">${f.general ? '<span class="mini-pieza">' + ico('capas') + '</span>' : miniPieza(f.nombre, f.pieza?.descripcion, f.pieza?.part_number)}<span>${esc(f.nombre)}</span></button>` },
      { t: 'Estado', valor: f => ESTADOS[f.estado].p, pinta: f => insignia(f.estado) },
      { t: 'Errores', clase: 'menos', valor: f => f.n || 0, pinta: f => f.n ? String(f.n) : '<span class="suave">—</span>' },
      { t: 'Inventor', clase: 'estrecha', pinta: f => f.ausente ? '<span class="suave">No está</span>' : `<button type="button" class="b chico abrir" data-i="${d.filas.indexOf(f)}">Abrir</button>` }
    ],
    marcada: f => f === sel,
    alPulsar: elegir,
    menuFila: (f, pintar) => [
      ...(f.ausente ? [] : [{ t: 'Abrir en Inventor', i: 'fuera', fn: () => abrirEnInventor(e, f.general ? '' : f.pieza?.archivo || f.nombre) }]),
      { t: 'Ver el detalle', i: 'cubo', fn: () => { elegir(f); pintar(); } },
      { t: 'Ver en la corrección escrita', i: 'ok', href: `#alumno/${e.id}/correccion` },
      { t: revisadas.has(f.nombre) ? 'Quitar la marca de revisada' : 'Marcar como revisada', i: 'check', fn: () => { guarda(f, !revisadas.has(f.nombre)); pintar(); if (f === sel) detallePieza(caja, sel, ctx); } }
    ],
    nadaTxt: 'Esta entrega no tiene piezas analizadas.'
  });
  filtroPiezas = '';
  tabla.addEventListener('click', ev => {
    const b = ev.target.closest('button.abrir');
    if (!b) return;
    const f = d.filas[b.dataset.i];
    abrirEnInventor(e, f.general ? '' : f.pieza?.archivo || f.nombre, b);
  });
  // al marcar desde el detalle, la tabla se vuelve a pintar a través de su propia casilla
  repintar = () => $$('tbody tr', tabla).forEach(tr => {
    const nombre = $('.nombre span', tr)?.textContent;
    const c = $('input[type=checkbox]', tr);
    if (c) c.checked = revisadas.has(nombre);
  });
  detallePieza(caja, sel, ctx);
  const rejilla = h('<div class="alumno"><div class="principal"></div></div>');
  $('.principal', rejilla).append(tabla);
  rejilla.append(caja);
  return rejilla;
}

/* ---------------- Lo que decide la profesora: la nota y darla por definitiva ---------------- */
// Cambia la línea de la nota dentro del texto, que es de donde salen la pantalla y el PDF del alumno.
// El reparto por apartados se quita porque ya no sumaría lo mismo. (backend\comun.ps1 hace lo mismo al importar.)
function ponerNotaEnDoc(doc, linea) {
  const l = String(doc || '').split(/\r?\n/);
  const corte = l.findIndex(x => /^##\s/.test(x));
  const intro = l.slice(0, corte < 0 ? l.length : corte).filter(x => !/^\s*\**\s*Apartados\s*:/i.test(x));
  const resto = corte < 0 ? [] : l.slice(corte);
  const i = intro.findIndex(x => /^\s*\**\s*NOTA[^:]{0,12}:/i.test(x));
  if (i >= 0) intro[i] = linea;
  else intro.splice(/^#\s/.test(intro[0] || '') ? 1 : 0, 0, '', linea, '');
  return [...intro, ...resto].join('\n');
}

async function guardarCorreccion(id, cambio) {
  const filas = await pedir(db.from('correcciones').update(cambio).eq('id', id).select('id'));
  if (!filas.length) throw new Error('Esa corrección ya no existe. Recarga la página.');
  await base(true);
  await pintar(true);
}

function cambiarNota(corr, doc) {
  const f = h(`<form class="renombrar">
    <label>Nota sobre 10<input type="text" name="valor" inputmode="decimal" maxlength="5" required autocomplete="off"></label>
    <p class="suave">Es la que saldrá en el PDF del alumno. El reparto por apartados deja de salir, porque ya no sumaría lo mismo.</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Guardar</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  f.elements.valor.value = corr.nota != null ? nota(corr.nota) : '';
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    const escrito = f.elements.valor.value.trim().replace(',', '.');
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(escrito) || Number(escrito) > 10) return decir('Escribe un número del 0 al 10, por ejemplo 7,5.');
    const valor = Number(escrito), texto = `${nota(valor)} / 10 — puesta por la profesora`;
    enviar.disabled = true;
    try { await guardarCorreccion(corr.id, { nota: valor, nota_texto: texto, documento_md: ponerNotaEnDoc(doc, `NOTA: ${texto}`) }); }
    catch (err) { enviar.disabled = false; return decir(err.message); }
    $('#d-aviso').close();
    avisar('Nota guardada.');
  };
  dialogo('Cambiar la nota', f);
  f.elements.valor.focus(); f.elements.valor.select();
}

function barraProfe(d) {
  if (!d.corr || d.corr.estado === 'superada') return null;
  const borrador = d.corr.estado === 'borrador';
  const el = h(`<div class="herramientas" style="margin-bottom:14px">
    <span class="insig ${borrador ? 'aviso' : 'ok'}">${ico(borrador ? 'reloj' : 'check')}${borrador ? 'Borrador' : 'Definitiva'}</span>
    <button type="button" class="b">Cambiar la nota</button>
    <button type="button" class="b${borrador ? ' p' : ''}">${borrador ? 'Dar por definitiva' : 'Volver a borrador'}</button></div>`);
  const [cambiar, estado] = $$('button', el);
  cambiar.onclick = () => cambiarNota(d.corr, d.doc);
  estado.onclick = async () => {
    estado.disabled = true;
    try { await guardarCorreccion(d.corr.id, { estado: borrador ? 'revisada' : 'borrador' }); avisar(borrador ? 'Corrección definitiva.' : 'Vuelve a ser un borrador.'); }
    catch (err) { estado.disabled = false; fallo('Guardar la corrección', err); }
  };
  return el;
}

const SIN_CORREGIR = 'Esta entrega todavía no tiene corrección. La hace el PC con Inventor: mira cómo va en «Trabajos del PC».';

function pestanaResumen(e, d) {
  const r = recuento(d.filas);
  const ir = filtro => () => { filtroPiezas = filtro; location.hash = `#alumno/${e.id}/piezas`; };
  const out = h('<div></div>');
  const cifras = h('<div class="cifras"></div>');
  cifras.append(
    cifra({ icono: 'cubo', nombre: 'Piezas', valor: r.evaluadas, sub: 'Ver todas', alPulsar: ir('') }),
    cifra({ icono: 'check', tono: 'ok', nombre: 'Correctas', valor: r.correctas, sub: 'Ver cuáles', alPulsar: ir('correcta') }),
    cifra({ icono: 'mal', tono: 'mal', nombre: 'Con errores', valor: r.conErrores, sub: 'Ver cuáles', alPulsar: ir('errores') }),
    cifra({ icono: 'reloj', tono: 'aviso', nombre: 'Sin anotar', valor: r.sinAnotar, sub: 'La corrección no las nombra', alPulsar: ir('sinanotar') })
  );
  const barra = barraProfe(d);
  if (barra) out.append(barra);
  out.append(cifras);
  if (!d.corr) { out.append(panel('Sin corregir', 'reloj', vacio(SIN_CORREGIR))); return out; }
  const malas = d.filas.filter(f => f.errores.length);
  if (malas.length) {
    out.append(panel('Errores por pieza', 'aviso', `<ul class="lista-simple">${malas.map(f => `<li>${insignia(f.estado)}<a class="texto" href="#alumno/${esc(e.id)}/piezas/${encodeURIComponent(f.nombre)}"><b>${esc(f.nombre)}</b><small>${esc(enTexto(f.errores[0].titulo))}${f.errores.length > 1 ? ` · y ${f.errores.length - 1} más` : ''}</small></a></li>`).join('')}</ul>`));
  }
  if (d.parsed.tareas?.length) out.append(panel('Qué tiene que hacer', 'bombilla', `<ol class="numeros">${d.parsed.tareas.map(t => `<li><div class="md">${markdown(t)}</div></li>`).join('')}</ol>`));
  if (d.parsed.meta?.length) out.append(panel('Resumen escrito', 'archivo', `<div class="md">${markdown(d.parsed.meta.join('\n\n'))}</div>`));
  return out;
}

function pestanaCorreccion(e, d) {
  if (!d.corr) return panel('Sin corregir', 'reloj', vacio(SIN_CORREGIR));
  const p = panel('Corrección completa', 'ok');
  const vista = h('<div></div>');
  const barra = barraProfe(d);
  if (barra) p.append(barra);
  p.append(vista);
  window.Correccion.pintar(vista, d.doc, { md: markdown, clave: d.corr.id, abrir: (pieza, b) => abrirEnInventor(e, pieza, b) });
  // Al final, la corrección en PDF para dársela al alumno
  const fin = h(`<div class="herramientas" style="margin-top:18px"><button type="button" class="b p grande">${ico('descargar', 'p')}Descargar corrección (PDF)</button><span class="suave">Para dársela al alumno.</span></div>`);
  $('button', fin).onclick = () => descargarCorreccion(e, d.corr, d.doc, $('button', fin));
  p.append(fin);
  return p;
}

async function pestanaHistorial(B, e) {
  const suyas = B.entregas.filter(x => x.proyecto_id === e.proyecto_id && (e.alumno_id ? x.alumno_id === e.alumno_id : x.id === e.id));
  const analisis = await pedir(db.from('analisis').select('id, fecha, entrega_id').in('entrega_id', suyas.map(x => x.id)).order('fecha', { ascending: false }));
  const corrs = suyas.flatMap(x => x.corrs).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (b.version || 0) - (a.version || 0));
  const out = h('<div></div>');
  out.append(
    panel('Versiones de la corrección', 'historial', corrs.length ? `<ul class="lista-simple">${corrs.map(c => `<li><span class="cuadro">${ico('ok', 'p')}</span>
      <a class="texto" href="#correcciones/${esc(c.id)}"><b>Versión ${esc(c.version ?? 1)} · ${esc(cuando(c.fecha))}</b><small>${esc(c.entrega?.nombre_archivo || '')}</small></a>
      <span class="insig ${c.estado === 'superada' ? 'gris' : 'azul'}">${esc(c.estado === 'revisada' ? 'definitiva' : c.estado || 'borrador')}</span><span class="nota-chip">${esc(nota(c.nota))}</span></li>`).join('')}</ul>` : '<p class="vacio">Todavía no hay correcciones.</p>'),
    panel('Entregas', 'subir', `<ul class="lista-simple">${suyas.map(x => {
      const a = analisis.find(y => y.entrega_id === x.id);
      return `<li><span class="cuadro">${ico('archivo', 'p')}</span><span class="texto"><b>${esc(x.nombre_archivo || 'Entrega')}</b><small>${esc(cuando(x.recibida || x.creado))}</small></span>${a ? `<a class="b chico" href="#analisis/${esc(a.id)}">Ver análisis</a>` : '<span class="suave">Sin análisis</span>'}</li>`;
    }).join('')}</ul>`),
    notaPendiente('El historial de cambios hechos por la profesora aparecerá aquí cuando se puedan guardar.')
  );
  return out;
}

VISTAS.alumno = async ([eid, tab = 'piezas', archivo], corrId) => {
  const B = await base();
  const e = B.E.get(eid);
  if (!e) return [vacio('Esa entrega ya no existe.', 'centro')];
  const d = await detalleEntrega(e, corrId);
  const companeros = B.trabajos.filter(t => t.proyecto_id === e.proyecto_id);
  const i = companeros.findIndex(t => e.alumno_id ? t.alumno_id === e.alumno_id : t.id === e.id);
  const salto = (t, icono, etiqueta) => t
    ? `<a class="b solo" href="#alumno/${esc(t.id)}/${esc(tab)}" aria-label="${etiqueta}: ${esc(t.quien)}" title="${esc(t.quien)}">${ico(icono)}</a>`
    : `<button type="button" class="b solo" disabled aria-label="${etiqueta}">${ico(icono)}</button>`;
  // A la vista solo lo de cada día (abrir en Inventor y descargar); lo demás, en «Más opciones»
  const mas = botonMas([
    // solo las subidas desde la web: su .zip está guardado y el PC puede cogerlo otra vez
    ...(e.ruta_almacen && e.proyecto ? [{ t: 'Volver a corregir', i: 'rotar', fn: () => volverACorregir(e) }] : []),
    { t: 'Ver en el proyecto', i: 'capas', href: '#proyectos/' + e.proyecto_id },
    ...(d.analisisId ? [{ t: 'Ver el análisis automático', i: 'barras', href: '#analisis/' + d.analisisId }] : []),
    ...(d.corr ? [{ t: 'Descargar el texto (.md)', i: 'descargar', fn: () => descargar(`CORRECCION_${e.codigo}_${d.corr.fecha || ''}.md`, d.doc) }] : [])
  ]);
  const entera = h(`<button type="button" class="b">${ico('fuera', 'p')}Abrir en Inventor</button>`);
  entera.onclick = () => abrirEnInventor(e, '', entera);
  const informe = d.corr ? h(`<button type="button" class="b p">${ico('descargar', 'p')}Descargar corrección</button>`) : null;
  if (informe) informe.onclick = () => descargarCorreccion(e, d.corr, d.doc, informe);
  const calif = h(`<span class="calif-grande${d.corr?.nota == null ? ' sin' : ''}" aria-label="${d.corr?.nota != null ? `Nota: ${esc(nota(d.corr.nota))} de 10` : 'Sin nota'}">${d.corr?.nota != null ? esc(nota(d.corr.nota)) + '<small>/10</small>' : 'Sin nota'}</span>`);
  const cab = titulo('usuario', e.quien, [e.alumno?.nombre ? e.codigo : '', e.clase, e.proyecto?.nombre || 'Sin proyecto'].filter(Boolean).join(' · '),
    salto(companeros[i - 1], 'izquierda', 'Alumno anterior'), salto(i >= 0 ? companeros[i + 1] : null, 'derecha', 'Alumno siguiente'),
    entera, informe, mas);
  $('.texto', cab).before(calif);
  if (e.alumno) lapiz(cab, 'Cambiar el nombre del alumno', () => cambiarNombre('alumnos', e.alumno.id, e.alumno.nombre, 'Nombre del alumno', e.codigo));

  const url = t => `#alumno/${e.id}/${t}`;
  const t = ['resumen', 'piezas', 'correccion', 'historial'].includes(tab) ? tab : 'piezas';
  const barra = pestanas([['resumen', 'Resumen', 'barras', url('resumen')], ['piezas', 'Piezas', 'cubo', url('piezas')], ['correccion', 'Corrección', 'ok', url('correccion')], ['historial', 'Historial', 'historial', url('historial')]], t);
  const cuerpo = t === 'resumen' ? pestanaResumen(e, d) : t === 'correccion' ? pestanaCorreccion(e, d) : t === 'historial' ? await pestanaHistorial(B, e) : pestanaPiezas(e, d, archivo);

  const out = [migas([['Clases', '#clases'], [e.clase, '#clases'], [e.proyecto?.nombre || 'Sin proyecto', '#proyectos/' + e.proyecto_id, 'capas'], [e.quien]])];
  if (corrId && d.corr && e.corr && d.corr.id !== e.corr.id) out.push(h(`<p class="alerta">${ico('historial')}<span>Estás viendo una versión anterior de la corrección. <a href="${url('correccion')}">Ver la actual</a></span></p>`));
  if (t === 'piezas') {
    // como en el diseño: la cabecera y las pestañas van sobre la tabla, y el detalle sube hasta arriba
    $('.principal', cuerpo).prepend(...out, cab, barra);
    return [cuerpo];
  }
  return [...out, cab, barra, cuerpo];
};
