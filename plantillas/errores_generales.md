# Errores generales de Inventor (sirven para cualquier proyecto)
Base de aprendizaje común. Después de cada corrección, si un error comprobado puede repetirse en otros proyectos, se añade aquí (o se suma 1 en «Veces»). La gravedad real la pone la rúbrica de cada proyecto; aquí va solo la habitual.

| Error | Cómo se ve (para alguien que no conoce Inventor) | Cómo se arregla | Gravedad habitual | Veces | Último |
|---|---|---|---|---|---|
| Boceto sin restringir | En el boceto, una línea se puede arrastrar con el ratón y se mueve (debería quedarse quieta). | Poner la cota o la restricción que le falta (horizontal, coincidente, igual…) hasta que el boceto diga «Totalmente restringido» abajo a la derecha. | Medio | 0 | - |
| Boceto sobrerrestringido | Al poner una cota, Inventor avisa de que «sobrerrestringe» o la cota sale entre paréntesis. | Quitar la cota o restricción que sobra. | Medio | 0 | - |
| Cota de referencia (entre paréntesis) | En el boceto hay una cota con el número entre paréntesis, p. ej. (40). | Borrarla: solo deben quedar las cotas necesarias. | Leve | 0 | - |
| Medida distinta del plano | Con Herramientas → Medir, entre dos caras da otro número que el plano. | Cambiar la cota del boceto o la distancia de la operación. | Grave | 0 | - |
| Círculo cortado con extrusión en lugar de Agujero | En el árbol aparece «ExtrusiónN» para hacer un agujero redondo; no aparece «AgujeroN». | Borrar esa extrusión y hacerlo con el comando Agujero. | Medio | 0 | - |
| Agujeros iguales hechos uno a uno | En el árbol hay varios «Agujero» con la misma medida, en vez de un Agujero + un Patrón. | Dejar un Agujero y hacer los demás con Patrón rectangular o circular. | Medio | 0 | - |
| Dos operaciones que podían ser una | Dos extrusiones seguidas, en la misma cara, con la misma medida. | Hacer una sola extrusión con todos los perfiles. | Medio | 0 | - |
| Boceto sin usar | En el árbol hay un «BocetoN» suelto que no está dentro de ninguna operación. | Borrarlo si no sirve. | Leve | 0 | - |
| Operación suprimida o rota | En el árbol, una operación sale en gris (suprimida) o con un símbolo rojo o amarillo (rota). | Arreglarla o borrarla. | Medio | 0 | - |
| Chaflán que falta | En el plano, una línea doble en una esquina o «1x45°»; en el modelo, la esquina está viva. | Añadir un Chaflán con esa medida. | Grave | 0 | - |
| Pieza del plano que falta (también tornillos, arandelas y demás piezas normalizadas) | La lista de piezas del plano pide una pieza (p. ej. «ISO 4762 M6x20») y entre los archivos .ipt del alumno no hay ninguno con ese número, nombre o designación y medida. | Hacer la pieza (o sacarla del Centro de contenido si es de norma, con la designación y medida del plano) y entregarla con las demás. | Grave | 0 | - |
| Pieza de norma hecha a mano | Un tornillo, arandela o rodamiento dibujado por el alumno en vez de sacarlo del Centro de contenido. | Borrarla y colocarla desde el Centro de contenido. | Medio | 0 | - |
| iProperties sin rellenar o mal | Clic derecho en el nombre de la pieza (arriba del árbol) → iProperties: el Número de pieza, la Descripción o el Material no coinciden con el plano o con la referencia. | Escribir el valor correcto en cada pestaña (Proyecto: Número de pieza y Descripción; Física: Material; Resumen: Autor). | Leve | 0 | - |
