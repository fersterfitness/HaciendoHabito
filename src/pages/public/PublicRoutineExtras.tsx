import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { CalendarHeart, Check, ChevronDown, MessageCircle, Star, TrendingUp, Wallet } from 'lucide-react'
import type { SharedRoutineBlock } from '@/lib/routine/sharedRoutine'
import type { TrainingExtras } from '@/lib/routine/studentTrainingLog'
import {
  cycleDay,
  cyclePhase,
  liftGainPct,
  liftProgress,
  paymentNotice,
  saveSharedCyclePill,
  saveSharedCycleStart,
  saveSharedMonthReview,
  scaleTrends,
  weeklyProgress,
  type StudentExtras,
} from '@/lib/routine/studentAppExtras'

/** Piezas de la página del alumno: progreso, ciclo, devolución de fin de mes y recordatorio de pago. */

const errText = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar. Intentá de nuevo.')
const kgText = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',')
const dayLabel = (ymd: string) => format(new Date(`${ymd}T12:00:00`), "d 'de' MMMM", { locale: es })

/** Recordatorio del día de pago: suave hasta la fecha, más visible si pasaron más de 5 días hábiles. */
export function PaymentBanner({ extras, whatsapp, proName }: { extras: StudentExtras; whatsapp?: string | null; proName?: string }) {
  const notice = paymentNotice(extras.payment, extras.today)
  if (!notice) return null
  return (
    <section className={notice.level === 'late' ? 'hhr-pay is-late' : 'hhr-pay'} role="status">
      <span className="hhr-log-icon" aria-hidden>
        <Wallet size={18} strokeWidth={1.9} />
      </span>
      <div>
        <b>{notice.title}</b>
        <span>{notice.body}</span>
        {whatsapp ? (
          <a
            className="hhr-pay-link"
            href={`https://wa.me/${whatsapp}?text=${encodeURIComponent('¡Hola! Te escribo por mi pago.')}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={16} strokeWidth={2} aria-hidden /> Escribirle{proName ? ` a ${proName}` : ' a tu entrenador'}
          </a>
        ) : null}
      </div>
    </section>
  )
}

/**
 * «Tu progreso» (feedback nov3, punto 8): días entrenados, cómo llega a entrenar semana a semana y en qué
 * ejercicios subió, en gráficos simples y sin mostrar los kilos.
 */
export function ProgressCard({
  blocks,
  extras,
  kgOf,
  open,
}: {
  blocks: SharedRoutineBlock[]
  extras: TrainingExtras
  kgOf: (exerciseId: string) => number[]
  /** En la pestaña «Progreso» del celular se muestra abierta. */
  open?: boolean
}) {
  const weeks = useMemo(() => weeklyProgress(blocks, extras), [blocks, extras])
  const trends = useMemo(() => scaleTrends(blocks, extras), [blocks, extras])
  const gains = useMemo(() => liftProgress(blocks, kgOf, 6).filter((l) => liftGainPct(l) > 0), [blocks, kgOf])
  const totalDone = weeks.reduce((n, w) => n + w.done, 0)
  const totalMissed = weeks.reduce((n, w) => n + w.missed, 0)
  if (totalDone + totalMissed === 0 && trends.length === 0 && gains.length === 0) return null
  const closed = totalDone + totalMissed
  const pct = closed ? Math.round((totalDone / closed) * 100) : 0
  const cheer = !closed
    ? 'Cada entrenamiento que cierres suma acá.'
    : pct >= 80
      ? '¡Vas muy bien! Seguí así.'
      : pct >= 50
        ? 'Buen ritmo: un día más por semana y volás.'
        : 'Cada entrenamiento cuenta. ¡Vamos que se puede!'
  const better = trends.filter((t) => t.trend === 'better')

  return (
    <details className="hhr-card hhr-progress-card" open={open || undefined}>
      <summary>
        <span className="hhr-log-icon" aria-hidden>
          <TrendingUp size={18} strokeWidth={1.9} />
        </span>
        <span className="hhr-progress-head">
          <b>Tu progreso</b>
          <small>
            {totalDone} {totalDone === 1 ? 'entrenamiento terminado' : 'entrenamientos terminados'}
            {better.length ? ` · mejoraste en ${better.length === 1 ? better[0]!.short.toLowerCase() : `${better.length} cosas`}` : ''}
          </small>
        </span>
        <ChevronDown className="hhr-chev" size={18} strokeWidth={1.8} aria-hidden />
      </summary>
      <div className="hhr-progress-body">
        <div className="hhr-prog-stats">
          <span className="hhr-prog-stat is-done">
            <b>{totalDone}</b> entrenados
          </span>
          <span className="hhr-prog-stat is-missed">
            <b>{totalMissed}</b> sin entrenar
          </span>
          {closed ? (
            <span className="hhr-prog-stat">
              <b>{pct}%</b> cumplido
            </span>
          ) : null}
        </div>
        <p className="hhr-prog-cheer">{cheer}</p>

        <ul className="hhr-weekrows">
          {weeks.map((w, i) =>
            w.done + w.missed > 0 ? (
              <li key={i}>
                <div className="hhr-weekrow-top">
                  <b>{w.label}</b>
                  <span>
                    {w.done}/{w.total} días{w.missed ? ` · ${w.missed} sin entrenar` : ''}
                  </span>
                </div>
                <span className="hhr-weekbar" aria-hidden>
                  {Array.from({ length: w.total }, (_, k) => (
                    <i key={k} className={k < w.done ? 'is-done' : k < w.done + w.missed ? 'is-missed' : ''} />
                  ))}
                </span>
              </li>
            ) : null,
          )}
        </ul>

        {trends.length ? (
          <div className="hhr-lifts">
            <span className="hhr-exfb-title">Cómo llegás a entrenar, semana a semana</span>
            <ul className="hhr-scalerows">
              {trends.map((t) => (
                <li key={t.key}>
                  <span className="hhr-scalerow-name">{t.short}</span>
                  <span className="hhr-minibars" aria-label={`${t.short} por semana`}>
                    {t.weeks.map((v, k) => {
                      const score = v == null ? null : t.good === 'high' ? v : 6 - v
                      return (
                        <i
                          key={k}
                          title={v == null ? 'Sin datos' : `Semana ${k + 1}: ${kgText(v)}`}
                          className={score == null ? 'is-empty' : score >= 4 ? 'is-good' : score >= 3 ? 'is-mid' : 'is-low'}
                          style={{ height: `${v == null ? 12 : 20 + (v / 5) * 80}%` }}
                        />
                      )
                    })}
                  </span>
                  <em className={`hhr-trend is-${t.trend ?? 'none'}`}>
                    {t.trend === 'better' ? '↑ Mejoró' : t.trend === 'worse' ? '↓ Bajó' : t.trend === 'same' ? '= Igual' : ''}
                  </em>
                </li>
              ))}
            </ul>
            <span className="hhr-scale-hint">Verde: muy bien · naranja: normal · rojo: a cuidar. En estrés y dolores, más bajo es mejor.</span>
          </div>
        ) : null}

        {gains.length ? (
          <div className="hhr-lifts">
            <span className="hhr-exfb-title">
              Subiste la carga en {gains.length} {gains.length === 1 ? 'ejercicio' : 'ejercicios'}
            </span>
            <ul>
              {gains.map((l) => (
                <li key={l.name}>
                  <span>{l.name}</span>
                  <em className="is-up">+{liftGainPct(l)}%</em>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  )
}

/** Registro del ciclo desde la app de la alumna. */
export function CycleCard({
  token,
  extras,
  onChange,
  open,
}: {
  token: string
  extras: StudentExtras
  onChange: (patch: Partial<StudentExtras>) => void
  open?: boolean
}) {
  const [date, setDate] = useState(extras.today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const day = cycleDay(extras.cycles, extras.today)

  async function run(fn: () => Promise<void>, patch: Partial<StudentExtras>) {
    setBusy(true)
    setError('')
    try {
      await fn()
      onChange(patch)
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="hhr-card hhr-progress-card" open={open || undefined}>
      <summary>
        <span className="hhr-log-icon" aria-hidden>
          <CalendarHeart size={18} strokeWidth={1.9} />
        </span>
        <span className="hhr-progress-head">
          <b>Tu ciclo</b>
          <small>
            {extras.on_pill
              ? 'Tomás pastillas anticonceptivas'
              : day
                ? `Día ${day} · ${cyclePhase(day)}`
                : 'Registrá el primer día de tu menstruación'}
          </small>
        </span>
        <ChevronDown className="hhr-chev" size={18} strokeWidth={1.8} aria-hidden />
      </summary>
      <div className="hhr-progress-body">
        {/* Feedback nov19: una rueda de guía con las fases y el día en que está. */}
        {!extras.on_pill ? <CycleWheel day={day} /> : null}
        <label className="hhr-check">
          <input
            type="checkbox"
            checked={extras.on_pill}
            disabled={busy}
            onChange={(e) => void run(() => saveSharedCyclePill(token, e.target.checked), { on_pill: e.target.checked })}
          />
          <span>Tomo pastillas anticonceptivas</span>
        </label>
        <div className="hhr-field">
          <span>¿Cuándo empezó tu última menstruación?</span>
          <div className="hhr-inline">
            <input type="date" value={date} max={extras.today} onChange={(e) => setDate(e.target.value)} />
            <button
              type="button"
              className="hhr-cta"
              disabled={busy || !date || extras.cycles.includes(date)}
              onClick={() => void run(() => saveSharedCycleStart(token, date), { cycles: [date, ...extras.cycles].sort().reverse() })}
            >
              {extras.cycles.includes(date) ? 'Registrado' : 'Registrar'}
            </button>
          </div>
        </div>
        {extras.cycles.length ? <p className="hhr-save">Últimos inicios: {extras.cycles.slice(0, 3).map(dayLabel).join(' · ')}</p> : null}
        {error ? <p className="hhr-save is-error">{error}</p> : null}
        <p className="hhr-save">Lo ve solo tu entrenador, para tenerlo en cuenta al planificar. Las etapas son orientativas (ciclo de 28 días).</p>
      </div>
    </details>
  )
}

/** Al cerrar el mes: cómo vivió la rutina, con su permiso (o no) para compartirlo. */
export function MonthReviewCard({ token, dayId, proLabel, done, onDone }: { token: string; dayId: string; proLabel: string; done: boolean; onDone: () => void }) {
  const [text, setText] = useState('')
  const [rating, setRating] = useState<number | null>(null)
  const [shareOk, setShareOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (done) {
    return (
      <section className="hhr-card hhr-close is-done" role="status">
        <span className="hhr-log-icon" aria-hidden>
          <Check size={18} strokeWidth={2.6} />
        </span>
        <div className="hhr-close-text">
          <b>Devolución de tu rutina enviada</b>
          <span>Gracias por contarlo. A {proLabel} le sirve mucho.</span>
        </div>
      </section>
    )
  }

  async function send() {
    setBusy(true)
    setError('')
    try {
      await saveSharedMonthReview(token, dayId, { review: text.trim(), rating, shareOk })
      onDone()
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="hhr-card hhr-review" aria-label="Devolución del mes">
      <b>¡Terminaste tu rutina! ¿Cómo te sentiste?</b>
      <span className="hhr-review-sub">Es obligatorio para cerrar tu rutina. Contalo con tus palabras, en general: qué te gustó, qué te costó, cómo te sentiste.</span>
      <div className="hhr-stars" role="group" aria-label="Puntaje del 1 al 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-pressed={rating != null && n <= rating} aria-label={`${n} de 5`} onClick={() => setRating(rating === n ? null : n)}>
            <Star size={26} strokeWidth={1.7} fill={rating != null && n <= rating ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <label className="hhr-field">
        <textarea rows={4} maxLength={2000} value={text} placeholder="Escribí libremente" onChange={(e) => setText(e.target.value)} />
      </label>
      <label className="hhr-check">
        <input type="checkbox" checked={shareOk} onChange={(e) => setShareOk(e.target.checked)} />
        <span>Acepto que {proLabel} comparta esta devolución (por ejemplo, en sus redes).</span>
      </label>
      {error ? <p className="hhr-save is-error">{error}</p> : null}
      <button type="button" className="hhr-cta" disabled={busy || text.trim().length < 3} onClick={() => void send()}>
        {busy ? 'Enviando…' : 'Enviar devolución'}
      </button>
    </section>
  )
}

const CYCLE_PARTS = [
  { label: 'Menstruación', from: 1, to: 5, color: '#FF5D6C' },
  { label: 'Fase folicular', from: 6, to: 13, color: '#4FC3D9' },
  { label: 'Ovulación', from: 14, to: 16, color: '#9FD3A8' },
  { label: 'Fase lútea', from: 17, to: 28, color: '#B794F6' },
] as const

/** Rueda orientativa de 28 días: un segmento por día, coloreado por fase, y el día de hoy marcado. */
function CycleWheel({ day }: { day: number | null }) {
  const size = 200
  const c = size / 2
  const r = 80
  const seg = (2 * Math.PI) / 28
  const today = day && day <= 28 ? day : null
  const point = (i: number, rad: number) => {
    const a = -Math.PI / 2 + seg * i
    return [c + rad * Math.cos(a), c + rad * Math.sin(a)] as const
  }
  return (
    <div className="hhr-cycle">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={today ? `Día ${today} de tu ciclo: ${cyclePhase(today)}` : 'Fases del ciclo de 28 días'}>
        {Array.from({ length: 28 }, (_, i) => {
          const d = i + 1
          const part = CYCLE_PARTS.find((p) => d >= p.from && d <= p.to)!
          const [x1, y1] = point(i + 0.06, r)
          const [x2, y2] = point(i + 0.94, r)
          return (
            <path
              key={d}
              d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`}
              fill="none"
              stroke={part.color}
              strokeWidth={d === today ? 22 : 14}
              strokeOpacity={today && d !== today ? 0.55 : 1}
            />
          )
        })}
        {today ? (
          (() => {
            const [x, y] = point(today - 0.5, r)
            return <circle cx={x} cy={y} r={5} fill="#0B0B0C" />
          })()
        ) : null}
        <text x={c} y={c - 6} textAnchor="middle" className="hhr-cycle-big">
          {today ? `Día ${today}` : '28 días'}
        </text>
        <text x={c} y={c + 16} textAnchor="middle" className="hhr-cycle-small">
          {today ? cyclePhase(today) : 'Registrá tu inicio'}
        </text>
      </svg>
      <ul className="hhr-cycle-legend">
        {CYCLE_PARTS.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} aria-hidden />
            {p.label} <small>días {p.from}–{p.to}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

