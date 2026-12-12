import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Spinner } from '@/components/ui/Spinner'
import { WeekGrid } from '@/components/students/StudentAppProgressPanel'
import { DAILY_SCALES, type ScaleKey } from '@/lib/routine/dailyCheckin'
import { loadStudentAppProgress, progressBuckets, type ProgressBucket, type StudentAppProgress } from '@/lib/checkIn/studentAppProgress'
import { useAuthStore } from '@/stores/authStore'
import { cn, formatDate } from '@/lib/utils'

type Range = { label: string; start: string | null; end: string | null }

const nf = (n: number | null) => (n == null ? '—' : n.toLocaleString('es-AR', { maximumFractionDigits: 1 }))

function summary(weeks: ProgressBucket[]) {
  const done = weeks.reduce((n, w) => n + w.done, 0)
  const missed = weeks.reduce((n, w) => n + w.missed, 0)
  const pain = weeks.reduce((n, w) => n + w.unusualPain, 0)
  const mean = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null)
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null
  }
  const averages = Object.fromEntries(DAILY_SCALES.map((s) => [s.key, mean(weeks.map((w) => w.averages[s.key]))])) as Record<ScaleKey, number | null>
  return { done, missed, pain, effort: mean(weeks.map((w) => w.effort)), averages, weeks: weeks.length }
}

/**
 * Feedback 12/12 (10): en «Comparar», el progreso semana a semana de las dos rutinas (días, esfuerzo,
 * estrés, dolores, sueño…) con lo que el alumno responde en su link, y un resumen lado a lado.
 */
export function CompareProgress({ studentId, current, other }: { studentId: string; current: Range; other: Range }) {
  const ownerId = useAuthStore((s) => s.user?.id)
  const [data, setData] = useState<StudentAppProgress | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!ownerId) return
    let alive = true
    loadStudentAppProgress(ownerId, studentId)
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true))
    return () => {
      alive = false
    }
  }, [ownerId, studentId])

  const today = format(new Date(), 'yyyy-MM-dd')
  const weeksOf = useMemo(
    () => (r: Range) =>
      data && r.start ? progressBuckets(data.days.filter((d) => d.date >= r.start! && d.date <= (r.end ?? today)), 'week', r.start) : [],
    [data, today],
  )
  if (error) return <p className="py-6 text-center text-body-sm text-status-expired">No se pudo cargar el progreso.</p>
  if (!data)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    )

  const a = weeksOf(current)
  const b = weeksOf(other)
  const sa = summary(a)
  const sb = summary(b)
  // Días por semana: las rutinas no duran lo mismo (o la actual va por la mitad).
  const perWeek = (n: number, weeks: number) => (weeks ? Math.round((n / weeks) * 10) / 10 : null)
  const rows: { label: string; a: number | null; b: number | null; good: 'high' | 'low' | null }[] = [
    { label: 'Días entrenados por semana', a: perWeek(sa.done, sa.weeks), b: perWeek(sb.done, sb.weeks), good: 'high' },
    { label: 'Días sin entrenar por semana', a: perWeek(sa.missed, sa.weeks), b: perWeek(sb.missed, sb.weeks), good: 'low' },
    { label: 'Esfuerzo (1 a 10)', a: sa.effort, b: sb.effort, good: null },
    ...DAILY_SCALES.filter((s) => sa.averages[s.key] != null || sb.averages[s.key] != null).map((s) => ({
      label: s.short,
      a: sa.averages[s.key],
      b: sb.averages[s.key],
      good: s.good,
    })),
    { label: 'Dolores no habituales', a: sa.pain, b: sb.pain, good: 'low' },
  ]
  const range = (r: Range) => (r.start ? `${formatDate(r.start)} – ${r.end ? formatDate(r.end) : 'hoy'}` : 'sin fechas')

  return (
    <div className="space-y-4">
      <section>
        <h4 className="mb-1.5 text-xs font-semibold text-ink-primary">Resumen</h4>
        <table className="w-full border-separate border-spacing-y-0.5 text-2xs">
          <thead>
            <tr className="text-ink-muted">
              <th className="text-left font-medium" />
              <th className="px-2 text-right font-medium">{current.label}</th>
              <th className="px-2 text-right font-medium">{other.label}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const better = r.good && r.a != null && r.b != null && r.a !== r.b ? (r.good === 'high' ? r.a > r.b : r.a < r.b) : null
              return (
                <tr key={r.label}>
                  <th className="py-1 text-left font-medium text-ink-secondary">{r.label}</th>
                  <td className={cn('rounded-l-md bg-surface-elevated px-2 py-1 text-right font-semibold tabular-nums', better === true ? 'text-status-ok' : better === false ? 'text-status-expired' : 'text-ink-primary')}>
                    {nf(r.a)}
                  </td>
                  <td className="rounded-r-md bg-surface-elevated px-2 py-1 text-right tabular-nums text-ink-secondary">{nf(r.b)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="mt-1 text-3xs text-ink-muted">Verde: esta rutina va mejor que la otra · rojo: peor. Las escalas del chequeo van de 1 a 5.</p>
      </section>
      {[
        { r: current, weeks: a },
        { r: other, weeks: b },
      ].map(({ r, weeks }) => (
        <section key={r.label}>
          <h4 className="text-xs font-semibold text-ink-primary">{r.label}</h4>
          <p className="mb-1.5 text-3xs text-ink-muted">{range(r)}</p>
          {weeks.length ? (
            <WeekGrid weeks={weeks} />
          ) : (
            <p className="rounded-lg bg-surface-elevated px-3 py-2 text-2xs text-ink-secondary">
              Sin respuestas del link en esas fechas (se guardan desde el 13/11/2026).
            </p>
          )}
        </section>
      ))}
    </div>
  )
}
