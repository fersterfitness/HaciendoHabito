import type { PlannedExercise } from './load'

const PHASE_LABEL: Record<string, string> = {
  adaptacion: 'Adaptación',
  acumulacion: 'Acumulación',
  intensificacion: 'Intensificación',
  peak: 'Peak',
  descarga: 'Descarga',
  realizacion: 'Realización',
}
export const phaseLabel = (p: string | null | undefined) => (p ? (PHASE_LABEL[p] ?? p) : '–')

/** RPE planificado de un ejercicio: la columna RPE o, si no, 10 − RIR. */
export function plannedRpe(e: Pick<PlannedExercise, 'rpe' | 'rir'>): number | null {
  if (e.rpe != null) return e.rpe
  if (e.rir != null) return Math.max(1, 10 - e.rir)
  return null
}

