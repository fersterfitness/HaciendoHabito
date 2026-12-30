import { controlSmClassName } from '@/lib/formControlClasses'
import { useEffect, useState } from 'react'
import { Plus, Trash2, GripVertical, ChevronDown, ChevronRight, Check, Copy, ArrowUp, ArrowDown, Droplets } from 'lucide-react'
import { usePatchSaver } from '@/hooks/usePatchSaver'
import { Textarea } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { appFocusRingClassName } from '@/lib/appFocusRingClasses'
import { blockColor, blockTypeLabel, type BlockTypeId } from '@/lib/macrocycle/macrocycle'
import { findPhaseType, usePhaseTypes } from '@/lib/macrocycle/phaseTypes'
import { IS_V2 } from '@/lib/uiVersion'
import { ActionMenuV2 } from '@/components/v2/ActionMenuV2'
import type { StudentRmLookup } from '@/lib/routine/studentRmLookup'
import type { CyclePhaseInfo } from '@/lib/routine/menstrualCyclePlanning'
import type { RoutineBlock, RoutineDay, RoutineExercise, TrainingMethod } from '@/types/database'
import { type BlockWithDays, type CircuitMetaPatch, CYCLE_PHASE_CLASSES } from './routineDetailShared'
import { DayCard } from './DayCard'
import { CheckinAverages } from '@/components/routines/CheckinAverages'

export function BlockCard({
  block, allBlocks, expanded, expandedDays, showCopyMenu, stripeIndex = 0, cyclePhases = [],
  checkInWeekNumber = null, checkInFinished = false,
  onToggle, onToggleDay, onUpdateBlock, onCascadeWeekStart, onDeleteBlock, onMoveBlock, onAddDay,
  onUpdateDay, onDeleteDay, onDuplicateDay, onCopyDayToWeek, onMoveDay, onAddExercise, onPastePreset, onReplaceExercise, onUpdateExercise, onApplyMethodWeekPlan, onApplyMethodWeekPlanAllDays, onApplyMethodToMany, onCircuitMetaChange, onDeleteExercise, onMoveExercise,
  onOpenCopyMenu, onCloseCopyMenu, onCopyTo, onCopyDayPrescription, rmLookup, onPhaseChange,
}: {
  block: BlockWithDays; allBlocks: BlockWithDays[]; expanded: boolean
  /** Color de fondo alternado por semana (0 = gris, 1 = naranja suave). */
  stripeIndex?: number
  /** Semana marcada en el último check-in semanal del alumno. */
  checkInWeekNumber?: number | null
  checkInFinished?: boolean
  /** Fases del ciclo menstrual que abarca esta semana (solo entrenador). */
  cyclePhases?: CyclePhaseInfo[]
  expandedDays: Set<string>; showCopyMenu: boolean
  onToggle: () => void; onToggleDay: (id: string) => void
  onUpdateBlock: (patch: Partial<RoutineBlock>) => void
  onCascadeWeekStart: (startDate: string) => void
  onDeleteBlock: () => void; onMoveBlock: (direction: 'up' | 'down') => void; onAddDay: () => void
  onUpdateDay: (dayId: string, patch: Partial<RoutineDay>) => void
  onDeleteDay: (dayId: string) => void; onDuplicateDay: (dayId: string) => void
  onCopyDayToWeek: (dayId: string, targetBlockId: string) => void
  onMoveDay: (dayId: string, direction: 'up' | 'down') => void
  onAddExercise: (dayId: string) => void
  onPastePreset: (dayId: string) => void
  onReplaceExercise: (dayId: string, routineExerciseId: string) => void
  onUpdateExercise: (dayId: string, exId: string, patch: Partial<RoutineExercise>) => void | Promise<unknown>
  onApplyMethodWeekPlan: (sourceEx: RoutineExercise, method: TrainingMethod) => void | Promise<void>
  onApplyMethodWeekPlanAllDays: (sourceEx: RoutineExercise, method: TrainingMethod) => void | Promise<void>
  onApplyMethodToMany: (dayId: string, exIds: string[], method: TrainingMethod, allWeeks: boolean) => Promise<boolean>
  onCircuitMetaChange: (dayId: string, groupId: number, patch: CircuitMetaPatch) => void
  onDeleteExercise: (dayId: string, exId: string) => void; onMoveExercise: (dayId: string, exId: string, direction: 'up' | 'down') => void
  onOpenCopyMenu: () => void; onCloseCopyMenu: () => void; onCopyTo: (targetId: string) => void
  onCopyDayPrescription: (sourceDayId: string, targetDayIds: string[], includeDayMeta: boolean) => void | Promise<void>
  rmLookup: StudentRmLookup
  /** Fase del macrociclo de la semana (se refleja en el calendario; el alumno no la ve). */
  onPhaseChange?: (phase: BlockTypeId | null) => void | Promise<void>
}) {
  const [showDelete, setShowDelete] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [name, setName] = useState(block.name)
  const [blockNotes, setBlockNotes] = useState(block.notes ?? '')
  const { save: saveBlockNotes, flush: flushBlockNotes } = usePatchSaver(onUpdateBlock)
  const otherBlocks = allBlocks.filter((b) => b.id !== block.id)
  const weekN = (stripeIndex ?? 0) + 1
  const weekDone = checkInFinished || (checkInWeekNumber != null && weekN <= checkInWeekNumber)
  const weekCurrent = !checkInFinished && checkInWeekNumber === weekN
  const phaseTypes = usePhaseTypes()
  const phaseLabel = blockTypeLabel(block.phase_type)
  const phaseColor = phaseLabel ? blockColor(block.phase_type, null) : null
  /** v2 · La semana se lee por defecto; fechas, fase y aclaración se editan con «Editar». */
  const [editing, setEditing] = useState(false)
  const showEditFields = !IS_V2 || editing
  /** v2 · Una fase vieja (p. ej. «Descarga») aparece como opción marcada en vez de quedar sin opción. */
  const legacyPhase = IS_V2 && block.phase_type && !phaseTypes.some((t) => t.id === block.phase_type) ? findPhaseType(block.phase_type) : undefined
  const pickerTypes = legacyPhase ? [...phaseTypes, legacyPhase] : phaseTypes

  useEffect(() => {
    setBlockNotes(block.notes ?? '')
  }, [block.id, block.notes])

  return (
    <div
      id={`routine-week-${block.id}`}
      onBlur={flushBlockNotes}
      className={cn(
        'scroll-mt-20 rounded-2xl border overflow-hidden shadow-sm',
        stripeIndex % 2 === 0
          ? 'border-surface-border bg-surface-card'
          : 'border-surface-border bg-surface-elevated/40',
      )}
      style={phaseColor ? { borderLeftColor: phaseColor, borderLeftWidth: 4 } : undefined}
    >
      <div
        className="flex items-center gap-2 px-3 py-3 cursor-pointer select-none hover:bg-surface-elevated transition-colors sm:gap-3 sm:px-4"
        onClick={onToggle}
      >
        <span
          title={weekCurrent ? 'Semana actual según el check-in' : weekDone ? 'Semana ya marcada en el check-in' : `Semana ${weekN}`}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-3xs font-semibold tabular-nums text-white',
            weekDone ? 'bg-emerald-600' : 'bg-brand-primary',
            weekCurrent && 'ring-2 ring-brand-primary/70 ring-offset-1 ring-offset-surface-card',
          )}
        >
          S{weekN}
          {weekDone ? <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden /> : null}
        </span>
        <GripVertical className="hidden h-4 w-4 shrink-0 text-ink-muted sm:block" />

        {editingName ? (
          <input
            autoFocus
            className={cn(controlSmClassName, 'flex-1 text-sm font-semibold px-2')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => { onUpdateBlock({ name }); setEditingName(false) }}
            onKeyDown={(e) => { if (e.key === 'Enter') { onUpdateBlock({ name }); setEditingName(false) } }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className="whitespace-nowrap text-sm font-semibold text-ink-primary hover:text-brand-primary transition-colors"
              onDoubleClick={(e) => { e.stopPropagation(); setEditingName(true) }}
            >
              {block.name}
            </span>
            {phaseLabel && phaseColor ? (
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-3xs font-semibold text-ink-secondary"
                style={{ borderColor: phaseColor }}
                title="Fase del macrociclo (solo vos la ves)"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: phaseColor }} aria-hidden />
                {phaseLabel}
              </span>
            ) : null}
            {weekCurrent ? (
              <span className="whitespace-nowrap rounded-full bg-brand-primary/15 px-2 py-0.5 text-3xs font-semibold text-brand-primary">
                Semana actual
              </span>
            ) : null}
            </div>
            {(block.start_date || block.end_date) && (
              <p className="mt-0.5 whitespace-nowrap text-3xs tabular-nums text-ink-muted">
                {block.start_date ? new Date(`${block.start_date}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) : '?'}
                {' → '}
                {block.end_date ? new Date(`${block.end_date}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) : '?'}
              </p>
            )}
            {cyclePhases.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {cyclePhases.map((p) => (
                  <span
                    key={p.phase}
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 text-3xs font-semibold ',
                      CYCLE_PHASE_CLASSES[p.color].chip,
                    )}
                  >
                    {p.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        )}

        <span className="hidden whitespace-nowrap text-xs text-ink-muted sm:inline">{block.days.length} días</span>
        {expanded ? <ChevronDown className="h-4 w-4 text-ink-muted" /> : <ChevronRight className="h-4 w-4 text-ink-muted" />}

        {IS_V2 ? (
          <>
            <Button
              type="button"
              variant={editing ? 'primary' : 'soft'}
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                if (!expanded) onToggle()
                setEditing((v) => !v)
              }}
              aria-pressed={editing}
              className="shrink-0 rounded-full"
            >
              {editing ? 'Listo' : 'Editar'}
            </Button>
            <ActionMenuV2
              label={`Acciones de ${block.name}`}
              items={[
                { heading: 'Copiar los días a…' },
                ...(otherBlocks.length
                  ? otherBlocks.map((b) => ({ label: b.name, icon: <Copy />, onClick: () => onCopyTo(b.id) }))
                  : [{ label: 'No hay otras semanas', disabled: true, onClick: () => undefined }]),
                'divider',
                { label: 'Subir semana', icon: <ArrowUp />, onClick: () => onMoveBlock('up') },
                { label: 'Bajar semana', icon: <ArrowDown />, onClick: () => onMoveBlock('down') },
                'divider',
                { label: 'Borrar semana', icon: <Trash2 />, danger: true, onClick: () => setShowDelete(true) },
              ]}
            />
          </>
        ) : (
          <>
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button title="Copiar días a otra semana" aria-label="Copiar días a otra semana" type="button" onClick={onOpenCopyMenu} className={cn('hh-hit rounded-md p-1 text-ink-muted transition-colors hover:text-brand-primary', appFocusRingClassName)}>
                <Copy className="h-3.5 w-3.5" />
              </button>
              {showCopyMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={onCloseCopyMenu} />
                  <div className="absolute right-0 top-6 z-40 bg-surface-card border border-surface-border rounded-xl shadow-lg min-w-[160px] py-1 overflow-hidden">
                    <p className="px-3 py-1.5 text-3xs font-semibold text-ink-muted ">Copiar días a…</p>
                    {otherBlocks.length === 0
                      ? <p className="px-3 py-2 text-xs text-ink-muted">No hay otras semanas</p>
                      : otherBlocks.map((b) => (
                          <button key={b.id} type="button" onClick={() => onCopyTo(b.id)} className={cn('w-full rounded-sm px-3 py-2 text-left text-xs text-ink-primary transition-colors hover:bg-surface-elevated', appFocusRingClassName)}>
                            {b.name}
                          </button>
                        ))
                    }
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onMoveBlock('up') }}
              title="Mover semana arriba"
              aria-label="Mover semana arriba"
              className={cn('hh-hit rounded-md p-1 text-ink-muted transition-colors hover:text-ink-primary', appFocusRingClassName)}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onMoveBlock('down') }}
              title="Mover semana abajo"
              aria-label="Mover semana abajo"
              className={cn('hh-hit rounded-md p-1 text-ink-muted transition-colors hover:text-ink-primary', appFocusRingClassName)}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>

            <button type="button" onClick={(e) => { e.stopPropagation(); setShowDelete(true) }} title="Borrar semana" aria-label="Borrar semana" className={cn('hh-hit rounded-md p-1 text-ink-muted transition-colors hover:text-status-expired', appFocusRingClassName)}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>

      {expanded && (
        <div className={cn('px-4 pb-4 space-y-3', IS_V2 && 'max-sm:px-2 max-sm:pb-2')}>
          {cyclePhases.length > 0 ? (
            <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
              {cyclePhases.map((p) => (
                <div
                  key={p.phase}
                  className={cn(
                    'flex gap-2 rounded-xl px-3 py-2.5 text-xs',
                    CYCLE_PHASE_CLASSES[p.color].panel,
                  )}
                >
                  <Droplets className="h-4 w-4 shrink-0 mt-0.5" aria-hidden />
                  <p className="leading-snug">
                    <span className="font-semibold ">{p.label}</span>
                    {' · '}
                    {p.description}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
          {/* Fechas del bloque (v2: solo al editar; en lectura van en la cabecera) */}
          {showEditFields ? (
          <div className="grid grid-cols-2 gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
            <div>
              <label htmlFor={`block-start-${block.id}`} className="block text-3xs text-ink-muted mb-1 ">Fecha inicio</label>
              <input
                id={`block-start-${block.id}`}
                type="date"
                className={cn(
                  'w-full rounded-lg border border-surface-border bg-surface-elevated px-2 py-1.5 text-xs text-ink-primary',
                  appFocusRingClassName,
                  'focus-visible:border-brand-primary',
                )}
                value={block.start_date ?? ''}
                onChange={(e) => {
                  const v = e.target.value
                  if (v) onCascadeWeekStart(v)
                  else onUpdateBlock({ start_date: null })
                }}
              />
            </div>
            <div>
              <label htmlFor={`block-end-${block.id}`} className="block text-3xs text-ink-muted mb-1 ">Fecha fin</label>
              <input
                id={`block-end-${block.id}`}
                type="date"
                className={cn(
                  'w-full rounded-lg border border-surface-border bg-surface-elevated px-2 py-1.5 text-xs text-ink-primary',
                  appFocusRingClassName,
                  'focus-visible:border-brand-primary',
                )}
                value={block.end_date ?? ''}
                onChange={(e) => onUpdateBlock({ end_date: e.target.value || null })}
              />
              <p className="mt-0.5 text-3xs text-ink-muted">Editable manualmente</p>
            </div>
          </div>
          ) : null}

          {onPhaseChange && showEditFields ? (
            <div className="pt-1" onClick={(e) => e.stopPropagation()}>
              <label className="block text-3xs text-ink-muted mb-1 ">Fase del macrociclo · se marca en el calendario (el alumno no la ve)</label>
              <div className="flex flex-wrap gap-1.5">
                {pickerTypes.map((t) => {
                  const active = block.phase_type === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void onPhaseChange(active ? null : t.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors',
                        active ? 'font-semibold text-ink-primary' : 'border-surface-border text-ink-secondary hover:text-ink-primary',
                        appFocusRingClassName,
                      )}
                      style={active ? { borderColor: t.color, background: `${t.color}26` } : undefined}
                      aria-pressed={active}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* Aclaración general: reemplazada por la fase; se muestra solo si la semana ya tenía texto. */}
          {(blockNotes || block.notes) && !showEditFields ? (
            <p className="whitespace-pre-wrap rounded-xl bg-surface-elevated/60 px-3 py-2 text-xs leading-relaxed text-ink-secondary">{blockNotes}</p>
          ) : null}
          {(blockNotes || block.notes) && showEditFields ? (
          <div className="pt-1" onClick={(e) => e.stopPropagation()}>
            <label className="block text-3xs text-ink-muted mb-1 ">Aclaración general del bloque</label>
            <Textarea
              placeholder="Ej: Intermitente HIIT corto 20x20'' x 4 vueltas. Descanso entre vueltas: 3'."
              rows={5}
              value={blockNotes}
              onChange={(e) => {
                const v = e.target.value
                setBlockNotes(v)
                saveBlockNotes({ notes: v || null })
              }}
              className="min-h-[6.5rem] resize-y text-xs leading-relaxed whitespace-pre-wrap"
            />
          </div>
          ) : null}

          <CheckinAverages dayIds={block.days.map((d) => d.id)} label="Promedio de la semana" />

          {block.days.map((day) => (
            <DayCard
              key={day.id}
              day={day}
              expanded={expandedDays.has(day.id)}
              onToggle={() => onToggleDay(day.id)}
              onUpdateDay={(patch) => onUpdateDay(day.id, patch)}
              onDeleteDay={() => onDeleteDay(day.id)}
              onDuplicateDay={() => onDuplicateDay(day.id)}
              otherWeeks={otherBlocks.map((b) => ({ id: b.id, name: b.name }))}
              onCopyDayToWeek={(targetId) => onCopyDayToWeek(day.id, targetId)}
              onMoveDay={(direction) => onMoveDay(day.id, direction)}
              onAddExercise={() => onAddExercise(day.id)}
              onPastePreset={() => onPastePreset(day.id)}
              onReplaceExercise={(routineExerciseId) => onReplaceExercise(day.id, routineExerciseId)}
              onUpdateExercise={(exId, patch) => onUpdateExercise(day.id, exId, patch)}
              onApplyMethodWeekPlan={onApplyMethodWeekPlan}
              onApplyMethodWeekPlanAllDays={onApplyMethodWeekPlanAllDays}
              onApplyMethodToMany={(exIds, method, allWeeks) => onApplyMethodToMany(day.id, exIds, method, allWeeks)}
              weeks={otherBlocks.length + 1}
              onCircuitMetaChange={(groupId, patch) => onCircuitMetaChange(day.id, groupId, patch)}
              onDeleteExercise={(exId) => onDeleteExercise(day.id, exId)}
              onMoveExercise={(exId, direction) => onMoveExercise(day.id, exId, direction)}
              siblingDays={block.days.filter((d) => d.id !== day.id).map((d) => ({ id: d.id, day_name: d.day_name }))}
              onCopyPrescription={(targetIds, includeDayMeta) =>
                onCopyDayPrescription(day.id, targetIds, includeDayMeta)}
              rmLookup={rmLookup}
            />
          ))}
          <button
            onClick={onAddDay}
            className="w-full flex items-center justify-center gap-2 text-xs text-ink-muted hover:text-brand-primary py-2 border border-dashed border-surface-border rounded-xl hover:border-brand-primary/50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar día
          </button>
        </div>
      )}

      <ConfirmDialog
        open={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={onDeleteBlock}
        title={`¿Eliminar "${block.name}"?`}
        description="Se eliminarán todos los días y ejercicios de esta semana."
        confirmLabel="Eliminar"
      />
    </div>
  )
}
