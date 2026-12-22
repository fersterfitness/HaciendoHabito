# Dashboard por alumno — etapa 1 (prueba)

Pedido del entrenador (17/12/2026): «Dashboard por alumno — guía de implementación» y «versión unificada» (10 pantallas de diseño).
Regla de la etapa 1: todo es aditivo. No se modifica ninguna pantalla ni función existente; los cambios a lo que ya existe se hablan después, uno por uno. La pestaña Macrociclo es la etapa 2.
`[x]` hecho · `[ ]` pendiente · `[?]` hay que confirmar algo con el entrenador antes.

Rama: `feature/dashboard-alumno` (sin mergear a main).

## Hecho (sin SQL)

- [x] Pantalla nueva `/students/:id/dashboard` (`src/pages/students/dashboard/`), con el botón «Dashboard» en la tarjeta de cada alumno de la lista, en el panel lateral y en la ficha completa (22/12: antes estaba solo en la ficha completa y no se encontraba).
- [x] Columna fija: ficha, semáforo con su motivo y umbrales editables (se guardan en el navegador), tareas con este alumno (las mismas `trainer_tasks` del Inicio) y alertas.
- [x] Selector de período: Día, Semana (de la rutina si hoy cae en una, si no calendario; dice cuál usa), Mes, Año y Rutina, con flechas para ir hacia atrás. Los días sin dato son huecos y los promedios los ignoran.
- [x] Resumen: indicadores con variación contra el período anterior, estrés/molestias/esfuerzo (con «molestias una semana después»), figura muscular, comparación con la rutina anterior y últimos eventos.
- [x] Rutina: días terminados, series completadas, esfuerzo contra la rutina anterior, fase, esfuerzo planificado contra real (por día y por ejercicio), duración (vacía hasta que exista el dato), semanas y días, feedback por ejercicio.
- [x] Bienestar: indicadores, variables por separado o índice combinado (pesos editables), mapa de calor de 14 días, zonas de dolor con racha y ejercicios de esos días, ciclo y rendimiento (con RM estimado relativo por fase), otros.
- [x] Fuerza y volumen: mapa muscular por semana, series por músculo semana a semana con la franja de rango, RM estimado (Epley) contra el último test con banda de ±5 % y aviso sostenido, carga por ejercicio.
- [x] Cuerpo y nutrición, Línea de tiempo (con filtros por tipo) y Notas y cierre (promedios contra la rutina anterior, feedback final, PDF enviados, sugerencias, notas).
- [x] Lógica con tests en `src/lib/studentDashboard/` (24 tests).

## Probado

- Con datos simulados en escritorio (1440 px): Resumen, Bienestar y Fuerza y volumen se ven bien y sin errores.
- [x] Mirar en pantalla Rutina, Cuerpo y nutrición, Línea de tiempo y Notas y cierre (datos simulados, 1440 px).
- [x] Probar en celular (360 px): las siete pestañas, sin desborde horizontal.
- [ ] Probar en tablet.
- Corregido al mirarlas (17/12): en la v2 «mejoró» salía en verde flúor y «empeoró» en verde oscuro, así que todo parecía verde; ahora mejoró usa `status-ok-ink` y empeoró `status-expired`. El «10» del eje de los gráficos de barras se cortaba. Las fechas de la línea de tiempo decían «16 De Diciembre». Las sugerencias del cierre miraban la semana de descarga (todo «por debajo del rango»): ahora miran la última semana de carga. Peso: «en el período» cuando mostraba todo el historial, y «sin período anterior» en el peso objetivo. Feedback por ejercicio ilegible en celular. En celular la ficha queda arriba y tareas y alertas pasan debajo de las pestañas.
- [ ] Probar con un alumno real (por ejemplo en un deploy de preview de la rama).

## Pendiente de la etapa 1

- [x] Semáforo también en la lista de alumnos (confirmado 17/12): punto de color al lado del nombre en las tarjetas de la v2 (`StudentCardsV2`), con el motivo al pasar el mouse. Mismas reglas y umbrales que la ficha (`listLights.ts`, con tests). Carga liviana: solo la rutina activa de cada alumno y sus pagos pendientes. La v1 no cambia.
- [x] Hábitos en Bienestar (`habits`, `habit_logs`, `student_habit_selections`): cumplimiento por hábito en el período contra el anterior, cuadrícula de 14 días y cruce con el chequeo diario (días con la mitad de los hábitos o más contra el resto, mínimo 2 días de cada lado). Cuenta desde que tiene el hábito asignado y nunca días futuros. Los hábitos que ya no tiene asignados no cuentan en el cumplimiento: aparecen aparte con su último registro. Lógica con tests en `habits.ts`.
- [x] Duración del entrenamiento, SQL: `supabase/migrations/20261217120000_duracion_entrenamiento.sql` (columna `routine_day_logs.duration_min`, de 1 a 600, opcional, y función nueva `save_shared_day_duration` para guardarla desde el link del alumno; solo en días cerrados como terminados). No cambia `save_shared_day_status`. **Corrido en Supabase el 17/12** (probado antes en un Postgres local: corre dos veces sin error y rechaza minutos fuera de rango y días no terminados). El dashboard ignora los minutos de un día que el alumno deshizo.
- [x] Duración, campo en la app del alumno (confirmado 17/12): «¿Cuántos minutos entrenaste? (opcional)» al tocar «Terminé». Se guarda aparte con `save_shared_day_duration`: si falla (por ejemplo, sin correr el SQL), el día queda cerrado igual. El resumen del día muestra los minutos.
- [x] Auditoría, SQL: `supabase/migrations/20261217130000_auditoria_rutinas_pagos_notas.sql`. Función nueva `hh_audit_row` y triggers en `routines`, `income`, `student_routine_notes` y `coach_note_items`: registra altas, bajas y, en los cambios, solo los campos que cambiaron (si solo cambió `updated_at`, no registra). Guarda usuario e IP. Si falla, el cambio original se guarda igual. Probado en un Postgres local con tablas de prueba. `audit_logs` no se modifica (columnas y política `audit_logs_admin_select` tal como están). **Corrido en Supabase el 17/12** y verificado: los 4 triggers activos y un cambio de prueba en una nota quedó registrado (deshecho con rollback).
- [x] Auditoría de semanas, días y ejercicios (pedido 17/12), SQL: `supabase/migrations/20261217140000_auditoria_semanas_dias_ejercicios.sql`. Triggers en `routine_blocks`, `routine_days` y `routine_exercises` con la misma función, más un índice en `audit_logs` por tabla y registro. Genera bastantes más registros (armar o borrar una rutina registra cada ejercicio). **Corrido en Supabase el 17/12.**
- [ ] Confirmar copias de seguridad automáticas en Supabase. No borrar `income_backup_20261119`.
- [x] `VITE_PUBLIC_INTAKE_SECRET` (17/12): confirmado que el valor estaba escrito en el JS de producción. La app ya no lo lee ni manda `x-intake-secret` (`submitPublicIntake.ts`, `webIntakeAccess.ts`), con un test para que no vuelva.
- [x] Servicios (19/12): en Supabase `INTAKE_REQUIRE_SECRET=false` e `INTAKE_SECRET` nuevo; en Vercel borrada `VITE_PUBLIC_INTAKE_SECRET`. En Vercel no hay `INTAKE_SECRET` ni `ANAMNESIS_LINK_SECRET`, así que `api/anamnesis-status` no exige firma y solo acepta links emitidos desde la app (`public_link_issued_at`). **No agregar `ANAMNESIS_LINK_SECRET` en Vercel** sin alinear antes la firma con la función de Supabase `generate-anamnesis-link`: se cortarían todos los links.
- [ ] Redeploy en Vercel y probar formulario público y un link de anamnesis nuevo.
- [ ] Antes de mergear: `npx tsc -b`, `npx eslint .`, `node scripts/check-design-tokens.mjs` (no debe decir SUBIÓ), `npx vitest run`, `npx vite build`.

## Decisiones tomadas

- No se crearon las vistas `student_daily_metrics` ni `student_weekly_volume`: se calcula en el navegador con las tablas que ya existen, así no hace falta correr SQL para probar. Si con datos reales es lento, se pasan a vistas con `security_invoker = true`.
- Semáforo: 3 días sin cargar = amarillo, 5 = rojo; molestias subiendo 3 registros seguidos, estrés 4 o más 3 registros seguidos, cumplimiento de la última semana terminada menor a 66 % y pago pendiente (tabla `income`, estado pendiente con fecha hasta hoy) = amarillo. Dos amarillos juntos = rojo. Sin rutina activa = gris.
- Las rachas de dolor y de estrés cuentan registros seguidos del alumno, no días de calendario (entrena 3 o 4 veces por semana).
- Rutinas preestablecidas: las rutinas sin `student_id` no entran (el dashboard filtra por alumno). Las 3 «activas» sin alumno que encontró la guía son rutinas de la biblioteca, no un error de la asignación.
- El check-in semanal viejo no se retiró: modifica pantallas existentes y queda para después de la etapa 1.
- [?] Fase del ciclo estimada (menstrual 1-5, ovulación = largo − 14 ± 1). Confirmar con el entrenador si le sirve así.
