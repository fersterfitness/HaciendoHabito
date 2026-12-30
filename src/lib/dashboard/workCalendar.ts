import { addDays, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import type { AlertRoutine } from '@/lib/routine/trainingWeek'
import type { Priority } from './board'

export type CalendarLayer = 'tareas' | 'turnos' | 'avisos'

export interface CalendarEvent {
  id: string
  layer: CalendarLayer
  /** YYYY-MM-DD. `end` igual a `start` salvo en los períodos (la última semana de una rutina). */
  start: string
  end: string
  time: string | null
  title: string
  detail: string | null
  student: { id: string; name: string; avatar: string | null } | null
  /** A dónde lleva. */
  href: string | null
  priority: Priority | null
  /** Tarea propia: se abre para editarla en vez de llevar a otra pantalla. */
  taskId?: string
  /** Resalta la última semana de la rutina. */
  highlight?: boolean
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/** Días que muestra el mes (semanas completas, de lunes a domingo). */
export function monthGrid(month: Date): string[] {
  const last = ymd(endOfWeek(endOfMonth(month), { weekStartsOn: 1 }))
  const out: string[] = []
  for (let d = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }); ymd(d) <= last; d = addDays(d, 1)) out.push(ymd(d))
  return out
}

/** Lo que cae en un día: primero lo que tiene hora, después el resto. */
export function eventsOn(events: CalendarEvent[], day: string): CalendarEvent[] {
  return events.filter((e) => e.start <= day && day <= e.end).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.title.localeCompare(b.title, 'es'))
}

export interface LastWeekSpan {
  routineId: string
  studentId: string
  studentName: string
  avatar: string | null
  start: string
  end: string
}

/** Última semana de cada rutina activa, con las fechas que cargó el entrenador. Sin fechas, no se inventa: no sale. */
export function lastWeekSpans(routines: AlertRoutine[]): LastWeekSpan[] {
  return routines.flatMap((r) => {
    const last = r.blocks[r.blocks.length - 1]
    if (r.blocks.length < 2 || !last?.start_date || !last.end_date) return []
    return [{ routineId: r.id, studentId: r.studentId, studentName: r.studentName, avatar: r.studentAvatar ?? null, start: last.start_date.slice(0, 10), end: last.end_date.slice(0, 10) }]
  })
}

/** Todos los días del mes que caen en ese día de la semana (0 = domingo). */
export function weekdaysOf(days: string[], weekday: number): string[] {
  return days.filter((d) => parseISO(d).getDay() === weekday)
}
