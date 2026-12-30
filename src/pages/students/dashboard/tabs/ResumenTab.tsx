import { useMemo, useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { VolumeBodyMini } from '@/components/routines/volumeBody/VolumeBodyMap'
import { bodySexOf } from '@/components/nutrition/body2d/zones'
import { weekStatus } from '@/lib/studentDashboard/load'
import { fmt1, kpis, metricAverage, series, type MetricKey } from '@/lib/studentDashboard/metrics'
import { buildTimeline, TIMELINE_LABEL } from '@/lib/studentDashboard/timeline'
import { MUSCLE_IDS, VOLUME_MUSCLES } from '@/lib/volume/trainingVolume'
import type { Light } from '@/lib/studentDashboard/trafficLight'
import type { StudentTab } from '@/lib/students/studentHref'
import { cn } from '@/lib/utils'
import { focusWeekIndex, type DashCtx } from '../dashContext'
import { Empty, KpiTile, LightDot, MetricLines, Panel } from '../dashUi'
import { METRIC_COLOR } from '../dashColors'
import { useMonthPayment } from '../useMonthPayment'

const KEYS: MetricKey[] = ['sleep', 'energy', 'stress', 'soreness', 'effort']

export function ResumenTab({ ctx }: { ctx: DashCtx }) {
  const list = kpis(KEYS, ctx.cur, ctx.prev)
  return (
    <div className="grid min-w-0 gap-4">
      <Shortcuts ctx={ctx} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {list.map((k) => (
          <KpiTile key={k.key} kpi={k} />
        ))}
      </div>
      <StressPainChart ctx={ctx} />
      <div className="grid gap-4 lg:grid-cols-2">
        <WeekBody ctx={ctx} />
        <PreviousRoutineCompare ctx={ctx} />
      </div>
    </div>
  )
}

/** Lo que más se busca al entrar: pago, rutina y macrociclo. Solo lectura; cada uno lleva a su solapa. */
function Shortcuts({ ctx }: { ctx: DashCtx }) {
  const { core, today } = ctx
  const payment = useMonthPayment(core.student, core.pendingPayments)
  const active = core.spans.find((s) => s.id === core.activeId)
  const week = active?.weeks.find((w) => w.start && w.end && w.start <= today && today <= w.end)
  const chips: { tab: StudentTab; label: string; value: string; light?: Light }[] = [
    {
      tab: 'datos',
      label: 'Pago',
      value: payment.value,
      light: payment.light,
    },
    { tab: 'rutina', label: 'Rutina', value: active ? (week ? `semana ${week.index} de ${active.weeks.length}` : active.name) : 'sin rutina activa', light: active ? undefined : 'yellow' },
    { tab: 'calendario', label: 'Calendario', value: 'macrociclo del año' },
    { tab: 'cierre', label: 'Notas y cierre', value: 'para la próxima rutina' },
  ]
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide lg:mx-0 lg:flex-wrap lg:px-0">
      {chips.map((c) => (
        <Button key={c.tab} type="button" variant="secondary" size="sm" className="shrink-0 rounded-full" onClick={() => ctx.goTo(c.tab)}>
          {c.light ? <LightDot light={c.light} /> : null}
          <span className="text-ink-muted">{c.label}</span>
          {c.value}
          <ChevronRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
        </Button>
      ))}
    </div>
  )
}

/**
 * Estrés, molestias y esfuerzo del período, un punto por día (o por semana/mes). Con «desfasar», las
 * molestias se corren una semana para ver si siguen al estrés.
 */
export function StressPainChart({ ctx, title = 'Estrés, molestias y esfuerzo' }: { ctx: DashCtx; title?: string }) {
  const [shift, setShift] = useState(false)
  const canShift = ctx.period === 'week' || ctx.period === 'month' || ctx.period === 'routine'
  const data = useMemo(() => {
    const base = series(ctx.cur, ctx.win, ctx.period, ['stress', 'soreness', 'effort'])
    if (!shift || !canShift) return base.map((p) => ({ label: p.label, ...p.values }))
    if (ctx.period === 'routine') {
      return base.map((p, i) => ({ label: p.label, ...p.values, soreness: base[i + 1]?.values.soreness ?? null }))
    }
    return base.map((p) => {
      const later = format(addDays(parseISO(p.key), 7), 'yyyy-MM-dd')
      return { label: p.label, ...p.values, soreness: metricAverage(ctx.core.days.filter((d) => d.date === later), 'soreness') }
    })
  }, [ctx, shift, canShift])
  const any = data.some((p) => p.stress != null || p.soreness != null || p.effort != null)
  return (
    <Panel
      title={title}
      sub={`${ctx.win?.label ?? ''} · ${ctx.period === 'year' ? 'cada punto es un mes' : ctx.period === 'routine' ? 'cada punto es una semana' : 'cada punto es un día'}`}
      action={
        canShift ? (
          <label className="flex items-center gap-2 text-xs text-ink-secondary">
            <input type="checkbox" checked={shift} onChange={(e) => setShift(e.target.checked)} />
            Molestias una semana después
          </label>
        ) : null
      }
    >
      {any ? (
        <MetricLines
          data={data}
          lines={[
            { key: 'stress', label: 'Estrés (1-5)', color: METRIC_COLOR.stress },
            { key: 'soreness', label: shift ? 'Molestias (+1 semana)' : 'Molestias (1-5)', color: METRIC_COLOR.soreness, dashed: true },
            { key: 'effort', label: 'Esfuerzo (1-10)', color: METRIC_COLOR.effort, axis: 'right' },
          ]}
          yDomain={[0, 5]}
        />
      ) : (
        <Empty>Sin registros en este período.</Empty>
      )}
    </Panel>
  )
}

function WeekBody({ ctx }: { ctx: DashCtx }) {
  const vol = ctx.volume?.focus
  const wk = focusWeekIndex(ctx)
  const week = vol?.weeks.find((w) => w.index === wk)
  const sex = bodySexOf({ id: ctx.studentId, gender: ctx.core.student.gender }) ?? 'M'
  return (
    <Panel title="Volumen de la semana" sub={week ? `S${wk} de la rutina · series efectivas por músculo` : 'Figura muscular con el color de rango'}>
      {!ctx.volume ? (
        <Empty>Cargando…</Empty>
      ) : vol && week ? (
        <VolumeBodyMini sex={sex} status={weekStatus(week.volume, vol.settings)} pains={[]} />
      ) : (
        <Empty>Sin rutina para calcular el volumen.</Empty>
      )}
    </Panel>
  )
}

/** Series efectivas por músculo: semana equivalente de esta rutina contra la anterior. */
export function PreviousRoutineCompare({ ctx }: { ctx: DashCtx }) {
  const wk = focusWeekIndex(ctx)
  const cur = ctx.volume?.focus?.weeks.find((w) => w.index === wk)
  const prevRoutine = ctx.volume?.previous
  const prev = prevRoutine?.weeks.find((w) => w.index === wk) ?? prevRoutine?.weeks[prevRoutine.weeks.length - 1]
  const rows = useMemo(() => {
    if (!cur || !prev) return []
    return MUSCLE_IDS.map((id) => ({
      id,
      label: VOLUME_MUSCLES.find((m) => m.id === id)!.label,
      now: cur.volume.weighted[id],
      before: prev.volume.weighted[id],
      diff: Math.round((cur.volume.weighted[id] - prev.volume.weighted[id]) * 10) / 10,
    }))
      .filter((r) => r.now || r.before)
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
      .slice(0, 8)
  }, [cur, prev])
  const max = Math.max(1, ...rows.map((r) => Math.max(r.now, r.before)))
  return (
    <Panel title="Comparación con la rutina anterior" sub={prev ? `Series efectivas, S${wk} contra ${prev.name} de la anterior` : 'Series efectivas, antes y ahora'}>
      {!ctx.volume ? (
        <Empty>Cargando…</Empty>
      ) : !rows.length ? (
        <Empty>No hay una rutina anterior para comparar.</Empty>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-xs">
              <span className="truncate text-ink-primary">{r.label}</span>
              <span className="relative h-2 rounded-full bg-surface-elevated">
                <span className="absolute inset-y-0 left-0 rounded-full bg-ink-muted/40" style={{ width: `${(r.before / max) * 100}%` }} />
                <span className="absolute inset-y-0 left-0 rounded-full bg-brand-primary/80" style={{ width: `${(r.now / max) * 100}%`, height: '50%', top: '25%' }} />
              </span>
              <span className={cn('text-right tabular-nums', r.diff > 0 ? 'text-status-ok-ink' : r.diff < 0 ? 'text-status-expired' : 'text-ink-muted')}>
                {r.diff > 0 ? '+' : ''}
                {fmt1(r.diff)}
              </span>
            </li>
          ))}
          <li className="pt-1 text-3xs text-ink-muted">Barra gris: rutina anterior · barra fina: esta rutina.</li>
        </ul>
      )}
    </Panel>
  )
}

/** Columna derecha del Resumen: los últimos eventos de la línea de tiempo. */
export function LatestEvents({ ctx, onOpenAll }: { ctx: DashCtx; onOpenAll: () => void }) {
  const events = useMemo(
    () =>
      buildTimeline({
        days: ctx.core.days,
        dayName: (id) => ctx.core.dayInfo.get(id)?.name ?? null,
        urgent: ctx.core.urgent,
        rm: ctx.core.rmRecords,
      }).slice(0, 8),
    [ctx.core],
  )
  return (
    <Panel title="Últimos eventos" sub="La línea de tiempo, siempre a la vista">
      {events.length ? (
        <ul className="divide-y divide-surface-border">
          {events.map((e, i) => (
            <li key={i} className="flex gap-2 py-2 text-xs">
              <span className="w-16 shrink-0 text-ink-muted">{TIMELINE_LABEL[e.kind]}</span>
              <span className="min-w-0 flex-1 text-ink-primary">
                {e.title}
                {e.detail ? <span className="block text-ink-muted">{e.detail}</span> : null}
              </span>
              <span className="shrink-0 tabular-nums text-ink-muted">{e.date.slice(8, 10)}/{e.date.slice(5, 7)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Todavía no hay eventos.</Empty>
      )}
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={onOpenAll}>
        Ver la línea de tiempo completa
      </Button>
    </Panel>
  )
}
