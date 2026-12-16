// La corrección en PDF para dársela al alumno. La crea el navegador y se descarga: no se guarda en ningún otro sitio.
// Funciona en cualquier ordenador, sin el PC con Inventor y sin librerías de fuera.
'use strict';
window.Informe = (() => {
  /* ---------------- Leer CORRECCION.md y quedarse con lo que es para el alumno ---------------- */
  const limpio = s => String(s).replace(/\p{Extended_Pictographic}|️/gu, '').replace(/(?:[A-Za-z]:|<usuario>)\\[^()|]*\\/g, '')
    .replace(/\*\*|`/g, '').trim();
  const GRAVEDAD = { '🔴': 'Grave', '🟠': 'Medio', '🟡': 'Leve' };

  function convertir(doc) {
    const d = { nota: '', porque: '', resumen: '', apartados: [], secciones: [] };
    let sec = null, fallo = null, saltar = false, m;
    const nuevoFallo = (marca, texto) => { fallo = { tipo: 'fallo', gravedad: GRAVEDAD[marca], texto: limpio(texto), extra: [] }; sec.bloques.push(fallo); };
    for (const cruda of String(doc || '').replace(/^﻿/, '').split(/\r?\n/)) {
      const l = cruda.trimEnd();
      if (/^#\s/.test(l)) continue;
      if ((m = l.match(/^##\s+(.*)$/))) {
        fallo = null; saltar = false;
        let t = limpio(m[1]).replace(/^\d+\.\s*/, '').replace(/\s*\(.*$/, '');
        // Lo que es solo para la profesora no sale
        if (/duda|comprobar|tabla|clase|l.mite|para la profesora|intern/i.test(t)) { sec = null; saltar = true; continue; }
        if (/qu. tiene que hacer/i.test(t)) t = 'Qué tienes que hacer';
        sec = { titulo: t, bloques: [], tareas: /que hacer|tienes que/i.test(t) };
        d.secciones.push(sec);
        continue;
      }
      if (!sec) {
        if (saltar) continue;
        const x = l.replace(/\*\*/g, '');
        if ((m = x.match(/^NOTA[^:]*:\s*(.*)$/i))) {
          const [nota, ...resto] = m[1].split(/\s+[—–-]\s+/);
          d.nota = limpio(nota); d.porque = limpio(resto.join(' - '));
        } else if ((m = x.match(/^Apartados:\s*(.*)$/i))) d.apartados = m[1].split(' · ').map(limpio).filter(Boolean);
        else if ((m = x.match(/^Resumen:\s*(.*)$/i))) d.resumen = limpio(m[1].replace(/\s*·\s*⚠.*$/u, '').replace(/\s*·?\s*\d+\s+dudas?.*$/i, ''));
        else if ((m = x.match(/^Por qu.[^:]*:\s*(.*)$/i))) d.porque = limpio(m[1]);
        continue;
      }
      if (!l.trim()) { fallo = null; saltar = false; continue; }
      if (/^\s*\|/.test(l) || /^\s*[_*]*l.mites/i.test(l) || /^\s*(-{3,}|\*{3,})\s*$/.test(l)) { fallo = null; continue; }
      if ((m = l.match(/^###\s+(.*)$/))) { fallo = null; saltar = false; sec.bloques.push({ tipo: 'pieza', texto: limpio(m[1]).replace(/\s*\(p.g[^)]*\)/i, '') }); continue; }
      if (/^\s*(?:[-*]\s+|\d+[.)]\s+)?⚠/u.test(l)) { fallo = null; saltar = true; continue; }   // dudas: no van al alumno
      if (!sec.tareas && (m = l.match(/^\s*(?:[-*]\s+|\d+[.)]\s+)?(🔴|🟠|🟡)\s*(.*)$/u))) { saltar = false; nuevoFallo(m[1], m[2]); continue; }
      if (!sec.tareas && (m = l.match(/^\*\*([^*]+)\*\*\s*[—–:-]*\s*(🔴|🟠|🟡)\s*(.*)$/u))) { saltar = false; sec.bloques.push({ tipo: 'pieza', texto: limpio(m[1]) }); nuevoFallo(m[2], m[3]); continue; }
      if (saltar && /^\s/.test(l)) continue;
      saltar = false;
      if (sec.tareas) {
        if ((m = l.match(/^\s*(?:\d+[.)]|[-*])\s+(.*)$/))) sec.bloques.push({ tipo: 'tarea', texto: limpio(m[1]) });
        else if (/^\s/.test(l) && sec.bloques.length) sec.bloques[sec.bloques.length - 1].texto += ' ' + limpio(l);
        continue;
      }
      if (fallo && /^\s/.test(l)) {
        const partes = l.trim().replace(/^[-*]\s+/, '').split(/\s+·\s+(?=\**(?:D.nde|C.mo|Arreglo|Qu. pasa))/);
        fallo.extra.push(...partes.map(limpio).filter(Boolean));
        continue;
      }
      fallo = null;
      const texto = limpio(l.trim().replace(/^[-*]\s+/, ''));
      if (texto) sec.bloques.push({ tipo: 'texto', texto });
    }
    d.secciones = d.secciones.filter(s => s.bloques.some(b => b.tipo !== 'pieza'));
    // Recados para la profesora que van en la línea de la nota (también en correcciones antiguas): no son para el alumno
    d.porque = d.porque.replace(/;\s*solo por la forma de trabajar.*$/i, '').replace(/\s*\(comprueba[^)]*\)/gi, '');
    return d;
  }

  // Que no se cuele el código de otro alumno
  function sinOtros(d, otros) {
    let quitados = 0;
    if (!otros.length) return quitados;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${otros.map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    const quitar = s => s.replace(re, () => { quitados++; return 'otro alumno'; });
    d.porque = quitar(d.porque); d.resumen = quitar(d.resumen);
    for (const s of d.secciones) for (const b of s.bloques) { b.texto = quitar(b.texto); if (b.extra) b.extra = b.extra.map(quitar); }
    return quitados;
  }

  /* ---------------- Escribir el PDF (A4, letra Helvetica) ---------------- */
  const ANCHO = 595, ALTO = 842, MARGEN = 48, UTIL = ANCHO - 2 * MARGEN;
  const NEGRO = '0.09 0.13 0.18', GRIS = '0.29 0.35 0.41', AZUL = '0 0.40 0.91';
  const COLOR = { Grave: '0.71 0.14 0.09', Medio: '0.70 0.31 0', Leve: '0.48 0.36 0' };
  const WIN = { '€': 128, '‚': 130, '„': 132, '…': 133, 'Œ': 140, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, 'œ': 156 };
  const CAMBIOS = { '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~', '⌀': 'Ø' };
  // Texto -> los bytes que entiende la letra del PDF (Windows-1252), con ( ) \ protegidos
  const cifrar = s => Array.from(String(s).normalize('NFC').replace(/[→←≤≥≠≈⌀]/g, c => CAMBIOS[c]), c => {
    const n = c.codePointAt(0);
    if (WIN[c]) return String.fromCharCode(WIN[c]);
    if (n === 9) return ' ';
    if (n < 32 || (n > 126 && n < 160) || n > 255) return '?';
    return '()\\'.includes(c) ? '\\' + c : c;
  }).join('');

  const lienzo = document.createElement('canvas').getContext('2d');
  const mide = (s, tam, negrita) => { lienzo.font = `${negrita ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`; return lienzo.measureText(s).width * tam / 100; };

  // Reparte trozos [texto, negrita] en líneas que quepan en el ancho
  function partir(trozos, tam, ancho) {
    const lineas = [[]];
    let usado = 0;
    for (const [texto, negrita] of trozos) {
      for (let palabra of String(texto).split(/\s+/).filter(Boolean)) {
        const hueco = lineas[lineas.length - 1].length ? mide(' ', tam, negrita) : 0;
        if (usado + hueco + mide(palabra, tam, negrita) > ancho && lineas[lineas.length - 1].length) { lineas.push([]); usado = 0; }
        // una palabra más larga que la línea (una ruta, un nombre de archivo) se corta
        while (mide(palabra, tam, negrita) > ancho) {
          let n = palabra.length - 1;
          while (n > 1 && mide(palabra.slice(0, n), tam, negrita) > ancho) n--;
          lineas[lineas.length - 1].push([palabra.slice(0, n), negrita]);
          lineas.push([]); palabra = palabra.slice(n); usado = 0;
        }
        const linea = lineas[lineas.length - 1];
        const conHueco = linea.length ? ' ' + palabra : palabra;
        linea.push([conHueco, negrita]);
        usado += mide(conHueco, tam, negrita);
      }
    }
    return lineas.filter(l => l.length);
  }

  function pdf(cab, d) {
    const paginas = [[]];
    let y = ALTO - MARGEN;
    const pon = orden => paginas[paginas.length - 1].push(orden);
    const hueco = alto => { if (y - alto < MARGEN) { paginas.push([]); y = ALTO - MARGEN; } };
    const escribe = (x, yy, s, tam, negrita, color = NEGRO) => pon(`BT /F${negrita ? 2 : 1} ${tam} Tf ${color} rg ${x.toFixed(2)} ${yy.toFixed(2)} Td (${cifrar(s)}) Tj ET`);
    const raya = (yy, color, grueso) => pon(`${color} RG ${grueso} w ${MARGEN} ${yy.toFixed(2)} m ${ANCHO - MARGEN} ${yy.toFixed(2)} l S`);
    // Un párrafo; trozos puede ser un texto o [[texto, negrita], ...]
    function parrafo(trozos, { tam = 10.5, negrita = false, color = NEGRO, sangria = 0 } = {}) {
      const lista = typeof trozos === 'string' ? [[trozos, negrita]] : trozos;
      for (const linea of partir(lista, tam, UTIL - sangria)) {
        hueco(tam * 1.45);
        y -= tam * 1.45;
        let x = MARGEN + sangria;
        for (const [s, n] of linea) { escribe(x, y, s, tam, n, color); x += mide(s, tam, n); }
      }
    }
    const alto = (texto, tam, negrita, ancho) => partir([[texto, negrita]], tam, ancho).length * tam * 1.45;

    // Cabecera: quién y la nota a la derecha
    const numero = /^\d/.test(d.nota) ? d.nota.replace(/\s*\/\s*10.*$/, '') : '';
    y -= 20;
    escribe(MARGEN, y, cab.titulo, 18, true);
    if (numero) {
      escribe(ANCHO - MARGEN - mide(numero, 26, true), y - 4, numero, 26, true);
      escribe(ANCHO - MARGEN - mide('sobre 10', 9, false), y - 17, 'sobre 10', 9, false, GRIS);
    }
    y -= 18;
    escribe(MARGEN, y, cab.sub, 10, false, GRIS);
    y -= 12;
    raya(y, AZUL, 1.5);
    y -= 4;
    if (!numero && d.nota) parrafo([[d.nota.replace(/^sin nota$/i, 'Sin nota'), true]]);
    if (d.porque) parrafo(d.porque[0].toUpperCase() + d.porque.slice(1));
    if (d.apartados.length) { y -= 6; parrafo('Nota por apartados', { negrita: true }); for (const a of d.apartados) parrafo(a, { sangria: 10 }); y -= 4; }
    if (d.resumen) parrafo(d.resumen, { color: GRIS });

    for (const s of d.secciones) {
      hueco(80);
      y -= 14;
      parrafo(s.titulo, { tam: 12.5, negrita: true });
      y -= 5;
      raya(y, '0.84 0.86 0.89', 0.8);
      y -= 3;
      let pieza = '', n = 0;
      for (const b of s.bloques) {
        if (b.tipo === 'pieza') { pieza = b.texto; continue; }   // solo se escribe si la pieza tiene algo
        if (pieza) { hueco(60); y -= 8; parrafo(pieza, { negrita: true }); pieza = ''; }
        if (b.tipo === 'tarea') {
          n++;
          hueco(alto(b.texto, 10.5, false, UTIL - 18));
          escribe(MARGEN, y - 10.5 * 1.45, `${n}.`, 10.5, false);
          parrafo(b.texto, { sangria: 18 });
          y -= 3;
        } else if (b.tipo === 'fallo') {
          const extras = b.extra.map(x => {
            const m = x.match(/^((?:D.nde verlo|D.nde|C.mo arreglarlo|Arreglo|Qu. pasa)\s*:)\s*(.*)$/);
            return m ? [[m[1], true], [m[2], false]] : [[x, false]];
          });
          // el fallo entero junto en la misma página
          hueco(Math.min(500, 8 + alto(b.texto, 10.5, true, UTIL - 56) + extras.reduce((a, e) => a + alto(e.map(t => t[0]).join(' '), 10.5, false, UTIL - 56), 0)));
          y -= 6;
          escribe(MARGEN, y - 10.5 * 1.45, b.gravedad.toUpperCase(), 8.5, true, COLOR[b.gravedad]);
          parrafo(b.texto, { negrita: true, sangria: 56 });
          for (const e of extras) parrafo(e, { sangria: 56 });
        } else parrafo(b.texto);
      }
    }
    paginas.forEach((p, i) => { const t = `${i + 1} de ${paginas.length}`; p.push(`BT /F1 8.5 Tf ${GRIS} rg ${ANCHO - MARGEN - mide(t, 8.5, false)} 24 Td (${t}) Tj ET`); });

    // Montar el archivo: catálogo, índice de páginas, las dos letras y, por cada página, su hoja y su contenido
    const objetos = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
    ];
    paginas.forEach((p, i) => {
      const flujo = p.join('\n');
      objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
      objetos.push(`<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`);
    });
    let salida = '%PDF-1.4\n';
    const donde = objetos.map((o, i) => { const pos = salida.length; salida += `${i + 1} 0 obj\n${o}\nendobj\n`; return pos; });
    const xref = salida.length;
    salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${donde.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
    salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Uint8Array.from(salida, c => c.charCodeAt(0));
  }

  /* ---------------- Varios PDF en un .zip (sin comprimir) ---------------- */
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(archivos) {
    const trozos = [], indice = [];
    let pos = 0;
    const cabecera = campos => {
      const v = new DataView(new ArrayBuffer(campos.reduce((a, c) => a + c[0], 0)));
      let i = 0;
      for (const [n, x] of campos) { if (n === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += n; }
      return new Uint8Array(v.buffer);
    };
    const hoy = new Date();
    const hora = (hoy.getHours() << 11) | (hoy.getMinutes() << 5), dia = ((hoy.getFullYear() - 1980) << 9) | ((hoy.getMonth() + 1) << 5) | hoy.getDate();
    for (const { nombre, datos } of archivos) {
      const n = new TextEncoder().encode(nombre), crc = crc32(datos);
      const comun = [[2, 20], [2, 0x800], [2, 0], [2, hora], [2, dia], [4, crc], [4, datos.length], [4, datos.length], [2, n.length], [2, 0]];
      const local = cabecera([[4, 0x04034b50], ...comun]);
      indice.push(cabecera([[4, 0x02014b50], [2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
      trozos.push(local, n, datos);
      pos += local.length + n.length + datos.length;
    }
    const tam = indice.reduce((a, x) => a + x.length, 0);
    const fin = cabecera([[4, 0x06054b50], [2, 0], [2, 0], [2, archivos.length], [2, archivos.length], [4, tam], [4, pos], [2, 0]]);
    return new Blob([...trozos, ...indice, fin], { type: 'application/zip' });
  }

  return { convertir, sinOtros, pdf, zip };
})();

/* ---------------- Los botones de descargar ---------------- */
const nombreArchivo = s => String(s).replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').trim().slice(0, 100) || 'correccion';

function bajar(nombre, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Un alumno: e = la entrega, corr = la corrección, doc = su texto
function informeDe(B, e, corr, doc) {
  const d = Informe.convertir(doc);
  if (!d.secciones.length && !d.nota) throw new Error('Esta corrección no tiene nada que se pueda poner en el PDF.');
  const quitados = Informe.sinOtros(d, [...new Set(B.alumnos.map(a => a.codigo))].filter(c => c && c !== e.codigo));
  const fecha = String(corr.fecha || '').match(/^(\d{4})-(\d\d)-(\d\d)/);
  const sub = ['Corrección', e.proyecto?.nombre, e.clase, fecha && `${fecha[3]}/${fecha[2]}/${fecha[1]}`].filter(Boolean).join(' · ');
  return { nombre: nombreArchivo(`Corrección ${e.quien === 'Sin código' ? 'entrega' : e.quien} - ${e.proyecto?.nombre || 'entrega'}`), datos: Informe.pdf({ titulo: e.quien, sub: e.quien !== e.codigo ? `${e.codigo} · ${sub}` : sub }, d), quitados, codigo: e.quien };
}
const avisarQuitados = codigos => dialogo('Revísalo antes de dárselo', h(`<p>En la corrección de ${esc(codigos.join(', '))} salía el código de otro alumno y se ha cambiado por «otro alumno».</p>`));

async function descargarCorreccion(e, corr, doc, boton) {
  if (boton) boton.disabled = true;
  try {
    const r = informeDe(await base(), e, corr, doc);
    bajar(r.nombre + '.pdf', new Blob([r.datos], { type: 'application/pdf' }));
    avisar('Corrección descargada. La tienes en Descargas.');
    if (r.quitados) avisarQuitados([r.codigo]);
  } catch (err) { dialogo('Descargar la corrección', h(`<p>${esc(err.message)}</p>`)); }
  finally { if (boton) boton.disabled = false; }
}

// Todos los corregidos de un proyecto, en un .zip con un PDF por alumno
async function descargarTodas(proyecto, entregas, boton) {
  boton.disabled = true;
  avisar('Preparando las correcciones…');
  try {
    const B = await base();
    const docs = await pedir(db.from('correcciones').select('id, documento_md').in('id', entregas.map(e => e.corr.id)));
    const archivos = [], usados = new Set(), revisar = [], sinPdf = [];
    for (const e of entregas) {
      try {
        const r = informeDe(B, e, e.corr, docs.find(x => x.id === e.corr.id)?.documento_md);
        let nombre = r.nombre;
        // Windows no distingue mayúsculas: «A1» y «a1» se pisarían al descomprimir
        for (let k = 2; usados.has(nombre.toLowerCase()); k++) nombre = `${r.nombre} (${k})`;
        usados.add(nombre.toLowerCase());
        archivos.push({ nombre: nombre + '.pdf', datos: r.datos });
        if (r.quitados) revisar.push(r.codigo);
      } catch { sinPdf.push(e.quien); }
    }
    if (!archivos.length) throw new Error('No hay ninguna corrección que se pueda descargar.');
    bajar(nombreArchivo(`Correcciones - ${proyecto.nombre}`) + '.zip', Informe.zip(archivos));
    avisar(`${plural(archivos.length, 'corrección descargada', 'correcciones descargadas')} en un .zip.`);
    if (sinPdf.length) dialogo('Falta alguna', h(`<p>No se ha podido crear el PDF de: ${esc(sinPdf.join(', '))}.</p>`));
    else if (revisar.length) avisarQuitados(revisar);
  } catch (err) { $('#toast').hidden = true; dialogo('Descargar las correcciones', h(`<p>${esc(err.message)}</p>`)); }
  finally { boton.disabled = false; }
}
