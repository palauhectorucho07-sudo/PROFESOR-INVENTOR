// Vista interactiva de una corrección (CORRECCION.md) o de un análisis (RESUMEN.md).
// La usan la web (docs/app) y la app del PC. No cambia el documento: lo ordena en tarjetas y siempre se puede ver entero.
'use strict';
window.Correccion = (() => {
  const TIPOS = {
    grave: { n: 'Grave', c: '#e5484d' }, medio: { n: 'Medio', c: '#f5851f' }, leve: { n: 'Leve', c: '#d8a200' },
    mal: { n: 'Mal', c: '#e5484d' }, falta: { n: 'Falta', c: '#f5851f' }, sobra: { n: 'Sobra', c: '#d8a200' },
    duda: { n: 'Duda', c: '#8b90a0' }, nota: { n: 'Nota', c: '#4c8dff' }
  };
  const SEV = { '🔴': 'grave', '🟠': 'medio', '🟡': 'leve', '⚠': 'duda' };
  const limpio = s => String(s).replace(/\*\*|`/g, '').trim();
  const corta = s => s.replace(/[A-Za-z]:\\[^()|]*\\/g, '');   // quita las carpetas de las rutas largas

  /* ---------------- Leer el documento ---------------- */
  function analizar(src) {
    const lineas = String(src || '').replace(/^﻿/, '').replace(/[\r️]/g, '').split('\n');
    const r = { titulo: '', meta: [], grupos: [], tareas: [], bien: [], tablas: [] };
    let h2 = '', h3 = '', bloque = '', seccion = 'intro', cabecera = null, actual = null, tabla = null;

    const grupo = () => {
      const nombre = bloque || h3 || h2 || 'General';
      let g = r.grupos.find(x => x.nombre === nombre);
      if (!g) { g = { nombre, items: [], bien: [] }; r.grupos.push(g); }
      return g;
    };
    const nuevo = (tipo, texto) => { actual = { tipo, lineas: texto ? [texto] : [] }; grupo().items.push(actual); };
    const tablaDe = () => {
      const nombre = h3 || h2 || 'Tabla';
      if (!tabla || tabla.nombre !== nombre) { tabla = { nombre, lineas: [] }; r.tablas.push(tabla); }
      return tabla;
    };

    for (const l of lineas) {
      let m;
      if ((m = l.match(/^(#{1,6})\s+(.*)/))) {
        actual = null; cabecera = null; bloque = '';
        const t = corta(limpio(m[2])).replace(/^\d+\.\s*/, '');
        if (m[1].length === 1) { r.titulo = t; continue; }
        if (m[1].length === 2) {
          h2 = t; h3 = '';
          seccion = /qu[eé] tiene que hacer/i.test(t) ? 'tareas'
            : /medidas sin revisar/i.test(t) ? 'sinrevisar'   // antes que «sin fallos»: estas NO están dadas por buenas
            : /plano\s*(→|->)|tabla de la clase|^piezas \(la/i.test(t) ? 'tabla'
              : /sin fallos|piezas bien/i.test(t) ? 'bien'
                : /^(⚠\s*)?(dudas|por comprobar)/i.test(t) ? 'dudas' : 'fallos';
        } else h3 = t;
        continue;
      }
      if (seccion === 'intro') { if (l.trim()) r.meta.push(l); continue; }
      if (seccion === 'tabla') { tablaDe().lineas.push(l); continue; }
      if (/^\s*\|/.test(l)) { tablaDe().lineas.push(l); actual = null; continue; }
      if (seccion === 'bien') { if (l.trim()) r.bien.push(corta(l)); continue; }
      if (seccion === 'sinrevisar') {   // «A, B, C»: un aviso en cada pieza
        for (const p of corta(l).split(/,\s+/).map(limpio).filter(Boolean)) { bloque = p; nuevo('duda', 'No se ven fallos, pero las medidas no se han podido revisar'); }
        bloque = ''; actual = null; continue;
      }
      if (seccion === 'tareas') {
        if ((m = l.match(/^(?:\d+[.)]|[-*])\s+(.*)/))) r.tareas.push(m[1]);
        else if (l.trim() && r.tareas.length) r.tareas[r.tareas.length - 1] += '\n' + l.trim();
        else if (l.trim()) r.tareas.push(l.trim());
        continue;
      }
      if (seccion === 'dudas') {
        if ((m = l.match(/^(?:\d+[.)]|[-*])\s+(?:⚠\s*)?(.*)/))) nuevo('duda', m[1]);
        else if (l.trim() && actual) actual.lineas.push(l.trim());
        else if (l.trim()) nuevo('duda', l.trim().replace(/^⚠\s*/, ''));
        continue;
      }

      if (!l.trim()) { actual = null; continue; }
      // "🔴 GRAVE" solo en su línea: lo que venga debajo es de esa gravedad
      if ((m = l.match(/^(?:[-*]\s+)?(🔴|🟠|🟡)\s*\**\s*(?:GRAVE|MEDIO|LEVE)\s*\**\s*(?:\([^)]*\))?\s*:?\s*$/u))) { cabecera = SEV[m[1]]; actual = null; continue; }
      // avisos del análisis automático: "- [MAL R1] ..."
      if ((m = l.match(/^\s*[-*]\s*\[(MAL|DUDA|SOBRA|FALTA|NOTA)[^\]]*\]\s*(.*)/))) { nuevo(m[1].toLowerCase(), corta(m[2])); continue; }
      if ((m = l.match(/^\s*[-*]\s*FALLO:\s*(.*)/))) { nuevo('mal', corta(m[1])); continue; }
      if (/^patrones/i.test(h2) && (m = l.match(/^[-*]\s+(.*)/))) { nuevo('nota', corta(m[1])); continue; }
      // "Pieza: 🟢 lo que está bien. 🟡 lo que falla", todo en la misma línea
      if ((m = l.match(/^(?:[-*]\s+)?(.*?)🟢(.*?)(🔴|🟠|🟡)\s*(.*)$/u))) {
        const quien = limpio(m[1]).replace(/[\s:—–-]+$/, '');
        grupo().bien.push(corta((quien ? quien + ': ' : '') + m[2].trim()));
        nuevo(SEV[m[3]], (quien ? quien + ': ' : '') + m[4]);
        continue;
      }
      // "**Pieza** — 🔴 fallo"
      if ((m = l.match(/^\*\*([^*]+)\*\*\s*[—–:-]*\s*(🔴|🟠|🟡)\s*(.*)$/u))) { bloque = limpio(m[1]); cabecera = null; nuevo(SEV[m[2]], m[3]); continue; }
      if ((m = l.match(/^(?:[-*]\s+)?🟢\s*(.*)/u))) { grupo().bien.push(corta(m[1])); actual = null; cabecera = null; continue; }
      if ((m = l.match(/^(?:[-*]\s+|\d+\.\s+)?(🔴|🟠|🟡|⚠)\s*(.*)/u))) { nuevo(SEV[m[1]], m[2]); continue; }
      // línea en negrita sola: empieza el apartado de una pieza
      if ((m = l.match(/^\*\*(?!Qu[eé] pasa|D[oó]nde|C[oó]mo|Arreglo|NOTA)(.+?)\*\*(.*)$/))) {
        bloque = limpio(m[1]); actual = null; cabecera = null;
        if (m[2].includes('🟢')) grupo().bien.push(m[2].replace(/^[\s—–-]*🟢\s*/u, ''));
        continue;
      }
      if (cabecera && (m = l.match(/^[-*]\s+(.*)/))) {
        const t = m[1];
        const parte = /^\*\*(Qu[eé] pasa|D[oó]nde|C[oó]mo|Arreglo)/.test(t);
        const sigue = actual && actual.tipo === cabecera && ((parte && !(/^\*\*Qu[eé] pasa/.test(t) && actual.lineas.some(x => /Qu[eé] pasa/.test(x)))) || t.startsWith('('));
        if (sigue) actual.lineas.push(t); else nuevo(cabecera, t);
        continue;
      }
      if (actual) { actual.lineas.push(l.trim()); continue; }
      cabecera = null;
    }

    for (const g of r.grupos) g.items = g.items.map(i => ({ ...partir(i), tipo: i.tipo, lineas: i.lineas })).filter(i => i.titulo);
    r.grupos = r.grupos.filter(g => g.items.length || g.bien.length);
    r.tablas = r.tablas.map(t => ({ nombre: t.nombre, md: t.lineas.join('\n').trim() })).filter(t => t.md);
    const nota = r.meta.join(' ').match(/NOTA[^:]{0,12}:\s*\**\s*(\d{1,2}(?:[.,]\d+)?)/i);
    r.nota = nota ? Number(nota[1].replace(',', '.')) : null;
    return r;
  }

  // Separa un fallo en título, "qué pasa", "dónde verlo" y "cómo arreglarlo"
  function partir(item) {
    const t = item.lineas.join('\n').replace(/^\*\*\s*(?:GRAVE|MEDIO|LEVE)\s*[—–-]\s*/, '**');
    const marca = /\*\*(Qu[eé] pasa|D[oó]nde verlo|D[oó]nde|C[oó]mo arreglarlo|Arreglo)\s*:\s*\*\*|(?:^|[\s·])(Qu[eé] pasa|D[oó]nde verlo|C[oó]mo arreglarlo)\s*:/g;
    const cortes = [...t.matchAll(marca)];
    const recorta = s => s.replace(/(?:\s*·\s*|\n\s*[-*]\s*)+$/, '').replace(/^\s*[-*]\s+/, '').trim();
    const o = { titulo: '', resto: '', pasa: '', donde: '', arreglo: '' };
    const intro = recorta(cortes.length ? t.slice(0, cortes[0].index) : t).replace(/\s+[-*]$/, '').trim();
    cortes.forEach((c, i) => {
      const nombre = c[1] || c[2];
      const clave = /^Qu/.test(nombre) ? 'pasa' : /^D/.test(nombre) ? 'donde' : 'arreglo';
      const trozo = recorta(t.slice(c.index + c[0].length, i + 1 < cortes.length ? cortes[i + 1].index : t.length));
      o[clave] += (o[clave] ? '\n' : '') + trozo;
    });
    const frase = s => (s.match(/^[\s\S]{12,}?[.!?](?=\s|$)/) || [s])[0];
    let m;
    if ((m = intro.match(/^\*\*([\s\S]+?)\*\*([\s\S]*)$/))) { o.titulo = m[1]; o.resto = m[2].replace(/^[\s:.—–-]+/, ''); }
    else if (intro) { o.titulo = frase(intro); o.resto = intro.slice(o.titulo.length).trim(); }
    else o.titulo = frase(o.pasa || o.arreglo || o.donde);
    o.titulo = limpio(o.titulo).replace(/^\d+\.\s*/, '').replace(/\n/g, ' ').replace(/^[a-záéíóúñ]/, c => c.toUpperCase());
    return o;
  }

  /* ---------------- Pintar ---------------- */
  const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const texto = (el, v) => { el.textContent = v; return el; };
  const huella = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) >>> 0; return x.toString(36); };

  function pintar(caja, src, op) {
    const md = op.md;
    const d = analizar(src);
    const items = d.grupos.flatMap(g => g.items.map(i => Object.assign(i, { grupo: g.nombre, id: huella(g.nombre + i.tipo + i.titulo) })));
    caja.innerHTML = '';
    const documento = () => h(`<div class="cx-doc md">${md(src)}</div>`);
    if (!items.length && !d.tareas.length) { caja.append(documento()); return; }

    const clave = 'pi_rev_' + huella(op.clave || d.titulo + src.length);
    let hechos;
    try { hechos = new Set(JSON.parse(localStorage.getItem(clave) || '[]')); } catch { hechos = new Set(); }
    const guardar = () => { try { localStorage.setItem(clave, JSON.stringify([...hechos])); } catch { /* sin almacenamiento */ } };

    const raiz = h('<div class="cx" tabindex="-1"></div>');
    caja.append(raiz);
    const orden = Object.keys(TIPOS);
    const presentes = orden.filter(t => items.some(i => i.tipo === t));
    let filtro = new Set(), busqueda = '', soloPendientes = false, vista = items.length ? 'fallos' : 'tareas', posicion = 0;

    // Cabecera: nota, título y contadores que filtran
    const cab = h(`<div class="cx-cab">
      <div class="cx-nota"><b></b><span></span></div>
      <div class="cx-titulo"><h3></h3><div class="cx-contadores"></div></div></div>`);
    const anillo = cab.querySelector('.cx-nota');
    if (d.nota !== null) { anillo.style.setProperty('--p', Math.min(100, d.nota * 10)); texto(anillo.querySelector('b'), String(d.nota).replace('.', ',')); texto(anillo.querySelector('span'), 'de 10'); }
    else { anillo.classList.add('sin'); texto(anillo.querySelector('b'), items.length); texto(anillo.querySelector('span'), 'avisos'); }
    texto(cab.querySelector('h3'), d.titulo || 'Corrección');
    if (d.nota === null && /sin nota/i.test(d.meta.join(' '))) cab.querySelector('h3').append(texto(h('<span class="cx-sinnota"></span>'), 'Sin nota'));
    const contadores = cab.querySelector('.cx-contadores');
    for (const t of presentes) {
      const b = h(`<button type="button" aria-pressed="false" style="--c:${TIPOS[t].c}"><b></b><span></span></button>`);
      texto(b.querySelector('b'), items.filter(i => i.tipo === t).length);
      texto(b.querySelector('span'), TIPOS[t].n);
      b.onclick = () => {
        if (filtro.has(t)) filtro.delete(t); else filtro.add(t);
        b.setAttribute('aria-pressed', filtro.has(t));
        posicion = 0;
        if (vista !== 'uno') vista = 'fallos';
        mostrar();
      };
      contadores.append(b);
    }
    raiz.append(cab);

    if (d.meta.length) {
      const det = h('<details class="cx-meta"><summary>Resumen escrito de la corrección</summary><div class="md"></div></details>');
      det.querySelector('.md').innerHTML = md(d.meta.join('\n\n'));
      raiz.append(det);
    }

    const progreso = h('<div class="cx-progreso"><div class="cx-barra"><i></i></div><span></span></div>');
    const actualizarProgreso = () => {
      const n = items.filter(i => hechos.has(i.id)).length;
      progreso.querySelector('i').style.transform = `scaleX(${items.length ? n / items.length : 0})`;
      texto(progreso.querySelector('span'), `${n} de ${items.length} revisados`);
    };
    if (items.length) raiz.append(progreso);

    const pestanas = h('<div class="cx-pestanas" role="tablist"></div>');
    const lista = [];
    if (items.length) lista.push(['fallos', 'Fallos'], ['uno', 'Uno a uno']);
    if (d.tareas.length) lista.push(['tareas', 'Qué hacer']);
    if (d.bien.length || d.grupos.some(g => g.bien.length)) lista.push(['bien', 'Lo que está bien']);
    if (d.tablas.length) lista.push(['tablas', 'Piezas']);
    lista.push(['doc', 'Documento entero']);
    for (const [v, n] of lista) {
      const b = h(`<button type="button" role="tab" data-v="${v}"></button>`);
      texto(b, n);
      b.onclick = () => { vista = v; mostrar(); };
      pestanas.append(b);
    }
    raiz.append(pestanas);
    const cuerpo = h('<div class="cx-cuerpo"></div>');
    raiz.append(cuerpo);

    const visibles = () => items.filter(i =>
      (!filtro.size || filtro.has(i.tipo)) && (!soloPendientes || !hechos.has(i.id)) &&
      (!busqueda || [i.titulo, i.grupo, i.resto, i.pasa, i.donde, i.arreglo].join(' ').toLowerCase().includes(busqueda)));

    function detalle(i) {
      const c = h('<div class="cx-detalle"></div>');
      if (i.resto) c.append(h(`<div class="md">${md(i.resto)}</div>`));
      for (const [k, n] of [['pasa', 'Qué pasa'], ['donde', 'Dónde verlo'], ['arreglo', 'Cómo arreglarlo']]) {
        if (!i[k]) continue;
        c.append(h(`<section class="cx-paso cx-${k}"><h5>${n}</h5><div class="md">${md(i[k])}</div></section>`));
      }
      if (!c.children.length) c.append(h('<p class="vacio">No hay más explicación.</p>'));
      // solo en los apartados que son una pieza concreta
      if (op.abrir && !/repiten|faltan|duda|patrones|global|general|autocomprobaci/i.test(i.grupo)) {
        const b = h('<button type="button" class="cx-inventor">Abrir en Inventor</button>');
        b.onclick = () => op.abrir(i.grupo.replace(/\s*\(p[aá]g[^)]*\)/i, '').replace(/^Ensamblaje:\s*/i, ''), b);
        c.append(b);
      }
      // El profesor dice que no es un fallo: se quita de la corrección y su cuenta lo aprende
      if (op.noEsFallo && ['grave', 'medio', 'leve', 'mal', 'falta', 'sobra'].includes(i.tipo)) {
        const b = h('<button type="button" class="cx-inventor">No es un fallo</button>');
        b.onclick = () => op.noEsFallo(i, b);
        c.append(b);
      }
      return c;
    }
    function casilla(i, alCambiar) {
      const l = h('<label class="cx-hecho"><input type="checkbox"><span>Revisado</span></label>');
      const input = l.querySelector('input');
      input.checked = hechos.has(i.id);
      input.onchange = () => {
        if (input.checked) hechos.add(i.id); else hechos.delete(i.id);
        guardar(); actualizarProgreso(); alCambiar(input.checked);
      };
      return l;
    }
    function tarjeta(i) {
      const t = TIPOS[i.tipo];
      const el = h(`<article class="cx-item" style="--c:${t.c}">
        <button type="button" class="cx-abrir" aria-expanded="false"><span class="cx-chip"></span><span class="cx-t"></span><span class="cx-flecha" aria-hidden="true"></span></button>
        <div class="cx-plegable"><div></div></div></article>`);
      texto(el.querySelector('.cx-chip'), t.n);
      texto(el.querySelector('.cx-t'), i.titulo);
      el.classList.toggle('hecho', hechos.has(i.id));
      const boton = el.querySelector('.cx-abrir'), dentro = el.querySelector('.cx-plegable > div');
      boton.onclick = () => {
        if (!dentro.children.length) dentro.append(detalle(i), casilla(i, v => el.classList.toggle('hecho', v)));
        requestAnimationFrame(() => boton.setAttribute('aria-expanded', el.classList.toggle('abierto')));
      };
      return el;
    }

    const VISTAS = {
      fallos() {
        const barra = h('<div class="cx-herramientas"><input type="search" placeholder="Buscar pieza o fallo…" aria-label="Buscar pieza o fallo"><label><input type="checkbox"> Solo sin revisar</label><button type="button" class="cx-todo">Abrir todo</button></div>');
        const [buscar, pend] = barra.querySelectorAll('input');
        const todo = barra.querySelector('.cx-todo');
        buscar.value = busqueda; pend.checked = soloPendientes;
        const zona = h('<div></div>');
        const llenar = () => {
          zona.innerHTML = '';
          const v = visibles();
          if (!v.length) { zona.append(h('<p class="vacio">No hay nada con ese filtro.</p>')); return; }
          for (const g of d.grupos) {
            const suyos = v.filter(i => i.grupo === g.nombre);
            if (!suyos.length) continue;
            const det = h('<details class="cx-grupo" open><summary><span></span><span class="cx-puntos"></span></summary><div></div></details>');
            texto(det.querySelector('summary > span'), g.nombre);
            const puntos = det.querySelector('.cx-puntos');
            for (const t of presentes) {
              const n = suyos.filter(i => i.tipo === t).length;
              if (n) puntos.append(texto(h(`<em style="--c:${TIPOS[t].c}" title="${TIPOS[t].n}"></em>`), n));
            }
            suyos.forEach(i => det.lastElementChild.append(tarjeta(i)));
            zona.append(det);
          }
        };
        buscar.oninput = () => { busqueda = buscar.value.trim().toLowerCase(); llenar(); };
        pend.onchange = () => { soloPendientes = pend.checked; llenar(); };
        todo.onclick = () => {
          const abrir = todo.textContent === 'Abrir todo';
          zona.querySelectorAll('.cx-item').forEach(el => { if (el.classList.contains('abierto') !== abrir) el.querySelector('.cx-abrir').click(); });
          texto(todo, abrir ? 'Cerrar todo' : 'Abrir todo');
        };
        llenar();
        cuerpo.append(barra, zona);
      },
      uno() {
        const v = visibles();
        if (!v.length) { cuerpo.append(h('<p class="vacio">No hay nada con ese filtro.</p>')); return; }
        posicion = Math.min(Math.max(posicion, 0), v.length - 1);
        const i = v[posicion], t = TIPOS[i.tipo];
        const el = h(`<div class="cx-uno" style="--c:${t.c}">
          <div class="cx-uno-cab"><span class="cx-chip"></span><span class="cx-donde-pieza"></span><span class="cx-cuenta"></span></div>
          <h4></h4></div>`);
        texto(el.querySelector('.cx-chip'), t.n);
        texto(el.querySelector('.cx-donde-pieza'), i.grupo);
        texto(el.querySelector('.cx-cuenta'), `${posicion + 1} de ${v.length}`);
        texto(el.querySelector('h4'), i.titulo);
        el.append(detalle(i), casilla(i, marcado => { if (marcado && posicion < v.length - 1) setTimeout(() => ir(1), 180); }));
        const pie = h('<div class="cx-pie"><button type="button">← Anterior</button><small>También con las flechas del teclado</small><button type="button">Siguiente →</button></div>');
        const [a, s] = pie.querySelectorAll('button');
        a.disabled = posicion === 0; s.disabled = posicion === v.length - 1;
        a.onclick = () => ir(-1); s.onclick = () => ir(1);
        cuerpo.append(el, pie);
      },
      tareas() {
        const ul = h('<ol class="cx-tareas"></ol>');
        d.tareas.forEach(t => {
          const id = huella('tarea' + t);
          const li = h(`<li><label><input type="checkbox"><div class="md">${md(t)}</div></label></li>`);
          const input = li.querySelector('input');
          input.checked = hechos.has(id);
          input.onchange = () => { if (input.checked) hechos.add(id); else hechos.delete(id); guardar(); };
          ul.append(li);
        });
        cuerpo.append(ul);
      },
      bien() {
        const grupos = d.grupos.filter(g => g.bien.length);
        for (const g of grupos) {
          const el = h(`<div class="cx-bien"><b></b><div class="md">${md(g.bien.join('\n\n'))}</div></div>`);
          texto(el.querySelector('b'), g.nombre);
          cuerpo.append(el);
        }
        if (d.bien.length) cuerpo.append(h(`<div class="cx-bien md">${md(d.bien.join('\n'))}</div>`));
      },
      tablas() {
        const buscar = h('<div class="cx-herramientas"><input type="search" placeholder="Buscar en las piezas…" aria-label="Buscar en las piezas"></div>');
        const zona = h('<div></div>');
        d.tablas.forEach(t => {
          const el = h(`<div class="cx-tabla"><h4></h4><div class="md">${md(t.md)}</div></div>`);
          texto(el.querySelector('h4'), t.nombre);
          zona.append(el);
        });
        buscar.querySelector('input').oninput = e => {
          const q = e.target.value.trim().toLowerCase();
          zona.querySelectorAll('tbody tr').forEach(tr => { tr.hidden = !!q && !tr.textContent.toLowerCase().includes(q); });
        };
        cuerpo.append(buscar, zona);
      },
      doc() { cuerpo.append(documento()); }
    };

    function mostrar() {
      pestanas.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === vista));
      cuerpo.innerHTML = '';
      VISTAS[vista]();
    }
    function ir(paso) { posicion += paso; if (vista === 'uno') mostrar(); }
    raiz.addEventListener('keydown', e => {
      if (vista !== 'uno' || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); ir(e.key === 'ArrowRight' ? 1 : -1); raiz.focus({ preventScroll: true });
    });

    actualizarProgreso();
    mostrar();
  }

  return { analizar, pintar, TIPOS };
})();
