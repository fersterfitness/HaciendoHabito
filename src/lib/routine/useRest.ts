import { useCallback, useEffect, useState } from 'react'

export interface Rest {
  /** Ejercicio en el que arrancó. */
  exerciseId: string
  /** Momento en que termina (ms). */
  until: number
  /** Duración total, en segundos. */
  total: number
}

export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Sin vibración (iPhone, compu): no pasa nada.
  }
}

/** Mantiene la pantalla encendida; el navegador la suelta al salir de la página, por eso se vuelve a pedir al entrar. */
export function keepScreenOn(): () => void {
  let alive = true
  let lock: WakeLockSentinel | null = null
  const hold = () => {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
    navigator.wakeLock
      .request('screen')
      .then((l) => {
        if (alive) lock = l
        else void l.release()
      })
      // Con batería baja el celular puede negarlo: el descanso se cuenta igual.
      .catch(() => {})
  }
  hold()
  document.addEventListener('visibilitychange', hold)
  return () => {
    alive = false
    document.removeEventListener('visibilitychange', hold)
    void lock?.release().catch(() => {})
  }
}

/**
 * El descanso es uno solo para toda la página: sigue corriendo al pasar de ejercicio o volver a la lista.
 * Al llegar a cero vibra una vez y se va.
 */
export function useRest() {
  const [rest, setRest] = useState<Rest | null>(null)

  useEffect(() => {
    if (!rest) return
    const letScreenOff = keepScreenOn()
    const t = setTimeout(() => {
      buzz([90, 60, 90])
      setRest(null)
    }, Math.max(0, rest.until - Date.now()))
    return () => {
      clearTimeout(t)
      letScreenOff()
    }
  }, [rest])

  const start = useCallback((exerciseId: string, seconds: number) => {
    if (seconds > 0) setRest({ exerciseId, until: Date.now() + seconds * 1000, total: seconds })
  }, [])
  const stop = useCallback(() => setRest(null), [])
  return { rest, start, stop }
}
