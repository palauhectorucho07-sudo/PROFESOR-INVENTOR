// Qué está haciendo el PC con Inventor: un panel siempre visible mientras haya trabajos esperando o en marcha,
// con el paso en que va, el porcentaje y cuánto queda (aproximado). Los datos los sube el PC cada 5 segundos
// (trabajos.resultado.progreso, ver app\nube.ps1): el paso, cuántos van y los nombres de las piezas del paso actual
// (con los nombres de alumnos ya tapados en el PC).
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

// Barra hecha de pasos: los terminados llenos, el actual a medias, los que faltan vacíos
function tramosPasos(p) {
  const fases = p?.fases?.length ? p.fases : null;
  if (!fases) return '';
  const dentro = p.n > 0 ? Math.max(0, Math.min(1, (p.i - 1) / p.n)) : 0;
  return `<div class="tramos" aria-hidden="true">${fases.map((f, k) => {
    const estado = k + 1 < p.paso ? 'hecho' : k + 1 === p.paso ? 'ahora' : '';
    return `<i class="${estado}" title="${esc(f)}"${estado === 'ahora' ? ` style="--lleno:${Math.round(dentro * 100)}%"` : ''}></i>`;
  }).join('')}</div>`;
}

// el PC escribe sin tildes (sus scripts son ANSI)
const conTildes = s => String(s || "").replace(/\banalisis\b/g, "análisis");

// completo = la vista de «Trabajos del PC»: lista de pasos y piezas una a una
function htmlProgreso(t, completo) {
  const i = infoProgreso(t);
  const p0 = t.estado === "en_curso" ? t.resultado?.progreso : null;
  const p = p0 ? { ...p0, fase: conTildes(p0.fase), fases: (p0.fases || []).map(conTildes) } : null;
  const tramos = tramosPasos(p);
  const barra = tramos || `<div class="barra-p ${i.indeterminado ? 'esperando' : ''}"><i style="width:${i.indeterminado ? 100 : i.pct}%"></i></div>`;
  const accesible = `role="progressbar" aria-valuemin="0" aria-valuemax="100" ${i.indeterminado ? '' : `aria-valuenow="${i.pct}"`} aria-label="${esc(i.titulo)}"`;
  const pieza = p?.actual ? `<p class="prog-pieza"><span class="girando" aria-hidden="true"></span><span class="nombre">${esc(p.actual)}</span>${p.n > 1 ? `<span class="suave">${p.i} de ${p.n}</span>` : ''}</p>` : '';
  const cab = `<div class="prog-cab"><b>${esc(p ? p.fase : i.titulo)}</b>${i.indeterminado ? '' : `<span class="prog-pct">${i.pct}<small>%</small></span>`}</div>`;
  const pie = `<p class="prog-pie suave">${[i.paso, i.restante, completo ? i.desde : ''].filter(Boolean).map(esc).join(' · ')}</p>`;
  if (!completo || !p?.fases?.length) {
    return `<div class="prog" ${accesible}>${cab}${barra}${pieza || (i.detalle && !p ? `<p class="prog-linea">${esc(i.detalle)}</p>` : '')}${pie}</div>`;
  }
  // Vista completa: cada paso con su estado y, en el actual, las piezas
  const pasos = p.fases.map((f, k) => {
    const n = k + 1, estado = n < p.paso ? 'hecho' : n === p.paso ? 'ahora' : 'falta';
    const marca = estado === 'hecho' ? ico('check', 'p') : estado === 'ahora' ? '<span class="girando"></span>' : n;
    let piezas = '';
    if (estado === 'ahora' && (p.actual || p.hechas?.length)) {
      const antes = Math.max(0, (p.i - 1) - (p.hechas?.length || 0));   // terminadas que ya no caben en la lista
      const faltan = Math.max(0, p.n - p.i);
      piezas = `<ul class="prog-piezas">${antes ? `<li class="mas">${antes} más ya revisadas</li>` : ''}
        ${(p.hechas || []).map(x => `<li class="hecha">${ico('check', 'p')}<span>${esc(x)}</span></li>`).join('')}
        ${p.actual ? `<li class="actual"><span class="girando"></span><span>${esc(p.actual)}</span><small>revisando ahora</small></li>` : ''}
        ${faltan ? `<li class="mas">${faltan === 1 ? 'Falta 1 más' : `Faltan ${faltan} más`}</li>` : ''}</ul>`;
    }
    const cuenta = estado === 'ahora' && p.n > 1 ? `<small>${p.i} de ${p.n}</small>` : '';
    return `<li class="${estado}"><span class="marca">${marca}</span><div><p class="paso-nombre">${esc(f)}${cuenta}</p>${piezas}</div></li>`;
  }).join('');
  return `<div class="prog completo" ${accesible}>${cab}${barra}${pie}<ol class="prog-pasos">${pasos}</ol></div>`;
}

function pintarActividad(activos) {
  const caja = $('#actividad');
  if (!caja) return;
  caja.hidden = !activos.length || ruta().pagina === 'trabajos';
  if (caja.hidden) return;
  const html = activos.map(t => `<a class="act-tarjeta" href="#trabajos"><span class="act-titulo">${ico(t.estado === 'pendiente' ? 'reloj' : 'rotar', 'p')}${esc(t.titulo || t.script)}</span>${htmlProgreso(t)}</a>`).join('');
  if (caja._html === html) return;   // igual que lo que ya se ve: no se toca (no parpadea ni se reinicia el giro)
  caja._html = html;
  const nuevo = document.createElement(caja.localName); nuevo.innerHTML = html;
  fusionarHijos(caja, nuevo);         // y si cambia, solo se actualiza lo que cambia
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
