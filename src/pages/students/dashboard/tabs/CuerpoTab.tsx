import { useQuery } from '@tanstack/react-query'
import { loadBody } from '@/lib/studentDashboard/load'
import { fmt1, fmtDay } from '@/lib/studentDashboard/metrics'
import type { DashCtx } from '../dashContext'
import { Empty, KpiTile, MetricLines, Panel } from '../dashUi'

export function CuerpoTab({ ctx }: { ctx: DashCtx }) {
  const q = useQuery({ queryKey: ['dash-body', ctx.studentId], queryFn: () => loadBody(ctx.ownerId, ctx.studentId) })
  if (q.isLoading) return <Panel title="Cuerpo y nutrición"><Empty>Cargando…</Empty></Panel>
  if (!q.data) return <Panel title="Cuerpo y nutrición"><Empty>No se pudo cargar.</Empty></Panel>
  const b = q.data
  const inWindow = ctx.win && ctx.period !== 'routine' ? b.weights.filter((w) => w.date >= ctx.win!.from && w.date <= ctx.win!.to) : b.weights
  const list = inWindow.length > 1 ? inWindow : b.weights
  const last = b.weights[b.weights.length - 1]
  const first = list[0]
  const lastM = b.measurements[b.measurements.length - 1]
  const target = ctx.core.student.target_weight_kg
  const sym = b.symptoms[0]
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile label="Peso" value={last ? `${fmt1(last.kg)} kg` : '–'} hint={last ? `${fmtDay(last.date)}${first && first !== last ? ` · ${last.kg - first.kg >= 0 ? '+' : ''}${fmt1(last.kg - first.kg)} kg ${inWindow.length > 1 ? 'en el período' : `desde el ${fmtDay(first.date)}`}` : ''}` : 'sin registros'} />
        <KpiTile label="Peso objetivo" value={target ? `${fmt1(target)} kg` : '–'} hint={target ? (last ? `faltan ${fmt1(Math.abs(target - last.kg))} kg` : 'sin registros de peso') : 'sin objetivo cargado'} />
        <KpiTile label="Grasa corporal" value={lastM?.fat != null ? `${fmt1(lastM.fat)} %` : '–'} hint={lastM ? `medición del ${fmtDay(lastM.date)}` : 'sin mediciones'} />
        <KpiTile label="Masa muscular" value={lastM?.muscle != null ? `${fmt1(lastM.muscle)} kg` : '–'} hint={lastM?.bmi != null ? `IMC ${fmt1(lastM.bmi)}` : undefined} />
      </div>
      <Panel title="Peso" sub={inWindow.length > 1 ? ctx.win?.label : 'Todo el historial'}>
        {list.length ? (
          <MetricLines
            data={list.map((w) => ({ label: fmtDay(w.date), kg: w.kg }))}
            lines={[{ key: 'kg', label: 'Peso (kg)', color: 'rgb(var(--chart-1))' }]}
            yDomain={[Math.floor(Math.min(...list.map((w) => w.kg)) - 2), 'auto']}
          />
        ) : (
          <Empty>Sin registros de peso.</Empty>
        )}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Mediciones" sub="Últimas mediciones de la nutricionista">
          {b.measurements.length ? (
            <table className="w-full text-xs">
              <thead className="text-left text-ink-muted">
                <tr>
                  <th className="py-1.5 font-normal">Fecha</th>
                  <th className="font-normal">Peso</th>
                  <th className="font-normal">IMC</th>
                  <th className="font-normal">Grasa</th>
                  <th className="font-normal">Músculo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border tabular-nums text-ink-secondary">
                {[...b.measurements].reverse().slice(0, 6).map((m, i) => (
                  <tr key={i}>
                    <td className="py-1.5 text-ink-primary">{fmtDay(m.date)}</td>
                    <td>{fmt1(m.weight)}</td>
                    <td>{fmt1(m.bmi)}</td>
                    <td>{m.fat != null ? `${fmt1(m.fat)} %` : '–'}</td>
                    <td>{fmt1(m.muscle)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Sin mediciones.</Empty>
          )}
        </Panel>
        <Panel title="Nutrición">
          <ul className="space-y-1.5 text-xs text-ink-secondary">
            <li>Plan activo: {b.activePlan ? `${b.activePlan.kcal != null ? `${Math.round(b.activePlan.kcal)} kcal` : 'sin total'} · actualizado ${fmtDay(b.activePlan.updated)}` : 'no tiene'}</li>
            <li>Última consulta: {b.followup?.last ? fmtDay(b.followup.last) : '–'}</li>
            <li>Próxima consulta: {b.followup?.next ? fmtDay(b.followup.next) : '–'}</li>
            <li>
              Adherencia y digestión:{' '}
              {sym ? `${fmtDay(sym.date)} · adherencia ${sym.adherence ?? '–'}/5 · malestar ${sym.discomfort ?? '–'}/10${sym.notes ? ` · ${sym.notes}` : ''}` : 'sin registros'}
            </li>
            <li>Fotos de progreso: {b.photos} (abajo)</li>
          </ul>
        </Panel>
      </div>
    </div>
  )
}
