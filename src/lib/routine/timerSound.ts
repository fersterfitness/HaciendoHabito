/** Voz y sonidos del contador. Lo que el celular no tenga se saltea: el contador sigue igual. */

export type TimerTone = 'tick' | 'work' | 'rest' | 'done'

/** Por tono: frecuencia, cuándo empieza y cuánto dura (segundos). */
const TONES: Record<TimerTone, [number, number, number][]> = {
  tick: [[880, 0, 0.12]],
  work: [[1320, 0, 0.45]],
  rest: [[660, 0, 0.18], [520, 0.22, 0.3]],
  done: [[880, 0, 0.16], [1100, 0.2, 0.16], [1320, 0.4, 0.5]],
}

function spanishVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => /^es\b/i.test(v.lang))
  for (const lang of [/^es[-_]AR/i, /^es[-_](419|MX|US|UY|CL|CO)/i]) {
    const v = voices.find((x) => lang.test(x.lang))
    if (v) return v
  }
  return voices[0] ?? null
}

export function createTimerSound() {
  let ctx: AudioContext | null = null
  return {
    /** Tiene que llamarse dentro de un toque: el iPhone no deja sonar nada antes. */
    unlock() {
      try {
        ctx ??= new AudioContext()
        void ctx.resume().catch(() => {})
      } catch {
        ctx = null
      }
    },
    tone(kind: TimerTone) {
      if (!ctx) return
      // Tras una llamada o al bloquear la pantalla queda suspendido.
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
      for (const [freq, at, dur] of TONES[kind]) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const t = ctx.currentTime + at
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.5, t + 0.01)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        osc.connect(gain).connect(ctx.destination)
        osc.start(t)
        osc.stop(t + dur + 0.02)
      }
    },
    say(text: string) {
      if (!('speechSynthesis' in window)) return
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      const voice = spanishVoice()
      u.lang = voice?.lang ?? 'es-AR'
      if (voice) u.voice = voice
      u.rate = 1.05
      window.speechSynthesis.speak(u)
    },
    hush() {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    },
    close() {
      this.hush()
      void ctx?.close().catch(() => {})
      ctx = null
    },
  }
}

export type TimerSound = ReturnType<typeof createTimerSound>
