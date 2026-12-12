import { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { confirmDialog } from '@/components/ui/dialogs'
import { controlSmClassName } from '@/lib/formControlClasses'
import { cn, formatDate } from '@/lib/utils'
import {
  COACH_NOTE_MAX,
  addCoachNoteItem,
  deleteCoachNoteItem,
  noteItemsFor,
  updateCoachNoteItem,
  useCoachNotes,
  type CoachNoteTarget,
} from '@/lib/routine/coachNotes'

/**
 * Feedback nov24 (tanda 2): notas para el alumno de un ejercicio de esta semana o de un circuito. Puede haber
 * varias; cada una muestra si el alumno ya marcó «Lo vi». Solo con la migración 20261127130000.
 */
export function CoachNoteItemsField({ target, label = 'Nota para el alumno', canAdd = true }: { target: CoachNoteTarget; label?: string; canAdd?: boolean }) {
  const ctx = useCoachNotes()
  // `null` = cerrado; '' = nota nueva; id = editando esa.
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  // Feedback 04/12: la nota puede ser solo de esta semana o quedar fija en todas (se copia a cada semana).
  const [allWeeks, setAllWeeks] = useState(false)
  if (!ctx || !ctx.items) return null
  const items = noteItemsFor(ctx.items, target)
  const siblings = ctx.siblings?.(target) ?? []
  /** Copias de la nota (mismo texto) en el mismo ejercicio de las otras semanas. */
  const copiesOf = (note: string) => siblings.flatMap((t) => noteItemsFor(ctx.items, t).filter((n) => n.note.trim() === note.trim()))

  async function save() {
    if (!ctx || editing === null) return
    setBusy(true)
    try {
      if (editing) {
        const before = items.find((n) => n.id === editing)
        const copies = allWeeks && before ? copiesOf(before.note) : []
        ctx.onItemSaved(await updateCoachNoteItem(editing, draft))
        for (const c of copies) ctx.onItemSaved(await updateCoachNoteItem(c.id, draft))
        if (allWeeks && before) {
          // Semanas donde todavía no estaba: se agrega.
          const have = new Set(copies.map((c) => ('exerciseId' in target ? c.exercise_id : c.day_id)))
          for (const t of siblings) {
            const key = 'exerciseId' in t ? t.exerciseId : t.dayId
            if (!have.has(key)) ctx.onItemSaved(await addCoachNoteItem(ctx.ownerId, ctx.studentId, t, draft))
          }
        }
      } else {
        ctx.onItemSaved(await addCoachNoteItem(ctx.ownerId, ctx.studentId, target, draft))
        if (allWeeks) for (const t of siblings) ctx.onItemSaved(await addCoachNoteItem(ctx.ownerId, ctx.studentId, t, draft))
      }
      toast.success(allWeeks && siblings.length ? `Nota guardada en ${siblings.length + 1} semanas: el alumno la ve en su link` : 'Nota guardada: el alumno la ve en su link')
      setEditing(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar la nota')
    }
    setBusy(false)
  }

  async function remove(id: string) {
    if (!ctx) return
    const n = items.find((x) => x.id === id)
    const copies = n ? copiesOf(n.note) : []
    let all = false
    if (copies.length) {
      all = await confirmDialog({
        title: '¿Borrarla también de las otras semanas?',
        description: `La misma nota está en ${copies.length} ${copies.length === 1 ? 'semana más' : 'semanas más'}. «Cancelar» la borra solo de esta.`,
        confirmLabel: 'Borrar de todas',
      })
    }
    setBusy(true)
    try {
      for (const x of [id, ...(all ? copies.map((c) => c.id) : [])]) {
        await deleteCoachNoteItem(x)
        ctx.onItemDeleted(x)
      }
      toast.success(all ? 'Nota borrada de todas las semanas' : 'Nota borrada')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo borrar la nota')
    }
    setBusy(false)
  }

  const editor = (
    <div className="space-y-1 rounded-lg border border-surface-border p-2">
      <label className="block text-3xs text-ink-muted">{label} · el alumno marca «Lo vi»</label>
      <textarea
        rows={2}
        maxLength={COACH_NOTE_MAX}
        autoFocus
        className={cn(controlSmClassName, 'w-full px-2 py-1.5')}
        placeholder="Ej.: la próxima subí 2,5 kg y cuidá bajar lento"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {siblings.length ? (
          <span className="mr-auto inline-flex rounded-lg border border-surface-border p-0.5 text-3xs">
            <Button variant={allWeeks ? 'ghost' : 'soft'} size="sm" className="h-6 px-2 text-3xs" onClick={() => setAllWeeks(false)}>Solo esta semana</Button>
            <Button variant={allWeeks ? 'soft' : 'ghost'} size="sm" className="h-6 px-2 text-3xs" onClick={() => setAllWeeks(true)}>Fija en todas ({siblings.length + 1})</Button>
          </span>
        ) : null}
        <Button variant="ghost" size="sm" onClick={() => setEditing(null)} disabled={busy}>Cancelar</Button>
        <Button size="sm" onClick={() => void save()} loading={busy} disabled={!draft.trim()}>Guardar nota</Button>
      </div>
    </div>
  )

  return (
    <div className="space-y-1">
      {items.map((n) =>
        editing === n.id ? (
          <div key={n.id}>{editor}</div>
        ) : (
          <div key={n.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg bg-surface-elevated px-2.5 py-1.5 text-2xs text-ink-secondary">
            <span className="font-semibold text-ink-primary">{label}</span>
            <span className="whitespace-pre-line">«{n.note}»</span>
            {copiesOf(n.note).length ? <span className="text-ink-muted">· en {copiesOf(n.note).length + 1} semanas</span> : null}
            <span className={n.seen_at ? 'text-status-active' : 'text-ink-muted'}>
              {n.seen_at ? `· la vio el ${formatDate(n.seen_at, 'd MMM')}` : '· todavía no la vio'}
            </span>
            <span className="ml-auto flex gap-1">
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setDraft(n.note); setAllWeeks(copiesOf(n.note).length > 0); setEditing(n.id) }}>Editar</Button>
              <Button variant="ghost" size="sm" disabled={busy} className="text-ink-muted hover:text-status-expired" onClick={() => void remove(n.id)}>Borrar</Button>
            </span>
          </div>
        ),
      )}
      {editing === '' ? (
        editor
      ) : !canAdd ? null : (
        <Button variant="ghost" size="sm" className="self-start text-ink-muted" onClick={() => { setDraft(''); setAllWeeks(false); setEditing('') }}>
          + {label}
        </Button>
      )}
    </div>
  )
}
