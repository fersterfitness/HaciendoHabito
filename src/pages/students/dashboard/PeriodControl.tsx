import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { controlSmClassName } from '@/lib/formControlClasses'
import type { DashCore } from '@/lib/studentDashboard/load'
import type { DashPeriod, PeriodWindow } from '@/lib/studentDashboard/metrics'
import { cn } from '@/lib/utils'
import { routineOffsets } from './routineOffsets'

const PERIODS: { value: DashPeriod; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
]

/**
 * Qué parte del tiempo muestran los gráficos: un período de calendario o una rutina entera. Va chico y a la
 * derecha, igual en todas las solapas, para que no se confunda con ellas.
 */
export function PeriodControl({
  period,
  offset,
  win,
  hasPrev,
  core,
  onChange,
}: {
  period: DashPeriod
  offset: number
  win: PeriodWindow | null
  hasPrev: boolean
  core: DashCore
  onChange: (period: DashPeriod, offset: number) => void
}) {
  const routines = useMemo(() => routineOffsets(core.spans, core.activeId), [core])
  const hasNext = period === 'routine' ? routines.some((r) => r.offset === offset + 1) : offset < 0
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 text-2xs text-ink-muted">
      <div className="flex items-center gap-1.5">
        <span id="dash-periodo">Período</span>
        <div role="group" aria-labelledby="dash-periodo" className="flex rounded-lg border border-surface-border p-0.5">
          {PERIODS.map((p) => (
            <Button
              key={p.value}
              type="button"
              variant="ghost"
              aria-pressed={period === p.value}
              onClick={() => onChange(p.value, 0)}
              className={cn('h-6 rounded-md px-2 text-2xs', period === p.value ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted')}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>
      {routines.length ? (
        <label className="flex items-center gap-1.5">
          Rutina
          <select
            className={cn(controlSmClassName, 'h-7 max-w-[11rem] px-2 text-2xs')}
            value={period === 'routine' ? String(offset) : ''}
            onChange={(e) => (e.target.value === '' ? onChange('week', 0) : onChange('routine', Number(e.target.value)))}
          >
            <option value="">Por período</option>
            {routines.map((r) => (
              <option key={r.id} value={r.offset}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="flex items-center gap-0.5">
        <Button type="button" variant="ghost" size="iconSm" aria-label="Período anterior" onClick={() => onChange(period, offset - 1)} disabled={!hasPrev}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-0 text-center text-2xs font-medium text-ink-primary first-letter:uppercase" title={win?.basis}>
          {win?.label ?? 'Sin datos'}
        </span>
        <Button type="button" variant="ghost" size="iconSm" aria-label="Período siguiente" onClick={() => onChange(period, offset + 1)} disabled={!hasNext}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
