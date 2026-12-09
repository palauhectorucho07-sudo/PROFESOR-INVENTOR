// La rúbrica de cada proyecto: ella sube su archivo, la web lee los puntos, ella los revisa y la nota automática usa esos.
// Sin IA: solo entiende líneas o filas del tipo «apartado … puntos». Por eso siempre se enseñan los números antes de guardar.
'use strict';
const APARTADOS_NOTA = [
  ['bocetos', 'Bocetos bien restringidos', 'Los dibujos planos tienen todas sus medidas y reglas.'],
  ['medidas', 'Medidas y forma', 'La pieza coincide con el modelo de referencia.'],
  ['pasos', 'Pasos de modelado', 'Sin pasos rotos, repetidos ni que sobren.'],
  ['datos', 'Datos de la pieza', 'Material, descripción y número de pieza.'],
  ['ensamblaje', 'Ensamblaje', 'Las piezas están unidas y sin errores.']
];

window.Rubrica = (() => {
  /* ---------------- Sacar las líneas del archivo ---------------- */
  const MAXIMO = 5 * 1024 * 1024;   // lo que puede ocupar cada parte ya descomprimida
  // .docx y .xlsx son .zip: se leen solo los archivos que interesan
  async function abrirZip(bytes, interesa) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let fin = bytes.length - 22;
    while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
    if (fin < 0) throw new Error('El archivo está dañado.');
    const partes = new Map();
    let p = v.getUint32(fin + 16, true);
    for (let i = v.getUint16(fin + 10, true); i > 0 && p + 46 <= bytes.length; i--) {
      const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), final = v.getUint32(p + 24, true);
      const nLargo = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), nota = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
      const nombre = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nLargo));
      p += 46 + nLargo + extra + nota;
      if (!interesa(nombre) || final > MAXIMO) continue;
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      let datos = bytes.subarray(inicio, inicio + tam);
      if (metodo === 8) datos = new Uint8Array(await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      partes.set(nombre, new TextDecoder().decode(datos));
    }
    return partes;
  }
  const xml = s => new DOMParser().parseFromString(s || '<x/>', 'application/xml');
  const todos = (nodo, nombre) => [...nodo.getElementsByTagNameNS('*', nombre)];
  const textoDe = (nodo, nombre = 't') => todos(nodo, nombre).map(t => t.textContent).join('');

  // Cada línea sale como lista de celdas (un párrafo suelto es una sola celda)
  async function filas(bytes, ext) {
    if (ext === 'docx') {
      const partes = await abrirZip(bytes, n => n === 'word/document.xml');
      const cuerpo = todos(xml(partes.get('word/document.xml')), 'body')[0];
      if (!cuerpo) throw new Error('No se ha podido leer el Word.');
      return [...cuerpo.children].flatMap(b => b.localName === 'tbl'
        ? todos(b, 'tr').map(tr => todos(tr, 'tc').map(tc => todos(tc, 'p').map(x => textoDe(x)).join(' ')))
        : todos(b, 'p').concat(b.localName === 'p' ? [b] : []).map(x => [textoDe(x)]));
    }
    if (ext === 'xlsx') {
      const partes = await abrirZip(bytes, n => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
      const comunes = todos(xml(partes.get('xl/sharedStrings.xml')), 'si').map(si => textoDe(si));
      return [...partes].filter(([n]) => n.includes('worksheets')).flatMap(([, s]) => todos(xml(s), 'row').map(f => todos(f, 'c').map(c => {
        const v = todos(c, 'v')[0]?.textContent ?? '';
        return c.getAttribute('t') === 's' ? comunes[Number(v)] || '' : c.getAttribute('t') === 'inlineStr' ? textoDe(c) : v;
      })));
    }
    if (['txt', 'md', 'csv'].includes(ext)) {
      let texto = new TextDecoder('utf-8').decode(bytes);
      if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(bytes);   // archivos antiguos de Windows
      return texto.split(/\r?\n/).map(l => /\||;|\t/.test(l) ? l.replace(/^\s*\||\|\s*$/g, '').split(/\||;|\t/) : [l]);
    }
    throw new Error(`Un archivo .${ext} no se puede leer sin IA. Sirven Word (.docx), Excel (.xlsx) y texto; si no, escribe abajo los puntos mirando tu rúbrica.`);
  }

  /* ---------------- De las líneas a los puntos ---------------- */
  // Cosas que el programa no sabe comprobar, aunque suenen parecidas
  const A_MANO = /\.idw|\.dwg|planos? (2d|de\b)|elaboraci[oó]n de(l)? planos?|^\s*planos?\b|presentaci[oó]n|explosionad|render|puntualidad|plazo|memoria|actitud|limpieza|exposici[oó]n/i;
  const PISTAS = [
    ['ensamblaje', /ensambl|montaje|conjunto/i],
    ['bocetos', /boceto|croquis|sketch|restringid|acotaci[oó]n/i],
    ['datos', /^\s*datos\b|datos de (la|las) piezas?|iprop|propiedad|material|descripci[oó]n|n[uú]mero de pieza|part ?number|designaci[oó]n/i],
    ['pasos', /operaci[oó]n|operaciones|[aá]rbol|proceso|pasos|estrategia|metodolog/i],
    ['medidas', /medida|dimensi[oó]|geometr|forma|plano|cota|modelad|pieza/i]
  ];
  const numero = s => Number(String(s).replace(',', '.'));
  function puntosDe(linea, celdas) {
    // «2 puntos», «2 pts», «20 %»; si hay varios niveles (2, 1, 0) vale el mayor
    const conUnidad = [...linea.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:puntos?\b|ptos?\b|pts?\b|p\b|%)/gi)].map(m => numero(m[1]));
    if (conUnidad.length) return Math.max(...conUnidad);
    const solas = celdas.slice(1).map(c => c.trim()).filter(c => /^\d+(?:[.,]\d+)?$/.test(c)).map(numero);
    if (solas.length) return Math.max(...solas);
    const alFinal = linea.match(/(?:[:=(]|\s[-–—])\s*(\d+(?:[.,]\d+)?)\s*\)?\s*$/);
    return alFinal ? numero(alFinal[1]) : null;
  }
  function interpretar(lista) {
    const puntos = Object.fromEntries(APARTADOS_NOTA.map(([k]) => [k, 0]));
    const leidas = [], aMano = [];
    for (const celdas of lista) {
      const limpias = celdas.map(c => String(c).replace(/\*\*|`|^\s*(?:[-*•#]+|\d+[.)])\s+/g, '').trim()).filter(Boolean);
      const linea = limpias.join(' | ');
      // totales y títulos («Rúbrica de la pieza (10 puntos)») no son un apartado: contarlos doblaría los puntos
      if (!linea || /^\s*(total|nota\b|suma|puntuaci[oó]n (total|m[aá]xima)|r[uú]brica\b)/i.test(linea)) continue;
      if (limpias.length === 1 && /^\s*(pr[aá]ctica|actividad|examen)\b/i.test(linea) && !/boceto|ensambl|iprop|operaci|medida/i.test(linea)) continue;
      const n = puntosDe(linea, limpias);
      if (n === null || !(n > 0 && n <= 100)) continue;
      const buscar = s => A_MANO.test(s) ? 'mano' : PISTAS.find(([, re]) => re.test(s))?.[0];
      const clave = buscar(limpias[0]) || buscar(linea);   // manda el título de la fila
      // una penalización («resta 2 puntos», «-1») no es lo que vale un apartado
      const penaliza = /\b(resta[nr]?|penaliza\w*|descuenta\w*)\b|(^|[\s(:|])[-−]\d/i.test(linea);
      if (!clave || clave === 'mano' || penaliza) { aMano.push(linea); continue; }
      puntos[clave] = Math.round((puntos[clave] + n) * 100) / 100;
      leidas.push({ linea, clave, n });
    }
    return { puntos, leidas, aMano };
  }

  const leer = async (blob, nombre) => interpretar(await filas(new Uint8Array(await blob.arrayBuffer()), String(nombre).split('.').pop().toLowerCase()));
  return { leer, interpretar };
})();

/* ---------------- El panel de la pestaña «Rúbrica» ---------------- */
// p = el proyecto; archivos = sus archivos de rúbrica ya subidos
function panelPuntos(p, archivos) {
  const caja = panel('Cómo se pone la nota', 'trofeo');
  const guardados = p.rubrica_puntos;
  const dentro = h(`<div>
    <p class="${guardados ? '' : 'suave'}">${guardados ? 'La nota de las próximas correcciones sale de estos puntos.' : 'Todavía no hay puntos: la nota usa un reparto general. Sube tu rúbrica o escribe los puntos.'}</p>
    <div class="herramientas"><button type="button" class="b p">${ico('subir', 'p')}Subir mi rúbrica</button><input type="file" accept=".docx,.xlsx,.txt,.md,.csv,.pdf,.doc,.xls" hidden></div>
    <div class="lectura" role="status" aria-live="polite"></div>
    <form class="renombrar">
      ${APARTADOS_NOTA.map(([k, nombre, que]) => `<label>${esc(nombre)} <span class="suave">${esc(que)}</span><input type="number" name="${k}" min="0" max="100" step="any" inputmode="decimal" value="${guardados ? Number(guardados[k]) : 0}" required></label>`).join('')}
      <p><b class="total"></b></p>
      <p class="error" role="alert" hidden></p>
      <div class="herramientas"><button type="submit" class="b p">Guardar los puntos</button>${guardados ? '<button type="button" class="b quitar">Dejar de usarlos</button>' : ''}</div>
    </form></div>`);
  caja.append(dentro);
  const f = $('form', dentro), lectura = $('.lectura', dentro), error = $('.error', f), elegir = $('input[type=file]', dentro), subir = $('button', dentro);
  const decir = t => { error.textContent = t; error.hidden = !t; };
  const sumar = () => { $('.total', f).textContent = `Total: ${nota(APARTADOS_NOTA.reduce((a, [k]) => a + (Number(f.elements[k].value) || 0), 0))} puntos (la nota se pasa a sobre 10)`; };
  f.oninput = sumar; sumar();

  async function leer(blob, nombre) {
    lectura.innerHTML = '<p class="suave">Leyendo…</p>';
    try {
      const r = await Rubrica.leer(blob, nombre);
      if (!r.leidas.length) throw new Error('No he encontrado ningún apartado con sus puntos. Escríbelos abajo mirando tu rúbrica.');
      for (const [k] of APARTADOS_NOTA) f.elements[k].value = r.puntos[k];
      sumar();
      const nombreDe = k => APARTADOS_NOTA.find(a => a[0] === k)[1];
      lectura.innerHTML = `<p><b>Revisa los números de abajo y pulsa «Guardar los puntos».</b> Esto he leído en «${esc(nombre)}»:</p>
        <ul class="md">${r.leidas.map(x => `<li>${esc(x.linea)} → <b>${esc(nombreDe(x.clave))}: ${esc(nota(x.n))}</b></li>`).join('')}</ul>
        ${r.aMano.length ? `<p><b>Esto no lo puedo comprobar solo y no entra en la nota automática:</b></p><ul class="md">${r.aMano.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
    } catch (e) { lectura.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
  }

  subir.onclick = () => elegir.click();
  elegir.onchange = async () => {
    const a = elegir.files[0];
    elegir.value = '';
    if (!a) return;
    subir.disabled = true;
    const problema = await guardarArchivoProyecto(p, 'rubrica', a);   // queda en «Recursos», como el resto
    subir.disabled = false;
    if (problema) { lectura.innerHTML = `<p class="error">${esc(problema)}</p>`; return; }
    await leer(a, a.name);
  };
  // Si ya la subió antes (en «Recursos»), se puede leer sin volver a subirla
  for (const x of archivos.filter(x => /\.(docx|xlsx|txt|md|csv)$/i.test(x.nombre)).slice(0, 3)) {
    const b = h(`<button type="button" class="b">Leer «${esc(x.nombre)}»</button>`);
    b.onclick = async () => {
      const { data, error: e } = await db.storage.from('proyectos').download(x.ruta_almacen);
      if (e) { lectura.innerHTML = '<p class="error">No se ha podido abrir ese archivo.</p>'; return; }
      await leer(data, x.nombre);
    };
    $('.herramientas', dentro).append(b);
  }

  async function guardar(valor, hecho) {
    decir('');
    const { error: e } = await db.from('proyectos').update({ rubrica_puntos: valor }).eq('id', p.id);
    if (e) return decir(textoError(e, 'No se han podido guardar. Inténtalo otra vez.'));
    await base(true);
    await pintar(true);
    avisar(hecho);
  }
  f.onsubmit = ev => {
    ev.preventDefault();
    const valor = Object.fromEntries(APARTADOS_NOTA.map(([k]) => [k, Number(f.elements[k].value) || 0]));
    if (!Object.values(valor).some(v => v > 0)) return decir('Pon puntos al menos en un apartado.');
    guardar(valor, 'Puntos guardados. Se usan en las próximas correcciones.');
  };
  const quitar = $('.quitar', f);
  if (quitar) quitar.onclick = () => guardar(null, 'Se vuelve al reparto general.');
  return caja;
}
