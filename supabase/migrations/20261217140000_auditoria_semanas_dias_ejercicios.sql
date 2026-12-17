-- Auditoría de lo que hay dentro de cada rutina: semanas (routine_blocks), días (routine_days) y
-- ejercicios (routine_exercises: series, repeticiones, RIR, RPE, % RM, notas, etc.).
-- Aditivo: solo triggers nuevos. Usa public.hh_audit_row (20261217130000_auditoria_rutinas_pagos_notas.sql),
-- que tiene que estar corrida antes. Mismo criterio: en los cambios guarda solo los campos que cambiaron
-- y nunca bloquea el guardado.
--
-- Ojo con el volumen: armar o duplicar una rutina registra una fila por cada semana, día y ejercicio, y
-- borrar una rutina registra la baja de todo lo que tenía adentro (con sus valores, así queda el historial).

DROP TRIGGER IF EXISTS hh_audit_routine_blocks ON public.routine_blocks;
CREATE TRIGGER hh_audit_routine_blocks
  AFTER INSERT OR UPDATE OR DELETE ON public.routine_blocks
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

DROP TRIGGER IF EXISTS hh_audit_routine_days ON public.routine_days;
CREATE TRIGGER hh_audit_routine_days
  AFTER INSERT OR UPDATE OR DELETE ON public.routine_days
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

DROP TRIGGER IF EXISTS hh_audit_routine_exercises ON public.routine_exercises;
CREATE TRIGGER hh_audit_routine_exercises
  AFTER INSERT OR UPDATE OR DELETE ON public.routine_exercises
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

-- Índice para buscar rápido por tabla y registro (la tabla va a crecer).
CREATE INDEX IF NOT EXISTS audit_logs_table_record_idx ON public.audit_logs (table_name, record_id, created_at DESC);
