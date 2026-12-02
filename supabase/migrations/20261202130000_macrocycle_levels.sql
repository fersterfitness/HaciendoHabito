-- Mapa de niveles del alumno (feedback nov27, tanda 5): cada rutina es un nivel (mesociclo) y se
-- completa al cerrar todas sus semanas. El entrenador le pone el nombre que ve el alumno.
-- 1) routines.level_name: nombre del nivel (vacío = el nombre de la rutina).
-- 2) El link del alumno trae level_name de la rutina vigente y, en el historial, level_name y
--    cuántas semanas tiene cada rutina y cuántas cerró (todas sus días con ejercicios cerrados).
-- Correr después de 20261128130000_rutinas_borrador_fechas_historial.sql. No borra datos.

ALTER TABLE public.routines ADD COLUMN IF NOT EXISTS level_name text
  CHECK (level_name IS NULL OR char_length(level_name) <= 80);

COMMENT ON COLUMN public.routines.level_name IS 'Nombre del nivel que ve el alumno en su mapa (NULL = nombre de la rutina).';

CREATE OR REPLACE FUNCTION public.shared_routine_payload(p_token text, p_routine_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share public.routine_shares%ROWTYPE;
  v_first_name text;
  v_email text;
  v_gender text;
  v_pro_name text;
  v_pro_phone text;
  v_routine public.routines%ROWTYPE;
  v_blocks jsonb;
  v_form_id uuid;
  v_form_token uuid;
  v_period date;
  v_done boolean := false;
  v_current uuid;
  v_history jsonb;
BEGIN
  IF p_token IS NULL OR length(p_token) < 16 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_share FROM public.routine_shares WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT split_part(trim(s.full_name), ' ', 1), s.email, s.gender INTO v_first_name, v_email, v_gender
    FROM public.students s WHERE s.id = v_share.student_id;

  SELECT p.full_name, p.phone INTO v_pro_name, v_pro_phone
    FROM public.profiles p WHERE p.id = v_share.owner_id;

  -- Rutina vigente: la activa o por vencer más reciente; si no hay, la última que no esté completada.
  -- Las guardadas sin activar (borrador) no las ve el alumno.
  SELECT r.id INTO v_current
    FROM public.routines r
   WHERE r.owner_id = v_share.owner_id AND r.student_id = v_share.student_id
     AND r.status::text <> 'borrador'
   ORDER BY (r.status::text IN ('activa', 'por_vencer')) DESC, (r.status::text <> 'completada') DESC,
            r.start_date DESC NULLS LAST, r.created_at DESC
   LIMIT 1;

  -- Con p_routine_id: una rutina anterior del historial (solo para ver).
  SELECT * INTO v_routine
    FROM public.routines r
   WHERE r.id = coalesce(p_routine_id, v_current)
     AND r.owner_id = v_share.owner_id AND r.student_id = v_share.student_id
     AND r.status::text <> 'borrador';
  IF p_routine_id IS NOT NULL AND NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Historial: las otras rutinas del alumno con este entrenador, la más nueva primero.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', h.id, 'name', h.name, 'objective', h.objective, 'status', h.status,
           'start_date', h.start_date, 'end_date', h.end_date,
           'days_done', (SELECT count(*) FROM public.routine_day_logs l WHERE l.routine_id = h.id AND l.status = 'done'),
           'level_name', h.level_name,
           'weeks_total', (SELECT count(*) FROM public.routine_blocks b
                            WHERE b.routine_id = h.id
                              AND EXISTS (SELECT 1 FROM public.routine_days d
                                           WHERE d.block_id = b.id
                                             AND EXISTS (SELECT 1 FROM public.routine_exercises e WHERE e.day_id = d.id))),
           'weeks_done', (SELECT count(*) FROM public.routine_blocks b
                            WHERE b.routine_id = h.id
                              AND EXISTS (SELECT 1 FROM public.routine_days d
                                           WHERE d.block_id = b.id
                                             AND EXISTS (SELECT 1 FROM public.routine_exercises e WHERE e.day_id = d.id))
                              AND NOT EXISTS (SELECT 1 FROM public.routine_days d
                                               WHERE d.block_id = b.id
                                                 AND EXISTS (SELECT 1 FROM public.routine_exercises e WHERE e.day_id = d.id)
                                                 AND NOT EXISTS (SELECT 1 FROM public.routine_day_logs l
                                                                  WHERE l.routine_day_id = d.id AND l.status IS NOT NULL))))
         ORDER BY h.start_date DESC NULLS LAST, h.created_at DESC), '[]'::jsonb)
    INTO v_history
    FROM (SELECT * FROM public.routines r
           WHERE r.owner_id = v_share.owner_id AND r.student_id = v_share.student_id
             AND r.status::text <> 'borrador' AND r.id IS DISTINCT FROM v_current
           ORDER BY r.start_date DESC NULLS LAST, r.created_at DESC
           LIMIT 24) h;

  IF FOUND THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', b.id,
             'name', b.name,
             'start_date', b.start_date,
             'end_date', b.end_date,
             'days', (
               SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'id', d.id,
                        'day_name', d.day_name,
                        'muscle_focus', d.muscle_focus,
                        'warmup_notes', d.warmup_notes,
                        'exercises', (
                          SELECT coalesce(jsonb_agg(jsonb_build_object(
                                   'id', e.id,
                                   'name', x.name,
                                   'sets', e.sets,
                                   'reps_min', e.reps_min,
                                   'reps_max', e.reps_max,
                                   'reps_scheme', e.reps_scheme,
                                   'weight_kg', e.weight_kg,
                                   'rir', e.rir,
                                   'rpe', e.rpe,
                                   'rest_seconds', e.rest_seconds,
                                   'tempo', e.tempo,
                                   'percent_rm', e.percent_rm,
                                   'technical_notes', e.technical_notes,
                                   'is_superset', e.is_superset,
                                   'superset_group', e.superset_group,
                                   'video_url', coalesce(nullif(e.video_url, ''), x.video_url),
                                   'image_url', x.image_url,
                                   'logs', (
                                     SELECT coalesce(jsonb_agg(jsonb_build_object(
                                              'set', l.set_number, 'completed', l.completed, 'weight_kg', l.weight_kg, 'reps', l.reps
                                            ) ORDER BY l.set_number), '[]'::jsonb)
                                       FROM public.routine_exercise_logs l
                                      WHERE l.routine_exercise_id = e.id)
                                 ) ORDER BY e.sort_order), '[]'::jsonb)
                            FROM public.routine_exercises e
                            LEFT JOIN public.exercise_library x ON x.id = e.exercise_id
                           WHERE e.day_id = d.id)
                      ) ORDER BY d.sort_order), '[]'::jsonb)
                 FROM public.routine_days d
                WHERE d.block_id = b.id)
           ) ORDER BY b.sort_order), '[]'::jsonb)
      INTO v_blocks
      FROM public.routine_blocks b
     WHERE b.routine_id = v_routine.id;
  END IF;

  -- Feedback semanal: el formulario activo con la plantilla semanal del entrenador.
  SELECT f.id, f.public_token INTO v_form_id, v_form_token
    FROM public.check_in_forms f
   WHERE f.owner_id = v_share.owner_id
     AND f.is_active
     AND f.public_token IS NOT NULL
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(f.questions, '[]'::jsonb)) q WHERE q->>'key' = 'week_status')
   ORDER BY f.created_at DESC
   LIMIT 1;

  IF v_form_id IS NOT NULL THEN
    v_period := public.hh_check_in_period(v_form_id, '{}'::jsonb);
    SELECT EXISTS (
      SELECT 1
        FROM public.check_in_responses r
        JOIN public.check_in_invites i ON i.id = r.invite_id
       WHERE i.form_id = v_form_id AND i.student_id = v_share.student_id AND r.period_start = v_period
    ) INTO v_done;
  END IF;

  RETURN jsonb_build_object(
    'student_first_name', coalesce(v_first_name, ''),
    'student_gender', v_gender,
    'professional_name', v_pro_name,
    'professional_phone', v_pro_phone,
    'routine', CASE WHEN v_routine.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_routine.id,
      'name', v_routine.name,
      'status', v_routine.status,
      'objective', v_routine.objective,
      'start_date', v_routine.start_date,
      'end_date', v_routine.end_date,
      'updated_at', v_routine.updated_at,
      'level_name', v_routine.level_name,
      'blocks', coalesce(v_blocks, '[]'::jsonb)) END,
    'feedback', CASE WHEN v_form_token IS NULL THEN NULL ELSE jsonb_build_object(
      'public_token', v_form_token,
      'email', v_email,
      'gender', v_gender,
      'period', v_period,
      'done', v_done) END,
    'history', coalesce(v_history, '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.shared_routine_payload(text, uuid) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
