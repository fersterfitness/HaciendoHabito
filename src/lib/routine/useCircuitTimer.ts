import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { stepAt, stepSpeech, stepsSeconds, timerSteps, type CircuitTimer } from './circuitTimer'
import { createTimerSound, type TimerSound } from './timerSound'
import { buzz, keepScreenOn } from './useRest'

export interface TimerPrefs {
  voice: boolean
  sound: boolean
}
const PREFS_KEY = 'hhr-timer-prefs'

function loadPrefs(): TimerPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<TimerPrefs>
    return { voice: p.voice !== false, sound: p.sound !== false }
  } catch {
    return { voice: true, sound: true }
  }
}

/**
 * Corre el contador del circuito. El tramo sale siempre del reloj: si el celular duerme la página,
 * al volver está donde corresponde en vez de atrasado.
 */
export function useCircuitTimer(timer: CircuitTimer, names: string[]) {
  const steps = useMemo(() => timerSteps(timer, names.length), [timer, names.length])
  const total = stepsSeconds(steps)
  /** Segundos ya corridos y, si está andando, desde cuándo (ms). */
  const [clock, setClock] = useState<{ base: number; since: number | null }>({ base: 0, since: null })
  const [now, setNow] = useState(() => Date.now())
  const [prefs, setPrefs] = useState(loadPrefs)
  const sound = useRef<TimerSound | null>(null)
  sound.current ??= createTimerSound()

  const running = clock.since != null
  const elapsed = Math.min(total, clock.base + (clock.since == null ? 0 : Math.max(0, now - clock.since) / 1000))
  const at = stepAt(steps, elapsed)
  const finished = at == null
  const started = running || clock.base > 0

  useEffect(() => {
    if (!running || finished) return
    const t = setInterval(() => setNow(Date.now()), 100)
    const letScreenOff = keepScreenOn()
    return () => {
      clearInterval(t)
      letScreenOff()
    }
  }, [running, finished])

  useEffect(() => {
    const s = sound.current
    return () => s?.close()
  }, [])

  // Avisos: al cambiar de tramo, en los últimos 3 segundos y al terminar. Cada uno una sola vez.
  const index = at?.index ?? null
  const secs = at ? Math.ceil(at.left) : 0
  const said = useRef<{ index: number | null; secs: number }>({ index: -1, secs: 0 })
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  useEffect(() => {
    if (!running) return
    const s = sound.current!
    const { voice, sound: beeps } = prefsRef.current
    const step = index == null ? null : steps[index]!
    if (said.current.index !== index) {
      if (beeps) s.tone(step == null ? 'done' : step.phase === 'work' ? 'work' : 'rest')
      if (voice) s.say(step == null ? '¡Terminaste el circuito! Muy bien.' : stepSpeech(step, names))
      buzz(step == null ? [90, 60, 90, 60, 90] : step.phase === 'work' ? 200 : [90, 60, 90])
    } else if (said.current.secs !== secs && secs <= 3 && secs > 0 && beeps) {
      s.tone('tick')
    }
    said.current = { index, secs }
  }, [running, index, secs, steps, names])

  const jump = useCallback((base: number) => {
    const t = Date.now()
    setNow(t)
    setClock((c) => ({ base, since: c.since == null ? null : t }))
  }, [])

  return {
    steps,
    total,
    elapsed,
    index,
    left: at?.left ?? 0,
    running: running && !finished,
    started,
    finished,
    prefs,
    /** Empieza o sigue. Va dentro del toque para que el celular habilite el sonido. */
    play() {
      sound.current!.unlock()
      const t = Date.now()
      setNow(t)
      setClock({ base: elapsed, since: t })
    },
    pause() {
      sound.current!.hush()
      setClock({ base: elapsed, since: null })
    },
    next() {
      if (at) jump(steps[at.index]!.start + steps[at.index]!.seconds)
    },
    /** Al comienzo de este tramo o, si recién arranca, al anterior. */
    back() {
      const i = at ? at.index : steps.length
      const s = steps[i]
      const again = s && elapsed - s.start > 2
      if (again) said.current = { index: -1, secs: 0 }
      jump((again ? s : (steps[i - 1] ?? steps[0]))?.start ?? 0)
    },
    togglePref(key: keyof TimerPrefs) {
      const next = { ...prefs, [key]: !prefs[key] }
      if (!next.voice) sound.current!.hush()
      setPrefs(next)
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      } catch {
        // Sin guardar (modo privado): vale para esta vez.
      }
    },
  }
}
