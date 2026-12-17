import { addDays, format, parseISO } from 'date-fns'
import { average, type DailyMetric, type MetricKey } from './metrics'

/**
 * Hábitos en el dashboard por alumno (etapa 1): cumplimiento por hábito en el período, cuadrícula
 * de los últimos días y cruce con lo que el alumno cargó en su chequeo diario. Solo lectura.
 */

export interface DashHabit {
  id: string
  name: string
  /** Desde cuándo lo tiene asignado (yyyy-MM-dd); null si no se sabe. */
  since: string | null
  /** Sigue asignado (si no, aparece porque tiene registros). */
  assigned?: boolean
}

export interface HabitLogLite {
  habitId: string
  date: string
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = parseISO(from); ymd(d) <= to; d = addDays(d, 1)) out.push(ymd(d))
  return out
}

export interface HabitCompliance {
  habit: DashHabit
  done: number
  /** Días que cuentan: dentro del período, hasta hoy y desde que lo tiene asignado. */
  days: number
  pct: number | null
}

/** Cumplimiento de cada hábito entre `from` y `to` (sin contar días futuros). */
export function habitCompliance(habits: DashHabit[], logs: HabitLogLite[], from: string, to: string, today: string): HabitCompliance[] {
  const end = to < today ? to : today
  return habits.map((habit) => {
    const start = habit.since && habit.since > from ? habit.since : from
    if (start > end) return { habit, done: 0, days: 0, pct: null }
    const days = eachDay(start, end).length
    const done = new Set(logs.filter((l) => l.habitId === habit.id && l.date >= start && l.date <= end).map((l) => l.date)).size
    return { habit, done, days, pct: Math.round((done / days) * 100) }
  })
}

/** Cumplimiento general del período (todos los hábitos juntos). */
export function overallCompliance(rows: HabitCompliance[]): number | null {
  const days = rows.reduce((a, r) => a + r.days, 0)
  return days ? Math.round((rows.reduce((a, r) => a + r.done, 0) / days) * 100) : null
}

/** Últimos `n` días hasta hoy: qué hábitos marcó cada día. Antes de tenerlo asignado es null. */
export function habitGrid(habits: DashHabit[], logs: HabitLogLite[], today: string, n = 14): { date: string; done: Record<string, boolean | null> }[] {
  const set = new Set(logs.map((l) => `${l.habitId}:${l.date}`))
  return eachDay(ymd(addDays(parseISO(today), -(n - 1))), today).map((date) => ({
    date,
    done: Object.fromEntries(habits.map((h) => [h.id, h.since && date < h.since ? null : set.has(`${h.id}:${date}`)])),
  }))
}

export interface HabitCross {
  key: MetricKey
  withHabits: number | null
  without: number | null
}

/**
 * Cruce con el chequeo diario: promedio de cada variable en los días que cumplió al menos la mitad
 * de sus hábitos contra los días que no. Solo días con chequeo; si un grupo tiene menos de 2 días,
 * no se compara (sería ruido).
 */
export function habitCross(days: DailyMetric[], habits: DashHabit[], logs: HabitLogLite[], keys: MetricKey[]): { good: number; bad: number; rows: HabitCross[] } | null {
  if (!habits.length) return null
  const byDate = new Map<string, Set<string>>()
  for (const l of logs) byDate.set(l.date, (byDate.get(l.date) ?? new Set()).add(l.habitId))
  const good: DailyMetric[] = []
  const bad: DailyMetric[] = []
  for (const d of days) {
    if (!keys.some((k) => d[k] != null)) continue
    const assigned = habits.filter((h) => !h.since || h.since <= d.date)
    if (!assigned.length) continue
    const done = assigned.filter((h) => byDate.get(d.date)?.has(h.id)).length
    ;(done * 2 >= assigned.length ? good : bad).push(d)
  }
  if (good.length < 2 || bad.length < 2) return null
  return {
    good: good.length,
    bad: bad.length,
    rows: keys.map((key) => ({ key, withHabits: average(good.map((d) => d[key])), without: average(bad.map((d) => d[key])) })),
  }
}
