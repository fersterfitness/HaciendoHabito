import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EXERCISES_3D } from './catalog'

const calls = vi.hoisted(() => ({ created: 0, load: vi.fn<(id: string, sex: string) => Promise<boolean>>() }))
vi.mock('@/vendor/talktofit-player', () => ({
  ExercisePlayer: class {
    speed = 1
    load = calls.load
    pause = vi.fn()
    dispose = vi.fn()
    constructor(readonly canvas: HTMLCanvasElement) {
      calls.created++
    }
  },
}))

const [bench, squat] = EXERCISES_3D

describe('player 3D compartido', () => {
  let shared: typeof import('./sharedPlayer')
  beforeEach(async () => {
    vi.resetModules()
    calls.created = 0
    calls.load.mockReset().mockResolvedValue(true)
    shared = await import('./sharedPlayer')
  })

  it('lo que se adelantó se usa al abrir, sin cargar de nuevo', async () => {
    shared.preloadExercise3D(bench, 'male')
    await shared.prepareExercise3D(bench, 'male')
    expect(calls.load).toHaveBeenCalledTimes(1)
  })

  it('reutiliza el mismo player entre ejercicios', async () => {
    const first = await shared.prepareExercise3D(bench, 'male')
    expect(await shared.prepareExercise3D(squat, 'male')).toBe(first)
    expect(calls.created).toBe(1)
    expect(calls.load).toHaveBeenCalledTimes(2)
  })

  it('después de una falla se puede reintentar', async () => {
    calls.load.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(shared.prepareExercise3D(bench, 'male')).rejects.toThrow('Failed to fetch')
    await expect(shared.prepareExercise3D(bench, 'male')).resolves.toBeTruthy()
  })

  it('con el visor abierto no se adelanta otro ejercicio', async () => {
    shared.holdExercise3D()
    await shared.prepareExercise3D(bench, 'male')
    shared.preloadExercise3D(squat, 'male')
    expect(calls.load).toHaveBeenCalledTimes(1)
  })

  it('al cerrar saca el canvas y deja el ejercicio listo desde el principio', async () => {
    shared.holdExercise3D()
    const player = await shared.prepareExercise3D(bench, 'male')
    document.body.append(player.canvas)
    shared.releaseExercise3D(bench, 'male')
    await vi.waitFor(() => expect(calls.load).toHaveBeenCalledTimes(2))
    expect(player.canvas.isConnected).toBe(false)
  })

  it('respeta el ahorro de datos', () => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
    shared.preloadExercise3D(bench, 'male')
    Reflect.deleteProperty(navigator, 'connection')
    expect(calls.created).toBe(0)
    expect(calls.load).not.toHaveBeenCalled()
  })
})
