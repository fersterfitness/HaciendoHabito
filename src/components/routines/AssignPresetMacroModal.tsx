import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { addDays, format, parseISO } from 'date-fns'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { controlSmClassName } from '@/lib/formControlClasses'
import { cn } from '@/lib/utils'
import { blueprintRoutineGroup } from '@/lib/routine/blueprintFolders'
import { assignPresetMacro, payloadWeekCount, presetSlots } from '@/lib/routine/assignPresetMacro'
import type { RoutineBlueprint } from '@/types/database'

function nextMonday(from = new Date()): string {
  const d = new Date(from)
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7))
  return format(d, 'yyyy-MM-dd')
}

/**
 * Feedback 12/12 (15): asignar un macrociclo preestablecido entero a un alumno, con todas sus rutinas una
 * detrás de la otra. Después se modifica para cada alumno como cualquier rutina suya.
 */
export function AssignPresetMacroModal({
  macroName,
  blueprints,
  studentId: fixedStudent,
  onClose,
  onDone,
}: {
  macroName: string
  blueprints: RoutineBlueprint[]
  studentId?: string
  onClose: () => void
  onDone?: (studentId: string) => void
}) {
  const { user } = useAuthStore()
  const [students, setStudents] = useState<{ id: string; full_name: string }[]>([])
  const [studentId, setStudentId] = useState(fixedStudent ?? '')
  const [active, setActive] = useState<{ end_date: string | null } | null | undefined>(undefined)
  const [startDate, setStartDate] = useState(nextMonday)
  const [activateFirst, setActivateFirst] = useState(true)
  const [variantBySlot, setVariantBySlot] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const slots = useMemo(() => presetSlots(blueprints, blueprintRoutineGroup), [blueprints])

  useEffect(() => {
    if (!user || fixedStudent) return
    void supabase
      .from('students')
      .select('id, full_name')
      .eq('owner_id', user.id)
      .eq('status', 'activo')
      .order('full_name')
      .then(({ data }) => setStudents((data as { id: string; full_name: string }[]) ?? []))
  }, [user, fixedStudent])

  // Si ya tiene una rutina activa, el macrociclo arranca cuando termina (y la primera queda sin activar).
  useEffect(() => {
    if (!user || !studentId) return
    setActive(undefined)
    void supabase
      .from('routines')
      .select('end_date')
      .eq('owner_id', user.id)
      .eq('student_id', studentId)
      .in('status', ['activa', 'por_vencer'])
      .order('end_date', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        const r = (data as { end_date: string | null } | null) ?? null
        setActive(r)
        setActivateFirst(!r)
        setStartDate(r?.end_date ? format(addDays(parseISO(r.end_date), 1), 'yyyy-MM-dd') : nextMonday())
      })
  }, [user, studentId])

  const chosen = slots.map((s) => ({ ...s, bp: s.variants.find((v) => v.id === variantBySlot[s.key]) ?? s.variants[0]! }))
  const totalWeeks = chosen.reduce((n, s) => n + Math.max(payloadWeekCount(s.bp), 1), 0)

  async function assign() {
    if (!user || !studentId || !chosen.length) return
    setBusy(true)
    try {
      const n = await assignPresetMacro({
        ownerId: user.id,
        studentId,
        macroName,
        slots: chosen.map((s) => ({ meso: s.meso, label: s.label, bp: s.bp })),
        startDate,
        activateFirst,
      })
      toast.success(`Macrociclo asignado: ${n} ${n === 1 ? 'rutina' : 'rutinas'} una detrás de la otra`)
      onDone?.(studentId)
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo asignar el macrociclo')
    }
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      eyebrow="Rutinas preestablecidas"
      title={`Asignar «${macroName}»`}
      description="Se crean todas sus rutinas para el alumno, una detrás de la otra. La primera arranca y las demás quedan guardadas: cada una se activa sola cuando el alumno manda el feedback final de la anterior, y si se corre una fecha, se corren todas."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button onClick={() => void assign()} loading={busy} disabled={!studentId || !chosen.length}>Asignar</Button>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        {!fixedStudent ? (
          <label className="block space-y-1">
            <span className="font-semibold text-ink-secondary">Alumno</span>
            <select className={cn(controlSmClassName, 'w-full px-2')} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">Elegí un alumno…</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="block font-semibold text-ink-secondary">Arranca</span>
            <input type="date" className={cn(controlSmClassName, 'w-40 px-2')} value={startDate} onChange={(e) => setStartDate(e.target.value || nextMonday())} />
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-ink-secondary">
            <input type="checkbox" className="h-4 w-4 accent-brand-primary" checked={activateFirst} onChange={(e) => setActivateFirst(e.target.checked)} />
            Activar la primera ya
          </label>
        </div>
        {active ? (
          <p className="rounded-lg bg-surface-elevated px-3 py-2 text-2xs text-ink-secondary">
            Tiene una rutina activa{active.end_date ? ` hasta el ${format(parseISO(active.end_date), 'dd/MM')}` : ''}: el macrociclo arranca después y la primera
            se activa sola cuando mande el feedback final de esa.
          </p>
        ) : null}
        <div>
          <p className="mb-1 font-semibold text-ink-secondary">
            Rutinas en orden <span className="font-normal text-ink-muted">· {totalWeeks} semanas</span>
          </p>
          <ol className="space-y-1">
            {chosen.map((s, i) => (
              <li key={s.key} className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-border px-2.5 py-1.5">
                <span className="w-5 text-ink-muted tabular-nums">{i + 1}.</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-ink-primary">{s.label}</span>
                  {s.meso ? <span className="text-ink-muted"> · {s.meso}</span> : null}
                  <span className="text-ink-muted"> · {Math.max(payloadWeekCount(s.bp), 1)} sem</span>
                </span>
                {s.variants.length > 1 ? (
                  <select
                    className={cn(controlSmClassName, 'max-w-[12rem] px-2')}
                    value={s.bp.id}
                    onChange={(e) => setVariantBySlot((m) => ({ ...m, [s.key]: e.target.value }))}
                    aria-label={`Variante de ${s.label}`}
                  >
                    {s.variants.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                ) : null}
              </li>
            ))}
          </ol>
          {!chosen.length ? <p className="py-4 text-center text-ink-muted">Este macrociclo todavía no tiene rutinas.</p> : null}
        </div>
      </div>
    </Modal>
  )
}
