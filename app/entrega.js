// Subir una entrega (.zip) desde la web. El PC con Inventor la descarga, la analiza y sube el resultado.
// Privacidad: el nombre del archivo del alumno NO sale del navegador (suele llevar su nombre). En la nube se guarda como
// <código>.zip o «Entrega.zip», dentro de la carpeta privada de la profesora (el almacén «entregas» solo lo ve su dueña).
'use strict';
const MAX_ENTREGA = 50 * 1024 * 1024;   // el límite del almacén «entregas»

async function huellaDe(archivo) {
  const b = await crypto.subtle.digest('SHA-256', await archivo.arrayBuffer());
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// Los alumnos creados en la web son W001, W002… Los del PC son A001…: así nunca coinciden.
const siguienteCodigoWeb = alumnos => 'W' + String(Math.max(0, ...alumnos.map(a => Number(/^W(\d+)$/.exec(a.codigo)?.[1] || 0))) + 1).padStart(3, '0');

// Deja el trabajo en la cola del PC con Inventor
async function pedirCorreccion(entregaId, proyecto, ruta, codigo) {
  const { error } = await db.from('trabajos').insert({
    script: 'corregir', entrega_id: entregaId,
    titulo: `Corregir ${codigo || 'entrega'} · ${proyecto.nombre}`,
    parametros: { Proyecto: proyecto.clave || proyecto.nombre, entrega_almacen: ruta, ...(codigo ? { alumno_codigo: codigo } : {}) }
  });
  if (error) throw new Error(textoError(error, 'No se ha podido pedir el análisis.'));
}

async function trasPedir(texto) {
  await base(true);
  await pintar(true);
  refrescarActividad().catch(() => {});   // el panel de progreso aparece ya, sin esperar al aviso en directo
  const vivo = (await estadoPC().catch(() => ({}))).vivo;
  avisar(`${texto} ${vivo ? 'El PC con Inventor la está cogiendo.' : 'El PC con Inventor está apagado: se analizará cuando se encienda.'}`);
}

// Otra corrección de una entrega ya subida (por ejemplo, después de cambiar los puntos de la rúbrica).
// e = la entrega, con su proyecto y su alumno. La corrección anterior queda en el Historial.
function volverACorregir(e, yaSubida = false) {
  const f = h(`<form class="renombrar">
    ${yaSubida ? `<p class="alerta" role="note">${ico('info')}<span>Ese archivo <b>ya estaba subido</b>: es la entrega de <b>${esc(e.quien)}</b>${e.proyecto ? ` en «${esc(e.proyecto.nombre)}»` : ''}. No se sube otra vez, para no tener el mismo trabajo dos veces.</span></p>` : ''}
    <p>Se hará una corrección nueva de <b>${esc(e.quien)}</b> con los puntos y los archivos que tiene ahora el proyecto. La anterior queda en el Historial.</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Volver a corregir</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [enviar, cancelar] = $$('button', f);
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    enviar.disabled = true;
    try {
      const enCola = await pedir(db.from('trabajos').select('id').eq('entrega_id', e.id).in('estado', ['pendiente', 'en_curso']));
      if (enCola.length) throw new Error('Esta entrega ya se está corrigiendo.');
      await pedirCorreccion(e.id, e.proyecto, e.ruta_almacen, e.alumno?.codigo);
    } catch (err) {
      enviar.disabled = false;
      error.textContent = err.message; error.hidden = false;
      return;
    }
    $('#d-aviso').close();
    await trasPedir('Pedida.');
  };
  dialogo('Volver a corregir', f);
}

// proyecto = { id, nombre, clave, grupo }
async function subirEntrega(proyecto) {
  const B = await base();
  // Antes del primer alumno, el proyecto necesita su plano y su modelo de referencia (una sola vez)
  const faltan = await faltaBaseProyecto(proyecto).catch(() => []);
  if (faltan.length) return subirBaseProyecto(proyecto, faltan, () => subirEntrega(proyecto));
  const clase = proyecto.grupo || null;
  // Lo opcional que falta (modelo de referencia, rúbrica): se avisa de lo que se pierde, sin impedir subir
  const opcional = await faltaOpcionalProyecto(proyecto).catch(() => []);
  const avisoOpcional = opcional.length ? `<div class="alerta" role="note">${ico('aviso')}<span><b>Este proyecto no tiene ${opcional.map(t => t === 'referencia' ? 'modelo de referencia' : 'rúbrica propia').join(' ni ')}.</b><br>${opcional.map(t => esc(SIN_OPCIONAL[t])).join('<br>')}<br><small>Lo puedes añadir cuando quieras en el proyecto, con «Subir archivos».</small></span></div>` : '';
  // los alumnos que se ofrecen al escribir: los de la clase del proyecto (o todos, si no tiene clase)
  const alumnos = [...B.alumnos].filter(a => !clase || a.grupo_id === clase.id || !a.grupo_id).sort((a, b) => quienEs(a).localeCompare(quienEs(b), 'es', { numeric: true }));
  const nuevoCodigo = siguienteCodigoWeb(B.alumnos);
  const f = h(`<form class="renombrar">
    <p class="suave">${clase ? `Clase <b>${esc(clase.nombre)}</b>. ` : ''}El plano de <b>${esc(proyecto.nombre)}</b> ya está guardado: aquí solo hace falta el archivo del alumno. Se guarda en tu espacio privado y el PC con Inventor lo analiza.</p>
    ${avisoOpcional}
    <div class="campo-archivo"></div>
    <label>Nombre del alumno<input type="text" name="alumno" list="alumnos-lista" maxlength="80" autocomplete="off" spellcheck="false" placeholder="Escribe el nombre (por ejemplo: Ana García)"></label>
    <datalist id="alumnos-lista">${alumnos.filter(a => a.nombre).map(a => `<option value="${esc(a.nombre)}"></option>`).join('')}</datalist>
    <p class="suave">Si ya existe un alumno con ese nombre se usa el suyo; si no, se crea. Si lo dejas vacío, se le pone un código (${nuevoCodigo}) y le pones el nombre después con el lápiz.</p>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">${ico('subir', 'p')}Subir y corregir</button><button type="button" class="b">Cancelar</button></div></form>`);
  $('.campo-archivo', f).append(zonaArchivo({ nombre: 'archivo', accept: '.zip,application/zip', texto: 'Suelta aquí el archivo del alumno', ayuda: 'o pulsa para elegirlo · .zip, hasta 50 MB' }));
  const error = $('.error', f), [enviar, cancelar] = $$('.herramientas button', f);
  cancelar.onclick = () => $('#d-aviso').close();
  const decir = t => { error.textContent = t; error.hidden = false; };

  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    const archivo = f.archivo.files[0];
    if (!archivo) return decir('Suelta o elige el archivo .zip del alumno.');
    if (!/\.zip$/i.test(archivo.name)) return decir('Tiene que ser un .zip. Si es una sola pieza, mételo en un .zip.');
    if (archivo.size > MAX_ENTREGA) return decir('Pesa más de 50 MB y no cabe. Quita lo que no haga falta (OldVersions, copias…) y vuelve a comprimirlo.');
    const escrito = limpiaNombre(f.alumno.value);
    // un alumno que ya existe (por su nombre o por su código); si no, se crea
    let alumno = escrito ? B.alumnos.find(a => (a.nombre || '').toLowerCase() === escrito.toLowerCase() || a.codigo.toLowerCase() === escrito.toLowerCase()) || null : null;
    const crear = !alumno;
    enviar.disabled = true; cancelar.disabled = true;
    enviar.textContent = 'Subiendo…';
    let entregaId = null, ruta = null, alumnoCreado = null, repetida = null;
    const deshacer = async () => {
      if (ruta) await db.storage.from('entregas').remove([ruta]).catch(() => {});
      if (entregaId) await db.from('entregas').delete().eq('id', entregaId).then(() => {}, () => {});
      if (alumnoCreado) await db.from('alumnos').delete().eq('id', alumnoCreado).then(() => {}, () => {});
    };
    try {
      const { data: { session } } = await db.auth.getSession();
      if (!session) throw new Error('Se ha cerrado tu sesión. Entra otra vez.');
      const sha = await huellaDe(archivo);
      // La misma entrega no se sube dos veces: se ofrece volver a corregir la que ya está
      const ya = (await pedir(db.from('entregas').select('id').eq('origen_hash', 'web:' + sha).limit(1)))[0];
      if (ya) repetida = (await base(true)).E.get(ya.id);
      if (!ya) {
        if (crear) {
          const fila = { codigo: nuevoCodigo, ...(escrito ? { nombre: escrito } : {}), ...(clase ? { grupo_id: clase.id } : {}) };
          const { data: a, error: e0 } = await db.from('alumnos').insert(fila).select('id, codigo').single();
          if (e0) throw new Error(e0.code === '23505' ? 'Ya hay un alumno con ese nombre o código. Cierra y vuelve a abrir esta ventana.' : textoError(e0, 'No se ha podido crear el alumno.'));
          alumno = a; alumnoCreado = a.id;
        }
        const nombre = (alumno ? alumno.codigo : 'Entrega') + '.zip';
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
        await pedirCorreccion(entregaId, proyecto, ruta, alumno?.codigo);
      }
    } catch (err) {
      await deshacer();
      enviar.disabled = false; cancelar.disabled = false;
      enviar.innerHTML = `${ico('subir', 'p')}Subir y corregir`;
      return decir(err.message);
    }
    $('#d-aviso').close();
    if (repetida?.ruta_almacen) return volverACorregir(repetida, true);
    if (repetida) return dialogo('Subir entrega', h('<p>Esta misma entrega ya está subida.</p>'));
    await trasPedir(alumnoCreado ? `Entrega subida${escrito ? ' de ' + escrito : ' como ' + alumno.codigo}.` : 'Entrega subida.');
  };
  dialogo(`Subir entrega · ${proyecto.nombre}`, f);
}
