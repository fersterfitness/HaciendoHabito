import { Button } from '@/components/ui/Button'
import { controlSmClassName } from '@/lib/formControlClasses'
import { useEffect, useRef, useState } from 'react'
import { Trash2, GripVertical, Link2, Unlink, ArrowUp, ArrowDown, ExternalLink, RefreshCw, ChevronDown } from 'lucide-react'
import { IS_V2 } from '@/lib/uiVersion'
import { usePatchSaver } from '@/hooks/usePatchSaver'
import { cn } from '@/lib/utils'
import { type ExerciseMeta, type SeriesPlanEntry, type WeightMode, parseExerciseMeta, buildExerciseTechnicalNotes, barKgOf, perSideKg, totalFromSideKg, weightModeOf, WEIGHT_MODE_LABEL } from '@/lib/routine/exerciseMeta'
import { isMultiarticularExercise } from '@/lib/routine/copyDayPrescriptions'
import { loadsMismatchRm, parsePct, rebaseSeriesPlan, kgFromPct } from '@/lib/routine/rmLoads'
import { TrainingMethodPicker } from '@/components/routines/TrainingMethodPicker'
import type { RoutineExercise, TrainingMethod } from '@/types/database'
import { type ExWithExercise, parseRestToSeconds } from './routineDetailShared'
import { useExerciseLogs } from '@/lib/routine/exerciseLogs'
import { BORG_LABELS, useExerciseFeedback } from '@/lib/routine/studentTrainingLog'
import { formatDate } from '@/lib/utils'
import { COACH_NOTE_MAX, coachNoteKey, saveCoachNote, useCoachNotes } from '@/lib/routine/coachNotes'
import { CoachNoteItemsField } from './CoachNoteItemsField'
import { ActionMenuV2, type ActionMenuItem } from '@/components/v2/ActionMenuV2'
import toast from 'react-hot-toast'

export function ExerciseRow({ exercise, onUpdate, onApplyMethodWeekPlan, onApplyMethodWeekPlanAllDays, onDelete, onMoveUp, onMoveDown, onReplace, rmKg, canCombine, onCombineWithNext, isSeparable, onSeparate }: {
  exercise: ExWithExercise
  onUpdate: (patch: Partial<RoutineExercise>) => void
  /** Aplica el plan por semana del método al mismo ejercicio en todas las semanas. */
  onApplyMethodWeekPlan?: (method: TrainingMethod) => void
  /** Aplica el plan por semana a todas las semanas y todos los días. */
  onApplyMethodWeekPlanAllDays?: (method: TrainingMethod) => void
  onDelete: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  /** Sustituye solo el movimiento del catálogo; mantiene series, reps, etc. */
  onReplace?: () => void
  rmKg?: number
  canCombine?: boolean
  onCombineWithNext?: () => void
  isSeparable?: boolean
  onSeparate?: () => void
}) {
  const studentLogs = useExerciseLogs(exercise.id)
  const studentFeedback = useExerciseFeedback(exercise.id)
  // Local state — updates UI instantly
  const [sets, setSets]           = useState<number | null>(exercise.sets ?? null)
  const [reps, setReps]           = useState(exercise.reps_scheme ?? '')
  const initialMeta = parseExerciseMeta(exercise.technical_notes)
  const [restText, setRestText]   = useState(initialMeta.meta.restText ?? (exercise.rest_seconds !== null ? String(exercise.rest_seconds) : ''))
  const [weight, setWeight]       = useState<number | null>(exercise.weight_kg ?? null)
  // RPE general viejo: ya no se edita (va por serie en la tabla), pero se conserva al guardar.
  const [rpeText]                 = useState(initialMeta.meta.rpeText ?? (exercise.rpe != null ? String(exercise.rpe) : ''))
  const [percent1rm, setPercent1rm] = useState(initialMeta.meta.percent1rm ?? '')
  const [seriesPlan, setSeriesPlan] = useState<SeriesPlanEntry[]>(initialMeta.meta.seriesPlan ?? [])
  const [notes, setNotes]         = useState(initialMeta.userNotes)
  // Feedback nov19 (tanda 3): cómo ve el alumno el peso (el kg cargado es siempre el total).
  const [weightMode, setWeightMode] = useState<WeightMode>(weightModeOf(initialMeta.meta))
  const [barKg, setBarKg]         = useState<number>(barKgOf(initialMeta.meta))
  const [videoUrl, setVideoUrl]   = useState(() => (exercise.video_url ?? '').trim())

  useEffect(() => {
    setVideoUrl((exercise.video_url ?? '').trim())
  }, [exercise.id, exercise.exercise_id, exercise.video_url])

  // v2: lo que se usa poco va plegado; se abre solo si ya tiene algo cargado.
  const [planOpen, setPlanOpen] = useState(
    () => !IS_V2 || (initialMeta.meta.seriesPlan ?? []).some((s) => !!(s.pct?.trim() || s.reps?.trim() || s.rpeRir?.trim())),
  )
  const [moreOpen, setMoreOpen] = useState(
    () => !IS_V2 || !!(initialMeta.meta.percent1rm || (exercise.video_url ?? '').trim() || weightModeOf(initialMeta.meta) !== 'total'),
  )

  const libraryVideo = (exercise.exercise?.video_url ?? '').trim()
  const effectiveVideo = videoUrl || libraryVideo

  /** Cambios de la meta todavía sin guardar: el siguiente campo que se toca tiene que partir de ellos. */
  const pendingMeta = useRef<ExerciseMeta>({})
  /** Los ya enviados que todavía no volvieron en `exercise` (hasta que se redibuja la fila). */
  const sentMeta = useRef<ExerciseMeta>({})
  useEffect(() => {
    sentMeta.current = {}
  }, [exercise.technical_notes])
  // Guarda 600 ms después de la última tecla, o al salir de la celda.
  const { save, flush } = usePatchSaver<Partial<RoutineExercise>>((patch) => {
    sentMeta.current = { ...sentMeta.current, ...pendingMeta.current }
    pendingMeta.current = {}
    onUpdate(patch)
  })
  const hasPercent = percent1rm.trim().length > 0
  const pctNum = hasPercent ? Number(percent1rm) : NaN
  const suggestedWeight =
    rmKg && hasPercent && !Number.isNaN(pctNum)
      ? Math.round(rmKg * (pctNum / 100) * 10) / 10
      : null
  const isMultiarticular = isMultiarticularExercise(exercise.exercise)

  /** Meta persistida en `technical_notes` (incl. circuitNote del circuito); no usar solo `initialMeta` del primer render. */
  function saveMeta(nextMeta: ExerciseMeta, overrides?: Partial<RoutineExercise>, userNotes = notes) {
    pendingMeta.current = { ...pendingMeta.current, ...nextMeta }
    const merged = { ...parseExerciseMeta(exercise.technical_notes).meta, ...sentMeta.current, ...pendingMeta.current }
    const technicalNotes = buildExerciseTechnicalNotes(userNotes, merged)
    save({ technical_notes: technicalNotes || null, ...overrides })
  }

  /** Multiarticulares: edita una serie del plan (%, reps o RPE/RIR); el kg sale del 1RM del alumno. */
  function patchSeriesPlan(idx: number, field: 'pct' | 'reps' | 'rpeRir', value: string) {
    const count = Math.min(Math.max(sets ?? 0, 0), 8)
    const next: SeriesPlanEntry[] = Array.from({ length: count }, (_, i) => ({ ...(seriesPlan[i] ?? {}) }))
    if (!next[idx]) return
    next[idx] = { ...next[idx], [field]: value }
    for (const s of next) {
      const p = parsePct(s.pct)
      const kg = p != null ? kgFromPct(rmKg, p) : null
      s.kg = kg != null ? String(kg) : undefined
    }
    setSeriesPlan(next)
    // Sincroniza «Reps por serie» para guía/registro cuando todas las series tienen reps.
    const patch: Partial<RoutineExercise> = {}
    if (next.length > 0 && next.every((s) => s.reps?.trim())) {
      const joined = next.map((s) => s.reps!.trim()).join(',')
      patch.reps_scheme = joined
      setReps(joined)
    }
    saveMeta(
      { restText: restText || undefined, rpeText: rpeText || undefined, seriesPlan: next },
      patch,
    )
  }

  function onNotesChange(v: string) {
    setNotes(v)
    saveMeta({ restText: restText || undefined, rpeText: rpeText || undefined, percent1rm: percent1rm || undefined }, undefined, v)
  }

  // Rutinas que ya quedaron con los kilos de otro ejercicio (o de un 1RM viejo): se avisa y se arregla con un toque.
  const wrongLoads = loadsMismatchRm({ weightKg: weight, percent1rm, seriesPlan }, rmKg)
  function recalcLoads() {
    const rm = rmKg ?? null
    const next = rebaseSeriesPlan({ seriesPlan }, rm).seriesPlan ?? []
    const nextWeight = weight != null && suggestedWeight != null ? suggestedWeight : weight
    setSeriesPlan(next)
    setWeight(nextWeight)
    saveMeta({ seriesPlan: next }, { weight_kg: nextWeight })
  }

  function seriesTable() {
    if ((sets ?? 0) <= 0) return null
    return (
        <div className="rounded-xl border border-brand-primary/25 bg-brand-primary/5 p-2">
          <p className="mb-1.5 text-3xs font-semibold text-brand-primary">
            Series por porcentaje {rmKg != null ? `· 1RM ${rmKg} kg` : '· sin 1RM en ficha (no calcula kg)'}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-center text-xs">
              <thead>
                <tr>
                  <th className="w-16 px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">Serie</th>
                  {Array.from({ length: Math.min(sets ?? 0, 8) }, (_, i) => (
                    <th key={i} className="px-1 py-0.5 text-3xs font-semibold text-ink-secondary">{i + 1}°</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">% RM</td>
                  {Array.from({ length: Math.min(sets ?? 0, 8) }, (_, i) => (
                    <td key={i} className="px-0.5 py-0.5">
                      <input
                        inputMode="decimal"
                        placeholder="%"
                        className={cn(controlSmClassName, 'w-full px-1 text-center')}
                        value={seriesPlan[i]?.pct ?? ''}
                        onChange={(e) => patchSeriesPlan(i, 'pct', e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">Kg</td>
                  {Array.from({ length: Math.min(sets ?? 0, 8) }, (_, i) => (
                    <td key={i} className="px-0.5 py-0.5">
                      <div className="rounded-md border border-brand-primary/25 bg-brand-primary/10 px-1 py-1 text-xs font-semibold tabular-nums text-brand-primary">
                        {seriesPlan[i]?.kg ?? '—'}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">Reps</td>
                  {Array.from({ length: Math.min(sets ?? 0, 8) }, (_, i) => (
                    <td key={i} className="px-0.5 py-0.5">
                      <input
                        className={cn(controlSmClassName, 'w-full px-1 text-center')}
                        title="Reps, o tiempo: 30´´ = 30 segundos, 1´ = 1 minuto"
                        value={seriesPlan[i]?.reps ?? ''}
                        onChange={(e) => patchSeriesPlan(i, 'reps', e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-1 py-0.5 text-left text-3xs font-semibold uppercase text-ink-muted">RPE/RIR</td>
                  {Array.from({ length: Math.min(sets ?? 0, 8) }, (_, i) => (
                    <td key={i} className="px-0.5 py-0.5">
                      <input
                        placeholder="6o7"
                        className={cn(controlSmClassName, 'w-full px-1 text-center')}
                        value={seriesPlan[i]?.rpeRir ?? ''}
                        onChange={(e) => patchSeriesPlan(i, 'rpeRir', e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-3xs text-ink-muted">
            Si no cargás nada acá, el ejercicio usa los campos comunes (peso / % único).
          </p>
        </div>
    )
  }

  return (
    <div className={cn('bg-surface-card rounded-xl p-3 space-y-2', IS_V2 && 'max-sm:p-2.5')} onBlur={flush}>
      <div className="flex items-center gap-2">
        <GripVertical className={cn('h-3.5 w-3.5 text-ink-muted shrink-0', IS_V2 && 'max-sm:hidden')} />
        <span className="flex-1 text-xs font-semibold text-ink-primary truncate">
          {exercise.exercise?.name ?? 'Ejercicio'}
        </span>
        {IS_V2 && rmKg != null ? (
          <span className="shrink-0 rounded-md bg-surface-elevated px-1.5 py-0.5 text-3xs font-semibold tabular-nums text-ink-secondary" title="1RM del alumno (ficha → Fuerza / calculadora)">
            1RM {rmKg} kg
          </span>
        ) : null}
        {exercise.exercise?.muscle_group && (
          <span className={cn('text-3xs text-ink-muted shrink-0', IS_V2 && 'max-sm:hidden')}>
            {(exercise.exercise.muscle_group as unknown as { name: string }).name}
          </span>
        )}
        <span className={cn('contents', IS_V2 && 'max-sm:hidden')}>
        {isSeparable && (
          <button
            onClick={onSeparate}
            title="Separar del circuito"
            className="text-status-expiring/60 hover:text-status-expiring transition-colors"
          >
            <Unlink className="h-3 w-3" />
          </button>
        )}
        {canCombine && (
          <button
            onClick={onCombineWithNext}
            title="Combinar con siguiente"
            className="text-ink-muted hover:text-brand-primary transition-colors"
          >
            <Link2 className="h-3 w-3" />
          </button>
        )}
        {onReplace && (
          <button
            type="button"
            onClick={onReplace}
            title="Cambiar ejercicio (se mantienen series, reps y prescripción)"
            className="text-ink-muted hover:text-brand-primary transition-colors shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        )}
        <Button variant="ghost" size="iconSm" onClick={onMoveUp} title="Subir" className="-m-1.5 text-ink-muted">
          <ArrowUp className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="iconSm" onClick={onMoveDown} title="Bajar" className="-m-1.5 text-ink-muted">
          <ArrowDown className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="iconSm" onClick={onDelete} className="-m-1.5 text-ink-muted hover:bg-status-expired/10 hover:text-status-expired">
          <Trash2 className="h-3 w-3" />
        </Button>
        </span>
        {IS_V2 ? (
          // En el celular los íconos se comían el nombre del ejercicio: van al menú «…».
          <span className="sm:hidden">
          <ActionMenuV2
            label={`Acciones de ${exercise.exercise?.name ?? 'este ejercicio'}`}
            items={[
              ...(onReplace ? [{ label: 'Cambiar ejercicio', icon: <RefreshCw />, hint: 'Se mantienen series, reps y prescripción', onClick: onReplace }] : []),
              ...(onMoveUp ? [{ label: 'Subir', icon: <ArrowUp />, onClick: onMoveUp }] : []),
              ...(onMoveDown ? [{ label: 'Bajar', icon: <ArrowDown />, onClick: onMoveDown }] : []),
              ...(canCombine && onCombineWithNext ? [{ label: 'Combinar con el siguiente', icon: <Link2 />, onClick: onCombineWithNext }] : []),
              ...(isSeparable && onSeparate ? [{ label: 'Separar del circuito', icon: <Unlink />, onClick: onSeparate }] : []),
              'divider',
              { label: 'Quitar ejercicio', icon: <Trash2 />, danger: true, onClick: onDelete },
            ] satisfies ActionMenuItem[]}
          />
          </span>
        ) : null}
      </div>

      {studentLogs.length > 0 ? <StudentLogLine logs={studentLogs} prescribedKg={exercise.weight_kg} barKg={barKg} /> : null}
      {studentFeedback && (studentFeedback.note || studentFeedback.effort != null) ? (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg bg-pastel-butter px-2.5 py-1.5 text-2xs text-pastel-butter-ink hh-pastel">
          <span className="font-semibold">Dijo el alumno</span>
          {studentFeedback.effort != null ? (
            <span className="tabular-nums" title={`Escala de Borg: ${BORG_LABELS[studentFeedback.effort]}`}>
              Esfuerzo {studentFeedback.effort}/10
            </span>
          ) : null}
          {studentFeedback.note ? <span className="whitespace-pre-line">«{studentFeedback.note}»</span> : null}
        </div>
      ) : null}

      <CoachNoteField exerciseName={exercise.exercise?.name ?? null} exerciseId={exercise.id} />

      {wrongLoads ? (
        <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-status-expired/10 px-2.5 py-1.5 text-2xs text-ink-secondary">
          <span className="min-w-0 flex-1">
            {rmKg != null
              ? `Los kilos por porcentaje no salen del 1RM de este ejercicio (${rmKg} kg).`
              : 'Tiene kilos calculados con otro 1RM: este ejercicio no tiene uno cargado.'}
          </span>
          <Button type="button" variant="secondary" size="sm" onClick={recalcLoads}>
            {rmKg != null ? 'Recalcular' : 'Quitar esos kilos'}
          </Button>
        </div>
      ) : null}

      {IS_V2 ? (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Series</label>
          <input
            type="number" min={0}
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={sets ?? ''}
            onChange={(e) => {
              const v = e.target.value === '' ? null : Number(e.target.value)
              setSets(v); save({ sets: v })
            }}
          />
        </div>
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Reps por serie</label>
          <input
            type="text"
            placeholder="ej: 8 / 6 / 5 · 30´´ · 1´"
            title="Por tiempo: 30´´ son 30 segundos y 1´ es 1 minuto. El alumno lo ve tal cual."
            className={cn(controlSmClassName, 'w-full px-2')}
            value={reps}
            onChange={(e) => { setReps(e.target.value); save({ reps_scheme: e.target.value || null }) }}
          />
        </div>
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Descanso</label>
          <input
            type="text"
            placeholder="20'' / 2'"
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={restText}
            onChange={(e) => {
              const v = e.target.value
              setRestText(v)
              const parsed = parseRestToSeconds(v)
              saveMeta({ restText: v || undefined, rpeText: rpeText || undefined, percent1rm: percent1rm || undefined }, { rest_seconds: parsed })
            }}
          />
        </div>
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Peso kg</label>
          <input
            type="number" min={0}
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={weight ?? ''}
            onChange={(e) => {
              const v = e.target.value === '' ? null : Number(e.target.value)
              setWeight(v); save({ weight_kg: v })
            }}
          />
        </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Series</label>
          <input
            type="number" min={0}
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={sets ?? ''}
            onChange={(e) => {
              const v = e.target.value === '' ? null : Number(e.target.value)
              setSets(v); save({ sets: v })
            }}
          />
        </div>
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Reps por serie</label>
          <input
            type="text"
            placeholder="ej: 8 / 6 / 5 · 30´´ · 1´"
            title="Por tiempo: 30´´ son 30 segundos y 1´ es 1 minuto. El alumno lo ve tal cual."
            className={cn(controlSmClassName, 'w-full px-2')}
            value={reps}
            onChange={(e) => { setReps(e.target.value); save({ reps_scheme: e.target.value || null }) }}
          />
        </div>
        </div>
      )}

      <TrainingMethodPicker
        exercise={exercise}
        onApply={(patch) => {
          if (patch.reps_scheme != null) setReps(patch.reps_scheme)
          if (patch.sets != null) setSets(patch.sets)
          save(patch)
        }}
        onApplyWeekPlan={onApplyMethodWeekPlan}
        onApplyWeekPlanAllDays={onApplyMethodWeekPlanAllDays}
      />

      {IS_V2 ? (
        <input
          className={cn(controlSmClassName, 'w-full px-2')}
          placeholder="Notas para el alumno (las ve en su app)..."
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
        />
      ) : (
      <div className="grid grid-cols-3 gap-1.5">
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Descanso</label>
          <input
            type="text"
            placeholder="20'' / 2'"
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={restText}
            onChange={(e) => {
              const v = e.target.value
              setRestText(v)
              const parsed = parseRestToSeconds(v)
              saveMeta({ restText: v || undefined, rpeText: rpeText || undefined, percent1rm: percent1rm || undefined }, { rest_seconds: parsed })
            }}
          />
        </div>
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">Peso kg</label>
          <input
            type="number" min={0}
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={weight ?? ''}
            onChange={(e) => {
              const v = e.target.value === '' ? null : Number(e.target.value)
              setWeight(v); save({ weight_kg: v })
            }}
          />
        </div>
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">1 RM (100%)</label>
          <div
            className={cn(
              'w-full rounded-lg px-2 py-1.5 border text-xs text-center font-semibold tabular-nums',
              rmKg != null
                ? 'border-brand-primary/35 bg-brand-primary/10 text-brand-primary'
                : 'border-surface-border bg-surface-elevated/50 text-ink-muted',
            )}
            title={
              rmKg != null
                ? '1RM del alumno (ficha → Fuerza / calculadora)'
                : 'Registrá el 1RM en la ficha del alumno (test o Epley)'
            }
          >
            {rmKg != null ? `${rmKg} kg` : '—'}
          </div>
        </div>
      </div>
      )}

      {IS_V2 && (sets ?? 0) > 0 ? (
        <FoldToggle open={planOpen} onToggle={() => setPlanOpen((v) => !v)} label="Plan serie por serie" hint="% RM, reps y RPE/RIR de cada serie" />
      ) : null}
      {IS_V2 && planOpen ? seriesTable() : null}

      {IS_V2 ? (
        <FoldToggle open={moreOpen} onToggle={() => setMoreOpen((v) => !v)} label="Más opciones" hint="% del 1RM, cómo ve el peso y video" />
      ) : null}
      {moreOpen ? (
      <>
      <div className="flex flex-wrap items-end gap-1.5">
        <div className="min-w-[9rem] flex-1">
          <label className="block text-3xs text-ink-muted mb-0.5">El alumno ve el peso</label>
          <select
            className={cn(controlSmClassName, 'w-full px-2')}
            value={weightMode}
            onChange={(e) => {
              const v = e.target.value as WeightMode
              setWeightMode(v)
              saveMeta({ weightMode: v === 'total' ? undefined : v, barKg: v === 'total' ? undefined : barKg })
            }}
          >
            {(Object.keys(WEIGHT_MODE_LABEL) as WeightMode[]).map((m) => (
              <option key={m} value={m}>{WEIGHT_MODE_LABEL[m]}</option>
            ))}
          </select>
        </div>
        {weightMode !== 'total' ? (
          <div className="w-20">
            <label className="block text-3xs text-ink-muted mb-0.5">Barra kg</label>
            <input
              type="number" min={0} max={50} step={0.5}
              title="0 si no hay barra (mancuernas, máquina): por lado es la mitad del total"
              className={cn(controlSmClassName, 'w-full px-2 text-center')}
              value={barKg}
              onChange={(e) => {
                const n = Number(e.target.value)
                const v = e.target.value === '' || !Number.isFinite(n) ? 0 : Math.min(Math.max(n, 0), 50)
                setBarKg(v)
                saveMeta({ weightMode, barKg: v })
              }}
            />
          </div>
        ) : null}
      </div>
      {weightMode !== 'total' ? (
        <p className="text-3xs text-ink-muted -mt-1">
          El peso que cargás es el total.{' '}
          {weight != null && weight > 0
            ? `${weight} kg total = ${perSideKg(weight, barKg)} kg por lado`
            : `Ej.: 100 kg total = ${perSideKg(100, barKg)} kg por lado`}
          {barKg > 0 ? ` (barra de ${barKg} kg).` : ' (sin barra).'}
        </p>
      ) : null}

      {!IS_V2 ? seriesTable() : null}

      <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
        <div>
          <label className="block text-3xs text-ink-muted mb-0.5">% del 1RM</label>
          <input
            type="number"
            min={1}
            max={100}
            placeholder="80"
            className={cn(controlSmClassName, 'w-full px-2 text-center')}
            value={percent1rm}
            onChange={(e) => {
              const v = e.target.value
              setPercent1rm(v)
              const n = Number(v)
              const suggested =
                rmKg && v.trim().length > 0 && !Number.isNaN(n)
                  ? Math.round(rmKg * (n / 100) * 10) / 10
                  : null
              if (isMultiarticular && suggested !== null) {
                setWeight(suggested)
                saveMeta(
                  {
                    restText: restText || undefined,
                    rpeText: rpeText || undefined,
                    percent1rm: v || undefined,
                  },
                  { weight_kg: suggested, percent_rm: pctColumn(v) },
                )
              } else {
                saveMeta({
                  restText: restText || undefined,
                  rpeText: rpeText || undefined,
                  percent1rm: v || undefined,
                }, { percent_rm: pctColumn(v) })
              }
            }}
          />
        </div>
        {!isMultiarticular ? (
          <button
            type="button"
            disabled={!suggestedWeight}
            onClick={() => {
              if (!suggestedWeight) return
              setWeight(suggestedWeight)
              save({ weight_kg: suggestedWeight })
            }}
            className="h-8 px-2.5 rounded-lg border border-surface-border text-2xs text-ink-secondary hover:text-ink-primary disabled:opacity-40"
          >
            {suggestedWeight ? `Aplicar ${suggestedWeight}kg` : rmKg ? 'Ingresá %' : 'Sin 1RM en ficha'}
          </button>
        ) : (
          <p className="h-8 flex items-center text-3xs text-ink-muted px-1">
            {suggestedWeight != null ? `${suggestedWeight} kg` : rmKg ? 'Ingresá %' : '—'}
          </p>
        )}
      </div>
      {rmKg != null && hasPercent && suggestedWeight != null ? (
        <p className="text-3xs text-ink-muted -mt-1">
          {isMultiarticular
            ? `${percent1rm}% de ${rmKg} kg → ${suggestedWeight} kg (carga automática)`
            : `${percent1rm}% de ${rmKg} kg → ${suggestedWeight} kg`}
        </p>
      ) : null}

      {!IS_V2 ? (
        <input
          className={cn(controlSmClassName, 'w-full px-2')}
          placeholder="Notas para el alumno (las ve en su app)..."
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
        />
      ) : null}
      <div>
        <label className="block text-3xs text-ink-muted mb-0.5">Video demostración (URL)</label>
        <input
          className={cn(controlSmClassName, 'w-full px-2')}
          placeholder={libraryVideo ? `Vacío → se usa el de la biblioteca` : 'https://youtube.com/...'}
          value={videoUrl}
          onChange={(e) => {
            const v = e.target.value
            setVideoUrl(v)
            save({ video_url: v.trim() ? v.trim() : null })
          }}
        />
        {libraryVideo ? (
          <p className="mt-1 text-3xs text-ink-muted leading-snug">
            Biblioteca:{' '}
            <a
              href={libraryVideo}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-brand-primary hover:underline"
            >
              {libraryVideo.slice(0, 48)}
              {libraryVideo.length > 48 ? '…' : ''}
              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
            </a>
          </p>
        ) : null}
        {effectiveVideo ? (
          <a
            href={effectiveVideo.startsWith('http') ? effectiveVideo : `https://${effectiveVideo}`}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-3xs font-medium text-brand-primary hover:underline"
          >
            Abrir video en navegador
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
      </>
      ) : null}
    </div>
  )
}

/** El % también va en su columna (la lee el link del alumno); fuera de lo que acepta la base, queda vacía. */
function pctColumn(raw: string): number | null {
  const n = parsePct(raw)
  return n != null && n <= 200 ? n : null
}

/** v2 · Botón para plegar una sección del ejercicio. */
function FoldToggle({ open, onToggle, label, hint }: { open: boolean; onToggle: () => void; label: string; hint: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onToggle}
      aria-expanded={open}
      className="h-auto w-full justify-start px-0 py-0.5 text-left text-2xs hover:bg-transparent"
    >
      <ChevronDown className={cn('h-3 w-3 shrink-0 transition-transform', !open && '-rotate-90')} aria-hidden />
      <span className="font-semibold">{label}</span>
      {!open ? <span className="truncate text-ink-muted max-sm:hidden">· {hint}</span> : null}
    </Button>
  )
}

/**
 * Feedback nov19 (tanda 4): nota para el alumno en este ejercicio. Al alumno le aparece en el link (en esta y en
 * las semanas que repiten el ejercicio) hasta que la oculta. Solo con la migración 20261125120000.
 */
function CoachNoteField({ exerciseName, exerciseId }: { exerciseName: string | null; exerciseId: string }) {
  const ctx = useCoachNotes()
  const key = coachNoteKey(exerciseName)
  const saved = ctx && key ? ctx.notes[key] : undefined
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(saved?.note ?? '')
  const [busy, setBusy] = useState(false)
  // Feedback nov24: con la migración nueva las notas son por semana y pueden ser varias. La nota vieja
  // (por nombre, en todas las semanas) se sigue mostrando para poder editarla o borrarla.
  // Feedback 12/12 (6): en el ejercicio ya no se agregan notas nuevas por acá; va todo en las notas de abajo
  // (las ve el alumno y también se pueden poner en las preestablecidas). Las que ya estaban se siguen viendo.
  if (ctx?.items && !open && !saved) return <CoachNoteItemsField target={{ exerciseId }} canAdd={false} />
  if (!ctx || !key) return null

  async function save() {
    if (!ctx) return
    setBusy(true)
    try {
      const note = await saveCoachNote(ctx.ownerId, ctx.studentId, key, draft)
      ctx.onSaved(key, note)
      toast.success(note ? 'Nota guardada: el alumno la ve en su link' : 'Nota borrada')
      setOpen(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar la nota')
    }
    setBusy(false)
  }

  if (!open)
    return saved ? (
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg bg-surface-elevated px-2.5 py-1.5 text-2xs text-ink-secondary">
        <span className="font-semibold text-ink-primary">Nota para el alumno</span>
        <span className="whitespace-pre-line">«{saved.note}»</span>
        <span className="text-ink-muted">{saved.dismissed_at ? `· la ocultó el ${formatDate(saved.dismissed_at, 'd MMM')}` : '· la está viendo'}</span>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => { setDraft(saved.note); setOpen(true) }}>
          Editar
        </Button>
        {ctx.items ? (
          <div className="basis-full">
            <CoachNoteItemsField target={{ exerciseId }} canAdd={false} />
          </div>
        ) : null}
      </div>
    ) : null

  return (
    <div className="space-y-1 rounded-lg border border-surface-border p-2">
      <label className="block text-3xs text-ink-muted">
        Nota para el alumno · le aparece en este ejercicio hasta que la oculte (vacía = borrarla)
      </label>
      <textarea
        rows={2}
        maxLength={COACH_NOTE_MAX}
        autoFocus
        className={cn(controlSmClassName, 'w-full px-2 py-1.5')}
        placeholder="Ej.: la próxima subí 2,5 kg y cuidá bajar lento"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
        <Button size="sm" onClick={() => void save()} loading={busy}>Guardar nota</Button>
      </div>
    </div>
  )
}

function kg(n: number): string {
  return (Math.round(n * 10) / 10).toString().replace('.', ',')
}

/** Lo que anotó el alumno desde el link, al lado de lo indicado. */
function StudentLogLine({ logs, prescribedKg, barKg }: { logs: { set_number: number; weight_kg: number | null; reps?: number | null; completed?: boolean; weight_mode?: 'total' | 'lado' | null; updated_at: string }[]; prescribedKg: number | null; barKg: number }) {
  const withKg = logs.filter((l) => l.weight_kg != null)
  // Lo anotado por lado se pasa a total para compararlo con lo indicado.
  const totalOf = (l: { weight_kg: number | null; weight_mode?: 'total' | 'lado' | null }) =>
    l.weight_mode === 'lado' ? totalFromSideKg(l.weight_kg!, barKg) : l.weight_kg!
  const completed = logs.filter((l) => l.completed ?? (l.weight_kg != null || l.reps != null))
  // Por serie: «60 kg × 8», «60 kg» o «× 8».
  const perSet = logs
    .filter((l) => l.weight_kg != null || l.reps != null)
    .map((l) => [l.weight_kg != null ? `${kg(l.weight_kg)} kg${l.weight_mode === 'lado' ? ' por lado' : ''}` : '', l.reps != null ? `× ${l.reps}` : ''].filter(Boolean).join(' '))
  if (withKg.length === 0 && completed.length === 0) return null
  const last = logs.reduce((a, l) => (l.updated_at > a ? l.updated_at : a), logs[0]!.updated_at)
  const top = withKg.length ? Math.max(...withKg.map(totalOf)) : null
  const diff = top != null && prescribedKg != null && prescribedKg > 0 ? top - prescribedKg : null
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-status-ok/10 px-2.5 py-1.5 text-2xs text-ink-secondary">
      <span className="font-semibold text-status-ok-ink">Anotó el alumno</span>
      <span className="tabular-nums text-ink-primary">
        {completed.length} {completed.length === 1 ? 'serie completada' : 'series completadas'}
        {perSet.length ? ` · ${perSet.join(' · ')}` : ' · sin kilos ni reps registrados'}
      </span>
      {diff != null && diff !== 0 ? (
        <span className="tabular-nums text-ink-muted">
          ({diff > 0 ? '+' : '−'}{kg(Math.abs(diff))} kg vs. lo indicado)
        </span>
      ) : null}
      <span className="ml-auto text-ink-muted">{formatDate(last, "d MMM")}</span>
    </div>
  )
}
