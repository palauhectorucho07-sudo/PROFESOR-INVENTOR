# PROFESOR-INVENTOR

Skill de **Claude Code** para corregir trabajos de **Autodesk Inventor** de los alumnos: piezas `.ipt`, ensamblajes `.iam`, carpetas o `.zip`, de uno o de muchos alumnos.

- Compara cada pieza con el plano (y con el modelo de referencia, si lo hay).
- Revisa medidas, bocetos, operaciones, iProperties y ensamblajes, y comprueba que no falte ninguna pieza del plano, normalizadas incluidas.
- Clasifica cada fallo en 🔴 Grave / 🟠 Medio / 🟡 Leve y lo explica muy sencillo. Los errores que se repiten van al principio; las piezas bien, en una línea.
- Pone la nota con la rúbrica de cada proyecto y aprende de cada corrección.
- No modifica nunca los archivos del alumno: trabaja sobre copias.

## Requisitos
- Windows con **Autodesk Inventor** instalado.
- **Claude Code**: la app de escritorio o el terminal.

## Instalar
1. Descarga el repositorio: **Code → Download ZIP**, y descomprímelo.
2. Clic derecho en `INSTALAR.ps1` → **Ejecutar con PowerShell**.
3. En Claude Code escribe:
   ```
   /profesor-inventor <carpeta o .zip del alumno>
   ```
   La primera vez de cada proyecto pide la rúbrica, los planos y el modelo de referencia. Después ya los recuerda.

Lo aprendido (proyectos, rúbricas, errores y correcciones) se guarda en `Documentos\PROFESOR INVENTOR`, fuera de esta carpeta.

## App (sin escribir comandos)
Doble clic en **`ABRIR APP.bat`** (o en el acceso directo **Profesor Inventor** del escritorio que crea el instalador). Se abre en el navegador y deja una ventana negra abierta: no la cierres mientras la uses.

| Página | Qué hace |
|---|---|
| Inicio | Dónde se guarda todo, si Inventor está abierto y los proyectos |
| Corregir | Elige la entrega (un alumno o una carpeta con muchos) y el proyecto; rellena solos los planos y la referencia. Al acabar te da el comando para pegar en Claude Code |
| Proyectos | Crear un proyecto o añadirle rúbrica, planos y modelo de referencia |
| Correcciones | Leer todas las correcciones hechas, con sus archivos e imágenes |
| Herramientas | Todos los programas de `scripts/` con un formulario cada uno, y «Copiar como comando» |
| Consola | Cualquier comando de PowerShell. Desactivada salvo que abras **`ABRIR APP CON CONSOLA.bat`** |
| Trabajos | Lo que está en marcha o en cola, su salida en directo y el botón Parar |

Seguridad y trabajos:
- Solo funciona en este ordenador (`localhost`) y con un código que cambia cada vez que se abre.
- Solo lee y abre la carpeta de datos, la skill, las carpetas de trabajo y lo que elijas con los botones; nunca ejecuta programas (`.exe`, `.bat`, `.ps1`…).
- Los trabajos de Inventor van de uno en uno (los demás esperan en cola). La lista se guarda en `%LOCALAPPDATA%\ProfesorInventor` y se recupera al volver a abrir la app.
- **Parar** cierra también el Inventor invisible que abrió ese trabajo; el Inventor que tengas abierto tú no se toca.
- La consola apunta cada comando en `%LOCALAPPDATA%\ProfesorInventor\consola.log`.

## Copia en la nube (opcional, Supabase)
- `backend/supabase/migrations/`: las tablas. Cada fila solo la ve y la cambia su dueña.
- `backend/importar.ps1`: sube lo guardado en `Documentos\PROFESOR INVENTOR`. Los alumnos van con un código (A001, A002…). La lista código → nombre se queda solo en el PC, en `alumnos_codigos.csv`.
  - `-Prueba`: solo cuenta, sin conectarse.
  - `-CrearCuenta`: la primera vez.
  - Sin nada: entra e importa (si el PC está conectado, usa esa sesión). Se puede repetir.
  - También sube los planos, la rúbrica y el modelo de referencia de cada proyecto. Las entregas de los alumnos no se suben.
- **Web** (`docs/app/`, en GitHub Pages: https://palauhectorucho07-sudo.github.io/PROFESOR-INVENTOR/app/): entras con tu cuenta y ves correcciones, análisis, proyectos, planos y trabajos desde cualquier ordenador o móvil. Funciona con el PC apagado. Es de consulta: analizar una pieza nueva necesita el PC con Inventor.
- `backend/conectar.ps1`: conecta el PC que tiene Inventor con tu cuenta. Pide correo y contraseña una vez; la contraseña no se guarda, solo la sesión, cifrada para tu usuario de Windows. Con `-Desconectar` se quita.
- Con el PC conectado y la app abierta:
  - Coge los trabajos pendientes de la tabla `trabajos`, de uno en uno, y salen en la página Trabajos con ☁.
  - Sube cómo van. Si se cancelan en la nube, los para.
  - Al terminar una corrección sube el análisis, tanto si se lanzó desde la nube como desde la app.
  - Solo se conecta hacia fuera: nadie entra en el PC desde internet.
- `backend/config.json`: dirección del proyecto y clave pública. No pongas nunca aquí la clave `service_role`.

## Qué hay dentro
| Carpeta / archivo | Para qué sirve |
|---|---|
| `SKILL.md` | Instrucciones principales de la skill |
| `references/criterios.md` | Qué se revisa, cómo se explica y formato de la corrección |
| `references/leer_plano.md` | Cómo leer el plano y qué operación espera cada detalle |
| `agente/profesor-inventor.md` | Agente que corrige por grupos de piezas |
| `scripts/` | Programas de PowerShell que abren Inventor y sacan los datos de cada pieza (`corregir.ps1`, `medir.ps1`…) |
| `plantillas/` | Fichas vacías que se rellenan con cada proyecto nuevo |
| `app/`, `ABRIR APP.bat` | La app: servidor local en PowerShell (`servidor.ps1`, `ejecutar.ps1`) y la página (`index.html`) |
| `backend/` | Copia en la nube: tablas, importar y conectar |
| `INSTALAR.ps1` | Instalador |
