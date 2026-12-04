# Leer el plano y qué operación espera el profesor (para corregir)

## 1. Cómo leer un plano (en este orden, sin saltarse nada)
1. **Lista de piezas y cajetín**: número (NM), nombre, cantidad, material, norma y observaciones. Las piezas con NORMA (DIN/ISO) **no se modelan a mano**: salen del Centro de contenido.
2. **Vistas**: cuál es el alzado, la sección, los detalles (escala 2:1…) y la vista 3D. **Mira la vista 3D**: enseña detalles que en 2D pasan desapercibidos, como el punto de centro del árbol o los agujeros.
3. **Cada cota**, apuntándola: Ø, longitudes, ángulos, tolerancias (j6, h6, g6, P9) y cotas sueltas ("1x45°", "M8 Prof. 18", "DIN 332-A").
4. **Líneas sin cota**: cada línea del dibujo es una arista del modelo. Si hay una línea, hay una operación.
   - **Dos líneas paralelas muy juntas** en un cambio de diámetro o en un extremo = **chaflán** pequeño (en los árboles, chaflanes de 0,5 sin cota).
   - Una línea doble en el borde de un agujero = avellanado o chaflán de entrada.
   - Líneas finas a trazos = aristas ocultas. Línea de trazo y punto = eje o circunferencia de taladros.
5. **Secciones**: profundidad y ancho de chaveteros, y qué es macizo y qué es hueco.
6. **Detalles** (2:1…): siempre hay algo pequeño, como un chaflán, un escalón o una ranura.
7. **Patrones**: cuenta los agujeros iguales sobre una circunferencia (en las tapas, 6 a Ø66) → 1 agujero + **Patrón circular**.
8. **Lo que va solo en el plano**: tolerancias, rugosidades (N6/N7/N8/N9), concentricidad y referencias A/B/G/H. **No** se modelan.
9. Haz una **lista: detalle del plano → operación**. Si algo no tiene medida, usa lo que pone el profesor por defecto y dilo.

## 2. Señal en el plano → operación habitual (lo normal en clase; si el modelo de referencia de la profesora lo hace distinto, manda la referencia)
| En el plano | Operación habitual |
|---|---|
| Pieza de revolución con escalones (árbol) | Tramo a tramo (círculo + extrusión) o una Revolución con todo el perfil: las dos valen si las cotas están |
| "1x45°" | Chaflán de 1 mm (una sola operación con todas las aristas iguales) |
| Dobles líneas sin cota en un árbol | Chaflán de **0,5** en todas las aristas exteriores |
| Agujero escalonado (Ø32 / Ø21 pasante) | UN Agujero con **cajeado**: Ø21, cajeado Ø32 × 7, "Por todo" |
| Agujero ciego (Ø35 en tapa ciega) | Agujero de diámetro y profundidad (Ø35 × 7) |
| n agujeros iguales en circunferencia ØC | Boceto en la cara con el punto a **radio C/2** (cota 33 para Ø66) + Agujero pasante + **Patrón circular** n × 360° |
| Ranura de anillo (Ø21 × 1,3) | Boceto rectangular en YZ + **Revolución de corte** |
| Chavetero en árbol (ranura redondeada) | Plano de trabajo paralelo (XZ desfasado) + boceto ranura + extrusión de corte |
| Chavetero en cubo de rueda/piñón/polea | Boceto en la cara: rectángulo de ancho 6 y altura medida desde el eje (p. ej. 25 o 20,5), con extrusión de corte "Por todo" |
| Ranura en V | Boceto en YZ + Revolución de corte. Ojo con dónde va el ancho: en la boca o en el fondo |
| Carcasa | Extrusión del bloque + **Vaciado** + resaltes + agujeros roscados con patrón + empalmes |
| Piezas izda/dcha («R/L», «execution R/L») | La segunda, derivada con **Reflejar**, si tiene detalles a una sola cara |
| «Blunt sharp edges» / matar cantos | No se modela ningún chaflán |
| "DIN 332-A" | Agujero avellanado: Ø5, avellanado Ø8 a 60°, profundidad 10,6, punta 118° (en Eje1: Ø5 / Ø10 a 60°) |
| "M8 Prof. 18" | Agujero roscado M8x1.25 6H, rosca 18, **taladro más profundo** (23), avellanado de entrada Ø8 × 90°, punta 118° |
| Engranajes | Generador de engranajes (Design Accelerator) + chaflanes + agujero del eje + chavetero |
| Chaveta, anillo elástico, rodamiento, arandela | Centro de contenido (DIN 6885, DIN 471, SKF 6004, DIN 128) |

## 3. Lista de comprobación: no puede faltar nada
- [ ] Cada **cota** del plano está en un boceto o en una operación.
- [ ] Cada **línea doble** (chaflán) y cada **"NxN°"** tiene su Chaflán.
- [ ] Cada **redondeo** dibujado tiene su Empalme.
- [ ] Cada **agujero**: diámetro, profundidad, pasante o ciego, punta 118°, avellanado o cajeado si lo tiene.
- [ ] Cada **rosca**: exterior con Rosca y chaflán de entrada; interior con Agujero roscado, profundidad de rosca y taladro.
- [ ] Cada **patrón**: número de elementos y ángulo; cada **simetría**.
- [ ] Ranuras, chaveteros, gargantas, puntos de centro y planos de destornillador.
- [ ] Material e iProperties como la pieza de referencia (sin referencia: Part Number = NM, Description = denominación, Material = el del plano).
- [ ] Bocetos totalmente restringidos y **0 cotas que se pisan**.
- [ ] Volumen comprobado (a mano o contra el modelo del profesor).
