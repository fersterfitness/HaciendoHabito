import { useId, useState } from 'react'
import { Timer, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { controlSmClassName } from '@/lib/formControlClasses'
import { clockLabel } from '@/lib/routine/previousSets'
import { circuitSeconds, cleanCircuitTimer, parseTimerSeconds, secondsText, type CircuitTimer } from '@/lib/routine/circuitTimer'
import { cn } from '@/lib/utils'

type FieldKey = keyof CircuitTimer
type Draft = Record<FieldKey, string>

const FIELDS: { key: FieldKey; label: string; hint: string; placeholder: string; count?: boolean }[] = [
  { key: 'work', label: 'Trabajo', hint: 'Cuánto dura cada ejercicio. Ej: 30, 45\'\', 1\'30', placeholder: "30''" },
  { key: 'rest', label: 'Pausa entre ejercicios', hint: 'De un ejercicio al siguiente', placeholder: "20''" },
  { key: 'rounds', label: 'Vueltas', hint: 'Pasadas por todos los ejercicios', placeholder: '3', count: true },
  { key: 'blockRest', label: 'Macropausa', hint: 'Pausa final, cuando termina el bloque', placeholder: "2'" },
  { key: 'roundRest', label: 'Pausa entre vueltas', hint: 'Vacío: igual que entre ejercicios', placeholder: 'Igual' },
  { key: 'blocks', label: 'Bloques', hint: 'Cuántas veces se repite todo', placeholder: '1', count: true },
]

const DEFAULTS: CircuitTimer = { work: 30, rest: 20, rounds: 3 }

function toDraft(t: CircuitTimer): Draft {
  const out = {} as Draft
  for (const f of FIELDS) {
    const v = t[f.key]
    out[f.key] = v == null ? '' : f.count ? String(v) : secondsText(v)
  }
  return out
}

const parseField = (key: FieldKey, raw: string): number | null =>
  key === 'rounds' || key === 'blocks' ? (/^\d+$/.test(raw.trim()) ? Number(raw) : null) : parseTimerSeconds(raw, key === 'blockRest')

function toTimer(d: Draft): CircuitTimer | null {
  const raw: Record<string, number | null> = {}
  for (const f of FIELDS) raw[f.key] = parseField(f.key, d[f.key])
  return cleanCircuitTimer(raw)
}

/** Tiempos del contador tipo Tabata de un circuito. `null`: el circuito va sin contador. */
export function CircuitTimerFields({
  value,
  exercises,
  onChange,
}: {
  value: CircuitTimer | null
  /** Cuántos ejercicios tiene el circuito, para mostrar cuánto dura. */
  exercises: number
  onChange: (next: CircuitTimer | null) => void
}) {
  const id = useId()
  // Mientras escribe manda el borrador; cuando no hay foco, lo guardado (puede cambiar al copiar otro día).
  const [draft, setDraft] = useState<Draft | null>(null)

  if (!value && !draft) {
    return (
      <Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={() => onChange(DEFAULTS)}>
        <Timer className="h-3.5 w-3.5" aria-hidden /> Agregar contador (Tabata)
      </Button>
    )
  }

  const shown = draft ?? toDraft(value!)
  const invalid = (key: FieldKey) => {
    const t = shown[key].trim()
    if (!t) return key === 'work' || key === 'rounds'
    const n = parseField(key, t)
    return n == null || ((key === 'work' || key === 'rounds' || key === 'blocks') && n < 1)
  }
  const anyInvalid = FIELDS.some((f) => invalid(f.key))

  function edit(key: FieldKey, text: string) {
    const next = { ...shown, [key]: text }
    setDraft(next)
    const timer = toTimer(next)
    // Un dato a medio escribir no pisa lo que ya estaba guardado.
    if (timer && (!text.trim() || parseField(key, text) != null)) onChange(timer)
  }

  return (
    <fieldset
      className="rounded-xl border border-brand-primary/25 p-2.5"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget) && !anyInvalid) setDraft(null)
      }}
    >
      <legend className="sr-only">Contador del circuito</legend>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-2xs font-semibold text-brand-primary">
          <Timer className="h-3.5 w-3.5" aria-hidden /> Contador
          {value && exercises > 0 && !anyInvalid ? (
            <span className="font-medium text-ink-muted">· dura {clockLabel(circuitSeconds(value, exercises))}</span>
          ) : null}
        </span>
        <Button type="button" variant="ghost" size="sm" className="-mr-1" onClick={() => { setDraft(null); onChange(null) }}>
          <X className="h-3.5 w-3.5" aria-hidden /> Quitar
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        {FIELDS.map((f) => {
          const bad = invalid(f.key)
          return (
            <div key={f.key}>
              <label htmlFor={`${id}-${f.key}`} className="mb-0.5 block text-2xs font-medium text-ink-secondary">{f.label}</label>
              <input
                id={`${id}-${f.key}`}
                type="text"
                inputMode={f.count ? 'numeric' : 'text'}
                autoComplete="off"
                placeholder={f.placeholder}
                value={shown[f.key]}
                aria-invalid={bad || undefined}
                aria-describedby={`${id}-${f.key}-hint`}
                onChange={(e) => edit(f.key, e.target.value)}
                className={cn(controlSmClassName, 'w-full px-2', bad && 'border-status-expired')}
              />
              <p id={`${id}-${f.key}-hint`} className={cn('mt-0.5 text-3xs', bad ? 'text-status-expired' : 'text-ink-muted')}>
                {bad ? (f.count ? 'Poné un número, por ejemplo 3' : "Poné un tiempo, por ejemplo 30'' o 1'") : f.hint}
              </p>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
