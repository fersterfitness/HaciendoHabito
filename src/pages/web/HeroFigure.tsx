import { useEffect, useRef, useState } from 'react'
import { EXERCISES_3D, exercise3DPoster } from '@/lib/exercise3d/catalog'
import { holdExercise3D, prepareExercise3D, releaseExercise3D, savesData } from '@/lib/exercise3d/sharedPlayer'

const SQUAT = EXERCISES_3D.find((e) => e.id === 'barbell-squat')!

/** La figura de la portada: primero la imagen y, si el equipo lo permite, el modelo 3D en movimiento (se gira con el dedo). */
export function HeroFigure() {
  const host = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (savesData() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let alive = true
    holdExercise3D()
    prepareExercise3D(SQUAT, 'male')
      .then((player) => {
        if (!alive || !host.current) return
        host.current.replaceChildren(player.canvas)
        player.play()
        // Dos cuadros para que tome el tamaño y dibuje; recién ahí reemplaza a la imagen.
        requestAnimationFrame(() => requestAnimationFrame(() => alive && setReady(true)))
      })
      .catch(() => {
        /* sin WebGL o sin conexión: queda la imagen */
      })
    return () => {
      alive = false
      releaseExercise3D(SQUAT, 'male')
    }
  }, [])

  return (
    <div className="hhw-figure">
      <span className="hhw-plate" aria-hidden />
      <img src={exercise3DPoster(SQUAT, 'male')} alt="Figura haciendo una sentadilla con barra" width={640} height={640} hidden={ready} />
      <div ref={host} className="hhw-figure-3d" data-ready={ready} aria-hidden />
    </div>
  )
}
