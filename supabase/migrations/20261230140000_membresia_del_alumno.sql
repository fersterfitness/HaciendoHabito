-- Membresía en el link del alumno (respuestas del entrenador, 30/12/2026).
--
-- 1) get_shared_student_membership: plan, precio y fechas de pago. Solo responde con los últimos 4 números del
--    celular del alumno, porque el link de la rutina se abre sin contraseña. A los 5 intentos fallidos se bloquea 1 hora.
-- 2) student_membership_attempts: cuenta esos intentos. Nadie la lee ni la escribe desde la app.
-- 3) Al registrar un cobro, el día de pago del alumno pasa a ser el día en que pagó («si pagaba el 30 pero paga el 15,
--    paga el 15 del otro mes»). Vale desde que se corre este archivo: los días ya cargados no se tocan hasta el próximo cobro.
--
-- No borra ni modifica nada de lo cargado al correrlo. Se puede correr más de una vez.
BEGIN;

CREATE TABLE IF NOT EXISTS public.student_membership_attempts (
  student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  failed integer NOT NULL DEFAULT 0,
  last_failed_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.student_membership_attempts IS 'Intentos fallidos para abrir Membresía desde el link del alumno.';
ALTER TABLE public.student_membership_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_membership_attempts FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_shared_student_membership(p_token text, p_pin text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share public.routine_shares%ROWTYPE;
  v_student public.students%ROWTYPE;
  v_today date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_phone text;
  v_pin text := regexp_replace(coalesce(p_pin, ''), '\D', '', 'g');
  v_failed integer := 0;
  v_plans jsonb;
  v_team jsonb;
BEGIN
  IF p_token IS NULL OR length(p_token) < 16 THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_share FROM public.routine_shares WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_student FROM public.students WHERE id = v_share.student_id;

  v_phone := regexp_replace(coalesce(v_student.phone, ''), '\D', '', 'g');
  IF length(v_phone) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_phone');
  END IF;

  -- Con la fila tomada, varios intentos a la vez no se saltean el límite.
  INSERT INTO public.student_membership_attempts (student_id, failed, last_failed_at)
    SELECT v_student.id, 0, now() WHERE v_pin <> ''
    ON CONFLICT (student_id) DO NOTHING;
  SELECT CASE WHEN a.last_failed_at < now() - interval '1 hour' THEN 0 ELSE a.failed END
    INTO v_failed
    FROM public.student_membership_attempts a WHERE a.student_id = v_student.id FOR UPDATE;
  v_failed := coalesce(v_failed, 0);

  IF v_failed >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'blocked');
  END IF;
  IF v_pin = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'pin');
  END IF;
  IF length(v_pin) <> 4 OR v_pin <> right(v_phone, 4) THEN
    UPDATE public.student_membership_attempts
       SET failed = v_failed + 1, last_failed_at = now()
     WHERE student_id = v_student.id;
    RETURN jsonb_build_object('ok', false, 'reason', CASE WHEN v_failed + 1 >= 5 THEN 'blocked' ELSE 'wrong' END, 'left', 4 - v_failed);
  END IF;
  DELETE FROM public.student_membership_attempts WHERE student_id = v_student.id;

  -- Bonificado: plan VIP, sin precio ni fechas.
  IF coalesce(v_student.payment_exempt, false) THEN
    v_plans := '[]'::jsonb;
  ELSE
    -- Planes asignados y vigentes, uno por plan. El nombre es el actual de Planes Web, no el que tenía al asignarlo.
    SELECT jsonb_agg(jsonb_build_object(
             'name', x.name, 'segment', x.segment, 'period', x.billing_period,
             'amount', x.amount, 'price_label', x.price_label, 'since', x.start_date) ORDER BY x.start_date)
      INTO v_plans
      FROM (
        SELECT DISTINCT ON (coalesce(a.web_plan_slug, a.plan_name_snapshot))
               coalesce(nullif(btrim(w.title), ''), a.plan_name_snapshot) AS name,
               w.catalog_segment::text AS segment, a.billing_period, a.amount,
               CASE a.billing_period
                 -- Por jsonb: ningún archivo de esta carpeta crea esas dos columnas; si faltan, queda sin precio y no falla.
                 WHEN 'months3' THEN to_jsonb(w) ->> 'price_3m_label' WHEN 'months6' THEN to_jsonb(w) ->> 'price_6m_label'
                 WHEN 'annual' THEN w.price_yearly_label ELSE w.price_label END AS price_label,
               a.start_date
          FROM public.student_plan_assignments a
          LEFT JOIN public.web_plans w ON w.slug = a.web_plan_slug
         WHERE a.student_id = v_student.id AND a.payment_status <> 'cancelled'
           AND a.end_date >= v_today AND a.start_date <= v_today
         ORDER BY coalesce(a.web_plan_slug, a.plan_name_snapshot), a.end_date DESC, a.created_at DESC
      ) x;

    -- Sin plan asignado: lo contratado en la web, un plan por profesional.
    IF v_plans IS NULL THEN
      SELECT jsonb_agg(jsonb_build_object(
               'name', x.plan_titulo, 'professional', x.nombre, 'role', x.rol, 'period', x.plan_duracion,
               'amount', x.plan_precio, 'since', x.desde) ORDER BY x.desde)
        INTO v_plans
        FROM (
          SELECT DISTINCT ON (q.professional_id)
                 q.plan_titulo, q.plan_precio, q.plan_duracion, p.nombre, p.rol,
                 (q.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS desde
            FROM public.marketplace_requests q
            JOIN public.marketplace_professionals p ON p.id = q.professional_id
           WHERE q.student_id = v_student.id AND (q.estado = 'aceptada' OR q.pago_confirmado_at IS NOT NULL)
             AND q.estado <> 'descartada'
           ORDER BY q.professional_id, q.created_at DESC
        ) x;
    END IF;

    -- Alumnos con el plan de antes: el nombre nuevo del plan que tienen elegido.
    IF v_plans IS NULL THEN
      SELECT jsonb_build_array(jsonb_build_object('name', w.title, 'segment', w.catalog_segment::text, 'period', 'monthly', 'price_label', w.price_label))
        INTO v_plans
        FROM public.web_plans w WHERE w.slug = v_student.selected_web_plan_slug;
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('name', split_part(btrim(pr.full_name), ' ', 1), 'type', so.professional_type) ORDER BY so.professional_type DESC, so.added_at), '[]'::jsonb)
    INTO v_team
    FROM public.student_owners so
    JOIN public.profiles pr ON pr.id = so.owner_id
   WHERE so.student_id = v_student.id
     AND btrim(coalesce(pr.full_name, '')) <> '' AND pr.full_name NOT LIKE '%@%'
     AND (so.owner_id = v_share.owner_id OR pr.role::text = 'nutritionist');

  RETURN jsonb_build_object(
    'ok', true,
    'today', v_today,
    'vip', coalesce(v_student.payment_exempt, false),
    'plans', coalesce(v_plans, '[]'::jsonb),
    -- La cuota de la ficha es lo que paga hoy; manda sobre el precio de lista.
    'monthly_fee', CASE WHEN coalesce(v_student.payment_exempt, false) THEN NULL ELSE v_student.monthly_fee_amount END,
    'team', v_team
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_shared_student_membership(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_student_membership(text, text) TO anon, authenticated;

-- ─── El día de pago sigue al último cobro ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.income_moves_payment_day()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_day integer := extract(day FROM NEW.income_date)::integer;
  v_month_end date := (date_trunc('month', NEW.income_date) + interval '1 month - 1 day')::date;
  v_current integer;
  v_fee numeric;
  v_paid numeric;
BEGIN
  IF NEW.student_id IS NULL OR NEW.status <> 'cobrado' OR coalesce(NEW.amount, 0) <= 0
     OR coalesce(NEW.scope::text, 'business') <> 'business' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'cobrado' AND OLD.income_date = NEW.income_date AND OLD.amount = NEW.amount
     AND OLD.student_id IS NOT DISTINCT FROM NEW.student_id THEN
    RETURN NEW;
  END IF;
  -- Cargar cobros viejos o a futuro no mueve la fecha.
  IF NEW.income_date > v_today OR NEW.income_date < v_today - 31 THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.income i
              WHERE i.student_id = NEW.student_id AND i.id <> NEW.id AND i.status = 'cobrado' AND i.income_date > NEW.income_date) THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(s.payment_day_to, s.payment_day_from), s.monthly_fee_amount INTO v_current, v_fee
    FROM public.students s WHERE s.id = NEW.student_id AND s.payment_exempt IS NOT TRUE;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  -- Una seña no es el pago del mes: recién se mueve cuando cubre la cuota.
  SELECT coalesce(sum(i.amount), 0) INTO v_paid
    FROM public.income i
   WHERE i.student_id = NEW.student_id AND i.status = 'cobrado'
     AND i.income_date BETWEEN date_trunc('month', NEW.income_date)::date AND v_month_end;
  IF v_paid < coalesce(v_fee, 0) THEN
    RETURN NEW;
  END IF;
  -- Paga «el 31» y el mes termina antes: pagar el último día no le cambia la fecha.
  IF v_current IS NOT NULL AND NEW.income_date = v_month_end AND v_current >= v_day THEN
    RETURN NEW;
  END IF;

  UPDATE public.students SET payment_day_from = v_day, payment_day_to = v_day
   WHERE id = NEW.student_id
     AND (payment_day_from IS DISTINCT FROM v_day OR payment_day_to IS DISTINCT FROM v_day);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Mover la fecha es un extra: nunca puede impedir que se guarde el cobro.
  RAISE WARNING 'income_moves_payment_day: %', SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.income_moves_payment_day() FROM PUBLIC;

DROP TRIGGER IF EXISTS income_moves_payment_day ON public.income;
CREATE TRIGGER income_moves_payment_day
  AFTER INSERT OR UPDATE OF status, income_date, amount, student_id ON public.income
  FOR EACH ROW EXECUTE FUNCTION public.income_moves_payment_day();

COMMIT;

NOTIFY pgrst, 'reload schema';
