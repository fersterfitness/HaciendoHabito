import { StudentAvatar } from '@/components/students/StudentAvatar'
import { Button } from '@/components/ui/Button'
import type { LatestWeekStatus } from '@/lib/checkIn/latestWeekStatus'
import { weekStatusOrEmpty } from '@/lib/checkIn/routineWeekProgress'
import type { StudentPaymentRow } from '@/lib/finance/studentPayments'
import type { ListLight } from '@/lib/studentDashboard/listLights'
import { LIGHT_LABEL, type Light } from '@/lib/studentDashboard/trafficLight'
import { cn } from '@/lib/utils'
import type { Student, StudentPlanAssignment } from '@/types/database'
import { LightDot } from './dashboard/dashUi'
import { planTile, routineTile, STATUS_LABEL, type Tile } from './studentTiles'

const TONE_LIGHT: Partial<Record<NonNullable<Tile['tone']>, Light>> = { rose: 'red', butter: 'yellow' }

/** Dato corto de la fila: el color queda en el puntito, no en el fondo. */
function Chip({ label, value, hint, light, className }: { label: string; value: string; hint?: string; light?: Light; className?: string }) {
  return (
    <span
      title={hint}
      className={cn('inline-flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-lg bg-surface-elevated px-2 text-xs text-ink-primary', className)}
    >
      {light ? <LightDot light={light} /> : null}
      <span className="sr-only">{label}: </span>
      <span className="truncate tabular-nums">{value}</span>
    </span>
  )
}

/** «S3/5», «Última semana», «Mes cerrado» o «Sin rutina». */
function routineShort(tile: Tile, hasRoutine: boolean, total: number, week: LatestWeekStatus, byDate: ListLight['week'] | undefined): string {
  if (!hasRoutine) return 'Sin rutina'
  if (week.finished || week.lastWeek) return tile.value
  // Por fecha, igual que en la pantalla del alumno; sin fechas cargadas, la que avisó desde su link.
  if (byDate) return byDate.index === byDate.total && byDate.total > 1 ? 'Última semana' : `S${byDate.index}/${byDate.total}`
  return week.weekNumber && total ? `S${week.weekNumber}/${total}` : tile.value
}

function activityChip(light: ListLight | undefined): { value: string; hint: string; light?: Light } {
  if (!light || light.idleDays == null) return { value: 'Sin datos', hint: 'No tiene una rutina en curso para medir' }
  const week = light.lastWeek ? `${light.lastWeek.done}/${light.lastWeek.planned} días la última semana` : ''
  const idle = light.idleDays === 0 ? 'Cargó hoy' : light.idleDays === 1 ? 'Cargó ayer' : `${light.idleDays} días sin cargar`
  return { value: idle, hint: [idle, week].filter(Boolean).join(' · ') }
}

/** v2 · Entrenador: un renglón por alumno para recorrer la lista de un vistazo. */
export function StudentRowsV2({
  students,
  onOpen,
  onDashboard,
  onAvatarUpdated,
  activeRoutineStudentIds,
  weekByStudent,
  weeksByStudent,
  rmTestDueIds,
  currentPlanByStudent,
  paymentByStudent,
  lightByStudent,
}: {
  students: Student[]
  /** «Abrir ficha»: solapa Datos del alumno. */
  onOpen: (id: string) => void
  /** Nombre o «Dashboard»: solapa Resumen. */
  onDashboard: (id: string) => void
  onAvatarUpdated: () => void
  activeRoutineStudentIds: Set<string>
  weekByStudent: Map<string, LatestWeekStatus>
  weeksByStudent: Map<string, number>
  rmTestDueIds: Set<string>
  currentPlanByStudent: Record<string, StudentPlanAssignment>
  paymentByStudent?: Map<string, StudentPaymentRow>
  lightByStudent?: Map<string, ListLight>
}) {
  return (
    <ul className="divide-y divide-surface-border overflow-hidden rounded-2xl border border-surface-border bg-surface-card">
      {students.map((s) => {
        const hasRoutine = activeRoutineStudentIds.has(s.id)
        const total = weeksByStudent.get(s.id) ?? 0
        const week = weekStatusOrEmpty(weekByStudent, s.id)
        const routine = routineTile(hasRoutine, total, week)
        const light = lightByStudent?.get(s.id)
        const routineText = routineShort(routine, hasRoutine, total, week, light?.week)
        const plan = planTile(currentPlanByStudent[s.id], paymentByStudent?.get(s.id))
        const activity = activityChip(light)
        return (
          <li key={s.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-2.5 transition-colors hover:bg-surface-panel sm:px-4 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,25rem)_auto]">
            <StudentAvatar studentId={s.id} fullName={s.full_name} avatarPath={s.avatar_path ?? null} size="sm" stopRowNavigation onPathChange={() => onAvatarUpdated()} />
            <div className="flex min-w-0 items-center gap-2">
              {light ? (
                <span className="inline-flex shrink-0" title={`Semáforo: ${LIGHT_LABEL[light.light]} · ${light.summary}`}>
                  <LightDot light={light.light} />
                  <span className="sr-only">{`Semáforo ${LIGHT_LABEL[light.light]}: ${light.summary}`}</span>
                </span>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                className="h-9 min-w-0 justify-start px-0 text-sm font-semibold text-ink-primary hover:bg-transparent hover:underline [&>span]:min-w-0"
                onClick={() => onDashboard(s.id)}
              >
                <span className="truncate">{s.full_name}</span>
              </Button>
              {/* «Activo» es lo normal: la etiqueta aparece solo cuando no lo está. */}
              {s.status === 'activo' ? null : (
                <span className="shrink-0 rounded-md bg-surface-elevated px-1.5 py-0.5 text-2xs text-ink-secondary">{STATUS_LABEL[s.status ?? ''] ?? s.status ?? '—'}</span>
              )}
              {rmTestDueIds.has(s.id) ? (
                <span className="shrink-0 text-2xs text-status-warn-ink" title="12 semanas de rutina desde el último test de RM">
                  Testear RM
                </span>
              ) : null}
            </div>
            <div className="col-span-2 flex min-w-0 flex-wrap gap-1.5 lg:col-span-1 lg:grid lg:grid-cols-3">
              <Chip label="Rutina" value={routineText} hint={routine.hint} light={routine.tone ? TONE_LIGHT[routine.tone] : routineText === 'Última semana' ? 'yellow' : undefined} />
              <Chip label="Pago" value={plan.value === '—' ? plan.hint : plan.value} hint={plan.hint} light={plan.tone ? TONE_LIGHT[plan.tone] : undefined} />
              <Chip label="Cumplimiento" value={activity.value} hint={activity.hint} />
            </div>
            <div className="col-span-2 flex gap-1.5 lg:col-span-1">
              <Button type="button" variant="secondary" size="sm" className="max-lg:flex-1" onClick={() => onDashboard(s.id)}>
                Dashboard
              </Button>
              <Button type="button" variant="ghost" size="sm" className="max-lg:flex-1" onClick={() => onOpen(s.id)}>
                Abrir ficha
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
