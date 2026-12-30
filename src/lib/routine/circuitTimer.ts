import { parseExerciseMeta } from './exerciseMeta'
import { parseRestToSeconds } from './restTime'

/**
 * Contador de circuito tipo Tabata. El entrenador carga los tiempos al armar la rutina (viajan en el META
 * de cada ejercicio del circuito, como la aclaración) y el alumno lo corre desde su link.
 */
export interface CircuitTimer {
  /** Segundos de trabajo de cada ejercicio. */
  work: number
  /** Pausa entre un ejercicio y el siguiente. */
  rest: number
  /** Vueltas: pasadas por todos los ejercicios. */
  rounds: number
  /** Pausa entre vueltas. Sin dato, se usa la misma que entre ejercicios. */
  roundRest?: number
  /** Cuántas veces se repite el bloque (todas las vueltas). Sin dato, 1. */
  blocks?: number
  /** Macropausa: la pausa al terminar cada bloque, también el último. */
  blockRest?: number
}

export type TimerPhase = 'prepare' | 'work' | 'rest' | 'roundRest' | 'blockRest'

export interface TimerStep {
  phase: TimerPhase
  seconds: number
  /** En qué segundo del contador empieza. */
  start: number
  /** Ejercicio en curso o, en las pausas, el que sigue. `null`: no sigue nada (macropausa final). */
  exercise: number | null
  /** Vuelta y bloque, desde 1. En las pausas, los que se acaban de hacer. */
  round: number
  block: number
}

export const PREPARE_SECONDS = 10
const MAX_SECONDS = 3600
const MAX_ROUNDS = 50
const MAX_BLOCKS = 20

const int = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? Math.round(v) : NaN
  return Number.isFinite(n) && n >= min ? Math.min(n, max) : null
}

/** Lo guardado puede venir incompleto: sin trabajo o sin vueltas no hay contador. */
export function cleanCircuitTimer(raw: unknown): CircuitTimer | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const work = int(r.work, 1, MAX_SECONDS)
  const rounds = int(r.rounds, 1, MAX_ROUNDS)
  if (work == null || rounds == null) return null
  const roundRest = int(r.roundRest, 1, MAX_SECONDS)
  const blocks = int(r.blocks, 2, MAX_BLOCKS)
  const blockRest = int(r.blockRest, 1, MAX_SECONDS)
  return {
    work,
    rest: int(r.rest, 0, MAX_SECONDS) ?? 0,
    rounds,
    ...(roundRest != null ? { roundRest } : {}),
    ...(blocks != null ? { blocks } : {}),
    ...(blockRest != null ? { blockRest } : {}),
  }
}

/** Tiempos del circuito: los del primer ejercicio que los tenga (se guardan en todos). */
export function circuitTimerOf(items: { technical_notes: string | null }[]): CircuitTimer | null {
  for (const it of items) {
    const t = cleanCircuitTimer(parseExerciseMeta(it.technical_notes).meta.circuitTimer)
    if (t) return t
  }
  return null
}

/** Todos los tramos en orden, con la preparación adelante. Las pausas en cero no aparecen. */
export function timerSteps(t: CircuitTimer, exercises: number): TimerStep[] {
  const steps: TimerStep[] = []
  let start = 0
  const push = (s: Omit<TimerStep, 'start'>) => {
    if (s.seconds <= 0) return
    steps.push({ ...s, start })
    start += s.seconds
  }
  if (exercises <= 0) return steps
  const blocks = t.blocks ?? 1
  push({ phase: 'prepare', seconds: PREPARE_SECONDS, exercise: 0, round: 1, block: 1 })
  for (let block = 1; block <= blocks; block++) {
    for (let round = 1; round <= t.rounds; round++) {
      for (let i = 0; i < exercises; i++) {
        push({ phase: 'work', seconds: t.work, exercise: i, round, block })
        if (i < exercises - 1) push({ phase: 'rest', seconds: t.rest, exercise: i + 1, round, block })
      }
      if (round < t.rounds) push({ phase: 'roundRest', seconds: t.roundRest ?? t.rest, exercise: 0, round, block })
    }
    push({ phase: 'blockRest', seconds: t.blockRest ?? 0, exercise: block < blocks ? 0 : null, round: t.rounds, block })
  }
  return steps
}

export const stepsSeconds = (steps: TimerStep[]): number => {
  const last = steps[steps.length - 1]
  return last ? last.start + last.seconds : 0
}

/** Lo que dura el circuito para el alumno, sin contar la preparación. */
export const circuitSeconds = (t: CircuitTimer, exercises: number): number =>
  Math.max(0, stepsSeconds(timerSteps(t, exercises)) - PREPARE_SECONDS)

/** Tramo y segundos que le quedan según el tiempo transcurrido. `null`: ya terminó. */
export function stepAt(steps: TimerStep[], elapsed: number): { index: number; left: number } | null {
  const e = Math.max(0, elapsed)
  const index = steps.findIndex((s) => e < s.start + s.seconds)
  if (index < 0) return null
  const s = steps[index]!
  return { index, left: s.start + s.seconds - e }
}

/** Escrito como lo hace el entrenador: 30'', 2', 1'30''. */
export function secondsText(n: number): string {
  const m = Math.floor(n / 60)
  const s = n % 60
  return m === 0 ? `${s}''` : s === 0 ? `${m}'` : `${m}'${String(s).padStart(2, '0')}''`
}

/**
 * Tiempo escrito a mano → segundos: «30», «30''», «20s», «1m30s», «2'». Un número solo son segundos, salvo en
 * la macropausa, donde hasta 10 son minutos (nadie pone una macropausa de 2 segundos).
 */
export function parseTimerSeconds(raw: string, smallIsMinutes = false): number | null {
  const v = raw.trim().toLowerCase()
  if (/^\d+$/.test(v)) {
    const n = Number(v)
    return Math.min(smallIsMinutes && n <= 10 ? n * 60 : n, MAX_SECONDS)
  }
  const ms = v.match(/^(\d{1,2})\s*m(?:in)?\s*(\d{1,2})\s*s?(?:eg)?$/)
  const n = ms ? Number(ms[1]) * 60 + Number(ms[2]) : parseRestToSeconds(v)
  return n == null ? null : Math.min(n, MAX_SECONDS)
}

/** «3 vueltas · 30'' de trabajo · 20'' de pausa · macropausa 2'». */
export function circuitTimerText(t: CircuitTimer): string {
  return [
    `${t.rounds} ${t.rounds === 1 ? 'vuelta' : 'vueltas'}`,
    `${secondsText(t.work)} de trabajo`,
    t.rest > 0 ? `${secondsText(t.rest)} de pausa` : 'sin pausa',
    t.roundRest != null && t.rounds > 1 && t.roundRest !== t.rest ? `${secondsText(t.roundRest)} entre vueltas` : '',
    t.blocks ? `${t.blocks} bloques` : '',
    t.blockRest ? `macropausa ${secondsText(t.blockRest)}` : '',
  ].filter(Boolean).join(' · ')
}

/** Aclaración del entrenador y tiempos en un solo texto, para lo que se imprime. */
export function circuitHeaderText(items: { technical_notes: string | null }[]): string {
  const note = items.map((i) => parseExerciseMeta(i.technical_notes).meta.circuitNote?.trim()).find(Boolean)
  const timer = circuitTimerOf(items)
  return [note, timer ? circuitTimerText(timer) : ''].filter(Boolean).join(' — ')
}

const spokenSeconds = (n: number): string => {
  const m = Math.floor(n / 60)
  const s = n % 60
  const min = m ? `${m} ${m === 1 ? 'minuto' : 'minutos'}` : ''
  const sec = s ? `${s} segundos` : ''
  return [min, sec].filter(Boolean).join(' y ')
}

/** Lo que dice la voz al empezar un tramo. */
export function stepSpeech(step: TimerStep, names: string[]): string {
  const name = step.exercise == null ? '' : (names[step.exercise] ?? '')
  switch (step.phase) {
    case 'prepare':
      return `Preparate. Empezamos con ${name}.`
    case 'work':
      return `Trabajo. ${name}.`
    case 'rest':
      return `Descanso. Sigue ${name}.`
    case 'roundRest':
      return `Vuelta ${step.round} terminada. Descanso. Sigue ${name}.`
    case 'blockRest':
      return step.exercise == null
        ? `Circuito terminado. Macropausa de ${spokenSeconds(step.seconds)}.`
        : `Bloque ${step.block} terminado. Macropausa de ${spokenSeconds(step.seconds)}.`
  }
}
