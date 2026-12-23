-- Correcciones del 23/12 (formulario de la web):
--  1) Cada solicitud queda enlazada al alumno que se creó desde ella: su ficha y su dashboard muestran lo que
--     contestó, aunque complete el formulario después de creado.
--  2) Notificación al profesional cuando llega una solicitud nueva.
--  3) Si contesta la fecha de nacimiento y la ficha no la tiene, se completa. Nunca pisa un dato cargado.
-- No borra nada ni toca rutinas, pesos o registros. Se puede correr más de una vez.

-- 1) Enlace con el alumno
ALTER TABLE public.marketplace_requests
  ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES public.students(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_mkt_req_student ON public.marketplace_requests(student_id) WHERE student_id IS NOT NULL;

-- Solicitudes ya aceptadas: se enlazan solo si hay un único alumno de ese profesional con el mismo email.
WITH candidatos AS (
  SELECT q.id AS request_id, (array_agg(s.id))[1] AS student_id
  FROM public.marketplace_requests q
  JOIN public.marketplace_professionals p ON p.id = q.professional_id
  JOIN public.students s
    ON s.owner_id IN (p.user_id, p.managed_by)
   AND lower(btrim(s.email)) = lower(btrim(q.cliente_email))
  WHERE q.student_id IS NULL AND q.estado = 'aceptada' AND btrim(q.cliente_email) <> ''
  GROUP BY q.id
  HAVING count(*) = 1
)
UPDATE public.marketplace_requests q
SET student_id = c.student_id
FROM candidatos c
WHERE q.id = c.request_id;

-- 2) Aviso de solicitud nueva. Si el aviso falla, la solicitud entra igual.
CREATE OR REPLACE FUNCTION public.notify_new_marketplace_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body, linked_table, linked_id)
    SELECT DISTINCT u.id, 'sistema'::public.notification_type, 'Nueva solicitud de la web',
           left(NEW.cliente_nombre || ' pidió ' || NEW.plan_titulo || ' con ' || p.nombre || '.', 500),
           'marketplace_requests', NEW.id
    FROM public.marketplace_professionals p
    CROSS JOIN LATERAL (VALUES (p.user_id), (p.managed_by)) AS u(id)
    WHERE p.id = NEW.professional_id AND u.id IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_new_marketplace_request: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_new_marketplace_request() FROM PUBLIC;

DROP TRIGGER IF EXISTS notify_new_marketplace_request ON public.marketplace_requests;
CREATE TRIGGER notify_new_marketplace_request
  AFTER INSERT ON public.marketplace_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_marketplace_request();

-- 3) Igual que en 20261126120000; además completa la fecha de nacimiento del alumno enlazado si está vacía.
CREATE OR REPLACE FUNCTION public.submit_marketplace_request_form(p_token text, p_respuestas jsonb, p_dia_pago text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dia text := btrim(coalesce(p_dia_pago, ''));
  v_student uuid;
  v_texto text;
  v_nacimiento date;
BEGIN
  IF char_length(coalesce(p_token, '')) < 32 THEN
    RAISE EXCEPTION 'Link inválido.' USING ERRCODE = '22023';
  END IF;
  IF v_dia <> 'ultimo' AND v_dia !~ '^([1-9]|1[0-9]|2[0-8])$' THEN
    RAISE EXCEPTION 'Elegí un día del mes para el abono.' USING ERRCODE = '22023';
  END IF;
  IF p_respuestas IS NULL OR jsonb_typeof(p_respuestas) <> 'array' OR jsonb_array_length(p_respuestas) > 40
     OR pg_column_size(p_respuestas) > 40000 THEN
    RAISE EXCEPTION 'Respuestas inválidas.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.marketplace_requests
  SET form_respuestas = p_respuestas, form_dia_pago = v_dia, form_enviado_at = now()
  WHERE form_token = p_token
  RETURNING student_id INTO v_student;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link inválido.' USING ERRCODE = '22023';
  END IF;

  IF v_student IS NOT NULL THEN
    SELECT a->>'respuesta' INTO v_texto
    FROM jsonb_array_elements(p_respuestas) AS a
    WHERE a->>'pregunta' ~* 'nacimiento' AND a->>'respuesta' ~ '^\d{2}/\d{2}/\d{4}$'
    LIMIT 1;
    BEGIN
      v_nacimiento := to_date(v_texto, 'DD/MM/YYYY');
    EXCEPTION WHEN OTHERS THEN
      v_nacimiento := NULL;
    END;
    IF v_nacimiento BETWEEN DATE '1900-01-01' AND current_date THEN
      UPDATE public.students SET birth_date = v_nacimiento WHERE id = v_student AND birth_date IS NULL;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_marketplace_request_form(text, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_marketplace_request_form(text, jsonb, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
