-- Feedback 12/12 (9 y 15): macrociclo preestablecido asignado a un alumno. Sus rutinas quedan una detrás de
-- la otra (encadenadas) y el mesociclo no se desarma aunque el alumno arranque otro día o falte:
-- 1) routines.macro_chain: rutina creada desde un macrociclo preestablecido, a la espera de la anterior.
-- 2) Si una rutina activa del alumno corre su fin (arrancó otro día, se activó más tarde, se alargó), las
--    encadenadas que siguen y todavía no arrancaron se corren lo mismo.
-- 3) Cuando el alumno manda el feedback final, la rutina queda completada y la siguiente encadenada se
--    activa sola (arranca hoy y se acomoda al primer día que entrene).
-- Correr después de 20261212120000_completada_con_feedback.sql. No borra datos.

ALTER TABLE public.routines ADD COLUMN IF NOT EXISTS macro_chain boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.routines.macro_chain IS 'Rutina de un macrociclo preestablecido asignado: sigue a la anterior.';

CREATE OR REPLACE FUNCTION public.follow_chained_routines()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_delta integer;
  r record;
BEGIN
  IF NEW.student_id IS NULL OR NEW.status::text = 'borrador' OR OLD.end_date IS NULL OR NEW.end_date IS NULL THEN
    RETURN NEW;
  END IF;
  v_delta := NEW.end_date - OLD.end_date;
  IF v_delta = 0 THEN
    RETURN NEW;
  END IF;
  FOR r IN
    SELECT id FROM public.routines
     WHERE owner_id = NEW.owner_id AND student_id = NEW.student_id AND id <> NEW.id
       AND macro_chain AND status::text = 'borrador'
       AND start_date IS NOT NULL AND start_date > OLD.start_date
  LOOP
    PERFORM public.shift_routine_dates(r.id, v_delta);
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.follow_chained_routines() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS follow_chained_routines ON public.routines;
CREATE TRIGGER follow_chained_routines
  AFTER UPDATE OF start_date, end_date ON public.routines
  FOR EACH ROW EXECUTE FUNCTION public.follow_chained_routines();

-- Igual que en 20261212120000, más la activación de la siguiente rutina encadenada.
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
  v_today date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_next public.routines%ROWTYPE;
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

  -- La siguiente rutina encadenada del macrociclo arranca sola, si no tiene otra activa.
  IF NOT EXISTS (
    SELECT 1 FROM public.routines
     WHERE owner_id = v_share.owner_id AND student_id = v_share.student_id AND status::text IN ('activa', 'por_vencer')
  ) THEN
    SELECT * INTO v_next FROM public.routines
     WHERE owner_id = v_share.owner_id AND student_id = v_share.student_id AND macro_chain AND status::text = 'borrador'
     ORDER BY start_date NULLS LAST, created_at
     LIMIT 1;
    IF FOUND THEN
      UPDATE public.routines
         SET status = 'activa', anchor_first_day = true, last_status_change = now(), completed_at = NULL,
             student_enabled_at = coalesce(student_enabled_at, now())
       WHERE id = v_next.id;
      IF v_next.start_date IS NOT NULL THEN
        PERFORM public.shift_routine_dates(v_next.id, v_today - v_next.start_date);
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.save_shared_month_review(text, uuid, text, integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_shared_month_review(text, uuid, text, integer, boolean) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
