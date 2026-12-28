import type { ExercisePlayer } from '@/vendor/talktofit-player'
import type { Athlete } from '@/lib/routine/exerciseArtwork'
import { EXERCISE_3D_DATA_URL, type Exercise3D } from './catalog'

/**
 * Un solo player para toda la página. Crear uno por ejercicio obligaba a bajar y procesar cada vez el cuerpo,
 * la piel y los shaders; reutilizándolo, del segundo ejercicio en adelante solo falta su clip y su equipo.
 * Además deja preparar el modelo antes de que el alumno lo pida.
 */

const ACCENT = '#FF5A0A'
/** Con el visor cerrado, cuánto se guarda antes de liberar la memoria de la placa de video. */
const IDLE_MS = 120_000

let player: Promise<ExercisePlayer> | null = null
let current: { key: string; ready: Promise<ExercisePlayer> } | null = null
let idle: ReturnType<typeof setTimeout> | undefined
let inUse = false

function getPlayer(): Promise<ExercisePlayer> {
  if (!player) {
    const created = import('@/vendor/talktofit-player').then(
      ({ ExercisePlayer }) => new ExercisePlayer(document.createElement('canvas'), { data: EXERCISE_3D_DATA_URL, accent: ACCENT }),
    )
    // Si falló la descarga (o no hay WebGL), el próximo intento empieza de cero.
    created.catch(() => {
      if (player === created) player = null
    })
    player = created
  }
  return player
}

function scheduleDispose() {
  clearTimeout(idle)
  idle = setTimeout(() => {
    if (inUse) return
    const old = player
    player = null
    current = null
    void old?.then((p) => p.dispose()).catch(() => {})
  }, IDLE_MS)
}

/** Deja el ejercicio cargado, en pausa y en el primer cuadro. Si ya está (o está en camino), lo reutiliza. */
export function prepareExercise3D(exercise: Exercise3D, sex: Athlete): Promise<ExercisePlayer> {
  const key = `${exercise.id}-${sex}`
  if (current?.key === key) return current.ready
  const ready = getPlayer().then(async (p) => {
    p.pause()
    p.speed = 1
    const loaded = await p.load(exercise.id, sex, exercise.muscles.map((m) => m.share))
    if (!loaded) throw new DOMException('Se pidió otro ejercicio', 'AbortError')
    return p
  })
  const entry = { key, ready }
  current = entry
  ready.catch(() => {
    if (current === entry) current = null
  })
  scheduleDispose()
  return ready
}

/** El navegador pide ahorrar datos o la conexión es lenta (Android; el iPhone no lo informa). */
export function savesData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !!c?.saveData || /2g|3g/.test(c?.effectiveType ?? '')
}

/** Adelanta la carga sin molestar: si falla, el visor lo vuelve a intentar al abrirse. */
export function preloadExercise3D(exercise: Exercise3D, sex: Athlete): void {
  if (inUse || savesData()) return
  prepareExercise3D(exercise, sex).catch(() => {})
}

export function holdExercise3D(): void {
  inUse = true
  clearTimeout(idle)
}

/** Al cerrar: suelta el canvas y deja el mismo ejercicio listo desde el principio, por si lo vuelve a abrir. */
export function releaseExercise3D(exercise: Exercise3D, sex: Athlete): void {
  inUse = false
  const last = current
  current = null
  if (!last) return scheduleDispose()
  last.ready
    .then((p) => {
      p.pause()
      p.canvas.remove()
      if (!inUse && !current) return prepareExercise3D(exercise, sex)
    })
    .catch(() => {})
}
