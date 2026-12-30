import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { isBasicLift, recentMethodIds, rememberMethod } from '@/lib/routine/quickMethods'
import { resolveRmKgForExercise, type StudentRmLookup } from '@/lib/routine/studentRmLookup'
import { supabase } from '@/lib/supabase'
import { IS_V2 } from '@/lib/uiVersion'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import type { TrainingMethod } from '@/types/database'
import type { ExWithExercise } from './routineDetailShared'

/** Marca de una vez los básicos, los secundarios o todos. Lo marcado se puede corregir a mano. */
export function QuickSelect({ exercises, rmLookup, selected, onChange }: { exercises: ExWithExercise[]; rmLookup: StudentRmLookup; selected: Set<string>; onChange: (next: Set<string>) => void }) {
  const basics = exercises.filter((e) => isBasicLift(e.exercise?.name, resolveRmKgForExercise(rmLookup, e.exercise_id, e.exercise?.name) != null)).map((e) => e.id)
  const groups = [
    { label: 'Básicos', ids: basics },
    { label: 'Secundarios', ids: exercises.filter((e) => !basics.includes(e.id)).map((e) => e.id) },
    { label: 'Todos', ids: exercises.map((e) => e.id) },
  ]
  return (
    <div role="group" aria-label="Marcar ejercicios" className="flex flex-wrap gap-1.5">
      {groups.map(({ label, ids }) => {
        const on = ids.length > 0 && ids.length === selected.size && ids.every((id) => selected.has(id))
        return (
          <Button key={label} type="button" size="sm" variant="ghost" disabled={!ids.length} aria-pressed={on} onClick={() => onChange(new Set(on ? [] : ids))} className={cn('h-8 rounded-full border px-3 text-xs', on ? 'border-brand-primary text-ink-primary' : 'border-surface-border text-ink-secondary')}>
            {label} <span className="tabular-nums text-ink-muted">{ids.length}</span>
          </Button>
        )
      })}
    </div>
  )
}

/** Pegar un método en varios ejercicios del día: método, ejercicios y si va también a las otras semanas. */
export function QuickMethodPanel({
  exercises,
  rmLookup,
  weeks,
  onApply,
  onClose,
}: {
  exercises: ExWithExercise[]
  rmLookup: StudentRmLookup
  weeks: number
  onApply: (exIds: string[], method: TrainingMethod, allWeeks: boolean) => Promise<boolean>
  onClose: () => void
}) {
  const userId = useAuthStore((s) => s.user?.id)
  const [recent] = useState(recentMethodIds)
  const [method, setMethod] = useState<TrainingMethod | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [allWeeks, setAllWeeks] = useState(true)
  const [busy, setBusy] = useState(false)
  const q = useQuery({
    queryKey: ['training-methods', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('training_methods').select('*, category:training_method_categories(*)').eq('owner_id', userId!).order('sort_order')
      if (error) throw error
      return (data ?? []) as unknown as TrainingMethod[]
    },
  })
  const methods = useMemo(() => {
    const rank = (m: TrainingMethod) => (recent.includes(m.id) ? recent.indexOf(m.id) : recent.length)
    return [...(q.data ?? [])].sort((a, b) => rank(a) - rank(b))
  }, [q.data, recent])
  const plan = method?.week_plan?.length ?? 0

  async function apply() {
    if (!method || !selected.size) return
    setBusy(true)
    const ok = await onApply([...selected], method, allWeeks && weeks > 1)
    setBusy(false)
    if (!ok) return
    rememberMethod(method.id)
    onClose()
  }

  return (
    <section aria-label="Pegar un método" className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
      <div className="flex items-center justify-between border-b border-surface-border px-3 py-2">
        <h4 className="text-xs font-semibold text-ink-primary">Pegar un método</h4>
        <IconButton label="Cerrar" icon={<X className="h-3.5 w-3.5" />} onClick={onClose} />
      </div>
      <div className="space-y-3 p-3">
        <div>
          <p className="mb-1.5 text-2xs text-ink-muted">1. Elegí el método</p>
          {q.isPending ? (
            <ListSkeleton rows={2} />
          ) : q.isError ? (
            <p className="text-xs text-status-expired">No se pudieron cargar tus métodos. Probá de nuevo en un rato.</p>
          ) : methods.length ? (
            <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
              {methods.map((m) => (
                <Button key={m.id} type="button" size="sm" variant="ghost" aria-pressed={method?.id === m.id} onClick={() => setMethod(m)} className={cn('h-auto min-h-8 max-w-full whitespace-normal rounded-lg border px-2.5 py-1 text-left text-xs', method?.id === m.id ? 'border-brand-primary bg-brand-primary/10 text-ink-primary' : 'border-surface-border text-ink-secondary')}>
                  {m.name}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">Todavía no tenés métodos. Cargalos en {IS_V2 ? 'Ejercicios y circuitos' : 'Base de datos'} → Métodos.</p>
          )}
          {method ? (
            <p className="mt-1.5 text-2xs text-ink-secondary">
              {[method.default_sets != null ? `${method.default_sets} series` : '', method.default_reps_scheme ? `Reps: ${method.default_reps_scheme}` : '', plan ? `plan de ${plan} ${plan === 1 ? 'semana' : 'semanas'}` : ''].filter(Boolean).join(' · ') || 'Este método no cambia series ni repeticiones.'}
            </p>
          ) : null}
        </div>
        <div>
          <p className="mb-1.5 text-2xs text-ink-muted">2. Marcá en qué ejercicios va</p>
          <QuickSelect exercises={exercises} rmLookup={rmLookup} selected={selected} onChange={setSelected} />
          <ul className="mt-2 divide-y divide-surface-border">
            {exercises.map((e) => {
              const on = selected.has(e.id)
              return (
                <li key={e.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 py-1.5 text-sm text-ink-primary">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        const next = new Set(selected)
                        if (!next.delete(e.id)) next.add(e.id)
                        setSelected(next)
                      }}
                    />
                    <span className="min-w-0 flex-1 break-words">{e.exercise?.name ?? 'Ejercicio'}</span>
                    <span className="shrink-0 text-2xs text-ink-muted">{[e.sets ? `${e.sets} series` : '', e.reps_scheme].filter(Boolean).join(' · ')}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {weeks > 1 ? (
            <label className="flex items-center gap-2 text-xs text-ink-secondary">
              <input type="checkbox" checked={allWeeks} onChange={(e) => setAllWeeks(e.target.checked)} />
              También en este día de las otras semanas
            </label>
          ) : (
            <span />
          )}
          <Button type="button" size="sm" icon={<Check className="h-3.5 w-3.5" />} loading={busy} disabled={!method || !selected.size} onClick={() => void apply()}>
            {selected.size ? `Pegar en ${selected.size} ${selected.size === 1 ? 'ejercicio' : 'ejercicios'}` : 'Pegar'}
          </Button>
        </div>
      </div>
    </section>
  )
}
