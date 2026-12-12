import { controlMdClassName } from '@/lib/formControlClasses'
import { useEffect, useMemo, useState } from 'react'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { IS_V2 } from '@/lib/uiVersion'
import { Library } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { Button } from '@/components/ui/Button'
import type { RoutineBlueprint } from '@/types/database'
import { blueprintRoutineGroup, realBlueprints } from '@/lib/routine/blueprintFolders'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { AssignPresetMacroModal } from '@/components/routines/AssignPresetMacroModal'
import { Modal } from '@/components/ui/Modal'

const SIN_MACRO = 'Sin macrociclo'

export function AssignPresetRoutineModal({
  open,
  studentId,
  studentName,
  onClose,
  onPick,
  onMacroAssigned,
}: {
  open: boolean
  studentId: string
  studentName: string
  onClose: () => void
  onPick: (blueprintId: string) => void
  onMacroAssigned?: () => void
}) {
  const { user } = useAuthStore()
  const [items, setItems] = useState<RoutineBlueprint[]>([])
  const [loading, setLoading] = useState(false)
  const [macro, setMacro] = useState('')
  const [meso, setMeso] = useState('')
  const [rutina, setRutina] = useState('')
  const [variantId, setVariantId] = useState('')
  /** Feedback 12/12 (15): asignar el macrociclo entero. */
  const [wholeMacro, setWholeMacro] = useState(false)

  useEffect(() => {
    if (!open || !user) return
    setLoading(true)
    setMacro('')
    setMeso('')
    setRutina('')
    setVariantId('')
    void supabase
      .from('routine_blueprints')
      .select('*')
      .eq('owner_id', user.id)
      .order('name')
      .then(({ data, error }) => {
        setLoading(false)
        if (error) {
          toast.error(error.message)
          return
        }
        setItems(realBlueprints((data as RoutineBlueprint[]) ?? []))
      })
  }, [open, user])

  const macros = useMemo(() => {
    const names = [...new Set(items.map((b) => b.category?.trim() || SIN_MACRO))]
    return names.sort((a, b) => (a === SIN_MACRO ? 1 : b === SIN_MACRO ? -1 : a.localeCompare(b, 'es')))
  }, [items])

  const mesos = useMemo(() => {
    const inMacro = items.filter((b) => (b.category?.trim() || SIN_MACRO) === macro)
    const names = [...new Set(inMacro.map((b) => b.subcategory?.trim() || ''))]
    return names.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'es')))
  }, [items, macro])

  const rutinas = useMemo(() => {
    const inMeso = items.filter(
      (b) =>
        (b.category?.trim() || SIN_MACRO) === macro &&
        (b.subcategory?.trim() || '') === meso,
    )
    const names = [...new Set(inMeso.map((b) => blueprintRoutineGroup(b)))]
    return names.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'es')))
  }, [items, macro, meso])

  const variants = useMemo(() => {
    return items.filter(
      (b) =>
        (b.category?.trim() || SIN_MACRO) === macro &&
        (b.subcategory?.trim() || '') === meso &&
        blueprintRoutineGroup(b) === rutina,
    )
  }, [items, macro, meso, rutina])

  if (!open) return null
  if (wholeMacro && macro)
    return (
      <AssignPresetMacroModal
        macroName={macro}
        studentId={studentId}
        blueprints={items.filter((b) => (b.category?.trim() || SIN_MACRO) === macro)}
        onClose={() => {
          setWholeMacro(false)
          onClose()
        }}
        onDone={() => onMacroAssigned?.()}
      />
    )

  return (
    <Modal open onClose={onClose} size="md" bare className="p-4">
    <p className="text-3xs font-semibold text-ink-muted">Rutinas preestablecidas</p>
    <h3 className="mt-1 text-sm font-semibold text-ink-primary">Asignar a {studentName}</h3>
    <p className="mt-1 text-2xs text-ink-secondary">
      Elegí macrociclo → mesociclo → rutina → variante. El objetivo se copia al asignar.
    </p>
    {loading ? (
      <ListSkeleton className="py-4" />
    ) : items.length === 0 ? (
      <p className="py-6 text-sm text-ink-muted">
        Todavía no hay variantes. Guardá una desde el detalle de una rutina ({IS_V2 ? 'Ejercicios y circuitos' : 'Base de datos'} → Preestablecidas).
      </p>
    ) : (
      <div className="mt-4 space-y-3">
        <label className="block text-2xs font-medium text-ink-secondary">
          Macrociclo (carpeta)
          <select
            value={macro}
            onChange={(e) => {
              setMacro(e.target.value)
              setMeso('')
              setRutina('')
              setVariantId('')
            }}
            className={cn(controlMdClassName, 'mt-1 w-full cursor-pointer')}
          >
            <option value="">Elegí…</option>
            {macros.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        {macro && macro !== SIN_MACRO ? (
          <Button type="button" variant="soft" size="sm" className="w-full" onClick={() => setWholeMacro(true)}>
            Asignar el macrociclo entero (todas sus rutinas, una detrás de la otra)
          </Button>
        ) : null}
        <label className="block text-2xs font-medium text-ink-secondary">
          Mesociclo
          <select
            value={meso}
            onChange={(e) => {
              setMeso(e.target.value)
              setRutina('')
              setVariantId('')
            }}
            disabled={!macro}
            className={cn(controlMdClassName, 'mt-1 w-full cursor-pointer')}
          >
            <option value="">{macro ? 'Elegí…' : 'Primero el macrociclo'}</option>
            {mesos.map((m) => (
              <option key={m || '__none'} value={m}>
                {m || 'Sin mesociclo'}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-2xs font-medium text-ink-secondary">
          Rutina
          <select
            value={rutina}
            onChange={(e) => {
              setRutina(e.target.value)
              setVariantId('')
            }}
            disabled={!macro}
            className={cn(controlMdClassName, 'mt-1 w-full cursor-pointer')}
          >
            <option value="">{macro ? 'Elegí…' : 'Primero el mesociclo'}</option>
            {rutinas.map((r) => (
              <option key={r || '__loose'} value={r}>
                {r || 'Sin carpeta de rutina'}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-2xs font-medium text-ink-secondary">
          Variante
          <select
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
            disabled={!macro}
            className={cn(controlMdClassName, 'mt-1 w-full cursor-pointer')}
          >
            <option value="">Elegí…</option>
            {variants.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    )}
    <div className="mt-4 flex gap-2">
      <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
        Cancelar
      </Button>
      <Button
        type="button"
        className={cn('flex-1', !variantId && 'opacity-50')}
        disabled={!variantId}
        icon={<Library className="h-3.5 w-3.5" />}
        onClick={() => {
          if (!variantId) return
          onPick(variantId)
        }}
      >
        Asignar y editar
      </Button>
    </div>
    </Modal>
  )
}
