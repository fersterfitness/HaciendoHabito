# Correcciones del entrenador — 12/12/2026

Documento: «CORRECIONES EN APP.docx» (16 puntos).
`[x]` hecho · `[ ]` pendiente · `[?]` hay que confirmar algo con el entrenador antes.

## SQL a correr (en este orden)

1. `20261212120000_completada_con_feedback.sql` (punto 11)
2. `20261212130000_machete_alumno.sql` (punto 8)
3. `20261212140000_rutinas_encadenadas.sql` (puntos 9 y 15; va después del 1)

## Ficha y rutinas

- [x] (1) Las casillas de la semana tienen que marcarse con check cuando el alumno termina los días de esa semana.
  - 12/12 hecho: en la ficha del alumno y en la lista de rutinas, la semana con todos sus días cerrados como «terminado» desde el link sale con check (además del check-in semanal de antes). Sin SQL.
- [x] (2) Al cambiar un ejercicio (por ejemplo en una rutina copiada), poder cambiarlo en todas las demás semanas.
  - 12/12 hecho: después de «Cambiar ejercicio», si se repite en la rutina pregunta «¿Cambiarlo también en las otras semanas?». Cada fila conserva sus series, repeticiones y notas.
- [x] (5) Notas en las rutinas preestablecidas igual que al armar para un alumno.
- [x] (6) Sacar las notas de arriba del ejercicio y dejar solo las de abajo.
  - 12/12 hecho (5 y 6): el ejercicio ya no tiene «+ Nota para el alumno»; queda solo el campo de abajo («Notas para el alumno (las ve en su app)»), que es el mismo en las preestablecidas. Las notas que ya estaban cargadas por arriba se siguen viendo para editarlas o borrarlas. La nota del circuito para el alumno sigue igual.
- [x] (7) Poner circuitos y métodos en el buscador de ejercicios.
  - 12/12 hecho: arriba del buscador, «Pegar circuito o preestablecido» y «Agregar con método» (el ejercicio que elijas entra con ese método aplicado).
- [x] (8) Machete del alumno: aclaraciones generales de la rutina, en PDF y en la app.
  - 12/12 hecho: en la rutina, «Agregar machete del alumno» (se guarda al salir del campo) y «Bajar PDF». El alumno lo ve arriba de todo en su link, en «Machete». Se copia al asignar una preestablecida. SQL 2.
- [x] (10) Comparar también el progreso por semana, estrés, dolores y demás.
  - 12/12 hecho: pestaña «Progreso por semana» en Comparar. Resumen lado a lado (días por semana, esfuerzo, energía, sueño, estrés, dolores, etc.; en verde lo que mejoró) y la grilla semana a semana de cada rutina. Usa lo que el alumno responde en el link (desde el 13/11/2026).
- [x] (11) La rutina no se marca completada hasta que el alumno manda el feedback final.
  - 12/12 hecho: el check-in «Terminé mi mes» ya no la completa sola; queda completada cuando el alumno manda la devolución final desde el link. Al activar otra rutina, las anteriores sin feedback quedan «Vencida». Se puede seguir marcando a mano. SQL 1.

## App del alumno

- [x] (3) Descanso y notas más grandes.
  - 12/12 hecho: el descanso va en una franja grande arriba del ejercicio y las notas con letra más grande. Además: «Descanso 3 s» era un error de lectura (un número solo se tomaba como segundos). Ahora «3» = 3 min y «2-3´» o «1´30-2´» se leen bien.
- [x] (4) Que el alumno sepa que el ejercicio tiene notas sin abrirlo.
  - 12/12 hecho: cerrado dice «Tiene notas · tocá para ver los detalles». No se abre solo: con varios ejercicios abiertos la lista queda larguísima.
- [x] (12) Contador de descanso en la app según el tiempo asignado.
  - 12/12 hecho: arranca solo al tildar una serie (eso ya estaba) y ahora también con «Contar 2:00» en la franja del descanso. Vibra al terminar (en iPhone no se puede vibrar).
- [x] (13) Recordatorio de tomar agua cada algunos ejercicios.
  - 12/12 hecho: al terminar los ejercicios 3, 6, 9… aparece «Llevás N ejercicios: tomá un poco de agua» por unos segundos.
- [x] (14) Que se vea bien en todos los celulares, o tener opciones de vista.
  - 12/12 hecho: probado a 320, 360 y 390 px sin nada que se salga de la pantalla. Botón «Aa» arriba para elegir la vista: normal, grande o compacta (queda guardada en ese celular). [?] Si algún alumno lo sigue viendo mal, pedir captura y modelo de celular.

## Preestablecidas y macrociclo

- [x] (9) Las preestablecidas no tienen fechas; al asignarlas se cargan solas y una rutina va detrás de la otra sin desarmar el mesociclo.
  - 12/12 hecho: el calendario de la preestablecida muestra S1, S2… sin fechas, y el formulario de la preestablecida ya no pide fecha de inicio. Las rutinas asignadas desde un macrociclo quedan encadenadas: si la activa se corre (arrancó otro día, se activó más tarde, se alargó), las que siguen se corren igual; cuando el alumno manda el feedback final, la siguiente se activa sola (arranca ese día y se acomoda al primer día que entrene). SQL 3.
- [x] (15) Crear macrociclos en las preestablecidas y asignarlos a cada alumno junto con sus rutinas.
  - 12/12 hecho: «Asignar a alumno» en cada macrociclo de las preestablecidas (y «Asignar el macrociclo entero» en «Asignar preestablecida» de la ficha). Crea todas las rutinas en orden con la variante que elijas y el macrociclo con sus mesociclos en el calendario del alumno. Si el alumno ya tiene una rutina activa, arranca cuando esa termina. Después se modifica por alumno como cualquier rutina.
- [x] (16) Crear macrociclos en la misma pantalla, sin el botón «Nuevo macrociclo», separados por título y color.
  - 12/12 hecho: en la Línea general el alta («Nuevo macrociclo»: título, inicio, fecha objetivo y color) queda siempre a la vista debajo de los macrociclos. Sugiere el inicio a continuación del último y un color distinto. El resto de la pantalla no se tocó.

Todo probado con datos simulados; falta que lo pruebe Tomi con alumnos reales.
