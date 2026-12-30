import { supabase } from '@/lib/supabase'
import { fetchAllPages } from '@/lib/routine/trainingMonitor'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { hasData, toDailyMetrics, type RawDayLog } from './metrics'
import { trafficLight, type TrafficResult, type TrafficThresholds } from './trafficLight'

/**
 * Semáforo para la lista de alumnos (v2): las mismas reglas que la ficha del dashboard, con una carga
 * liviana para todos los alumnos a la vez (solo la rutina activa de cada uno y sus pagos pendientes).
 */

export interface ListRoutine {
  id: string
  student_id: string
  start_date: string | null
}
export interface ListBlock {
  id: string
  routine_id: string
  sort_order: number
  start_date: string | null
  end_date: string | null
}
export interface ListDay {
  id: string
  block_id: string
}

export interface ListLightsInput {
  studentIds: string[]
  routines: ListRoutine[]
  blocks: ListBlock[]
  days: ListDay[]
  logs: RawDayLog[]
  /** Alumno → pagos pendientes con fecha hasta hoy (tabla income). */
  pending: Map<string, number>
  today: string
}

/** Semáforo más los números que se leen en la lista. */
export interface ListLight extends TrafficResult {
  /** Días desde el último registro (o desde que arrancó la rutina). `null` sin rutina activa o si todavía no empezó. */
  idleDays: number | null
  /** Última semana terminada de la rutina activa: días hechos sobre planificados. */
  lastWeek: { planned: number; done: number } | null
  /** Semana en curso según las fechas de la rutina (la misma que muestra la pantalla del alumno). */
  week: { index: number; total: number } | null
}

export function computeListLights(input: ListLightsInput, t: TrafficThresholds): Map<string, ListLight> {
  const routineOf = new Map<string, ListRoutine>()
  for (const r of input.routines) if (!routineOf.has(r.student_id)) routineOf.set(r.student_id, r)
  const out = new Map<string, ListLight>()
  for (const sid of input.studentIds) {
    const r = routineOf.get(sid)
    const blocks = r ? input.blocks.filter((b) => b.routine_id === r.id).sort((a, b) => a.sort_order - b.sort_order) : []
    const weekOfBlock = new Map(blocks.map((b, i) => [b.id, i + 1]))
    const weekOfDay = new Map<string, number>()
    for (const d of input.days) {
      const w = weekOfBlock.get(d.block_id)
      if (w != null) weekOfDay.set(d.id, w)
    }
    const days = r ? toDailyMetrics(input.logs.filter((l) => l.routine_id === r.id), weekOfDay) : []
    // Última semana terminada: mismo criterio que la ficha (lastFinishedWeek).
    const finished = blocks.map((b, i) => ({ b, index: i + 1 })).filter((x) => x.b.end_date && x.b.end_date < input.today).pop()
    const planned = finished ? input.days.filter((d) => d.block_id === finished.b.id).length : 0
    const done = finished ? days.filter((d) => d.week === finished.index && d.status === 'done').length : 0
    const logged = days.filter(hasData)
    const since = r ? (logged[logged.length - 1]?.date ?? r.start_date) : null
    const idleDays = since && since <= input.today ? differenceInCalendarDays(parseISO(input.today), parseISO(since)) : null
    const lastWeek = finished && planned > 0 ? { planned, done: Math.min(done, planned) } : null
    const current = blocks.findIndex((b) => b.start_date && b.end_date && b.start_date <= input.today && input.today <= b.end_date)
    out.set(sid, {
      idleDays,
      lastWeek,
      week: current < 0 ? null : { index: current + 1, total: blocks.length },
      ...trafficLight(
        {
          today: input.today,
          hasActiveRoutine: !!r,
          activeStart: r?.start_date ?? null,
          days,
          lastWeek: finished ? { planned, done: Math.min(done, planned), label: `S${finished.index}` } : null,
          pendingPayments: input.pending.get(sid) ?? 0,
        },
        t,
      ),
    })
  }
  return out
}

const CHUNK = 150
async function inChunks<T>(ids: string[], fetch: (part: string[], from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK)
    out.push(...(await fetchAllPages<T>((from, to) => fetch(part, from, to))))
  }
  return out
}

/** Lee lo necesario para el semáforo de todos los alumnos del entrenador. Solo lectura. */
export async function loadListLightsInput(ownerId: string, studentIds: string[], today: string): Promise<ListLightsInput> {
  const ids = [...new Set(studentIds)]
  const empty = { studentIds: ids, routines: [], blocks: [], days: [], logs: [], pending: new Map<string, number>(), today }
  if (!ids.length) return empty
  const [routines, income] = await Promise.all([
    inChunks<ListRoutine>(ids, (part, from, to) =>
      supabase
        .from('routines')
        .select('id, student_id, start_date')
        .eq('owner_id', ownerId)
        .in('status', ['activa', 'por_vencer'])
        .in('student_id', part)
        .order('start_date', { ascending: false })
        .order('id')
        .range(from, to),
    ),
    inChunks<{ student_id: string }>(ids, (part, from, to) =>
      supabase.from('income').select('student_id').eq('owner_id', ownerId).eq('status', 'pendiente').lte('income_date', today).in('student_id', part).order('id').range(from, to),
    ),
  ])
  const rids = routines.map((r) => r.id)
  const [blocks, logs] = await Promise.all([
    inChunks<ListBlock>(rids, (part, from, to) => supabase.from('routine_blocks').select('id, routine_id, sort_order, start_date, end_date').in('routine_id', part).order('id').range(from, to)),
    inChunks<RawDayLog>(rids, (part, from, to) => supabase.from('routine_day_logs').select('*').in('routine_id', part).order('routine_day_id').range(from, to)),
  ])
  const days = await inChunks<ListDay>(
    blocks.map((b) => b.id),
    (part, from, to) => supabase.from('routine_days').select('id, block_id').in('block_id', part).order('id').range(from, to),
  )
  const pending = new Map<string, number>()
  for (const i of income) pending.set(i.student_id, (pending.get(i.student_id) ?? 0) + 1)
  return { studentIds: ids, routines, blocks, days, logs, pending, today }
}
