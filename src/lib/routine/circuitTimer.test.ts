import { describe, expect, it } from 'vitest'
import { buildExerciseTechnicalNotes } from './exerciseMeta'
import { circuitHeaderText, circuitSeconds, circuitTimerOf, circuitTimerText, cleanCircuitTimer, parseTimerSeconds, secondsText, stepAt, stepSpeech, timerSteps } from './circuitTimer'

// El ejemplo del entrenador: 3 ejercicios, 30'' x 20'', 3 vueltas y 2' de macropausa.
const coach = { work: 30, rest: 20, rounds: 3, blockRest: 120 }

describe('contador de circuito', () => {
  it('arma los tramos del ejemplo del entrenador', () => {
    const steps = timerSteps(coach, 3)
    expect(steps.filter((s) => s.phase === 'work')).toHaveLength(9)
    expect(steps.slice(0, 7).map((s) => `${s.phase}:${s.exercise}`)).toEqual(['prepare:0', 'work:0', 'rest:1', 'work:1', 'rest:2', 'work:2', 'roundRest:0'])
    // Entre vueltas se descansa lo mismo que entre ejercicios, y la macropausa cierra una sola vez.
    expect(steps.filter((s) => s.phase === 'roundRest').map((s) => s.seconds)).toEqual([20, 20])
    expect(steps[steps.length - 1]).toMatchObject({ phase: 'blockRest', seconds: 120, exercise: null })
    expect(circuitSeconds(coach, 3)).toBe(9 * 30 + 8 * 20 + 120)
  })
  it('repite por bloques, con macropausa después de cada uno', () => {
    const steps = timerSteps({ work: 20, rest: 0, rounds: 2, roundRest: 15, blocks: 2, blockRest: 60 }, 2)
    expect(steps.map((s) => s.phase)).toEqual(['prepare', 'work', 'work', 'roundRest', 'work', 'work', 'blockRest', 'work', 'work', 'roundRest', 'work', 'work', 'blockRest'])
    expect(steps[6]!.exercise).toBe(0)
  })
  it('ubica el tramo según el tiempo, también en los bordes y al final', () => {
    const steps = timerSteps(coach, 3)
    expect(stepAt(steps, 0)).toEqual({ index: 0, left: 10 })
    expect(stepAt(steps, 10)).toEqual({ index: 1, left: 30 })
    expect(stepAt(steps, 39.5)).toEqual({ index: 1, left: 0.5 })
    expect(stepAt(steps, 10 + circuitSeconds(coach, 3))).toBeNull()
  })
  it('entiende los tiempos como los escribe el entrenador', () => {
    expect(['30', '30´´', '20s', '1m30s', "1'30''", '2´', '0'].map((v) => parseTimerSeconds(v))).toEqual([30, 30, 20, 90, 90, 120, 0])
    expect(parseTimerSeconds('5')).toBe(5)
    expect(parseTimerSeconds('2', true)).toBe(120)
    expect(parseTimerSeconds('45', true)).toBe(45)
    expect(parseTimerSeconds('hola')).toBeNull()
    for (const n of [5, 30, 60, 65, 90, 120]) expect(parseTimerSeconds(secondsText(n))).toBe(n)
  })
  it('descarta tiempos incompletos o rotos', () => {
    expect(cleanCircuitTimer({ work: 30 })).toBeNull()
    expect(cleanCircuitTimer({ work: 0, rounds: 3 })).toBeNull()
    expect(cleanCircuitTimer('x')).toBeNull()
    expect(cleanCircuitTimer({ work: 30, rounds: 3, blocks: 1 })).toEqual({ work: 30, rest: 0, rounds: 3 })
  })
  it('se guarda en las notas del ejercicio y se lee de cualquiera del circuito', () => {
    const items = [{ technical_notes: null }, { technical_notes: buildExerciseTechnicalNotes('Talones firmes', { circuitTimer: coach, circuitNote: 'Suave' }) }]
    expect(circuitTimerOf(items)).toEqual(coach)
    expect(circuitTimerText(coach)).toBe("3 vueltas · 30'' de trabajo · 20'' de pausa · macropausa 2'")
    expect(circuitHeaderText(items)).toBe(`Suave — ${circuitTimerText(coach)}`)
    expect(circuitHeaderText([{ technical_notes: null }])).toBe('')
  })
  it('la voz dice qué toca y qué sigue', () => {
    const steps = timerSteps(coach, 3)
    const names = ['Sentadilla', 'Plancha', 'Remo']
    expect(stepSpeech(steps[1]!, names)).toBe('Trabajo. Sentadilla.')
    expect(stepSpeech(steps[2]!, names)).toBe('Descanso. Sigue Plancha.')
    expect(stepSpeech(steps[6]!, names)).toBe('Vuelta 1 terminada. Descanso. Sigue Sentadilla.')
    expect(stepSpeech(steps[steps.length - 1]!, names)).toBe('Circuito terminado. Macropausa de 2 minutos.')
  })
})
