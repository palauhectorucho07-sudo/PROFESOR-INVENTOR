// Rodillo de cinta transportadora en 3D, dibujado con WebGL sin librerías.
// Expone window.Escena(lienzo) -> { dibujar(estado), proyectar(x, y, z) } o null si no hay WebGL.
'use strict';
window.Escena = function (lienzo) {
  const gl = lienzo.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return null;
  const TAU = Math.PI * 2;

  /* ---------- Geometría ---------- */
  const malla = () => ({ tri: [], lin: [] });
  // Pieza de revolución alrededor del eje Z a partir de su perfil [radio, z]
  function torno(m, perfil, o = {}) {
    const seg = o.seg || 80, dx = o.x || 0, dy = o.y || 0;
    for (let i = 0; i < perfil.length - 1; i++) {
      const [r0, z0] = perfil[i], [r1, z1] = perfil[i + 1];
      const l = Math.hypot(z1 - z0, r1 - r0) || 1, nr = (z1 - z0) / l, nz = -(r1 - r0) / l;
      for (let k = 0; k < seg; k++) {
        const a = k / seg * TAU, b = (k + 1) / seg * TAU;
        const na = o.plano ? (a + b) / 2 : a, nb = o.plano ? (a + b) / 2 : b;
        const v = (r, z, ang, n) => m.tri.push(dx + r * Math.cos(ang), dy + r * Math.sin(ang), z, nr * Math.cos(n), nr * Math.sin(n), nz);
        v(r0, z0, a, na); v(r1, z1, a, na); v(r1, z1, b, nb);
        v(r0, z0, a, na); v(r1, z1, b, nb); v(r0, z0, b, nb);
      }
    }
    // Aristas: un círculo en cada esquina del perfil
    for (const [r, z] of perfil) {
      if (r < .001) continue;
      for (let k = 0; k < seg; k++) {
        const a = k / seg * TAU, b = (k + 1) / seg * TAU;
        m.lin.push(dx + r * Math.cos(a), dy + r * Math.sin(a), z, dx + r * Math.cos(b), dy + r * Math.sin(b), z);
      }
    }
    return m;
  }
  function bola(m, cx, cy, cz, r) {
    const A = 10, B = 14;
    const p = (i, j) => { const t = i / A * Math.PI, f = j / B * TAU; const n = [Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)]; m.tri.push(cx + r * n[0], cy + r * n[1], cz + r * n[2], n[0], n[1], n[2]); };
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { p(i, j); p(i + 1, j); p(i + 1, j + 1); p(i, j); p(i + 1, j + 1); p(i, j + 1); }
  }

  const eje = torno(malla(), [[0, -2.1], [.12, -2.1], [.16, -2.06], [.16, -1.62], [.22, -1.58], [.22, 1.58], [.16, 1.62], [.16, 2.06], [.12, 2.1], [0, 2.1]], { seg: 56 });
  const tambor = torno(malla(), [[.62, -1.05], [.70, -1.05], [.74, -1.01], [.74, -.74], [.715, -.72], [.715, -.66], [.74, -.64], [.74, .64], [.715, .66], [.715, .72], [.74, .74], [.74, 1.01], [.70, 1.05], [.62, 1.05], [.62, -1.05]]);
  const tapa = torno(malla(), [[.22, .9], [.62, .9], [.62, .98], [.60, 1], [.38, 1], [.34, 1.04], [.34, 1.09], [.32, 1.11], [.22, 1.11], [.22, .9]]);
  const separador = torno(malla(), [[.22, 1.12], [.29, 1.12], [.31, 1.14], [.31, 1.21], [.29, 1.23], [.22, 1.23], [.22, 1.12]], { seg: 56 });
  const rodamiento = malla();
  torno(rodamiento, [[.43, 1.23], [.50, 1.23], [.52, 1.25], [.52, 1.41], [.50, 1.43], [.43, 1.43], [.43, 1.23]]);
  torno(rodamiento, [[.22, 1.23], [.28, 1.23], [.30, 1.25], [.30, 1.41], [.28, 1.43], [.22, 1.43], [.22, 1.23]], { seg: 56 });
  for (let k = 0; k < 9; k++) bola(rodamiento, .365 * Math.cos(k / 9 * TAU), .365 * Math.sin(k / 9 * TAU), 1.33, .07);

  const AGUJEROS = [0, 1, 2, 3].map(k => { const a = TAU / 8 + k * TAU / 4; return [.8 * Math.cos(a), .8 * Math.sin(a)]; });
  const soporte = torno(malla(), [[.52, 1.24], [.64, 1.24], [.66, 1.26], [.66, 1.36], [.94, 1.36], [.97, 1.39], [.97, 1.45], [.94, 1.48], [.62, 1.48], [.60, 1.50], [.54, 1.50], [.52, 1.48], [.52, 1.24]]);
  for (const [x, y] of AGUJEROS) torno(soporte, [[.07, 1.36], [.07, 1.48]], { x, y, seg: 28 });
  const tornillos = malla();
  for (const [x, y] of AGUJEROS) {
    torno(tornillos, [[0, 1.481], [.125, 1.481], [.125, 1.50], [0, 1.50]], { x, y, seg: 28 });
    torno(tornillos, [[.108, 1.50], [.108, 1.575], [.092, 1.59], [.05, 1.59], [.05, 1.55], [0, 1.55]], { x, y, seg: 6, plano: true });
    torno(tornillos, [[.062, 1.24], [.062, 1.481]], { x, y, seg: 20 });
  }

  const buffer = datos => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(datos), gl.STATIC_DRAW); return { b, n: datos.length }; };
  const subir = m => ({ tri: buffer(m.tri), lin: buffer(m.lin) });
  const M = { eje: subir(eje), tambor: subir(tambor), tapa: subir(tapa), separador: subir(separador), rodamiento: subir(rodamiento), soporte: subir(soporte), tornillos: subir(tornillos) };
  // línea de eje para la vista explosionada
  const centro = []; for (let z = -4.2; z < 4.2; z += .3) centro.push(0, 0, z, 0, 0, z + .18);
  const lineaEje = buffer(centro);

  // pieza: malla, lado (espejo en Z), separación al explosionar, color, metal, rugosidad
  const PIEZAS = [
    { id: 'eje', m: M.eje, lado: 1, sep: 0, color: [.78, .80, .84], metal: 1, rug: .22 },
    { id: 'tambor', m: M.tambor, lado: 1, sep: 0, color: [.30, .31, .35], metal: .9, rug: .34 }
  ];
  for (const lado of [1, -1]) PIEZAS.push(
    { id: 'tapa', m: M.tapa, lado, sep: .35, color: [.62, .64, .68], metal: 1, rug: .32 },
    { id: 'separador', m: M.separador, lado, sep: .65, color: [.95, .70, .34], metal: 1, rug: .25 },
    { id: 'rodamiento', m: M.rodamiento, lado, sep: 1.0, color: [.90, .92, .95], metal: 1, rug: .12 },
    { id: 'soporte', m: M.soporte, lado, sep: 1.45, color: [.85, .17, .012], metal: .55, rug: .38, agujeros: true },
    { id: 'tornillos', m: M.tornillos, lado, sep: 2.0, color: [.20, .20, .23], metal: .9, rug: .24 }
  );

  /* ---------- Programas ---------- */
  function programa(vs, fs) {
    const p = gl.createProgram();
    for (const [tipo, texto] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nombre = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nombre] = gl.getUniformLocation(p, nombre); }
    return { p, u };
  }

  const solido = programa(`
    attribute vec3 pos, nor;
    uniform mat4 pm, mv; uniform mat3 mn; uniform vec2 mover;
    varying vec3 vN, vP, vL, vNL;
    void main(){
      vec4 v = mv * vec4(pos, 1.);
      vP = v.xyz; vN = mn * nor; vL = pos; vNL = nor;
      gl_Position = pm * v; gl_Position.xy += mover * gl_Position.w;
    }`, `
    precision highp float;
    uniform vec3 color, acento, marca; uniform float metal, rug, resalte, apagado, plano, agujeros;
    uniform vec2 hueco[4];
    varying vec3 vN, vP, vL, vNL;
    float franja(float x, float c, float w, float s){ return smoothstep(w + s, max(w - s, 0.), abs(x - c)); }
    vec3 estudio(vec3 d, float r){
      float s = mix(.03, .45, r);
      vec3 c = mix(vec3(.015, .015, .02), vec3(.13, .13, .15), smoothstep(-.7, .9, d.y));
      c += vec3(2.4) * smoothstep(.72 - s, .72 + s, d.y);
      c += vec3(1.7, 1.8, 2.0) * franja(d.x, -.72, .13, s) * franja(d.y, .1, .6, s);
      c += vec3(.9) * franja(d.x, .12, .07, s) * franja(d.y, .25, .45, s) * step(0., d.z);
      c += acento * 2.4 * franja(d.x, .85, .16, s);
      c += acento * .7 * smoothstep(.55, 1., -d.y);
      return c;
    }
    void main(){
      if (agujeros > .5 && abs(vNL.z) > .9) for (int i = 0; i < 4; i++) if (distance(vL.xy, hueco[i]) < .07) discard;
      vec3 V = normalize(-vP), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N;
      float nv = clamp(dot(N, V), 0., 1.);
      vec3 L = normalize(vec3(-.45, .75, .5)), L2 = normalize(vec3(.8, -.1, .35));
      float dif = max(dot(N, L), 0.), dif2 = max(dot(N, L2), 0.);
      vec3 R = reflect(-V, N);
      vec3 f0 = mix(vec3(.04), color, metal);
      vec3 F = f0 + (max(vec3(1. - rug), f0) - f0) * pow(1. - nv, 5.);
      float estria = 1. + .05 * sin((abs(vNL.z) > .9 ? length(vL.xy) : vL.z) * 260.);
      vec3 c = F * estudio(R, rug) * estria;
      c += color * (1. - metal) * (.12 + 1.1 * dif) + color * metal * (.10 * dif + .04);
      c += vec3(pow(max(dot(reflect(-L, N), V), 0.), mix(140., 14., rug))) * .7;
      c += acento * (pow(1. - nv, 3.) * .55 + dif2 * .10);
      c *= 1. - apagado * .8;
      c = mix(c, pow(marca, vec3(2.2)) * (.22 + .6 * dif + .25 * nv) + vec3(pow(1. - nv, 3.)) * .25, resalte);
      c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
      c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
      vec3 bp = acento * (.035 + .45 * pow(1. - nv, 2.));
      c = mix(c, bp, plano);
      gl_FragColor = vec4(c, 1.);
    }`);

  const lineas = programa(`
    attribute vec3 pos; uniform mat4 pm, mv; uniform vec2 mover;
    void main(){ gl_Position = pm * mv * vec4(pos, 1.); gl_Position.xy += mover * gl_Position.w; }`, `
    precision mediump float; uniform vec4 tinta;
    void main(){ gl_FragColor = vec4(tinta.rgb * tinta.a, tinta.a); }`);
  if (!solido || !lineas) return null;

  /* ---------- Matrices (por columnas) ---------- */
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) o[c * 4 + f] = a[f] * b[c * 4] + a[4 + f] * b[c * 4 + 1] + a[8 + f] * b[c * 4 + 2] + a[12 + f] * b[c * 4 + 3]; return o; };
  const trasladar = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const escalar = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
  const girarX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
  const girarY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
  const girarZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };

  let pm, vista, mover = [0, 0], ancho = 1, alto = 1;

  function atributos(prog, buf, paso) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.b);
    const pos = gl.getAttribLocation(prog.p, 'pos');
    gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, paso * 4, 0);
    const nor = gl.getAttribLocation(prog.p, 'nor');
    if (nor >= 0) { gl.enableVertexAttribArray(nor); gl.vertexAttribPointer(nor, 3, gl.FLOAT, false, paso * 4, 12); }
  }

  /* estado: x, y (desplazamiento en pantalla), s, cabeceo, guinada, balanceo, giro, sep (explosión),
     plano (modo plano), acento [r,g,b], resalte {id: color}, enfoque, falta (id y lado) */
  function dibujar(e) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ancho = lienzo.clientWidth; alto = lienzo.clientHeight;
    const w = Math.round(ancho * dpr), h = Math.round(alto * dpr);
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

    const asp = ancho / alto, f = 1 / Math.tan(15 * Math.PI / 180), cerca = 1, lejos = 40;
    pm = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (lejos + cerca) / (cerca - lejos), -1, 0, 0, 2 * lejos * cerca / (cerca - lejos), 0];
    const s = e.s * Math.min(1, asp * 1.25);
    vista = [trasladar(0, 0, -12), escalar(s, s, s), girarX(e.cabeceo), girarZ(e.balanceo), girarY(e.guinada), girarZ(e.giro)].reduce(mul);
    mover = [e.x, e.y];

    const enfocado = Object.keys(e.resalte || {}).length > 0;
    for (const p of PIEZAS) {
      const z = p.lado * p.sep * e.sep;
      const mv = [vista, trasladar(0, 0, z), escalar(1, 1, p.lado)].reduce(mul);
      const largo = Math.hypot(mv[0], mv[1], mv[2]) || 1;
      const mn = [mv[0], mv[1], mv[2], mv[4], mv[5], mv[6], mv[8], mv[9], mv[10]].map(v => v / largo);
      const falta = e.falta && e.falta.id === p.id && e.falta.lado === p.lado && e.falta.fuerza > .5;
      const marca = e.resalte && e.resalte[p.id];

      if (!falta) {
        gl.useProgram(solido.p); gl.disable(gl.BLEND);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
        atributos(solido, p.m.tri, 6);
        const u = solido.u;
        gl.uniformMatrix4fv(u.pm, false, pm); gl.uniformMatrix4fv(u.mv, false, mv); gl.uniformMatrix3fv(u.mn, false, mn); gl.uniform2fv(u.mover, mover);
        gl.uniform3fv(u.color, p.color); gl.uniform3fv(u.acento, e.acento); gl.uniform3fv(u.marca, marca || [0, 0, 0]);
        gl.uniform1f(u.metal, p.metal); gl.uniform1f(u.rug, p.rug); gl.uniform1f(u.plano, e.plano);
        gl.uniform1f(u.resalte, marca ? e.enfoque : 0);
        gl.uniform1f(u.apagado, enfocado && !marca ? e.enfoque : 0);
        gl.uniform1f(u.agujeros, p.agujeros ? 1 : 0);
        gl.uniform2fv(u.hueco, AGUJEROS.flat());
        gl.drawArrays(gl.TRIANGLES, 0, p.m.tri.n / 6);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      const tinta = falta ? [1, .30, .24, .75] : [...e.acento, e.plano * .95];
      if (tinta[3] > .02) {
        gl.useProgram(lineas.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        atributos(lineas, p.m.lin, 3);
        gl.uniformMatrix4fv(lineas.u.pm, false, pm); gl.uniformMatrix4fv(lineas.u.mv, false, mv); gl.uniform2fv(lineas.u.mover, mover);
        gl.uniform4fv(lineas.u.tinta, tinta);
        gl.drawArrays(gl.LINES, 0, p.m.lin.n / 3);
      }
    }
    if (e.sep > .05) {
      gl.useProgram(lineas.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      atributos(lineas, lineaEje, 3);
      gl.uniformMatrix4fv(lineas.u.pm, false, pm); gl.uniformMatrix4fv(lineas.u.mv, false, vista); gl.uniform2fv(lineas.u.mover, mover);
      gl.uniform4fv(lineas.u.tinta, [...e.acento, .45 * Math.min(1, e.sep)]);
      gl.drawArrays(gl.LINES, 0, lineaEje.n / 3);
    }
  }

  // Punto del modelo -> píxeles CSS, para colocar las etiquetas
  function proyectar(x, y, z) {
    const t = mul(pm, vista);
    const cx = t[0] * x + t[4] * y + t[8] * z + t[12], cy = t[1] * x + t[5] * y + t[9] * z + t[13], cw = t[3] * x + t[7] * y + t[11] * z + t[15];
    return [(cx / cw + mover[0] + 1) / 2 * ancho, (1 - (cy / cw + mover[1])) / 2 * alto];
  }

  return { dibujar, proyectar };
};
