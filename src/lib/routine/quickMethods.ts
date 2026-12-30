/** Botones rápidos del armado: a qué ejercicios se les pega un método. */

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

const BASIC = /\b(sentadillas?|squat|peso muerto|deadlift|press (de |en )?(banca|banco|pecho plano|plano|militar)|banco plano)\b/
/** Variantes de esos levantamientos que se usan como trabajo secundario. */
const ACCESSORY = /\b(bulgaras?|sissy|goblet|copa|rumano|unilateral|una pierna|mancuernas?|maquina|hack|isometric[oa]s?|salto|jump|zancadas?)\b/

/** Básicos: sentadilla, banca, peso muerto y press militar, más todo ejercicio con 1RM cargado. Es solo un atajo para marcar. */
export function isBasicLift(name: string | null | undefined, hasRm = false): boolean {
  if (hasRm) return true
  const n = norm(name ?? '')
  return BASIC.test(n) && !ACCESSORY.test(n)
}

interface ExLike {
  id: string
  exercise_id: string
}
interface DayLike<E extends ExLike> {
  id: string
  day_name: string
  exercises: E[]
}
interface BlockLike<E extends ExLike> {
  sort_order: number
  days: DayLike<E>[]
}

export interface MethodTarget<E> {
  dayId: string
  exercise: E
  /** Posición de la semana (desde 0), para el plan por semana del método. */
  week: number
}

/**
 * Los ejercicios elegidos y, con `allWeeks`, los mismos en el día del mismo nombre de las otras semanas.
 * Si un ejercicio está dos veces en el día, se corresponde por orden de aparición.
 */
export function methodTargets<E extends ExLike>(blocks: BlockLike<E>[], dayId: string, exIds: string[], allWeeks: boolean): MethodTarget<E>[] {
  const weeks = [...blocks].sort((a, b) => a.sort_order - b.sort_order)
  const source = weeks.flatMap((b) => b.days).find((d) => d.id === dayId)
  if (!source) return []
  const nth = (day: DayLike<E>, ex: E) => day.exercises.filter((e) => e.exercise_id === ex.exercise_id).findIndex((e) => e.id === ex.id)
  const chosen = source.exercises.filter((e) => exIds.includes(e.id))
  return weeks.flatMap((block, week) =>
    block.days.flatMap((day) => {
      if (day.id === dayId) return chosen.map((exercise) => ({ dayId, exercise, week }))
      if (!allWeeks || day.day_name !== source.day_name || block.days.some((d) => d.id === dayId)) return []
      return chosen.flatMap((ex) => {
        const twin = day.exercises.filter((e) => e.exercise_id === ex.exercise_id)[nth(source, ex)]
        return twin ? [{ dayId: day.id, exercise: twin, week }] : []
      })
    }),
  )
}

const RECENT_KEY = 'hh-metodos-recientes'

/** Los últimos métodos usados en este dispositivo, para mostrarlos primero. */
export function recentMethodIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function rememberMethod(id: string): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentMethodIds().filter((x) => x !== id)].slice(0, 8)))
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}
