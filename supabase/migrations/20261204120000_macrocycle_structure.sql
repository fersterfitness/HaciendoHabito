-- Línea general del macrociclo: Macrociclo › Mesociclo › Semana (feedback del entrenador 04/12/2026).
-- - macrocycles: un bloque por macrociclo del alumno, con título, notas macro, color, inicio y fin opcional
--   (fin vacío = plan abierto, ej. hipertrofia sin fecha de competencia).
-- - mesocycles: bloques seguidos dentro del macrociclo (título, notas meso, color, cantidad de semanas, orden).
--   Las fechas no se guardan: salen del inicio del macrociclo y de las semanas de los anteriores.
-- - macrocycle_milestones: hitos (competencia con fecha, evento semanal, opcional sin fecha).
-- - macrocycle_week_notes (ya existía): suma la etiqueta libre de la semana, MEV/MAV por semana y el
--   volumen/RPE objetivo para semanas sin rutina.

CREATE TABLE IF NOT EXISTS public.macrocycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  title text NOT NULL,
  notes text,
  color text CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$'),
  start_date date NOT NULL,
  end_date date,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_macrocycles_student ON public.macrocycles (student_id, start_date);

CREATE TABLE IF NOT EXISTS public.mesocycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  macrocycle_id uuid NOT NULL REFERENCES public.macrocycles(id) ON DELETE CASCADE,
  title text NOT NULL,
  notes text,
  color text CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$'),
  weeks integer NOT NULL CHECK (weeks BETWEEN 1 AND 104),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mesocycles_macro ON public.mesocycles (macrocycle_id, sort_order);

CREATE TABLE IF NOT EXISTS public.macrocycle_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  macrocycle_id uuid NOT NULL REFERENCES public.macrocycles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('single', 'recurring_weekly', 'optional')),
  title text NOT NULL,
  date date,
  weekday smallint CHECK (weekday IS NULL OR weekday BETWEEN 0 AND 6),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_macrocycle_milestones_macro ON public.macrocycle_milestones (macrocycle_id);

ALTER TABLE public.macrocycle_week_notes ALTER COLUMN note DROP NOT NULL;
ALTER TABLE public.macrocycle_week_notes ADD COLUMN IF NOT EXISTS label text;
ALTER TABLE public.macrocycle_week_notes ADD COLUMN IF NOT EXISTS volume_landmarks jsonb;
ALTER TABLE public.macrocycle_week_notes ADD COLUMN IF NOT EXISTS target_sets numeric;
ALTER TABLE public.macrocycle_week_notes ADD COLUMN IF NOT EXISTS target_rpe numeric;

ALTER TABLE public.macrocycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mesocycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.macrocycle_milestones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS macrocycles_owner ON public.macrocycles;
CREATE POLICY macrocycles_owner ON public.macrocycles
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS mesocycles_owner ON public.mesocycles;
CREATE POLICY mesocycles_owner ON public.mesocycles
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS macrocycle_milestones_owner ON public.macrocycle_milestones;
CREATE POLICY macrocycle_milestones_owner ON public.macrocycle_milestones
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
