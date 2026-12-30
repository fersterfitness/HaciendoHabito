import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartLegend, ChartTooltip, chartAxis, chartBarCursor, chartGrid } from '@/components/charts/chartKit'
import { SegmentedV2 } from '@/components/v2/ui'
import { controlSmClassName } from '@/lib/formControlClasses'
import { muscleLabel, SLEEP_HOURS, STEPS } from '@/lib/routine/dailyCheckin'
import {
  average,
  CYCLE_PHASE_LABEL,
  cyclePhase,
  DEFAULT_READINESS_WEIGHTS,
  fmt1,
  fmtDay,
  heatmap,
  kpis,
  METRIC_LABEL,
  painZones,
  series,
  type CyclePhase,
  type MetricKey,
  type ReadinessWeights,
} from '@/lib/studentDashboard/metrics'
import { epley } from '@/lib/studentDashboard/strength'
import { habitCompliance, habitCross, habitGrid, overallCompliance } from '@/lib/studentDashboard/habits'
import { loadHabits } from '@/lib/studentDashboard/load'
import { cn } from '@/lib/utils'
import type { DashCtx } from '../dashContext'
import { Empty, KpiTile, MetricLines, Panel, ScrollToEnd } from '../dashUi'
import { METRIC_COLOR } from '../dashColors'
import { StressPainChart } from './ResumenTab'

const KEYS: MetricKey[] = ['sleep', 'energy', 'stress', 'soreness', 'motivation', 'recovery']
const SEPARATE: MetricKey[] = ['sleep', 'energy', 'recovery', 'stress', 'soreness', 'effort']
const HEAT: MetricKey[] = ['stress', 'soreness', 'sleep', 'energy', 'recovery']
const WEIGHTS_KEY = 'hh-indice-preparacion'

function loadWeights(): ReadinessWeights {
  try {
    return { ...DEFAULT_READINESS_WEIGHTS, ...(JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? 'null') ?? {}) }
  } catch {
    return DEFAULT_READINESS_WEIGHTS
  }
}

const mostCommon = <T extends string>(xs: (T | null)[]): T | null => {
  const counts = new Map<T, number>()
  for (const x of xs) if (x) counts.set(x, (counts.get(x) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export function BienestarTab({ ctx }: { ctx: DashCtx }) {
  const [mode, setMode] = useState<'separado' | 'indice'>('separado')
  const list = kpis(KEYS, ctx.cur, ctx.prev)
  const hours = mostCommon(ctx.cur.map((d) => d.sleepHours))
  const steps = mostCommon(ctx.cur.map((d) => d.stepsAvg))

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {list.map((k) => (
          <KpiTile
            key={k.key}
            kpi={k}
            hint={k.key === 'sleep' && hours ? `${SLEEP_HOURS.find((s) => s.id === hours)?.label ?? hours} (lo más común)` : undefined}
          />
        ))}
      </div>

      <Panel
        title={mode === 'separado' ? 'Variables por separado' : 'Índice de preparación'}
        sub={mode === 'separado' ? 'Cada variable con su gráfico. Un hueco es un día sin datos.' : 'Opcional: no reemplaza a las variables por separado.'}
        action={
          <SegmentedV2
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'separado', label: 'Variables por separado' },
              { value: 'indice', label: 'Índice combinado' },
            ]}
          />
        }
      >
        {mode === 'separado' ? <SeparateCharts ctx={ctx} /> : <ReadinessChart ctx={ctx} />}
      </Panel>

      <Heatmap ctx={ctx} />

      <Habits ctx={ctx} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <PainZones ctx={ctx} />
        <Panel title="Ciclo y otros" sub={ctx.win?.label}>
          <ul className="space-y-1.5 text-xs text-ink-secondary">
            <li>Hidratación: {fmt1(average(ctx.cur.map((d) => d.hydration)))} de 5</li>
            <li>Alimentación: {fmt1(average(ctx.cur.map((d) => d.nutrition)))} de 5</li>
            <li>Pasos: {steps ? (STEPS.find((s) => s.id === steps)?.label ?? steps) : 'sin dato'}</li>
            <li>Días con algún problema de alimentación: {ctx.cur.filter((d) => d.nutritionIssue).length}</li>
            <li>Duración promedio: {fmt1(average(ctx.cur.map((d) => d.durationMin)))} min</li>
          </ul>
          {!ctx.cur.some((d) => d.stepsAvg) ? <p className="mt-2 text-3xs text-ink-muted">Los pasos casi no se completan en la app del alumno.</p> : null}
        </Panel>
      </div>

      {ctx.core.student.gender === 'F' ? <CycleChart ctx={ctx} /> : null}

      <StressPainChart ctx={ctx} title="Estrés frente a molestias" />
    </div>
  )
}

function SeparateCharts({ ctx }: { ctx: DashCtx }) {
  const data = useMemo(() => series(ctx.cur, ctx.win, ctx.period, SEPARATE), [ctx])
  if (!data.some((p) => SEPARATE.some((k) => p.values[k] != null))) return <Empty>Sin registros en este período.</Empty>
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {SEPARATE.map((k) => (
        <div key={k} className="min-w-0">
          <p className="mb-1 text-xs font-medium text-ink-secondary">{METRIC_LABEL[k]}</p>
          <MetricLines
            height={130}
            data={data.map((p) => ({ label: p.label, [k]: p.values[k] ?? null }))}
            lines={[{ key: k, label: k === 'effort' ? 'de 1 a 10' : 'de 1 a 5', color: METRIC_COLOR[k] }]}
            yDomain={[0, k === 'effort' ? 10 : 5]}
          />
        </div>
      ))}
    </div>
  )
}

function ReadinessChart({ ctx }: { ctx: DashCtx }) {
  const [weights, setWeights] = useState<ReadinessWeights>(loadWeights)
  const data = useMemo(() => series(ctx.cur, ctx.win, ctx.period, ['effort'], weights).map((p) => ({ label: p.label, ...p.values })), [ctx, weights])
  const set = (k: keyof ReadinessWeights, v: number) => {
    const next = { ...weights, [k]: v }
    setWeights(next)
    localStorage.setItem(WEIGHTS_KEY, JSON.stringify(next))
  }
  return (
    <div>
      {data.some((p) => p.readiness != null) ? (
        <MetricLines
          data={data}
          lines={[
            { key: 'readiness', label: 'Índice de preparación (0 a 100)', color: METRIC_COLOR.readiness },
            { key: 'effort', label: 'Esfuerzo del entrenamiento (1-10)', color: METRIC_COLOR.effort, dashed: true, axis: 'right' },
          ]}
          yDomain={[0, 100]}
        />
      ) : (
        <Empty>Sin registros en este período.</Empty>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-surface-border pt-3 text-xs text-ink-secondary">
        <span className="text-ink-muted">Pesos:</span>
        {(Object.keys(DEFAULT_READINESS_WEIGHTS) as (keyof ReadinessWeights)[]).map((k) => (
          <label key={k} className="flex items-center gap-1.5">
            {METRIC_LABEL[k]}
            <input
              type="number"
              min={0}
              max={5}
              step={0.5}
              value={weights[k]}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n) && n >= 0 && n <= 5) set(k, n)
              }}
              className={cn(controlSmClassName, 'w-14 text-right')}
            />
          </label>
        ))}
        <span className="basis-full text-3xs text-ink-muted">Sueño, energía y recuperación suman; estrés y molestias restan. Peso 0 = no se usa.</span>
      </div>
    </div>
  )
}

/** Últimos 14 días: más intenso = valor más alto. Hueco (borde punteado) = no cargó ese día. */
function Heatmap({ ctx }: { ctx: DashCtx }) {
  const cells = heatmap(ctx.core.days, ctx.today, HEAT)
  return (
    <Panel title="Mapa de calor de los últimos 14 días" sub="Más intenso = valor más alto. Borde punteado: no cargó datos ese día.">
      <ScrollToEnd>
        <table className="w-full min-w-[34rem] border-separate border-spacing-1 text-3xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-surface-card" />
              {cells.map((c) => (
                <th key={c.date} className="font-normal text-ink-muted">
                  {fmtDay(c.date)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HEAT.map((k) => (
              <tr key={k}>
                <th className="sticky left-0 z-10 bg-surface-card pr-2 text-left text-xs font-normal text-ink-secondary">{METRIC_LABEL[k]}</th>
                {cells.map((c) => {
                  const v = c.values[k]
                  return (
                    <td key={c.date} title={v == null ? 'Sin dato' : `${METRIC_LABEL[k]}: ${fmt1(v)}`}>
                      <div
                        className={cn('h-6 rounded-md', v == null && 'border border-dashed border-surface-border')}
                        style={v == null ? undefined : { background: METRIC_COLOR[k], opacity: 0.2 + (v / 5) * 0.8 }}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollToEnd>
    </Panel>
  )
}

const CROSS_KEYS: MetricKey[] = ['stress', 'energy', 'sleep', 'soreness', 'effort']

/** Hábitos asignados: cumplimiento del período, últimos 14 días y cruce con el chequeo diario. */
function Habits({ ctx }: { ctx: DashCtx }) {
  const q = useQuery({ queryKey: ['dash-habits', ctx.studentId, ctx.today], queryFn: () => loadHabits(ctx.studentId, ctx.today) })
  const data = q.data
  // Los que ya no tiene no cuentan en el cumplimiento: no se sabe desde cuándo dejó de tenerlos.
  const habits = useMemo(() => (data?.habits ?? []).filter((h) => h.assigned !== false), [data])
  const former = useMemo(
    () =>
      (data?.habits ?? [])
        .filter((h) => h.assigned === false)
        .map((h) => ({ name: h.name, last: data!.logs.filter((l) => l.habitId === h.id).reduce((a, l) => (l.date > a ? l.date : a), '') })),
    [data],
  )
  const logs = useMemo(() => data?.logs ?? [], [data])
  const rows = useMemo(() => (ctx.win ? habitCompliance(habits, logs, ctx.win.from, ctx.win.to, ctx.today) : []), [habits, logs, ctx.win, ctx.today])
  const prevRows = useMemo(() => (ctx.prevWin ? habitCompliance(habits, logs, ctx.prevWin.from, ctx.prevWin.to, ctx.today) : []), [habits, logs, ctx.prevWin, ctx.today])
  const grid = useMemo(() => habitGrid(habits, logs, ctx.today), [habits, logs, ctx.today])
  const cross = useMemo(() => habitCross(ctx.cur, habits, logs, CROSS_KEYS), [habits, logs, ctx.cur])

  if (q.isLoading) return <Panel title="Hábitos"><Empty>Cargando…</Empty></Panel>
  if (!habits.length) return <Panel title="Hábitos"><Empty>El alumno no tiene hábitos asignados.</Empty></Panel>
  const total = overallCompliance(rows)
  const prevTotal = overallCompliance(prevRows)
  return (
    <Panel
      title="Hábitos"
      sub={`${ctx.win?.label ? ctx.win.label.charAt(0).toUpperCase() + ctx.win.label.slice(1) : ''} · cumplimiento ${total == null ? 'sin datos' : `${total} %`}${prevTotal != null && total != null ? ` (antes ${prevTotal} %)` : ''}`}
    >
      <div className="grid gap-5">
        <ul className="grid gap-x-8 gap-y-2 lg:grid-cols-2">
          {rows.map((r) => (
            <li key={r.habit.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-x-3 gap-y-1 text-xs">
              <span className="truncate text-ink-primary">{r.habit.name}</span>
              <span className="text-right tabular-nums text-ink-muted">{r.pct == null ? 'no cuenta' : `${r.pct} % · ${r.done}/${r.days}`}</span>
              <span className="col-span-2 h-1.5 rounded-full bg-surface-elevated">
                <span className="block h-full rounded-full" style={{ width: `${r.pct ?? 0}%`, background: METRIC_COLOR.recovery }} />
              </span>
            </li>
          ))}
        </ul>
        <ScrollToEnd>
          <table className="w-full min-w-[34rem] border-separate border-spacing-1 text-3xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-surface-card" />
                {grid.map((g) => (
                  <th key={g.date} className="font-normal text-ink-muted">
                    {fmtDay(g.date)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {habits.map((h) => (
                <tr key={h.id}>
                  <th className="sticky left-0 z-10 max-w-[6.5rem] truncate bg-surface-card pr-2 text-left text-xs font-normal text-ink-secondary sm:max-w-[10rem]">{h.name}</th>
                  {grid.map((g) => {
                    const v = g.done[h.id]
                    return (
                      <td key={g.date} title={v == null ? 'Todavía no lo tenía' : v ? 'Hecho' : 'No marcado'}>
                        <div
                          className={cn('h-5 rounded-md', v == null ? 'bg-transparent' : v ? '' : 'border border-dashed border-surface-border')}
                          style={v ? { background: METRIC_COLOR.recovery } : undefined}
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollToEnd>
      </div>
      {former.length ? (
        <p className="mt-2 text-3xs text-ink-muted">
          Ya no asignados: {former.map((f) => `${f.name}${f.last ? ` (último registro ${fmtDay(f.last)})` : ''}`).join(' · ')}
        </p>
      ) : null}
      <div className="mt-4 border-t border-surface-border pt-3">
        <p className="text-xs font-medium text-ink-secondary">Cruce con el chequeo diario</p>
        {cross ? (
          <>
            <p className="mt-0.5 text-3xs text-ink-muted">
              Promedios en los días que cumplió la mitad de sus hábitos o más ({cross.good}) contra el resto ({cross.bad}). Muestra una relación, no una causa.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {cross.rows.map((r) => (
                <div key={r.key} className="rounded-lg bg-surface-elevated/60 px-2.5 py-2 text-xs">
                  <p className="text-ink-muted">{METRIC_LABEL[r.key]}</p>
                  <p className="tabular-nums text-ink-primary">
                    {fmt1(r.withHabits)} <span className="text-ink-muted">contra {fmt1(r.without)}</span>
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-0.5 text-3xs text-ink-muted">Hacen falta al menos 2 días con chequeo de cada lado en este período para comparar.</p>
        )}
      </div>
    </Panel>
  )
}

function PainZones({ ctx }: { ctx: DashCtx }) {
  const zones = painZones(ctx.core.days).filter((z) => !ctx.win || (z.last >= ctx.win.from && z.first <= ctx.win.to) || ctx.period === 'routine')
  const exercisesFor = (dayIds: string[]) => {
    const names = new Set((ctx.detail?.planned ?? []).filter((e) => dayIds.includes(e.dayId)).map((e) => e.name))
    return [...names].slice(0, 4)
  }
  return (
    <Panel title="Seguimiento por zona de dolor" sub="Racha = registros seguidos del alumno con esa zona. Alerta a los 3.">
      {zones.length ? (
        <ul className="divide-y divide-surface-border">
          {zones.map((z) => (
            <li key={z.area} className="py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink-primary">{muscleLabel(z.area)}</span>
                {z.currentStreak >= 3 ? <span className="rounded-full bg-status-expired/15 px-2 py-0.5 text-3xs font-semibold text-status-expired">{z.currentStreak} seguidos</span> : null}
                <span className="ml-auto tabular-nums text-ink-muted">{z.days} días</span>
              </div>
              <p className="mt-0.5 text-ink-muted">
                {fmtDay(z.first)} a {fmtDay(z.last)} · molestias {fmt1(z.avgSoreness)} · racha más larga {z.longestStreak}
              </p>
              {ctx.detail ? <p className="mt-0.5 text-ink-secondary">Esos días: {exercisesFor(z.routineDayIds).join(', ') || 'sin ejercicios cargados'}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No marcó zonas con dolor.</Empty>
      )}
    </Panel>
  )
}

const PHASES: CyclePhase[] = ['menstrual', 'folicular', 'ovulacion', 'lutea']

function CycleChart({ ctx }: { ctx: DashCtx }) {
  const data = useMemo(() => {
    if (!ctx.core.cycles.length || ctx.core.onPill) return []
    // RM estimado relativo: cada serie contra el promedio de su ejercicio, para poder juntar ejercicios.
    const est = (ctx.detail?.sets ?? []).flatMap((s) => {
      if (!s.completed || s.weightKg == null || s.reps == null || s.reps > 12) return []
      const e = epley(s.weightKg, s.reps)
      return e == null ? [] : [{ ex: s.exerciseId, date: s.date, e }]
    })
    const meanByEx = new Map<string, number>()
    for (const ex of new Set(est.map((x) => x.ex))) meanByEx.set(ex, average(est.filter((x) => x.ex === ex).map((x) => x.e)) ?? 0)
    return PHASES.map((ph) => {
      const days = ctx.core.days.filter((d) => cyclePhase(d.date, ctx.core.cycles)?.phase === ph)
      return {
        label: CYCLE_PHASE_LABEL[ph],
        effort: average(days.map((d) => d.effort)),
        energy: average(days.map((d) => d.energy)),
        n: days.length,
        rmRel: average(
          est
            .filter((x) => cyclePhase(x.date, ctx.core.cycles)?.phase === ph && meanByEx.get(x.ex))
            .map((x) => (x.e / meanByEx.get(x.ex)! - 1) * 100),
        ),
      }
    })
  }, [ctx])
  return (
    <Panel title="Ciclo menstrual y rendimiento" sub="Dato sensible. Fase estimada desde los inicios de ciclo que cargó la alumna.">
      {ctx.core.onPill ? (
        <Empty>Usa pastillas anticonceptivas: las fases no aplican.</Empty>
      ) : !data.some((d) => d.n) ? (
        <Empty>No registró su ciclo todavía.</Empty>
      ) : (
        <>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...chartGrid} />
                <XAxis dataKey="label" {...chartAxis} />
                <YAxis {...chartAxis} width={30} domain={[0, 10]} />
                <Tooltip cursor={chartBarCursor} wrapperStyle={{ outline: 'none' }} content={<ChartTooltip formatValue={(v) => fmt1(v)} />} />
                <Bar dataKey="effort" name="Esfuerzo (1-10)" fill={METRIC_COLOR.effort} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="energy" name="Energía (1-5)" fill={METRIC_COLOR.energy} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartLegend
            className="mt-2"
            items={[
              { label: 'Esfuerzo (1-10)', color: METRIC_COLOR.effort },
              { label: 'Energía (1-5)', color: METRIC_COLOR.energy },
            ]}
          />
          <p className="mt-2 text-xs text-ink-secondary">
            RM estimado frente a su promedio:{' '}
            {data.map((d) => `${d.label} ${d.rmRel == null ? '–' : `${d.rmRel > 0 ? '+' : ''}${fmt1(d.rmRel)} %`}`).join(' · ')}
          </p>
          <p className="mt-1 text-3xs text-ink-muted">Registros por fase: {data.map((d) => `${d.label} ${d.n}`).join(' · ')}</p>
        </>
      )}
    </Panel>
  )
}
