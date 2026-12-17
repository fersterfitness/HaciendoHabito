-- Dashboard por alumno (etapa 1): duración del entrenamiento.
-- Aditivo: una columna opcional nueva y una función nueva. No cambia ninguna tabla, política ni
-- función existente; save_shared_day_status sigue igual (su ON CONFLICT no toca esta columna).

ALTER TABLE public.routine_day_logs
  ADD COLUMN IF NOT EXISTS duration_min smallint;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'routine_day_logs_duration_min_check') THEN
    ALTER TABLE public.routine_day_logs
      ADD CONSTRAINT routine_day_logs_duration_min_check CHECK (duration_min IS NULL OR duration_min BETWEEN 1 AND 600);
  END IF;
END $$;

COMMENT ON COLUMN public.routine_day_logs.duration_min IS
  'Minutos que entrenó el alumno ese día (opcional, lo carga al terminar). Carga interna = esfuerzo × minutos.';

-- El alumno guarda los minutos después de cerrar el día como terminado (link de la rutina, sin cuenta).
-- NULL borra el dato. Solo se acepta en un día que ya está cerrado como terminado.
CREATE OR REPLACE FUNCTION public.save_shared_day_duration(p_token text, p_day_id uuid, p_minutes integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share public.routine_shares%ROWTYPE;
  v_routine_id uuid;
  v_rows integer;
BEGIN
  IF p_token IS NULL OR length(p_token) < 16 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_token');
  END IF;
  SELECT * INTO v_share FROM public.routine_shares WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_token');
  END IF;
  IF p_minutes IS NOT NULL AND (p_minutes < 1 OR p_minutes > 600) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_minutes');
  END IF;

  v_routine_id := public.shared_day_routine(v_share.owner_id, v_share.student_id, p_day_id);
  IF v_routine_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  UPDATE public.routine_day_logs
     SET duration_min = p_minutes, updated_at = now()
   WHERE routine_day_id = p_day_id
     AND routine_id = v_routine_id
     AND student_id = v_share.student_id
     AND status = 'done';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'day_not_done');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.save_shared_day_duration(text, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_shared_day_duration(text, uuid, integer) TO anon, authenticated;
