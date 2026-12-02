import { Check, Lock } from 'lucide-react'
import type { SharedRoutineHistoryItem } from '@/lib/routine/sharedRoutine'

export type LevelMapCurrent = { name: string; level_name?: string | null; weeksDone: number; weeksTotal: number }

type Level = { key: string; title: string; done: boolean; current: boolean; weeksDone: number; weeksTotal: number }

/**
 * Feedback nov27 (macrociclo): el camino del alumno. Cada rutina es un nivel (un mesociclo) y se completa
 * al cerrar todas sus semanas. El nombre lo pone el entrenador (`level_name`); si no, va el de la rutina.
 */
export function LevelMapCard({ history, current }: { history: SharedRoutineHistoryItem[]; current: LevelMapCurrent | null }) {
  const past: Level[] = [...history]
    .reverse()
    .map((h) => {
      const total = h.weeks_total ?? 0
      const doneWeeks = h.weeks_done ?? 0
      return {
        key: h.id,
        title: h.level_name?.trim() || h.name.trim() || 'Rutina',
        done: total > 0 && doneWeeks >= total,
        current: false,
        weeksDone: doneWeeks,
        weeksTotal: total,
      }
    })
  const levels: Level[] = current
    ? [
        ...past,
        {
          key: 'current',
          title: current.level_name?.trim() || current.name.trim() || 'Tu rutina',
          done: current.weeksTotal > 0 && current.weeksDone >= current.weeksTotal,
          current: true,
          weeksDone: current.weeksDone,
          weeksTotal: current.weeksTotal,
        },
      ]
    : past
  if (levels.length === 0) return null
  const completed = levels.filter((l) => l.done).length
  return (
    <section className="hhr-card hhr-levels" aria-label="Tu camino">
      <div className="hhr-levels-head">
        <h2>Tu camino</h2>
        <span>
          {completed} de {levels.length} nivel{levels.length === 1 ? '' : 'es'} completo{levels.length === 1 ? '' : 's'}
        </span>
      </div>
      <p className="hhr-levels-sub">Cada rutina es un nivel: se completa cuando cerrás todas sus semanas.</p>
      <ol>
        {levels.map((l, i) => (
          <li key={l.key} className={l.done ? 'is-done' : l.current ? 'is-current' : 'is-open'}>
            <span className="hhr-level-dot" aria-hidden>
              {l.done ? <Check size={14} strokeWidth={3} /> : i + 1}
            </span>
            <div className="hhr-level-body">
              <small>Nivel {i + 1}</small>
              <b>{l.title}</b>
              {l.weeksTotal > 0 ? (
                <>
                  <span className="hhr-level-bar" aria-hidden>
                    <span style={{ width: `${Math.min(100, (l.weeksDone / l.weeksTotal) * 100)}%` }} />
                  </span>
                  <small>
                    {l.done ? 'Completo' : `${l.weeksDone} de ${l.weeksTotal} semana${l.weeksTotal === 1 ? '' : 's'}`}
                    {l.current && !l.done ? ' · en curso' : ''}
                  </small>
                </>
              ) : null}
            </div>
          </li>
        ))}
        <li className="is-next">
          <span className="hhr-level-dot" aria-hidden>
            <Lock size={12} />
          </span>
          <div className="hhr-level-body">
            <small>Nivel {levels.length + 1}</small>
            <b>Lo arma tu entrenador</b>
          </div>
        </li>
      </ol>
    </section>
  )
}
