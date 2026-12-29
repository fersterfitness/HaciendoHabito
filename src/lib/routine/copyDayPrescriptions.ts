import { buildExerciseTechnicalNotes, parseExerciseMeta, type ExerciseMeta } from '@/lib/routine/exerciseMeta'
import { kgFromPct, parsePct, rebaseSeriesPlan } from '@/lib/routine/rmLoads'
import type { Exercise, RoutineExercise } from '@/types/database'

const MULTIARTICULAR_SLUG = 'multiarticulares'

export type ExercisePrescriptionPatch = Pick<
  RoutineExercise,
  | 'sets'
  | 'reps_min'
  | 'reps_max'
  | 'reps_scheme'
  | 'weight_kg'
  | 'percent_rm'
  | 'rir'
  | 'rpe'
  | 'rest_seconds'
  | 'tempo'
  | 'video_url'
  | 'technical_notes'
  | 'is_superset'
  | 'superset_group'
>

/** Ejercicios del grupo muscular «Multiarticulares»: al poner un % del 1RM, el peso se carga solo. */
export function isMultiarticularExercise(
  exercise?: Pick<Exercise, 'muscle_group'> | null,
): boolean {
  const slug = exercise?.muscle_group?.slug?.trim().toLowerCase()
  return slug === MULTIARTICULAR_SLUG
}

/**
 * Copia prescipción (series, cargas, descanso, META: circuito, %1RM, etc.) sin `exercise_id`.
 * Las NOTAS libres no se copian. Las reps por serie van siempre: antes solo en multiarticulares, y quedaba el plan
 * nuevo («AMRAP») con las reps viejas del destino («15,12,10») arriba (feedback 29/12).
 */
export function prescriptionPatchFrom(
  src: RoutineExercise,
  target?: RoutineExercise,
  options?: {
    /**
     * 1RM del alumno para el ejercicio de DESTINO (`null` = no tiene). Si se pasa, los kilos que salen
     * de un porcentaje se recalculan con ese 1RM: cada ejercicio tiene el suyo, y copiar los kilos del
     * origen dejaba cargado el peso de otro ejercicio.
     */
    targetRmKg?: number | null
  },
): ExercisePrescriptionPatch {
  const parsed = parseExerciseMeta(src.technical_notes)
  const rebase = options?.targetRmKg !== undefined
  const rm = options?.targetRmKg ?? null
  const meta = rebase ? rebaseSeriesPlan(parsed.meta, rm) : parsed.meta
  const keepUserNotes = target ? parseExerciseMeta(target.technical_notes).userNotes : ''
  const technical_notes = buildExerciseTechnicalNotes(keepUserNotes, meta) || null
  const pct = parsePct(parsed.meta.percent1rm) ?? parsePct(src.percent_rm)
  const weight_kg = rebase && pct != null ? kgFromPct(rm, pct) : src.weight_kg

  return {
    sets: src.sets,
    reps_min: src.reps_min,
    reps_max: src.reps_max,
    // Si el origen no tiene nada escrito, no se borra lo que ya había en el destino.
    reps_scheme: src.reps_scheme?.trim() || repsFromPlan(parsed.meta) || (target?.reps_scheme ?? null),
    weight_kg,
    percent_rm: pct != null && pct <= 200 ? pct : null, // tope de la base
    rir: src.rir,
    rpe: src.rpe,
    rest_seconds: src.rest_seconds,
    tempo: src.tempo,
    video_url: src.video_url,
    technical_notes,
    is_superset: src.is_superset,
    superset_group: src.superset_group,
  }
}

/** Reps de todas las series del plan («AMRAP,AMRAP»); null si falta alguna. */
function repsFromPlan(meta: ExerciseMeta): string | null {
  const plan = meta.seriesPlan ?? []
  return plan.length > 0 && plan.every((s) => s.reps?.trim()) ? plan.map((s) => s.reps!.trim()).join(',') : null
}

/** Segmenta por orden: ejercicio suelto o circuito (mismo superset_group consecutivo). */
export function segmentSourceExercises(sorted: RoutineExercise[]): Array<{
  kind: 'single' | 'circuit'
  indices: number[]
}> {
  const segments: Array<{ kind: 'single' | 'circuit'; indices: number[] }> = []
  let i = 0
  while (i < sorted.length) {
    const ex = sorted[i]
    if (!ex.is_superset || ex.superset_group === null) {
      segments.push({ kind: 'single', indices: [i] })
      i += 1
    } else {
      const gid = ex.superset_group
      const start = i
      while (i < sorted.length && sorted[i].superset_group === gid) i++
      const indices: number[] = []
      for (let k = start; k < i; k++) indices.push(k)
      segments.push({ kind: 'circuit', indices })
    }
  }
  return segments
}
