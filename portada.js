// Portada: mueve la pieza 3D según la escena, cambia el texto de al lado y gestiona el inicio de sesión.
'use strict';
(() => {
  const $ = (s, e = document) => e.querySelector(s);
  const $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const raiz = document.documentElement;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const escenas = $$('.escena');
  const lienzo = $('#pieza');
  const motor = window.Escena ? window.Escena(lienzo) : null;
  if (!motor) raiz.classList.add('sin3d');
  raiz.classList.add('lista');

  /* ---------- Cómo se coloca la pieza en cada escena ---------- */
  // x, y: posición en pantalla (-1..1) · s: tamaño · c: cabeceo · g: guiñada · b: balanceo
  // sep: despiece · plano: modo plano · ver: opacidad · palabra: letras gigantes
  const base = { x: 0, y: 0, s: 1, c: .34, g: .95, b: 0, sep: 0, plano: 0, ver: 1, palabra: 1, falta: 0, enfoque: 0 };
  // Una sola luz neutra para toda la portada: el color se guarda para los fallos
  const LUZ = [.70, .72, .78];
  // el texto va siempre a la izquierda y la pieza siempre a la derecha
  const CLAVES = {
    inicio:   { x: .46, y: -.02, s: 1.16, c: .36, g: .92, b: -.18 },
    subir:    { x: .50, y: -.02, s: .55, c: .42, g: .80, b: -.08, sep: 1.2 },
    plano:    { x: .48, s: 1.05, c: .36, g: 1.25, b: -.06, plano: 1 },
    despiece: { x: .50, y: -.04, s: .55, c: .34, g: 1.02, b: -.05, sep: 1, falta: 1 },
    normas:   { x: .48, y: -.04, s: .57, c: .34, g: 1.10, b: -.05, sep: 1, enfoque: 1 },
    fallos:   { x: .48, s: 1.05, c: .30, g: .72, b: -.10, sep: .22, enfoque: 1 },
    nota:     { x: .46, s: 1.05, c: .30, g: 2.35, b: .14 },
    pdf:      { x: .50, y: -.1, s: .50, c: .30, g: .50, b: .30, ver: 0 },
    entrar:   { x: .30, y: .3, s: .5, c: .22, g: 1.45, sep: .8, ver: 0, palabra: 0 }
  };
  // solo en pantallas estrechas (móvil) la pieza va arriba y el texto debajo
  const movil = matchMedia('(max-width: 700px), (max-width: 980px) and (orientation: portrait)');
  function clave(nombre) {
    const k = { ...base, ...CLAVES[nombre] };
    if (movil.matches) { k.x = 0; k.y = .46; k.s *= ['despiece', 'normas', 'subir'].includes(nombre) ? .8 : .72; }
    // en ventanas poco anchas se encoge para no pisar el texto
    else k.s *= Math.min(1, Math.max(.7, innerWidth / innerHeight / 1.7));
    return k;
  }
  raiz.style.setProperty('--acento', `rgb(${LUZ.map(v => Math.round(v * 255)).join(' ')})`);
  raiz.style.setProperty('--acento-suave', `rgb(${LUZ.map(v => Math.round(v * 255)).join(' ')} / .2)`);

  /* ---------- Fallos: se eligen con los tres botones ---------- */
  const FALLOS = {
    grave: { color: [.90, .28, .30], pieza: 'soporte', archivo: 'Soporte.ipt', texto: 'Los agujeros están a 45 mm y el plano pide 40.', plano: 40, alumno: 45, unidad: 'mm', arreglo: 'Editar el boceto de los agujeros y poner la cota a 40 mm.' },
    medio: { color: [.94, .54, .14], pieza: 'eje', archivo: 'Eje.ipt', texto: 'El eje mide Ø 30 y el plano pide Ø 32.', plano: 32, alumno: 30, unidad: 'mm', arreglo: 'Cambiar la cota del diámetro en el boceto a 32 mm.' },
    leve: { color: [.89, .69, .03], pieza: 'tambor', archivo: 'Tambor.ipt', texto: 'Falta poner el material en las iProperties.', arreglo: 'iProperties → Físicas → Material: Acero.' }
  };
  // en las normalizadas se iluminan los tornillos, en naranja
  const MARCA_NORMAS = { pieza: 'tornillos', color: [.94, .54, .14] };
  let fallo = 'grave';
  const tarjeta = $('#tarjeta');
  function pintarFallo() {
    const f = FALLOS[fallo];
    $('#fallo-pieza').textContent = f.archivo;
    $('#fallo-texto').textContent = f.texto;
    $('#fallo-arreglo').textContent = f.arreglo;
    tarjeta.dataset.g = fallo;
    $$('.fichas-fallo button').forEach(o => o.setAttribute('aria-pressed', o.dataset.g === fallo));
    const barras = $('#fallo-barras');
    barras.hidden = f.plano == null;
    if (f.plano != null) {
      const tope = Math.max(f.plano, f.alumno) * 1.12;
      const [p, a] = $$('i', barras);
      p.style.setProperty('--w', `${f.plano / tope * 100}%`);
      a.style.setProperty('--w', `${f.alumno / tope * 100}%`);
      $('#fallo-plano').textContent = `${f.plano} ${f.unidad}`;
      $('#fallo-alumno').textContent = `${f.alumno} ${f.unidad}`;
    }
  }
  function elegir(g) {
    fallo = g;
    pintarFallo();
    tarjeta.classList.remove('cambia'); void tarjeta.offsetWidth; tarjeta.classList.add('cambia');
    pedir();
  }
  $$('.fichas-fallo button').forEach(b => b.addEventListener('click', () => elegir(b.dataset.g)));
  pintarFallo();

  /* ---------- Girar la pieza arrastrando con el ratón ---------- */
  const giroMano = { g: 0, c: 0 };
  if (motor) {
    raiz.classList.add('arrastrable');
    let desde = null;
    addEventListener('pointerdown', ev => {
      if (ev.pointerType !== 'mouse' || ev.button !== 0 || movil.matches) return;
      if (ev.target.closest('a, button, input, label, header, nav, .panel, .maqueta, #empezar, footer')) return;
      desde = { x: ev.clientX, y: ev.clientY, g: giroMano.g, c: giroMano.c };
      raiz.classList.add('arrastrando');
      ev.preventDefault();
    });
    addEventListener('pointermove', ev => {
      if (!desde) return;
      giroMano.g = desde.g + (ev.clientX - desde.x) * .008;
      giroMano.c = Math.max(-.7, Math.min(.7, desde.c + (ev.clientY - desde.y) * .006));
      pedir();
    });
    const soltar = () => { desde = null; raiz.classList.remove('arrastrando'); };
    addEventListener('pointerup', soltar);
    addEventListener('pointercancel', soltar);
  }

  /* ---------- Un giro de rueda = una diapositiva ---------- */
  let ultimaRueda = 0, salto = 0, suma = 0;
  addEventListener('wheel', ev => {
    if (ev.ctrlKey || !ev.deltaY) return;
    const ahora = performance.now(), seguido = ahora - ultimaRueda < 180;
    ultimaRueda = ahora;
    const final = escenas[escenas.length - 1].offsetTop;
    const abajo = ev.deltaY > 0;
    // en la última pantalla (entrar) se desplaza normal
    if (abajo ? scrollY >= final - 2 : scrollY > final + 2) return;
    ev.preventDefault();
    // mientras dura el cambio (o la inercia del panel táctil) no se salta otra
    if (ahora - salto < 650 || (seguido && ahora - salto < 1400)) return;
    if (!seguido) suma = 0;
    suma += ev.deltaY * (ev.deltaMode === 1 ? 40 : 1);
    if (Math.abs(suma) < 20) return;
    suma = 0;
    salto = ahora;
    let i = 0;
    while (i < escenas.length - 1 && escenas[i + 1].offsetTop <= scrollY + innerHeight / 2) i++;
    const destino = Math.min(escenas.length - 1, Math.max(0, i + (abajo ? 1 : -1)));
    scrollTo({ top: escenas[destino].offsetTop, behavior: quieto.matches ? 'auto' : 'smooth' });
  }, { passive: false });

  /* ---------- Avance según el scroll ---------- */
  function posicion() {
    const y = scrollY;
    let i = 0;
    while (i < escenas.length - 1 && escenas[i + 1].offsetTop <= y + 1) i++;
    const a = escenas[i], b = escenas[i + 1];
    let f = b ? (y - a.offsetTop) / (b.offsetTop - a.offsetTop) : 0;
    f = Math.min(1, Math.max(0, f));
    return [i, f * f * (3 - 2 * f)];
  }
  const mezcla = (a, b, f) => a + (b - a) * f;
  function objetivo() {
    const [i, f] = posicion();
    const na = escenas[i].dataset.pieza, nb = (escenas[i + 1] || escenas[i]).dataset.pieza;
    const a = clave(na), b = clave(nb), o = {};
    for (const k in base) o[k] = mezcla(a[k], b[k], f);
    o.activa = f < .5 ? na : nb;
    // una vuelta entera en cada cambio de paso
    o.vuelta = quieto.matches ? 0 : (i + f) * Math.PI * 2;
    o.avance = i + f;
    return o;
  }

  /* ---------- Guía de pasos, texto de al lado y palabra gigante ---------- */
  const PASOS = {};
  escenas.forEach(e => { if (e.dataset.paso) PASOS[e.dataset.pieza] = Number(e.dataset.paso); });
  const guia = $('.guia'), enlacesGuia = $$('a', guia);
  const palabra = $('#palabra'), barra = $('#avance'), barrido = $('#barrido');
  let escenaActiva = '';
  function activar(nombre) {
    if (nombre === escenaActiva) return;
    escenaActiva = nombre;
    for (const e of escenas) {
      const on = e.dataset.pieza === nombre;
      $$('.panel, .maqueta', e).forEach(p => p.classList.toggle('on', on));
      if (on) {
        palabra.textContent = e.dataset.palabra;
        palabra.style.setProperty('--letras', Math.max(3, e.dataset.palabra.length));
        palabra.classList.remove('entra'); void palabra.offsetWidth; palabra.classList.add('entra');
        $$('[data-cuenta]', e).forEach(contar);
      }
    }
    barrido.classList.toggle('on', nombre === 'plano');
    const n = PASOS[nombre] || 0;
    guia.classList.toggle('ver', n > 0);
    enlacesGuia.forEach(a => {
      const k = Number(a.dataset.paso);
      a.classList.toggle('activo', k === n);
      a.classList.toggle('hecho', k < n);
      if (k === n) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
  }

  /* ---------- Los números cuentan hasta su valor ---------- */
  function contar(el) {
    const fin = Number(el.dataset.cuenta), dec = Number(el.dataset.decimales || 0);
    const escribir = v => { el.textContent = v.toFixed(dec).replace('.', ','); };
    if (quieto.matches) return escribir(fin);
    let t0;
    const paso = t => { t0 ??= t; const k = Math.min(1, Math.max(0, (t - t0 - 300) / 1300)); escribir(fin * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); };
    escribir(0);
    requestAnimationFrame(paso);
  }

  /* ---------- Polvo de luz que flota ---------- */
  const polvo = $('#polvo'), cp = polvo.getContext('2d');
  const motas = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: .25 + Math.random() * .75, f: Math.random() * 7 }));
  function pintarPolvo(t, color, avance) {
    const w = innerWidth, h = innerHeight;
    if (polvo.width !== w || polvo.height !== h) { polvo.width = w; polvo.height = h; }
    cp.clearRect(0, 0, w, h);
    const [r, g, b] = color.map(v => Math.round(v * 255));
    for (const m of motas) {
      const x = ((m.x * w + Math.sin(t / 3000 + m.f) * 30 * m.z) % w + w) % w;
      const y = ((m.y * h - t * .012 * m.z - avance * 160 * m.z) % h + h) % h;
      cp.fillStyle = `rgba(${r},${g},${b},${.55 * m.z})`;
      cp.beginPath(); cp.arc(x, y, 2.2 * m.z, 0, 7); cp.fill();
    }
  }

  /* ---------- Bucle ---------- */
  let actual = null, giro = 0, antes = 0, reloj = 0, pausado = quieto.matches, pedido = false;
  const botonPausa = $('#pausa');
  const pintarPausa = () => { botonPausa.textContent = pausado ? 'Mover' : 'Pausar'; botonPausa.setAttribute('aria-pressed', pausado); };
  botonPausa.addEventListener('click', () => { pausado = !pausado; pintarPausa(); pedir(); });
  pintarPausa();

  const etiquetas = $$('.etiqueta');

  function cuadro(ahora) {
    pedido = false;
    const dt = antes ? Math.min(.05, (ahora - antes) / 1000) : .016;
    antes = ahora;
    const o = objetivo();
    const k = quieto.matches ? 1 : 1 - Math.exp(-dt * 6);
    // la primera vez la pieza entra volando y dando vueltas
    if (!actual) actual = quieto.matches ? { ...o } : { ...o, x: o.x + 1.4, s: .15, vuelta: o.vuelta - 7, sep: 2 };
    for (const n in base) actual[n] += (o[n] - actual[n]) * k;
    actual.vuelta += (o.vuelta - actual.vuelta) * k;
    actual.avance = o.avance;
    if (!pausado) { giro += dt * .5; reloj += dt * 1000; }

    raiz.style.setProperty('--px', `${(actual.x + 1) * 50}%`);
    raiz.style.setProperty('--py', `${(1 - actual.y) * 50}%`);
    palabra.style.opacity = actual.palabra;
    palabra.style.setProperty('--dx', `${Math.round((.5 - (o.avance % 1)) * 60)}px`);
    lienzo.style.opacity = actual.ver;
    barra.style.transform = `scaleX(${scrollY / Math.max(1, raiz.scrollHeight - innerHeight)})`;
    activar(o.activa);
    pintarPolvo(reloj, LUZ, actual.avance);

    if (motor) {
      const m = o.activa === 'normas' ? MARCA_NORMAS : FALLOS[fallo];
      const resalte = actual.enfoque > .02 ? { [m.pieza]: m.color } : {};
      const flota = pausado ? 0 : Math.sin(reloj / 1100);
      motor.dibujar({
        x: actual.x, y: actual.y + flota * .025, s: actual.s, cabeceo: actual.c + giroMano.c, guinada: actual.g + actual.vuelta + giroMano.g + (pausado ? 0 : Math.sin(reloj / 2100) * .18),
        balanceo: actual.b + flota * .03, giro, sep: actual.sep, plano: actual.plano, acento: LUZ, resalte, enfoque: actual.enfoque,
        falta: { id: 'rodamiento', lado: 1, fuerza: actual.falta }
      });
      colocarEtiquetas(o.activa, Math.abs(o.vuelta - actual.vuelta) < .4);
    }
    const lejos = Object.keys(base).some(n => Math.abs(o[n] - actual[n]) > .002) || Math.abs(o.vuelta - actual.vuelta) > .002;
    const terminado = scrollY >= escenas[escenas.length - 1].offsetTop - 2;
    if (!document.hidden && ((!pausado && !terminado) || lejos)) pedir(); else antes = 0;
  }
  function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(cuadro); } }

  // Las etiquetas siguen a un punto de la pieza
  function colocarEtiquetas(activa, quietas) {
    for (const e of etiquetas) {
      const visible = quietas && e.dataset.escena === activa && !movil.matches;
      e.classList.toggle('ver', visible);
      if (!visible) continue;
      let [x, y, z] = e.dataset.punto.split(',').map(Number);
      // el punto gira con la pieza solo a lo largo del eje
      if (x || y) { const co = Math.cos(giro), si = Math.sin(giro); if (e.dataset.fijo === undefined) [x, y] = [x * co - y * si, x * si + y * co]; }
      const [px, py] = motor.proyectar(x, y, z);
      e.classList.toggle('izq', px > innerWidth - 240);
      e.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    }
  }

  addEventListener('scroll', pedir, { passive: true });
  addEventListener('resize', pedir);
  document.addEventListener('visibilitychange', () => { antes = 0; pedir(); });
  pedir();

  /* ---------- Inicio de sesión (la misma cuenta que la app) ---------- */
  // La clave pública se puede publicar: sin iniciar sesión no da acceso a ningún dato.
  let cliente;
  const db = () => cliente || (window.supabase && (cliente = window.supabase.createClient('https://hwiangomjuglmblqvyta.supabase.co', 'sb_publishable_Ie9FH2eHW5ntcWeEfUX7HQ_kdH9j0Kb')));
  const formulario = $('#f-entrar'), error = $('#e-entrar'), boton = $('button[type=submit]', formulario);
  boton.disabled = false;

  function yaDentro(correo) {
    formulario.hidden = true;
    $('#dentro').hidden = false;
    $('#quien').textContent = correo;
    $$('[data-sesion]').forEach(a => { a.textContent = 'Abrir la app'; a.href = 'app/'; });
  }
  if (db()) db().auth.getSession().then(({ data }) => { if (data.session) yaDentro(data.session.user.email); });

  formulario.addEventListener('submit', async ev => {
    ev.preventDefault();
    error.textContent = '';
    if (!db()) { error.textContent = 'No se ha podido conectar. Abre la app con el enlace de abajo.'; return; }
    boton.disabled = true; boton.textContent = 'Entrando…';
    let respuesta;
    try { respuesta = await db().auth.signInWithPassword({ email: formulario.correo.value.trim(), password: formulario.clave.value }); }
    catch (e) { respuesta = { error: e }; }
    formulario.clave.value = '';
    if (respuesta.error) {
      boton.disabled = false; boton.textContent = 'Entrar';
      error.textContent = respuesta.error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : 'No se ha podido entrar. Revisa la conexión y vuelve a probar.';
      return;
    }
    location.href = 'app/';
  });
})();
