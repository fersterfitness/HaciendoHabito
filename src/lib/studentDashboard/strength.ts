/**
 * RM estimado (dashboard, etapa 1): Epley sobre las series completas que anota el alumno. Se muestra
 * junto al RM testeado y nunca lo pisa.
 */

export function epley(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !(reps >= 1)) return null
  if (reps === 1) return weightKg
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10
}

/** Epley se vuelve poco fiable con muchas repeticiones: no se usan series de más de 12. */
export const EPLEY_MAX_REPS = 12

export interface SetLog {
  exerciseId: string
  exerciseName: string
  weightKg: number | null
  reps: number | null
  completed: boolean
  date: string
  week: number | null
  routineId: string
  /** Día de la rutina y ejercicio de la rutina (para cruzar con lo planificado). */
  dayId?: string
  routineExerciseId?: string
}

export interface RmPoint {
  key: string
  date: string
  estimated: number
}

/** Mejor estimación por exercise_id y por semana de la rutina (o por fecha si no hay semana). */
export function estimatedRmByExercise(sets: SetLog[]): Map<string, { name: string; points: RmPoint[] }> {
  const out = new Map<string, { name: string; best: Map<string, RmPoint> }>()
  for (const s of sets) {
    if (!s.completed || s.weightKg == null || s.reps == null || s.reps > EPLEY_MAX_REPS) continue
    const est = epley(s.weightKg, s.reps)
    if (est == null) continue
    const key = s.week != null ? `${s.routineId}:${String(s.week).padStart(2, '0')}` : s.date
    const entry = out.get(s.exerciseId) ?? { name: s.exerciseName, best: new Map() }
    const prev = entry.best.get(key)
    if (!prev || est > prev.estimated) entry.best.set(key, { key, date: prev && prev.date < s.date ? prev.date : s.date, estimated: est })
    out.set(s.exerciseId, entry)
  }
  return new Map(
    [...out.entries()].map(([id, e]) => [id, { name: e.name, points: [...e.best.values()].sort((a, b) => a.date.localeCompare(b.date)) }]),
  )
}

/** Variación porcentual de la estimación contra el último RM testeado. */
export function rmDeviationPct(estimated: number, tested: number): number {
  return Math.round(((estimated - tested) / tested) * 1000) / 10
}

/**
 * Avisa solo si las últimas `sustained` estimaciones se desvían más del umbral, todas para el mismo
 * lado. Una sola semana rara no alcanza.
 */
export function sustainedDeviation(points: RmPoint[], tested: number, thresholdPct = 5, sustained = 2): 'up' | 'down' | null {
  const last = points.slice(-sustained)
  if (last.length < sustained) return null
  const devs = last.map((pt) => rmDeviationPct(pt.estimated, tested))
  if (devs.every((d) => d > thresholdPct)) return 'up'
  if (devs.every((d) => d < -thresholdPct)) return 'down'
  return null
}
