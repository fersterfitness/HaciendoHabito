import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CircuitTimerScreen } from './CircuitTimerScreen'

const sound = vi.hoisted(() => ({ unlock: vi.fn(), tone: vi.fn(), say: vi.fn(), hush: vi.fn(), close: vi.fn() }))
vi.mock('@/lib/routine/timerSound', () => ({ createTimerSound: () => sound }))

const run = {
  timer: { work: 30, rest: 20, rounds: 2, blockRest: 120 },
  exercises: [{ id: 'a', name: 'Sentadilla', reps: '10 reps' }, { id: 'b', name: 'Plancha', reps: '' }],
}

describe('contador del circuito', () => {
  let host: HTMLDivElement
  let root: Root
  const onClose = vi.fn()
  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    vi.useFakeTimers()
    vi.clearAllMocks()
    localStorage.clear()
    host = document.createElement('div')
    root = createRoot(host)
    await act(async () => root.render(<CircuitTimerScreen run={run} onClose={onClose} />))
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    vi.useRealTimers()
  })
  const $ = (sel: string) => document.querySelector(sel) as HTMLElement
  const tap = (label: string) =>
    act(async () => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === label)!.click())
  const wait = async (seconds: number) => { for (let i = 0; i < seconds * 2; i++) await act(async () => vi.advanceTimersByTime(500)) }
  const phase = () => $('.hhr-timer-phase').textContent
  const clock = () => $('.hhr-timer-clock').textContent

  it('corre todo el circuito con voz y sonidos, y avisa el final', async () => {
    expect(sound.say).not.toHaveBeenCalled()
    await tap('Empezar')
    expect(sound.unlock).toHaveBeenCalled()
    expect(sound.say).toHaveBeenLastCalledWith('Preparate. Empezamos con Sentadilla.')
    await wait(10)
    expect([phase(), clock()]).toEqual(['Trabajo', '0:30'])
    expect(sound.say).toHaveBeenLastCalledWith('Trabajo. Sentadilla.')
    sound.tone.mockClear()
    await wait(30)
    // Tres pitidos y el del descanso.
    expect(sound.tone.mock.calls.map((c) => c[0] as string)).toEqual(['tick', 'tick', 'tick', 'rest'])
    expect(phase()).toBe('Descanso')
    await wait(20 + 30 + 20 + 30 + 20 + 30)
    expect([phase(), clock()]).toEqual(['Macropausa', '2:00'])
    await wait(120)
    expect($('.hhr-timer h2').textContent).toBe('¡Circuito terminado!')
    // Preparación, 4 trabajos, 3 pausas, macropausa y final: cada aviso una sola vez.
    expect(sound.say).toHaveBeenCalledTimes(10)
  })
  it('pausa, sigue donde estaba, salta y vuelve', async () => {
    await tap('Empezar')
    await wait(15)
    await tap('Pausar')
    await wait(60)
    expect(clock()).toBe('0:25')
    await tap('Seguir')
    expect(clock()).toBe('0:25')
    await tap('Saltar al siguiente')
    expect([phase(), clock()]).toEqual(['Descanso', '0:20'])
    await tap('Volver atrás')
    expect([phase(), clock()]).toEqual(['Trabajo', '0:30'])
  })
  it('si el celular durmió la página, al volver está en el tramo que corresponde', async () => {
    await tap('Empezar')
    await act(async () => { vi.setSystemTime(Date.now() + 65_000); vi.advanceTimersByTime(100) })
    expect(phase()).toBe('Trabajo')
    expect($('.hhr-timer h2').textContent).toBe('Plancha')
    expect(sound.say).toHaveBeenCalledTimes(2)
  })
  it('se puede callar la voz y dejar los sonidos, y queda recordado', async () => {
    await tap('Voz')
    await tap('Empezar')
    await wait(10)
    expect(sound.say).not.toHaveBeenCalled()
    expect(sound.tone).toHaveBeenLastCalledWith('work')
    expect(JSON.parse(localStorage.getItem('hhr-timer-prefs')!)).toEqual({ voice: false, sound: true })
  })
  it('pregunta antes de cortar un circuito empezado', async () => {
    await tap('Empezar')
    await wait(3)
    await tap('Cerrar el contador')
    expect(onClose).not.toHaveBeenCalled()
    expect($('.hhr-timer-ask').textContent).toContain('¿Cortar el circuito?')
    await tap('Cortar')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
