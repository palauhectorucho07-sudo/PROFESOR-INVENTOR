// Piezas comunes de la interfaz: cabeceras, tablas, menús, diálogos y el explorador de carpetas.
'use strict';
const guardado = {
  leer(k, si) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? si; } catch { return si; } },
  poner(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
};
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const vacio = (t, clase = '') => h(`<p class="vacio ${clase}">${esc(t)}</p>`);
const notaPendiente = t => h(`<p class="nota-pendiente">${ico('info', 'p')}<span>${esc(t)}</span></p>`);

/* ---------------- Cabeceras ---------------- */
// lista de [texto, destino, icono]; el último sin destino es donde estás
const migas = lista => h(`<nav class="migas" aria-label="Estás en">${lista.map(([t, href, i], n) =>
  (n ? ico('derecha', 'p') : '') + (href ? `<a href="${esc(href)}">${ico(i || 'carpeta', 'p')}${esc(t)}</a>` : `<b aria-current="page">${ico(i || 'carpeta', 'p')}${esc(t)}</b>`)).join('')}</nav>`);

function titulo(icono, nombre, sub, ...acciones) {
  const el = h(`<header class="titulo"><div class="texto"><h1>${esc(nombre)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div><div class="acciones"></div></header>`);
  for (const a of acciones) if (a) $('.acciones', el).append(typeof a === 'string' ? h(a) : a);
  return el;
}

// lista de [clave, texto, icono, destino]; sin destino = pendiente
const pestanas = (lista, activa) => h(`<nav class="pestanas" aria-label="Apartados">${lista.map(([k, t, i, href]) =>
  href ? `<a href="${esc(href)}"${k === activa ? ' aria-current="page"' : ''}>${ico(i)}${esc(t)}</a>` : pronto(ico(i) + esc(t), '')).join('')}</nav>`);

function panel(nombre, icono, ...hijos) {
  const el = h(`<section class="panel">${nombre ? `<div class="panel-cab"><h2>${icono ? ico(icono, 'g') : ''}${esc(nombre)}</h2></div>` : ''}</section>`);
  el.append(...hijos.filter(Boolean).map(x => typeof x === 'string' ? h(`<div>${x}</div>`) : x));
  return el;
}

function cifra({ icono, tono = '', nombre, valor, sub, href, alPulsar, alReves }) {
  const etiqueta = href ? 'a' : alPulsar ? 'button' : 'div';
  const dentro = alReves ? `<b>${esc(valor)}</b><em>${esc(nombre)}</em>` : `<em>${esc(nombre)}</em><b>${esc(valor)}</b>`;
  const el = h(`<${etiqueta} class="cifra"${href ? ` href="${esc(href)}"` : ''}${alPulsar ? ' type="button"' : ''}><span>${dentro}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${href || alPulsar ? ico('derecha') : ''}</${etiqueta}>`);
  if (alPulsar) el.onclick = alPulsar;
  return el;
}

/* ---------------- Menú emergente ---------------- */
let menuAbierto = null;
function cerrarMenu(devolverFoco) {
  if (!menuAbierto) return;
  const { el, boton } = menuAbierto; menuAbierto = null;
  el.remove(); boton.setAttribute('aria-expanded', 'false');
  if (devolverFoco) boton.focus();
}
// cosas: { t, sub, i, href, fn, apagado } · '-' (raya) · { cab: 'Título' }
function menu(boton, cosas) {
  const repetido = menuAbierto?.boton === boton;
  cerrarMenu();
  if (repetido) return;
  const el = h('<div class="menu" role="menu"></div>');
  for (const c of cosas) {
    if (c === '-') { el.append(h('<hr>')); continue; }
    if (c.cab) { el.append(h(`<h4>${esc(c.cab)}</h4>`)); continue; }
    const dentro = `${c.i ? ico(c.i) : ''}<span>${esc(c.t)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</span>`;
    const op = c.href ? h(`<a role="menuitem" href="${esc(c.href)}">${dentro}</a>`)
      : h(`<button type="button" role="menuitem"${c.apagado ? ` disabled title="${PRONTO}"` : ''}>${dentro}</button>`);
    if (c.peligro) op.classList.add('peligro');
    op.addEventListener('click', () => { cerrarMenu(); c.fn?.(); });
    el.append(op);
  }
  document.body.append(el);
  const r = boton.getBoundingClientRect();
  el.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - el.offsetHeight - 8)) + 'px';
  el.style.left = Math.max(8, Math.min(r.right - el.offsetWidth, innerWidth - el.offsetWidth - 8)) + 'px';
  boton.setAttribute('aria-expanded', 'true');
  menuAbierto = { el, boton };
  $('a, button:not(:disabled)', el)?.focus();
}
document.addEventListener('pointerdown', e => { if (menuAbierto && !menuAbierto.el.contains(e.target) && !menuAbierto.boton.contains(e.target)) cerrarMenu(); });
document.addEventListener('keydown', e => {
  if (!menuAbierto) return;
  if (e.key === 'Escape') { e.preventDefault(); cerrarMenu(true); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const l = $$('a, button:not(:disabled)', menuAbierto.el);
  l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus();
});
addEventListener('resize', () => cerrarMenu());
const botonMas = (cosas, etiqueta = 'Más opciones', clase = 'b solo') => {
  const b = h(`<button type="button" class="${clase}" aria-label="${esc(etiqueta)}" aria-haspopup="menu" aria-expanded="false">${ico('mas')}</button>`);
  b.onclick = e => { e.stopPropagation(); menu(b, typeof cosas === 'function' ? cosas() : cosas); };
  return b;
};

function descargar(nombre, texto) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto || ''], { type: 'text/markdown' }));
  a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------- Tabla con buscador, filtro, orden y páginas ---------------- */
// columnas: { t, valor(f) para ordenar, pinta(f) → HTML, clase }
function listado({ nombre, icono, columnas, filas, texto, filtro, porPagina = 25, pista = 'Buscar…', alPulsar, marcada, menuFila, casillas, nadaTxt = 'Todavía no hay nada.' }) {
  let q = '', opcion = filtro?.inicial || '', orden = null, sentido = 1, pagina = 0;
  const el = h(`<section class="panel">
    <div class="panel-cab"><h2>${icono ? ico(icono, 'g') : ''}<span></span></h2>
      <div class="herramientas"><label class="buscar">${ico('buscar', 'p')}<span class="sr">${esc(pista)}</span><input type="search" placeholder="${esc(pista)}" autocomplete="off"></label></div></div>
    <div class="tabla-caja"><table><thead><tr></tr></thead><tbody></tbody></table></div></section>`);
  const cabecera = $('thead tr', el), cuerpo = $('tbody', el);
  let selTodas;
  if (casillas) {
    selTodas = h(`<input type="checkbox" aria-label="${esc(casillas.todas)}">`);
    const th = h('<th class="estrecha"></th>'); th.append(selTodas); cabecera.append(th);
    selTodas.onchange = () => { filtradas().forEach(f => casillas.poner(f, selTodas.checked)); pintar(); };
  }
  columnas.forEach((c, i) => {
    const th = h(`<th class="${c.clase || ''}">${c.valor ? `<button type="button">${esc(c.t)}${ico('ordenar')}</button>` : esc(c.t)}</th>`);
    if (c.valor) $('button', th).onclick = () => {
      if (orden === i) sentido = -sentido; else { orden = i; sentido = 1; }
      $$('th[aria-sort]', cabecera).forEach(x => x.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', sentido > 0 ? 'ascending' : 'descending');
      pagina = 0; pintar();
    };
    cabecera.append(th);
  });
  if (menuFila) cabecera.append(h('<th class="estrecha"><span class="sr">Opciones</span></th>'));
  if (filtro) {
    const s = h(`<select aria-label="${esc(filtro.nombre)}">${filtro.opciones.map(([v, t]) => `<option value="${esc(v)}">${esc(filtro.nombre)}: ${esc(t)}</option>`).join('')}</select>`);
    s.value = opcion;
    s.onchange = () => { opcion = s.value; pagina = 0; pintar(); };
    $('.herramientas', el).append(s);
  }
  const pie = h('<div class="paginas" hidden><span></span><div></div></div>');
  el.append(pie);

  function filtradas() {
    let v = filas.filter(f => (!q || texto(f).toLowerCase().includes(q)) && (!filtro || filtro.pasa(f, opcion)));
    if (orden !== null) {
      const val = columnas[orden].valor;
      v = [...v].sort((a, b) => {
        const x = val(a), y = val(b);
        return sentido * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'es', { numeric: true }));
      });
    }
    return v;
  }
  function pintar() {
    const v = filtradas();
    const total = Math.max(1, Math.ceil(v.length / porPagina));
    pagina = Math.min(pagina, total - 1);
    const trozo = v.slice(pagina * porPagina, (pagina + 1) * porPagina);
    $('h2 span', el).textContent = `${nombre} (${filas.length})`;
    cuerpo.replaceChildren(...trozo.map(f => {
      const tr = h(`<tr class="${alPulsar ? 'fila' : ''}${marcada?.(f) ? ' sel' : ''}">${casillas ? '<td class="estrecha"></td>' : ''}${columnas.map(c => `<td class="${c.clase || ''}">${c.pinta(f)}</td>`).join('')}${menuFila ? '<td class="estrecha"></td>' : ''}</tr>`);
      if (casillas) {
        const c = h(`<input type="checkbox" aria-label="${esc(casillas.nombre(f))}">`);
        c.checked = casillas.tiene(f);
        c.onchange = () => { casillas.poner(f, c.checked); pintar(); };
        tr.cells[0].append(c);
      }
      if (menuFila) tr.cells[tr.cells.length - 1].append(botonMas(() => menuFila(f, pintar), 'Opciones de la fila', 'b solo chico plano'));
      if (alPulsar) tr.addEventListener('click', e => {
        if (e.target.closest('input, a, .b') || String(getSelection())) return;
        alPulsar(f); pintar();
      });
      return tr;
    }));
    if (!trozo.length) cuerpo.innerHTML = `<tr><td colspan="${cabecera.children.length}" class="vacio centro">${esc(filas.length ? 'No hay nada con ese filtro.' : nadaTxt)}</td></tr>`;
    if (selTodas) selTodas.checked = v.length > 0 && v.every(f => casillas.tiene(f));
    pie.hidden = v.length <= porPagina;
    $('span', pie).textContent = `Mostrando ${trozo.length} de ${v.length}`;
    const botones = $('div', pie);
    botones.innerHTML = '';
    const boton = (html, p, etiqueta, activa) => {
      const b = h(`<button type="button" class="b solo chico${activa ? ' p' : ''}" aria-label="${etiqueta}">${html}</button>`);
      b.disabled = p < 0 || p >= total;
      b.onclick = () => { pagina = p; pintar(); };
      botones.append(b);
    };
    boton(ico('izquierda', 'p'), pagina - 1, 'Página anterior');
    for (let i = Math.max(0, pagina - 2); i < Math.min(total, pagina + 3); i++) boton(String(i + 1), i, `Página ${i + 1}`, i === pagina);
    boton(ico('derecha', 'p'), pagina + 1, 'Página siguiente');
  }
  $('input[type=search]', el).oninput = e => { q = e.target.value.trim().toLowerCase(); pagina = 0; pintar(); };
  pintar();
  return el;
}

/* ---------------- Explorador: Clase → Proyecto → Alumno ---------------- */
const abiertas = new Set(guardado.leer('pi_arbol', ['raiz']));
const idClase = g => g ? g.id : 'sin';

// Agrupa los trabajos (alumno + proyecto) por clase y por proyecto
function porClases(B, trabajos = B.trabajos) {
  const clases = new Map(B.grupos.map(g => [g.id, { id: g.id, nombre: g.nombre, proyectos: new Map() }]));
  for (const e of trabajos) {
    const k = idClase(e.grupo);
    if (!clases.has(k)) clases.set(k, { id: k, nombre: e.clase, proyectos: new Map() });
    const c = clases.get(k);
    if (!c.proyectos.has(e.proyecto_id)) c.proyectos.set(e.proyecto_id, { id: e.proyecto_id, nombre: e.proyecto?.nombre || 'Sin proyecto', trabajos: [] });
    c.proyectos.get(e.proyecto_id).trabajos.push(e);
  }
  return [...clases.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
}

// Un nodo con sus hijos. hijos = () => lista de <li>; se construyen al abrirlo.
function nodo({ clave, texto, num, icono = 'carpeta', href, alPulsar, hijos, actual, abierto, ok }) {
  const li = h('<li></li>');
  const fila = h(`<div class="nodo${actual ? ' actual' : ''}"></div>`);
  const dentro = `${ico(icono)}<span class="corta">${esc(texto)}${num != null ? ` <span class="num">(${num})</span>` : ''}</span>${ok ? ico('ok', 'marca-ok') : ''}`;
  const cuerpo = href ? h(`<a href="${esc(href)}" title="${esc(texto)}"${actual ? ' aria-current="page"' : ''}>${dentro}</a>`) : h(`<button type="button" class="hoja" title="${esc(texto)}">${dentro}</button>`);
  let ul = null;
  const estado = () => abiertas.has(clave) || (abierto && !abiertas.has('x:' + clave));
  if (hijos) {
    const b = h(`<button type="button" class="abre" aria-label="Abrir o cerrar ${esc(texto)}">${ico('derecha')}</button>`);
    const pintar = () => {
      const si = estado();
      b.setAttribute('aria-expanded', si);
      if (si && !ul) { ul = h('<ul></ul>'); ul.append(...hijos()); li.append(ul); }
      if (ul) ul.hidden = !si;
    };
    const cambiar = () => {
      const si = !estado();
      if (si) { abiertas.add(clave); abiertas.delete('x:' + clave); } else { abiertas.delete(clave); abiertas.add('x:' + clave); }
      guardado.poner('pi_arbol', [...abiertas]);
      pintar();
    };
    b.onclick = cambiar;
    if (!href && !alPulsar) cuerpo.addEventListener('click', cambiar);
    fila.append(b);
    pintar();
  } else fila.append(h('<span class="hueco"></span>'));
  if (alPulsar) cuerpo.addEventListener('click', alPulsar);
  fila.append(cuerpo);
  li.prepend(fila);
  return li;
}
const hueco = t => h(`<li class="arbol-vacio">${esc(t)}</li>`);

function arbol(B, { alumno, proyecto, clase } = {}) {
  const e = alumno ? B.E.get(alumno) : null;
  const claseActual = e ? idClase(e.grupo) : clase;
  const proyectoActual = e ? e.proyecto_id : proyecto;
  const clases = porClases(B);
  const conEntregas = new Set(B.trabajos.map(t => t.proyecto_id));
  const sinEntregas = B.proyectos.filter(p => !conEntregas.has(p.id));
  const ul = h('<ul class="arbol"></ul>');
  const claseAbierta = claseActual || clases.find(c => c.proyectos.has(proyectoActual))?.id || (clases.length === 1 ? clases[0].id : null);
  ul.append(nodo({
    clave: 'raiz', texto: 'Clases', href: '#clases', abierto: true,
    hijos: () => [
      ...clases.map(c => nodo({
        clave: 'g:' + c.id, texto: c.nombre, abierto: claseAbierta === c.id,
        hijos: () => c.proyectos.size ? [...c.proyectos.values()].map(p => nodo({
          clave: `p:${c.id}:${p.id}`, texto: p.nombre, href: '#proyectos/' + p.id,
          abierto: proyectoActual === p.id && claseAbierta === c.id,
          actual: !alumno && proyectoActual === p.id,
          hijos: () => p.trabajos.map(t => nodo({ texto: t.quien, href: `#alumno/${t.id}/piezas`, actual: !!e && t.proyecto_id === e.proyecto_id && t.alumno_id === e.alumno_id && (!!e.alumno_id || t.id === e.id) }))
        })) : [hueco('Sin entregas')]
      })),
      ...(sinEntregas.length ? [nodo({ clave: 'sinentregas', texto: 'Sin entregas todavía', hijos: () => sinEntregas.map(p => nodo({ texto: p.nombre, icono: 'capas', href: '#proyectos/' + p.id, actual: proyectoActual === p.id })) })] : []),
      ...(!clases.length && !sinEntregas.length ? [hueco('Todavía no hay clases')] : [])
    ]
  }));
  return ul;
}
