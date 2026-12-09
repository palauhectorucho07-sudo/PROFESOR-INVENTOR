// Lo que solo se puede hacer en el ordenador del profesor: abrir piezas en Inventor.
// Dos formas de llegar a la app del PC (ABRIR APP.bat):
//  - la web servida por la propia app: lleva su código de acceso en <meta name="pi-pc"> y habla con ella directamente;
//  - la web de internet: abre una pestaña nueva en http://localhost:8765/abrir?... (una navegación normal, sin permisos del navegador).
//    Esa pestaña es de la app del PC, que abre la entrega en Inventor.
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

// Desde la web de internet: una pestaña nueva a la app del PC. Lleva la dirección de esta web como "referencia" (así la app sabe que viene de aquí y abre sola).
function abrirDesdeInternet(e, pieza) {
  if (!e.origen_hash) return fallo('Abrir en Inventor', new Error('Esta entrega no tiene huella: no se puede buscar en el ordenador.'));
  const a = document.createElement('a');
  a.href = `${APP_PC}/abrir?hash=${encodeURIComponent(e.origen_hash)}&pieza=${encodeURIComponent(pieza || '')}`;
  a.target = '_blank';
  a.rel = 'noopener';
  a.referrerPolicy = 'unsafe-url';
  document.body.append(a);
  a.click();
  a.remove();
  avisar('Se abre una pestaña nueva con la app de tu ordenador. Si da error, abre antes el programa Profesor Inventor (ABRIR APP.bat) y vuelve a pulsar.', 9000);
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
