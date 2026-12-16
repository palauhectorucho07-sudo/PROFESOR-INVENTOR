// Pantalla de corrección de un alumno: piezas a la izquierda y detalle de la pieza elegida a la derecha.
// Solo enseña lo que dice la corrección guardada: lo que no conste se dice, no se inventa.
'use strict';
const VISTAS = {};
const FALLO = ['grave', 'medio', 'leve'];
const gravedad = k => ESTADOS[k]?.g ? `<span class="gravedad ${ESTADOS[k].g}">${ESTADOS[k].g}</span>` : '<span class="suave">—</span>';

function recuento(filas) {
  const piezas = filas.filter(f => f.pieza);   // las piezas de la entrega; los fallos sueltos van aparte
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
  // Solo las piezas de la entrega, todas. Los fallos sueltos («Toda la entrega», piezas que faltan…) se ven en el Resumen.
  const lista = d.filas.filter(f => f.pieza);
  let sel = lista.find(f => f.nombre === archivo) || lista.find(f => f.errores.length) || lista[0];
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
    nombre: 'Piezas del alumno', filas: lista, pista: 'Buscar pieza…',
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
      { t: 'Inventor', clase: 'estrecha', pinta: f => f.ausente ? '<span class="suave">No está</span>' : `<button type="button" class="b chico abrir" data-i="${lista.indexOf(f)}">Abrir</button>` }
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
    const f = lista[b.dataset.i];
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

/* ---------------- Lo que aprende la corrección de este profesor ---------------- */
// Cada lección se guarda en la cuenta del profesor (tabla lecciones; solo la ve y la usa esa cuenta) y la IA la
// tiene en cuenta en las correcciones siguientes. Si no se puede guardar, la corrección sigue igual.
async function apuntarLeccion(corr, datos) {
  const corta = (v, n) => v == null ? null : String(v).slice(0, n);
  const fila = { proyecto_id: corr.entrega?.proyecto_id ?? null, correccion_id: corr.id, tipo: datos.tipo,
    pieza: corta(datos.pieza, 200), fallo: corta(datos.fallo, 600), antes: corta(datos.antes, 200), despues: corta(datos.despues, 200), texto: corta(datos.texto, 4000) };
  const { error } = await db.from('lecciones').insert(fila);
  if (error) console.warn('No se ha guardado la lección:', error.message);
}
const FALLOS_DE_VERDAD = ['grave', 'medio', 'leve', 'mal', 'falta', 'sobra'];
const listaFallos = doc => window.Correccion.analizar(doc).grupos
  .flatMap(g => g.items.filter(i => FALLOS_DE_VERDAD.includes(i.tipo)).map(i => `- ${i.tipo}: ${g.nombre} — ${i.titulo}`)).join('\n');

// Quita del texto las líneas de un fallo (las mismas que leyó Correccion.analizar). Devuelve null si no las encuentra.
function quitarFalloDelDoc(doc, item) {
  const norm = s => String(s).replace(/[\r️]/g, '').trim();
  const L = String(doc || '').split('\n'), ls = (item.lineas || []).map(norm).filter(Boolean);
  if (!ls.length) return null;
  const i0 = L.findIndex(l => norm(l).endsWith(ls[0]));
  if (i0 < 0) return null;
  let fin = i0 + 1;
  for (let k = 1; k < ls.length; k++, fin++) if (fin >= L.length || !norm(L[fin]).endsWith(ls[k])) return null;
  L.splice(i0, fin - i0);
  return L.join('\n').replace(/\n{3,}/g, '\n\n');
}

function noEsFallo(corr, doc, item, boton) {
  const f = h(`<form class="renombrar">
    <p>Se quitará <b>${esc(item.titulo)}</b> de esta corrección y, en los próximos trabajos, la corrección lo tendrá en cuenta.</p>
    <label>¿Por qué no es un fallo? (opcional, ayuda a aprender)<textarea name="porque" maxlength="600" rows="3"></textarea></label>
    <p class="suave">La nota no se recalcula sola: si hace falta, cámbiala después con «Cambiar la nota».</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Quitar el fallo</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const nuevo = quitarFalloDelDoc(doc, item);
    if (nuevo == null) { error.textContent = 'No se ha encontrado ese fallo en el texto. Recarga la página.'; error.hidden = false; return; }
    const campo = { grave: 'graves', medio: 'medios', leve: 'leves' }[item.tipo];
    const cambio = { documento_md: nuevo };
    if (campo) cambio[campo] = Math.max(0, (corr[campo] || 0) - 1);
    enviar.disabled = true; if (boton) boton.disabled = true;
    try {
      await apuntarLeccion(corr, { tipo: 'no_es_fallo', pieza: item.grupo, fallo: `${item.tipo}: ${item.titulo}`, texto: f.porque.value.trim() || null });
      await guardarCorreccion(corr.id, cambio);
    } catch (err) { enviar.disabled = false; error.textContent = err.message; error.hidden = false; return; }
    $('#d-aviso').close();
    avisar('Fallo quitado. Lo tendré en cuenta en las próximas correcciones.');
  };
  dialogo('No es un fallo', f);
}

// Comentario del profesor: va en la cabecera de la corrección (sale en la web y en el PDF) y se aprende cómo lo explica
function anadirComentario(corr, doc) {
  const previo = (String(doc || '').match(/^\*\*Comentario de la profesora:\*\*\s*(.*)$/m) || [])[1] || '';
  const f = h(`<form class="renombrar">
    <label>Comentario para el alumno<textarea name="texto" maxlength="2000" rows="5" required></textarea></label>
    <p class="suave">Sale en la corrección y en el PDF. Las próximas correcciones intentarán explicar las cosas como tú.</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Guardar</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  f.texto.value = previo;
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const t = f.texto.value.trim().replace(/\s*\n\s*/g, ' ');
    if (!t) return;
    const linea = `**Comentario de la profesora:** ${t}`;
    const l = String(doc || '').split(/\r?\n/).filter(x => !/^\*\*Comentario de la profesora:\*\*/.test(x));
    let corte = l.findIndex(x => /^##\s/.test(x)); if (corte < 0) corte = l.length;
    l.splice(corte, 0, linea, '');
    enviar.disabled = true;
    try {
      await apuntarLeccion(corr, { tipo: 'comentario', texto: t });
      await guardarCorreccion(corr.id, { documento_md: l.join('\n') });
    } catch (err) { enviar.disabled = false; error.textContent = err.message; error.hidden = false; return; }
    $('#d-aviso').close();
    avisar('Comentario guardado.');
  };
  dialogo('Comentario del profesor', f);
  f.texto.focus();
}

function cambiarNota(corr, doc) {
  const f = h(`<form class="renombrar">
    <label>Nota sobre 10<input type="text" name="valor" inputmode="decimal" maxlength="5" required autocomplete="off"></label>
    <label>¿Por qué la cambias? (opcional, ayuda a aprender)<textarea name="porque" maxlength="600" rows="2"></textarea></label>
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
    try {
      if (valor !== Number(corr.nota)) await apuntarLeccion(corr, { tipo: 'nota', antes: corr.nota_texto || (corr.nota != null ? nota(corr.nota) : 'sin nota'), despues: `${nota(valor)} / 10`, texto: [f.porque.value.trim(), listaFallos(doc)].filter(Boolean).join('\nFallos que tenía la corrección:\n') });
      await guardarCorreccion(corr.id, { nota: valor, nota_texto: texto, documento_md: ponerNotaEnDoc(doc, `NOTA: ${texto}`) });
    }
    catch (err) { enviar.disabled = false; return decir(err.message); }
    $('#d-aviso').close();
    avisar('Nota guardada.');
  };
  dialogo('Cambiar la nota', f);
  f.elements.valor.focus(); f.elements.valor.select();
}

function barraProfe(d, e) {
  if (!d.corr || d.corr.estado === 'superada') return null;
  const borrador = d.corr.estado === 'borrador';
  const el = h(`<div class="herramientas" style="margin-bottom:14px">
    <span class="insig ${borrador ? 'aviso' : 'ok'}">${ico(borrador ? 'reloj' : 'check')}${borrador ? 'Borrador' : 'Definitiva'}</span>
    <button type="button" class="b" title="Si no he visto un fallo, cuéntamelo y reviso solo esa parte">${ico('buscar', 'p')}Se te ha escapado algo</button>
    <button type="button" class="b">Cambiar la nota</button>
    <button type="button" class="b">Añadir comentario</button>
    <button type="button" class="b${borrador ? ' p' : ''}" title="${borrador ? 'Das por buena la corrección: se aprende para las próximas' : ''}">${borrador ? 'Está bien: dar por definitiva' : 'Volver a borrador'}</button></div>`);
  const [escapado, cambiar, comentar, estado] = $$('button', el);
  escapado.onclick = () => seHaEscapado(e, d);
  cambiar.onclick = () => cambiarNota(d.corr, d.doc);
  comentar.onclick = () => anadirComentario(d.corr, d.doc);
  estado.onclick = async () => {
    estado.disabled = true;
    try {
      if (borrador) await apuntarLeccion(d.corr, { tipo: 'correcta', despues: d.corr.nota_texto || (d.corr.nota != null ? `${nota(d.corr.nota)} / 10` : null), texto: listaFallos(d.doc) || 'Sin fallos.' });
      await guardarCorreccion(d.corr.id, { estado: borrador ? 'revisada' : 'borrador' });
      avisar(borrador ? 'Corrección definitiva. La tendré en cuenta para las próximas.' : 'Vuelve a ser un borrador.');
    }
    catch (err) { estado.disabled = false; fallo('Guardar la corrección', err); }
  };
  return el;
}

/* ---------------- Todos los fallos, en tarjetas (pestaña Resumen) ---------------- */
// Cada fallo de la corrección en su tarjeta: importancia, pieza, qué pasa, dónde verlo y cómo arreglarlo.
// Los fallos que no son de una sola pieza («Toda la entrega», piezas que faltan…) salen aquí también.
const NIVELES = [['grave', 'Graves'], ['medio', 'Medios'], ['leve', 'Leves'], ['otro', 'Por comprobar']];
const nivelDe = t => FALLO.includes(t) ? t : 'otro';

function panelFallos(e, d) {
  const todos = d.filas.flatMap(f => f.errores.filter(x => x.tipo !== 'nota').map(x => ({ ...x, fila: f })))
    .sort((a, b) => NIVELES.findIndex(n => n[0] === nivelDe(a.tipo)) - NIVELES.findIndex(n => n[0] === nivelDe(b.tipo)));
  const caja = panel('Todos los fallos', 'aviso');
  if (!todos.length && /CORRECCI.N PARADA/.test(d.doc || '')) {
    // Corrección parada (el plano y la referencia no coinciden): todavía no se ha mirado nada del alumno
    const lineas = String(d.doc).split(/\r?\n/).filter(l => /^\s*-\s/.test(l)).map(l => l.replace(/^\s*-\s*/, '').replace(/^\p{Extended_Pictographic}️?\s*/u, ''));
    caja.append(h(`<div class="sin-fallos">${ico('aviso', 'g')}<p><b>Todavía no se ha corregido nada del alumno.</b> El plano de la profesora y la pieza de referencia no dicen lo mismo:</p></div>`));
    if (lineas.length) caja.append(h(`<ul class="md">${lineas.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`));
    caja.append(h('<p class="md">Arregla el plano o la referencia y vuelve a corregir. Si están bien así, vuelve a corregir sin cambiar nada y se corregirá contra la referencia.</p>'));
    return caja;
  }
  if (!todos.length) {
    caja.append(h(`<div class="sin-fallos">${ico('ok', 'g')}<p>La corrección no marca ningún fallo.</p></div>`));
    return caja;
  }
  const cuenta = k => todos.filter(x => nivelDe(x.tipo) === k).length;
  const hay = NIVELES.filter(([k]) => cuenta(k));
  caja.append(h(`<div class="fallos-barra" role="img" aria-label="${esc(hay.map(([k, n]) => `${cuenta(k)} ${n.toLowerCase()}`).join(', '))}">${hay.map(([k]) => `<i data-n="${k}" style="flex:${cuenta(k)}"></i>`).join('')}</div>`));
  const chips = h(`<div class="fallos-chips" role="group" aria-label="Filtrar por importancia"></div>`);
  const rejilla = h('<div class="fallos-rejilla"></div>');
  let filtro = '';
  const pinta = () => {
    $$('button', chips).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.n === filtro)));
    $$('.fallo', rejilla).forEach(t => { t.hidden = !!filtro && t.dataset.n !== filtro; });
  };
  for (const [k, nombre, n] of [['', 'Todos', todos.length], ...hay.map(([k, nombre]) => [k, nombre, cuenta(k)])]) {
    const b = h(`<button type="button" class="fallo-chip" data-n="${k}"><b>${n}</b><span>${nombre}</span></button>`);
    b.onclick = () => { filtro = k; pinta(); };
    chips.append(b);
  }
  // Un párrafo con muchas frases cortas (p. ej. una lista de medidas mal) se lee mejor en líneas sueltas
  const enLineas = v => { const fr = String(v).split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑØ¿¡])/).map(s => s.trim()).filter(Boolean); return fr.length >= 4 && !/^\s*[-*]/m.test(v) ? fr.map(s => '- ' + s).join('\n') : v; };
  const dato = (icono, titulo, v) => v ? `<div><dt>${ico(icono)}${titulo}</dt><dd>${markdown(titulo === 'Por qué' ? enLineas(v) : v)}</dd></div>` : '';
  todos.forEach((x, i) => {
    const t = window.Correccion.TIPOS[x.tipo] || { n: 'Aviso', c: '#8b90a0' }, f = x.fila;
    const dueno = f.pieza
      ? `<a class="fallo-pieza" href="#alumno/${esc(e.id)}/piezas/${encodeURIComponent(f.nombre)}" title="Ver esta pieza">${miniPieza(f.nombre, f.pieza.descripcion, f.pieza.part_number)}<span>${esc(f.nombre)}</span></a>`
      : `<span class="fallo-pieza">${f.general ? `<span class="mini-pieza">${ico('capas')}</span>` : ''}<span>${esc(f.general ? 'Toda la entrega' : f.nombre)}</span></span>`;
    const datos = dato('info', 'Por qué', x.pasa) + dato('buscar', 'Dónde verlo', x.donde) + dato('birrete', 'Cómo corregirlo', x.arreglo);
    rejilla.append(h(`<article class="fallo" data-n="${nivelDe(x.tipo)}" style="--c:${t.c};--i:${Math.min(i, 12)}">
      <header><span class="fallo-nivel">${esc(t.n)}</span>${dueno}</header>
      <h3>${esc(enTexto(x.titulo))}</h3>
      ${x.resto ? `<div class="md fallo-resto">${markdown(x.resto)}</div>` : ''}
      ${datos ? `<dl>${datos}</dl>` : ''}</article>`));
  });
  pinta();
  caja.append(chips, rejilla);
  return caja;
}

/* ---------------- «Se te ha escapado algo»: la profesora dice qué falta y se revisa solo esa parte ---------------- */
const MARCA_NIVEL = { grave: '🔴', medio: '🟠', leve: '🟡' };
const unaLinea = s => String(s || '').replace(/\s*\n\s*/g, ' ').trim();

function bloqueFallo(it) {
  const k = FALLO.includes(it.tipo) ? it.tipo : 'medio';
  return [`${MARCA_NIVEL[k]} **${k.toUpperCase()} — ${unaLinea(it.titulo).replace(/[.\s]+$/, '')}.**`,
    it.pasa && `- **Qué pasa:** ${unaLinea(it.pasa)}`, it.donde && `- **Dónde verlo:** ${unaLinea(it.donde)}`, it.arreglo && `- **Cómo arreglarlo:** ${unaLinea(it.arreglo)}`].filter(Boolean).join('\n');
}

// Pone los fallos nuevos en su propia sección (con el nombre de la pieza, para que salgan en ella), antes de las piezas sin fallos y las dudas
function ponerFallosEnDoc(doc, seccion, items) {
  const L = String(doc || '').replace(/\s+$/, '').split(/\r?\n/);
  let i = L.findIndex(x => /^##\s+(?:⚠\s*)?(?:sin fallos|piezas (?:sin fallos|bien)|por comprobar|dudas|medidas sin revisar)/i.test(x));
  if (i < 0) i = L.length;
  const nuevo = [`## ${seccion}`, '', ...items.flatMap(it => [bloqueFallo(it), ''])];
  if (i > 0 && L[i - 1].trim()) nuevo.unshift('');
  L.splice(i, 0, ...nuevo);
  return L.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s*$/, '\n');
}

// Un documento pequeño con SOLO esa pieza (sus datos de Inventor y lo que ya decía la corrección) y lo que dice la profesora
function documentoParaRevisar(e, d, fila, texto) {
  const L = [`# ${e.proyecto?.nombre || 'Proyecto'} — ${e.codigo || 'alumno'} — ${new Date().toISOString().slice(0, 10)}`, ''];
  if (fila) {
    const p = fila.pieza;
    L.push(`## Análisis de Inventor de la pieza ${fila.nombre}`, '',
      ...[p.part_number && `- Nº de pieza: ${p.part_number}`, p.descripcion && `- Descripción: ${p.descripcion}`, p.material && `- Material: ${p.material}`,
        p.volumen_cm3 != null && `- Volumen: ${nota(p.volumen_cm3)} cm³`, p.n_operaciones != null && `- Operaciones: ${p.n_operaciones}`].filter(Boolean),
      ...(p.avisos?.length ? ['- Avisos del análisis automático:', ...p.avisos.map(a => `  - ${unaLinea(a)}`)] : []), '');
  }
  const ya = (fila ? fila.errores : d.filas.flatMap(f => f.errores)).filter(x => FALLO.includes(x.tipo));
  L.push(`## Lo que la corrección ya decía${fila ? ' de esta pieza' : ''}`, '', ...(ya.length ? ya.slice(0, 40).map(x => `- ${x.tipo}: ${enTexto(x.titulo)}`) : ['- Nada.']), '',
    '## REVISIÓN QUE PIDE LA PROFESORA', '',
    `La profesora dice que en ${fila ? 'la pieza ' + fila.nombre : 'la entrega'} se ha escapado esto: «${texto}».`,
    'Comprueba SOLO ese punto con el análisis y el plano. Si es un fallo de verdad, escríbelo con su gravedad y el formato pedido. No repitas lo que la corrección ya decía ni revises nada más. Si no puedes comprobarlo, ponlo en «⚠ Por comprobar».');
  return L.join('\n');
}

// La IA a veces deja una línea en blanco entre el título de un fallo y sus «Qué pasa / Dónde / Cómo»: el lector las separaría
function sinHuecos(texto) {
  const L = String(texto || '').split(/\r?\n/), out = [];
  let dentro = false;
  L.forEach((l, i) => {
    if (/^\s*(?:[-*]\s+|\d+\.\s+)?(🔴|🟠|🟡)/u.test(l)) dentro = true;
    else if (/^#{1,6}\s/.test(l)) dentro = false;
    if (!l.trim() && dentro) {
      const sig = L.slice(i + 1).find(x => x.trim());
      if (sig && /^\s*[-*]\s/.test(sig) && !/^\s*[-*]?\s*(🔴|🟠|🟡|⚠|🟢)/u.test(sig)) return;
    }
    out.push(l);
  });
  return out.join('\n');
}

async function pedirRevision(entregaId, documento) {
  const { data: { session } } = await db.auth.getSession();
  const ctl = new AbortController(), tope = setTimeout(() => ctl.abort(), 170000);
  try {
    const r = await fetch(`${db.supabaseUrl}/functions/v1/corregir_ia`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', apikey: db.supabaseKey, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ documento, entrega_id: entregaId })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `No se ha podido revisar (${r.status}).`);
    return j.texto || '';
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'La revisión ha tardado demasiado. Prueba otra vez.' : err.message);
  } finally { clearTimeout(tope); }
}

function seHaEscapado(e, d) {
  const piezas = d.filas.filter(f => f.pieza);
  const f = h(`<form class="renombrar">
    <p>Cuéntame qué no he visto. Reviso <b>solo esa parte</b>; el resto de la corrección no cambia.</p>
    <label>¿En qué pieza?<select name="pieza"><option value="">En toda la entrega (varias piezas)</option>${piezas.map((p, i) => `<option value="${i}">${esc(p.nombre)}</option>`).join('')}</select></label>
    <label>¿Qué falla y dónde?<textarea name="texto" maxlength="600" rows="4" required placeholder="Por ejemplo: el agujero de la derecha está a 20 mm y el plano dice 25 mm"></textarea></label>
    <label>¿Qué importancia tiene?<select name="gravedad"><option value="">Que lo decida la revisión</option><option value="grave">Grave</option><option value="medio">Media</option><option value="leve">Leve</option></select></label>
    <p class="suave">Gasta una revisión de IA y tarda un minuto. Lo que me cuentes me ayuda a corregir mejor las próximas.</p>
    <p class="error" role="alert" hidden></p>
    <div class="propuesta" hidden></div>
    <div class="herramientas"><button type="submit" class="b p">Revisar esa parte</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), propuesta = $('.propuesta', f), [enviar, cancelar] = $$('.herramientas button', f);
  const cerrar = () => $('#d-aviso').close();
  let leccionId = null, aceptado = false;
  const borrarLeccion = () => { if (leccionId && !aceptado) db.from('lecciones').delete().eq('id', leccionId).then(() => {}, () => {}); };
  $('#d-aviso').addEventListener('close', borrarLeccion, { once: true });
  cancelar.onclick = cerrar;
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true; propuesta.hidden = true;
    const texto = unaLinea(f.texto.value);
    if (!texto) return;
    const fila = f.pieza.value === '' ? null : piezas[Number(f.pieza.value)];
    const nivel = f.gravedad.value;
    enviar.disabled = true; enviar.textContent = 'Mirando solo esa parte…';
    let nuevos = [];
    try {
      // la lección va primero: la IA la lee y manda sobre lo demás. Si al final no se añade nada, se borra.
      borrarLeccion(); leccionId = null;
      const { data, error: eL } = await db.from('lecciones').insert({ proyecto_id: d.corr.entrega?.proyecto_id ?? e.proyecto_id ?? null, correccion_id: d.corr.id, tipo: 'comentario',
        pieza: fila ? fila.nombre.slice(0, 200) : null, texto: `Se te escapó un fallo${fila ? ' en la pieza ' + fila.nombre : ''}: ${texto}. Revísalo y márcalo también en casos iguales.`.slice(0, 4000) }).select('id');
      if (!eL) leccionId = data?.[0]?.id ?? null;
      const salida = await pedirRevision(e.id, documentoParaRevisar(e, d, fila, texto));
      const yaEstan = new Set((fila ? fila.errores : d.filas.flatMap(x => x.errores)).map(x => norm(enTexto(x.titulo))));
      nuevos = window.Correccion.analizar(sinHuecos(salida)).grupos.flatMap(g => g.items).filter(x => FALLO.includes(x.tipo) && !yaEstan.has(norm(enTexto(x.titulo))))
        .slice(0, 3).map(x => ({ ...x, tipo: nivel || x.tipo }));
    } catch (err) {
      enviar.disabled = false; enviar.textContent = 'Revisar esa parte';
      error.textContent = err.message; error.hidden = false;
      return;
    }
    const frase = (texto.match(/^[\s\S]{12,}?[.!?](?=\s|$)/) || [texto])[0];
    const tuyo = { tipo: nivel || 'medio', titulo: frase.length > 140 ? frase.slice(0, 137) + '…' : frase, pasa: texto === frase ? '' : texto, donde: '', arreglo: '' };
    const anadir = async items => {
      aceptado = true;
      try {
        const cambio = { documento_md: ponerFallosEnDoc(d.doc, fila ? fila.nombre : 'Revisión de la profesora', items) };
        for (const it of items) { const c = { grave: 'graves', medio: 'medios', leve: 'leves' }[it.tipo]; if (c) cambio[c] = (cambio[c] ?? d.corr[c] ?? 0) + 1; }
        await guardarCorreccion(d.corr.id, cambio);
      } catch (err) { aceptado = false; error.textContent = err.message; error.hidden = false; return; }
      cerrar();
      avisar('Añadido a la corrección. La nota no cambia sola: si hace falta, usa «Cambiar la nota».', 8000);
    };
    const nivelTxt = it => window.Correccion.TIPOS[it.tipo]?.n || '';
    propuesta.replaceChildren(
      h(nuevos.length ? '<p><b>Esto es lo que he visto en esa parte.</b> Marca lo que quieras añadir:</p>' : '<p><b>He revisado esa parte y no veo ese fallo</b> en los datos de Inventor ni en el plano. Tú tienes la última palabra.</p>'),
      ...nuevos.map((it, i) => h(`<article class="fallo" style="--c:${window.Correccion.TIPOS[it.tipo]?.c || '#8b90a0'}"><header><span class="fallo-nivel">${esc(nivelTxt(it))}</span><label class="casilla"><input type="checkbox" class="elegir"${i === 0 ? ' checked' : ''}><span>Añadir</span></label></header><h3>${esc(enTexto(it.titulo))}</h3>${it.pasa ? `<p class="suave">${esc(unaLinea(it.pasa))}</p>` : ''}${it.arreglo ? `<p class="suave"><b>Cómo corregirlo:</b> ${esc(unaLinea(it.arreglo))}</p>` : ''}</article>`)));
    const botones = h('<div class="herramientas"></div>');
    const principal = h(`<button type="button" class="b p">${nuevos.length ? 'Añadir a la corrección' : 'Añadirlo como lo has escrito'}</button>`);
    principal.onclick = () => {
      const elegidos = nuevos.filter((_, i) => $$('input.elegir', propuesta)[i]?.checked);
      if (nuevos.length && !elegidos.length) { error.textContent = 'Marca al menos un fallo para añadir.'; error.hidden = false; return; }
      error.hidden = true; principal.disabled = true;
      anadir(nuevos.length ? elegidos : [tuyo]).finally(() => { principal.disabled = false; });
    };
    botones.append(principal);
    if (nuevos.length) { const mio = h('<button type="button" class="b">Mejor añadir lo que escribí yo</button>'); mio.onclick = () => anadir([tuyo]); botones.append(mio); }
    propuesta.append(botones);
    propuesta.hidden = false;
    enviar.hidden = true; cancelar.textContent = 'Cerrar sin añadir';
  };
  dialogo('Se te ha escapado algo', f);
  f.texto.focus();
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
  const barra = barraProfe(d, e);
  if (barra) out.append(barra);
  out.append(cifras);
  if (!d.corr) { out.append(panel('Sin corregir', 'reloj', vacio(SIN_CORREGIR))); return out; }
  out.append(panelFallos(e, d));
  if (d.parsed.tareas?.length) out.append(panel('Qué tiene que hacer', 'bombilla', `<ol class="numeros">${d.parsed.tareas.map(t => `<li><div class="md">${markdown(t)}</div></li>`).join('')}</ol>`));
  if (d.parsed.meta?.length) out.append(panel('Resumen escrito', 'archivo', `<div class="md">${markdown(d.parsed.meta.join('\n\n'))}</div>`));
  return out;
}

function pestanaCorreccion(e, d) {
  if (!d.corr) return panel('Sin corregir', 'reloj', vacio(SIN_CORREGIR));
  const p = panel('Corrección completa', 'ok');
  const vista = h('<div></div>');
  const barra = barraProfe(d, e);
  if (barra) p.append(barra);
  p.append(vista);
  window.Correccion.pintar(vista, d.doc, { md: markdown, clave: d.corr.id, abrir: (pieza, b) => abrirEnInventor(e, pieza, b),
    noEsFallo: d.corr.estado === 'superada' ? null : (item, b) => noEsFallo(d.corr, d.doc, item, b) });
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
    { t: e.alumno ? 'Cambiar el nombre del alumno' : 'Ponerle nombre al alumno', i: 'lapiz', fn: () => e.alumno ? cambiarNombre('alumnos', e.alumno.id, e.alumno.nombre, 'Nombre del alumno', e.codigo) : nombrarAlumnoDeEntrega(e) },
    { t: 'Ver en el proyecto', i: 'capas', href: '#proyectos/' + e.proyecto_id },
    ...(d.analisisId ? [{ t: 'Ver el análisis automático', i: 'barras', href: '#analisis/' + d.analisisId }] : []),
    ...(d.corr ? [{ t: 'Descargar el texto (.md)', i: 'descargar', fn: () => descargar(`CORRECCION_${e.codigo}_${d.corr.fecha || ''}.md`, d.doc) }] : [])
  ]);
  const entera = h(`<button type="button" class="b">${ico('fuera', 'p')}Abrir en Inventor</button>`);
  entera.onclick = () => abrirEnInventor(e, '', entera);
  const tres = PC && d.corr ? h(`<button type="button" class="b">${ico('cubo', 'p')}Ver fallos en 3D</button>`) : null;
  if (tres) tres.onclick = () => verFallos3D(e, d.corr, tres);
  const informe = d.corr ? h(`<button type="button" class="b p">${ico('descargar', 'p')}Descargar corrección</button>`) : null;
  if (informe) informe.onclick = () => descargarCorreccion(e, d.corr, d.doc, informe);
  const calif = h(`<span class="calif-grande${d.corr?.nota == null ? ' sin' : ''}" aria-label="${d.corr?.nota != null ? `Nota: ${esc(nota(d.corr.nota))} de 10` : 'Sin nota'}">${d.corr?.nota != null ? esc(nota(d.corr.nota)) + '<small>/10</small>' : 'Sin nota'}</span>`);
  const cab = titulo('usuario', e.quien, [e.quien !== e.codigo ? e.codigo : '', e.clase, e.proyecto?.nombre || 'Sin proyecto'].filter(Boolean).join(' · '),
    salto(companeros[i - 1], 'izquierda', 'Alumno anterior'), salto(i >= 0 ? companeros[i + 1] : null, 'derecha', 'Alumno siguiente'),
    entera, tres, informe, mas);
  $('.texto', cab).before(calif);
  if (e.alumno) lapiz(cab, 'Cambiar el nombre del alumno', () => cambiarNombre('alumnos', e.alumno.id, e.alumno.nombre, 'Nombre del alumno', e.codigo));
  else lapiz(cab, 'Ponerle nombre al alumno', () => nombrarAlumnoDeEntrega(e));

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
