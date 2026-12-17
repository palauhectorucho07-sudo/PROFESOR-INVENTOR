// Utilidades, iconos y datos comunes de la web. Todo se lee de Supabase con la sesión del profesor (RLS).
// La clave pública se puede publicar: sin iniciar sesión no da acceso a ningún dato. Nunca pongas aquí la clave service_role.
'use strict';
const db = window.supabase.createClient('https://hwiangomjuglmblqvyta.supabase.co', 'sb_publishable_Ie9FH2eHW5ntcWeEfUX7HQ_kdH9j0Kb');

const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fecha = f => f ? new Date(f).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const hora = f => f ? new Date(f).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
// "Hoy, 20:17" · "Ayer" · "12/05/2026". Las fechas sin hora se enseñan sin hora.
function cuando(f) {
  if (!f) return '—';
  const d = new Date(f), hoy = new Date(), ayer = new Date(Date.now() - 86400000);
  const conHora = String(f).length > 10 ? ', ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '';
  if (d.toDateString() === hoy.toDateString()) return 'Hoy' + conHora;
  if (d.toDateString() === ayer.toDateString()) return 'Ayer' + conHora;
  return fecha(f);
}
const nota = n => n == null ? '—' : String(n).replace('.', ',');
async function pedir(consulta) { const { data, error } = await consulta; if (error) throw new Error(error.message); return data; }
// Supabase devuelve como mucho 1000 filas de una vez: las listas largas se piden por tandas (si no, faltarían sin avisar)
async function pedirTodo(consulta) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const tanda = await pedir(consulta().range(desde, desde + 999));
    filas.push(...tanda);
    if (tanda.length < 1000) return filas;
  }
}

/* ---------------- Iconos (trazos basados en Lucide, licencia ISC) ---------------- */
const ICONOS = {
  cubo: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  inicio: '<path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6a2 2 0 0 1 .7 1.5v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M15 21v-8H9v8"/>',
  carpeta: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  capas: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  lapiz: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5Z"/><path d="m15 5 4 4"/>',
  chispas: '<path d="M9.9 15.5A2 2 0 0 0 8.5 14.1L2.4 12.5a.5.5 0 0 1 0-1l6.1-1.6a2 2 0 0 0 1.4-1.4l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1l-6.1 1.6a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0z"/><path d="M20 3v4M22 5h-4"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  buscar: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  luna: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  flecha: '<path d="M7 17 17 7M7 7h10v10"/>',
  campana:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  abajo: '<path d="m6 9 6 6 6-6"/>', derecha: '<path d="m9 18 6-6-6-6"/>', izquierda: '<path d="m15 18-6-6 6-6"/>',
  plegar: '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>', desplegar: '<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>',
  ordenar: '<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',
  mas: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
  sumar: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
  mas1: '<path d="M5 12h14M12 5v14"/>',
  ampliar: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  encuadrar: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  rotar: '<path d="M3 12a9 9 0 0 1 9-9 9.8 9.8 0 0 1 6.7 2.7L21 8"/><path d="M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.8 9.8 0 0 1-6.7-2.7L3 16"/><path d="M8 16H3v5"/>',
  mover: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
  reloj: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  historial: '<path d="M3 12a9 9 0 1 0 9-9 9.8 9.8 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  papelera: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
  subir: '<path d="M12 13v8M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="m8 17 4-4 4 4"/>',
  descargar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  usuario: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  usuarios: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  archivo: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/>',
  aviso: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
  mal: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  bombilla: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4"/>',
  birrete: '<path d="M21.4 10.9a1 1 0 0 0 0-1.8L12.8 5.2a2 2 0 0 0-1.7 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.7 0zM22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  guardar: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7"/>',
  fuera: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  barras: '<path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  calendario: '<path d="M8 2v4M16 2v4M3 10h18"/><rect width="18" height="18" x="3" y="4" rx="2"/>',
  filtro: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
  libro: '<path d="M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  rejilla: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  trofeo: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  estrella: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1z"/>'
};
const ico = (n, clase = '') => `<svg class="ico ${clase}" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n] || ''}</svg>`;

/* ---------------- Mini dibujo de cada pieza, según su nombre ---------------- */
// Cada dibujo, con las palabras (en español, inglés o la norma) que lo eligen. Va en orden: gana la primera que encaja.
const DIBUJOS_PIEZA = [
  ['nivelador', /nivelador|leveling|levelling|elesa|ganter/, '<path d="M12 2.5v11"/><path d="m10 5 4 1.4M10 8l4 1.4M10 11l4 1.4"/><path d="M8.5 13.5h7v2h-7z"/><path d="M5 17.5c0 1.7 3.1 3 7 3s7-1.3 7-3v-2H5Z"/>'],
  ['motor', /motor|reductor|gearbox/, '<rect x="2.5" y="6.5" width="13" height="11" rx="2"/><path d="M6 6.5v11M9 6.5v11M12 6.5v11"/><path d="M15.5 10h3v4h-3M18.5 12h3"/>'],
  ['caja', /\bcaja\b|rittal|\bbox\b|cuadro electrico|armario/, '<rect x="4" y="2.5" width="16" height="19" rx="1.5"/><path d="M8 7h8M8 10h5"/><circle cx="16" cy="17" r="1.4"/>'],
  ['soporte', /soporte|support|bracket|escuadra|cartela|angular|plegad/, '<path d="M4.5 3h4.5v13h11.5v4.5H4.5z"/><circle cx="6.75" cy="7.5" r="1"/><circle cx="16" cy="18.25" r="1"/>'],
  ['rodamiento', /rodamiento|bearing|\bskf\b|\b6[0-3]\d{2}\b|\b618\d\d\b/, '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="3.8"/><circle cx="18.75" cy="12" r="1.4"/><circle cx="16.8" cy="16.8" r="1.4"/><circle cx="12" cy="18.75" r="1.4"/><circle cx="7.2" cy="16.8" r="1.4"/><circle cx="5.25" cy="12" r="1.4"/><circle cx="7.2" cy="7.2" r="1.4"/><circle cx="12" cy="5.25" r="1.4"/><circle cx="16.8" cy="7.2" r="1.4"/>'],
  ['chaveta', /chaveta|\bkey\b|din 6885|lengueta/, '<path d="M7 6.5h10a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 1 0-7Z"/><path d="M3.5 10v3.5A3.5 3.5 0 0 0 7 17h10a3.5 3.5 0 0 0 3.5-3.5V10"/>'],
  ['circlip', /circlip|seeger|din 47[12]|anillo elastico|retaining ring/, '<path d="M9 3.6a9 9 0 1 0 6 0"/><circle cx="9.2" cy="6" r="1.3"/><circle cx="14.8" cy="6" r="1.3"/>'],
  ['arandela', /arandela|washer|din 12[57]\b|iso 7089|iso 7090|grower/, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.6"/>'],
  ['tuerca', /tuerca|\bnut\b|iso 403[2-5]|din 93[46]|din 985|din 439/, '<path d="M12 2.5 20.2 7.25v9.5L12 21.5 3.8 16.75v-9.5Z"/><circle cx="12" cy="12" r="3.8"/>'],
  ['tornillo', /tornillo|screw|bolt|perno|esparrago|iso 40(1[4-7])|iso 4762|iso 10642|din 912|din 933|din 931|din 7991|din 7984|\bm\d+ ?x ?\d+/, '<path d="M7.5 2.5h9v4h-9z"/><path d="M10 6.5v15h4v-15"/><path d="m10 9.5 4 1.5M10 12.5l4 1.5M10 15.5l4 1.5M10 18.5l4 1.5"/>'],
  ['correa', /correa|\bbelt\b|\bbanda\b|cinta\b/, '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="12" r="3"/><path d="M6 6.5h12a5.5 5.5 0 0 1 0 11H6a5.5 5.5 0 0 1 0-11Z"/>'],
  ['engranaje', /engranaje|\bgear\b|pinon|rueda dentada|sprocket/, ICONOS.ajustes],
  ['polea', /polea|pulley/, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.2"/><circle cx="12" cy="12" r="2"/>'],
  ['muelle', /muelle|resorte|spring/, '<path d="M12 2v2.5l5 1.8-10 3.4 10 3.4-10 3.4 5 1.8V21"/>'],
  ['pata', /\bpata|\bleg\b|leg\d|\bpie\b|patas/, '<path d="M10 2.5h4v14.5h-4z"/><path d="M4 17h16v3.5H4z"/><path d="M6.5 18.75h.01M17.5 18.75h.01"/>'],
  ['bastidor', /bastidor|frame|estructura|chasis|chassis|conveyor body|armazon/, '<path d="M2.5 5h19v3.5h-19z"/><path d="M4.5 8.5V21M19.5 8.5V21M4.5 15.5h15"/>'],
  ['tambor', /tambor|\bdrum|rodillo|\broll\b|cilindro|tubo redondo|round pipe/, '<ellipse cx="7" cy="12" rx="3.2" ry="7.5"/><ellipse cx="7" cy="12" rx="1.1" ry="2.6"/><path d="M7 4.5h10M7 19.5h10"/><path d="M17 4.5a3.2 7.5 0 0 1 0 15"/>'],
  ['casquillo', /casquillo|\bbush|buje|separador|distanc|spacer|\banillo\b|\bring\b/, '<ellipse cx="9" cy="12" rx="3.6" ry="6.5"/><ellipse cx="9" cy="12" rx="1.6" ry="2.9"/><path d="M9 5.5h6M9 18.5h6"/><path d="M15 5.5a3.6 6.5 0 0 1 0 13"/>'],
  ['perfil', /tubo cuadrado|square pipe|square tube|perfil|profile|larguero|travesano|rectangular|\bupn\b|\bipn\b|\bheb\b/, '<path d="M3 10h7v7H3z"/><path d="M4.9 11.9h3.2v3.2H4.9z"/><path d="M3 10 14 3h7l-11 7M21 3v7l-11 7"/>'],
  ['eje', /\beje\b|shaft|axle|\bbar\b|barra|varilla|pasador|\bpin\b|redondo|bulon/, '<rect x="2.5" y="9.3" width="19" height="5.4" rx="1"/><path d="M6.5 9.3v5.4M17.5 9.3v5.4"/><path d="M9.5 9.3v1.6h4.5V9.3"/>'],
  ['tapa', /\btapa|brida|flange|\blid\b|cover|disco|\bdisc|\bdisk/, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><circle cx="12" cy="5.6" r="1"/><circle cx="18.4" cy="12" r="1"/><circle cx="12" cy="18.4" r="1"/><circle cx="5.6" cy="12" r="1"/>'],
  ['placa', /placa|plate|chapa|sheet|\bbase|plancha|pletina|\btaco|lamina/, '<path d="M2 10.5 14 4.5l8 4-12 6Z"/><path d="M2 10.5v2.2l8 4 12-6V8.5M10 14.5v2.2"/><ellipse cx="9.2" cy="10" rx="1.5" ry=".8"/><ellipse cx="15" cy="7.6" rx="1.5" ry=".8"/>']
];
for (const [k, , dibujo] of DIBUJOS_PIEZA) ICONOS['pz-' + k] = dibujo;
const sinTildes = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Qué dibujo le toca: por el nombre del archivo, su descripción y su número de pieza. Un ensamblaje es un conjunto.
function dibujoPieza(...textos) {
  const t = sinTildes(textos.filter(Boolean).join(' ')).replace(/[_\-.]+/g, ' ');
  if (/\.iam\b|\biam\b|ensamblaje|assembly|conjunto/.test(sinTildes(textos.join(' ')))) return 'capas';
  const k = DIBUJOS_PIEZA.find(([, re]) => re.test(t))?.[0];
  return k ? 'pz-' + k : 'cubo';
}
// El dibujo dentro de un cuadradito, para listas y cabeceras
const miniPieza = (nombre, ...mas) => {
  const d = dibujoPieza(nombre, ...mas);
  return `<span class="mini-pieza" title="${esc(d === 'capas' ? 'Ensamblaje' : d === 'cubo' ? 'Pieza' : d.slice(3))}">${ico(d)}</span>`;
};
// Lo que todavía no está conectado se ve, pero apagado y con su explicación
const PRONTO = 'Pendiente: todavía no está conectado';
const pronto = (html, clase = 'b') => `<button type="button" class="${clase}" disabled title="${PRONTO}">${html}</button>`;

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

/* ---------------- Datos ---------------- */
// Nombres de los alumnos: se guardan con la cuenta (tabla alumnos, columna nombre). Solo los ve la dueña de la cuenta
// (seguridad por filas): otra profesora no ve nada. Se pueden cargar todos de golpe desde alumnos_codigos.csv del PC.
async function nombresDesdeCsv(archivo, alumnos) {
  const txt = (await archivo.text()).replace(/^\uFEFF/, '');
  const porCodigo = new Map();
  for (const l of txt.split(/\r?\n/).slice(1)) {
    const c = l.split(/[;,]/).map(x => x.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
    if (c[0] && c[1]) porCodigo.set(c[0].toUpperCase(), c[1].replace(/\s+/g, ' ').slice(0, 80));
  }
  let n = 0;
  for (const a of alumnos) {
    const nom = porCodigo.get(String(a.codigo || '').toUpperCase());
    if (nom && nom !== a.nombre) { const { error } = await db.from('alumnos').update({ nombre: nom }).eq('id', a.id); if (!error) n++; }
  }
  return n;
}
// Lo que se ve de un alumno: su nombre si se lo has puesto; si no, su código (A001)
const quienEs = a => a?.nombre || a?.codigo || 'Sin código';
let _base = null, _leido = 0;
// ¿La tabla proyectos ya tiene la columna grupo_id (a qué clase pertenece cada proyecto)? Si todavía no, el enlace se
// recuerda en este navegador (pi_clase_de_proyecto) y, cuando la columna exista, se pasa solo a la base de datos.
let _colGrupo = true;
const COLS_PROYECTO = 'id, nombre, clave, se_reconoce_por, creado, rubrica_puntos, piezas_plano(count)';
const enlacesLocales = () => guardado.leer('pi_clase_de_proyecto', {});
const SQL_COLUMNA_CLASE = 'alter table public.proyectos add column if not exists grupo_id uuid references public.grupos (id) on delete set null;';
async function ligarProyectoAClase(proyectoId, grupoId) {
  if (_colGrupo) {
    const { error } = await db.from('proyectos').update({ grupo_id: grupoId }).eq('id', proyectoId);
    if (!error) return;
    if (!/grupo_id/.test(error.message)) throw new Error('No se ha podido guardar la clase del proyecto.');
    _colGrupo = false;
  }
  const l = enlacesLocales(); l[proyectoId] = grupoId; guardado.poner('pi_clase_de_proyecto', l);
}
async function base(forzar) {
  if (!forzar && _base && Date.now() - _leido < 30000) return _base;
  const pideProyectos = () => pedirTodo(() => db.from('proyectos').select(_colGrupo ? COLS_PROYECTO + ', grupo_id' : COLS_PROYECTO).order('nombre').order('id'));
  const [grupos, alumnos, proyectos, entregas, correcciones] = await Promise.all([
    pedirTodo(() => db.from('grupos').select('id, nombre, curso, clave').order('nombre').order('id')),
    pedirTodo(() => db.from('alumnos').select('id, codigo, nombre, grupo_id').order('codigo').order('id')),
    pideProyectos().catch(err => { if (!_colGrupo || !/grupo_id/.test(err.message)) throw err; _colGrupo = false; return pideProyectos(); }),
    pedirTodo(() => db.from('entregas').select('id, proyecto_id, alumno_id, origen_hash, nombre_archivo, ruta_almacen, recibida, creado').order('creado', { ascending: false }).order('id')),
    pedirTodo(() => db.from('correcciones').select('id, entrega_id, analisis_id, fecha, version, estado, nota, nota_texto, graves, medios, leves, dudas, creado, origen_hash').order('fecha', { ascending: false }).order('version', { ascending: false }).order('id'))
  ]);
  const por = l => new Map(l.map(x => [x.id, x]));
  const G = por(grupos), A = por(alumnos), P = por(proyectos), E = por(entregas);
  for (const e of entregas) {
    e.proyecto = P.get(e.proyecto_id); e.alumno = A.get(e.alumno_id); e.grupo = G.get(e.alumno?.grupo_id);
    e.codigo = e.alumno?.codigo || 'Sin código'; e.quien = quienEs(e.alumno); e.clase = e.grupo?.nombre || 'Sin clase'; e.corrs = [];
  }
  // La clase de un proyecto: la que se le puso al crearlo o moverlo; si no, la de los alumnos que ya han entregado
  const locales = enlacesLocales();
  for (const p of proyectos) {
    if (!_colGrupo) p.grupo_id = locales[p.id] || null;
    else if (!p.grupo_id && locales[p.id] && G.has(locales[p.id])) {   // la columna ya existe: se pasa lo recordado aquí
      p.grupo_id = locales[p.id];
      db.from('proyectos').update({ grupo_id: p.grupo_id }).eq('id', p.id).then(r => { if (!r.error) { const l = enlacesLocales(); delete l[p.id]; guardado.poner('pi_clase_de_proyecto', l); } }, () => {});
    }
    p.grupo = (p.grupo_id && G.get(p.grupo_id)) || entregas.find(e => e.proyecto_id === p.id && e.grupo)?.grupo || null;
  }
  for (const c of correcciones) { c.entrega = E.get(c.entrega_id); c.entrega?.corrs.push(c); }
  for (const e of entregas) e.corr = e.corrs.find(c => c.estado !== 'superada') || e.corrs[0];
  // un alumno puede tener varias entregas del mismo proyecto: manda la corregida más reciente
  const vistos = new Map();
  for (const e of [...entregas].sort((a, b) => (b.corr ? 1 : 0) - (a.corr ? 1 : 0))) {
    const k = `${e.proyecto_id}|${e.alumno_id || e.id}`;
    if (!vistos.has(k)) vistos.set(k, e);
  }
  const trabajos = [...vistos.values()].sort((a, b) => a.quien.localeCompare(b.quien, 'es', { numeric: true }));
  _base = { grupos, alumnos, proyectos, entregas, correcciones, trabajos, G, A, P, E, sinColumnaClase: !_colGrupo };
  _leido = Date.now();
  return _base;
}

// Cambia el nombre que se ve en la web de una clase ('grupos'), un proyecto ('proyectos') o un alumno ('alumnos').
// En el ordenador no cambia nada: la importación sigue encontrando el proyecto por su clave (el nombre de la carpeta)
// y al alumno por su código (A001). Un alumno sin nombre se ve con su código.
function cambiarNombre(tabla, id, actual, que, codigo) {
  const alumno = tabla === 'alumnos';
  const f = h(`<form class="renombrar"><p class="suave">${alumno
      ? `Se guarda con tu cuenta: lo ves en cualquier ordenador o móvil donde entres, y nadie más lo ve. Su código sigue siendo <b>${esc(codigo || '')}</b>: déjalo vacío para ver solo el código.`
      : 'Solo cambia cómo se llama aquí, en la web. En tu ordenador sigue igual.'}</p>
    <label>Nombre<input type="text" name="nombre" maxlength="80" autocomplete="off" spellcheck="false"></label>
    ${alumno ? '<label class="suave">O cargar todos desde <b>alumnos_codigos.csv</b> (se guardan con tu cuenta)<input type="file" name="csv" accept=".csv,text/csv"></label>' : ''}
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Guardar</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [guardar, cancelar] = $$('button', f);
  f.nombre.required = !alumno;
  f.nombre.value = actual || '';
  if (alumno) f.nombre.placeholder = 'Nombre y apellidos';
  cancelar.onclick = () => $('#d-aviso').close();
  if (alumno) f.csv.onchange = async () => {
    const a = f.csv.files[0]; if (!a) return;
    const n = await nombresDesdeCsv(a, (await base()).alumnos);
    $('#d-aviso').close(); await base(true); await pintar(true);
    avisar(n ? `Nombres cargados: ${n}.` : 'El archivo no tiene ningún código de tus alumnos.');
  };
  f.onsubmit = async ev => {
    ev.preventDefault();
    const nuevo = f.nombre.value.trim().replace(/\s+/g, ' ');
    const decir = t => { error.textContent = t; error.hidden = false; };
    if (!nuevo && !alumno) return decir('Escribe un nombre.');
    if (nuevo === (actual || '')) return $('#d-aviso').close();
    guardar.disabled = true;
    const { error: e } = await db.from(tabla).update({ nombre: nuevo || null }).eq('id', id);
    guardar.disabled = false;
    if (e) return decir(e.code === '23505' ? 'Ya hay uno con ese nombre.' : 'No se ha podido guardar. Inténtalo otra vez.');
    $('#d-aviso').close();
    await base(true);
    await pintar(true);
    avisar(nuevo ? `Ahora se llama «${nuevo}».` : `Ahora se ve con su código, ${codigo}.`);
  };
  dialogo(que, f);
  f.nombre.focus(); f.nombre.select();
}

// Entrega subida sin alumno: se le crea uno con el siguiente código libre (W001…) y se le pone el nombre
async function nombrarAlumnoDeEntrega(e) {
  const B = await base();
  const codigo = siguienteCodigoWeb(B.alumnos);
  const { data: a, error } = await db.from('alumnos').insert({ codigo }).select('id, codigo').single();
  if (error) return fallo('Poner nombre al alumno', new Error('No se ha podido crear el alumno. Inténtalo otra vez.'));
  const { error: e2 } = await db.from('entregas').update({ alumno_id: a.id }).eq('id', e.id);
  if (e2) {
    await db.from('alumnos').delete().eq('id', a.id).then(() => {}, () => {});
    return fallo('Poner nombre al alumno', new Error('No se ha podido asignar el alumno a esta entrega.'));
  }
  await base(true);
  cambiarNombre('alumnos', a.id, '', 'Nombre del alumno', codigo);
}

// El nombre de tu cuenta (sale arriba y en el saludo). Solo cambia tu perfil, no el correo.
function cambiarMiNombre() {
  const f = h(`<form class="renombrar"><label>Tu nombre<input type="text" name="nombre" maxlength="80" required autocomplete="name" spellcheck="false"></label>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b p">Guardar</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [guardar, cancelar] = $$('button', f);
  f.nombre.value = YO.nombre || '';
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const nuevo = f.nombre.value.trim().replace(/\s+/g, ' ');
    if (!nuevo) return;
    guardar.disabled = true;
    const { data: { user } } = await db.auth.getUser();
    const { data: fila, error: e } = await db.from('perfiles').update({ nombre: nuevo }).eq('id', user.id).select('id');   // el perfil lo crea el servidor al dar de alta la cuenta
    guardar.disabled = false;
    if (e || !fila?.length) { error.textContent = 'No se ha podido guardar. Inténtalo otra vez.'; error.hidden = false; return; }
    YO.nombre = nuevo;
    $('#quien').textContent = nuevo;
    const trozos = nuevo.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
    $('#iniciales').textContent = ((trozos[0]?.[0] || 'P') + (trozos[1]?.[0] || trozos[0]?.[1] || '')).toUpperCase();
    $('#d-aviso').close();
    await pintar(true);
    avisar('Nombre guardado.');
  };
  dialogo('Cambiar tu nombre', f);
  f.nombre.focus(); f.nombre.select();
}

// Lápiz junto al título de la página para cambiar el nombre
function lapiz(cab, etiqueta, fn) {
  const b = h(`<button type="button" class="b solo chico plano lapiz" aria-label="${esc(etiqueta)}" title="${esc(etiqueta)}">${ico('lapiz', 'p')}</button>`);
  b.onclick = fn;
  $('h1', cab).append(b);
  return cab;
}

// El PC está encendido (con la app abierta) si ha dado señales hace menos de 90 segundos
async function estadoPC() {
  const l = await pedir(db.from('dispositivos').select('nombre, ultimo_latido').eq('revocado', false));
  const vivo = l.find(d => d.ultimo_latido && Date.now() - new Date(d.ultimo_latido) < 150000);
  // corrigiendo ahora mismo = encendido, aunque esté tan ocupado que tarde en avisar
  const corrigiendo = typeof _ultimosActivos !== 'undefined' && _ultimosActivos.some(t => t.estado === 'en_curso');
  return { vivo: !!vivo || corrigiendo, nombre: vivo?.nombre, ultimo: l.map(d => d.ultimo_latido).filter(Boolean).sort().pop() };
}

// Criterios y errores aprendidos, de más reciente a más antiguo
async function aprendizajes() {
  const [criterios, errores, lecciones] = await Promise.all([
    pedir(db.from('criterios').select('id, proyecto_id, fecha, texto, aplica_a, orden').order('orden')),
    pedir(db.from('catalogo_errores').select('id, proyecto_id, pieza, error, como_arreglar, gravedad_habitual, ultimo_previo, veces_previas, orden').order('orden')),
    // lo que ha enseñado el profesor desde la web (si el servidor aún no tiene la tabla, no sale nada)
    db.from('lecciones').select('id, proyecto_id, tipo, pieza, fallo, antes, despues, texto, creado').order('creado', { ascending: false }).limit(300).then(r => r.data || [], () => [])
  ]);
  const plano = s => String(s || '').replace(/\*\*|`/g, '').trim();
  const LEC = {
    correcta: l => ['Corrección dada por buena', `Nota ${plano(l.despues) || 'sin nota'}.`],
    nota: l => [`Nota cambiada: ${plano(l.antes)} → ${plano(l.despues)}`, plano(l.texto).split('\nFallos que tenía')[0]],
    no_es_fallo: l => [`No es un fallo: ${plano(l.fallo).replace(/^\w+:\s*/, '')}`, plano(l.texto)],
    comentario: l => ['Cómo lo explica el profesor', plano(l.texto)]
  };
  const lista = [
    ...criterios.map(c => ({ tipo: c.proyecto_id ? 'proyecto' : 'profesor', clase: 'Criterio', titulo: plano(c.texto).split(/(?<=[.:])\s/)[0], texto: plano(c.texto), proyecto_id: c.proyecto_id, fecha: c.fecha })),
    ...errores.map(e => ({ tipo: e.proyecto_id ? 'proyecto' : 'inventor', clase: 'Error aprendido', titulo: plano(e.error), texto: plano(e.como_arreglar), pieza: e.pieza, proyecto_id: e.proyecto_id, fecha: e.ultimo_previo, gravedad: e.gravedad_habitual })),
    ...lecciones.filter(l => LEC[l.tipo]).map(l => { const [titulo, texto] = LEC[l.tipo](l); return { tipo: 'profesor', clase: 'Criterio', titulo, texto, pieza: l.pieza, proyecto_id: l.proyecto_id, fecha: l.creado }; })
  ];
  const t = f => { const x = Date.parse(f); return Number.isNaN(x) ? 0 : x; };
  return lista.sort((a, b) => t(b.fecha) - t(a.fecha));
}

/* ---------------- Piezas de una entrega cruzadas con su corrección ---------------- */
const ESTADOS = {
  ausente: { n: 'Pieza ausente', c: 'mal', i: 'mal', p: 0, g: 'Alta' },
  grave: { n: 'Error grave', c: 'mal', i: 'mal', p: 1, g: 'Alta' },
  medio: { n: 'Error medio', c: 'aviso', i: 'aviso', p: 2, g: 'Media' },
  leve: { n: 'Error leve', c: 'leve', i: 'aviso', p: 3, g: 'Baja' },
  noverificable: { n: 'No verificable', c: 'gris', i: 'info', p: 4, g: '' },
  pendiente: { n: 'Pendiente de revisión', c: 'gris', i: 'reloj', p: 5, g: '' },
  sinanotar: { n: 'Sin anotar', c: 'gris', i: 'reloj', p: 6, g: '' },
  correcta: { n: 'Correcta', c: 'ok', i: 'check', p: 7, g: '' }
};
const insignia = k => `<span class="insig ${ESTADOS[k].c}">${ico(ESTADOS[k].i)}${ESTADOS[k].n}</span>`;

const norm = s => String(s || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const codigos = s => (String(s || '').match(/\d{2}(?:[._ -]\d{2}){2,}/g) || []).map(norm);

// La corrección es un texto: cada fallo se enlaza con su pieza por el número de plano o por el nombre del archivo.
// Lo que no se pueda enlazar va a «Toda la entrega»; lo que no se nombre queda «Sin anotar» (no se da por bueno).
function cruzar(piezas, doc, hayCorreccion) {
  const d = doc ? window.Correccion.analizar(doc) : { grupos: [], bien: [], tareas: [], meta: [] };
  const filas = piezas.map(p => {
    const nombre = String(p.archivo || p.part_number || '?').split(/[\\/]/).pop();
    return { nombre, pieza: p, base: norm(nombre.replace(/\.(ipt|iam)$/i, '')), cods: [...codigos(p.part_number), ...codigos(nombre)], errores: [], bien: false };
  });
  // El nombre de archivo completo («Eje.ipt») vale aunque sea muy corto
  const archivo = (f, texto) => /\.(ipt|iam)$/i.test(f.nombre) && new RegExp(`(^|[^\\p{L}\\p{N}_])${f.nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}_])`, 'iu').test(texto);
  // El nombre exacto («Eje», o «Eje» dentro de la lista «Eje, Tapa») vale también si es muy corto
  const exacto = (f, texto) => !!f.base && norm(String(texto).replace(/\.(ipt|iam)$/i, '')) === f.base;
  const nombra = (f, texto) => archivo(f, texto) || String(texto).split(/,\s+/).some(x => exacto(f, x)) || f.cods.some(c => codigos(texto).includes(c)) || (f.base.length >= 4 && norm(texto).includes(f.base));
  const casa = texto => {
    const iguales = filas.filter(f => exacto(f, texto));
    if (iguales.length) return iguales;
    const porArchivo = filas.filter(f => archivo(f, texto));
    if (porArchivo.length) return porArchivo;
    const porCodigo = filas.filter(f => f.cods.some(c => codigos(texto).includes(c)));
    if (porCodigo.length) return porCodigo;
    const porNombre = filas.filter(f => f.base.length >= 4 && norm(texto).includes(f.base));
    const largo = Math.max(0, ...porNombre.map(f => f.base.length));
    return porNombre.filter(f => f.base.length === largo);
  };
  const sueltas = [], general = [];
  for (const g of d.grupos) {
    if (/faltan/i.test(g.nombre)) { g.items.forEach(i => sueltas.push({ nombre: i.titulo.replace(/^falta la pieza\s+/i, ''), ausente: true, errores: [i] })); continue; }   // la columna Estado ya dice «Pieza ausente»
    if (!g.items.length) { if (g.bien.length) casa(g.nombre).forEach(f => { f.bien = true; }); continue; }   // «**Pieza** — 🟢»
    const suyas = /repiten|global|patrones/i.test(g.nombre) ? [] : casa(g.nombre);
    if (suyas.length) suyas.forEach(f => f.errores.push(...g.items));
    else if (/p[aá]g|\.ip|\.iam/i.test(g.nombre) || codigos(g.nombre).length) sueltas.push({ nombre: g.nombre.replace(/\s*\(p[aá]g[^)]*\)/i, ''), errores: g.items });
    else general.push(...g.items.map(i => ({ ...i, grupo: g.nombre })));
  }
  for (const linea of [...d.bien, ...d.grupos.flatMap(g => g.bien)]) filas.forEach(f => { if (nombra(f, linea)) f.bien = true; });
  const todas = [...filas, ...sueltas];
  for (const f of todas) {
    const t = new Set(f.errores.map(e => e.tipo));
    f.estado = f.ausente ? 'ausente' : ['grave', 'medio', 'leve'].find(x => t.has(x))
      || (f.errores.length ? 'noverificable' : !hayCorreccion ? 'pendiente' : f.bien ? 'correcta' : 'sinanotar');
    f.n = f.errores.filter(e => ['grave', 'medio', 'leve'].includes(e.tipo)).length;
  }
  todas.sort((a, b) => ESTADOS[a.estado].p - ESTADOS[b.estado].p || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  if (general.length) {
    const t = new Set(general.map(e => e.tipo));
    todas.unshift({ nombre: 'Toda la entrega', general: true, errores: general, estado: ['grave', 'medio', 'leve'].find(x => t.has(x)) || 'noverificable', n: general.filter(e => ['grave', 'medio', 'leve'].includes(e.tipo)).length });
  }
  return { filas: todas, doc: d };
}

async function detalleEntrega(e, corrId) {
  const corr = (corrId && e.corrs.find(c => c.id === corrId)) || e.corr;
  let doc = '', analisisId = corr?.analisis_id;
  if (corr) doc = (await pedir(db.from('correcciones').select('documento_md').eq('id', corr.id).single())).documento_md || '';
  if (!analisisId) analisisId = (await pedir(db.from('analisis').select('id, fecha').eq('entrega_id', e.id).order('fecha', { ascending: false }).limit(1)))[0]?.id;
  const piezas = analisisId ? await pedir(db.from('analisis_piezas').select('archivo, part_number, descripcion, material, volumen_cm3, n_operaciones, avisos').eq('analisis_id', analisisId).order('archivo')) : [];
  const c = cruzar(piezas, doc, !!corr);
  return { corr, doc, analisisId, filas: c.filas, parsed: c.doc };
}

// Actualiza `viejo` para que quede como `nuevo` tocando SOLO lo que cambia: lo demás (animaciones que giran, desplegables abiertos,
// el foco, el scroll) sigue como estaba. Se usa en lo que se refresca cada pocos segundos mientras se corrige, para que no «dé espasmos».
// Devuelve false si los dos nodos no son del mismo tipo (entonces hay que sustituir uno por otro).
function fusionar(viejo, nuevo) {
  if (viejo.nodeType !== nuevo.nodeType || viejo.nodeName !== nuevo.nodeName) return false;
  if (viejo.nodeType === 3) { if (viejo.nodeValue !== nuevo.nodeValue) viejo.nodeValue = nuevo.nodeValue; return true; }
  if (viejo.nodeType !== 1) return false;
  const propio = (nodo, a) => nodo.nodeName === 'DETAILS' && a === 'open';   // lo abre o cierra quien la usa, no se toca
  for (const a of [...viejo.attributes]) if (!nuevo.hasAttribute(a.name) && !propio(viejo, a.name)) viejo.removeAttribute(a.name);
  for (const a of [...nuevo.attributes]) if (!propio(viejo, a.name) && viejo.getAttribute(a.name) !== a.value) viejo.setAttribute(a.name, a.value);
  fusionarHijos(viejo, nuevo);
  return true;
}
function fusionarHijos(viejo, nuevo) {
  const vh = [...viejo.childNodes], nh = [...nuevo.childNodes];
  nh.forEach((n, i) => {
    if (i < vh.length) { if (!fusionar(vh[i], n)) vh[i].replaceWith(n); }
    else viejo.append(n);
  });
  for (let i = vh.length - 1; i >= nh.length; i--) vh[i].remove();
}