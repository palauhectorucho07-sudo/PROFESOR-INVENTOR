// Proyectos desde la web, sin el PC de nadie: crear un proyecto y subir (o quitar) sus planos, su rúbrica y su modelo de referencia.
// Los archivos van al almacén privado «proyectos», en <cuenta>/<proyecto>/<tipo>/... El PC que corrige los baja de ahí (app\nube.ps1).
'use strict';
const MAX_ARCHIVO_PROYECTO = 50 * 1024 * 1024;   // el límite del almacén
const TIPOS_PROYECTO = {
  plano: { nombre: 'Planos', ext: ['pdf', 'png', 'jpg', 'jpeg'], que: 'PDF o imagen del plano' },
  rubrica: { nombre: 'Rúbrica', ext: ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'md', 'txt'], que: 'PDF, Word, Excel o texto' },
  referencia: { nombre: 'Modelo de referencia', ext: ['ipt', 'iam', 'zip'], que: 'Piezas .ipt, ensamblaje .iam o un .zip con todo' }
};
// El nombre que se ve puede llevar cualquier signo. Por dentro, la «clave» es el nombre de la carpeta del proyecto en el PC
// que corrige, y ahí Windows no admite \ / : * ? " < > |, «..», ni acabar en punto o espacio: esos signos se cambian por _.
const RESERVADOS_WINDOWS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
function claveDe(nombre, usadas) {
  let c = nombre.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\.{2,}/g, '_').replace(/[. ]+$/, '').trim().slice(0, 110) || 'PROYECTO';
  if (RESERVADOS_WINDOWS.test(c)) c = '_' + c;
  let k = c, n = 2;
  while (usadas.has(k.toLowerCase())) k = `${c}_${n++}`;   // Windows no distingue mayúsculas: dos claves iguales serían la misma carpeta
  return k;
}
// Nombre seguro para el almacén: sin tildes, espacios ni símbolos
const nombreAlmacen = n => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9._-]/g, '_').replace(/_+/g, '_').slice(-100) || 'archivo';
const azar = () => [...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, '0')).join('');

/* ---------------- Zona para soltar (o elegir) un archivo ---------------- */
function zonaArchivo({ nombre, accept, multiple = false, texto, ayuda }) {
  const el = h(`<label class="zona-archivo">${ico('subir', 'g')}<b>${esc(texto)}</b><small>${esc(ayuda)}</small><span class="elegido" hidden></span><input type="file" name="${esc(nombre)}" accept="${esc(accept)}"${multiple ? ' multiple' : ''}></label>`);
  const entrada = $('input', el), dicho = $('.elegido', el);
  const mostrar = () => {
    const n = entrada.files.length;
    el.classList.toggle('con-archivo', n > 0);
    dicho.hidden = !n;
    dicho.textContent = n === 1 ? entrada.files[0].name : n ? `${n} archivos` : '';
  };
  entrada.addEventListener('change', mostrar);
  for (const ev of ['dragenter', 'dragover']) el.addEventListener(ev, e => { e.preventDefault(); el.classList.add('encima'); });
  for (const ev of ['dragleave', 'drop']) el.addEventListener(ev, e => { e.preventDefault(); el.classList.remove('encima'); });
  el.addEventListener('drop', e => {
    const soltados = [...(e.dataTransfer?.files || [])];
    if (!soltados.length) return;
    const dt = new DataTransfer();
    (multiple ? soltados : soltados.slice(0, 1)).forEach(a => dt.items.add(a));
    entrada.files = dt.files;
    mostrar();
  });
  return el;
}

/* ---------------- Plano y modelo de referencia: se piden una sola vez por proyecto ---------------- */
const BASE_PROYECTO = {
  plano: { texto: 'Suelta aquí el plano', ayuda: 'PDF o imagen · o pulsa para elegirlo', multiple: true },
  referencia: { texto: 'Suelta aquí el modelo de referencia', ayuda: '.ipt, .iam o un .zip con todo · o pulsa para elegirlo', multiple: true },
  rubrica: { texto: 'Suelta aquí la rúbrica (si la tienes)', ayuda: 'PDF, Word, Excel o texto · opcional', multiple: true }
};
const campoArchivo = tipo => {
  const b = BASE_PROYECTO[tipo], t = TIPOS_PROYECTO[tipo];
  const c = h(`<div class="campo-archivo"><span class="etiqueta">${esc(t.nombre === 'Planos' ? 'Plano de la profesora' : t.nombre)}${tipo === 'rubrica' || tipo === 'referencia' ? ' <small class="suave">(opcional)</small>' : ''}</span></div>`);
  c.append(zonaArchivo({ nombre: tipo, accept: t.ext.map(x => '.' + x).join(','), multiple: b.multiple, texto: b.texto, ayuda: b.ayuda }));
  return c;
};

/* ---------------- Regla propia del proyecto ----------------
   Un detalle que normalmente da igual pero que la profesora quiere que cuente en ESTE proyecto, para todos los alumnos.
   Se escribe con sus palabras, con su gravedad (opcional), y la aplica la IA. Se guarda en la tabla reglas_proyecto. */
const GRAVEDADES_REGLA = [['leve', 'Leve'], ['medio', 'Medio'], ['grave', 'Grave']];

// El formulario: filas con un cuadro para escribir y, a su derecha, la gravedad (opcional) y un botón para quitar esa regla;
// el botón «+» de abajo añade otra fila. «previas» = las reglas que ya tiene el proyecto.
function campoReglas(previas = []) {
  const c = h(`<div class="campo-reglas">
    <div class="reglas-cab"><span>Regla del proyecto <small class="suave">(opcional)</small></span><span>Gravedad <small class="suave">(opcional)</small></span><i></i></div>
    <div class="reglas-filas"></div>
    <button type="button" class="b solo chico" title="Añadir otra regla" aria-label="Añadir otra regla">${ico('sumar', 'p')}</button></div>`);
  const filas = $('.reglas-filas', c);
  // solo la primera fila lleva el ejemplo; las demás, «Otra regla»
  const ejemplo = () => [...filas.children].forEach((f, i) => { $('textarea', f).placeholder = i ? 'Otra regla' : 'Por ejemplo: no quiero chaflanes dibujados dentro del boceto de una extrusión'; });
  const nueva = (texto = '', gravedad = '') => {
    const f = h(`<div class="regla-fila"><textarea rows="3" maxlength="600" aria-label="Regla del proyecto" placeholder=""></textarea>
      <select aria-label="Gravedad"><option value="">Sin elegir</option>${GRAVEDADES_REGLA.map(([k, t]) => `<option value="${k}"${gravedad === k ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <button type="button" class="b solo chico peligro" title="Quitar esta regla" aria-label="Quitar esta regla">${ico('papelera', 'p')}</button></div>`);
    $('textarea', f).value = texto;
    // quitar una fila; si es la única, se queda vacía en vez de desaparecer
    $('button', f).onclick = () => {
      if (filas.children.length > 1) { f.remove(); ejemplo(); }
      else { $('textarea', f).value = ''; $('select', f).value = ''; $('textarea', f).focus(); }
    };
    filas.append(f);
    ejemplo();
    return f;
  };
  (previas.length ? previas : [{}]).forEach(r => nueva(r.texto || '', r.gravedad || ''));
  $(':scope > button', c).onclick = () => $('textarea', nueva()).focus();
  return c;
}
// Lo escrito en el formulario: una regla por cada cuadro con texto. Sin gravedad elegida cuenta como Leve.
function leerReglas(c) {
  return $$('.regla-fila', c).map(f => ({ regla: null, texto: $('textarea', f).value.replace(/\s+/g, ' ').trim().slice(0, 600), gravedad: $('select', f).value || 'leve' })).filter(r => r.texto);
}
// Primero se añaden las nuevas y solo después se quitan las viejas: si algo falla no se pierde ninguna regla
async function guardarReglas(proyectoId, reglas) {
  const viejas = await db.from('reglas_proyecto').select('id').eq('proyecto_id', proyectoId);
  if (viejas.error) return textoReglas(viejas.error);
  if (reglas.length) {
    const ins = await db.from('reglas_proyecto').insert(reglas.map((x, i) => ({ proyecto_id: proyectoId, orden: i + 1, regla: x.regla, texto: x.texto, gravedad: x.gravedad })));
    if (ins.error) return textoReglas(ins.error);
  }
  const ids = (viejas.data || []).map(x => x.id);
  if (ids.length) {
    const del = await db.from('reglas_proyecto').delete().in('id', ids);
    if (del.error) return textoReglas(del.error);
  }
  return '';
}
function textoReglas(e) {
  if (e && (e.code === '42P01' || e.code === 'PGRST205' || /reglas_proyecto/.test(e.message || ''))) return 'Las reglas del proyecto todavía no están activadas en la base de datos.';
  return textoError(e, 'No se han podido guardar las reglas. Inténtalo otra vez.');
}
// Las reglas de un proyecto, o null si la base de datos aún no tiene la tabla
async function reglasDe(proyectoId) {
  const r = await db.from('reglas_proyecto').select('id, regla, texto, gravedad').eq('proyecto_id', proyectoId).order('orden');
  return r.error ? null : r.data;
}
// Editar las reglas de un proyecto que ya existe
function editarReglas(p, previas, despues) {
  const f = h(`<form class="renombrar"><div class="campos"></div>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Guardar reglas</button><button type="button" class="b">Cancelar</button></div></form>`);
  const campo = campoReglas(previas);
  $('.campos', f).append(campo);
  const error = $('.error', f), [guardar, cancelar] = $$('.herramientas button', f);
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault(); error.hidden = true; guardar.disabled = true;
    const problema = await guardarReglas(p.id, leerReglas(campo));
    guardar.disabled = false;
    if (problema) { error.textContent = problema; error.hidden = false; return; }
    $('#d-aviso').close();
    avisar('Reglas guardadas. Valen para los próximos alumnos que corrijas.');
    despues?.();
  };
  dialogo(`Reglas · ${p.nombre}`, f);
}
// El panel de reglas de la página del proyecto
async function panelReglas(p, despues) {
  const reglas = await reglasDe(p.id);
  if (reglas === null) return null;
  const lista = reglas.length
    ? `<ul class="reglas-lista">${reglas.map(r => `<li><span class="gravedad ${({ grave: 'Alta', medio: 'Media', leve: 'Baja' })[r.gravedad]}">${esc(({ grave: 'Grave', medio: 'Medio', leve: 'Leve' })[r.gravedad])}</span> ${esc(r.texto)}</li>`).join('')}</ul>`
    : '<p class="vacio">Este proyecto no tiene reglas propias. Se corrige con los criterios de siempre.</p>';
  const boton = h(`<button type="button" class="b">${ico('lapiz', 'p')}${reglas.length ? 'Cambiar reglas' : 'Añadir reglas'}</button>`);
  boton.onclick = () => editarReglas(p, reglas, despues);
  const el = panel('Reglas del proyecto', 'birrete', lista, h('<div class="herramientas"></div>'));
  el.lastChild.append(boton);
  return el;
}

// Lo que le falta a un proyecto para poder corregir a un alumno: solo su plano.
// El modelo de referencia y la rúbrica son opcionales (sin ellos se corrige igual, pero con menos comprobaciones).
async function faltaBaseProyecto(p) {
  const arch = await pedir(db.from('proyecto_archivos').select('tipo').eq('proyecto_id', p.id));
  return ['plano'].filter(t => !arch.some(a => a.tipo === t));
}
// Lo opcional que el proyecto no tiene: sirve para avisar de qué se queda sin comprobar
async function faltaOpcionalProyecto(p) {
  const arch = await pedir(db.from('proyecto_archivos').select('tipo').eq('proyecto_id', p.id));
  const { data: pr } = await db.from('proyectos').select('rubrica_puntos').eq('id', p.id).maybeSingle();
  const { count: apartados } = await db.from('rubrica_apartados').select('id', { count: 'exact', head: true }).eq('proyecto_id', p.id);
  const conRubrica = !!(pr?.rubrica_puntos && Object.keys(pr.rubrica_puntos).length) || apartados > 0;
  return ['referencia', 'rubrica'].filter(t => t === 'rubrica' ? !conRubrica : !arch.some(a => a.tipo === t));
}
// Lo que pasa cuando falta algo opcional, en palabras normales
const SIN_OPCIONAL = {
  referencia: 'Sin modelo de referencia no se pueden comprobar las medidas de las piezas ni dar nota: se mira cómo está hecho el trabajo (bocetos, pasos, datos) y la IA lo compara con el plano.',
  rubrica: 'Sin rúbrica la nota se pone con la rúbrica general, no con la de este proyecto.'
};
// Comprueba lo elegido en el formulario antes de subir nada. Devuelve el problema, o '' si todo está bien.
function problemaArchivos(f, obligatorios) {
  for (const tipo of ['plano', 'referencia', 'rubrica']) {
    const l = [...(f.elements[tipo]?.files || [])], t = TIPOS_PROYECTO[tipo];
    if (!l.length) { if (obligatorios.includes(tipo)) return tipo === 'plano' ? 'Falta el plano de la profesora.' : 'Falta el modelo de referencia.'; continue; }
    const malo = l.find(a => !t.ext.includes((a.name.split('.').pop() || '').toLowerCase()));
    if (malo) return `«${malo.name}» no vale como ${t.nombre.toLowerCase()}: ${t.que}.`;
    const grande = l.find(a => a.size > MAX_ARCHIVO_PROYECTO);
    if (grande) return `«${grande.name}» pasa de 50 MB.`;
  }
  return '';
}
// Sube lo elegido en el formulario. «hechos» recuerda lo ya subido, para no repetirlo si hay que reintentar.
async function subirCamposBase(f, proyecto, hechos, boton) {
  for (const tipo of ['plano', 'referencia', 'rubrica']) {
    for (const a of [...(f.elements[tipo]?.files || [])]) {
      const k = `${tipo}|${a.name}|${a.size}`;
      if (hechos.has(k)) continue;
      if (boton) boton.textContent = `Subiendo ${a.name}…`;
      const problema = await guardarArchivoProyecto(proyecto, tipo, a);
      if (problema) return problema;
      hechos.add(k);
    }
  }
  return '';
}

// Falta el plano o el modelo: se piden aquí (se suben una vez y valen para todos los alumnos) y se sigue con lo que fuera
function subirBaseProyecto(proyecto, faltan, despues) {
  const f = h(`<form class="renombrar">
    <p>Para corregir a un alumno, <b>${esc(proyecto.nombre)}</b> necesita su plano. Se suben <b>una sola vez</b>: después, cada alumno solo necesita su archivo.</p>
    <div class="campos"></div>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('subir', 'p')}Subir y seguir</button><button type="button" class="b">Cancelar</button></div></form>`);
  $('.campos', f).append(...faltan.map(campoArchivo));
  const error = $('.error', f), [enviar, cancelar] = $$('.herramientas button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  const hechos = new Set();
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault(); error.hidden = true;
    const mal = problemaArchivos(f, faltan);
    if (mal) return decir(mal);
    enviar.disabled = true; cancelar.disabled = true;
    const problema = await subirCamposBase(f, proyecto, hechos, enviar);
    enviar.disabled = false; cancelar.disabled = false;
    enviar.innerHTML = `${ico('subir', 'p')}Subir y seguir`;
    if (problema) return decir(problema);
    $('#d-aviso').close();
    await pintar(true);
    despues?.();
  };
  dialogo(`Plano y modelo · ${proyecto.nombre}`, f);
}

/* ---------------- Clases y proyectos ---------------- */
const limpiaNombre = s => String(s || '').trim().replace(/\s+/g, ' ');

// Una clase es solo un nombre. El plano y el modelo se piden después, al crear su primer proyecto.
function nuevaClase() {
  const f = h(`<form class="renombrar">
    <p class="suave">Una clase agrupa sus proyectos. Ahora solo le pones nombre; dentro de ella crearás los proyectos (cada uno con su plano y su modelo).</p>
    <label>Nombre de la clase<input type="text" name="clase" maxlength="80" required autocomplete="off" spellcheck="false" placeholder="Por ejemplo: 2.º de Diseño"></label>
    <p class="suave">Lo puedes cambiar siempre que quieras.</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('sumar', 'p')}Crear clase</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [crear, cancelar] = $$('.herramientas button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault(); error.hidden = true;
    const nombre = limpiaNombre(f.clase.value);
    if (!nombre) return decir('Escribe el nombre de la clase.');
    crear.disabled = true; cancelar.disabled = true;
    try {
      const B = await base(true);
      if (B.grupos.some(x => x.nombre.toLowerCase() === nombre.toLowerCase())) throw new Error('Ya hay una clase con ese nombre.');
      const usadas = new Set(B.grupos.map(x => String(x.clave || x.nombre).toLowerCase()));
      let r = await db.from('grupos').insert({ nombre, clave: claveDe(nombre, usadas) }).select('id, nombre').single();
      if (r.error && /clave/.test(r.error.message)) r = await db.from('grupos').insert({ nombre }).select('id, nombre').single();
      if (r.error) throw new Error(r.error.code === '23505' ? 'Ya hay una clase con ese nombre.' : textoError(r.error, 'No se ha podido crear la clase. Inténtalo otra vez.'));
      $('#d-aviso').close();
      await base(true);
      location.hash = `#clases/${r.data.id}`;
      avisar(`Clase «${nombre}» creada. Ahora crea su primer proyecto.`, 6000);
    } catch (err) {
      crear.disabled = false; cancelar.disabled = false;
      decir(err.message);
    }
  };
  dialogo('Nueva clase', f);
  f.clase.focus();
}

// Un proyecto nuevo dentro de una clase: nombre, plano y modelo de referencia (se suben una vez y valen para todos sus alumnos)
function nuevoProyectoEn(grupo) {
  const f = h(`<form class="renombrar">
    <p class="suave">El proyecto se crea dentro de <b>${esc(grupo.nombre)}</b>. El plano se sube ahora, una sola vez: después, cada alumno solo necesita su archivo. El modelo de referencia y la rúbrica son opcionales: los puedes añadir cuando quieras.</p>
    <label>Nombre del proyecto<input type="text" name="nombre" maxlength="120" required autocomplete="off" spellcheck="false" placeholder="Por ejemplo: CINTA TRANSPORTADORA"></label>
    <div class="campos"></div>
    <div class="reglas-aqui"></div>
    <p class="suave">El nombre del proyecto lo puedes cambiar siempre que quieras.</p>
    <div class="alerta aviso-falta" role="alert" hidden></div>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('sumar', 'p')}Crear proyecto</button><button type="button" class="b">Cancelar</button></div></form>`);
  $('.campos', f).append(...['plano', 'referencia', 'rubrica'].map(campoArchivo));
  const campoRegl = campoReglas();
  $('.reglas-aqui', f).append(campoRegl);
  const error = $('.error', f), [crear, cancelar] = $$('.herramientas button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  const textoCrear = crear.innerHTML;
  cancelar.onclick = () => $('#d-aviso').close();
  // Si falta algo opcional, la primera vez se avisa de lo que se pierde; al pulsar otra vez se crea igualmente
  const avisoFalta = $('.aviso-falta', f);
  let avisado = false;
  const quitarAviso = () => { if (!avisado) return; avisado = false; avisoFalta.hidden = true; crear.innerHTML = textoCrear; };
  f.addEventListener('change', quitarAviso);
  // lo ya creado, por si hay que reintentar la subida sin duplicar nada
  let proy = null, ligado = false, reglasGuardadas = false, problemaReglas = '';
  const hechos = new Set();
  f.onsubmit = async ev => {
    ev.preventDefault(); error.hidden = true; problemaReglas = '';
    const nombre = limpiaNombre(f.nombre.value);
    if (!nombre && !proy) return decir('Escribe el nombre del proyecto.');
    const mal = problemaArchivos(f, ['plano']);
    if (mal) return decir(mal);
    const sinEso = ['referencia', 'rubrica'].filter(t => !(f.elements[t]?.files || []).length);
    if (sinEso.length && !avisado && !proy) {
      avisoFalta.innerHTML = `${ico('aviso')}<span><b>Fíjate en lo que falta:</b><br>${sinEso.map(t => esc(SIN_OPCIONAL[t])).join('<br>')}<br>Puedes seguir y añadirlo más tarde.</span>`;
      avisoFalta.hidden = false;
      crear.innerHTML = `${ico('sumar', 'p')}Crear de todas formas`;
      avisado = true;
      avisoFalta.scrollIntoView({ block: 'nearest' });
      return;
    }
    crear.disabled = true; cancelar.disabled = true;
    try {
      const B = await base(true);
      if (!proy) {
        if (B.proyectos.some(p => p.nombre.toLowerCase() === nombre.toLowerCase())) throw new Error('Ya hay un proyecto con ese nombre.');
        const usadas = new Set(B.proyectos.map(p => String(p.clave || p.nombre).toLowerCase()));
        const r = await db.from('proyectos').insert({ nombre, clave: claveDe(nombre, usadas) }).select('id, nombre, clave').single();
        if (r.error) throw new Error(r.error.code === '23505' ? 'Ya hay un proyecto con ese nombre.' : textoError(r.error, 'No se ha podido crear el proyecto. Inténtalo otra vez.'));
        proy = r.data;
      }
      if (!ligado) { await ligarProyectoAClase(proy.id, grupo.id); ligado = true; }
      const problema = await subirCamposBase(f, proy, hechos, crear);
      if (problema) throw new Error(problema);
      // Las reglas se guardan una sola vez; si fallan, el proyecto ya está creado y se pueden poner luego desde su página
      if (!reglasGuardadas) {
        const rs = leerReglas(campoRegl);
        if (rs.length) { problemaReglas = await guardarReglas(proy.id, rs); if (!problemaReglas) reglasGuardadas = true; }
      }
    } catch (err) {
      crear.disabled = false; cancelar.disabled = false; crear.innerHTML = textoCrear;
      return decir(err.message + (proy ? ' Lo ya creado se queda: pulsa otra vez para seguir donde se quedó.' : ''));
    }
    $('#d-aviso').close();
    await base(true);
    const conRubrica = [...hechos].some(k => k.startsWith('rubrica|'));
    location.hash = conRubrica ? `#proyectos/${proy.id}/rubrica` : `#proyectos/${proy.id}`;
    const sinModelo = ![...hechos].some(k => k.startsWith('referencia|'));
    if (problemaReglas) setTimeout(() => avisar(`El proyecto se ha creado, pero sus reglas no: ${problemaReglas} Puedes ponerlas desde la pestaña Rúbrica del proyecto.`, 12000), 300);
    avisar(conRubrica ? 'Listo. Pulsa «Leer» y luego «Guardar los puntos» para que la rúbrica cuente en la nota.' : `Listo: «${proy.nombre}» ya tiene su plano${sinModelo ? '' : ' y su modelo'}. Sube el archivo de cada alumno con «Subir entrega».${sinModelo ? ' Se corregirá sin comprobar medidas hasta que añadas el modelo de referencia.' : ''}`, 9000);
  };
  dialogo(`Nuevo proyecto · ${grupo.nombre}`, f);
  f.nombre.focus();
}

// Mover un proyecto a otra clase
function moverProyecto(p) {
  const B = _base;
  const f = h(`<form class="renombrar">
    <label>Clase<select name="clase">${B.grupos.map(g => `<option value="${esc(g.id)}"${p.grupo?.id === g.id ? ' selected' : ''}>${esc(g.nombre)}</option>`).join('')}</select></label>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Mover</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [mover, cancelar] = $$('.herramientas button', f);
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    mover.disabled = true;
    try { await ligarProyectoAClase(p.id, f.clase.value); }
    catch (err) { mover.disabled = false; error.textContent = err.message; error.hidden = false; return; }
    $('#d-aviso').close();
    await base(true); await pintar(true);
    avisar('Proyecto movido.');
  };
  dialogo(`Mover «${p.nombre}»`, f);
}

// Sube un archivo al proyecto. Devuelve '' si ha ido bien, o el problema en palabras normales.
async function guardarArchivoProyecto(proyecto, tipo, a) {
  const t = TIPOS_PROYECTO[tipo];
  if (!t.ext.includes((a.name.split('.').pop() || '').toLowerCase())) return `«${a.name}» no vale como ${t.nombre.toLowerCase()}: ${t.que}.`;
  if (a.size > MAX_ARCHIVO_PROYECTO) return `«${a.name}» pasa de 50 MB.`;
  const { data: { session } } = await db.auth.getSession();
  if (!session) return 'Se ha cerrado tu sesión. Entra otra vez.';
  const ruta = `${session.user.id}/${proyecto.id}/${tipo}/${azar()}_${nombreAlmacen(a.name)}`;
  const { error: e1 } = await db.storage.from('proyectos').upload(ruta, a, { contentType: a.type || 'application/octet-stream', upsert: false });
  if (e1) return textoError(e1, `No se ha podido subir «${a.name}». Revisa la conexión e inténtalo otra vez.`);
  const { error: e2 } = await db.from('proyecto_archivos').insert({ proyecto_id: proyecto.id, tipo, ruta_almacen: ruta, nombre: a.name, bytes: a.size, sha256: await huellaDe(a) });
  if (e2) { await db.storage.from('proyectos').remove([ruta]).catch(() => {}); return textoError(e2, `No se ha podido guardar «${a.name}».`); }
  return '';
}

// proyecto = { id, nombre }
function subirArchivosProyecto(proyecto) {
  const f = h(`<form class="renombrar">
    <label>Qué es<select name="tipo">${Object.entries(TIPOS_PROYECTO).map(([k, t]) => `<option value="${k}">${esc(t.nombre)}</option>`).join('')}</select></label>
    <p class="suave que"></p>
    <label>Archivos (hasta 50 MB cada uno)<input type="file" name="archivos" multiple required></label>
    <p class="suave">El PC que corrige los descarga de aquí: no hace falta tenerlos en ninguna carpeta.</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('subir', 'p')}Subir</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  const pistas = () => { const t = TIPOS_PROYECTO[f.tipo.value]; $('.que', f).textContent = t.que + '.'; f.archivos.accept = t.ext.map(x => '.' + x).join(','); };
  f.tipo.onchange = pistas; pistas();
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    const tipo = f.tipo.value, t = TIPOS_PROYECTO[tipo];
    const archivos = [...f.archivos.files];
    if (!archivos.length) return decir('Elige al menos un archivo.');
    const malo = archivos.find(a => !t.ext.includes((a.name.split('.').pop() || '').toLowerCase()));
    if (malo) return decir(`«${malo.name}» no vale como ${t.nombre.toLowerCase()}: ${t.que}.`);
    const grande = archivos.find(a => a.size > MAX_ARCHIVO_PROYECTO);
    if (grande) return decir(`«${grande.name}» pasa de 50 MB.`);
    enviar.disabled = true; cancelar.disabled = true;
    let hechos = 0;
    for (const a of archivos) {
      enviar.textContent = `Subiendo ${hechos + 1} de ${archivos.length}…`;
      const problema = await guardarArchivoProyecto(proyecto, tipo, a);
      if (problema) { decir(problema); break; }
      hechos++;
    }
    enviar.disabled = false; cancelar.disabled = false;
    enviar.innerHTML = `${ico('subir', 'p')}Subir`;
    if (hechos === archivos.length) $('#d-aviso').close();
    if (hechos && tipo === 'rubrica') {   // la rúbrica subida no cuenta en la nota hasta leerla y guardar sus puntos: te lleva allí
      location.hash = `#proyectos/${proyecto.id}/rubrica`;
      avisar('Rúbrica subida. Pulsa «Leer» y luego «Guardar los puntos» para que cuente en la nota.');
    } else if (hechos) { await pintar(true); avisar(hechos === 1 ? 'Archivo subido.' : `${hechos} archivos subidos.`); }
  };
  dialogo(`Subir archivos · ${proyecto.nombre}`, f);
}

// a = fila de proyecto_archivos { id, nombre, ruta_almacen }
async function quitarArchivoProyecto(a, boton) {
  if (!confirm(`¿Quitar «${a.nombre}» del proyecto? Se borra de la nube y el PC dejará de usarlo.`)) return;
  boton.disabled = true;
  const { error: e1 } = await db.storage.from('proyectos').remove([a.ruta_almacen]);
  const { error: e2 } = await db.from('proyecto_archivos').delete().eq('id', a.id);
  if (e1 || e2) { boton.disabled = false; return avisar('No se ha podido quitar. Inténtalo otra vez.'); }
  await pintar(true);
  avisar(`«${a.nombre}» quitado.`);
}
