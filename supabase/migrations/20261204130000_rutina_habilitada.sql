-- Feedback 04/12 (7): «modo explicación». Mientras el entrenador no habilita la rutina, el link la muestra
-- entera (todas las semanas abiertas), sin chequeos ni encuestas y sin dejar anotar nada, para que pueda
-- grabar el video explicándola. Al tocar «Habilitar al alumno» pasa a ser del alumno y se bloquean las
-- semanas para que las vaya completando.
-- Las rutinas que ya existen quedan habilitadas; las nuevas arrancan sin habilitar.
-- Se puede correr más de una vez (las que se crearon después no se habilitan solas).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'routines' AND column_name = 'student_enabled_at'
  ) THEN
    ALTER TABLE public.routines ADD COLUMN student_enabled_at timestamptz;
    UPDATE public.routines SET student_enabled_at = COALESCE(created_at, now());
  END IF;
END $$;

COMMENT ON COLUMN public.routines.student_enabled_at IS
  'Cuándo el entrenador habilitó la rutina para que el alumno registre (NULL = modo explicación).';

-- Para el link del alumno (sin sesión): ¿esta rutina ya está habilitada?
CREATE OR REPLACE FUNCTION public.shared_routine_enabled(p_token text, p_routine_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_student uuid;
  v_enabled timestamptz;
BEGIN
  IF p_token IS NULL OR length(p_token) < 16 OR p_routine_id IS NULL THEN
    RETURN true;
  END IF;
  SELECT student_id INTO v_student FROM public.routine_shares WHERE token = p_token;
  IF v_student IS NULL THEN
    RETURN true;
  END IF;
  SELECT student_enabled_at INTO v_enabled FROM public.routines WHERE id = p_routine_id AND student_id = v_student;
  IF NOT FOUND THEN
    RETURN true;
  END IF;
  RETURN v_enabled IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.shared_routine_enabled(text, uuid) TO anon, authenticated;
