import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { muscleLabel } from '@/lib/routine/dailyCheckin'
import { loadClosing, weekStatus } from '@/lib/studentDashboard/load'
import { fmt1, fmtDay, METRIC_GOOD_HIGH, METRIC_LABEL, metricAverage, painZones, type MetricKey } from '@/lib/studentDashboard/metrics'
import { MUSCLE_IDS, VOLUME_MUSCLES } from '@/lib/volume/trainingVolume'
import { cn } from '@/lib/utils'
import type { DashCtx } from '../dashContext'
import { Empty, Panel } from '../dashUi'

const KEYS: MetricKey[] = ['sleep', 'energy', 'stress', 'soreness', 'motivation', 'recovery', 'effort']

export function CierreTab({ ctx }: { ctx: DashCtx }) {
  const routine = ctx.core.routines.find((r) => r.id === ctx.focusRoutineId)
  const prevRoutine = ctx.core.routines.find((r) => r.id === ctx.previousRoutineId)
  const q = useQuery({ queryKey: ['dash-closing', ctx.studentId, ctx.focusRoutineId], queryFn: () => loadClosing(ctx.ownerId, ctx.studentId, ctx.focusRoutineId), refetchOnMount: 'always' })
  const days = ctx.core.days.filter((d) => d.routineId === ctx.focusRoutineId)
  const prevDays = ctx.core.days.filter((d) => d.routineId === ctx.previousRoutineId)

  const suggestions = useMemo(() => {
    const out: string[] = []
    const vol = ctx.volume?.focus
    // La semana de descarga baja el volumen a propósito: se mira la última semana de carga.
    const phase = new Map(ctx.core.spans.find((s) => s.id === vol?.routineId)?.weeks.map((w) => [w.index, w.phase]))
    const last = vol?.weeks.filter((w) => phase.get(w.index) !== 'descarga').pop() ?? vol?.weeks[vol.weeks.length - 1]
    if (vol && last) {
      const st = weekStatus(last.volume, vol.settings)
      const name = (id: string) => VOLUME_MUSCLES.find((m) => m.id === id)!.label
      const low = MUSCLE_IDS.filter((id) => st[id] === 'low').map(name)
      const high = MUSCLE_IDS.filter((id) => st[id] === 'high').map(name)
      const where = `en la semana ${last.index}${last.index !== vol.weeks.length ? ' (la última de carga)' : ''}`
      if (low.length) out.push(`Por debajo del rango ${where}: ${low.join(', ')}.`)
      if (high.length) out.push(`Por encima del rango ${where}: ${high.join(', ')}.`)
    }
    for (const z of painZones(days)) {
      if (z.longestStreak >= 3 || z.days >= 4) out.push(`${muscleLabel(z.area)}: molestia en ${z.days} días (racha de ${z.longestStreak}). Revisar antes del pico de volumen.`)
    }
    const stress = metricAverage(days, 'stress')
    if (stress != null && stress >= 3.5) out.push(`Estrés promedio alto (${fmt1(stress)}): conviene no subir la carga de golpe.`)
    return out
  }, [ctx.volume, ctx.core.spans, days])

  if (!routine) return <Panel title="Notas y cierre"><Empty>El alumno no tiene rutinas.</Empty></Panel>
  const closed = !!routine.completed_at
  return (
    <div className="grid min-w-0 gap-4">
      <Panel
        title={`Cierre de ${routine.name}`}
        sub={closed ? `Cerrada el ${fmtDay(routine.completed_at!.slice(0, 10))} con el feedback final del alumno` : 'El cierre se arma solo cuando el alumno manda el feedback final'}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-xs">
            <thead className="text-left text-ink-muted">
              <tr>
                <th className="py-1.5 font-normal">Promedio</th>
                <th className="font-normal">Esta rutina</th>
                <th className="font-normal">{prevRoutine ? prevRoutine.name : 'Anterior'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border tabular-nums">
              {KEYS.map((k) => {
                const a = metricAverage(days, k)
                const b = metricAverage(prevDays, k)
                const good = METRIC_GOOD_HIGH[k]
                const better = a != null && b != null && good != null && a !== b ? (a > b) === good : null
                return (
                  <tr key={k}>
                    <td className="py-1.5 text-ink-primary">{METRIC_LABEL[k]}</td>
                    <td className={cn(better === true ? 'text-status-ok-ink' : better === false ? 'text-status-expired' : 'text-ink-secondary')}>{fmt1(a)}</td>
                    <td className="text-ink-muted">{fmt1(b)}</td>
                  </tr>
                )
              })}
              <tr>
                <td className="py-1.5 text-ink-primary">Días terminados</td>
                <td className="text-ink-secondary">{days.filter((d) => d.status === 'done').length}</td>
                <td className="text-ink-muted">{prevRoutine ? prevDays.filter((d) => d.status === 'done').length : '–'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Lo que dijo el alumno" sub="Feedback final de la rutina">
          {q.isLoading ? (
            <Empty>Cargando…</Empty>
          ) : q.data?.review ? (
            <div className="text-xs">
              <p className="whitespace-pre-wrap text-ink-primary">{q.data.review.review}</p>
              <p className="mt-2 text-ink-muted">
                {q.data.review.rating != null ? `Puntaje ${q.data.review.rating}/5 · ` : ''}
                {q.data.review.share_ok ? 'Acepta que se comparta' : 'No compartir'} · {fmtDay(q.data.review.created_at.slice(0, 10))}
              </p>
            </div>
          ) : (
            <Empty>Todavía no mandó el feedback final.</Empty>
          )}
        </Panel>
        <Panel title="Tu feedback" sub="PDF de la rutina enviados al alumno">
          {q.data?.pdfs.length ? (
            <ul className="space-y-1 text-xs text-ink-secondary">
              {q.data.pdfs.map((p, i) => (
                <li key={i}>
                  {p.sent_at ? `Enviado${p.sent_via ? ` por ${p.sent_via}` : ''} el ${fmtDay(p.sent_at.slice(0, 10))}` : `Generado el ${fmtDay(p.created_at.slice(0, 10))}, sin enviar`}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Sin PDF enviados de esta rutina.</Empty>
          )}
        </Panel>
      </div>

      <Panel title="Sugerencias para la rutina siguiente" sub="Calculadas con el volumen y lo que cargó el alumno; son solo un punto de partida">
        {suggestions.length ? (
          <ul className="list-disc space-y-1 pl-4 text-xs text-ink-secondary">
            {suggestions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        ) : (
          <Empty>{ctx.volume ? 'Nada para marcar.' : 'Cargando…'}</Empty>
        )}
      </Panel>

      <Panel
        title="Notas para la próxima rutina"
        sub="Resumen: se escriben y se marcan como hechas en Rutina"
        action={
          <Button type="button" size="sm" variant="secondary" onClick={() => ctx.goTo('rutina')}>
            Editar en Rutina
          </Button>
        }
      >
        {q.data?.coachNotes.length ? (
          <ul className="divide-y divide-surface-border text-xs">
            {q.data.coachNotes.slice(0, 15).map((n) => (
              <li key={n.id} className={cn('py-1.5', n.is_done ? 'text-ink-muted line-through' : 'text-ink-primary')}>
                {n.content} <span className="text-ink-muted no-underline">· {fmtDay(n.created_at.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Sin notas.</Empty>
        )}
      </Panel>
    </div>
  )
}
