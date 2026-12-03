import { Check, Flag, Lock, Play } from 'lucide-react'
import type { SharedRoutineHistoryItem } from '@/lib/routine/sharedRoutine'

export type LevelMapCurrent = {
  name: string
  level_name?: string | null
  objective?: string | null
  end_date?: string | null
  weeksDone: number
  weeksTotal: number
}

type Step = { key: string; title: string; rest: boolean; done: boolean; current: boolean; weeksDone: number; weeksTotal: number; level: number }

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const longDate = (d: string) => `${Number(d.slice(8, 10))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`
const isRest = (name: string) => /descarga|descanso|deload/i.test(name)
const weeksText = (n: number) => `${n} semana${n === 1 ? '' : 's'}`

/**
 * Feedback nov27 (boceto 3): el camino del alumno hacia su objetivo. Cada rutina es un nivel (un mesociclo)
 * y se completa al cerrar todas sus semanas. Las descargas van como «Descanso», sin número de nivel.
 * Se lee de abajo (lo primero) hacia arriba (la meta). El nombre lo pone el entrenador (`level_name`).
 */
export function LevelMapCard({ history, current }: { history: SharedRoutineHistoryItem[]; current: LevelMapCurrent | null }) {
  const raw = [
    ...[...history].reverse().map((h) => ({
      key: h.id,
      title: h.level_name?.trim() || h.name.trim() || 'Rutina',
      current: false,
      weeksDone: h.weeks_done ?? 0,
      weeksTotal: h.weeks_total ?? 0,
    })),
    ...(current
      ? [
          {
            key: 'current',
            title: current.level_name?.trim() || current.name.trim() || 'Tu rutina',
            current: true,
            weeksDone: current.weeksDone,
            weeksTotal: current.weeksTotal,
          },
        ]
      : []),
  ]
  if (raw.length === 0) return null
  let level = 0
  const steps: Step[] = raw.map((r) => {
    const rest = isRest(r.title)
    if (!rest) level += 1
    return { ...r, rest, level, done: r.weeksTotal > 0 && r.weeksDone >= r.weeksTotal }
  })
  const objective = current?.objective?.trim()
  const goalDate = current?.end_date

  return (
    <section className="hhr-card hhr-levels" aria-label="Tu camino">
      <div className="hhr-levels-goal">
        <Flag size={20} aria-hidden />
        <div>
          <b>{objective ? `Objetivo: ${objective}` : 'Tu camino al objetivo'}</b>
          <small>{goalDate ? `Esta etapa termina el ${longDate(goalDate)}` : 'Cada rutina es un nivel: se completa cuando cerrás todas sus semanas.'}</small>
        </div>
      </div>
      <ol>
        <li className="is-next">
          <span className="hhr-level-dot" aria-hidden>
            <Lock size={12} />
          </span>
          <div className="hhr-level-body">
            <small>Nivel {level + 1}</small>
            <b>Lo arma tu entrenador</b>
          </div>
        </li>
        {[...steps].reverse().map((s) => {
          const left = Math.max(0, s.weeksTotal - s.weeksDone)
          return (
            <li key={s.key} className={[s.done ? 'is-done' : s.current ? 'is-current' : 'is-open', s.rest ? 'is-rest' : ''].join(' ')}>
              <span className="hhr-level-dot" aria-hidden>
                {s.done ? <Check size={14} strokeWidth={3} /> : s.current ? <Play size={12} fill="currentColor" /> : s.level}
              </span>
              <div className="hhr-level-body">
                {s.rest ? null : <small>Nivel {s.level}</small>}
                <b>{s.title}</b>
                {s.weeksTotal > 0 ? (
                  s.current && !s.done ? (
                    <>
                      <small>
                        Semana {Math.min(s.weeksTotal, s.weeksDone + 1)} de {s.weeksTotal}
                      </small>
                      <span className="hhr-level-bar" aria-hidden>
                        <span style={{ width: `${Math.min(100, (s.weeksDone / s.weeksTotal) * 100)}%` }} />
                      </span>
                      <small>
                        {s.rest
                          ? `Te falta${left === 1 ? '' : 'n'} ${weeksText(left)} de descanso.`
                          : `Te falta${left === 1 ? '' : 'n'} ${weeksText(left)} para pasar de nivel.`}
                      </small>
                    </>
                  ) : (
                    <small>
                      {weeksText(s.weeksTotal)}
                      {s.done ? ' · completado' : ` · ${s.weeksDone} hecha${s.weeksDone === 1 ? '' : 's'}`}
                    </small>
                  )
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
      <p className="hhr-levels-foot">Arrancás abajo y subís hasta la meta.</p>
    </section>
  )
}
