import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, MessageSquareText, X } from 'lucide-react'
import { clockLabel } from '@/lib/routine/previousSets'
import { circuitSeconds, circuitTimerText, PREPARE_SECONDS, type CircuitTimer, type TimerPhase } from '@/lib/routine/circuitTimer'
import { useCircuitTimer } from '@/lib/routine/useCircuitTimer'
import { HhrButton } from './HhrButton'

export interface CircuitRun {
  timer: CircuitTimer
  exercises: { id: string; name: string; reps: string }[]
}

const PHASE_LABEL: Record<TimerPhase, string> = {
  prepare: 'Preparate',
  work: 'Trabajo',
  rest: 'Descanso',
  roundRest: 'Descanso entre vueltas',
  blockRest: 'Macropausa',
}

/** Contador del circuito a pantalla completa: qué toca, cuánto falta y qué sigue. No anota nada en la rutina. */
export function CircuitTimerScreen({ run, onClose }: { run: CircuitRun; onClose: () => void }) {
  const { timer, exercises } = run
  const [names] = useState(() => exercises.map((e) => e.name))
  const t = useCircuitTimer(timer, names)
  const [asking, setAsking] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal?.()
  }, [])

  const step = t.index == null ? null : t.steps[t.index]!
  const phase = step?.phase ?? null
  const working = phase === 'work'
  const current = step?.exercise ?? null
  const blocks = timer.blocks ?? 1

  function leave() {
    if (!t.started || t.finished) return onClose()
    if (t.running) t.pause()
    setAsking(true)
  }

  const title = t.finished ? '¡Circuito terminado!' : phase === 'blockRest' && current == null ? 'Último descanso' : current == null ? '' : names[current]
  return createPortal(
    <dialog
      ref={ref}
      className={`hhr hhr-timer${working ? ' is-work' : ''}${t.finished ? ' is-done' : ''}`}
      aria-label="Contador del circuito"
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
    >
      <header className="hhr-timer-top">
        <HhrButton className="hhr-timer-icon" aria-label="Cerrar el contador" onClick={leave}>
          <X size={22} strokeWidth={2} aria-hidden />
        </HhrButton>
        <span className="hhr-timer-round">
          {step
            ? `Vuelta ${step.round} de ${timer.rounds}${blocks > 1 ? ` · Bloque ${step.block} de ${blocks}` : ''}`
            : 'Listo'}
        </span>
        <span className="hhr-timer-prefs">
          <HhrButton className="hhr-timer-icon" aria-label="Voz" aria-pressed={t.prefs.voice} onClick={() => t.togglePref('voice')}>
            <MessageSquareText size={20} strokeWidth={1.9} aria-hidden />
          </HhrButton>
          <HhrButton className="hhr-timer-icon" aria-label="Sonidos" aria-pressed={t.prefs.sound} onClick={() => t.togglePref('sound')}>
            {t.prefs.sound ? <Volume2 size={20} strokeWidth={1.9} aria-hidden /> : <VolumeX size={20} strokeWidth={1.9} aria-hidden />}
          </HhrButton>
        </span>
      </header>

      <div className="hhr-timer-main">
        <span className="hhr-timer-phase">{phase ? PHASE_LABEL[phase] : 'Muy bien'}</span>
        {t.finished ? (
          <span className="hhr-timer-check" aria-hidden><Check size={72} strokeWidth={2.4} /></span>
        ) : (
          <b className="hhr-timer-clock" role="timer" aria-live="off">{clockLabel(Math.ceil(t.left))}</b>
        )}
        <h2>
          {!t.finished && phase !== 'work' && current != null ? <small>{phase === 'prepare' ? 'Empezás con' : 'Sigue'}</small> : null}
          {title}
        </h2>
        {t.finished ? (
          <p>Acordate de marcar las series que hiciste en cada ejercicio.</p>
        ) : !t.started ? (
          <p>{circuitTimerText(timer)}. Subí el volumen y sacá el modo silencio para escuchar los avisos.</p>
        ) : null}
      </div>

      <ol className="hhr-timer-list" aria-label="Ejercicios del circuito">
        {exercises.map((e, i) => (
          <li key={e.id} className={i === current && !t.finished ? (working ? 'is-now' : 'is-next') : undefined} aria-current={i === current && working ? 'step' : undefined}>
            <span>{e.name}</span>
            {e.reps ? <small>{e.reps}</small> : null}
          </li>
        ))}
      </ol>

      <footer className="hhr-timer-foot">
        <span className="hhr-timer-bar" aria-hidden><i style={{ transform: `scaleX(${t.total ? t.elapsed / t.total : 0})` }} /></span>
        <span className="hhr-timer-left">{t.finished ? 'Completo' : t.started ? `Faltan ${clockLabel(Math.ceil(t.total - t.elapsed))} en total` : `Dura ${clockLabel(circuitSeconds(timer, exercises.length))}, más ${PREPARE_SECONDS} segundos para prepararte`}</span>
        {asking ? (
          <div className="hhr-timer-ask" role="group" aria-label="¿Cortar el circuito?">
            <p>¿Cortar el circuito? El contador vuelve a cero.</p>
            <HhrButton className="hhr-timer-go" onClick={() => { setAsking(false); t.play() }}>Seguir</HhrButton>
            <HhrButton className="hhr-timer-quit" onClick={onClose}>Cortar</HhrButton>
          </div>
        ) : t.finished ? (
          <HhrButton className="hhr-timer-go" onClick={onClose}>Volver a la rutina</HhrButton>
        ) : !t.started ? (
          <HhrButton className="hhr-timer-go" onClick={t.play}><Play size={20} fill="currentColor" aria-hidden /> Empezar</HhrButton>
        ) : (
          <div className="hhr-timer-controls">
            <HhrButton aria-label="Volver atrás" onClick={t.back}><SkipBack size={24} fill="currentColor" aria-hidden /></HhrButton>
            <HhrButton className="is-main" aria-label={t.running ? 'Pausar' : 'Seguir'} onClick={t.running ? t.pause : t.play}>
              {t.running ? <Pause size={30} fill="currentColor" aria-hidden /> : <Play size={30} fill="currentColor" aria-hidden />}
            </HhrButton>
            <HhrButton aria-label="Saltar al siguiente" onClick={t.next}><SkipForward size={24} fill="currentColor" aria-hidden /></HhrButton>
          </div>
        )}
      </footer>
    </dialog>,
    document.body,
  )
}
