import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartLegend, ChartTooltip, chartAxis, chartCursor, chartGrid } from '@/components/charts/chartKit'
import { cn } from '@/lib/utils'
import { fmt1, METRIC_LABEL, type Kpi } from '@/lib/studentDashboard/metrics'
import type { Light } from '@/lib/studentDashboard/trafficLight'
import { LIGHT_DOT } from './dashColors'

/** Piezas comunes del dashboard por alumno. */

export function Panel({ title, sub, action, children, className }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-2xl border border-surface-border bg-surface-card p-4 sm:p-5', className)}>
      <header className="mb-3 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="text-sm font-semibold text-ink-primary">{title}</h2>
          {sub ? <p className="mt-0.5 text-xs text-ink-muted">{sub}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-xs text-ink-muted">{children}</p>
}

const TONE_CLASS = { better: 'text-status-ok-ink', worse: 'text-status-expired', same: 'text-ink-muted' } as const

export function KpiTile({ kpi, label, value, hint }: { kpi?: Kpi; label?: string; value?: ReactNode; hint?: ReactNode }) {
  const delta = kpi?.delta
  return (
    <div className="min-w-0 rounded-xl border border-surface-border bg-surface-card p-3.5">
      <p className="truncate text-xs text-ink-muted">{label ?? (kpi ? METRIC_LABEL[kpi.key] : '')}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-ink-primary">{value ?? fmt1(kpi?.value)}</p>
      <p className={cn('mt-0.5 text-xs tabular-nums', kpi?.tone ? TONE_CLASS[kpi.tone] : 'text-ink-muted')}>
        {hint ??
          (delta == null
            ? 'sin período anterior'
            : delta === 0
              ? '= período anterior'
              : `${delta > 0 ? '▲' : '▼'} ${fmt1(Math.abs(delta))} vs. anterior`)}
      </p>
    </div>
  )
}

export function MetricLines({
  data,
  lines,
  height = 220,
  yDomain = [0, 'auto'],
}: {
  data: Record<string, unknown>[]
  lines: { key: string; label: string; color: string; dashed?: boolean; axis?: 'left' | 'right' }[]
  height?: number
  yDomain?: [number, number | 'auto']
}) {
  const hasRight = lines.some((l) => l.axis === 'right')
  return (
    <div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: hasRight ? 4 : 12, left: -8, bottom: 0 }}>
            <CartesianGrid {...chartGrid} />
            <XAxis dataKey="label" {...chartAxis} interval="preserveStartEnd" minTickGap={14} />
            <YAxis yAxisId="left" {...chartAxis} width={34} domain={yDomain} allowDecimals={false} />
            {hasRight ? <YAxis yAxisId="right" orientation="right" {...chartAxis} width={34} domain={[0, 'auto']} allowDecimals={false} /> : null}
            <Tooltip cursor={chartCursor} wrapperStyle={{ outline: 'none' }} content={<ChartTooltip formatValue={(v) => fmt1(v)} />} />
            {lines.map((l) => (
              <Line
                key={l.key}
                yAxisId={l.axis ?? 'left'}
                type="monotone"
                dataKey={l.key}
                name={l.label}
                stroke={l.color}
                strokeWidth={2}
                strokeDasharray={l.dashed ? '5 4' : undefined}
                dot={{ r: 2.5, strokeWidth: 0, fill: l.color }}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ChartLegend className="mt-2" items={lines.map((l) => ({ label: l.label, color: l.color }))} />
    </div>
  )
}

export function LightDot({ light, className }: { light: Light; className?: string }) {
  return <span aria-hidden className={cn('inline-block h-2.5 w-2.5 shrink-0 rounded-full', LIGHT_DOT[light], className)} />
}

/** Contenedor con scroll horizontal que arranca mostrando el final (los días más recientes). */
export function ScrollToEnd({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [])
  return (
    <div ref={ref} className={cn('overflow-x-auto', className)}>
      {children}
    </div>
  )
}
