// Portada: mueve la pieza 3D según la escena que se ve y gestiona el inicio de sesión.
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
  const base = { x: 0, y: 0, s: 1, c: .34, g: .95, b: 0, sep: 0, plano: 0, ver: 1, palabra: 0, falta: 0, enfoque: 0 };
  const CLAVES = {
    inicio:   { x: .42, y: -.04, s: 1.12, c: .36, g: .92, b: -.16, palabra: 1, color: [1, .42, .10] },
    entrega:  { x: -.44, s: 1.05, c: .16, g: 1.5, b: .10, color: [.62, .58, 1] },
    plano:    { x: .40, s: 1.12, c: .36, g: 1.25, b: -.06, plano: 1, color: [.22, .76, 1] },
    despiece: { x: .12, y: -.30, s: .92, c: .34, g: 1.22, b: -.05, sep: 1, falta: 1, color: [.80, .84, .95] },
    fallos:   { x: .42, s: 1.12, c: .30, g: .72, b: -.10, sep: .22, enfoque: 1, color: [1, .30, .24] },
    nota:     { x: -.45, s: 1.0, c: .30, g: 2.35, b: .14, color: [.22, .88, .55] },
    aprende:  { x: .45, s: .90, c: -.26, g: .62, b: .20, sep: .35, color: [1, .70, .14] },
    copias:   { x: -.45, s: .92, c: .42, g: -.72, b: -.12, color: [.55, .72, 1] },
    app:      { x: .62, y: -.2, s: .72, c: .30, g: .50, b: .30, ver: .32, color: [1, .42, .10] },
    nube:     { x: -.50, s: .82, c: .55, g: 1.9, b: -.40, color: [.62, .58, 1] },
    instalar: { x: 0, y: .30, s: .62, c: .22, g: 1.45, sep: .8, ver: .22, color: [.22, .76, 1] },
    entrar:   { x: -.44, y: -.04, s: 1.08, c: .36, g: .95, b: -.16, palabra: .8, color: [1, .42, .10] }
  };
  // en móvil la pieza va arriba y el texto debajo
  const movil = matchMedia('(max-width: 860px)');
  const DENSAS = ['app', 'instalar', 'entrar', 'nota', 'fallos'];
  function clave(nombre) {
    const k = { ...base, ...CLAVES[nombre] };
    if (movil.matches) { k.x = 0; k.y = .46; k.s *= nombre === 'despiece' ? .66 : .78; if (DENSAS.includes(nombre)) k.ver = Math.min(k.ver, .35); }
    return k;
  }

  /* ---------- Fallos: tres botones, como las correas del vídeo ---------- */
  const FALLOS = {
    grave: { color: [1, .20, .15], pieza: 'soporte', texto: 'Un agujero fuera de sitio: el plano pide 40 mm y está a 45.' },
    medio: { color: [1, .55, .06], pieza: 'tambor', texto: 'Falta el material en las iProperties de la pieza.' },
    leve: { color: [.98, .80, .12], pieza: 'eje', texto: 'Un boceto que no está restringido del todo.' }
  };
  let fallo = 'grave';
  $$('.gravedad button').forEach(b => b.addEventListener('click', () => {
    fallo = b.dataset.g;
    $$('.gravedad button').forEach(o => o.setAttribute('aria-pressed', o === b));
    $('#fallo-texto').textContent = FALLOS[fallo].texto;
    $('#fallos').dataset.g = fallo;
    pedir();
  }));

  /* ---------- Avance según el scroll ---------- */
  function posicion() {
    const y = scrollY;
    let i = 0;
    while (i < escenas.length - 1 && escenas[i + 1].offsetTop <= y + 1) i++;
    const a = escenas[i], b = escenas[i + 1];
    let f = b ? (y - a.offsetTop) / (b.offsetTop - a.offsetTop) : 0;
    f = Math.min(1, Math.max(0, (f - .12) / .76));
    return [i, f * f * (3 - 2 * f)];
  }
  const mezcla = (a, b, f) => a + (b - a) * f;
  function objetivo() {
    const [i, f] = posicion();
    const na = escenas[i].dataset.pieza, nb = (escenas[i + 1] || escenas[i]).dataset.pieza;
    const a = clave(na), b = clave(nb), o = {};
    for (const k in base) o[k] = mezcla(a[k], b[k], f);
    const color = n => n === 'fallos' ? FALLOS[fallo].color : CLAVES[n].color;
    o.color = color(na).map((v, j) => mezcla(v, color(nb)[j], f));
    o.activa = f < .5 ? na : nb;
    return o;
  }

  /* ---------- Bucle ---------- */
  let actual = null, giro = 0, antes = 0, pausado = quieto.matches, pedido = false;
  const botonPausa = $('#pausa');
  const pintarPausa = () => { botonPausa.textContent = pausado ? 'Mover' : 'Pausar'; botonPausa.setAttribute('aria-pressed', pausado); };
  botonPausa.addEventListener('click', () => { pausado = !pausado; pintarPausa(); pedir(); });
  pintarPausa();

  const etiquetas = $$('.etiqueta');
  const palabra = $('#palabra'), barra = $('#avance');

  function cuadro(ahora) {
    pedido = false;
    const dt = antes ? Math.min(.05, (ahora - antes) / 1000) : .016;
    antes = ahora;
    const o = objetivo();
    const k = quieto.matches || !actual ? 1 : 1 - Math.exp(-dt * 7);
    if (!actual) actual = { ...o, color: [...o.color] };
    for (const n in base) actual[n] += (o[n] - actual[n]) * k;
    actual.color = actual.color.map((v, j) => v + (o.color[j] - v) * k);
    if (!pausado) giro += dt * .22;

    const c = actual.color;
    raiz.style.setProperty('--acento', `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`);
    raiz.style.setProperty('--px', `${(actual.x + 1) * 50}%`);
    raiz.style.setProperty('--py', `${(1 - actual.y) * 50}%`);
    palabra.style.opacity = actual.palabra;
    lienzo.style.opacity = actual.ver;
    barra.style.transform = `scaleX(${scrollY / Math.max(1, raiz.scrollHeight - innerHeight)})`;

    if (motor) {
      const resalte = actual.enfoque > .02 ? { [FALLOS[fallo].pieza]: FALLOS[fallo].color } : {};
      motor.dibujar({
        x: actual.x, y: actual.y, s: actual.s, cabeceo: actual.c, guinada: actual.g + (pausado ? 0 : Math.sin(ahora / 2600) * .07),
        balanceo: actual.b, giro, sep: actual.sep, plano: actual.plano, acento: c, resalte, enfoque: actual.enfoque,
        falta: { id: 'rodamiento', lado: 1, fuerza: actual.falta }
      });
      colocarEtiquetas(o.activa);
    }
    const lejos = Object.keys(base).some(n => Math.abs(o[n] - actual[n]) > .002);
    if (!document.hidden && (!pausado || lejos)) pedir(); else antes = 0;
  }
  function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(cuadro); } }

  // Las etiquetas siguen a un punto de la pieza
  function colocarEtiquetas(activa) {
    for (const e of etiquetas) {
      const visible = e.dataset.escena === activa && !movil.matches && innerWidth > 1000;
      e.classList.toggle('ver', visible);
      if (!visible) continue;
      let [x, y, z] = e.dataset.punto.split(',').map(Number);
      // el punto gira con la pieza solo a lo largo del eje
      if (x || y) { const co = Math.cos(giro), si = Math.sin(giro); if (e.dataset.fijo === undefined) [x, y] = [x * co - y * si, x * si + y * co]; }
      const [px, py] = motor.proyectar(x, y, z);
      e.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    }
  }

  addEventListener('scroll', pedir, { passive: true });
  addEventListener('resize', pedir);
  document.addEventListener('visibilitychange', () => { antes = 0; pedir(); });

  /* ---------- El texto aparece al llegar ---------- */
  function contar(el) {
    const fin = Number(el.dataset.cuenta), dec = Number(el.dataset.decimales || 0);
    const escribir = v => { el.textContent = v.toFixed(dec).replace('.', ','); };
    if (quieto.matches) return escribir(fin);
    let t0;
    const paso = t => { t0 ??= t; const k = Math.min(1, (t - t0) / 1100); escribir(fin * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }
  const mirar = new IntersectionObserver(lista => {
    for (const e of lista) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('vista');
      $$('[data-cuenta]', e.target).forEach(contar);
      mirar.unobserve(e.target);
    }
  }, { threshold: .3 });
  escenas.forEach(s => mirar.observe(s));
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
