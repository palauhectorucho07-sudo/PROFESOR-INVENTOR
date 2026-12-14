// Lo que solo se puede hacer en el ordenador del profesor: abrir piezas en Inventor.
// Dos formas de llegar a la app del PC (ABRIR APP.bat):
//  - la web servida por la propia app: lleva su código de acceso en <meta name="pi-pc"> y habla con ella directamente;
//  - la web de internet: navega a http://localhost:8765/abrir?... (una navegación normal, sin permisos del navegador).
//    Esa página es de la app del PC, que abre la entrega en Inventor y vuelve a esta web.
'use strict';
const PC = document.querySelector('meta[name="pi-pc"]')?.content || '';
const APP_PC = 'http://localhost:8765';

async function pc(ruta, cuerpo) {
  let r;
  try { r = await fetch(ruta, { method: 'POST', headers: { 'X-Token': PC, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); }
  catch { throw new Error('La app del PC no responde. Comprueba que la ventana de Profesor Inventor sigue abierta.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 403 ? 'La app del PC se ha reiniciado. Recarga esta página.' : j.error || 'La app del PC no ha podido hacerlo.');
  return j;
}

let quitarAviso;
function avisar(texto, ms = 5000) {
  let el = $('#toast');
  if (!el) { el = h('<div id="toast" class="toast" role="status" aria-live="polite"></div>'); document.body.append(el); }
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(quitarAviso);
  quitarAviso = setTimeout(() => { el.hidden = true; }, ms);
}
const fallo = (que, e) => dialogo(que, h(`<p>${esc(e.message)}</p>`));

// Desde la web de internet: enlace profesorinventor:// (lo prepara INSTALAR.ps1 en el PC). Windows lanza la app del PC
// (la arranca escondida si estaba cerrada) y abre la entrega en Inventor. No hace falta tener nada abierto.
// Si el PC no tiene la app instalada, el navegador no hace nada: por eso se ofrece también descargar la entrega.
function abrirDesdeInternet(e, pieza) {
  if (!e.origen_hash) return fallo('Abrir en Inventor', new Error('Esta entrega no tiene huella: no se puede buscar en el ordenador.'));
  const consulta = `hash=${encodeURIComponent(e.origen_hash)}&pieza=${encodeURIComponent(pieza || '')}`;
  const a = document.createElement('a');
  a.href = `profesorinventor://abrir?${consulta}`;
  document.body.append(a); a.click(); a.remove();
  const cuerpo = h(`<div><p>Si el navegador pregunta, pulsa <b>Abrir Profesor Inventor</b>. Inventor tarda unos segundos en salir${pieza ? ` con <b>${esc(pieza)}</b>` : ''}.</p>
    <p class="suave">¿No pasa nada? En este ordenador falta la app de Profesor Inventor: ejecuta <b>INSTALAR.ps1</b> una vez. Mientras tanto, puedes descargar la entrega y abrirla tú en Inventor.</p></div>`);
  const botones = h('<div class="herramientas" style="margin-top:12px"><button type="button" class="b p">Volver a intentarlo</button></div>');
  botones.firstChild.onclick = () => { $('#d-aviso').close(); abrirDesdeInternet(e, pieza); };
  if (e.ruta_almacen) {
    const bajar = h('<button type="button" class="b">Descargar la entrega (.zip)</button>');
    bajar.onclick = async () => {
      bajar.disabled = true;
      const { data, error } = await db.storage.from('entregas').createSignedUrl(e.ruta_almacen, 120, { download: e.nombre_archivo || 'entrega.zip' });
      bajar.disabled = false;
      if (error || !data?.signedUrl) return avisar('No se ha podido descargar la entrega.');
      location.href = data.signedUrl;
    };
    botones.append(bajar);
  }
  dialogo('Abriendo en Inventor…', cuerpo, botones);
}

// pieza vacía = la entrega entera
async function abrirEnInventor(e, pieza = '', boton, elegir) {
  if (!PC) return abrirDesdeInternet(e, pieza);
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

// Los fallos iluminados sobre la máquina en 3D. Solo con la web abierta desde el PC: el modelo 3D no se sube a internet.
async function verFallos3D(e, corr, boton) {
  boton.disabled = true;
  avisar('Preparando el 3D…');
  try {
    await pc('/api/vista3d', { hash: corr.origen_hash, entrega: e.origen_hash });
    avisar('Abierto en una pestaña nueva.');
  } catch (err) { $('#toast').hidden = true; fallo('Ver fallos en 3D', err); }
  finally { boton.disabled = false; }
}
