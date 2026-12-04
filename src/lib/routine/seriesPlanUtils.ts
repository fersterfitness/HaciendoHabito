import type { SeriesPlanEntry } from '@/lib/routine/exerciseMeta'

/** Deja el plan listo para guardar: null si no tiene datos. */
export function cleanSeriesPlan(plan: SeriesPlanEntry[] | null | undefined): SeriesPlanEntry[] | null {
  if (!plan?.some((s) => s.pct?.trim() || s.reps?.trim() || s.rpeRir?.trim())) return null
  return plan.map((s) => ({
    ...(s.pct?.trim() ? { pct: s.pct.trim() } : {}),
    ...(s.reps?.trim() ? { reps: s.reps.trim() } : {}),
    ...(s.rpeRir?.trim() ? { rpeRir: s.rpeRir.trim() } : {}),
  }))
}

/** Al pegarlo en la rutina: calcula el kg de cada serie con el 1RM del alumno. */
export function seriesPlanWithKg(plan: SeriesPlanEntry[], rmKg: number | null | undefined): SeriesPlanEntry[] {
  return plan.map((s) => {
    const p = Number((s.pct ?? '').replace(',', '.'))
    return {
      ...s,
      kg: rmKg && s.pct?.trim() && Number.isFinite(p) && p > 0 ? String(Math.round(rmKg * (p / 100) * 10) / 10) : undefined,
    }
  })
}
