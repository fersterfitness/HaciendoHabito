import { buildExerciseTechnicalNotes, parseExerciseMeta, type ExerciseMeta } from '@/lib/routine/exerciseMeta'
import { fetchStudentRmLookup, resolveRmKgForExercise } from '@/lib/routine/studentRmLookup'
import { supabase } from '@/lib/supabase'
import type { RoutineExercise } from '@/types/database'

/** Kilos que salen de un porcentaje del 1RM: valen solo para ese ejercicio y ese alumno. */

export function parsePct(raw: string | number | null | undefined): number | null {
  const text = String(raw ?? '').replace(',', '.').replace('%', '').trim()
  const n = Number(text)
  return text && Number.isFinite(n) && n > 0 ? n : null
}

export function kgFromPct(rmKg: number | null | undefined, pct: number): number | null {
  return rmKg != null && rmKg > 0 ? Math.round(rmKg * (pct / 100) * 10) / 10 : null
}

/** El plan serie por serie guarda los kilos ya calculados: se rehacen con el 1RM indicado. */
export function rebaseSeriesPlan(meta: ExerciseMeta, rmKg: number | null): ExerciseMeta {
  if (!meta.seriesPlan?.length) return meta
  return {
    ...meta,
    seriesPlan: meta.seriesPlan.map((s) => {
      const pct = parsePct(s.pct)
      if (pct == null) return s
      const kg = kgFromPct(rmKg, pct)
      return { ...s, kg: kg != null ? String(kg) : undefined }
    }),
  }
}

type Loads = Pick<RoutineExercise, 'weight_kg' | 'technical_notes'> & { percent_rm?: number | null }

/**
 * Rehace los kilos por porcentaje de un ejercicio con otro 1RM (`null` = no tiene: queda el % y se van los kilos).
 * El peso puesto a mano, sin porcentaje, no se toca; y si no había peso cargado, no lo inventa.
 */
export function rebaseExerciseLoads(ex: Loads, rmKg: number | null): Pick<RoutineExercise, 'weight_kg' | 'technical_notes'> {
  const { userNotes, meta } = parseExerciseMeta(ex.technical_notes)
  const pct = parsePct(meta.percent1rm) ?? parsePct(ex.percent_rm)
  return {
    weight_kg: pct != null && ex.weight_kg != null ? kgFromPct(rmKg, pct) : ex.weight_kg,
    technical_notes: meta.seriesPlan?.length
      ? buildExerciseTechnicalNotes(userNotes, rebaseSeriesPlan(meta, rmKg)) || null
      : ex.technical_notes,
  }
}

/**
 * ¿Los kilos guardados no salen del 1RM de este ejercicio? Los de cada serie son siempre calculados, así que tienen
 * que dar justo; el peso general se puede redondear a mano (82,3 → 82,5), por eso ahí se tolera un 5 %.
 */
export function loadsMismatchRm(
  ex: { weightKg: number | null; percent1rm?: string; seriesPlan?: ExerciseMeta['seriesPlan'] },
  rmKg: number | null | undefined,
): boolean {
  const seriesOff = (ex.seriesPlan ?? []).some((s) => {
    const pct = parsePct(s.pct)
    const kg = parsePct(s.kg)
    if (pct == null || kg == null) return false
    const expected = kgFromPct(rmKg, pct)
    return expected == null || Math.abs(expected - kg) > 0.11
  })
  if (seriesOff) return true
  const pct = parsePct(ex.percent1rm)
  const expected = pct != null ? kgFromPct(rmKg, pct) : null
  return expected != null && ex.weightKg != null && Math.abs(expected - ex.weightKg) > expected * 0.05
}

/**
 * Después de copiar una rutina a un alumno: los kilos por porcentaje eran del 1RM de otra persona (o de nadie, si es
 * preestablecida) y se rehacen con los suyos. Si la de origen ya era de ese alumno, se deja tal cual.
 */
export async function rebaseRoutineForStudent(routineId: string, studentId: string, sourceRoutineId?: string): Promise<void> {
  if (sourceRoutineId) {
    const { data } = await supabase.from('routines').select('student_id').eq('id', sourceRoutineId).maybeSingle()
    if ((data as { student_id: string | null } | null)?.student_id === studentId) return
  }
  const [{ data, error }, lookup] = await Promise.all([
    supabase
      .from('routine_blocks')
      .select('days:routine_days(exercises:routine_exercises(id, exercise_id, weight_kg, percent_rm, technical_notes, exercise:exercise_library(name)))')
      .eq('routine_id', routineId),
    fetchStudentRmLookup(studentId),
  ])
  if (error) throw new Error(`La rutina se copió, pero no se pudieron recalcular los kilos por porcentaje: ${error.message}`)

  type Row = Loads & { id: string; exercise_id: string; exercise?: { name?: string } | null }
  const rows = ((data ?? []) as unknown as { days?: { exercises?: Row[] }[] }[]).flatMap((b) => (b.days ?? []).flatMap((d) => d.exercises ?? []))
  const results = await Promise.all(
    rows.flatMap((ex) => {
      const next = rebaseExerciseLoads(ex, resolveRmKgForExercise(lookup, ex.exercise_id, ex.exercise?.name) ?? null)
      if (next.weight_kg === ex.weight_kg && next.technical_notes === ex.technical_notes) return []
      return [supabase.from('routine_exercises').update(next).eq('id', ex.id)]
    }),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw new Error(`La rutina se copió, pero no se pudieron recalcular los kilos por porcentaje: ${failed.error.message}`)
}
