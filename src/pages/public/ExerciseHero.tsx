import type { ReactNode } from 'react'
import { exercise3DPoster, type Exercise3D } from '@/lib/exercise3d/catalog'
import type { Athlete, movementArtwork } from '@/lib/routine/exerciseArtwork'

/** Los ejercicios acostados dejan mucho aire arriba y abajo en su captura: se agrandan más que los de pie. */
const POSTER_ZOOM: Record<string, number> = { 'barbell-bench-press': 1.4, 'barbell-hip-thrust': 1.6, 'push-up': 1.55 }

/**
 * Imagen grande del ejercicio abierto; las series suben por encima en una hoja redondeada. Primero la foto que
 * cargó el entrenador, después el modelo 3D y por último la foto genérica. Sin ninguna, el ejercicio va sin imagen.
 */
export function ExerciseHero({ photo, model, artwork, athlete, children }: {
  photo: string | null | undefined
  model: Exercise3D | null | undefined
  artwork: ReturnType<typeof movementArtwork>
  athlete: Athlete | null
  children?: ReactNode
}) {
  if (!photo && !model && !artwork) return null
  return (
    <div className={`hhr-exhero${!photo && !model ? ' is-light' : ''}`}>
      {photo ? (
        <>
          <img className="hhr-exhero-back" src={photo} alt="" aria-hidden />
          <img src={photo} alt="" />
        </>
      ) : model ? (
        <img src={exercise3DPoster(model, athlete ?? 'male')} alt="" style={{ transform: `scale(${POSTER_ZOOM[model.id] ?? 1.08})` }} />
      ) : artwork ? (
        <span className="hhr-exhero-art" style={{ backgroundImage: `url("${artwork.url}")`, backgroundPosition: artwork.position }} />
      ) : null}
      {children}
    </div>
  )
}
