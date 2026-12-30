import { supabase } from '@/lib/supabase'
import { supabasePublic } from '@/lib/supabasePublic'
import type { SharedRoutineBlock } from '@/lib/routine/sharedRoutine'
import { CHECKIN_SCALES, type TrainingExtras } from '@/lib/routine/studentTrainingLog'
import { DAILY_SCALES, type ScaleKey } from '@/lib/routine/dailyCheckin'

/**
 * App del alumno, tanda 4 (20261116120000_student_app_extras.sql): progreso, ciclo menstrual,
 * devolución de fin de mes y recordatorio del día de pago.
 */

export interface StudentExtras {
  /** Fecha de hoy según el servidor (yyyy-MM-dd). */
  today: string
  /** Inicios de ciclo, del más nuevo al más viejo. */
  cycles: string[]
  on_pill: boolean
  reviewed_days: string[]
  payment: {
    day_from: number | null
    day_to: number | null
    paid_this_month: boolean
    /**
     * Con 20261230120000_recordatorios_de_pago.sql. Sin esa migración quedan sin definir y el aviso funciona
     * como antes (el mismo día y pasados 5 días hábiles, a todos).
     * `plan_loaded`: tiene un plan cargado o contratado desde la web; a los demás no se les marca nada.
     */
    plan_loaded?: boolean
    /** Comienzo del plan: no se reclama una fecha anterior. */
    plan_since?: string | null
    /** Último cobro registrado o pago confirmado de la web (yyyy-MM-dd). */
    last_paid_on?: string | null
    /** Vencimiento del plan, si no se paga por mes (3, 6 o 12 meses). */
    due_on?: string | null
  }
}

/** `null`: todavía no está activado en la base (o falló): la página no muestra nada de esto. */
export async function fetchSharedStudentExtras(token: string): Promise<StudentExtras | null> {
  try {
    const { data, error } = await supabasePublic.rpc('get_shared_student_extras', { p_token: token })
    if (error || data == null) return null
    const d = data as Partial<StudentExtras>
    return {
      today: d.today ?? new Date().toISOString().slice(0, 10),
      cycles: d.cycles ?? [],
      on_pill: !!d.on_pill,
      reviewed_days: d.reviewed_days ?? [],
      payment: {
        day_from: d.payment?.day_from ?? null,
        day_to: d.payment?.day_to ?? null,
        paid_this_month: !!d.payment?.paid_this_month,
        plan_loaded: d.payment?.plan_loaded,
        plan_since: d.payment?.plan_since ?? null,
        last_paid_on: d.payment?.last_paid_on ?? null,
        due_on: d.payment?.due_on ?? null,
      },
    }
  } catch {
    return null
  }
}

async function call(fn: string, args: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabasePublic.rpc(fn, args)
  if (error || !(data as { ok?: boolean } | null)?.ok) throw new Error('No se pudo guardar. Intentá de nuevo.')
}

export const saveSharedMonthReview = (token: string, dayId: string, r: { review: string; rating: number | null; shareOk: boolean }) =>
  call('save_shared_month_review', { p_token: token, p_day_id: dayId, p_review: r.review, p_rating: r.rating, p_share_ok: r.shareOk })
export const saveSharedCycleStart = (token: string, date: string) => call('save_shared_cycle_start', { p_token: token, p_date: date })
export const saveSharedCyclePill = (token: string, onPill: boolean) => call('save_shared_cycle_pill', { p_token: token, p_on_pill: onPill })

// ───────────── Día de pago ─────────────

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Días hábiles (lunes a viernes) entre dos fechas, sin contar la primera. */
export function businessDaysBetween(fromYmd: string, toYmd: string): number {
  const from = new Date(`${fromYmd}T12:00:00`)
  const to = new Date(`${toYmd}T12:00:00`)
  let n = 0
  for (const d = new Date(from); d < to; ) {
    d.setDate(d.getDate() + 1)
    const w = d.getDay()
    if (w !== 0 && w !== 6) n += 1
  }
  return n
}

export type PaymentNotice = { level: 'due' | 'late'; title: string; body: string }

/** Días antes del pago en que empieza a avisar (pedido del entrenador: 5 días antes, el día anterior y el mismo día). */
export const PAYMENT_REMINDER_DAYS = 5

const noon = (d: string) => new Date(`${d}T12:00:00`)
const daysBetween = (from: string, to: string) => Math.round((noon(to).getTime() - noon(from).getTime()) / 86_400_000)

/**
 * Próxima fecha que falta pagar. Un pago de hasta 5 días antes cuenta para esa fecha. Si quedó sin pagar la del mes
 * pasado, es esa: solo cuando consta que ya venía pagando o que el plan había empezado.
 */
export function nextPaymentDue(p: StudentExtras['payment'], todayYmd: string): string | null {
  const paid = p.last_paid_on ?? null
  const covered = (due: string, from: string) => paid != null && paid >= from && daysBetween(paid, due) < 32
  const early = (due: string) => {
    const d = noon(due)
    d.setDate(d.getDate() - PAYMENT_REMINDER_DAYS)
    return ymd(d)
  }
  if (p.due_on) return paid != null && paid >= early(p.due_on) ? null : p.due_on
  const day = p.day_to ?? p.day_from
  if (day == null) return null
  const today = noon(todayYmd)
  for (const add of [-1, 0, 1]) {
    const y = today.getFullYear()
    const m = today.getMonth() + add
    const due = ymd(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), 12))
    if (p.plan_since && due < p.plan_since) continue
    if (add < 0 && !paid && !p.plan_since) continue
    // Cualquier cobro del mes cuenta (como en Finanzas), y también uno adelantado a fin del mes anterior.
    const monthStart = `${due.slice(0, 7)}-01`
    if (!covered(due, early(due) < monthStart ? early(due) : monthStart) && !(add === 0 && p.paid_this_month)) return due
  }
  return null
}

function plannedPaymentNotice(p: StudentExtras['payment'], todayYmd: string): PaymentNotice | null {
  const due = nextPaymentDue(p, todayYmd)
  if (!due) return null
  const left = daysBetween(todayYmd, due)
  if (left > PAYMENT_REMINDER_DAYS) return null
  if (left >= 0) {
    const when = left === 0 ? 'Hoy es tu fecha de pago' : left === 1 ? 'Mañana es tu fecha de pago' : `En ${left} días es tu fecha de pago`
    return { level: 'due', title: when, body: 'Es solo un recordatorio. Si ya lo hiciste, no hace falta que hagas nada.' }
  }
  if (businessDaysBetween(due, todayYmd) <= 5) return null
  return {
    level: 'late',
    title: 'Tu pago todavía figura pendiente',
    body: `Tu fecha era el ${Number(due.slice(8))}/${Number(due.slice(5, 7))}. Si ya lo hiciste, avisale a tu entrenador para que lo registre.`,
  }
}

/**
 * Recordatorio de pago para el alumno. «due»: está dentro de su ventana de pago del mes.
 * «late»: pasaron más de 5 días hábiles del último día y no hay cobro registrado este mes.
 * Sin ventana cargada o con un cobro del mes, no hay aviso.
 */
export function paymentNotice(p: StudentExtras['payment'], todayYmd: string): PaymentNotice | null {
  if (p.plan_loaded === false) return null
  if (p.plan_loaded) return plannedPaymentNotice(p, todayYmd)
  if (p.paid_this_month) return null
  const last = p.day_to ?? p.day_from
  const first = p.day_from ?? p.day_to
  if (last == null || first == null) return null
  const today = new Date(`${todayYmd}T12:00:00`)
  const dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const day = today.getDate()
  const lo = Math.min(first, dim)
  const hi = Math.min(Math.max(first, last), dim)
  if (day >= lo && day <= hi) {
    return {
      level: 'due',
      title: lo === hi ? 'Hoy es tu fecha de pago' : 'Estás en tu fecha de pago',
      body: 'Es solo un recordatorio. Si ya lo hiciste, no hace falta que hagas nada.',
    }
  }
  if (day > hi) {
    const due = ymd(new Date(today.getFullYear(), today.getMonth(), hi))
    if (businessDaysBetween(due, todayYmd) > 5) {
      return {
        level: 'late',
        title: 'Tu pago de este mes todavía figura pendiente',
        body: `Tu fecha era el ${hi}. Si ya lo hiciste, avisale a tu entrenador para que lo registre.`,
      }
    }
  }
  return null
}

// ───────────── Ciclo ─────────────

/** Día del ciclo en curso (1 = primer día de menstruación) o `null` si no hay registros o es viejo. */
export function cycleDay(cycles: string[], todayYmd: string): number | null {
  const last = cycles[0]
  if (!last) return null
  const days = Math.round((new Date(`${todayYmd}T12:00:00`).getTime() - new Date(`${last}T12:00:00`).getTime()) / 86_400_000)
  return days >= 0 && days <= 60 ? days + 1 : null
}

/** Etapa orientativa para un ciclo de 28 días. */
export function cyclePhase(day: number): string {
  if (day <= 5) return 'Menstruación'
  if (day <= 13) return 'Fase folicular'
  if (day <= 16) return 'Ovulación'
  if (day <= 28) return 'Fase lútea'
  return 'Ciclo largo: registrá el nuevo inicio cuando llegue'
}

// ───────────── Progreso ─────────────

export interface WeekProgress {
  label: string
  total: number
  done: number
  missed: number
  /** Promedios del chequeo previo (1 a 5) de los días con registro; `null` si no hubo. */
  averages: Record<'sleep' | 'energy' | 'stress' | 'soreness', number | null>
  /** Esfuerzo promedio de las sesiones (Borg 1-10). */
  effort: number | null
}

export interface LiftProgress {
  name: string
  firstKg: number
  lastKg: number
  firstLabel: string
  lastLabel: string
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)
const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

export interface CheckinAverages extends Omit<WeekProgress, 'label'> {
  /** Días en los que respondió el chequeo previo. */
  checkins: number
  /** Hay algo para mostrar (algún día cerrado o algún chequeo). */
  withData: boolean
}

/** Promedios del chequeo previo y del esfuerzo para un grupo de días (una semana o toda la rutina). */
export function checkinAverages(dayIds: string[], extras: TrainingExtras): CheckinAverages {
  const logs = dayIds.map((id) => extras.days[id]).filter((l): l is NonNullable<typeof l> => !!l)
  const averages = Object.fromEntries(
    CHECKIN_SCALES.map((s) => [s.key, avg(logs.map((l) => l[s.key]).filter((v): v is number => v != null))]),
  ) as WeekProgress['averages']
  const done = logs.filter((l) => l.status === 'done').length
  const missed = logs.filter((l) => l.status === 'missed').length
  const checkins = logs.filter((l) => CHECKIN_SCALES.some((s) => l[s.key] != null)).length
  return {
    total: dayIds.length,
    done,
    missed,
    averages,
    effort: avg(logs.map((l) => l.effort).filter((v): v is number => v != null)),
    checkins,
    withData: done + missed > 0 || checkins > 0,
  }
}

/** Resumen por semana de la rutina: días cerrados y cómo llegó el alumno a entrenar. */
export function weeklyProgress(blocks: SharedRoutineBlock[], extras: TrainingExtras): WeekProgress[] {
  return blocks.map((b, i) => {
    const { total, done, missed, averages, effort } = checkinAverages(b.days.map((d) => d.id), extras)
    return { label: b.name?.trim() || `Semana ${i + 1}`, total, done, missed, averages, effort }
  })
}

export interface ScaleTrend {
  key: ScaleKey
  short: string
  good: 'high' | 'low'
  /** Promedio de cada semana de la rutina (1 a 5), `null` si esa semana no respondió. */
  weeks: (number | null)[]
  /** Última semana con datos contra la primera, leído a favor del alumno (menos estrés = mejor). */
  trend: 'better' | 'worse' | 'same' | null
}

/** «Tu progreso» del link (feedback nov3, punto 8): cada escala del chequeo diario, semana a semana. */
export function scaleTrends(blocks: SharedRoutineBlock[], extras: TrainingExtras): ScaleTrend[] {
  return DAILY_SCALES.map((s) => {
    const weeks = blocks.map((b) => {
      const vals = b.days.map((d) => extras.days[d.id]?.[s.key]).filter((v): v is number => typeof v === 'number')
      return avg(vals)
    })
    const filled = weeks.filter((v): v is number => v != null)
    let trend: ScaleTrend['trend'] = null
    if (filled.length >= 2) {
      const diff = (filled[filled.length - 1]! - filled[0]!) * (s.good === 'high' ? 1 : -1)
      trend = diff >= 0.3 ? 'better' : diff <= -0.3 ? 'worse' : 'same'
    }
    return { key: s.key, short: s.short, good: s.good, weeks, trend }
  }).filter((t) => t.weeks.some((v) => v != null))
}

/** Cuánto subió un ejercicio, en % (sin mostrar los kilos). */
export function liftGainPct(l: Pick<LiftProgress, 'firstKg' | 'lastKg'>): number {
  return l.firstKg > 0 ? Math.round(((l.lastKg - l.firstKg) / l.firstKg) * 100) : 0
}

/**
 * Ejercicios que el alumno cargó con kilos en más de una semana: el mejor peso de la primera
 * semana en que lo anotó contra el de la última. Los que más subieron primero.
 */
export function liftProgress(blocks: SharedRoutineBlock[], kgOf: (exerciseId: string) => number[], limit = 5): LiftProgress[] {
  const byName = new Map<string, { name: string; weeks: { label: string; kg: number }[] }>()
  blocks.forEach((b, i) => {
    const best = new Map<string, { name: string; kg: number }>()
    for (const d of b.days)
      for (const ex of d.exercises) {
        if (!ex.name) continue
        const kgs = kgOf(ex.id).filter((k) => k > 0)
        if (!kgs.length) continue
        const key = norm(ex.name)
        const top = Math.max(...kgs)
        if (!best.has(key) || best.get(key)!.kg < top) best.set(key, { name: ex.name, kg: top })
      }
    for (const [key, v] of best) {
      const entry = byName.get(key) ?? { name: v.name, weeks: [] }
      entry.weeks.push({ label: b.name?.trim() || `Semana ${i + 1}`, kg: v.kg })
      byName.set(key, entry)
    }
  })
  return [...byName.values()]
    .filter((e) => e.weeks.length >= 2)
    .map((e) => {
      const first = e.weeks[0]!
      const last = e.weeks[e.weeks.length - 1]!
      return { name: e.name, firstKg: first.kg, lastKg: last.kg, firstLabel: first.label, lastLabel: last.label }
    })
    .sort((a, b) => b.lastKg - b.firstKg - (a.lastKg - a.firstKg))
    .slice(0, limit)
}

// ───────────── Lado del entrenador ─────────────

export interface MonthReview {
  routine_id: string
  student_id: string
  student_name: string
  routine_name: string
  review: string
  rating: number | null
  share_ok: boolean
  created_at: string
}

/** Devoluciones de fin de mes de los últimos 90 días. Sin la migración devuelve vacío. */
export async function fetchRecentMonthReviews(ownerId: string): Promise<MonthReview[]> {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString()
  const { data, error } = await supabase
    .from('routine_month_reviews')
    .select('routine_id, student_id, review, rating, share_ok, created_at, student:students(full_name), routine:routines(name)')
    .eq('owner_id', ownerId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(30)
  if (error || !data) return []
  type One<T> = T | T[] | null
  const one = <T,>(x: One<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : x)
  return (data as unknown as (Omit<MonthReview, 'student_name' | 'routine_name'> & { student: One<{ full_name?: string | null }>; routine: One<{ name?: string | null }> })[]).map(
    ({ student, routine, ...r }) => ({ ...r, student_name: one(student)?.full_name ?? 'Alumno', routine_name: one(routine)?.name ?? '' }),
  )
}

/** Si la alumna indicó que toma pastillas (para la ficha del entrenador). */
export async function fetchCycleOnPill(studentId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('student_cycle_settings').select('on_pill').eq('student_id', studentId).maybeSingle()
  if (error) return null
  return data ? !!(data as { on_pill: boolean }).on_pill : null
}
