import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRest } from './useRest'

describe('descanso', () => {
  let root: Root
  let api: ReturnType<typeof useRest>
  const vibrate = vi.fn()
  const release = vi.fn(async () => {})
  const request = vi.fn(async () => ({ release }))
  function Probe() {
    api = useRest()
    return null
  }

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    vi.useFakeTimers()
    vi.clearAllMocks()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    root = createRoot(document.createElement('div'))
    await act(async () => root.render(<Probe />))
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'vibrate')
    Reflect.deleteProperty(navigator, 'wakeLock')
  })

  it('al terminar vibra una sola vez y se va', async () => {
    await act(async () => api.start('ex', 60))
    await act(async () => vi.advanceTimersByTime(59_000))
    expect(api.rest?.exerciseId).toBe('ex')
    expect(vibrate).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTime(1_000))
    expect(api.rest).toBeNull()
    await act(async () => vi.advanceTimersByTime(60_000))
    expect(vibrate).toHaveBeenCalledTimes(1)
  })

  it('otra serie lo vuelve a empezar y saltearlo no vibra', async () => {
    await act(async () => api.start('ex', 60))
    await act(async () => vi.advanceTimersByTime(50_000))
    await act(async () => api.start('ex2', 60))
    await act(async () => vi.advanceTimersByTime(50_000))
    expect(api.rest?.exerciseId).toBe('ex2')
    await act(async () => api.stop())
    await act(async () => vi.advanceTimersByTime(60_000))
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('mantiene la pantalla encendida solo mientras corre', async () => {
    expect(request).not.toHaveBeenCalled()
    await act(async () => api.start('ex', 60))
    expect(request).toHaveBeenCalledWith('screen')
    expect(release).not.toHaveBeenCalled()
    // Volvió a la página después de mirar otra app.
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(request).toHaveBeenCalledTimes(2)
    await act(async () => api.stop())
    expect(release).toHaveBeenCalled()
  })

  it('sin descanso indicado no arranca, y si el celular niega la pantalla se cuenta igual', async () => {
    await act(async () => api.start('ex', 0))
    expect(api.rest).toBeNull()
    request.mockRejectedValueOnce(new Error('batería baja'))
    await act(async () => api.start('ex', 30))
    expect(api.rest?.total).toBe(30)
  })
})
