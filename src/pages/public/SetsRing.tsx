import { Check } from 'lucide-react'

/** Circulito de avance de un ejercicio: series hechas sobre el total, y una tilde al completarlo. */
export function SetsRing({ done, total }: { done: number; total: number }) {
  const r = 19
  const c = 2 * Math.PI * r
  const complete = done >= total
  return (
    <span className={complete ? 'hhr-setsring is-done' : 'hhr-setsring'} role="img" aria-label={complete ? `Listo: ${total} de ${total} series` : `${done} de ${total} series`}>
      <svg viewBox="0 0 44 44" aria-hidden>
        <circle cx="22" cy="22" r={r} />
        {done > 0 ? <circle className="is-on" cx="22" cy="22" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(done / total, 1))} transform="rotate(-90 22 22)" /> : null}
      </svg>
      {complete ? <Check size={18} strokeWidth={2.8} aria-hidden /> : <b aria-hidden>{done}/{total}</b>}
    </span>
  )
}
