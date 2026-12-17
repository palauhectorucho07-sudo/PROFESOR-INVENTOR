// Borrar lo que se ha añadido por error (entregas, alumnos, proyectos y clases) y añadir alumnos desde un proyecto.
// Todo lo que se borra pide confirmación, borra también los archivos de la nube y no se puede deshacer.
'use strict';

const unos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Quita archivos de un almacén (en tandas de 100). Devuelve true si todo salió bien.
async function quitarDelAlmacen(almacen, rutas) {
  const l = [...new Set(rutas.filter(Boolean))];
  for (let i = 0; i < l.length; i += 100) {
    const { error } = await db.storage.from(almacen).remove(l.slice(i, i + 100));
    if (error) return false;
  }
  return true;
}
// Borra filas por su id (en tandas, para que la dirección no se haga enorme). Devuelve true si salió bien.
async function borrarFilas(tabla, ids) {
  const l = [...new Set(ids)];
  for (let i = 0; i < l.length; i += 100) {
    const { error } = await db.from(tabla).delete().in('id', l.slice(i, i + 100));
    if (error) return false;
  }
  return true;
}
// Las entregas que se llevan por delante: las indicadas, las de esos alumnos y las de esos proyectos
function entregasAfectadas(B, { entregas = [], alumnos = [], proyectos = [] }) {
  const ids = new Set(entregas.map(x => x.id)), a = new Set(alumnos.map(x => x.id)), p = new Set(proyectos.map(x => x.id));
  return B.entregas.filter(e => ids.has(e.id) || (e.alumno_id && a.has(e.alumno_id)) || p.has(e.proyecto_id));
}

// Borra, por este orden: archivos de la nube → entregas → proyectos → alumnos → clase.
// Si algo falla se para ahí y devuelve el texto del problema (se puede repetir). Si todo sale bien, devuelve ''.
async function borrarTodo({ entregas = [], alumnos = [], proyectos = [], grupo = null }) {
  const B = await base(true);
  const afectadas = entregasAfectadas(B, { entregas, alumnos, proyectos });
  let deProyecto = [];
  if (proyectos.length) {
    const { data, error } = await db.from('proyecto_archivos').select('ruta_almacen').in('proyecto_id', proyectos.map(p => p.id));
    if (error) return 'No se han podido leer los archivos del proyecto. No se ha borrado nada: inténtalo otra vez.';
    deProyecto = (data || []).map(x => x.ruta_almacen);
  }
  if (!await quitarDelAlmacen('entregas', afectadas.map(e => e.ruta_almacen))) return 'No se han podido borrar los archivos subidos. No se ha borrado nada más: inténtalo otra vez.';
  if (!await quitarDelAlmacen('proyectos', deProyecto)) return 'No se han podido borrar los archivos del proyecto. No se ha borrado nada más: inténtalo otra vez.';
  if (afectadas.length && !await borrarFilas('entregas', afectadas.map(e => e.id))) return 'No se han podido borrar las entregas. Inténtalo otra vez.';
  if (proyectos.length && !await borrarFilas('proyectos', proyectos.map(p => p.id))) return 'No se han podido borrar los proyectos. Inténtalo otra vez.';
  if (alumnos.length && !await borrarFilas('alumnos', alumnos.map(a => a.id))) return 'No se han podido borrar los alumnos. Inténtalo otra vez.';
  if (grupo && !await borrarFilas('grupos', [grupo.id])) return 'No se ha podido borrar la clase. Inténtalo otra vez.';
  return '';
}
// Pide confirmar, borra, recarga y avisa. «volverA» = dirección a la que ir si lo borrado es lo que se está viendo.
async function ejecutarBorrado(pregunta, que, hecho, volverA) {
  if (!pregunta()) return;
  const fallo = await borrarTodo(que);
  _leido = 0;
  if (fallo) { await pintar(true).catch(() => {}); return avisar(fallo); }
  if (volverA && location.hash !== volverA) location.hash = volverA; else await pintar(true);
  avisar(hecho);
}

// Solo las entregas de un alumno en un proyecto (el alumno se queda en la clase, como «Pendiente»).
// a = { quien, t } donde t es una entrega suya. volverA = adónde ir si se está viendo su página.
async function borrarEntregasAlumno(p, a, volverA) {
  const B = await base();
  const mias = B.entregas.filter(e => e.proyecto_id === p.id && claveAlumno(e) === claveAlumno(a.t));
  if (!mias.length) return;
  return ejecutarBorrado(
    () => confirm(`¿Borrar el trabajo de ${a.quien} en «${p.nombre}»?\n\nSe borra ${mias.length === 1 ? 'su entrega' : `sus ${mias.length} entregas`}, con las correcciones y el archivo subido. No se puede deshacer.\nEl alumno sigue en la clase, como pendiente.`),
    { entregas: mias }, `Trabajo de ${a.quien} borrado.`, volverA);
}
// Una sola entrega (una versión), por ejemplo la que se subió por error.
async function borrarUnaEntrega(e, volverA) {
  return ejecutarBorrado(
    () => confirm(`¿Borrar esta entrega de ${e.quien}${e.nombre_archivo ? ` («${e.nombre_archivo}»)` : ''}?\n\nSe borra con su corrección y el archivo subido. No se puede deshacer.`),
    { entregas: [e] }, 'Entrega borrada.', volverA);
}
// El alumno entero: su ficha, todas sus entregas (de todos los proyectos) y sus archivos.
async function eliminarAlumno(al, volverA) {
  const B = await base();
  const n = entregasAfectadas(B, { alumnos: [al] }).length;
  const quien = quienEs(al);
  return ejecutarBorrado(
    () => confirm(`¿Eliminar a ${quien} del todo?\n\nSe borra el alumno${n ? ` y ${unos(n, 'entrega', 'entregas')} (de todos los proyectos), con sus correcciones y archivos` : ''}. Desaparece de la clase y de los proyectos.\nNo se puede deshacer.`),
    { alumnos: [al] }, `${quien} eliminado.`, volverA);
}
// El proyecto entero: sus entregas, plano, rúbrica, modelo, reglas y lo aprendido en él. Los alumnos se quedan en su clase.
async function eliminarProyecto(p) {
  const B = await base();
  const n = entregasAfectadas(B, { proyectos: [p] }).length;
  return ejecutarBorrado(
    () => confirm(`¿Eliminar el proyecto «${p.nombre}»?\n\nSe borra con ${unos(n, 'entrega', 'entregas')} y sus correcciones, su plano, su rúbrica, su modelo, sus reglas y lo aprendido en él, y los archivos de la nube. Los alumnos siguen en la clase.\nNo se puede deshacer.`),
    { proyectos: [p] }, `Proyecto «${p.nombre}» eliminado.`, '#clases/' + (p.grupo?.id || 'sin'));
}
// La clase entera: sus proyectos, sus alumnos y todo lo que tienen. Si tiene cosas dentro, hay que escribir BORRAR.
async function eliminarClase(g) {
  const B = await base();
  const proyectos = B.proyectos.filter(p => p.grupo?.id === g.id), alumnos = B.alumnos.filter(a => a.grupo_id === g.id);
  const n = entregasAfectadas(B, { proyectos, alumnos }).length;
  const vacia = !proyectos.length && !alumnos.length;
  const detalle = `${unos(proyectos.length, 'proyecto', 'proyectos')}, ${unos(alumnos.length, 'alumno', 'alumnos')} y ${unos(n, 'entrega', 'entregas')}`;
  return ejecutarBorrado(
    () => vacia ? confirm(`¿Eliminar la clase «${g.nombre}»? Está vacía. No se puede deshacer.`)
      : (prompt(`Vas a eliminar la clase «${g.nombre}» y TODO lo que tiene dentro: ${detalle}, con sus correcciones y archivos. No se puede deshacer.\n\nEscribe BORRAR para confirmarlo.`) || '').trim().toUpperCase() === 'BORRAR',
    { proyectos, alumnos, grupo: g }, `Clase «${g.nombre}» eliminada.`, '#clases');
}

// Añadir alumnos desde un proyecto: quedan en la clase del proyecto y salen como «Pendiente» hasta que entreguen.
function anadirAlumnos(p) {
  if (!p.grupo?.id) return avisar('Este proyecto no está en ninguna clase. Muévelo a una (Más opciones → Mover a otra clase) y podrás añadir alumnos.');
  const f = h(`<form class="renombrar"><p class="suave">Se guardan en la clase <b>${esc(p.grupo.nombre)}</b> y salen como <b>Pendiente</b> hasta que entreguen su trabajo.</p>
    <label>Nombre del alumno <small class="suave">(si son varios, uno por línea)</small><textarea name="nombres" rows="4" maxlength="3000" required autocomplete="off" spellcheck="false" placeholder="Nombre y apellidos"></textarea></label>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Añadir</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    const nombres = f.nombres.value.split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!nombres.length) return decir('Escribe al menos un nombre.');
    if (nombres.length > 60) return decir('Son demasiados de una vez (máximo 60).');
    if (nombres.some(s => s.length > 80)) return decir('Un nombre es demasiado largo (máximo 80 letras).');
    const claves = nombres.map(s => s.toLowerCase());
    if (new Set(claves).size !== claves.length) return decir('Hay un nombre repetido en la lista.');
    enviar.disabled = true; cancelar.disabled = true;
    const B = await base(true);
    const repetido = nombres.find(s => B.alumnos.some(a => (a.nombre || '').toLowerCase() === s.toLowerCase()));
    if (repetido) { enviar.disabled = false; cancelar.disabled = false; return decir(`Ya hay un alumno que se llama «${repetido}».`); }
    const lista = [...B.alumnos], filas = [];
    for (const nombre of nombres) { const codigo = siguienteCodigoWeb(lista); lista.push({ codigo }); filas.push({ codigo, nombre, grupo_id: p.grupo.id }); }
    const { error: e } = await db.from('alumnos').insert(filas);
    enviar.disabled = false; cancelar.disabled = false;
    if (e) return decir(e.code === '23505' ? 'Ya hay un alumno con ese nombre o código.' : 'No se han podido añadir. Inténtalo otra vez.');
    $('#d-aviso').close();
    _leido = 0;
    await pintar(true);
    avisar(filas.length === 1 ? `${nombres[0]} añadido: sale como pendiente.` : `${filas.length} alumnos añadidos: salen como pendientes.`);
  };
  dialogo(`Añadir alumnos · ${p.nombre}`, f);
  f.nombres.focus();
}
