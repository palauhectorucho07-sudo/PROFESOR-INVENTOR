// La cuenta de cada profesora: qué se guarda (privacidad), borrar la cuenta entera y cierre de sesión sin uso.
// (La protección contra marcos está en tema.js, que se carga antes de pintar nada.)

// Si la sesión se queda abierta sin usar (p. ej. en un ordenador del instituto), se cierra sola a las 2 horas
const SIN_USO_MS = 2 * 60 * 60 * 1000;
let ultimoUso = Date.now();
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true }));
setInterval(async () => {
  if (Date.now() - ultimoUso < SIN_USO_MS) return;
  const { data: { session } } = await db.auth.getSession();
  if (!session) return;
  await db.auth.signOut({ scope: 'local' }); // por inactividad solo se cierra este navegador, no la sesion del PC
  location.hash = '';
  location.reload();
}, 60 * 1000);

// Mensaje claro cuando la base de datos o el almacén dicen que se ha llegado a un límite de la cuenta
function textoError(e, defecto) {
  if (!e) return defecto;
  if (e.code === 'P0001' && e.message) return e.message;
  const m = String(e.message || '');
  if (/row-level security|violates|Unauthorized|403/i.test(m) && /storage|security policy/i.test(m))
    return 'No cabe: tu cuenta ha llegado al límite de espacio (400 MB o 2000 archivos). Borra entregas o archivos que ya no uses.';
  if (/exceeded the maximum allowed size|Payload too large|413/i.test(m)) return 'El archivo es demasiado grande (máximo 50 MB).';
  return defecto;
}

function verPrivacidad() {
  dialogo('Tus datos y la privacidad', h(`<div class="md">
    <p><b>Qué se guarda.</b> Tu correo y tu nombre, los proyectos que crees (nombre, planos, rúbrica y modelo de referencia), los nombres que pongas a tus alumnos, las entregas que subas y las correcciones con sus notas.</p>
    <p><b>Los alumnos.</b> Cada alumno tiene un código (A001, A002…). Si le pones nombre en la web, se guarda con tu cuenta y solo lo ves tú (en cualquier ordenador o móvil donde entres); si no, se ve solo el código. La lista del ordenador con Inventor no se sube. Ojo: el .zip que subes es el que entregó el alumno, y puede llevar su nombre en los nombres de archivo o en los datos de las piezas.</p>
    <p><b>Quién lo ve.</b> Solo tú. Cada cuenta tiene su parte separada y nadie más puede leer, cambiar ni descargar tus archivos. No hay anuncios y no se comparte nada con nadie, salvo lo que se explica en el siguiente punto.</p>
    <p><b>Notas explicadas con IA.</b> Para explicar mejor los fallos, el texto de la corrección (sin nombres de alumnos) se envía a Claude, de Anthropic, a través de un servidor de Supabase. No se envían tus archivos, ni los nombres de los alumnos, ni tu correo. Si falla o no hay saldo, la nota se hace sin IA.</p>
    <p><b>Dónde está.</b> En un servidor de Supabase en Fráncfort (Unión Europea), con la conexión cifrada.</p>
    <p><b>Límites de cada cuenta.</b> 400 MB de archivos, 200 proyectos, 500 entregas al día. Sobra para varias clases.</p>
    <p><b>Borrarlo todo.</b> En «Ajustes» → «Borrar mi cuenta» se borran tu cuenta, tus archivos y todas tus correcciones, para siempre.</p>
    <p class="suave">Sube solo trabajos de clase. No subas datos personales de los alumnos dentro de los archivos (DNI, teléfonos…).</p>
  </div>`));
}

// Todas las rutas de archivos de una carpeta, también las de sus subcarpetas
async function rutasDe(almacen, carpeta) {
  const rutas = [];
  for (let desde = 0; ; desde += 100) {
    const { data, error } = await db.storage.from(almacen).list(carpeta, { limit: 100, offset: desde });
    if (error) throw new Error('No se han podido leer tus archivos.');
    for (const x of data) {
      const ruta = `${carpeta}/${x.name}`;
      if (x.id) rutas.push(ruta); else rutas.push(...await rutasDe(almacen, ruta));
    }
    if (data.length < 100) return rutas;
  }
}

function borrarCuenta() {
  const f = h(`<form class="renombrar">
    <p><b>Se borra todo, para siempre:</b> tu cuenta, tus proyectos, las entregas subidas, las correcciones y sus notas. No se puede deshacer.</p>
    <p class="suave">Lo que tengas en el ordenador con Inventor no se toca.</p>
    <label>Para confirmarlo, escribe BORRAR<input type="text" name="conf" autocomplete="off" spellcheck="false" maxlength="10" required></label>
    <p class="error" role="alert" hidden></p>
    <div class="herramientas"><button type="submit" class="b peligro">Borrar mi cuenta</button><button type="button" class="b">Cancelar</button></div></form>`);
  const error = $('.error', f), [borrar, cancelar] = $$('button', f);
  const decir = t => { error.textContent = t; error.hidden = false; };
  cancelar.onclick = () => $('#d-aviso').close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    error.hidden = true;
    if (f.conf.value.trim().toUpperCase() !== 'BORRAR') return decir('Escribe BORRAR para confirmarlo.');
    borrar.disabled = true; cancelar.disabled = true;
    try {
      const { data: { session } } = await db.auth.getSession();
      if (!session) throw new Error('Se ha cerrado tu sesión. Entra otra vez.');
      const uid = session.user.id;
      for (const almacen of ['proyectos', 'entregas', 'resultados']) {
        borrar.textContent = `Borrando archivos (${almacen})…`;
        const rutas = await rutasDe(almacen, uid);
        for (let i = 0; i < rutas.length; i += 100) {
          const { error: e } = await db.storage.from(almacen).remove(rutas.slice(i, i + 100));
          if (e) throw new Error('No se han podido borrar todos tus archivos. Inténtalo otra vez.');
        }
      }
      borrar.textContent = 'Borrando la cuenta…';
      const { error: e } = await db.rpc('borrar_mi_cuenta');
      if (e) throw new Error('Tus archivos están borrados, pero la cuenta no. Inténtalo otra vez.');
    } catch (err) {
      borrar.disabled = false; cancelar.disabled = false; borrar.textContent = 'Borrar mi cuenta';
      return decir(err.message);
    }
    await db.auth.signOut().catch(() => {});
    location.hash = '';
    location.reload();
  };
  dialogo('Borrar mi cuenta', f);
  f.conf.focus();
}
