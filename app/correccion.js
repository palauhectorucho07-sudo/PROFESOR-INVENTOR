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
      if (!g) { g = { nombre, items: [], bien: [], clase: /normaliz/i.test(h2) ? 'norma' : null }; r.grupos.push(g); }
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
              : /sin fallos|piezas bien|normalizadas bien/i.test(t) ? 'bien'
                : /^(⚠\s*)?(dudas|por comprobar)/i.test(t) ? 'dudas' : 'fallos';
        } else h3 = t;
        continue;
      }
      if (seccion === 'intro') { if (l.trim()) r.meta.push(l); continue; }
      if (seccion === 'tabla') { tablaDe().lineas.push(l); continue; }
      if (/^\s*\|/.test(l)) { tablaDe().lineas.push(l); actual = null; continue; }
      if (seccion === 'bien') {
        if (!l.trim()) continue;
        r.bien.push(corta(l));
        // «A, B, C» (lista de piezas que están bien): cada una sale también en su sitio, en verde
        const nombres = corta(l).split(/,\s+/).map(limpio).filter(Boolean);
        if (/piezas bien|normalizadas bien/i.test(h2) && nombres.every(n => n.length <= 90 && !/[.:!?]$/.test(n))) {
          for (const p of nombres) { bloque = p; grupo().bien.push('Sin fallos'); }
          bloque = '';
        }
        continue;
      }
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
        dentro = null;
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
    if (d.bien.length || d.grupos.some(g => g.bien.some(b => b !== 'Sin fallos'))) lista.push(['bien', 'Lo que está bien']);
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

    /* ---- Fallos ordenados por Piezas / Ensamblajes / Planos / Normalizadas, y ficha visual al entrar ---- */
    const SECCIONES = [
      ['todo', 'Todo el trabajo', 'Lo que pasa en todo el proyecto', '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>'],
      ['pieza', 'Piezas', 'Cada pieza (.ipt)', '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>'],
      ['ensamblaje', 'Ensamblajes', 'Cómo están montadas las piezas (.iam)', '<path d="m12 2 9 5-9 5-9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>'],
      ['plano', 'Planos', 'Los dibujos (.idw / .dwg)', '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'],
      ['norma', 'Normalizadas', 'Tornillos, tuercas, arandelas, rodamientos… (DIN, ISO). Están bien si son las que pide el plano', '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/>']
    ];
    const NORMA = /\b(DIN|ISO|EN|UNE|ASME|ANSI)\s?-?\d{2,5}\b|\b(SKF|INA|FAG)\b|Comerciales|Centro de contenido|Content Center|\b(tornillo|tuerca|arandela|rodamiento|chaveta|pasador|remache|esp[aá]rrago|anillo de retenci[oó]n|circlip|prisionero)s?\b/i;
    const clasePorTexto = t => /ensambl|restricci|uni[oó]n|uniones|montaje|\.iam\b/i.test(t) ? 'ensamblaje'
      : /\bplanos?\b|cajet[ií]n|\bvistas?\b|\.idw\b|\.dwg\b/i.test(t) ? 'plano'
        : NORMA.test(t) ? 'norma' : null;
    function claseDe(nombre) {
      const n = String(nombre || '');
      if (/normalizad/i.test(n)) return 'norma';
      if (/\.(ipt|iam|idw|dwg)\b/i.test(n) || !/todo el proyecto|afecta a todo|^general$|global|se repiten|repetid|faltan|patrones|por comprobar|dudas|autocomprobaci/i.test(n)) {
        if (/\b(DIN|ISO|EN|UNE|ASME|ANSI)\s?-?\d{2,5}\b|\b(SKF|INA|FAG)\b|Comerciales|Centro de contenido|Content Center/i.test(n)) return 'norma';
        if (/\.(idw|dwg)\b|^planos?\b|cajet[ií]n/i.test(n)) return 'plano';
        if (/\.iam\b|^ensamblaje|subconjunto|subensamblaje|\bconjunto\b|soldad/i.test(n)) return 'ensamblaje';
        return 'pieza';
      }
      return 'todo';
    }
    // Cada apartado (pieza) con su clase; lo de «todo el trabajo» se reparte por lo que dice cada fallo
    const fichas = [];
    for (const g of d.grupos) {
      const c = g.clase || claseDe(g.nombre);
      if (c !== 'todo') { fichas.push({ clave: c + '|' + g.nombre, clase: c, nombre: g.nombre, items: g.items, bien: g.bien.filter(b => b !== 'Sin fallos' || !g.items.length) }); continue; }
      const porClase = {};
      for (const i of g.items) (porClase[clasePorTexto(i.titulo) || 'todo'] ||= []).push(i);
      for (const [k, its] of Object.entries(porClase)) fichas.push({ clave: k + '|' + g.nombre, clase: k, nombre: k === 'todo' ? g.nombre : `${g.nombre} (afecta a todos)`, items: its, bien: k === 'todo' ? g.bien : [] });
      if (!g.items.length && g.bien.length) fichas.push({ clave: 'todo|' + g.nombre, clase: 'todo', nombre: g.nombre, items: [], bien: g.bien });
    }
    const natural = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' });
    const RANGO = { grave: 3, mal: 3, falta: 3, medio: 2, sobra: 1, leve: 1, duda: 0, nota: 0 };
    const peor = its => its.reduce((p, i) => RANGO[i.tipo] > RANGO[p] ? i.tipo : p, its[0]?.tipo || 'nota');
    let dentro = null;   // clave de la ficha en la que ha entrado el profesor
    // Venimos de pulsar una pieza en la pestaña «Piezas»: se abre directamente su ficha
    if (op.entrar) {
      const sinExt = s => String(s || '').toLowerCase().replace(/\s*\((p[aá]g|afecta)[^)]*\)/, '').replace(/\.(ipt|iam|idw|dwg)\s*$/, '').trim();
      const q = sinExt(op.entrar);
      const f = fichas.find(x => sinExt(x.nombre) === q) || fichas.find(x => x.clase !== 'todo' && sinExt(x.nombre) && (sinExt(x.nombre).includes(q) || q.includes(sinExt(x.nombre))));
      if (f) { dentro = f.clave; vista = 'fallos'; }
    }

    // Medidas del fallo: «30 mm, el plano pide 32», «M6 en vez de M8», «chaflán de 2 mm en vez de 1»
    function medidasDe(i) {
      const t = [i.titulo, i.resto, i.pasa].join(' ').replace(/\*\*|`/g, '');
      const m = t.match(/(Ø|⌀|M|R)?\s?(\d+(?:[.,]\d+)?)\s*(mm|°|grados)?[^.\d\n]{0,40}?(?:el plano pide|plano pide|pide|deber[ií]a ser|debe ser|en vez de|en lugar de|plano:)\s*(?:un|una|de)?\s*(Ø|⌀|M|R)?\s?(\d+(?:[.,]\d+)?)\s*(mm|°|grados)?/i);
      if (!m) return null;
      const alumno = Number(m[2].replace(',', '.')), plano = Number(m[5].replace(',', '.'));
      if (!(alumno > 0 && plano > 0) || alumno === plano || Math.max(alumno, plano) / Math.min(alumno, plano) > 50) return null;
      const pre = (m[1] || m[4] || '').replace('⌀', 'Ø'), uni = (m[3] || m[6] || (pre === 'M' ? '' : 'mm')).replace('grados', '°');
      return { alumno, plano, pre, uni };
    }
    function visual(i) {
      const v = h('<div class="cx-visual"></div>');
      const nivel = RANGO[i.tipo] || 0;
      v.append(h(`<div class="cx-medidor" aria-label="Gravedad: ${TIPOS[i.tipo].n}"><i class="${nivel >= 1 ? 'si' : ''}"></i><i class="${nivel >= 2 ? 'si' : ''}"></i><i class="${nivel >= 3 ? 'si' : ''}"></i><span>${nivel >= 3 ? 'Resta mucho' : nivel === 2 ? 'Resta algo' : nivel === 1 ? 'Resta poco' : 'No resta'}</span></div>`));
      const m = medidasDe(i);
      if (m) {
        const max = Math.max(m.alumno, m.plano), f = n => `${m.pre}${String(n).replace('.', ',')}${m.uni ? ' ' + m.uni : ''}`;
        const dif = Math.round((m.alumno - m.plano) * 100) / 100;
        const cmp = h(`<div class="cx-comparar">
          <div><span>Plano</span><b class="cx-bar ok" style="--w:${(100 * m.plano / max).toFixed(1)}%"></b><em></em></div>
          <div><span>Alumno</span><b class="cx-bar mal" style="--w:${(100 * m.alumno / max).toFixed(1)}%"></b><em></em></div>
          <p></p></div>`);
        const [e1, e2] = cmp.querySelectorAll('em');
        texto(e1, f(m.plano)); texto(e2, f(m.alumno));
        texto(cmp.querySelector('p'), `${dif > 0 ? 'Le sobran' : 'Le faltan'} ${String(Math.abs(dif)).replace('.', ',')}${m.uni ? ' ' + m.uni : ''}${m.pre === 'M' ? ' de métrica' : ''}`);
        v.append(cmp);
      } else if (i.tipo === 'falta') v.append(h('<div class="cx-icono-grande" aria-hidden="true">∅</div>'));
      return v;
    }
    function fichaFallo(i, f) {
      const t = TIPOS[i.tipo];
      const el = h(`<article class="cx-fallo" style="--c:${t.c}"><div class="cx-fallo-cab"><span class="cx-sello"></span><h5></h5></div></article>`);
      texto(el.querySelector('.cx-sello'), t.n);
      texto(el.querySelector('h5'), i.titulo);
      el.classList.toggle('hecho', hechos.has(i.id));
      el.append(visual(i));
      if (i.resto) el.append(h(`<div class="md cx-resto">${md(i.resto)}</div>`));
      const pasos = [['pasa', 'Qué pasa', '?'], ['donde', 'Dónde verlo', '⌕'], ['arreglo', 'Cómo arreglarlo', '✓']].filter(([k]) => i[k]);
      if (pasos.length) {
        const ol = h('<ol class="cx-pasos3"></ol>');
        pasos.forEach(([k, n, s], x) => ol.append(h(`<li class="cx-${k}"><span class="cx-num" aria-hidden="true">${x + 1}</span><div><b>${n}</b><div class="md">${md(i[k])}</div></div></li>`)));
        el.append(ol);
      }
      const acciones = h('<div class="cx-acciones"></div>');
      if (op.abrir && f.clase !== 'todo') {
        const b = h('<button type="button" class="cx-inventor">Abrir en Inventor</button>');
        b.onclick = () => op.abrir(f.nombre.replace(/\s*\((p[aá]g|afecta)[^)]*\)/i, '').replace(/^Ensamblaje:\s*/i, ''), b);
        acciones.append(b);
      }
      if (op.noEsFallo && ['grave', 'medio', 'leve', 'mal', 'falta', 'sobra'].includes(i.tipo)) {
        const b = h('<button type="button" class="cx-secundario">No es un fallo</button>');
        b.onclick = () => op.noEsFallo(i, b);
        acciones.append(b);
      }
      acciones.append(casilla(i, v => el.classList.toggle('hecho', v)));
      el.append(acciones);
      return el;
    }
    function entrar(f, lista) {
      const sec = SECCIONES.find(s => s[0] === f.clase);
      const pos = lista.indexOf(f);
      const caja = h(`<div class="cx-entrar"><div class="cx-entrar-cab"><button type="button" class="cx-volver">← ${sec[1]}</button><span class="cx-cuenta"></span></div><h4></h4><p class="cx-resumen-pieza"></p></div>`);
      texto(caja.querySelector('h4'), f.nombre);
      texto(caja.querySelector('.cx-cuenta'), `${pos + 1} de ${lista.length}`);
      const n = t => f.items.filter(i => i.tipo === t).length;
      texto(caja.querySelector('.cx-resumen-pieza'), f.items.length
        ? ['grave', 'medio', 'leve', 'mal', 'falta', 'sobra', 'duda'].filter(n).map(t => `${n(t)} ${TIPOS[t].n.toLowerCase()}`).join(' · ')
        : 'Sin fallos');
      caja.querySelector('.cx-volver').onclick = () => { dentro = null; mostrar(); };
      const orden = [...f.items].sort((a, b) => RANGO[b.tipo] - RANGO[a.tipo]);
      orden.forEach(i => caja.append(fichaFallo(i, f)));
      if (f.bien.length) caja.append(h(`<div class="cx-bien cx-bien-verde"><b>Lo que está bien</b><div class="md">${md(f.bien.join('\n\n'))}</div></div>`));
      const pie = h('<div class="cx-pie"><button type="button">← Anterior</button><small></small><button type="button">Siguiente →</button></div>');
      const [a, s] = pie.querySelectorAll('button');
      texto(pie.querySelector('small'), sec[1]);
      a.disabled = pos <= 0; s.disabled = pos >= lista.length - 1;
      a.onclick = () => { dentro = lista[pos - 1].clave; mostrar(); };
      s.onclick = () => { dentro = lista[pos + 1].clave; mostrar(); };
      caja.append(pie);
      cuerpo.append(caja);
      if (raiz.getBoundingClientRect().top < 0) raiz.scrollIntoView({ block: 'start' });
    }

    const VISTAS = {
      fallos() {
        const v = new Set(visibles());
        const filtrando = filtro.size || busqueda || soloPendientes;
        const visiblesDe = f => f.items.filter(i => v.has(i));
        const porSeccion = SECCIONES.map(([k]) => fichas.filter(f => f.clase === k && (filtrando ? visiblesDe(f).length : (f.items.length || f.bien.length))).sort(natural));
        if (dentro) {
          const f = fichas.find(x => x.clave === dentro);
          if (f) return entrar(f, porSeccion[SECCIONES.findIndex(s => s[0] === f.clase)]);
          dentro = null;
        }
        const barra = h('<div class="cx-herramientas"><input type="search" placeholder="Buscar pieza o fallo…" aria-label="Buscar pieza o fallo"><label><input type="checkbox"> Solo sin revisar</label></div>');
        const [buscar, pend] = barra.querySelectorAll('input');
        buscar.value = busqueda; pend.checked = soloPendientes;
        buscar.oninput = () => { busqueda = buscar.value.trim().toLowerCase(); const p = buscar.selectionStart; mostrar(); const nb = cuerpo.querySelector('input[type=search]'); nb.focus(); nb.setSelectionRange(p, p); };
        pend.onchange = () => { soloPendientes = pend.checked; mostrar(); };
        cuerpo.append(barra);
        let algo = false;
        SECCIONES.forEach(([k, nombre, ayuda, svg], x) => {
          const lista = porSeccion[x];
          if (!lista.length) return;
          algo = true;
          const conFallos = lista.filter(f => f.items.some(i => RANGO[i.tipo] > 0)).length;
          const sec = h(`<section class="cx-seccion"><div class="cx-seccion-cab"><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg><div><h4></h4><small></small></div><span class="cx-seccion-n"></span></div><div class="cx-filas"></div></section>`);
          texto(sec.querySelector('h4'), nombre);
          texto(sec.querySelector('small'), ayuda);
          texto(sec.querySelector('.cx-seccion-n'), k === 'todo' ? `${lista.reduce((s, f) => s + f.items.length, 0)} avisos` : `${conFallos} de ${lista.length} con fallos`);
          const filas = sec.querySelector('.cx-filas');
          for (const f of lista) {
            const its = filtrando ? visiblesDe(f) : f.items;
            const p = its.length ? peor(its) : null;
            const b = h(`<button type="button" class="cx-fila" style="--c:${p && RANGO[p] > 0 ? TIPOS[p].c : 'var(--ok)'}"><span class="cx-fila-marca" aria-hidden="true"></span><span class="cx-fila-texto"><b></b><small></small></span><span class="cx-puntos"></span><span class="cx-flecha-d" aria-hidden="true"></span></button>`);
            texto(b.querySelector('b'), f.nombre);
            texto(b.querySelector('small'), its.length ? [...its].sort((a, c) => RANGO[c.tipo] - RANGO[a.tipo])[0].titulo : 'Correcta');
            const puntos = b.querySelector('.cx-puntos');
            for (const t of presentes) {
              const n = its.filter(i => i.tipo === t).length;
              if (n) puntos.append(texto(h(`<em style="--c:${TIPOS[t].c}" title="${TIPOS[t].n}"></em>`), n));
            }
            if (its.length && its.every(i => hechos.has(i.id))) b.classList.add('hecho');
            b.onclick = () => { dentro = f.clave; mostrar(); };
            filas.append(b);
          }
          cuerpo.append(sec);
        });
        if (!algo) cuerpo.append(h('<p class="vacio">No hay nada con ese filtro.</p>'));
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
        const grupos = d.grupos.map(g => ({ ...g, bien: g.bien.filter(b => b !== 'Sin fallos') })).filter(g => g.bien.length);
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
    // Si se ha entrado desde una pieza, se baja hasta su fallo
    if (op.entrar && dentro) requestAnimationFrame(() => raiz.querySelector('.cx-entrar')?.scrollIntoView({ block: 'start' }));
  }

  return { analizar, pintar, TIPOS };
})();
