// Subir una entrega (.zip) desde la web. El PC con Inventor la descarga, la analiza y sube el resultado.
// Privacidad: el nombre del archivo del alumno NO sale del navegador (suele llevar su nombre). En la nube se guarda como
// <código>.zip o «Entrega.zip», dentro de la carpeta privada de la profesora (el almacén «entregas» solo lo ve su dueña).
'use strict';
const MAX_ENTREGA = 50 * 1024 * 1024;   // el límite del almacén «entregas»

async function huellaDe(archivo) {
  const b = await crypto.subtle.digest('SHA-256', await archivo.arrayBuffer());
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// proyecto = { id, nombre, clave }
async function subirEntrega(proyecto) {
  const B = await base();
  const alumnos = [...B.alumnos].sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const f = h(`<form class="renombrar">
    <p class="suave">El archivo se guarda en tu espacio privado. El PC con Inventor lo analiza y aquí aparece el resultado. El nombre del archivo no se sube: aquí solo se ve el código del alumno.</p>
    <label>Entrega del alumno (.zip, hasta 50 MB)<input type="file" name="archivo" accept=".zip,application/zip" required></label>
    <label>Estudiante<select name="alumno"><option value="">Sin asignar</option>${alumnos.map(a => `<option value="${esc(a.id)}">${esc(a.codigo)}${B.G.get(a.grupo_id) ? ' · ' + esc(B.G.get(a.grupo_id).nombre) : ''}</option>`).join('')}</select></label>
    <p class="suave">Solo salen los alumnos que ya tienen código. Uno nuevo se añade desde el PC (los nombres reales no viven en internet).</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('subir', 'p')}Subir y corregir</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  cancelar.onclick = () => $('#d-aviso').close();
  const decir = t => { error.textContent = t; error.hidden = false; };

  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    const archivo = f.archivo.files[0];
    if (!archivo) return decir('Elige el archivo .zip.');
    if (!/\.zip$/i.test(archivo.name)) return decir('Tiene que ser un .zip. Si es una sola pieza, mételo en un .zip.');
    if (archivo.size > MAX_ENTREGA) return decir('Pesa más de 50 MB y no cabe. Quita lo que no haga falta (OldVersions, copias…) y vuelve a comprimirlo.');
    const alumno = alumnos.find(a => a.id === f.alumno.value) || null;
    const nombre = (alumno ? alumno.codigo : 'Entrega') + '.zip';
    enviar.disabled = true; cancelar.disabled = true;
    enviar.textContent = 'Subiendo…';
    let entregaId = null, ruta = null;
    const deshacer = async () => {
      if (ruta) await db.storage.from('entregas').remove([ruta]).catch(() => {});
      if (entregaId) await db.from('entregas').delete().eq('id', entregaId).then(() => {}, () => {});
    };
    try {
      const { data: { session } } = await db.auth.getSession();
      if (!session) throw new Error('Se ha cerrado tu sesión. Entra otra vez.');
      const sha = await huellaDe(archivo);
      const { data: e, error: e1 } = await db.from('entregas')
        .insert({ proyecto_id: proyecto.id, alumno_id: alumno?.id ?? null, origen_hash: 'web:' + sha, nombre_archivo: nombre, sha256: sha, recibida: new Date().toISOString() })
        .select('id').single();
      if (e1) throw new Error(e1.code === '23505' ? 'Esta misma entrega ya está subida.' : textoError(e1, 'No se ha podido registrar la entrega.'));
      entregaId = e.id;
      ruta = `${session.user.id}/${entregaId}/${nombre}`;
      const { error: e2 } = await db.storage.from('entregas').upload(ruta, archivo, { contentType: 'application/zip', upsert: false });
      if (e2) { ruta = null; throw new Error(textoError(e2, 'No se ha podido subir el archivo. Revisa la conexión e inténtalo otra vez.')); }
      const { error: e3 } = await db.from('entregas').update({ ruta_almacen: ruta }).eq('id', entregaId);
      if (e3) throw new Error('No se ha podido guardar la entrega.');
      const { error: e4 } = await db.from('trabajos').insert({
        script: 'corregir', entrega_id: entregaId,
        titulo: `Corregir ${alumno ? alumno.codigo : 'entrega'} · ${proyecto.nombre}`,
        parametros: { Proyecto: proyecto.clave || proyecto.nombre, entrega_almacen: ruta, ...(alumno ? { alumno_codigo: alumno.codigo } : {}) }
      });
      if (e4) throw new Error(textoError(e4, 'Se ha subido, pero no se ha podido pedir el análisis.'));
    } catch (err) {
      await deshacer();
      enviar.disabled = false; cancelar.disabled = false;
      enviar.innerHTML = `${ico('subir', 'p')}Subir y corregir`;
      return decir(err.message);
    }
    $('#d-aviso').close();
    await base(true);
    await pintar(true);
    refrescarActividad().catch(() => {});   // el panel de progreso aparece ya, sin esperar al aviso en directo
    const vivo = (await estadoPC().catch(() => ({}))).vivo;
    avisar(vivo ? 'Entrega subida. El PC con Inventor la está cogiendo.' : 'Entrega subida. El PC con Inventor está apagado: se analizará cuando se encienda.');
  };
  dialogo('Subir entrega', f);
}
