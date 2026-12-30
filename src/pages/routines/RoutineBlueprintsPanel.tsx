import { cn } from '@/lib/utils'
import { controlSmClassName } from '@/lib/formControlClasses'
import { useEffect, useState, useCallback, useMemo } from 'react'
import { Link} from 'react-router-dom'
import { useAppNavigate } from '@/hooks/useAppNavigate'
import { ArrowRight, CalendarRange, Check, Copy, FolderOpen, Library, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import type { RoutineBlueprint } from '@/types/database'
import toast from 'react-hot-toast'
import {
  blueprintAudience,
  blueprintLibraryRoutineId,
  blueprintObjective,
  blueprintRoutineGroup,
  folderPlaceholderPayload,
  isBlueprintFolderPlaceholder,
  realBlueprints,
  withBlueprintMeta,
} from '@/lib/routine/blueprintFolders'
import { ensureLibraryRoutineForBlueprint } from '@/lib/routine/libraryRoutine'
import { BlueprintFromStudentRoutineModal } from '@/components/routines/BlueprintFromStudentRoutineModal'
import { confirmDialog, promptDialog } from '@/components/ui/dialogs'
import { PresetMacroCalendar } from '@/components/routines/PresetMacroCalendar'
import { AssignPresetMacroModal } from '@/components/routines/AssignPresetMacroModal'

/** Lista de plantillas guardadas desde el detalle de rutina (pestaña dentro de Rutinas). */
export function RoutineBlueprintsPanel() {
  const navigate = useAppNavigate()
  const { user } = useAuthStore()
  const [items, setItems] = useState<RoutineBlueprint[]>([])
  const [loading, setLoading] = useState(true)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editCat, setEditCat] = useState('')
  const [editSub, setEditSub] = useState('')
  const [savingCat, setSavingCat] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)
  /** Macrociclo con el calendario abierto. */
  const [calendarFor, setCalendarFor] = useState<string | null>(null)
  /** Feedback 12/12 (15): macrociclo que se está asignando a un alumno. */
  const [assignFor, setAssignFor] = useState<string | null>(null)
  /** Copiar una rutina de alumno a preestablecidas; `defaults` precarga la carpeta destino. */
  const [fromStudent, setFromStudent] = useState<{ category?: string; subcategory?: string; routineGroup?: string } | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    const { data, error } = await supabase
      .from('routine_blueprints')
      .select('*')
      .eq('owner_id', user.id)
      .order('updated_at', { ascending: false })
    setLoading(false)
    if (error) {
      toast.error(error.message)
      return
    }
    setItems((data as RoutineBlueprint[]) ?? [])
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  /** Agrupado: macrociclo → mesociclo → rutina → variantes. */
  const grouped = useMemo(() => {
    const SIN_CAT = 'Sin carpeta'
    const cats = new Map<string, Map<string, Map<string, RoutineBlueprint[]>>>()
    const sorted = [...items].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name),
    )
    for (const bp of sorted) {
      const cat = bp.category?.trim() || SIN_CAT
      const sub = bp.subcategory?.trim() || ''
      const rut = blueprintRoutineGroup(bp)
      if (!cats.has(cat)) cats.set(cat, new Map())
      const subs = cats.get(cat)!
      if (!subs.has(sub)) subs.set(sub, new Map())
      const ruts = subs.get(sub)!
      if (!ruts.has(rut)) ruts.set(rut, [])
      ruts.get(rut)!.push(bp)
    }
    return [...cats.entries()].sort((a, b) =>
      a[0] === SIN_CAT ? 1 : b[0] === SIN_CAT ? -1 : a[0].localeCompare(b[0]),
    )
  }, [items])

  /** Categorías y subcategorías existentes (para reutilizar al asignar). */
  const knownCategories = useMemo(
    () => [...new Set(items.map((b) => b.category?.trim()).filter((c): c is string => !!c))].sort(),
    [items],
  )
  const knownSubcategories = useMemo(
    () => [...new Set(items.map((b) => b.subcategory?.trim()).filter((c): c is string => !!c))].sort(),
    [items],
  )

  async function openLibraryEditor(bp: RoutineBlueprint) {
    if (!user) return
    setOpeningId(bp.id)
    const result = await ensureLibraryRoutineForBlueprint(user.id, bp)
    setOpeningId(null)
    if ('error' in result) {
      toast.error(result.error)
      return
    }
    navigate(`/routines/${result.routineId}`)
  }

  function startEdit(bp: RoutineBlueprint) {
    setEditId(bp.id)
    setEditCat(bp.category ?? '')
    setEditSub(bp.subcategory ?? '')
  }

  async function saveCategory(bp: RoutineBlueprint) {
    setSavingCat(true)
    const category = editCat.trim() || null
    const subcategory = editSub.trim() || null
    const { error } = await supabase
      .from('routine_blueprints')
      .update({ category, subcategory })
      .eq('id', bp.id)
    setSavingCat(false)
    if (error) {
      toast.error(error.message)
      return
    }
    setItems((prev) => prev.map((x) => (x.id === bp.id ? { ...x, category, subcategory } : x)))
    setEditId(null)
    toast.success('Carpeta actualizada')
  }

  /** Renombra una carpeta entera (categoría o subcategoría) en todas sus plantillas. */
  async function renameGroup(
    field: 'category' | 'subcategory',
    current: string,
    matchCategory?: string,
  ) {
    const next = await promptDialog({
      title: field === 'category' ? 'Renombrar macrociclo' : 'Renombrar mesociclo',
      defaultValue: current,
    })
    if (next == null) return
    const value = next.trim() || null
    let q = supabase.from('routine_blueprints').update({ [field]: value }).eq('owner_id', user!.id)
    q = field === 'category' ? q.eq('category', current) : q.eq('subcategory', current)
    if (field === 'subcategory' && matchCategory) q = q.eq('category', matchCategory)
    const { error } = await q
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Carpeta renombrada')
    void load()
  }

  function renderBlueprint(bp: RoutineBlueprint) {
    if (isBlueprintFolderPlaceholder(bp)) return null
    const editing = editId === bp.id
    return (
      <li
        key={bp.id}
        className="rounded-xl border border-surface-border bg-surface-card px-4 py-3"
      >
        <div className="flex items-start gap-3">
          <Library className="h-4 w-4 text-brand-primary shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <button
              type="button"
              onClick={() => void openLibraryEditor(bp)}
              disabled={openingId === bp.id}
              className="text-left text-sm font-semibold text-ink-primary hover:text-brand-primary disabled:opacity-60"
              title="Armar o editar esta variante (semanas y ejercicios)"
            >
              {openingId === bp.id ? 'Abriendo editor…' : bp.name}
            </button>
            {blueprintAudience(bp) ? (
              <p className="text-3xs font-medium text-ink-muted mt-1">
                Para: {blueprintAudience(bp)}
              </p>
            ) : null}
            {blueprintObjective(bp) ? (
              <p className="text-xs text-ink-secondary mt-1 whitespace-pre-wrap">{blueprintObjective(bp)}</p>
            ) : bp.description ? (
              <p className="text-xs text-ink-secondary mt-1 whitespace-pre-wrap">{bp.description}</p>
            ) : null}
            <p className="text-3xs text-ink-muted mt-2">
              Actualizada {new Date(bp.updated_at).toLocaleString('es-AR')}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => (editing ? setEditId(null) : startEdit(bp))}
              className="p-2 rounded-lg text-ink-muted hover:text-brand-secondary hover:bg-brand-secondary/10 transition-colors"
              title="Mover a carpeta / subcarpeta"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <Link
              to={`/routines?create=1&blueprint=${bp.id}`}
              className="p-2 rounded-lg text-ink-muted hover:text-brand-primary hover:bg-brand-primary/10 transition-colors"
              title="Asignar esta variante a un alumno"
            >
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={() => setDeleteId(bp.id)}
              className="text-ink-muted hover:bg-status-expired/10 hover:text-status-expired"
              title="Eliminar variante">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {editing && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 border-t border-surface-border pt-3">
            <label className="text-2xs font-medium text-ink-secondary">
              Macrociclo (carpeta)
              <input
                list="bp-categories"
                value={editCat}
                onChange={(e) => setEditCat(e.target.value)}
                placeholder="Ej: Hipertrofia 12 semanas"
                className={cn(controlSmClassName, 'mt-1 w-full px-2')}
              />
            </label>
            <label className="text-2xs font-medium text-ink-secondary">
              Mesociclo
              <input
                list="bp-subcategories"
                value={editSub}
                onChange={(e) => setEditSub(e.target.value)}
                placeholder="Ej: Principiante / Mujeres"
                className={cn(controlSmClassName, 'mt-1 w-full px-2')}
              />
            </label>
            <div className="flex items-end gap-1">
              <button
                type="button"
                onClick={() => void saveCategory(bp)}
                disabled={savingCat}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-secondary/15 px-2.5 py-1.5 text-xs font-semibold text-brand-secondary hover:bg-brand-secondary/25 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" /> Guardar
              </button>
              <Button
                variant="ghost"
                size="iconSm"
                type="button"
                onClick={() => setEditId(null)}
                className="text-ink-muted">
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </li>
    )
  }

  async function createFolder(kind: 'macro' | 'meso' | 'rutina', macroName?: string, mesoName?: string) {
    if (!user) return
    const label =
      kind === 'macro'
        ? await promptDialog({ title: 'Nuevo macrociclo', label: 'Nombre (carpeta madre)', placeholder: 'Ej: Fuerza e hipertrofia', confirmLabel: 'Crear' })
        : kind === 'meso'
          ? await promptDialog({ title: 'Nuevo mesociclo', label: 'Nombre', placeholder: 'Ej: Adaptación neural', confirmLabel: 'Crear' })
          : await promptDialog({ title: 'Nueva rutina', label: 'Nombre de la carpeta', confirmLabel: 'Crear' })
    const name = label?.trim()
    if (!name) return
    const category = kind === 'macro' ? name : (macroName ?? '').trim()
    if ((kind === 'meso' || kind === 'rutina') && !category) {
      toast.error('Creá primero el macrociclo')
      return
    }
    const subcategory = kind === 'meso' ? name : kind === 'rutina' ? (mesoName ?? '').trim() : null
    if (kind === 'rutina' && !subcategory) {
      toast.error('Creá primero el mesociclo')
      return
    }
    const { error } = await supabase.from('routine_blueprints').insert({
      owner_id: user.id,
      name: '·',
      category,
      subcategory,
      payload: folderPlaceholderPayload(kind, kind === 'rutina' ? name : undefined),
    })
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success(kind === 'macro' ? 'Macrociclo creado' : kind === 'meso' ? 'Mesociclo creado' : 'Rutina creada')
    void load()
  }

  async function renameRoutineGroup(macroName: string, mesoName: string, current: string) {
    const next = await promptDialog({ title: 'Renombrar rutina', defaultValue: current })
    if (next == null) return
    const value = next.trim()
    if (!value || !user) return
    const targets = items.filter(
      (bp) =>
        (bp.category?.trim() || '') === macroName &&
        (bp.subcategory?.trim() || '') === mesoName &&
        blueprintRoutineGroup(bp) === current,
    )
    const results = await Promise.all(
      targets.map((bp) =>
        supabase
          .from('routine_blueprints')
          .update({ payload: withBlueprintMeta(bp.payload, { routine_group: value }) })
          .eq('id', bp.id),
      ),
    )
    const err = results.find((r) => r.error)?.error
    if (err) {
      toast.error(err.message)
      return
    }
    toast.success('Rutina renombrada')
    void load()
  }

  async function createVariant(macroName: string, mesoName: string, rutinaName: string) {
    if (!user) return
    const label = await promptDialog({ title: 'Nueva variante', label: 'Nombre', placeholder: 'Ej: estándar, sin racks, principiantes', confirmLabel: 'Crear' })
    const name = label?.trim()
    if (!name) return
    const { data, error } = await supabase
      .from('routine_blueprints')
      .insert({
        owner_id: user.id,
        name,
        category: macroName,
        subcategory: mesoName || null,
        description: null,
        payload: withBlueprintMeta({ v: 1, blocks: [] }, { routine_group: rutinaName }),
      })
      .select('*')
      .single()
    if (error || !data) {
      toast.error(error?.message ?? 'No se pudo crear la variante')
      return
    }
    toast.success('Variante creada. Armá las semanas y después asignala si querés.')
    await openLibraryEditor(data as RoutineBlueprint)
  }

  /**
   * Feedback 04/12 (9): borrar un macrociclo, mesociclo o rutina (carpeta) con todo lo que tiene adentro.
   * Las rutinas ya asignadas a alumnos no se tocan; sí se borra la copia de biblioteca de cada variante.
   */
  async function deleteGroup(level: 'macro' | 'meso' | 'rutina', macroName: string, mesoName = '', rutinaName = '') {
    if (!user) return
    const targets = items.filter(
      (bp) =>
        (bp.category?.trim() || '') === macroName &&
        (level === 'macro' || (bp.subcategory?.trim() || '') === mesoName) &&
        (level !== 'rutina' || blueprintRoutineGroup(bp) === rutinaName),
    )
    if (targets.length === 0) return
    const real = targets.filter((bp) => !isBlueprintFolderPlaceholder(bp))
    const what = level === 'macro' ? 'el macrociclo' : level === 'meso' ? 'el mesociclo' : 'la rutina'
    const name = level === 'macro' ? macroName : level === 'meso' ? mesoName : rutinaName
    const ok = await confirmDialog({
      title: `¿Borrar ${what} «${name}»?`,
      description: real.length
        ? `Se borran también ${real.length === 1 ? 'la variante que tiene adentro' : `las ${real.length} variantes que tiene adentro`}. No afecta rutinas ya asignadas a alumnos. No se puede deshacer.`
        : 'Está vacío. No afecta rutinas ya asignadas a alumnos.',
      confirmLabel: 'Borrar',
      variant: 'danger',
    })
    if (!ok) return
    const libraryIds = real.map((bp) => blueprintLibraryRoutineId(bp)).filter((id): id is string => !!id)
    if (libraryIds.length) await supabase.from('routines').delete().in('id', libraryIds).eq('owner_id', user.id)
    const { error } = await supabase.from('routine_blueprints').delete().in('id', targets.map((bp) => bp.id)).eq('owner_id', user.id)
    if (error) {
      toast.error(error.message)
      return
    }
    if (level === 'macro' && calendarFor === macroName) setCalendarFor(null)
    toast.success(level === 'macro' ? 'Macrociclo borrado' : level === 'meso' ? 'Mesociclo borrado' : 'Rutina borrada')
    void load()
  }

  async function handleDelete() {
    if (!deleteId) return
    setDeleting(true)
    const target = items.find((bp) => bp.id === deleteId)
    const libraryId = target ? blueprintLibraryRoutineId(target) : null
    if (libraryId) {
      await supabase.from('routines').delete().eq('id', libraryId).eq('owner_id', user!.id)
    }
    const { error } = await supabase.from('routine_blueprints').delete().eq('id', deleteId)
    setDeleting(false)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Variante eliminada')
    setDeleteId(null)
    void load()
  }

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <p className="text-sm text-ink-secondary leading-relaxed max-w-[52rem]">
          Drive de plantillas: <strong className="text-ink-primary">macrociclo → mesociclo → rutina → variante</strong>.
          Tocá la variante para armar semanas y ejercicios (queda guardada para vos).
          Con la flecha la asignás a un alumno cuando quieras; si no, la dejás solo en tu biblioteca.
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={<FolderOpen className="h-4 w-4" />} onClick={() => void createFolder('macro')}>
            Nueva carpeta
          </Button>
          <Button size="sm" variant="secondary" icon={<Copy className="h-4 w-4" />} onClick={() => setFromStudent({})}>
            Desde rutina de alumno
          </Button>
          <Button
            size="sm"
            variant="gradientSecondary"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => navigate('/routines?create=1')}
          >
            Nueva rutina
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Library className="h-8 w-8" />}
          title="Sin carpetas todavía"
          description="Creá un macrociclo, mesociclo, rutina y variante. Después tocá la variante para armar las semanas, igual que una rutina de alumno."
          action={{
            label: 'Ir a mis rutinas',
            onClick: () => navigate('/routines'),
            icon: <Plus className="h-4 w-4" />,
          }}
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([cat, subs]) => {
            const isReal = cat !== 'Sin carpeta'
            const realCount = [...subs.values()].reduce(
              (n, ruts) =>
                n +
                [...ruts.values()].reduce(
                  (m, arr) => m + arr.filter((bp) => !isBlueprintFolderPlaceholder(bp)).length,
                  0,
                ),
              0,
            )
            return (
            <section key={cat}>
              <div className="mb-2 flex items-center gap-2 border-b border-surface-border pb-1.5">
                <FolderOpen className="h-4 w-4 text-brand-secondary shrink-0" />
                <h3 className="text-sm font-bold text-ink-primary">{cat}</h3>
                <span className="text-2xs text-ink-muted">{realCount}</span>
                {isReal && (
                  <button
                    type="button"
                    onClick={() => void renameGroup('category', cat)}
                    className="ml-1 rounded p-1 text-ink-muted hover:text-brand-secondary"
                    title="Renombrar carpeta"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}
                {isReal && (
                  <Button
                    variant="ghost"
                    size="iconSm"
                    type="button"
                    onClick={() => void deleteGroup('macro', cat)}
                    className="text-ink-muted hover:bg-status-expired/10 hover:text-status-expired"
                    title="Borrar macrociclo"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                )}
                {isReal && (
                  <button
                    type="button"
                    onClick={() => setCalendarFor((c) => (c === cat ? null : cat))}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-surface-border px-2 py-0.5 text-3xs font-semibold text-ink-secondary hover:text-ink-primary"
                    aria-expanded={calendarFor === cat}
                  >
                    <CalendarRange className="h-3 w-3" aria-hidden />
                    Calendario
                  </button>
                )}
                {isReal && realCount > 0 && (
                  <Button variant="secondary" size="sm" className="h-6 px-2 text-3xs" onClick={() => setAssignFor(cat)}>
                    <UserPlus className="h-3 w-3" aria-hidden /> Asignar a alumno
                  </Button>
                )}
                {isReal && (
                  <button
                    type="button"
                    onClick={() => void createFolder('meso', cat)}
                    className="rounded-lg border border-surface-border px-2 py-0.5 text-3xs font-semibold text-ink-secondary hover:text-ink-primary"
                  >
                    + Mesociclo
                  </button>
                )}
              </div>
              {assignFor === cat ? (
                <AssignPresetMacroModal
                  macroName={cat}
                  blueprints={items.filter((bp) => (bp.category?.trim() || '') === cat && !isBlueprintFolderPlaceholder(bp))}
                  onClose={() => setAssignFor(null)}
                  onDone={(sid) => navigate(`/students/${sid}?solapa=rutina`)}
                />
              ) : null}
              {calendarFor === cat ? (
                <PresetMacroCalendar
                  macroName={cat}
                  blueprints={items.filter((bp) => (bp.category?.trim() || '') === cat && !isBlueprintFolderPlaceholder(bp))}
                  onClose={() => setCalendarFor(null)}
                  onPayloadSaved={(id, payload) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, payload } : x)))}
                />
              ) : null}
              <div className="space-y-4 pl-1">
                {[...subs.entries()]
                  .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[0].localeCompare(b[0])))
                  .map(([sub, ruts]) => (
                    <div key={sub || '__none__'}>
                      {sub ? (
                        <div className="mb-1.5 flex items-center gap-1.5">
                          <p className="text-2xs font-semibold text-ink-muted">
                            {sub}
                          </p>
                          <button
                            type="button"
                            onClick={() => void renameGroup('subcategory', sub, isReal ? cat : undefined)}
                            className="rounded p-0.5 text-ink-muted hover:text-brand-secondary"
                            title="Renombrar mesociclo"
                          >
                            <Pencil className="h-2.5 w-2.5" />
                          </button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            type="button"
                            onClick={() => void deleteGroup('meso', isReal ? cat : '', sub)}
                            className="text-ink-muted hover:bg-status-expired/10 hover:text-status-expired"
                            title="Borrar mesociclo"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </Button>
                          {isReal ? (
                            <button
                              type="button"
                              onClick={() => void createFolder('rutina', cat, sub)}
                              className="ml-auto rounded-lg border border-surface-border px-2 py-0.5 text-3xs font-semibold text-ink-secondary hover:text-ink-primary"
                            >
                              + Rutina
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="space-y-3 pl-2">
                        {[...ruts.entries()]
                          .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[0].localeCompare(b[0])))
                          .map(([rut, bps]) => (
                            <div key={rut || '__loose__'}>
                              {rut ? (
                                <div className="mb-1 flex items-center gap-1.5">
                                  <p className="text-3xs font-semibold text-ink-secondary">{rut}</p>
                                  <button
                                    type="button"
                                    onClick={() => void renameRoutineGroup(isReal ? cat : '', sub, rut)}
                                    className="rounded p-0.5 text-ink-muted hover:text-brand-secondary"
                                    title="Renombrar rutina"
                                  >
                                    <Pencil className="h-2.5 w-2.5" />
                                  </button>
                                  <Button
                                    variant="ghost"
                                    size="iconSm"
                                    type="button"
                                    onClick={() => void deleteGroup('rutina', isReal ? cat : '', sub, rut)}
                                    className="text-ink-muted hover:bg-status-expired/10 hover:text-status-expired"
                                    title="Borrar rutina"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" />
                                  </Button>
                                  {isReal && sub ? (
                                    <button
                                      type="button"
                                      onClick={() => void createVariant(cat, sub, rut)}
                                      className="rounded-lg border border-surface-border px-2 py-0.5 text-3xs font-semibold text-ink-secondary hover:text-ink-primary"
                                    >
                                      + Variante
                                    </button>
                                  ) : null}
                                  {isReal && sub ? (
                                    <button
                                      type="button"
                                      onClick={() => setFromStudent({ category: cat, subcategory: sub, routineGroup: rut })}
                                      className="rounded-lg border border-surface-border px-2 py-0.5 text-3xs font-semibold text-ink-secondary hover:text-ink-primary"
                                      title="Copiar una rutina ya asignada a un alumno como variante"
                                    >
                                      + Desde alumno
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                              <ul className="space-y-2">{realBlueprints(bps).map(renderBlueprint)}</ul>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
            )
          })}
        </div>
      )}

      <datalist id="bp-categories">
        {knownCategories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="bp-subcategories">
        {knownSubcategories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <BlueprintFromStudentRoutineModal
        open={!!fromStudent}
        defaults={fromStudent ?? undefined}
        knownCategories={knownCategories}
        knownSubcategories={knownSubcategories}
        onClose={() => setFromStudent(null)}
        onCreated={(bp) => {
          setFromStudent(null)
          void openLibraryEditor(bp)
        }}
      />

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="¿Eliminar variante?"
        description="No afecta rutinas ya asignadas a alumnos. Solo se borra esta variante."
        confirmLabel="Eliminar"
        loading={deleting}
      />
    </>
  )
}
