import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pause, Play, X } from 'lucide-react'
import { useDialogLayer } from '@/lib/dialogLayer'
import { EXERCISE_3D_DATA_URL, exercise3DPoster, type Exercise3D, type Mistake3D } from '@/lib/exercise3d/catalog'
import { holdExercise3D, prepareExercise3D, releaseExercise3D } from '@/lib/exercise3d/sharedPlayer'
import type { Athlete } from '@/lib/routine/exerciseArtwork'
import { HhrButton } from '@/pages/public/HhrButton'
import type { ExercisePlayer } from '@/vendor/talktofit-player'
import { useSheetDrag } from './useSheetDrag'
import './exercise-3d.css'

const CLOSE_MS = 260
/** Los que más trabajan: la lista completa distrae y los últimos casi no se notan en el cuerpo. */
const MAIN_MUSCLES = 3

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** El ejercicio en 3D, en un panel que sube desde abajo: se gira con el dedo y compara la técnica con los errores comunes. */
export function Exercise3DDialog({
  exercise,
  name,
  athlete,
  onClose,
}: {
  exercise: Exercise3D
  name: string
  athlete: Athlete | null
  onClose: () => void
}) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<ExercisePlayer | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [sex, setSex] = useState<Athlete>(athlete ?? 'male')
  const [tab, setTab] = useState<'muscles' | 'mistakes'>('muscles')
  const [playing, setPlaying] = useState(true)
  const [slow, setSlow] = useState(false)
  const [muscle, setMuscle] = useState(0)
  const [mistake, setMistake] = useState<Mistake3D | null>(null)
  const [wrong, setWrong] = useState(true)
  const [closing, setClosing] = useState(false)

  const close = useCallback(() => {
    // El arrastre deja el panel a mitad de camino: desde ahí sigue bajando.
    if (sheetRef.current) sheetRef.current.style.transform = ''
    setClosing(true)
  }, [])
  useDialogLayer(true, close, sheetRef)
  const drag = useSheetDrag(sheetRef, close)

  useEffect(() => {
    if (!closing) return
    const t = setTimeout(onClose, reducedMotion() ? 0 : CLOSE_MS)
    return () => clearTimeout(t)
  }, [closing, onClose])

  useEffect(() => {
    let alive = true
    const show = async () => {
      setStatus('loading')
      const player = await prepareExercise3D(exercise, sex)
      if (!alive || !hostRef.current) return
      hostRef.current.replaceChildren(player.canvas)
      // Dos cuadros: uno para que tome el tamaño del panel y otro ya dibujado. Recién ahí reemplaza a la imagen.
      await frame()
      await frame()
      if (!alive) return
      playerRef.current = player
      const still = reducedMotion()
      if (!still) player.play()
      setPlaying(!still)
      setSlow(false)
      setMuscle(0)
      setMistake(null)
      setStatus('ready')
    }
    holdExercise3D()
    show().catch((err: unknown) => {
      if (!alive) return
      console.error('Ejercicio 3D', err)
      setStatus('error')
    })
    return () => {
      alive = false
      playerRef.current = null
      releaseExercise3D(exercise, sex)
    }
  }, [exercise, sex, attempt])

  function pickMuscle(next: number) {
    playerRef.current?.compare(null)
    playerRef.current?.select(next)
    setMistake(null)
    setMuscle(next)
  }

  function showMistake(next: Mistake3D | null, asWrong = true) {
    playerRef.current?.select(0)
    playerRef.current?.compare(next, asWrong)
    if (next && !playing) togglePlay()
    setMuscle(0)
    setMistake(next)
    setWrong(asWrong)
  }

  function openTab(next: 'muscles' | 'mistakes') {
    if (next === tab) return
    pickMuscle(0)
    setTab(next)
  }

  function togglePlay() {
    if (playing) playerRef.current?.pause()
    else playerRef.current?.play()
    setPlaying(!playing)
  }

  function toggleSlow() {
    if (playerRef.current) playerRef.current.speed = slow ? 1 : 0.5
    setSlow(!slow)
  }

  const ready = status === 'ready'
  return createPortal(
    <div className={`hhr hhr-3d${closing ? ' is-closing' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="hhr-3d-sheet" role="dialog" aria-modal="true" aria-label={`${name} en 3D`} tabIndex={-1} ref={sheetRef}>
        <header className="hhr-3d-head" {...drag}>
          <span className="hhr-3d-grabber" aria-hidden />
          <h2>{name}</h2>
          <HhrButton className="hhr-3d-glass" onClick={close} aria-label="Cerrar">
            <X size={18} strokeWidth={2.6} aria-hidden />
          </HhrButton>
        </header>

        <div className={`hhr-3d-stage${ready ? ' is-ready' : ''}`} aria-busy={status === 'loading'}>
          <img key={sex} className="hhr-3d-poster" src={exercise3DPoster(exercise, sex)} alt="" draggable={false} />
          <div className="hhr-3d-host" ref={hostRef} role="img" aria-label={`Modelo 3D de ${name}. Se gira arrastrando.`} />
          {status === 'loading' ? <span className="hhr-3d-loading" role="status"><span className="sr-only">Preparando el modelo 3D</span></span> : null}
          {status === 'error' ? (
            <div className="hhr-3d-error" role="alert">
              No se pudo cargar el 3D
              <HhrButton onClick={() => setAttempt((n) => n + 1)}>Reintentar</HhrButton>
            </div>
          ) : null}
          {mistake ? (
            <div className="hhr-3d-seg hhr-3d-compare" role="group" aria-label="Comparar la técnica" data-at={wrong ? 0 : 1}>
              <HhrButton aria-pressed={wrong} onClick={() => showMistake(mistake, true)}>Error</HhrButton>
              <HhrButton aria-pressed={!wrong} onClick={() => showMistake(mistake, false)}>Correcto</HhrButton>
            </div>
          ) : null}
          {ready ? (
            <div className="hhr-3d-tools">
              <HhrButton className="hhr-3d-glass" onClick={toggleSlow} aria-pressed={slow} aria-label="Cámara lenta">½×</HhrButton>
              <HhrButton className="hhr-3d-glass" onClick={togglePlay} aria-label={playing ? 'Pausar' : 'Reproducir'}>
                {playing ? <Pause size={17} fill="currentColor" strokeWidth={0} aria-hidden /> : <Play size={17} fill="currentColor" strokeWidth={0} aria-hidden />}
              </HhrButton>
            </div>
          ) : null}
          {/* Solo si el alumno no tiene el sexo cargado. */}
          {ready && !athlete ? (
            <HhrButton className="hhr-3d-glass hhr-3d-sex" onClick={() => setSex(sex === 'male' ? 'female' : 'male')}>
              {sex === 'male' ? 'Ver mujer' : 'Ver hombre'}
            </HhrButton>
          ) : null}
        </div>

        <div className="hhr-3d-body">
          <div className="hhr-3d-seg" role="group" aria-label="Qué ver" data-at={tab === 'muscles' ? 0 : 1}>
            <HhrButton aria-pressed={tab === 'muscles'} onClick={() => openTab('muscles')}>Músculos</HhrButton>
            <HhrButton aria-pressed={tab === 'mistakes'} onClick={() => openTab('mistakes')}>Errores comunes</HhrButton>
          </div>
          <ul className="hhr-3d-list" key={tab}>
            {tab === 'muscles'
              ? exercise.muscles.slice(0, MAIN_MUSCLES).map((m, i) => (
                  <li key={m.name}>
                    <HhrButton disabled={!ready} aria-pressed={muscle === i + 1} onClick={() => pickMuscle(muscle === i + 1 ? 0 : i + 1)}>
                      <span>{m.name}</span>
                      <span className="hhr-3d-bar" aria-hidden><i style={{ width: `${m.share * 100}%` }} /></span>
                    </HhrButton>
                  </li>
                ))
              : exercise.mistakes.map((m) => (
                  <li key={m.id}>
                    <HhrButton disabled={!ready} aria-pressed={mistake?.id === m.id} onClick={() => showMistake(mistake?.id === m.id ? null : m)}>
                      <span>{m.label}</span>
                      <Check className="hhr-3d-tick" size={18} strokeWidth={2.8} aria-hidden />
                    </HhrButton>
                  </li>
                ))}
          </ul>
          <p className="hhr-3d-credit">
            Modelos de{' '}
            <a href={`${EXERCISE_3D_DATA_URL}/LICENSE.txt`} target="_blank" rel="noopener noreferrer">TalktoFit</a> y{' '}
            <a href={`${EXERCISE_3D_DATA_URL}/gym3d-LICENSE.txt`} target="_blank" rel="noopener noreferrer">gym3d</a>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
