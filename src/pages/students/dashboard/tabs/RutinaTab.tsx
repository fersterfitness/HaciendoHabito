import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartLegend, ChartTooltip, chartAxis, chartBarCursor, chartGrid } from '@/components/charts/chartKit'
import { Button } from '@/components/ui/Button'
import { average, fmt1, fmtDay, metricAverage } from '@/lib/studentDashboard/metrics'
import { phaseLabel, plannedRpe } from '@/lib/studentDashboard/planned'
import { cn } from '@/lib/utils'
import { focusWeekIndex, type DashCtx } from '../dashContext'
import { Empty, KpiTile, Panel } from '../dashUi'
import { METRIC_COLOR } from '../dashColors'

export function RutinaTab({ ctx }: { ctx: DashCtx }) {
  const { core } = ctx
  const routine = core.routines.find((r) => r.id === ctx.focusRoutineId)
  const span = core.spans.find((s) => s.id === ctx.focusRoutineId)
  const wk = focusWeekIndex(ctx)
  const days = useMemo(() => core.days.filter((d) => d.routineId === ctx.focusRoutineId), [core.days, ctx.focusRoutineId])
  const prevDays = useMemo(() => core.days.filter((d) => d.routineId === ctx.previousRoutineId), [core.days, ctx.previousRoutineId])

  const stats = useMemo(() => {
    if (!span) return null
    const planned = span.weeks.reduce((n, w) => n + (core.plannedDays.get(`${span.id}:${w.index}`)?.length ?? 0), 0)
    const doneDays = days.filter((d) => d.status === 'done')
    const fullWeeks = span.weeks.filter((w) => {
      const ids = core.plannedDays.get(`${span.id}:${w.index}`) ?? []
      return ids.length > 0 && ids.every((id) => doneDays.some((d) => d.routineDayId === id))
    }).length
    let plannedSets = 0
    let doneSets = 0
    if (ctx.detail) {
      const doneIds = new Set(doneDays.map((d) => d.routineDayId))
      plannedSets = ctx.detail.planned.filter((e) => doneIds.has(e.dayId)).reduce((n, e) => n + (e.sets ?? 0), 0)
      doneSets = ctx.detail.sets.filter((s) => s.completed && s.dayId && doneIds.has(s.dayId)).length
    }
    return { planned, done: doneDays.length, fullWeeks, plannedSets, doneSets }
  }, [span, days, core.plannedDays, ctx.detail])

  if (!routine || !span || !stats) return <Panel title="Rutina"><Empty>El alumno no tiene rutinas.</Empty></Panel>

  const effort = metricAverage(days, 'effort')
  const prevEffort = metricAverage(prevDays, 'effort')
  const week = span.weeks.find((w) => w.index === wk)

  return (
    <div className="grid min-w-0 gap-4">
      <Panel
        title={`Cómo viene · ${routine.name}`}
        sub={[
          routine.objective?.trim(),
          routine.start_date ? `Inicio ${fmtDay(routine.start_date)}` : '',
          `${span.weeks.length} semanas`,
          routine.status === 'completada' ? 'completada' : routine.student_enabled_at ? 'habilitada para el alumno' : routine.status,
        ]
          .filter(Boolean)
          .join(' · ')}
        action={
          // La actual ya tiene su «Abrir rutina» arriba.
          routine.id === core.activeId ? undefined : (
            <Button type="button" size="sm" variant="secondary" onClick={() => ctx.openRoutine(routine.id)}>
              Abrir rutina
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiTile label="Días terminados" value={`${stats.done}/${stats.planned}`} hint={`${stats.fullWeeks} semana${stats.fullWeeks === 1 ? '' : 's'} completa${stats.fullWeeks === 1 ? '' : 's'}`} />
          <KpiTile
            label="Series completadas"
            value={stats.plannedSets ? `${Math.round((stats.doneSets / stats.plannedSets) * 100)} %` : '–'}
            hint={stats.plannedSets ? `${stats.doneSets} de ${stats.plannedSets} en los días terminados` : 'Se anotan desde el 11/11'}
          />
          <KpiTile
            label="Esfuerzo promedio"
            value={fmt1(effort)}
            hint={effort != null && prevEffort != null ? `${effort - prevEffort >= 0 ? '▲' : '▼'} ${fmt1(Math.abs(effort - prevEffort))} vs. rutina anterior` : 'sin rutina anterior'}
          />
          <KpiTile label="Fase actual" value={<span className="text-lg">{phaseLabel(week?.phase)}</span>} hint={wk ? `Semana ${wk} de ${span.weeks.length}` : undefined} />
        </div>
      </Panel>

      <Panel title="Semanas y días" sub="Semana de la rutina con su fecha real; promedios de lo que cargó el alumno">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-xs">
            <thead className="text-left text-ink-muted">
              <tr>
                <th className="py-1.5 font-normal">Semana</th>
                <th className="font-normal">Fase</th>
                <th className="font-normal">Terminados</th>
                <th className="font-normal">Estrés</th>
                <th className="font-normal">Molestias</th>
                <th className="font-normal">Esfuerzo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {span.weeks.map((w) => {
                const list = days.filter((d) => d.week === w.index)
                const planned = core.plannedDays.get(`${span.id}:${w.index}`)?.length ?? 0
                const done = list.filter((d) => d.status === 'done').length
                return (
                  <tr key={w.index} className={cn(w.index === wk && 'bg-surface-elevated/60')}>
                    <td className="py-1.5 text-ink-primary">
                      S{w.index}
                      {w.start ? ` · ${fmtDay(w.start)}` : ''}
                    </td>
                    <td className="text-ink-secondary">{phaseLabel(w.phase)}</td>
                    <td className="tabular-nums text-ink-primary">
                      {done}/{planned}
                    </td>
                    <td className="tabular-nums text-ink-secondary">{list.length ? fmt1(metricAverage(list, 'stress')) : 'sin datos'}</td>
                    <td className="tabular-nums text-ink-secondary">{list.length ? fmt1(metricAverage(list, 'soreness')) : '–'}</td>
                    <td className="tabular-nums text-ink-secondary">{fmt1(metricAverage(list, 'effort'))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {days.some((d) => d.week != null && span.weeks[d.week - 1]?.start && d.date < span.weeks[d.week - 1]!.start!) ? (
          <p className="mt-2 text-3xs text-ink-muted">Hay días cerrados con fecha anterior al inicio de su semana: se muestran en su semana de la rutina.</p>
        ) : null}
      </Panel>

      <Panel title="Feedback por ejercicio" sub="Lo que el alumno anotó o marcó en cada ejercicio">
        {!ctx.detail ? (
          <Empty>Cargando…</Empty>
        ) : (
          (() => {
            const ids = new Set(ctx.detail.planned.filter((e) => core.dayInfo.get(e.dayId)?.routineId === routine.id).map((e) => e.id))
            const list = ctx.detail.feedback.filter((f) => ids.has(f.routineExerciseId))
            return list.length ? (
              <ul className="divide-y divide-surface-border">
                {list.slice(0, 30).map((f, i) => (
                  <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-2 text-xs sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
                    <span className="truncate font-medium text-ink-primary">{f.name}</span>
                    <span className="col-span-2 row-start-2 text-ink-secondary sm:col-span-1 sm:col-start-2 sm:row-start-1">{f.note || 'Sin nota'}</span>
                    <span className="shrink-0 text-right tabular-nums text-ink-muted">
                      {f.effort != null ? `esfuerzo ${f.effort} · ` : ''}
                      {fmtDay(f.date)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Sin notas por ejercicio en esta rutina.</Empty>
            )
          })()
        )}
      </Panel>
    </div>
  )
}

/** Por día de la semana en foco: RPE planificado promedio contra el esfuerzo que cargó el alumno. */
export function PlannedVsReal({ ctx, week }: { ctx: DashCtx; week: number | null }) {
  const { core } = ctx
  const rows = useMemo(() => {
    if (!ctx.detail || week == null || !ctx.focusRoutineId) return []
    const ids = core.plannedDays.get(`${ctx.focusRoutineId}:${week}`) ?? []
    return ids.map((dayId, i) => {
      const ex = ctx.detail!.planned.filter((e) => e.dayId === dayId)
      const log = core.days.find((d) => d.routineDayId === dayId)
      return {
        label: core.dayInfo.get(dayId)?.name ?? `Día ${i + 1}`,
        planned: average(ex.map(plannedRpe)),
        real: log?.effort ?? null,
      }
    })
  }, [ctx.detail, week, ctx.focusRoutineId, core])

  const byExercise = useMemo(() => {
    if (!ctx.detail || week == null || !ctx.focusRoutineId) return []
    const ids = new Set(core.plannedDays.get(`${ctx.focusRoutineId}:${week}`) ?? [])
    const fb = new Map(ctx.detail.feedback.map((f) => [f.routineExerciseId, f]))
    return ctx.detail.planned
      .filter((e) => ids.has(e.dayId))
      .map((e) => {
        const p = plannedRpe(e)
        const real = fb.get(e.id)?.effort ?? null
        return { name: e.name, planned: p, real, percent: e.percentRm, diff: p != null && real != null ? real - p : null }
      })
      .filter((r) => r.diff != null && Math.abs(r.diff) >= 2)
  }, [ctx.detail, week, ctx.focusRoutineId, core])

  const light = rows.filter((r) => r.planned != null && r.real != null && r.planned - r.real >= 2)
  return (
    <Panel title="Esfuerzo planificado contra real" sub={week ? `Semana ${week}: RPE planificado (o 10 − RIR) y esfuerzo que cargó el alumno` : undefined}>
      {!ctx.detail ? (
        <Empty>Cargando…</Empty>
      ) : !rows.some((r) => r.planned != null || r.real != null) ? (
        <Empty>Sin RPE planificado ni esfuerzo cargado esta semana.</Empty>
      ) : (
        <>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...chartGrid} />
                <XAxis dataKey="label" {...chartAxis} interval={0} />
                <YAxis {...chartAxis} width={30} domain={[0, 10]} />
                <Tooltip cursor={chartBarCursor} wrapperStyle={{ outline: 'none' }} content={<ChartTooltip formatValue={(v) => fmt1(v)} />} />
                <Bar dataKey="planned" name="RPE planificado" fill="rgb(var(--ink-muted) / 0.45)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="real" name="Esfuerzo real" fill={METRIC_COLOR.effort} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartLegend
            className="mt-2"
            items={[
              { label: 'RPE planificado', color: 'rgb(var(--ink-muted) / 0.45)' },
              { label: 'Esfuerzo real', color: METRIC_COLOR.effort },
            ]}
          />
          {light.length ? (
            <p className="mt-2 text-xs text-ink-secondary">
              {light.map((r) => `${r.label}: ${fmt1(r.planned! - r.real!)} puntos más liviano de lo planificado`).join(' · ')}
            </p>
          ) : null}
          {byExercise.length ? (
            <ul className="mt-3 space-y-1 border-t border-surface-border pt-3 text-xs">
              <li className="text-ink-muted">Ejercicios con 2 puntos o más de diferencia:</li>
              {byExercise.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span className="min-w-0 flex-1 truncate text-ink-primary">{r.name}</span>
                  <span className="tabular-nums text-ink-muted">
                    planificado {fmt1(r.planned)}
                    {r.percent != null ? ` (${r.percent} %)` : ''} · real {fmt1(r.real)}
                  </span>
                  <span className={cn('w-10 text-right tabular-nums', r.diff! > 0 ? 'text-status-warn-ink' : 'text-status-ok-ink')}>
                    {r.diff! > 0 ? '+' : ''}
                    {fmt1(r.diff)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </Panel>
  )
}

/** Duración del entrenamiento y carga interna (esfuerzo × minutos) por semana. */
export function Duration({ ctx }: { ctx: DashCtx }) {
  const days = ctx.core.days.filter((d) => d.routineId === ctx.focusRoutineId && d.durationMin != null)
  const weeks = [...new Set(days.map((d) => d.week).filter((w): w is number => w != null))].sort((a, b) => a - b)
  const data = weeks.map((w) => {
    const list = days.filter((d) => d.week === w)
    return {
      label: `S${w}`,
      minutes: average(list.map((d) => d.durationMin)),
      load: list.reduce((n, d) => n + (d.effort != null ? d.effort * (d.durationMin ?? 0) : 0), 0),
    }
  })
  return (
    <Panel title="Duración del entrenamiento" sub="Minutos que carga el alumno al terminar; carga interna = esfuerzo × minutos">
      {!data.length ? (
        <Empty>Todavía no hay duraciones cargadas. El alumno la completa al terminar el día en su app.</Empty>
      ) : (
        <>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid {...chartGrid} />
                <XAxis dataKey="label" {...chartAxis} />
                <YAxis yAxisId="l" {...chartAxis} width={34} />
                <YAxis yAxisId="r" orientation="right" {...chartAxis} width={40} />
                <Tooltip cursor={chartBarCursor} wrapperStyle={{ outline: 'none' }} content={<ChartTooltip formatValue={(v) => fmt1(v)} />} />
                <Bar yAxisId="l" dataKey="minutes" name="Minutos promedio" fill={METRIC_COLOR.sleep} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar yAxisId="r" dataKey="load" name="Carga interna" fill={METRIC_COLOR.effort} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartLegend
            className="mt-2"
            items={[
              { label: 'Minutos promedio', color: METRIC_COLOR.sleep },
              { label: 'Carga interna semanal', color: METRIC_COLOR.effort },
            ]}
          />
        </>
      )}
    </Panel>
  )
}
