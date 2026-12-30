import type { DashCore, RoutineVolume, TrainingDetail } from '@/lib/studentDashboard/load'
import type { DailyMetric, DashPeriod, PeriodWindow } from '@/lib/studentDashboard/metrics'
import type { VolumeData } from '@/lib/volume/volumeData'
import type { StudentTab } from '@/lib/students/studentHref'
import { BarChart3, CalendarRange, Dumbbell, HeartPulse, History, LayoutDashboard, NotebookPen, Salad, UserRound, type LucideIcon } from 'lucide-react'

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
  /** Cambia de solapa dentro de la pantalla del alumno. */
  goTo: (tab: StudentTab) => void
}

/** Orden fijo de las solapas (el mismo de `STUDENT_TABS`). */
export const DASH_TABS: { value: StudentTab; label: string; icon: LucideIcon }[] = [
  { value: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { value: 'rutina', label: 'Rutina', icon: Dumbbell },
  { value: 'calendario', label: 'Calendario', icon: CalendarRange },
  { value: 'bienestar', label: 'Bienestar', icon: HeartPulse },
  { value: 'fuerza', label: 'Fuerza y volumen', icon: BarChart3 },
  { value: 'cuerpo', label: 'Cuerpo y nutrición', icon: Salad },
  { value: 'linea', label: 'Línea de tiempo', icon: History },
  { value: 'cierre', label: 'Notas y cierre', icon: NotebookPen },
  { value: 'datos', label: 'Datos del alumno', icon: UserRound },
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
