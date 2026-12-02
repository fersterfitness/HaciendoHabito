-- Macrociclo: MEV, MAV y MRV por grupo muscular en cada etapa (feedback nov27, tanda 5).
-- Series semanales por músculo: { "pecho": { "mev": 8, "mav_min": 12, "mav_max": 16, "mrv": 20 }, ... }.
-- Los músculos que no se cargan siguen usando el rango del perfil de volumen. No borra datos.

ALTER TABLE public.macrocycle_plan_blocks
  ADD COLUMN IF NOT EXISTS volume_landmarks jsonb;

COMMENT ON COLUMN public.macrocycle_plan_blocks.volume_landmarks IS
  'MEV, MAV (desde–hasta) y MRV en series semanales por grupo muscular para esta etapa.';

NOTIFY pgrst, 'reload schema';
