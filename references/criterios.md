# Criterios de corrección: qué se revisa, cómo se explica y formato

**Orden de autoridad** (si dos cosas chocan, gana la de arriba):
1. Lo que ha dicho la profesora: `criterios_profesora.md` y «Criterios de la profesora» de `ficha.md`.
2. `rubrica.md` del proyecto: qué puntúa, cuánto y con qué gravedad.
3. El plano (`medidas.md`) y el modelo de referencia, si lo hay.
4. Este archivo y `errores.md` / `errores_generales.md`.

## Qué se revisa (siempre en este orden y igual con todos)
1. **Plano → piezas**: si falta una pieza del plano (también una normalizada) o tiene otra medida u otra norma, es 🔴 GRAVE. Solo cuando se entrega el proyecto entero.
2. **Medidas**: cada cota de `medidas.md` se busca en la pieza (bocetos, operaciones, valores calculados como 157 = 123,4 + 18,6 + 15) antes de decir que falta. Con referencia, también el volumen y la caja.
3. **Bocetos**: totalmente restringidos, sin cotas de más ni cotas que se pisan. La restricción Fija sí cuenta como restringir.
4. **Operaciones**: que no sobren, que no estén rotas ni suprimidas, y que se use Agujero, Chaflán, Empalme, Rosca, Patrón o Simetría donde toca. Un chaflán o redondeo que el plano no pide también es un fallo.
5. **iProperties**: lo mismo que la referencia. Sin referencia: Número de pieza = el Nº del plano, Descripción = la denominación del plano y Material = el del plano. Autor = el alumno.
6. **Ensamblaje**: base fija, las demás restringidas pieza contra pieza, el mecanismo que pide el plano libre, cantidades del plano y sin interferencias.

**Cada fallo necesita prueba** (un dato del informe, una medida o lo visto en el plano). Sin prueba, va a ⚠ y no resta.
- No compares distancias de extrusión entre piezas distintas.
- **Izda/dcha «copia idéntica»:** el mismo volumen, la misma caja y el mismo árbol NO lo prueban, porque una pieza reflejada da lo mismo. Hay que medir dónde quedan las caras asimétricas en los dos archivos (con `medir.ps1`).

## Gravedad
- La da la tabla de `rubrica.md`.
- Si un caso no está en la tabla, decídelo una vez y apúntalo en «Lo que la rúbrica no aclara» para aplicarlo igual a todos.
- 🔴 GRAVE: lo que más resta, o la pieza no es la del plano.
- 🟠 MEDIO: resta, pero menos.
- 🟡 LEVE: resta poco o nada.
- ⚠ duda: no resta.

## La nota
- La pone Claude leyendo la rúbrica, apartado por apartado, con una línea de por qué.
- Mismo fallo, misma resta que con los alumnos anteriores (`historial.md`).
- Si falta algo para juzgar, la nota es PROVISIONAL y se dice por qué.
- Sin rúbrica, no hay nota.

## Cómo explicar un fallo (para alguien que nunca ha abierto Inventor)
- Empieza por el **color** y di el error en **una frase corta y normal**, sin palabras técnicas si se puede: «La ranura del tambor es más ancha que en el plano: 23 en vez de 16».
- Luego **Dónde verlo**, en 1 o 2 pasos: «Abre la pieza → en la lista de la izquierda, doble clic en Boceto1 → mira la cota 142».
- Luego **Cómo arreglarlo**, en 1 o 2 pasos.
- Nada de códigos, coordenadas, volúmenes ni cálculos en la explicación: la prueba va entre paréntesis al final, solo si hace falta.
- Si hace falta una palabra de Inventor, explícala la primera vez:
  - **boceto** = el dibujo plano del que sale la forma;
  - **cota** = un número que fija una medida;
  - **restricción** = una regla que fija una pieza o una línea;
  - **árbol** = la lista de la izquierda.
- **Las piezas que están bien no se explican**: van todas juntas en una sola línea 🟢 y se pasa a la siguiente.

## Formato de `CORRECCION.md` (y el chat, en este mismo orden pero más corto)
```
# <PROYECTO> — <Alumno> (<clase>) — <fecha>
NOTA: x,x / 10 (o «sin nota: falta la rúbrica») — <una línea de por qué>
Resumen: 🔴 n graves · 🟠 n medios · 🟡 n leves · ⚠ n dudas

## 1. Errores que se repiten (primero, porque afectan a varias piezas)
🔴 <El error en una frase sencilla> — en: <piezas o «todas»>
   Dónde verlo: … · Cómo arreglarlo: …
🟡 …

## 2. Piezas que faltan  (solo si falta alguna)
🔴 <Nº> <nombre o designación> — pág. <n> del plano

## 3. Piezas con fallos (solo los fallos propios, de más grave a menos)
### <Nº> <nombre> (pág. <n>)
🔴 <El error en una frase sencilla>
   Dónde verlo: … · Cómo arreglarlo: …
🟠 …
(Si es el mismo fallo que otra pieza: «🔴 Igual que en <pieza>».)

## 4. Piezas bien 🟢
<Nº>, <Nº>, <Nº>… (sin explicar nada más)

## 5. Dudas ⚠ (no restan)
- <una línea por duda: qué hay que mirar>

## 6. Qué tiene que hacer el alumno (primero lo grave)
1. …
```
- Las tablas de medidas e iProperties **no se ponen**. Solo se escribe la medida o la propiedad que está mal, dentro de su fallo.
- Con varios alumnos, al final va la tabla de la clase: alumno, nota, graves, medios y leves.
- Límites (una línea al final, solo si aplican):
  - las cotas del plano se leen en la imagen;
  - no se prueban cambios de cota;
  - las redundancias de los ensamblajes no se prueban a fondo;
  - sin referencia, la geometría se compara solo con el plano;
  - los `.idw` no se leen.
