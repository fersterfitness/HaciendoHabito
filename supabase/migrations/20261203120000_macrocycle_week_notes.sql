-- Macrociclo, vista «Mes a mes»: el ajuste que anota el entrenador en cada semana
-- (ej. «Dolor de hombro el jueves. Bajar press 1 serie.»). Una nota por alumno y semana (lunes).

CREATE TABLE IF NOT EXISTS public.macrocycle_week_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  note text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT macrocycle_week_notes_unique UNIQUE (student_id, week_start)
);

COMMENT ON TABLE public.macrocycle_week_notes IS
  'Ajuste semanal del macrociclo anotado por el entrenador (solo entrenador).';

ALTER TABLE public.macrocycle_week_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS macrocycle_week_notes_owner ON public.macrocycle_week_notes;
CREATE POLICY macrocycle_week_notes_owner ON public.macrocycle_week_notes
  FOR ALL TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());
