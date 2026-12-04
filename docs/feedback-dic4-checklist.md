# Correcciones del entrenador — 04/12/2026

Documento: «CORRECIONES EN APP.docx» (3 puntos sobre el calendario del macrociclo, con un «prompt» y un boceto v11 de la Línea general, más uno sobre Comparar).
`[x]` hecho · `[ ]` pendiente · `[?]` hay que confirmar algo con el entrenador antes.

## Tanda 1 — Errores de la Línea general

- [x] (1) Ailu, rutina 4: marca la fase de la sexta semana (Descarga o Realización) y no aparece en el calendario; se ven 5 semanas, no la sexta. Causa probable: la rutina arranca el 30/11, así que la sexta semana es la del 4/1/2027. La Línea general (y el calendario) muestran solo las semanas del año elegido (2026), entonces esa semana queda en 2027. Hacer: que la Línea general no corte en el fin de año (que siga mientras haya etapas o rutinas) y que el calendario avise que la rutina sigue en el año siguiente.
- [x] (1b) Visto en su captura: con una etapa por semana los nombres quedan cortados («Adapta…», «Acumu…», «INTENS…») y el MEV/MAV dice «legí un múscul» (no entra «elegí un músculo»). Se arregla con la reestructuración del punto 3 (la etiqueta corta va por semana, el nombre largo en el mesociclo), y mientras tanto acortar el texto.
- [x] (2) «Menús o aclaraciones que remarco: que queden fijos, sin estar flotantes, para que no molesten al mirar lo demás». Confirmado por el entrenador (04/12): es la columna de títulos de la izquierda (Semana, Etapa, Volumen…), que queda pegada y tapa las semanas al desplazar hacia los costados. Hacer: que no flote (se desplaza con el resto).

- 04/12 hecho: la Línea general muestra semanas del año anterior y siguiente cuando una etapa o rutina cruza el fin de año (la sexta semana de Ailu cae el 4/1/2027); la columna de títulos ya no queda pegada; MEV/MAV sin texto cortado.

## Tanda 2 — Comparar rutinas: todo lo que registró el alumno

- [x] (4) Al comparar, en la rutina anterior (izquierda) tiene que salir todo lo que registró el alumno: anotaciones, dolores, molestias, kilos. Hoy salen los kilos, la nota y el esfuerzo por ejercicio y el cierre del día, pero solo existen desde el 13/11 (rutinas anteriores: nada). Falta y sí hay datos:
  - el chequeo de antes de entrenar de cada día (sueño, energía, estrés, molestias, zonas de dolor y su nota, motivo de «no pude entrenar»);
  - un resumen arriba como el de la derecha («Promedio de toda la rutina» y de la semana);
  - para rutinas viejas: los check-ins semanales que respondió entre el inicio y el fin de esa rutina (dolores, molestias, comentarios) y la revisión del mes.
  - 04/12 hecho: en la rutina de la izquierda salen arriba «Promedio de toda la rutina» y «de la semana» (días terminados, sueño, energía, estrés, molestias, esfuerzo), los dolores y molestias que marcó entre el inicio y el fin de esa rutina (chequeo diario y check-ins semanales viejos), y en cada día su chequeo completo, lo que escribió antes de entrenar y el motivo si no entrenó. Kilos, notas y esfuerzo por ejercicio ya estaban. Sin SQL.

## Tanda 3 — Línea general: Macrociclo › Mesociclo › Semana (boceto v11)

Pedido grande. Lo central (de su texto y el boceto):
- Fila **Macrociclo** arriba de todo: un bloque con título editable, color y notas macro (objetivo general, modelo, logística). Fecha de fin opcional (plan abierto para hipertrofia sin competencia).
- Fila **Mesociclo**: bloques con título, color, notas meso y cantidad de semanas (ej. A · Acumulación 6 sem, T · Intensificación 4 sem, R · Realización 2 sem). Se puede crear vacío, sin rutina.
- Fila **Semana**: número relativo al macrociclo y fecha planificada; se recalculan al mover o estirar un mesociclo.
- Fila **Etapa** (micro): etiqueta libre por semana, con el color de su mesociclo (no el de la fase).
- **Volumen** en barras con el color del mesociclo y el valor en un círculo arriba; **RPE** en curva suave con área. Selector de músculo en botones (Todos · Pecho · Espalda · Pierna) que cambia volumen y MEV/MAV.
- **3 niveles de notas** sin mezclar: macro (1), meso (1 por mesociclo), semana (las «+ anotar»: dolor, RPE, sueño, viaje).
- **Hitos**: competencia con fecha (con cuenta regresiva), evento semanal (ej. partido los sábados) y opcional sin fecha (test de 1RM).
- **Todo editable**: renombrar con doble clic, estirar mesociclos arrastrando el borde (las semanas y fechas se corren), mover, partir, unir, duplicar, borrar sin perder las rutinas, deshacer, «+ extender 1 semana».

Respuesta del entrenador (04/12): «capaz que haga todo y de última lo vuelvo a corregir». Va completo, en partes que se suben solas:
- [x] 3a. Modelo y filas: tablas de macrociclos y mesociclos (SQL nuevo), filas Macrociclo + notas macro, Mesociclo + notas meso, Semana relativa, Etapa con color del mesociclo, notas por semana (ya existen: `macrocycle_week_notes`), selector de músculo en botones. Las etapas que ya cargó siguen siendo la etiqueta de cada semana.
- [x] 3b. Edición: renombrar con doble clic, estirar/mover mesociclos arrastrando, extender una semana, partir, unir, duplicar, borrar (preguntando qué hacer con las rutinas), deshacer.
- [x] 3c. Hitos (fecha fija con cuenta regresiva, semanal, opcional) y plan abierto sin fecha de fin.
- [x] 3d. Estética de los gráficos (barras con degradé, valores en círculo, curva suave del RPE).
- 04/12 hecho (3a–3d): en «Línea general» se crea el macrociclo (título, inicio, fecha objetivo opcional) y arriba quedan Macrociclo + notas macro, Mesociclo + notas meso, Semana (número, fecha, ✓ si la completó, hitos), Etapa (etiqueta libre por semana, color del meso; si no tiene, muestra la fase vieja), Volumen (degradé, valor arriba; objetivo manual con * en semanas sin rutina), RPE (curva suave), MEV/MAV por semana del músculo elegido (esta semana o todo el meso), anotaciones por semana y rutinas. Mesociclo: doble clic renombra, borde derecho se arrastra para estirar, arrastrar sobre otro lo reordena, menú con agregar/quitar semana, partir, unir, duplicar, mover, color y borrar; al correr semanas pregunta si correr también las rutinas. Deshacer. Hitos: competencia (con cuenta regresiva), semanal (ej. sáb partido) y opcional sin fecha. Plan abierto = sin fecha objetivo. SQL: 20261204120000_macrocycle_structure.sql. Sin probar con datos reales.

## Tanda 4 — Correcciones generales (agregadas al documento el 04/12)

- [x] (5) «Nota para el alumno» (del ejercicio y del circuito): poder elegir si es solo para ese día de esa semana o si queda fija en todas las semanas.
- [x] (6) En la app del alumno, que los circuitos se distingan (color o algo) para que se dé cuenta de que es un apartado.
  - 04/12 hecho (5): al escribir la nota se elige «Solo esta semana» o «Fija en todas (N)»; la fija se copia al mismo ejercicio (mismo día y ejercicio) o al mismo circuito de cada semana. La nota muestra «en N semanas»; al editarla se cambian todas las copias y al borrarla pregunta si de todas. Sin SQL.
  - 04/12 hecho (6): en el link, el circuito tiene fondo naranja suave, borde naranja y la etiqueta «Circuito» en naranja. Sin probar en un celular.
- [x] (7) Ver la rutina como entrenador desde el link del alumno, sin completar chequeos ni modificar nada (para grabarle un video explicándola). Su idea: mientras no la habilite, la rutina se ve toda desbloqueada y sin chequeos ni encuestas; con un botón «Habilitar al alumno» pasa a ser del alumno y se bloquean las semanas para que las vaya completando.
  - 04/12 hecho (7): las rutinas nuevas arrancan en «modo explicación»: en el link se ven enteras (todas las semanas abiertas), sin chequeo, encuestas ni avisos, y no se puede anotar nada; arriba dice «Tu rutina nueva… cuando la habilite vas a poder anotar». En la rutina del entrenador hay un aviso con «Habilitar al alumno»; habilitada, muestra la fecha y «Volver a modo explicación». Las rutinas que ya existen quedan habilitadas. SQL: 20261204130000_rutina_habilitada.sql.
- [x] (8) Biblioteca de métodos y preestablecidos (circuitos): actualizarlos como el editor de rutinas: RPE por serie, descansos, notas, etc. (capturas de «Editar método» y «Editar preestablecido»). Hecho: descanso en texto (20'' / 2'), «Notas técnicas» y «RPE y plan por serie» (% RM, reps, RPE/RIR por serie) en cada ejercicio del preestablecido y en cada semana del método. Al pegarlo/aplicarlo pasan a la rutina (el kg por serie sale del 1RM del alumno). Sin SQL (va en el JSON).
- [x] (9) Plantillas de macrociclo (Macrociclo › Mesociclo): adaptar su calendario a la nueva estructura y poder borrar los títulos creados (uno se creó sin querer y no se puede borrar). Hecho: el calendario de la plantilla ahora tiene las filas Mesociclo (banda de color con sus semanas), Semana (número y fecha de ejemplo), Etapa (con el color del mesociclo) y las rutinas abajo; la columna de títulos ya no queda pegada. Macrociclo, mesociclo y rutina tienen un tacho para borrarlos con lo que tienen adentro (no toca rutinas ya asignadas; en v2 se borra al toque con «Deshacer»). Sin SQL. Queda afuera: al asignar una plantilla no se crea sola la estructura de mesociclos en la Línea general del alumno.
