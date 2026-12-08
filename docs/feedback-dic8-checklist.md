# Correcciones del entrenador — 08/12/2026

Documentos: «CON + URGENCIA.docx» (circuitos en la app del alumno) y «CORRECIONES EN APP.docx» (calendario principal, enlazar rutinas, pantalla dividida, Comparar).
`[x]` hecho · `[ ]` pendiente · `[?]` hay que confirmar algo con el entrenador antes.

## Urgente

- [x] (U1) En la app del alumno los circuitos se desarman: en el editor se ve «Sillón de cuádriceps + Crunch reverso + Sentadilla sumo» juntos y en el link el sillón sale suelto entre otros ejercicios.
  - Causa: el editor y el PDF juntan todos los ejercicios del mismo circuito aunque en el orden guardado no estén seguidos (pasa al agregar o mover un ejercicio del circuito después); el link solo juntaba los que estaban seguidos.
  - 08/12 hecho: el link agrupa igual que el editor y el PDF. Test con el caso de la captura. Sin SQL.

## Calendario

- [x] (1) Un solo calendario principal con varias formas de verlo; la estructura del macrociclo tiene que verse junto con la línea de siempre para ver cómo avanza el alumno.
  - 08/12 hecho: en «Línea general» el macrociclo (macro, mesos, notas, hitos) y lo de antes y después van en la misma línea. «Todo el camino» suma las rutinas anteriores y las que siguen (sin mesociclo, con su volumen, RPE y etapa vieja); «Este macrociclo» muestra solo sus semanas. Abre en la semana de hoy.
- [x] (2) Sacar la pestaña «Calendario» (dejar «Mes a mes»); los dolores y lo de esa pantalla, en el principal o como una vista más amplia.
  - 08/12 hecho: quedan «Línea general» y «Mes a mes». El calendario anual pasa a ser la vista «Amplia (año)» de la Línea general. En la vista normal hay filas nuevas «Entrenó» (días terminados por semana) y «Molestias» (lo que marcó el alumno).
- [x] (3) Enlazar la rutina a un macrociclo al crearla, para ir construyendo el camino.
  - 08/12 hecho: en la rutina nueva (y al editar), «Enlazar a un macrociclo» lista «Macrociclo › Mesociclo»; al elegir uno pone la fecha de inicio en la primera semana libre de ese mesociclo y la duración en las semanas que le quedan. Abajo dice en qué parte del macrociclo queda la fecha. Sin SQL: el enlace es por fecha.
- [x] (4) Pantalla dividida: ver el calendario mientras arma la rutina, como cuando compara.
  - 08/12 hecho: en el calendario, «Al lado de la rutina» lo acopla a la izquierda de la rutina; «Pantalla completa» lo vuelve a abrir grande. Solo en pantallas anchas.
- [x] (5) Comparar: tiene que verse todo lo que anotó el alumno en la rutina anterior.
  - 08/12 hecho: además de kilos, notas, chequeos, cierre del día y molestias, salen todas las respuestas de los check-ins de esas fechas y la revisión del mes de esa rutina. Lo del link (kilos por serie, días cerrados) solo existe desde el 13/11/2026: las rutinas anteriores no lo tienen y no se puede recuperar.

Sin SQL nuevo. Todo probado con datos simulados; falta que lo pruebe Tomi con alumnos reales.
