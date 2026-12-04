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

## Qué hay dentro
| Carpeta / archivo | Para qué sirve |
|---|---|
| `SKILL.md` | Instrucciones principales de la skill |
| `references/criterios.md` | Qué se revisa, cómo se explica y formato de la corrección |
| `references/leer_plano.md` | Cómo leer el plano y qué operación espera cada detalle |
| `agente/profesor-inventor.md` | Agente que corrige por grupos de piezas |
| `scripts/` | Programas de PowerShell que abren Inventor y sacan los datos de cada pieza (`corregir.ps1`, `medir.ps1`…) |
| `plantillas/` | Fichas vacías que se rellenan con cada proyecto nuevo |
| `INSTALAR.ps1` | Instalador |
