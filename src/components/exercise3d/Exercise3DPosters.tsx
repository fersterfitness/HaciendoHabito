import { useEffect } from 'react'
import { exercise3DPoster, findExercise3D } from '@/lib/exercise3d/catalog'
import { savesData } from '@/lib/exercise3d/sharedPlayer'
import type { Athlete } from '@/lib/routine/exerciseArtwork'

/**
 * Deja en el navegador las imágenes de los ejercicios de toda la semana (unos 18 KB cada una), así al cambiar
 * de día las miniaturas ya están. Espera un momento para no competir con lo que se ve primero.
 */
export function Exercise3DPosters({ names, athlete }: { names: (string | null)[]; athlete: Athlete | null }) {
  const urls = [...new Set(names.flatMap((n) => findExercise3D(n) ?? []))].map((e) => exercise3DPoster(e, athlete ?? 'male')).join(' ')
  useEffect(() => {
    if (!urls || savesData()) return
    const t = setTimeout(() => {
      for (const url of urls.split(' ')) new Image().src = url
    }, 1200)
    return () => clearTimeout(t)
  }, [urls])
  return null
}
