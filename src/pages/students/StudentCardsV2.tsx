import { ArrowRight, BarChart3 } from 'lucide-react'
import { StudentAvatar } from '@/components/students/StudentAvatar'
import { Button } from '@/components/ui/Button'
import { weekStatusOrEmpty } from '@/lib/checkIn/routineWeekProgress'
import type { LatestWeekStatus } from '@/lib/checkIn/latestWeekStatus'
import type { StudentPaymentRow } from '@/lib/finance/studentPayments'
import { TONE_TINT } from '@/components/v2/ui'
import { cn } from '@/lib/utils'
import type { Student, StudentPlanAssignment } from '@/types/database'
import { LIGHT_LABEL, type TrafficResult } from '@/lib/studentDashboard/trafficLight'
import { LightDot } from './dashboard/dashUi'
import { planTile, routineTile, STATUS_LABEL } from './studentTiles'

const NEUTRAL = 'bg-surface-elevated/60'

/** v2 · Alumnos en tarjetas: quién es, en qué semana de la rutina está y cómo viene su pago. */
export function StudentCardsV2({
  students,
  selectedStudentId,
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
  selectedStudentId: string | null
  onOpen: (id: string) => void
  /** Abre el dashboard del alumno; sin esto (nutricionista) no se muestra. */
  onDashboard?: (id: string) => void
  onAvatarUpdated: () => void
  activeRoutineStudentIds: Set<string>
  weekByStudent: Map<string, LatestWeekStatus>
  weeksByStudent: Map<string, number>
  rmTestDueIds: Set<string>
  currentPlanByStudent: Record<string, StudentPlanAssignment>
  /** Cobro del mes de cada alumno, de Finanzas. */
  paymentByStudent?: Map<string, StudentPaymentRow>
  /** Semáforo del dashboard por alumno (etapa 1); sin esto no se muestra. */
  lightByStudent?: Map<string, TrafficResult>
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {students.map((s) => {
        const routine = routineTile(activeRoutineStudentIds.has(s.id), weeksByStudent.get(s.id) ?? 0, weekStatusOrEmpty(weekByStudent, s.id))
        const plan = planTile(currentPlanByStudent[s.id], paymentByStudent?.get(s.id))
        const active = s.status === 'activo'
        const light = lightByStudent?.get(s.id)
        return (
          <li
            key={s.id}
            className={cn(
              'flex flex-col gap-3.5 rounded-2xl border bg-surface-card p-4 transition-colors',
              selectedStudentId === s.id ? 'border-ink-primary' : 'border-surface-border/60',
            )}
          >
            <div className="flex items-center gap-3">
              <StudentAvatar studentId={s.id} fullName={s.full_name} avatarPath={s.avatar_path ?? null} size="md2" stopRowNavigation onPathChange={() => onAvatarUpdated()} />
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2 text-base font-semibold leading-snug text-ink-primary">
                  {light ? (
                    <span className="inline-flex shrink-0" title={`Semáforo: ${LIGHT_LABEL[light.light]} · ${light.summary}`}>
                      <LightDot light={light.light} />
                      <span className="sr-only">{`Semáforo ${LIGHT_LABEL[light.light]}: ${light.summary}`}</span>
                    </span>
                  ) : null}
                  <span className="truncate">{s.full_name}</span>
                </p>
                <p className="truncate text-xs text-ink-muted">{s.email || s.phone || 'Sin contacto cargado'}</p>
              </div>
              {/* «Activo» es lo normal: la etiqueta aparece solo cuando no lo está. */}
              {active ? null : (
                <span className="shrink-0 rounded-md bg-surface-elevated px-2 py-0.5 text-xs font-medium text-ink-secondary">
                  {STATUS_LABEL[s.status ?? ''] ?? s.status ?? '—'}
                </span>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-2">
              {(
                [
                  ['Rutina', routine],
                  ['Plan y pago', plan],
                ] as const
              ).map(([label, t]) => (
                <div key={label} className={cn('min-w-0 rounded-xl px-3 py-2.5', t.tone ? TONE_TINT[t.tone] : NEUTRAL)}>
                  <dt className={cn('text-xs', t.tone ? 'opacity-80' : 'text-ink-muted')}>{label}</dt>
                  <dd className={cn('truncate text-lg font-semibold leading-tight tabular-nums', !t.tone && 'text-ink-primary')}>{t.value}</dd>
                  <dd className={cn('truncate text-xs', t.tone ? 'opacity-80' : 'text-ink-muted')} title={t.hint}>
                    {t.hint}
                  </dd>
                </div>
              ))}
            </dl>

            {rmTestDueIds.has(s.id) ? (
              <p className={cn('-mt-1 rounded-lg px-2.5 py-1.5 text-xs font-medium', TONE_TINT.butter)} title="12 semanas de rutina desde el último test de RM">
                Toca testear RM
              </p>
            ) : null}

            <div className="mt-auto flex gap-2">
              {onDashboard ? (
                <Button type="button" variant="secondary" size="sm" className="flex-1" icon={<BarChart3 className="h-3.5 w-3.5" />} onClick={() => onDashboard(s.id)}>
                  Dashboard
                </Button>
              ) : null}
              <Button type="button" variant="secondary" size="sm" className="flex-1" icon={<ArrowRight className="h-3.5 w-3.5" />} iconPosition="right" onClick={() => onOpen(s.id)}>
                Abrir ficha
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
