import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartLegend, ChartTooltip, chartAxis, chartCursor, chartGrid } from '@/components/charts/chartKit'
import { bodySexOf } from '@/components/nutrition/body2d/zones'
import { VolumeBodyMap } from '@/components/routines/volumeBody/VolumeBodyMap'
import { SegmentedV2 } from '@/components/v2/ui'
import { weekStatus } from '@/lib/studentDashboard/load'
import { fmt1, fmtDay } from '@/lib/studentDashboard/metrics'
import { estimatedRmByExercise, rmDeviationPct, sustainedDeviation } from '@/lib/studentDashboard/strength'
import { MUSCLE_IDS, muscleTarget, VOLUME_MUSCLES, type MuscleId } from '@/lib/volume/trainingVolume'
import { cn } from '@/lib/utils'
import { focusWeekIndex, type DashCtx } from '../dashContext'
import { Empty, Panel } from '../dashUi'
import { PreviousRoutineCompare } from './ResumenTab'
import { Duration, PlannedVsReal } from './RutinaTab'

const LINE_COLORS = ['rgb(var(--chart-1))', 'rgb(var(--tw-sky-400))', 'rgb(var(--tw-violet-400))', 'rgb(var(--tw-emerald-400))', 'rgb(var(--tw-rose-400))']
const muscleName = (id: MuscleId) => VOLUME_MUSCLES.find((m) => m.id === id)!.label

export function FuerzaVolumenTab({ ctx }: { ctx: DashCtx }) {
  return (
    <div className="grid min-w-0 gap-4">
      <MuscleMap ctx={ctx} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SetsByWeek ctx={ctx} />
        <PreviousRoutineCompare ctx={ctx} />
      </div>
      <RmPanel ctx={ctx} />
      <LoadByExercise ctx={ctx} />
      <PlannedVsReal ctx={ctx} week={focusWeekIndex(ctx)} />
      <Duration ctx={ctx} />
    </div>
  )
}

function MuscleMap({ ctx }: { ctx: DashCtx }) {
  const vol = ctx.volume?.focus
  const [picked, setPicked] = useState<number | null>(null)
  const wk = picked ?? focusWeekIndex(ctx)
  const week = vol?.weeks.find((w) => w.index === wk)
  const sex = bodySexOf({ id: ctx.studentId, gender: ctx.core.student.gender }) ?? 'M'
  return (
    <Panel
      title={`Mapa muscular${week ? ` · S${wk}` : ''}`}
      sub="Series efectivas de la semana con el rango de tu perfil de volumen"
      action={
        vol && vol.weeks.length > 1 ? (
          <SegmentedV2 size="sm" value={String(wk)} onChange={(v) => setPicked(Number(v))} options={vol.weeks.map((w) => ({ value: String(w.index), label: `S${w.index}` }))} />
        ) : null
      }
    >
      {!ctx.volume ? (
        <Empty>Cargando…</Empty>
      ) : vol && week ? (
        <>
          <VolumeBodyMap
            sex={sex}
            weighted={week.volume.weighted}
            status={weekStatus(week.volume, vol.settings)}
            targetOf={(m) => muscleTarget(vol.settings, m)}
            pains={[]}
          />
          {week.volume.unmapped.length ? (
            <p className="mt-2 text-3xs text-ink-muted">
              {week.volume.unmapped.length} ejercicio{week.volume.unmapped.length === 1 ? '' : 's'} sin músculo asignado no suman:{' '}
              {[...new Set(week.volume.unmapped.map((r) => r.name))].slice(0, 6).join(', ')}.
            </p>
          ) : null}
        </>
      ) : (
        <Empty>Sin rutina para calcular el volumen.</Empty>
      )}
    </Panel>
  )
}

function SetsByWeek({ ctx }: { ctx: DashCtx }) {
  const vol = ctx.volume?.focus
  const top = useMemo(() => {
    if (!vol) return [] as MuscleId[]
    return [...MUSCLE_IDS].sort((a, b) => vol.weeks.reduce((n, w) => n + w.volume.weighted[b], 0) - vol.weeks.reduce((n, w) => n + w.volume.weighted[a], 0)).slice(0, 3)
  }, [vol])
  const [chosen, setChosen] = useState<MuscleId[] | null>(null)
  const muscles = chosen ?? top
  if (!vol) return <Panel title="Series por músculo, semana a semana"><Empty>{ctx.volume ? 'Sin rutina.' : 'Cargando…'}</Empty></Panel>
  const target = muscles[0] ? muscleTarget(vol.settings, muscles[0]) : null
  const data = vol.weeks.map((w) => ({ label: `S${w.index}`, ...Object.fromEntries(muscles.map((m) => [m, w.volume.weighted[m]])) }))
  return (
    <Panel title="Series por músculo, semana a semana" sub={target ? `Franja: rango de ${muscleName(muscles[0]!)} (${target.min}–${target.max})` : undefined}>
      <div className="mb-2 flex flex-wrap gap-1">
        {MUSCLE_IDS.filter((id) => vol.weeks.some((w) => w.volume.weighted[id])).map((id) => {
          const on = muscles.includes(id)
          return (
            <label key={id} className={cn('cursor-pointer rounded-full border px-2 py-0.5 text-3xs', on ? 'border-ink-primary text-ink-primary' : 'border-surface-border text-ink-muted')}>
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => setChosen(on ? muscles.filter((m) => m !== id) : [...muscles, id].slice(-5))}
              />
              {muscleName(id)}
            </label>
          )
        })}
      </div>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid {...chartGrid} />
            <XAxis dataKey="label" {...chartAxis} />
            <YAxis {...chartAxis} width={30} domain={[0, 'auto']} />
            {target ? <ReferenceArea y1={target.min} y2={target.max} fill="rgb(var(--chart-ok))" fillOpacity={0.08} /> : null}
            <Tooltip cursor={chartCursor} wrapperStyle={{ outline: 'none' }} content={<ChartTooltip formatValue={(v) => fmt1(v)} />} />
            {muscles.map((m, i) => (
              <Line key={m} type="monotone" dataKey={m} name={muscleName(m)} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ChartLegend className="mt-2" items={muscles.map((m, i) => ({ label: muscleName(m), color: LINE_COLORS[i % LINE_COLORS.length]! }))} />
    </Panel>
  )
}

/** RM estimado (Epley) frente al último RM testeado, por ejercicio. Nunca pisa lo cargado a mano. */
function RmPanel({ ctx }: { ctx: DashCtx }) {
  const rows = useMemo(() => {
    const est = estimatedRmByExercise(ctx.detail?.sets ?? [])
    const ids = new Set([...est.keys(), ...ctx.core.rmRecords.map((r) => r.exercise_id)])
    return [...ids]
      .map((id) => {
        const records = ctx.core.rmRecords.filter((r) => r.exercise_id === id)
        const tests = records.filter((r) => r.source === 'test')
        const lastTest = tests[tests.length - 1] ?? null
        const e = est.get(id)
        const lastEst = e?.points[e.points.length - 1] ?? null
        return {
          id,
          name: e?.name ?? records[0]?.exercise?.name ?? 'Ejercicio',
          records,
          lastTest,
          points: e?.points ?? [],
          lastEst,
          deviation: lastTest && lastEst ? rmDeviationPct(lastEst.estimated, lastTest.rm_kg) : null,
          alert: lastTest && e ? sustainedDeviation(e.points, lastTest.rm_kg) : null,
        }
      })
      .sort((a, b) => Number(!!b.lastTest) - Number(!!a.lastTest) || b.points.length - a.points.length)
  }, [ctx.detail, ctx.core.rmRecords])
  const [sel, setSel] = useState<string | null>(null)
  const current = rows.find((r) => r.id === sel) ?? rows[0]

  const chart = useMemo(() => {
    if (!current) return []
    const dates = [...new Set([...current.points.map((p) => p.date), ...current.records.map((r) => r.tested_at.slice(0, 10))])].sort()
    return dates.map((d) => ({
      label: fmtDay(d),
      estimated: current.points.find((p) => p.date === d)?.estimated ?? null,
      tested: current.records.find((r) => r.tested_at.slice(0, 10) === d && r.source === 'test')?.rm_kg ?? null,
      loaded: current.records.find((r) => r.tested_at.slice(0, 10) === d && r.source === 'epley')?.rm_kg ?? null,
    }))
  }, [current])

  return (
    <Panel title="RM estimado y su variación" sub="Epley (peso × (1 + reps / 30)) con las series completas de hasta 12 repeticiones. Avisa si se desvía más de 5 % dos semanas seguidas.">
      {!ctx.detail ? (
        <Empty>Cargando…</Empty>
      ) : !rows.length ? (
        <Empty>Sin series anotadas ni RM cargados.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <ul className="divide-y divide-surface-border text-xs">
            {rows.slice(0, 12).map((r) => (
              <li key={r.id}>
                <label className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5', current?.id === r.id && 'bg-surface-elevated')}>
                  <input type="radio" name="rm-ex" className="sr-only" checked={current?.id === r.id} onChange={() => setSel(r.id)} />
                  <span className="min-w-0 flex-1 truncate text-ink-primary">{r.name}</span>
                  <span className="tabular-nums text-ink-muted">{r.lastTest ? `test ${fmt1(r.lastTest.rm_kg)}` : 'sin test'}</span>
                  <span className="w-16 text-right tabular-nums text-ink-primary">{r.lastEst ? fmt1(r.lastEst.estimated) : '–'}</span>
                  <span className={cn('w-14 text-right tabular-nums', r.alert ? 'font-semibold text-status-warn-ink' : 'text-ink-muted')}>
                    {r.deviation == null ? '' : `${r.deviation > 0 ? '+' : ''}${fmt1(r.deviation)} %`}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="min-w-0">
            {chart.length ? (
              <>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chart} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
                      <CartesianGrid {...chartGrid} />
                      <XAxis dataKey="label" {...chartAxis} />
                      <YAxis {...chartAxis} width={36} domain={['auto', 'auto']} />
                      {current?.lastTest ? (
                        <>
                          <ReferenceArea y1={current.lastTest.rm_kg * 0.95} y2={current.lastTest.rm_kg * 1.05} fill="rgb(var(--chart-ok))" fillOpacity={0.08} />
                          <ReferenceLine y={current.lastTest.rm_kg} stroke="rgb(var(--ink-muted))" strokeDasharray="5 4" />
                        </>
                      ) : null}
                      <Tooltip cursor={chartCursor} wrapperStyle={{ outline: 'none' }} content={<ChartTooltip formatValue={(v) => `${fmt1(v)} kg`} />} />
                      <Line type="monotone" dataKey="estimated" name="RM estimado" stroke="rgb(var(--chart-1))" strokeWidth={2} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
                      <Line type="monotone" dataKey="tested" name="RM testeado" stroke="rgb(var(--tw-sky-400))" strokeWidth={0} dot={{ r: 5 }} isAnimationActive={false} />
                      <Line type="monotone" dataKey="loaded" name="RM cargado (Epley)" stroke="rgb(var(--tw-violet-400))" strokeWidth={0} dot={{ r: 4 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <ChartLegend
                  className="mt-2"
                  items={[
                    { label: 'RM estimado por semana', color: 'rgb(var(--chart-1))' },
                    { label: 'RM testeado', color: 'rgb(var(--tw-sky-400))' },
                    { label: 'Franja ±5 % del último test', color: 'rgb(var(--chart-ok))' },
                  ]}
                />
              </>
            ) : (
              <Empty>Sin datos para este ejercicio.</Empty>
            )}
          </div>
        </div>
      )}
    </Panel>
  )
}

/** Kilos de la mejor serie: primera semana con datos contra la última, en la rutina en foco. */
function LoadByExercise({ ctx }: { ctx: DashCtx }) {
  const rows = useMemo(() => {
    const sets = (ctx.detail?.sets ?? []).filter((s) => s.routineId === ctx.focusRoutineId && s.completed && s.weightKg != null && s.week != null)
    const byEx = new Map<string, { name: string; weeks: Map<number, number> }>()
    for (const s of sets) {
      const e = byEx.get(s.exerciseId) ?? { name: s.exerciseName, weeks: new Map() }
      e.weeks.set(s.week!, Math.max(e.weeks.get(s.week!) ?? 0, s.weightKg!))
      byEx.set(s.exerciseId, e)
    }
    return [...byEx.values()]
      .map((e) => {
        const ws = [...e.weeks.keys()].sort((a, b) => a - b)
        const first = e.weeks.get(ws[0]!)!
        const last = e.weeks.get(ws[ws.length - 1]!)!
        return { name: e.name, first, last, firstWeek: ws[0]!, lastWeek: ws[ws.length - 1]!, diff: Math.round((last - first) * 10) / 10 }
      })
      .filter((r) => r.first > 0)
      .sort((a, b) => b.diff - a.diff)
  }, [ctx.detail, ctx.focusRoutineId])
  return (
    <Panel title="Carga por ejercicio" sub="Kilos de la mejor serie: primera semana anotada contra la última (las series se anotan desde el 11/11)">
      {!ctx.detail ? (
        <Empty>Cargando…</Empty>
      ) : !rows.length ? (
        <Empty>El alumno no anotó kilos en esta rutina.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] text-xs">
            <thead className="text-left text-ink-muted">
              <tr>
                <th className="py-1.5 font-normal">Ejercicio</th>
                <th className="font-normal">Inicio</th>
                <th className="font-normal">Ahora</th>
                <th className="text-right font-normal">Cambio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {rows.slice(0, 20).map((r, i) => (
                <tr key={i}>
                  <td className="py-1.5 text-ink-primary">{r.name}</td>
                  <td className="tabular-nums text-ink-secondary">
                    {fmt1(r.first)} <span className="text-ink-muted">S{r.firstWeek}</span>
                  </td>
                  <td className="tabular-nums text-ink-secondary">
                    {fmt1(r.last)} <span className="text-ink-muted">S{r.lastWeek}</span>
                  </td>
                  <td className={cn('text-right tabular-nums', r.diff > 0 ? 'text-status-ok-ink' : r.diff < 0 ? 'text-status-expired' : 'text-ink-muted')}>
                    {r.diff > 0 ? '+' : ''}
                    {fmt1(r.diff)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
