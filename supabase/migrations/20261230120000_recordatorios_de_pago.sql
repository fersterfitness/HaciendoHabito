-- Recordatorios de pago en la app del alumno (pedido del entrenador, 30/12/2026).
--
-- Qué cambia: get_shared_student_extras (la función de solo lectura que ya usa el link del alumno) devuelve
-- cuatro datos más dentro de «payment»:
--   plan_loaded   si el alumno tiene un plan cargado o contratado desde la web. A los que siguen con un plan
--                 viejo sin cargar, y a los bonificados, no se les muestra ningún aviso.
--   plan_since    desde cuándo: no se reclama una fecha anterior al comienzo del plan.
--   last_paid_on  fecha del último cobro registrado (o del pago confirmado de la web).
--   due_on        vencimiento, solo cuando el plan no se paga todos los meses.
--
-- Qué no cambia: no crea tablas, no modifica ni borra datos, y no muestra montos ni nombres de planes.
-- Todo lo demás de la función queda igual que en 20261116120000. Se puede correr más de una vez.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_shared_student_extras(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share public.routine_shares%ROWTYPE;
  v_today date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_from integer;
  v_to integer;
  v_exempt boolean;
  v_paid boolean;
  v_last_paid date;
  v_period text;
  v_plan_start date;
  v_plan_end date;
  v_web boolean;
  v_web_since date;
  v_web_paid date;
  v_loaded boolean;
  v_due date;
BEGIN
  IF p_token IS NULL OR length(p_token) < 16 THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_share FROM public.routine_shares WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT s.payment_day_from, s.payment_day_to, s.payment_exempt
    INTO v_from, v_to, v_exempt
    FROM public.students s WHERE s.id = v_share.student_id;

  SELECT EXISTS (
    SELECT 1 FROM public.income i
     WHERE i.student_id = v_share.student_id
       AND i.status = 'cobrado'
       AND i.income_date >= date_trunc('month', v_today)::date
       AND i.income_date < (date_trunc('month', v_today) + interval '1 month')::date
  ) INTO v_paid;

  SELECT max(i.income_date) INTO v_last_paid
    FROM public.income i
   WHERE i.student_id = v_share.student_id AND i.status = 'cobrado' AND i.income_date <= v_today;

  -- Plan asignado en la ficha. Los planes viejos vencieron todos antes de esta fecha (el último, el 28/11/2026):
  -- a esos alumnos no se les marca nada hasta que el entrenador les cargue el plan de nuevo.
  SELECT a.billing_period, a.start_date, a.end_date
    INTO v_period, v_plan_start, v_plan_end
    FROM public.student_plan_assignments a
   WHERE a.student_id = v_share.student_id
     AND a.payment_status <> 'cancelled'
     AND a.end_date >= DATE '2026-12-30'
   ORDER BY a.end_date DESC, a.created_at DESC
   LIMIT 1;

  -- Plan mensual contratado en la web y enlazado a este alumno. El pago puede estar confirmado en la solicitud o
  -- solo registrado en Finanzas. Los de varios meses necesitan el plan asignado: la solicitud no dice cuándo
  -- vencen, y no se inventa la fecha.
  SELECT count(*) > 0,
         min((q.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date),
         max((q.pago_confirmado_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date)
    INTO v_web, v_web_since, v_web_paid
    FROM public.marketplace_requests q
   WHERE q.student_id = v_share.student_id
     AND q.estado <> 'descartada'
     AND q.plan_duracion = 'mensual';

  v_loaded := NOT coalesce(v_exempt, false) AND (v_period IS NOT NULL OR v_web);
  IF v_period IS NOT NULL AND (v_period <> 'monthly' OR coalesce(v_to, v_from) IS NULL) THEN
    v_due := v_plan_end;
  END IF;

  RETURN jsonb_build_object(
    'today', v_today,
    'cycles', coalesce((
      SELECT jsonb_agg(x.cycle_start_date ORDER BY x.cycle_start_date DESC)
        FROM (SELECT c.cycle_start_date FROM public.menstrual_cycles c
               WHERE c.student_id = v_share.student_id ORDER BY c.cycle_start_date DESC LIMIT 12) x
    ), '[]'::jsonb),
    'on_pill', coalesce((SELECT cs.on_pill FROM public.student_cycle_settings cs WHERE cs.student_id = v_share.student_id), false),
    -- Días de las rutinas que ya tienen devolución (la página conoce los días, no el id de la rutina).
    'reviewed_days', coalesce((
      SELECT jsonb_agg(d.id)
        FROM public.routine_month_reviews mr
        JOIN public.routine_blocks b ON b.routine_id = mr.routine_id
        JOIN public.routine_days d ON d.block_id = b.id
       WHERE mr.student_id = v_share.student_id AND mr.owner_id = v_share.owner_id
    ), '[]'::jsonb),
    'payment', jsonb_build_object(
      'day_from', v_from,
      'day_to', v_to,
      'paid_this_month', v_paid,
      'plan_loaded', v_loaded,
      'plan_since', coalesce(v_plan_start, v_web_since),
      'last_paid_on', greatest(v_last_paid, v_web_paid),
      'due_on', v_due
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_shared_student_extras(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_student_extras(text) TO anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
