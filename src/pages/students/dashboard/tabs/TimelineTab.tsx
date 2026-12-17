import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { fetchTrainerTasks } from '@/lib/dashboard/trainerTasks'
import { loadBody, loadClosing } from '@/lib/studentDashboard/load'
import { buildTimeline, TIMELINE_LABEL, type TimelineKind } from '@/lib/studentDashboard/timeline'
import { cn } from '@/lib/utils'
import type { DashCtx } from '../dashContext'
import { Empty, Panel } from '../dashUi'

const KINDS = Object.keys(TIMELINE_LABEL) as TimelineKind[]

export function TimelineTab({ ctx }: { ctx: DashCtx }) {
  const body = useQuery({ queryKey: ['dash-body', ctx.studentId], queryFn: () => loadBody(ctx.ownerId, ctx.studentId) })
  const closing = useQuery({ queryKey: ['dash-closing', ctx.studentId, null], queryFn: () => loadClosing(ctx.ownerId, ctx.studentId, null) })
  const tasks = useQuery({ queryKey: ['dash-tasks', ctx.ownerId], queryFn: () => fetchTrainerTasks(ctx.ownerId) })
  const [off, setOff] = useState<Set<TimelineKind>>(new Set())
  const [onlyPeriod, setOnlyPeriod] = useState(false)

  const events = useMemo(
    () =>
      buildTimeline({
        days: ctx.core.days,
        dayName: (id) => ctx.core.dayInfo.get(id)?.name ?? null,
        urgent: ctx.core.urgent,
        rm: ctx.core.rmRecords,
        weights: body.data?.weights,
        notes: closing.data?.coachNotes,
        tasks: (tasks.data ?? []).filter((t) => t.student_id === ctx.studentId),
      }),
    [ctx, body.data, closing.data, tasks.data],
  )
  const visible = events.filter((e) => !off.has(e.kind) && (!onlyPeriod || !ctx.win || (e.date >= ctx.win.from && e.date <= ctx.win.to)))
  const byDate = new Map<string, typeof visible>()
  for (const e of visible.slice(0, 400)) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e])

  return (
    <Panel
      title="Línea de tiempo"
      sub="Todo lo del alumno en una sola lista, por fecha real"
      action={
        <label className="flex items-center gap-2 text-xs text-ink-secondary">
          <input type="checkbox" checked={onlyPeriod} onChange={(e) => setOnlyPeriod(e.target.checked)} />
          Solo el período elegido
        </label>
      }
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {KINDS.map((k) => {
          const on = !off.has(k)
          return (
            <label key={k} className={cn('cursor-pointer rounded-full border px-2.5 py-1 text-xs', on ? 'border-ink-primary text-ink-primary' : 'border-surface-border text-ink-muted line-through')}>
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => {
                  const next = new Set(off)
                  if (on) next.add(k)
                  else next.delete(k)
                  setOff(next)
                }}
              />
              {TIMELINE_LABEL[k]} <span className="tabular-nums text-ink-muted">{events.filter((e) => e.kind === k).length}</span>
            </label>
          )
        })}
      </div>
      {byDate.size ? (
        <ol className="space-y-3">
          {[...byDate.entries()].map(([date, list]) => (
            <li key={date}>
              <p className="text-xs font-semibold text-ink-primary first-letter:uppercase">{format(parseISO(date), "EEEE d 'de' MMMM 'de' yyyy", { locale: es })}</p>
              <ul className="mt-1 space-y-1 border-l border-surface-border pl-3">
                {list.map((e, i) => (
                  <li key={i} className="flex gap-2 text-xs">
                    <span className="w-24 shrink-0 text-ink-muted">{TIMELINE_LABEL[e.kind]}</span>
                    <span className="min-w-0 flex-1 text-ink-primary">
                      {e.title}
                      {e.detail ? <span className="text-ink-muted"> · {e.detail}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>Sin eventos con estos filtros.</Empty>
      )}
    </Panel>
  )
}
