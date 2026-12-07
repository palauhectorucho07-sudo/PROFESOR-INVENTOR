// Qué está haciendo el PC con Inventor: un panel siempre visible mientras haya trabajos esperando o en marcha,
// con el paso en que va, el porcentaje y cuánto queda (aproximado). Los datos los sube el PC cada 5 segundos
// (trabajos.resultado.progreso, ver app\nube.ps1). No lleva nombres de archivos: solo el paso y cuántos van.
'use strict';
const TRABAJO_ACTIVO = ['pendiente', 'en_curso'];
let _activos = new Map();       // trabajos que estaban esperando o en marcha en el último repaso, para avisar cuando terminen
let _pcVivo = null, _pcNombre = '', _tictac = null;

function enTiempo(ms) {
  const m = Math.ceil(ms / 60000);
  if (ms < 60000) return 'menos de 1 min';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

// Calcula qué se enseña de un trabajo
function infoProgreso(t) {
  if (t.estado === 'pendiente') {
    const quien = _pcVivo === false ? 'El PC con Inventor está apagado (o la app cerrada): se hará cuando se abra.'
      : _pcVivo ? `El PC ${_pcNombre} lo cogerá en unos segundos.` : '';
    return { pct: 0, indeterminado: true, titulo: 'Esperando al PC con Inventor', detalle: quien, restante: '', paso: '' };
  }
  const p = t.resultado?.progreso;
  const pct = Math.max(0, Math.min(99, Number(p?.pct) || 0));
  const detalle = p ? `${p.fase}${p.n > 1 ? ` · ${p.i} de ${p.n}` : ''}` : 'Arrancando Inventor…';
  const paso = p?.paso ? `Paso ${p.paso} de ${p.pasos}` : '';
  let restante = '';
  const ini = Date.parse(t.empezado);
  if (ini && pct >= 8) {
    const gastado = Date.now() - ini;
    restante = `Quedan unos ${enTiempo(gastado / (pct / 100) - gastado)} (aproximado)`;
  } else if (ini) restante = 'Calculando cuánto queda…';
  return { pct, indeterminado: !p, titulo: 'Corrigiendo ahora', detalle, restante, paso, desde: ini ? `Empezó hace ${enTiempo(Date.now() - ini)}` : '' };
}

function htmlProgreso(t) {
  const i = infoProgreso(t);
  const barra = `<div class="barra-p ${i.indeterminado ? 'esperando' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" ${i.indeterminado ? '' : `aria-valuenow="${i.pct}"`} aria-label="${esc(i.titulo)}"><i style="width:${i.indeterminado ? 100 : i.pct}%"></i></div>`;
  return `<div class="prog"><div class="prog-cab"><b>${esc(i.titulo)}</b>${i.indeterminado ? '' : `<span>${i.pct} %</span>`}</div>${barra}
    ${i.detalle ? `<p class="prog-linea">${esc(i.detalle)}</p>` : ''}
    <p class="prog-pie suave">${[i.paso, i.restante, i.desde].filter(Boolean).map(esc).join(' · ')}</p></div>`;
}

function pintarActividad(activos) {
  const caja = $('#actividad');
  if (!caja) return;
  caja.hidden = !activos.length || ruta().pagina === 'trabajos';
  if (caja.hidden) return;
  caja.innerHTML = activos.map(t => `<a class="act-tarjeta" href="#trabajos"><span class="act-titulo">${ico(t.estado === 'pendiente' ? 'reloj' : 'rotar', 'p')}${esc(t.titulo || t.script)}</span>${htmlProgreso(t)}</a>`).join('');
}

// Repasa los trabajos, pinta el panel y avisa de los que acaban de terminar
async function refrescarActividad() {
  const l = await pedir(db.from('trabajos').select('id, titulo, script, estado, creado, empezado, terminado, error, resultado').order('creado', { ascending: false }).limit(15));
  const activos = l.filter(t => TRABAJO_ACTIVO.includes(t.estado)).reverse();   // el más antiguo, primero
  if (activos.some(t => t.estado === 'pendiente')) {
    const pc = await estadoPC().catch(() => null);
    _pcVivo = pc ? pc.vivo : null; _pcNombre = pc?.nombre || '';
  }
  for (const [id, antes] of _activos) {
    if (activos.some(t => t.id === id)) continue;
    const ahora = l.find(t => t.id === id);
    if (!ahora) continue;
    const nombre = antes.titulo || antes.script;
    avisar(ahora.estado === 'ok' ? `Terminado: ${nombre}. Ya puedes ver el resultado.`
      : ahora.estado === 'cancelado' ? `Cancelado: ${nombre}.`
      : `No ha salido bien: ${nombre}${ahora.error ? '. ' + ahora.error : ''}`);
    if (ahora.estado === 'ok') { _leido = 0; if (ruta().pagina !== 'trabajos') pintar(true); }
  }
  _activos = new Map(activos.map(t => [t.id, t]));
  _ultimosActivos = activos;
  pintarActividad(activos);
  // mientras haya algo en marcha se repasa cada 5 s (también hay aviso en directo, pero así el «quedan…» no se queda parado)
  clearTimeout(_tictac);
  if (activos.length) _tictac = setTimeout(() => refrescarActividad().catch(() => {}), 5000);
}
let _ultimosActivos = [];
window.addEventListener('hashchange', () => pintarActividad(_ultimosActivos));
