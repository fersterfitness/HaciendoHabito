import { differenceInCalendarDays, parseISO } from 'date-fns'
import { hasData, type DailyMetric } from './metrics'

/**
 * Semáforo por alumno (dashboard, etapa 1). Cada regla dice por qué puso el color. Los umbrales los
 * cambia el entrenador y quedan guardados en ese navegador.
 */

export type Light = 'green' | 'yellow' | 'red' | 'gray'

export interface TrafficThresholds {
  /** Días sin cargar nada para amarillo y para rojo. */
  noDataYellow: number
  noDataRed: number
  /** Registros seguidos con molestias subiendo. */
  sorenessRising: number
  /** Estrés igual o mayor a este valor… */
  stressLevel: number
  /** …durante esta cantidad de registros seguidos. */
  stressDays: number
  /** Cumplimiento de la última semana terminada de la rutina por debajo de este porcentaje. */
  compliancePct: number
}

export const DEFAULT_THRESHOLDS: TrafficThresholds = {
  noDataYellow: 3,
  noDataRed: 5,
  sorenessRising: 3,
  stressLevel: 4,
  stressDays: 3,
  compliancePct: 66,
}

const STORAGE_KEY = 'hh-semaforo-umbrales'

export function loadThresholds(): TrafficThresholds {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<TrafficThresholds> | null
    return { ...DEFAULT_THRESHOLDS, ...(raw ?? {}) }
  } catch {
    return DEFAULT_THRESHOLDS
  }
}

export function saveThresholds(t: TrafficThresholds): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(t))
}

export interface TrafficReason {
  light: Exclude<Light, 'green' | 'gray'>
  text: string
}

export interface TrafficInput {
  today: string
  hasActiveRoutine: boolean
  /** Desde cuándo debería estar cargando (inicio de la rutina activa). */
  activeStart: string | null
  days: DailyMetric[]
  /** Última semana terminada de la rutina activa: días planificados y días terminados. */
  lastWeek: { planned: number; done: number; label: string } | null
  pendingPayments: number
}

export interface TrafficResult {
  light: Light
  reasons: TrafficReason[]
  summary: string
}

/** Últimos `n` registros con dato en la variable, del más viejo al más nuevo. */
function lastValues(days: DailyMetric[], key: 'soreness' | 'stress', n: number): number[] {
  return days
    .filter((d) => d[key] != null)
    .slice(-n)
    .map((d) => d[key] as number)
}

export function trafficLight(input: TrafficInput, t: TrafficThresholds = DEFAULT_THRESHOLDS): TrafficResult {
  const reasons: TrafficReason[] = []
  if (input.hasActiveRoutine) {
    const logged = input.days.filter(hasData)
    const last = logged[logged.length - 1]?.date ?? null
    const since = last ?? input.activeStart
    if (since && since <= input.today) {
      const gap = differenceInCalendarDays(parseISO(input.today), parseISO(since))
      if (gap >= t.noDataRed) reasons.push({ light: 'red', text: `${gap} días sin cargar datos` })
      else if (gap >= t.noDataYellow) reasons.push({ light: 'yellow', text: `${gap} días sin cargar datos` })
    }
  }
  const sore = lastValues(input.days, 'soreness', t.sorenessRising)
  if (sore.length >= t.sorenessRising && t.sorenessRising >= 2 && sore.every((v, i) => i === 0 || v > sore[i - 1]!)) {
    reasons.push({ light: 'yellow', text: `Molestias subiendo ${t.sorenessRising} registros seguidos` })
  }
  const stress = lastValues(input.days, 'stress', t.stressDays)
  if (stress.length >= t.stressDays && stress.every((v) => v >= t.stressLevel)) {
    reasons.push({ light: 'yellow', text: `Estrés de ${t.stressLevel} o más ${t.stressDays} registros seguidos` })
  }
  if (input.lastWeek && input.lastWeek.planned > 0) {
    const pct = Math.round((input.lastWeek.done / input.lastWeek.planned) * 100)
    if (pct < t.compliancePct) reasons.push({ light: 'yellow', text: `Cumplimiento del ${pct} % en ${input.lastWeek.label}` })
  }
  if (input.pendingPayments > 0) {
    reasons.push({ light: 'yellow', text: input.pendingPayments === 1 ? 'Pago pendiente' : `${input.pendingPayments} pagos pendientes` })
  }

  // Dos avisos amarillos juntos también pasan a rojo.
  const yellows = reasons.filter((r) => r.light === 'yellow').length
  const light: Light = reasons.some((r) => r.light === 'red') || yellows >= 2 ? 'red' : yellows ? 'yellow' : input.hasActiveRoutine ? 'green' : 'gray'
  const summary = reasons.length ? reasons.map((r) => r.text).join(' · ') : input.hasActiveRoutine ? 'Al día, sin alertas' : 'Sin rutina activa'
  return { light, reasons, summary }
}

export const LIGHT_LABEL: Record<Light, string> = { green: 'Verde', yellow: 'Amarillo', red: 'Rojo', gray: 'Sin datos' }
