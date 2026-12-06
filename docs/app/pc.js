// Lo que solo se puede hacer en el ordenador del profesor: abrir piezas en Inventor y crear el PDF de cada alumno.
// Funciona cuando la web la sirve la app del PC (ABRIR APP.bat), que añade su código de acceso en <meta name="pi-pc">.
'use strict';
const PC = document.querySelector('meta[name="pi-pc"]')?.content || '';

async function pc(ruta, cuerpo) {
  let r;
  try { r = await fetch(ruta, { method: 'POST', headers: { 'X-Token': PC, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); }
  catch { throw new Error('La app del PC no responde. Comprueba que la ventana de Profesor Inventor sigue abierta.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 403 ? 'La app del PC se ha reiniciado. Recarga esta página.' : j.error || 'La app del PC no ha podido hacerlo.');
  return j;
}

let quitarAviso;
function avisar(texto) {
  let el = $('#toast');
  if (!el) { el = h('<div id="toast" class="toast" role="status" aria-live="polite"></div>'); document.body.append(el); }
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(quitarAviso);
  quitarAviso = setTimeout(() => { el.hidden = true; }, 5000);
}
function soloEnPC(que) {
  dialogo(que, h('<div><p>Esto solo se puede hacer en el ordenador que tiene Inventor. Esta página de internet sirve para consultar.</p><p>Allí, abre el programa <b>Profesor Inventor</b> con su icono del escritorio (o con el archivo <b>ABRIR APP.bat</b> de su carpeta). Se abrirá esta misma web con los botones de corregir y abrir en Inventor.</p></div>'));
}
const fallo = (que, e) => dialogo(que, h(`<p>${esc(e.message)}</p>`));

// pieza vacía = la entrega entera
async function abrirEnInventor(e, pieza = '', boton, elegir) {
  if (!PC) return soloEnPC('Abrir en Inventor');
  if (boton) boton.disabled = true;
  avisar('Abriendo…');
  try {
    const r = await pc('/api/abrir-pieza', { hash: e.origen_hash, pieza, elegir });
    if (r.falta) {
      const botones = h('<div class="herramientas" style="margin-top:12px"><button type="button" class="b p">Elegir el archivo</button><button type="button" class="b">Elegir la carpeta</button></div>');
      const [archivo, carpeta] = botones.children;
      const otra = tipo => () => { $('#d-aviso').close(); abrirEnInventor(e, pieza, null, tipo); };
      archivo.onclick = otra('archivo');
      carpeta.onclick = otra('carpeta');
      $('#toast').hidden = true;
      dialogo('No encuentro la entrega', h(`<p>${esc(r.mensaje)} Búscala una vez y la recordaré.</p>`), botones);
    } else avisar(r.mensaje || 'Abierto.');
  } catch (err) { $('#toast').hidden = true; fallo('Abrir en Inventor', err); }
  finally { if (boton) boton.disabled = false; }
}

// que = { hash } (un alumno) o { proyecto } (todos los corregidos)
async function crearInforme(que, boton) {
  if (!PC) return soloEnPC('PDF para el alumno');
  if (boton) boton.disabled = true;
  avisar('Creando el PDF…');
  try {
    const r = await pc('/api/informe', que);
    const avisos = r.informes.filter(i => i.aviso);
    avisar(r.informes.length === 1 ? 'PDF creado. Se ha abierto la carpeta donde está.' : `${r.informes.length} PDF creados. Se ha abierto la carpeta.`);
    if (avisos.length) dialogo('Revisa antes de subirlo', h(`<ul class="md">${avisos.map(i => `<li><b>${esc(i.alumno)}</b>: ${esc(i.aviso)}</li>`).join('')}</ul>`));
  } catch (err) { $('#toast').hidden = true; fallo('PDF para el alumno', err); }
  finally { if (boton) boton.disabled = false; }
}
