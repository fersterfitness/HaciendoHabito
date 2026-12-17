import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'
import { es } from 'date-fns/locale'

/**
 * Dashboard por alumno (etapa 1): una fila por día registrado en la app del alumno, con la fecha real
 * y la semana de la rutina. Los días sin dato son huecos, nunca cero; los promedios los ignoran.
 */

export type DashPeriod = 'day' | 'week' | 'month' | 'year' | 'routine'

export const WELLNESS_KEYS = ['sleep', 'energy', 'stress', 'soreness', 'motivation', 'recovery', 'hydration', 'nutrition'] as const
export type WellnessKey = (typeof WELLNESS_KEYS)[number]
export type MetricKey = WellnessKey | 'effort'

export const METRIC_LABEL: Record<MetricKey, string> = {
  sleep: 'Sueño',
  energy: 'Energía',
  stress: 'Estrés',
  soreness: 'Molestias',
  motivation: 'Motivación',
  recovery: 'Recuperación',
  hydration: 'Hidratación',
  nutrition: 'Alimentación',
  effort: 'Esfuerzo',
}

/** Más alto es mejor (true) o peor (false). El esfuerzo es neutro. */
export const METRIC_GOOD_HIGH: Record<MetricKey, boolean | null> = {
  sleep: true,
  energy: true,
  stress: false,
  soreness: false,
  motivation: true,
  recovery: true,
  hydration: true,
  nutrition: true,
  effort: null,
}

export interface DailyMetric {
  /** yyyy-MM-dd real: el día que cerró o, si no cerró, el del chequeo. */
  date: string
  routineId: string
  routineDayId: string
  /** Semana de la rutina (1, 2, …) o null si el día no está en un bloque. */
  week: number | null
  status: 'done' | 'missed' | null
  effort: number | null
  sleep: number | null
  energy: number | null
  stress: number | null
  soreness: number | null
  motivation: number | null
  recovery: number | null
  hydration: number | null
  nutrition: number | null
  sleepHours: string | null
  painKind: string | null
  painAreas: string[]
  painNote: string
  nutritionIssue: string | null
  stepsAvg: string | null
  cycleAnswer: string | null
  durationMin: number | null
  checkinNote: string
  missedReason: string
}

export type RawDayLog = {
  routine_day_id: string
  routine_id: string
  status: string | null
  status_date: string | null
  checkin_at: string | null
  updated_at?: string | null
  effort: number | null
  sleep: number | null
  energy: number | null
  stress: number | null
  soreness: number | null
  motivation?: number | null
  recovery?: number | null
  hydration?: number | null
  nutrition?: number | null
  sleep_hours?: string | null
  pain_kind?: string | null
  pain_areas?: string[] | null
  pain_note?: string | null
  nutrition_issue?: string | null
  steps_avg?: string | null
  cycle_answer?: string | null
  duration_min?: number | null
  checkin_note?: string | null
  missed_reason?: string | null
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Convierte los registros crudos; `weekOfDay` da la semana de la rutina de cada día. */
export function toDailyMetrics(rows: RawDayLog[], weekOfDay: Map<string, number>): DailyMetric[] {
  const out: DailyMetric[] = []
  for (const r of rows) {
    const date = r.status_date ?? r.checkin_at?.slice(0, 10) ?? r.updated_at?.slice(0, 10) ?? null
    if (!date) continue
    out.push({
      date,
      routineId: r.routine_id,
      routineDayId: r.routine_day_id,
      week: weekOfDay.get(r.routine_day_id) ?? null,
      status: r.status === 'done' || r.status === 'missed' ? r.status : null,
      effort: num(r.effort),
      sleep: num(r.sleep),
      energy: num(r.energy),
      stress: num(r.stress),
      soreness: num(r.soreness),
      motivation: num(r.motivation),
      recovery: num(r.recovery),
      hydration: num(r.hydration),
      nutrition: num(r.nutrition),
      sleepHours: r.sleep_hours ?? null,
      painKind: r.pain_kind ?? null,
      painAreas: r.pain_areas ?? [],
      painNote: (r.pain_note ?? '').trim(),
      nutritionIssue: r.nutrition_issue ?? null,
      stepsAvg: r.steps_avg ?? null,
      cycleAnswer: r.cycle_answer ?? null,
      // Solo en días terminados: si el alumno deshace el cierre, los minutos viejos no cuentan.
      durationMin: r.status === 'done' ? num(r.duration_min) : null,
      checkinNote: (r.checkin_note ?? '').trim(),
      missedReason: (r.missed_reason ?? '').trim(),
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Hay algo cargado ese día (chequeo o cierre). */
export function hasData(m: DailyMetric): boolean {
  return m.status != null || WELLNESS_KEYS.some((k) => m[k] != null) || m.effort != null
}

export function average(values: (number | null | undefined)[]): number | null {
  const xs = values.filter((v): v is number => typeof v === 'number')
  return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null
}

export function metricAverage(days: DailyMetric[], key: MetricKey): number | null {
  return average(days.map((d) => d[key]))
}

// ─── Ventanas de período ────────────────────────────────────────────────────

export interface RoutineSpan {
  id: string
  name: string
  start: string | null
  end: string | null
  status: string
  /** Semanas de la rutina con sus fechas (bloques). */
  weeks: { index: number; name: string; start: string | null; end: string | null; phase: string | null; dayIds: string[] }[]
}

export interface PeriodWindow {
  from: string
  to: string
  label: string
  /** Cómo se agrupa: semana de la rutina o semana calendario, etc. */
  basis: string
  routineId?: string
  /** Para «Semana»: número de semana de la rutina. */
  week?: number
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const p = (s: string) => parseISO(s)

/**
 * Ventana del período que contiene `ref` (offset 0) o las anteriores (offset -1, -2…).
 * «Semana» usa la semana de la rutina activa si `ref` cae en una; si no, la semana calendario.
 */
export function periodWindow(period: DashPeriod, today: string, offset: number, routines: RoutineSpan[], activeId: string | null): PeriodWindow | null {
  const t = p(today)
  if (period === 'day') {
    const d = ymd(addDays(t, offset))
    return { from: d, to: d, label: format(p(d), "EEEE d 'de' MMMM", { locale: es }), basis: 'Día' }
  }
  if (period === 'week') {
    const active = routines.find((r) => r.id === activeId)
    if (active) {
      const dated = active.weeks.filter((w) => w.start && w.end)
      const cur = dated.findIndex((w) => w.start! <= today && today <= w.end!)
      const idx = cur >= 0 ? cur + offset : -1
      const w = dated[idx]
      if (cur >= 0 && w) return { from: w.start!, to: w.end!, label: `${active.name} · S${w.index}`, basis: 'Semana de la rutina', routineId: active.id, week: w.index }
    }
    const mon = startOfWeek(addDays(t, offset * 7), { weekStartsOn: 1 })
    return { from: ymd(mon), to: ymd(addDays(mon, 6)), label: `Semana del ${format(mon, 'd MMM', { locale: es })}`, basis: 'Semana calendario' }
  }
  if (period === 'month') {
    const d = new Date(t.getFullYear(), t.getMonth() + offset, 1)
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
    return { from: ymd(d), to: ymd(end), label: format(d, 'MMMM yyyy', { locale: es }), basis: 'Mes (fecha real)' }
  }
  if (period === 'year') {
    const y = t.getFullYear() + offset
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), basis: 'Año (fecha real)' }
  }
  const ordered = routines.filter((r) => r.start).sort((a, b) => a.start!.localeCompare(b.start!))
  const base = activeId ? ordered.findIndex((r) => r.id === activeId) : ordered.length - 1
  const r = ordered[(base < 0 ? ordered.length - 1 : base) + offset]
  if (!r) return null
  return { from: r.start!, to: r.end ?? today, label: r.name, basis: 'Rutina', routineId: r.id }
}

/** Días de la ventana. En «Rutina» se filtra por rutina, no por fecha. */
export function daysIn(days: DailyMetric[], w: PeriodWindow | null, period: DashPeriod): DailyMetric[] {
  if (!w) return []
  if (period === 'routine' && w.routineId) return days.filter((d) => d.routineId === w.routineId)
  return days.filter((d) => d.date >= w.from && d.date <= w.to)
}

export interface Kpi {
  key: MetricKey
  value: number | null
  delta: number | null
  /** 'better' | 'worse' | 'same' según si más alto es mejor; null si no hay con qué comparar. */
  tone: 'better' | 'worse' | 'same' | null
}

export function kpis(keys: MetricKey[], cur: DailyMetric[], prev: DailyMetric[]): Kpi[] {
  return keys.map((key) => {
    const value = metricAverage(cur, key)
    const before = metricAverage(prev, key)
    const delta = value != null && before != null ? Math.round((value - before) * 10) / 10 : null
    const goodHigh = METRIC_GOOD_HIGH[key]
    const tone = delta == null ? null : delta === 0 || goodHigh == null ? 'same' : (delta > 0) === goodHigh ? 'better' : 'worse'
    return { key, value, delta, tone }
  })
}

export interface SeriesPoint {
  key: string
  label: string
  values: Partial<Record<MetricKey | 'readiness', number | null>>
}

/**
 * Puntos del gráfico: por día en Día/Semana/Mes, por mes en Año y por semana de la rutina en Rutina.
 * Los períodos sin dato quedan con valores null (hueco en el gráfico).
 */
export function series(days: DailyMetric[], w: PeriodWindow | null, period: DashPeriod, keys: MetricKey[], weights?: ReadinessWeights): SeriesPoint[] {
  if (!w) return []
  const pick = (list: DailyMetric[]) => {
    const values: SeriesPoint['values'] = {}
    for (const k of keys) values[k] = metricAverage(list, k)
    if (weights) values.readiness = average(list.map((d) => readinessIndex(d, weights)))
    return values
  }
  if (period === 'year') {
    const y = w.from.slice(0, 4)
    return Array.from({ length: 12 }, (_, i) => {
      const m = `${y}-${String(i + 1).padStart(2, '0')}`
      return { key: m, label: format(p(`${m}-01`), 'MMM', { locale: es }), values: pick(days.filter((d) => d.date.startsWith(m))) }
    })
  }
  if (period === 'routine') {
    const weeks = [...new Set(days.map((d) => d.week).filter((x): x is number => x != null))].sort((a, b) => a - b)
    const max = Math.max(0, ...weeks)
    return Array.from({ length: max }, (_, i) => ({ key: `S${i + 1}`, label: `S${i + 1}`, values: pick(days.filter((d) => d.week === i + 1)) }))
  }
  const out: SeriesPoint[] = []
  const n = differenceInCalendarDays(p(w.to), p(w.from))
  for (let i = 0; i <= n; i++) {
    const d = ymd(addDays(p(w.from), i))
    const label = period === 'month' ? format(p(d), 'd') : format(p(d), 'EEE d', { locale: es })
    out.push({ key: d, label, values: pick(days.filter((x) => x.date === d)) })
  }
  return out
}

// ─── Índice de preparación (opcional) ───────────────────────────────────────

export type ReadinessWeights = Record<'sleep' | 'energy' | 'recovery' | 'stress' | 'soreness', number>
export const DEFAULT_READINESS_WEIGHTS: ReadinessWeights = { sleep: 1, energy: 1, recovery: 1, stress: 1, soreness: 1 }

/**
 * 0 a 100: promedio ponderado de sueño, energía y recuperación, y de estrés y molestias invertidos
 * (escalas 1 a 5). Sin ningún dato, null.
 */
export function readinessIndex(d: Pick<DailyMetric, 'sleep' | 'energy' | 'recovery' | 'stress' | 'soreness'>, w: ReadinessWeights): number | null {
  let sum = 0
  let total = 0
  const add = (v: number | null, weight: number, invert: boolean) => {
    if (v == null || weight <= 0) return
    const score = ((invert ? 5 - v : v - 1) / 4) * 100
    sum += score * weight
    total += weight
  }
  add(d.sleep, w.sleep, false)
  add(d.energy, w.energy, false)
  add(d.recovery, w.recovery, false)
  add(d.stress, w.stress, true)
  add(d.soreness, w.soreness, true)
  return total ? Math.round(sum / total) : null
}

// ─── Mapa de calor ──────────────────────────────────────────────────────────

/** Últimos `n` días hasta `today`, con el valor del día (o null). */
export function heatmap(days: DailyMetric[], today: string, keys: MetricKey[], n = 14): { date: string; values: Partial<Record<MetricKey, number | null>> }[] {
  return Array.from({ length: n }, (_, i) => {
    const date = ymd(addDays(p(today), i - n + 1))
    const list = days.filter((d) => d.date === date)
    return { date, values: Object.fromEntries(keys.map((k) => [k, metricAverage(list, k)])) }
  })
}

// ─── Zonas de dolor ─────────────────────────────────────────────────────────

export interface PainZone {
  area: string
  days: number
  /** Registros seguidos (del alumno) con esa zona, contando hasta el último registro. */
  currentStreak: number
  longestStreak: number
  first: string
  last: string
  avgSoreness: number | null
  routineDayIds: string[]
}

/**
 * Por zona marcada: cuántos días, primera y última fecha, molestias promedio y rachas. La racha cuenta
 * registros seguidos del alumno (entrena 3 o 4 veces por semana, no todos los días).
 */
export function painZones(days: DailyMetric[]): PainZone[] {
  const logged = days.filter(hasData)
  const areas = new Set(logged.flatMap((d) => d.painAreas))
  const zones: PainZone[] = []
  for (const area of areas) {
    const hits = logged.filter((d) => d.painAreas.includes(area))
    let run = 0
    let longest = 0
    for (const d of logged) {
      run = d.painAreas.includes(area) ? run + 1 : 0
      longest = Math.max(longest, run)
    }
    zones.push({
      area,
      days: new Set(hits.map((h) => h.date)).size,
      currentStreak: run,
      longestStreak: longest,
      first: hits[0]!.date,
      last: hits[hits.length - 1]!.date,
      avgSoreness: metricAverage(hits, 'soreness'),
      routineDayIds: [...new Set(hits.map((h) => h.routineDayId))],
    })
  }
  return zones.sort((a, b) => b.currentStreak - a.currentStreak || b.days - a.days)
}

// ─── Ciclo menstrual ────────────────────────────────────────────────────────

export type CyclePhase = 'menstrual' | 'folicular' | 'ovulacion' | 'lutea'
export const CYCLE_PHASE_LABEL: Record<CyclePhase, string> = { menstrual: 'Menstrual', folicular: 'Folicular', ovulacion: 'Ovulación', lutea: 'Lútea' }

/** Fase estimada de `date` a partir del último inicio de ciclo cargado antes. */
export function cyclePhase(date: string, cycles: { cycle_start_date: string; cycle_length: number }[]): { phase: CyclePhase; day: number } | null {
  const start = cycles
    .filter((c) => c.cycle_start_date <= date)
    .sort((a, b) => b.cycle_start_date.localeCompare(a.cycle_start_date))[0]
  if (!start) return null
  const length = start.cycle_length > 0 ? start.cycle_length : 28
  const day = differenceInCalendarDays(p(date), p(start.cycle_start_date)) + 1
  if (day > length + 7) return null // sin un inicio nuevo cargado, no se adivina
  const d = ((day - 1) % length) + 1
  const ovulation = length - 14
  const phase: CyclePhase = d <= 5 ? 'menstrual' : d < ovulation - 1 ? 'folicular' : d <= ovulation + 1 ? 'ovulacion' : 'lutea'
  return { phase, day: d }
}

// ─── Formato ────────────────────────────────────────────────────────────────

export const fmt1 = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n * 10) / 10).replace('.', ','))
export const fmtDay = (d: string) => format(p(d), 'd/M')
