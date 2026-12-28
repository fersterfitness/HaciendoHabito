import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Rotate3d } from 'lucide-react'
import { exercise3DPoster, type Exercise3D } from '@/lib/exercise3d/catalog'
import { preloadExercise3D } from '@/lib/exercise3d/sharedPlayer'
import type { Athlete } from '@/lib/routine/exerciseArtwork'
import { HhrButton } from '@/pages/public/HhrButton'
import { Exercise3DDialog } from './Exercise3DDialog'

/** Acceso al 3D dentro del ejercicio abierto (`overlay`: botón chico sobre la imagen grande). Mientras el alumno lo mira, el modelo ya se va preparando. */
export function Exercise3DEntry({ exercise, name, athlete, overlay = false }: { exercise: Exercise3D; name: string; athlete: Athlete | null; overlay?: boolean }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const sex = athlete ?? 'male'

  useEffect(() => {
    // Después de la animación con la que se abre el ejercicio, para no trabarla.
    const t = setTimeout(() => preloadExercise3D(exercise, sex), 350)
    return () => clearTimeout(t)
  }, [exercise, sex])

  return (
    <>
      {overlay ? (
        <HhrButton className="hhr-3d-entry is-overlay" aria-label="Ver en 3D: técnica y errores comunes" onClick={() => setOpen(true)}>
          <Rotate3d size={18} strokeWidth={2} aria-hidden /> Ver en 3D
        </HhrButton>
      ) : (
        <HhrButton className="hhr-3d-entry" onClick={() => setOpen(true)}>
          <img src={exercise3DPoster(exercise, sex)} alt="" width={56} height={56} />
          <span>
            <b>Ver en 3D</b>
            <small>Técnica y errores comunes</small>
          </span>
          <ChevronRight size={18} strokeWidth={2.4} aria-hidden />
        </HhrButton>
      )}
      {open ? <Exercise3DDialog exercise={exercise} name={name} athlete={athlete} onClose={close} /> : null}
    </>
  )
}
