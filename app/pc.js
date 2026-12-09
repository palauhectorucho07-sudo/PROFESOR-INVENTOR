// Lo que solo se puede hacer en el ordenador del profesor: abrir piezas en Inventor.
// Dos formas de llegar a la app del PC (ABRIR APP.bat):
//  - la web servida por la propia app: lleva su código de acceso en <meta name="pi-pc">;
//  - la web de internet: busca la app en este mismo ordenador (localhost, puertos 8765-8784); la app solo acepta de ella "ver si está abierta" y "abrir una entrega".
'use strict';
const PC = document.querySelector('meta[name="pi-pc"]')?.content || '';

class SinApp extends Error { }
let baseApp = '';
async function buscarApp() {
  if (baseApp) return baseApp;
  const probar = p => fetch(`http://localhost:${p}/api/ping`, { signal: AbortSignal.timeout(3000) })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('no')))
    .then(j => j && j.app === 'profesor-inventor' ? `http://localhost:${p}` : Promise.reject(new Error('no')));
  try { baseApp = await probar(8765); }
  catch { try { baseApp = await Promise.any(Array.from({ length: 19 }, (_, i) => probar(8766 + i))); } catch { baseApp = ''; } }
  return baseApp;
}

async function pc(ruta, cuerpo) {
  const cab = { 'Content-Type': 'application/json' };
  let base = '';
  if (PC) cab['X-Token'] = PC;
  else { base = await buscarApp(); if (!base) throw new SinApp(); }
  let r;
  try { r = await fetch(base + ruta, { method: 'POST', headers: cab, body: JSON.stringify(cuerpo) }); }
  catch { baseApp = ''; if (!PC) throw new SinApp(); throw new Error('La app del PC no responde. Comprueba que la ventana de Profesor Inventor sigue abierta.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 403 ? (PC ? 'La app del PC se ha reiniciado. Recarga esta página.' : 'La app del PC no acepta esta petición: puede ser una versión antigua. Vuelve a instalarla.') : j.error || 'La app del PC no ha podido hacerlo.');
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
  // La web de internet no encuentra la app del PC: o esta cerrada, o el navegador no deja hablar con ella.
  const enlace = h('<div class="herramientas" style="margin-top:12px"><a class="b" href="http://localhost:8765/web/" target="_blank" rel="noopener">Abrir la versión del PC</a></div>');
  dialogo(que, h('<div><p>No encuentro la app <b>Profesor Inventor</b> en este ordenador. Inventor solo se abre en el ordenador que lo tiene instalado.</p><p><b>1.</b> Abre el programa <b>Profesor Inventor</b> (su icono del escritorio o el archivo <b>ABRIR APP.bat</b>) y deja su ventana abierta.</p><p><b>2.</b> Vuelve aquí y pulsa otra vez el botón. Si Chrome o Edge preguntan si esta web puede <i>conectarse a dispositivos de tu red local</i>, pulsa <b>Permitir</b>.</p><p>Si sigue sin abrirse, usa la versión del PC (tendrás que iniciar sesión la primera vez):</p></div>'), enlace);
}
const fallo = (que, e) => dialogo(que, h(`<p>${esc(e.message)}</p>`));

// pieza vacía = la entrega entera
async function abrirEnInventor(e, pieza = '', boton, elegir) {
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
  } catch (err) { $('#toast').hidden = true; if (err instanceof SinApp) soloEnPC('Abrir en Inventor'); else fallo('Abrir en Inventor', err); }
  finally { if (boton) boton.disabled = false; }
}
