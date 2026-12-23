import type { DashCore, RoutineVolume, TrainingDetail } from '@/lib/studentDashboard/load'
import type { DailyMetric, DashPeriod, PeriodWindow } from '@/lib/studentDashboard/metrics'
import type { VolumeData } from '@/lib/volume/volumeData'

/** Lo que comparten las pestañas del dashboard por alumno. */
export interface DashCtx {
  ownerId: string
  studentId: string
  today: string
  core: DashCore
  period: DashPeriod
  win: PeriodWindow | null
  prevWin: PeriodWindow | null
  /** Días del período elegido y del anterior. */
  cur: DailyMetric[]
  prev: DailyMetric[]
  /** Rutina en foco: la del período «Rutina», o la activa, o la última. */
  focusRoutineId: string | null
  previousRoutineId: string | null
  detail: TrainingDetail | undefined
  volume: { data: VolumeData; focus: RoutineVolume | null; previous: RoutineVolume | null } | undefined
  openRoutine: (id: string) => void
}

export type DashTab = 'resumen' | 'rutina' | 'bienestar' | 'fuerza' | 'cuerpo' | 'linea' | 'cierre' | 'datos'

export const DASH_TABS: { value: DashTab; label: string }[] = [
  { value: 'resumen', label: 'Resumen' },
  { value: 'rutina', label: 'Rutina' },
  { value: 'bienestar', label: 'Bienestar' },
  { value: 'fuerza', label: 'Fuerza y volumen' },
  { value: 'cuerpo', label: 'Cuerpo y nutrición' },
  { value: 'linea', label: 'Línea de tiempo' },
  { value: 'cierre', label: 'Notas y cierre' },
  { value: 'datos', label: 'Datos del alumno' },
]

/** Semana de la rutina en foco que corresponde a la ventana (o la de hoy, o la última). */
export function focusWeekIndex(ctx: Pick<DashCtx, 'core' | 'focusRoutineId' | 'win' | 'today'>): number | null {
  const span = ctx.core.spans.find((s) => s.id === ctx.focusRoutineId)
  if (!span?.weeks.length) return null
  if (ctx.win?.week && ctx.win.routineId === span.id) return ctx.win.week
  const ref = ctx.win && ctx.win.to < ctx.today ? ctx.win.to : ctx.today
  const inside = span.weeks.find((w) => w.start && w.end && w.start <= ref && ref <= w.end)
  if (inside) return inside.index
  const started = span.weeks.filter((w) => w.start && w.start <= ref)
  return (started[started.length - 1] ?? span.weeks[0])!.index
}
