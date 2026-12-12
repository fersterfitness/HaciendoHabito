-- Feedback 12/12 (11): la rutina no se marca «Completada» hasta que el alumno manda el feedback final
-- (la devolución del mes, que se pide al cerrar todos los días de la última semana).
-- - Al mandar el feedback, su rutina pasa a completada.
-- - Al activar una rutina nueva, las anteriores sin feedback quedan «vencida» (y pasan a completada
--   cuando el alumno lo mande); las que ya lo tienen quedan completadas, como antes.
-- Se puede correr más de una vez.

CREATE OR REPLACE FUNCTION public.save_shared_month_review(
  p_token text,
  p_day_id uuid,
  p_review text,
  p_rating integer,
  p_share_ok boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share public.routine_shares%ROWTYPE;
  v_routine_id uuid;
  v_review text := btrim(coalesce(p_review, ''));
BEGIN
  IF p_token IS NULL OR length(p_token) < 16 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_token');
  END IF;
  SELECT * INTO v_share FROM public.routine_shares WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_token');
  END IF;
  IF char_length(v_review) NOT BETWEEN 3 AND 2000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_review');
  END IF;
  IF p_rating IS NOT NULL AND (p_rating < 1 OR p_rating > 5) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_rating');
  END IF;

  v_routine_id := public.shared_day_routine(v_share.owner_id, v_share.student_id, p_day_id);
  IF v_routine_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  INSERT INTO public.routine_month_reviews (routine_id, owner_id, student_id, review, rating, share_ok)
  VALUES (v_routine_id, v_share.owner_id, v_share.student_id, v_review, p_rating, coalesce(p_share_ok, false))
  ON CONFLICT (routine_id)
  DO UPDATE SET review = excluded.review, rating = excluded.rating, share_ok = excluded.share_ok, updated_at = now();

  -- Con el feedback final, la rutina queda completada.
  UPDATE public.routines
     SET status = 'completada', completed_at = now(), last_status_change = now()
   WHERE id = v_routine_id AND status::text IN ('activa', 'por_vencer', 'vencida');

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.save_shared_month_review(text, uuid, text, integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_shared_month_review(text, uuid, text, integer, boolean) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.activate_routine_draft(p_routine_id uuid)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_r public.routines%ROWTYPE;
  v_today date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_closed integer := 0;
BEGIN
  SELECT * INTO v_r FROM public.routines WHERE id = p_routine_id AND owner_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe la rutina.' USING ERRCODE = '22023';
  END IF;
  IF v_r.status::text <> 'borrador' THEN
    RAISE EXCEPTION 'La rutina ya está activa.' USING ERRCODE = '22023';
  END IF;

  IF v_r.student_id IS NOT NULL THEN
    -- Sin feedback final: vencida (pasa a completada cuando el alumno lo mande).
    UPDATE public.routines r
       SET status = CASE WHEN EXISTS (SELECT 1 FROM public.routine_month_reviews m WHERE m.routine_id = r.id)
                         THEN 'completada'::public.routine_status ELSE 'vencida'::public.routine_status END,
           completed_at = CASE WHEN EXISTS (SELECT 1 FROM public.routine_month_reviews m WHERE m.routine_id = r.id)
                               THEN now() ELSE r.completed_at END,
           last_status_change = now()
     WHERE r.owner_id = auth.uid() AND r.student_id = v_r.student_id AND r.id <> p_routine_id
       AND r.status::text IN ('activa', 'por_vencer');
    GET DIAGNOSTICS v_closed = ROW_COUNT;
  END IF;

  -- Primero activa y después corre las fechas: así las rutinas encadenadas que siguen se corren con ella
  -- (20261212140000_rutinas_encadenadas.sql).
  UPDATE public.routines
     SET status = 'activa', anchor_first_day = true, last_status_change = now(), completed_at = NULL
   WHERE id = p_routine_id;
  IF v_r.start_date IS NOT NULL THEN
    PERFORM public.shift_routine_dates(p_routine_id, v_today - v_r.start_date);
  END IF;
  RETURN v_closed;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_routine_draft(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_routine_draft(uuid) TO authenticated;

-- El check-in con «Terminé mi mes de rutina» ya no la marca completada sola: solo si ya mandó el feedback final.
CREATE OR REPLACE FUNCTION public.apply_check_in_response_side_effects()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_student_id uuid;
  v_owner_id uuid;
  v_student_name text;
  v_gender text;
  v_questions jsonb;
  v_q jsonb;
  v_qid text;
  v_qkey text;
  v_raw jsonb;
  v_txt text;
  v_choice jsonb;
  v_option text;
  v_extra text;
  v_finished boolean := false;
  v_last_week boolean := false;
  v_cycle_date date;
  v_routine_id uuid;
BEGIN
  SELECT i.student_id, f.owner_id, s.full_name, s.gender::text, f.questions
  INTO v_student_id, v_owner_id, v_student_name, v_gender, v_questions
  FROM public.check_in_invites i
  JOIN public.check_in_forms f ON f.id = i.form_id
  JOIN public.students s ON s.id = i.student_id
  WHERE i.id = NEW.invite_id;

  IF v_owner_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_questions IS NOT NULL AND jsonb_typeof(v_questions) = 'array' THEN
    FOR v_q IN SELECT * FROM jsonb_array_elements(v_questions)
    LOOP
      v_qid := v_q->>'id';
      v_qkey := v_q->>'key';
      IF v_qid IS NULL THEN
        CONTINUE;
      END IF;

      v_raw := NEW.responses -> v_qid;
      v_choice := NULL;
      v_option := NULL;
      v_extra := NULL;

      IF v_raw IS NULL OR v_raw = 'null'::jsonb THEN
        CONTINUE;
      END IF;

      IF jsonb_typeof(v_raw) = 'object' THEN
        v_choice := v_raw;
      ELSIF jsonb_typeof(v_raw) = 'string' THEN
        v_txt := v_raw #>> '{}';
        IF v_txt LIKE '{%' THEN
          BEGIN
            v_choice := v_txt::jsonb;
          EXCEPTION WHEN OTHERS THEN
            v_choice := NULL;
          END;
        END IF;
      END IF;

      IF v_choice IS NOT NULL THEN
        v_option := v_choice->>'option';
        v_extra := nullif(trim(both from coalesce(v_choice->>'extra', '')), '');
      END IF;

      IF v_qkey = 'week_status' AND v_option = 'finished' THEN
        v_finished := true;
      END IF;

      IF v_qkey = 'week_status' AND v_option = 'last_week' THEN
        v_last_week := true;
      END IF;

      IF v_qkey = 'cycle'
         AND coalesce(v_gender, '') = 'F'
         AND v_option IS NOT NULL
         AND v_option <> '__skip'
         AND v_extra IS NOT NULL
         AND v_extra ~ '^\d{4}-\d{2}-\d{2}$'
      THEN
        BEGIN
          v_cycle_date := v_extra::date;
        EXCEPTION WHEN OTHERS THEN
          v_cycle_date := NULL;
        END;
      END IF;
    END LOOP;
  END IF;

  IF NOT v_finished AND NOT v_last_week AND NEW.responses IS NOT NULL AND jsonb_typeof(NEW.responses) = 'object' THEN
    FOR v_raw IN SELECT value FROM jsonb_each(NEW.responses)
    LOOP
      v_choice := NULL;
      v_option := NULL;
      IF v_raw IS NULL OR v_raw = 'null'::jsonb THEN
        CONTINUE;
      END IF;
      IF jsonb_typeof(v_raw) = 'object' THEN
        v_choice := v_raw;
      ELSIF jsonb_typeof(v_raw) = 'string' THEN
        v_txt := v_raw #>> '{}';
        IF v_txt LIKE '{%' THEN
          BEGIN
            v_choice := v_txt::jsonb;
          EXCEPTION WHEN OTHERS THEN
            v_choice := NULL;
          END;
        END IF;
      END IF;
      IF v_choice IS NOT NULL THEN
        v_option := v_choice->>'option';
      END IF;
      IF v_option = 'finished' THEN
        v_finished := true;
      ELSIF v_option = 'last_week' THEN
        v_last_week := true;
      END IF;
    END LOOP;
  END IF;

  BEGIN
    IF v_cycle_date IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1
        FROM public.menstrual_cycles mc
        WHERE mc.student_id = v_student_id
          AND mc.cycle_start_date = v_cycle_date
      ) THEN
        INSERT INTO public.menstrual_cycles (owner_id, student_id, cycle_start_date, cycle_length, notes)
        VALUES (v_owner_id, v_student_id, v_cycle_date, 28, 'Desde check-in semanal');
      END IF;
    END IF;

    IF v_finished THEN
      SELECT r.id INTO v_routine_id
      FROM public.routines r
      WHERE r.student_id = v_student_id
        AND r.owner_id = v_owner_id
        AND r.status IN ('activa', 'por_vencer')
      ORDER BY r.updated_at DESC
      LIMIT 1;

      IF v_routine_id IS NOT NULL
         AND EXISTS (SELECT 1 FROM public.routine_month_reviews m WHERE m.routine_id = v_routine_id) THEN
        UPDATE public.routines
        SET status = 'completada', updated_at = now()
        WHERE id = v_routine_id;
      END IF;
    END IF;

    INSERT INTO public.notifications (user_id, type, title, body, linked_table, linked_id)
    VALUES (
      v_owner_id,
      'form_recibido',
      left(
        CASE
          WHEN v_last_week THEN 'Última semana · ' || coalesce(v_student_name, 'Alumno')
          ELSE 'Check-in · ' || coalesce(v_student_name, 'Alumno')
        END,
        200
      ),
      left(
        CASE
          WHEN v_finished THEN 'Terminó el mes de rutina. Queda completada cuando mande el feedback final desde su link. Pedí la foto del registro de progreso.'
          WHEN v_last_week THEN 'Está en su última semana. Renová la rutina antes de que se quede sin plan.'
          ELSE 'Nueva respuesta del formulario semanal.'
        END,
        500
      ),
      'students',
      v_student_id
    );

    IF v_finished THEN
      INSERT INTO public.notifications (user_id, type, title, body, linked_table, linked_id)
      VALUES (
        v_owner_id,
        'form_recibido',
        left('Feedback mensual · ' || coalesce(v_student_name, 'Alumno'), 200),
        'El alumno marcó «Terminé mi mes de rutina». Pedile el feedback mensual y la foto del registro de progreso.',
        'students',
        v_student_id
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;
