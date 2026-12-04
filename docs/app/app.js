// Web de consulta: inicia sesión en Supabase y lee de allí. No necesita que el PC con Inventor esté encendido.
// La clave pública se puede publicar: sin iniciar sesión no da acceso a ningún dato (RLS). Nunca pongas aquí la clave service_role.
'use strict';
const db = window.supabase.createClient('https://hwiangomjuglmblqvyta.supabase.co', 'sb_publishable_Ie9FH2eHW5ntcWeEfUX7HQ_kdH9j0Kb');

const $ = (s, e = document) => e.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fecha = f => f ? new Date(f).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const hora = f => f ? new Date(f).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
async function pedir(consulta) { const { data, error } = await consulta; if (error) throw new Error(error.message); return data; }
async function contar(tabla) { const { count, error } = await db.from(tabla).select('id', { count: 'exact', head: true }); if (error) throw new Error(error.message); return count; }

const GRAVEDAD = { grave: '🔴 Grave', medio: '🟠 Medio', leve: '🟡 Leve' };
const ESTADO = { pendiente: '⏳ Esperando', en_curso: '⚙️ En marcha', ok: '✅ Hecho', error: '❌ Error', cancelado: '⛔ Cancelado', interrumpido: '⚠ Interrumpido' };
const ENTREGA = 'entregas(nombre_archivo, proyectos(nombre), alumnos(codigo))';

function tabla(cabeceras, filas) {
  return h(`<table><thead><tr>${cabeceras.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table>`);
}
function tarjeta(titulo, contenido) {
  const t = h(`<div class="tarjeta">${titulo ? `<h3>${esc(titulo)}</h3>` : ''}</div>`);
  if (typeof contenido === 'string') t.insertAdjacentHTML('beforeend', contenido); else if (contenido) t.append(contenido);
  return t;
}
const vacio = t => `<p class="vacio">${esc(t)}</p>`;
const cabecera = (titulo, sub) => h(`<div><h2>${esc(titulo)}</h2><p class="sub">${esc(sub || '')}</p></div>`);
function filasClicables(t) { t.querySelectorAll('tr[data-ir]').forEach(tr => tr.onclick = () => { location.hash = tr.dataset.ir; }); return t; }

// Markdown sencillo: todo se escapa antes de dar formato
function markdown(src) {
  const lin = String(src || '').replace(/\r/g, '').split('\n'); let out = ''; let i = 0;
  const inl = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
  while (i < lin.length) {
    const l = lin[i]; let m;
    if (/^```/.test(l)) { let b = ''; i++; while (i < lin.length && !/^```/.test(lin[i])) b += lin[i++] + '\n'; i++; out += `<pre class="log">${esc(b)}</pre>`; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) { out += `<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`; i++; continue; }
    if (/^\s*\|/.test(l) && i + 1 < lin.length && /^\s*\|?\s*:?-{2,}/.test(lin[i + 1])) {
      const celdas = s => s.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
      out += '<table><thead><tr>' + celdas(l).map(c => `<th>${inl(c)}</th>`).join('') + '</tr></thead><tbody>'; i += 2;
      while (i < lin.length && /^\s*\|/.test(lin[i])) out += '<tr>' + celdas(lin[i++]).map(c => `<td>${inl(c)}</td>`).join('') + '</tr>';
      out += '</tbody></table>'; continue;
    }
    if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
      const ord = /^\s*\d+\./.test(l); out += ord ? '<ol>' : '<ul>';
      while (i < lin.length && /^\s*([-*+]|\d+\.)\s+/.test(lin[i])) { const ind = lin[i].match(/^\s*/)[0].length; out += `<li style="margin-left:${ind * 8}px">${inl(lin[i].replace(/^\s*([-*+]|\d+\.)\s+/, ''))}</li>`; i++; }
      out += ord ? '</ol>' : '</ul>'; continue;
    }
    if (/^>\s?/.test(l)) { let b = ''; while (i < lin.length && /^>\s?/.test(lin[i])) b += inl(lin[i++].replace(/^>\s?/, '')) + '<br>'; out += `<blockquote>${b}</blockquote>`; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (!l.trim()) { i++; continue; }
    let p = ''; while (i < lin.length && lin[i].trim() && !/^(#|\s*\||\s*([-*+]|\d+\.)\s|>|```)/.test(lin[i])) p += inl(lin[i++]) + ' ';
    if (!p) { p = inl(l); i++; }
    out += `<p>${p}</p>`;
  }
  return out;
}

// El PC está encendido (con la app abierta) si ha dado señales hace menos de 90 segundos
async function estadoPC() {
  const l = await pedir(db.from('dispositivos').select('nombre, ultimo_latido').eq('revocado', false));
  const vivo = l.find(d => d.ultimo_latido && Date.now() - new Date(d.ultimo_latido) < 90000);
  return { vivo: !!vivo, nombre: vivo?.nombre, ultimo: l.map(d => d.ultimo_latido).filter(Boolean).sort().pop() };
}

/* ---------------- Páginas: cada una devuelve una lista de elementos ---------------- */
const PAGINAS = {
  async inicio() {
    const [nc, ne, np, errores, pc] = await Promise.all([
      contar('correcciones'), contar('entregas'), contar('analisis_piezas'),
      pedir(db.from('errores_frecuentes').select('error, pieza, gravedad_habitual, veces').order('veces', { ascending: false }).limit(10)),
      estadoPC()
    ]);
    const cifras = h(`<div class="rejilla">
      <div class="tarjeta dato">Correcciones<b>${nc}</b></div>
      <div class="tarjeta dato">Entregas<b>${ne}</b></div>
      <div class="tarjeta dato">Piezas analizadas<b>${np}</b></div>
      <div class="tarjeta dato">PC con Inventor<b>${pc.vivo ? '🟢' : '⚪'}</b>${pc.vivo ? 'Encendido' : 'Apagado' + (pc.ultimo ? ' · visto ' + esc(hora(pc.ultimo)) : '')}</div></div>`);
    const aviso = h(`<div class="aviso">Todo lo de esta web está guardado en la nube: se ve aunque tu PC esté apagado. Solo analizar una pieza nueva necesita el PC encendido, porque lo hace Inventor.</div>`);
    const t = errores.length
      ? tabla(['Error', 'Pieza', 'Gravedad', 'Veces'], errores.map(e => `<tr><td>${esc(e.error)}</td><td>${esc(e.pieza)}</td><td>${GRAVEDAD[e.gravedad_habitual] || ''}</td><td>${esc(e.veces)}</td></tr>`))
      : vacio('Todavía no hay errores guardados.');
    return [cabecera('Inicio'), aviso, cifras, tarjeta('Errores que más se repiten', t)];
  },

  async correcciones(id) {
    if (id) {
      const c = await pedir(db.from('correcciones').select(`fecha, version, estado, analisis_id, documento_md, ${ENTREGA}`).eq('id', id).single());
      const barra = h(`<div class="fila" style="margin-bottom:14px"><a class="b" href="#correcciones">← Volver</a>
        ${c.analisis_id ? `<a class="b" href="#analisis/${esc(c.analisis_id)}">🔍 Ver análisis</a>` : ''}<button class="b">⬇ Descargar</button></div>`);
      $('button', barra).onclick = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([c.documento_md || ''], { type: 'text/markdown' }));
        a.download = `CORRECCION_${c.entregas?.alumnos?.codigo || ''}_${c.fecha || ''}.md`; a.click(); URL.revokeObjectURL(a.href);
      };
      return [barra, tarjeta('', `<div class="md">${markdown(c.documento_md)}</div>`)];
    }
    const l = await pedir(db.from('correcciones').select(`id, fecha, version, estado, nota, nota_texto, graves, medios, leves, dudas, ${ENTREGA}`).order('fecha', { ascending: false }));
    const t = l.length ? filasClicables(tabla(['Fecha', 'Proyecto', 'Alumno', 'Entrega', 'Nota', '🔴', '🟠', '🟡', '⚠'], l.map(c => `
      <tr class="click${c.estado === 'superada' ? ' vieja' : ''}" data-ir="correcciones/${esc(c.id)}">
        <td>${fecha(c.fecha)}${c.estado === 'superada' ? '<br>versión antigua' : ''}</td><td>${esc(c.entregas?.proyectos?.nombre)}</td><td>${esc(c.entregas?.alumnos?.codigo)}</td>
        <td>${esc(c.entregas?.nombre_archivo)}</td><td>${c.nota ?? esc(c.nota_texto)}</td><td>${c.graves}</td><td>${c.medios}</td><td>${c.leves}</td><td>${c.dudas}</td></tr>`)))
      : vacio('Todavía no hay correcciones.');
    return [cabecera('Correcciones', 'Pulsa una para leerla.'), tarjeta('', t)];
  },

  async analisis(id) {
    if (id) {
      const [a, piezas, ens] = await Promise.all([
        pedir(db.from('analisis').select(`fecha, patrones, ${ENTREGA}`).eq('id', id).single()),
        pedir(db.from('analisis_piezas').select('archivo, part_number, material, volumen_cm3, n_operaciones, nota_preliminar, avisos, arbol, geometria').eq('analisis_id', id).order('archivo')),
        pedir(db.from('analisis_ensamblajes').select('archivo, n_ocurrencias, n_restricciones, n_uniones, informe').eq('analisis_id', id).order('archivo'))
      ]);
      const out = [h(`<div class="fila" style="margin-bottom:14px"><a class="b" href="#analisis">← Volver</a></div>`),
        cabecera(`${a.entregas?.proyectos?.nombre || ''} · ${a.entregas?.alumnos?.codigo || 'sin alumno'}`, `${a.entregas?.nombre_archivo || ''} · ${fecha(a.fecha)}`)];
      if (a.patrones?.length) out.push(tarjeta('Se repite', `<ul>${a.patrones.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`));
      out.push(tarjeta(`Piezas (${piezas.length})`, piezas.map(p => `<details><summary>${esc(p.part_number || p.archivo)}${p.avisos?.length ? ` · ⚠ ${p.avisos.length}` : ''}</summary>
        <p class="dato">${esc(p.archivo)} · ${esc(p.material)} · ${p.volumen_cm3 ?? '?'} cm³ · ${p.n_operaciones ?? '?'} operaciones · nota preliminar ${p.nota_preliminar ?? '—'}</p>
        ${p.avisos?.length ? `<ul>${p.avisos.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}
        ${p.geometria ? `<pre class="log">${esc(p.geometria)}</pre>` : ''}
        ${p.arbol?.length ? `<pre class="log">${esc(p.arbol.join('\n'))}</pre>` : ''}</details>`).join('') || vacio('Sin piezas.')));
      out.push(tarjeta(`Ensamblajes (${ens.length})`, ens.map(e => `<details><summary>${esc(e.archivo)}</summary>
        <p class="dato">${e.n_ocurrencias ?? '?'} componentes · ${e.n_restricciones ?? '?'} restricciones · ${e.n_uniones ?? '?'} uniones</p>
        <pre class="log">${esc(e.informe)}</pre></details>`).join('') || vacio('Sin ensamblajes.')));
      return out;
    }
    const l = await pedir(db.from('analisis').select(`id, fecha, ${ENTREGA}, analisis_piezas(count), analisis_ensamblajes(count)`).order('fecha', { ascending: false }));
    const t = l.length ? filasClicables(tabla(['Fecha', 'Proyecto', 'Alumno', 'Entrega', 'Piezas', 'Ensamblajes'], l.map(a => `
      <tr class="click" data-ir="analisis/${esc(a.id)}"><td>${fecha(a.fecha)}</td><td>${esc(a.entregas?.proyectos?.nombre)}</td><td>${esc(a.entregas?.alumnos?.codigo)}</td>
      <td>${esc(a.entregas?.nombre_archivo)}</td><td>${a.analisis_piezas?.[0]?.count ?? 0}</td><td>${a.analisis_ensamblajes?.[0]?.count ?? 0}</td></tr>`)))
      : vacio('Todavía no hay análisis.');
    return [cabecera('Análisis', 'Lo que Inventor sacó de cada entrega.'), tarjeta('', t)];
  },

  async proyectos(id) {
    if (!id) {
      const [l, criterios, generales] = await Promise.all([
        pedir(db.from('proyectos').select('id, nombre, se_reconoce_por, piezas_plano(count)').order('nombre')),
        pedir(db.from('criterios').select('texto').is('proyecto_id', null).order('orden')),
        pedir(db.from('catalogo_errores').select('error, como_arreglar, gravedad_habitual').is('proyecto_id', null).order('orden'))
      ]);
      const t = l.length ? filasClicables(tabla(['Proyecto', 'Se reconoce por', 'Piezas del plano'], l.map(p => `<tr class="click" data-ir="proyectos/${esc(p.id)}"><td><b>${esc(p.nombre)}</b></td><td>${esc(p.se_reconoce_por)}</td><td>${p.piezas_plano?.[0]?.count ?? 0}</td></tr>`))) : vacio('Todavía no hay proyectos.');
      return [cabecera('Proyectos'), tarjeta('', t),
        tarjeta('Criterios generales', criterios.length ? `<ul>${criterios.map(c => `<li>${esc(c.texto)}</li>`).join('')}</ul>` : vacio('Ninguno.')),
        tarjeta('Errores generales de Inventor', generales.length ? tabla(['Error', 'Cómo se arregla', 'Gravedad'], generales.map(e => `<tr><td>${esc(e.error)}</td><td>${esc(e.como_arreglar)}</td><td>${GRAVEDAD[e.gravedad_habitual] || ''}</td></tr>`)) : vacio('Ninguno.'))];
    }
    const [p, piezas, errores, criterios, rubrica, archivos] = await Promise.all([
      pedir(db.from('proyectos').select('nombre, se_reconoce_por').eq('id', id).single()),
      pedir(db.from('piezas_plano').select('numero, denominacion, cantidad, material, hoja, operaciones, volumen_referencia, notas, cotas_plano(orden, cota, valor, que_mide, donde, duda)').eq('proyecto_id', id).order('orden')),
      pedir(db.from('catalogo_errores').select('pieza, error, como_arreglar, gravedad_habitual').eq('proyecto_id', id).order('orden')),
      pedir(db.from('criterios').select('texto').eq('proyecto_id', id).order('orden')),
      pedir(db.from('rubrica_apartados').select('apartado, que_mide, puntos, reparto').eq('proyecto_id', id).order('orden')),
      pedir(db.from('proyecto_archivos').select('tipo, nombre, ruta_almacen, bytes').eq('proyecto_id', id).order('nombre'))
    ]);
    // Enlaces que caducan en una hora: el almacén es privado
    const enlaces = await Promise.all(archivos.map(async a => (await db.storage.from('proyectos').createSignedUrl(a.ruta_almacen, 3600)).data?.signedUrl));
    const ficheros = archivos.length ? `<div class="fila">${archivos.map((a, i) => enlaces[i]
      ? `<a class="b" href="${esc(enlaces[i])}" target="_blank" rel="noopener">📄 ${esc(a.nombre)} (${(a.bytes / 1048576).toFixed(1)} MB)</a>`
      : `<span class="vacio">${esc(a.nombre)}: no disponible</span>`).join('')}</div>` : vacio('No hay archivos subidos.');
    const det = piezas.map(z => `<details><summary>${esc(z.numero)} ${esc(z.denominacion)}</summary>
      <p class="dato">${[['Cantidad', z.cantidad], ['Material', z.material], ['Hoja', z.hoja], ['Volumen', z.volumen_referencia]].filter(x => x[1]).map(x => `${x[0]}: ${esc(x[1])}`).join(' · ')}</p>
      ${z.operaciones ? `<p><b>Operaciones:</b> ${esc(z.operaciones)}</p>` : ''}
      ${z.cotas_plano?.length ? `<table><thead><tr><th>Cota</th><th>Valor</th><th>Qué mide</th><th>Dónde</th></tr></thead><tbody>${[...z.cotas_plano].sort((a, b) => a.orden - b.orden).map(c => `<tr><td>${c.duda ? '⚠ ' : ''}${esc(c.cota)}</td><td>${esc(c.valor)}</td><td>${esc(c.que_mide)}</td><td>${esc(c.donde)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${z.notas ? `<p>${esc(z.notas)}</p>` : ''}</details>`).join('');
    return [h(`<div class="fila" style="margin-bottom:14px"><a class="b" href="#proyectos">← Volver</a></div>`), cabecera(p.nombre, p.se_reconoce_por),
      tarjeta('Archivos', ficheros),
      tarjeta('Rúbrica', rubrica.length ? tabla(['Apartado', 'Qué mide', 'Puntos', 'Reparto'], rubrica.map(r => `<tr><td>${esc(r.apartado)}</td><td>${esc(r.que_mide)}</td><td>${r.puntos ?? ''}</td><td>${esc(r.reparto)}</td></tr>`)) : vacio('Este proyecto no tiene rúbrica.')),
      tarjeta('Criterios', criterios.length ? `<ul>${criterios.map(c => `<li>${esc(c.texto)}</li>`).join('')}</ul>` : vacio('Ninguno.')),
      tarjeta('Errores aprendidos', errores.length ? tabla(['Pieza', 'Error', 'Cómo se arregla', 'Gravedad'], errores.map(e => `<tr><td>${esc(e.pieza)}</td><td>${esc(e.error)}</td><td>${esc(e.como_arreglar)}</td><td>${GRAVEDAD[e.gravedad_habitual] || ''}</td></tr>`)) : vacio('Ninguno.')),
      tarjeta(`Piezas del plano (${piezas.length})`, det || vacio('Ninguna.'))];
  },

  async trabajos() {
    const [l, pc] = await Promise.all([
      pedir(db.from('trabajos').select('id, titulo, script, estado, creado, terminado, error, salida').order('creado', { ascending: false }).limit(50)),
      estadoPC()
    ]);
    const aviso = h(`<div class="aviso">${pc.vivo ? `🟢 El PC ${esc(pc.nombre)} está encendido y cogiendo trabajos.` : '⚪ El PC con Inventor está apagado (o la app cerrada). Lo que esté «Esperando» se hará cuando se encienda.'}</div>`);
    const cuerpo = h('<div></div>');
    if (!l.length) cuerpo.innerHTML = vacio('No hay trabajos.');
    for (const t of l) {
      const abierto = t.estado === 'pendiente' || t.estado === 'en_curso';
      const d = h(`<details data-id="${esc(t.id)}"><summary><span class="estado">${ESTADO[t.estado] || esc(t.estado)}</span> ${esc(t.titulo || t.script)} <span class="dato">${hora(t.creado)}</span></summary>
        ${t.error ? `<p class="error">${esc(t.error)}</p>` : ''}${t.salida ? `<pre class="log">${esc(t.salida)}</pre>` : vacio('Sin salida todavía.')}
        ${abierto ? '<p><button class="b">Cancelar</button></p>' : ''}</details>`);
      if (abiertos.has(t.id)) d.open = true;
      d.ontoggle = () => { if (d.open) abiertos.add(t.id); else abiertos.delete(t.id); };
      const b = $('button', d);
      if (b) b.onclick = async () => {
        b.disabled = true;
        const cambio = { estado: 'cancelado' };
        if (t.estado === 'pendiente') cambio.terminado = new Date().toISOString();
        try { await pedir(db.from('trabajos').update(cambio).eq('id', t.id).in('estado', ['pendiente', 'en_curso'])); await pintar(true); }
        catch (e) { b.disabled = false; alert(e.message); }
      };
      cuerpo.append(d);
    }
    return [cabecera('Trabajos', 'Se actualiza solo.'), aviso, tarjeta('', cuerpo)];
  }
};

/* ---------------- Navegación y sesión ---------------- */
const abiertos = new Set();   // trabajos desplegados, para no cerrarlos al refrescar
let turno = 0;
async function pintar(enSitio = false) {
  const [pagina, id] = location.hash.slice(1).split('/');
  const p = Object.hasOwn(PAGINAS, pagina) ? pagina : 'inicio';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('activo', a.dataset.p === p));
  const v = $('#vista'); const mio = ++turno;
  if (!enSitio) { v.innerHTML = '<p class="vacio">Cargando…</p>'; window.scrollTo(0, 0); }
  try {
    const partes = await PAGINAS[p](id);
    if (mio === turno) v.replaceChildren(...partes);
  } catch (e) {
    if (mio === turno && !enSitio) v.innerHTML = `<div class="aviso">No se ha podido cargar: ${esc(e.message)}</div>`;
  }
}

const refrescaSola = () => /^#?(inicio|trabajos)?$/.test(location.hash);
let aviso;
function empezar(sesion) {
  $('#entrar').hidden = true; $('#app').hidden = false;
  $('#quien').textContent = sesion.user.email;
  window.addEventListener('hashchange', () => pintar());
  // Progreso en directo (Realtime) y, cada 30 s, el estado del PC
  db.channel('trabajos').on('postgres_changes', { event: '*', schema: 'public', table: 'trabajos' }, () => {
    clearTimeout(aviso); aviso = setTimeout(() => { if (refrescaSola()) pintar(true); }, 500);
  }).subscribe();
  setInterval(() => { if (refrescaSola() && !document.hidden) pintar(true); }, 30000);
  pintar();
}

$('#f-entrar').addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target; const boton = $('button', f); boton.disabled = true; $('#e-entrar').textContent = '';
  const { data, error } = await db.auth.signInWithPassword({ email: f.correo.value.trim(), password: f.clave.value });
  boton.disabled = false; f.clave.value = '';
  if (error) { $('#e-entrar').textContent = error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : error.message; return; }
  empezar(data.session);
});
$('#salir').onclick = async () => { await db.auth.signOut(); location.hash = ''; location.reload(); };

db.auth.getSession().then(({ data }) => { if (data.session) empezar(data.session); else $('#entrar').hidden = false; });
