import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { TRAINER_TASK_MAX, type TrainerTask, type TrainerTaskPatch } from '@/lib/dashboard/trainerTasks'
import { controlInputClassName, controlSelectClassName, controlTextareaClassName } from '@/lib/formControlClasses'
import { cn } from '@/lib/utils'

/** Detalle de una tarea propia: texto, alumno, fecha límite y si ya la empezó. */
export function TaskDialog({
  task,
  students,
  onSave,
  onClose,
}: {
  task: TrainerTask
  students: { id: string; full_name: string }[]
  onSave: (patch: TrainerTaskPatch) => Promise<boolean>
  onClose: () => void
}) {
  const [text, setText] = useState(task.text)
  const [studentId, setStudentId] = useState(task.student_id ?? '')
  const [due, setDue] = useState(task.due_on ?? '')
  const [started, setStarted] = useState(!!task.started_at)
  const [busy, setBusy] = useState(false)

  async function save() {
    // Solo lo que cambió: editar el texto no depende de las columnas nuevas.
    const patch: TrainerTaskPatch = {
      ...(text.trim() !== task.text ? { text: text.trim() } : {}),
      ...((studentId || null) !== task.student_id ? { student_id: studentId || null } : {}),
      ...((due || null) !== task.due_on ? { due_on: due || null } : {}),
      ...(started !== !!task.started_at ? { started_at: started ? new Date().toISOString() : null } : {}),
    }
    if (!Object.keys(patch).length) return onClose()
    setBusy(true)
    const ok = await onSave(patch)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Tarea"
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="tarea-form" loading={busy} disabled={!text.trim()}>
            Guardar
          </Button>
        </div>
      }
    >
      <form
        id="tarea-form"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim() && !busy) void save()
        }}
      >
        <label className="block space-y-1 text-xs text-ink-secondary">
          Qué hay que hacer
          <textarea className={cn(controlTextareaClassName, 'min-h-20')} rows={3} maxLength={TRAINER_TASK_MAX} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0 space-y-1 text-xs text-ink-secondary">
            Alumno
            <select className={controlSelectClassName} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">General</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0 space-y-1 text-xs text-ink-secondary">
            Fecha límite
            <input type="date" className={controlInputClassName} value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-primary">
          <input type="checkbox" checked={started} onChange={(e) => setStarted(e.target.checked)} />
          En progreso
        </label>
      </form>
    </Modal>
  )
}
