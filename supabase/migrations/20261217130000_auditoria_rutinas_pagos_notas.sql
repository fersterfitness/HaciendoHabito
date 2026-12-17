-- Auditoría (dashboard por alumno, etapa 1): registrar en audit_logs los cambios de rutinas, pagos y notas.
-- Aditivo: una función nueva y triggers nuevos. No cambia tablas, columnas, políticas ni funciones existentes.
-- audit_logs ya existe en la base (id, user_id, action, table_name, record_id, old_values, new_values,
-- ip_address, created_at) con lectura solo para admin (audit_logs_admin_select). No se toca.
--
-- Si algo falla al registrar, el cambio del usuario se guarda igual: la auditoría nunca bloquea.

CREATE OR REPLACE FUNCTION public.hh_audit_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old jsonb := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END;
  v_new jsonb := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END;
  v_changed_old jsonb;
  v_changed_new jsonb;
  v_ip inet;
BEGIN
  BEGIN
    IF TG_OP = 'UPDATE' THEN
      -- Solo lo que cambió; si lo único que cambió es updated_at, no se registra.
      SELECT coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb), coalesce(jsonb_object_agg(o.key, v_new -> o.key), '{}'::jsonb)
        INTO v_changed_old, v_changed_new
        FROM jsonb_each(v_old) o
       WHERE o.key <> 'updated_at' AND (v_new -> o.key) IS DISTINCT FROM o.value;
      IF v_changed_old = '{}'::jsonb THEN
        RETURN NULL;
      END IF;
      v_old := v_changed_old;
      v_new := v_changed_new;
    END IF;

    BEGIN
      v_ip := nullif(btrim(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1)), '')::inet;
    EXCEPTION WHEN OTHERS THEN
      v_ip := NULL;
    END;

    INSERT INTO public.audit_logs (user_id, action, table_name, record_id, old_values, new_values, ip_address)
    VALUES (
      auth.uid(),
      lower(TG_OP),
      TG_TABLE_NAME,
      nullif(coalesce(v_new ->> 'id', v_old ->> 'id', to_jsonb(coalesce(NEW, OLD)) ->> 'id'), '')::uuid,
      v_old,
      v_new,
      v_ip
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'hh_audit_row (%): %', TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.hh_audit_row() FROM PUBLIC;

COMMENT ON FUNCTION public.hh_audit_row() IS
  'Registra en audit_logs altas, cambios (solo los campos que cambiaron) y bajas. Nunca bloquea el cambio original.';

-- AFTER: el registro se hace cuando el cambio ya pasó todas las validaciones.
DROP TRIGGER IF EXISTS hh_audit_routines ON public.routines;
CREATE TRIGGER hh_audit_routines
  AFTER INSERT OR UPDATE OR DELETE ON public.routines
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

DROP TRIGGER IF EXISTS hh_audit_income ON public.income;
CREATE TRIGGER hh_audit_income
  AFTER INSERT OR UPDATE OR DELETE ON public.income
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

DROP TRIGGER IF EXISTS hh_audit_student_routine_notes ON public.student_routine_notes;
CREATE TRIGGER hh_audit_student_routine_notes
  AFTER INSERT OR UPDATE OR DELETE ON public.student_routine_notes
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

DROP TRIGGER IF EXISTS hh_audit_coach_note_items ON public.coach_note_items;
CREATE TRIGGER hh_audit_coach_note_items
  AFTER INSERT OR UPDATE OR DELETE ON public.coach_note_items
  FOR EACH ROW EXECUTE FUNCTION public.hh_audit_row();

-- Para revisar (como admin):
--   select created_at, action, table_name, record_id, old_values, new_values
--     from public.audit_logs order by created_at desc limit 50;
