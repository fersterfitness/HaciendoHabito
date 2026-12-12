import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FileDown, NotebookPen } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/lib/supabase'
import { controlSmClassName } from '@/lib/formControlClasses'
import { cn } from '@/lib/utils'

const MAX = 8000

/**
 * Feedback 12/12 (8): machete del alumno. Aclaraciones generales de la rutina (cómo calentar, qué es RIR,
 * cómo anotar los kilos…). El alumno lo ve en su link en «Machete» y se puede bajar en PDF para mandarlo.
 * Se guarda al salir del campo. Sin la migración 20261212130000 avisa y no rompe nada.
 */
export function StudentGuideCard({
  routineId,
  value,
  routineName,
  studentName,
  onSaved,
}: {
  routineId: string
  value: string | null | undefined
  routineName: string
  studentName?: string | null
  onSaved: (v: string | null) => void
}) {
  const [open, setOpen] = useState(!!value?.trim())
  const [draft, setDraft] = useState(value ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => setDraft(value ?? ''), [value])

  async function save() {
    const next = draft.trim() || null
    if (next === (value?.trim() || null)) return
    const { error } = await supabase.from('routines').update({ student_guide: next }).eq('id', routineId)
    if (error) {
      toast.error(/student_guide/.test(error.message) ? 'Falta correr la migración 20261212130000_machete_alumno.sql' : error.message)
      return
    }
    onSaved(next)
    toast.success(next ? 'Machete guardado: el alumno lo ve en su link' : 'Machete borrado')
  }

  async function pdf() {
    if (!draft.trim()) return
    setBusy(true)
    try {
      const { downloadStudentGuidePdf } = await import('@/lib/routine/downloadStudentGuidePdf')
      await downloadStudentGuidePdf({ routineName, studentName, guide: draft })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo armar el PDF')
    }
    setBusy(false)
  }

  if (!open)
    return (
      <Button variant="ghost" size="sm" className="self-start text-ink-secondary" onClick={() => setOpen(true)}>
        <NotebookPen className="h-3.5 w-3.5" aria-hidden /> Agregar machete del alumno
      </Button>
    )

  return (
    <div className="w-full space-y-1.5 border-t border-surface-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <NotebookPen className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
        <span className="text-xs font-semibold text-ink-primary">Machete del alumno</span>
        <span className="text-2xs text-ink-muted">lo ve en su link cuando quiera</span>
        <Button variant="secondary" size="sm" className="ml-auto" onClick={() => void pdf()} loading={busy} disabled={!draft.trim()}>
          <FileDown className="h-3.5 w-3.5" aria-hidden /> Bajar PDF
        </Button>
      </div>
      <textarea
        rows={4}
        maxLength={MAX}
        className={cn(controlSmClassName, 'w-full px-2.5 py-2 text-xs leading-relaxed')}
        placeholder={'Ej.:\n- Antes de entrenar: 10 min de movilidad.\n- RIR 2 = te quedan 2 repeticiones en la recámara.\n- Anotá los kilos de cada serie en el link.'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void save()}
      />
    </div>
  )
}
