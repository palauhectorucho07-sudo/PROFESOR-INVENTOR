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

function nuevoProyecto() {
  const f = h(`<form class="renombrar">
    <p class="suave">Después, dentro del proyecto, en «Recursos», subes el plano, la rúbrica y el modelo de referencia.</p>
    <label>Nombre del proyecto<input type="text" name="nombre" maxlength="120" required autocomplete="off" spellcheck="false" placeholder="Por ejemplo: CINTA TRANSPORTADORA"></label>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('sumar', 'p')}Crear proyecto</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [crear, cancelar] = $$('button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    const nombre = f.nombre.value.trim().replace(/\s+/g, ' ');
    if (!nombre) return decir('Escribe un nombre.');
    crear.disabled = true;
    const B = await base(true);
    if (B.proyectos.some(p => p.nombre.toLowerCase() === nombre.toLowerCase())) { crear.disabled = false; return decir('Ya hay un proyecto con ese nombre.'); }
    const usadas = new Set(B.proyectos.map(p => String(p.clave || p.nombre).toLowerCase()));
    const { data, error: e } = await db.from('proyectos').insert({ nombre, clave: claveDe(nombre, usadas) }).select('id').single();
    crear.disabled = false;
    if (e) return decir(e.code === '23505' ? 'Ya hay un proyecto con ese nombre.' : textoError(e, 'No se ha podido crear. Inténtalo otra vez.'));
    $('#d-aviso').close();
    await base(true);
    location.hash = `#proyectos/${data.id}/recursos`;
    avisar(`Proyecto «${nombre}» creado. Sube ahora su plano, su rúbrica y su modelo de referencia.`);
  };
  dialogo('Nuevo proyecto', f);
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
