import { controlSmClassName } from '@/lib/formControlClasses'
import type { SeriesPlanEntry } from '@/lib/routine/exerciseMeta'
import { cn } from '@/lib/utils'

/** Plan serie por serie (% RM, reps, RPE/RIR) para preestablecidos y métodos; el kg se calcula al pegarlo en la rutina. */
export function SeriesPlanEditor({
  sets,
  value,
  onChange,
}: {
  sets: number | null | undefined
  value: SeriesPlanEntry[] | null | undefined
  onChange: (next: SeriesPlanEntry[]) => void
}) {
  const count = Math.min(Math.max(sets ?? 0, 0), 8)
  if (count === 0) return <p className="text-3xs text-ink-muted">Cargá la cantidad de series para armar el plan por serie.</p>
  const plan = value ?? []
  const patch = (idx: number, field: 'pct' | 'reps' | 'rpeRir', v: string) => {
    const next: SeriesPlanEntry[] = Array.from({ length: count }, (_, i) => ({ ...(plan[i] ?? {}) }))
    next[idx] = { ...next[idx], [field]: v }
    onChange(next)
  }
  const rows: { field: 'pct' | 'reps' | 'rpeRir'; label: string; placeholder: string }[] = [
    { field: 'pct', label: '% RM', placeholder: '%' },
    { field: 'reps', label: 'Reps', placeholder: '' },
    { field: 'rpeRir', label: 'RPE/RIR', placeholder: '6o7' },
  ]
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-center">
        <thead>
          <tr>
            <th className="w-16 px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">Serie</th>
            {Array.from({ length: count }, (_, i) => (
              <th key={i} className="px-1 py-0.5 text-3xs font-semibold text-ink-secondary">{i + 1}°</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.field}>
              <td className="px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">{r.label}</td>
              {Array.from({ length: count }, (_, i) => (
                <td key={i} className="px-0.5 py-0.5">
                  <input
                    placeholder={r.placeholder}
                    inputMode={r.field === 'pct' ? 'decimal' : undefined}
                    className={cn(controlSmClassName, 'w-full min-w-10 px-1 text-center')}
                    value={plan[i]?.[r.field] ?? ''}
                    onChange={(e) => patch(i, r.field, e.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
