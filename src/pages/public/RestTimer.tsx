import { useEffect, useState } from 'react'
import { clockLabel } from '@/lib/routine/previousSets'
import type { Rest } from '@/lib/routine/useRest'
import { HhrButton } from './HhrButton'

/** Cuenta regresiva del descanso. Solo la muestra: quien la termina es `useRest`. */
export function RestTimer({ rest, onSkip, floating }: { rest: Rest; onSkip: () => void; floating?: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  // Al volver a arrancar, `now` puede haber quedado hasta 250 ms atrás.
  const left = Math.min(rest.total, Math.max(0, (rest.until - now) / 1000))
  return (
    <div className={floating ? 'hhr-rest is-floating' : 'hhr-rest'} role="timer" aria-label={`Descanso: quedan ${clockLabel(left)}`}>
      <span>Descanso</span>
      <b>{clockLabel(Math.ceil(left))}</b>
      <HhrButton onClick={onSkip}>Saltar</HhrButton>
      <i style={{ width: `${rest.total ? (left / rest.total) * 100 : 0}%` }} aria-hidden />
    </div>
  )
}
