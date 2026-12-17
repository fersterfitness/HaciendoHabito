import type { MetricKey } from '@/lib/studentDashboard/metrics'
import type { Light } from '@/lib/studentDashboard/trafficLight'

/** Colores del dashboard por alumno. */

export const METRIC_COLOR: Record<MetricKey | 'readiness', string> = {
  sleep: 'rgb(var(--tw-blue-400))',
  energy: 'rgb(var(--tw-amber-400))',
  stress: 'rgb(var(--tw-rose-400))',
  soreness: 'rgb(var(--tw-orange-400))',
  motivation: 'rgb(var(--tw-violet-400))',
  recovery: 'rgb(var(--tw-emerald-400))',
  hydration: 'rgb(var(--tw-sky-400))',
  nutrition: 'rgb(var(--tw-green-400))',
  effort: 'rgb(var(--chart-1))',
  readiness: 'rgb(var(--tw-emerald-400))',
}

export const LIGHT_DOT: Record<Light, string> = {
  green: 'bg-status-ok',
  yellow: 'bg-status-warn',
  red: 'bg-status-expired',
  gray: 'bg-ink-muted/50',
}

