-- Tareas propias del entrenador: fecha límite y «En progreso».
-- Solo suma dos columnas vacías a trainer_tasks: no cambia ni borra lo cargado. Se puede correr más de una vez.
-- Pendiente = sin started_at ni done_at · En progreso = con started_at y sin done_at · Hecha = con done_at.

ALTER TABLE public.trainer_tasks
  ADD COLUMN IF NOT EXISTS due_on date,
  ADD COLUMN IF NOT EXISTS started_at timestamptz;

COMMENT ON COLUMN public.trainer_tasks.due_on IS 'Fecha límite elegida por el entrenador. Vacía = sin fecha.';
COMMENT ON COLUMN public.trainer_tasks.started_at IS 'Cuándo la puso «En progreso». Vacía = todavía no la empezó.';

NOTIFY pgrst, 'reload schema';
