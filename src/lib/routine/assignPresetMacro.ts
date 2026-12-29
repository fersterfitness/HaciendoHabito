import { addDays, format, parseISO } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { rebaseRoutineForStudent } from '@/lib/routine/rmLoads'
import { copyStructureFromTemplate } from '@/lib/routine/copyRoutineStructure'
import { applyBlueprintPayloadToRoutine, type RoutineBlueprintPayload } from '@/lib/routine/routineBlueprint'
import { blueprintLibraryRoutineId, blueprintObjective } from '@/lib/routine/blueprintFolders'
import type { RoutineBlueprint, StudentLevel } from '@/types/database'

/** Una rutina del macrociclo preestablecido, en orden, con la variante elegida. */
export type PresetMacroSlot = { meso: string; label: string; bp: RoutineBlueprint }

export function payloadWeekCount(bp: Pick<RoutineBlueprint, 'payload'>): number {
  const p = bp.payload
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 0
  const blocks = (p as { blocks?: unknown }).blocks
  return Array.isArray(blocks) ? blocks.length : 0
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

/** Mesociclos seguidos con su cantidad de semanas (para la estructura del macrociclo del alumno). */
export function mesoRuns(slots: { meso: string; weeks: number }[]): { title: string; weeks: number }[] {
  const out: { title: string; weeks: number }[] = []
  for (const s of slots) {
    const last = out[out.length - 1]
    const title = s.meso || 'Mesociclo'
    if (last && last.title === title) last.weeks += s.weeks
    else out.push({ title, weeks: s.weeks })
  }
  return out
}

/**
 * Feedback 12/12 (9 y 15): asigna un macrociclo preestablecido entero a un alumno. Crea sus rutinas una
 * detrás de la otra desde `startDate` (la primera activa si se pide; las demás guardadas sin activar y
 * encadenadas, que se corren solas si la anterior se corre) y el macrociclo con sus mesociclos en el
 * calendario del alumno. Devuelve cuántas rutinas creó.
 */
export async function assignPresetMacro(opts: {
  ownerId: string
  studentId: string
  macroName: string
  slots: PresetMacroSlot[]
  startDate: string
  activateFirst: boolean
}): Promise<number> {
  let cursor = parseISO(opts.startDate)
  const done: { meso: string; weeks: number }[] = []
  let chainColumn = true
  for (const [i, slot] of opts.slots.entries()) {
    const libId = blueprintLibraryRoutineId(slot.bp)
    let weeks = payloadWeekCount(slot.bp)
    type Lib = { objective: string | null; level: StudentLevel | null; notes: string | null }
    let lib: Lib | null = null
    if (libId) {
      const [{ data: r }, { count }] = await Promise.all([
        supabase.from('routines').select('objective, level, notes').eq('id', libId).maybeSingle(),
        supabase.from('routine_blocks').select('id', { count: 'exact', head: true }).eq('routine_id', libId),
      ])
      lib = (r as Lib | null) ?? null
      if (count) weeks = count
    }
    weeks = Math.max(weeks, 1)
    const start = ymd(cursor)
    const row = {
      owner_id: opts.ownerId,
      student_id: opts.studentId,
      name: slot.label || slot.bp.name,
      objective: lib?.objective || blueprintObjective(slot.bp) || opts.macroName,
      level: lib?.level ?? 'intermedio',
      notes: lib?.notes ?? null,
      start_date: start,
      end_date: ymd(addDays(cursor, weeks * 7 - 1)),
      duration_days: weeks * 7,
      price: 0,
      status: i === 0 && opts.activateFirst ? 'activa' : 'borrador',
    }
    let ins = await supabase.from('routines').insert(chainColumn ? { ...row, macro_chain: true } : row).select('id').single()
    // Sin la migración 20261212140000 se crean igual, sin encadenar.
    if (ins.error && chainColumn && /macro_chain/.test(ins.error.message)) {
      chainColumn = false
      ins = await supabase.from('routines').insert(row).select('id').single()
    }
    if (ins.error || !ins.data) throw new Error(ins.error?.message ?? 'No se pudo crear la rutina')
    const id = (ins.data as { id: string }).id
    if (libId) await copyStructureFromTemplate(libId, id, start)
    else await applyBlueprintPayloadToRoutine(id, slot.bp.payload as RoutineBlueprintPayload, { startDate: start })
    await rebaseRoutineForStudent(id, opts.studentId)
    done.push({ meso: slot.meso, weeks })
    cursor = addDays(cursor, weeks * 7)
  }

  // El macrociclo con sus mesociclos en el calendario del alumno (sin la migración de la estructura, se saltea).
  const { data: macro, error: macroErr } = await supabase
    .from('macrocycles')
    .insert({ owner_id: opts.ownerId, student_id: opts.studentId, title: opts.macroName, start_date: opts.startDate })
    .select('id')
    .single()
  if (!macroErr && macro) {
    const runs = mesoRuns(done)
    if (runs.length)
      await supabase.from('mesocycles').insert(
        runs.map((m, k) => ({ owner_id: opts.ownerId, macrocycle_id: (macro as { id: string }).id, title: m.title, weeks: Math.min(m.weeks, 104), sort_order: k })),
      )
  }
  return done.length
}

const sortNames = (a: string, b: string) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'es'))

/** Mesociclo → rutina en el orden del calendario de la preestablecida; cada rutina con sus variantes. */
export function presetSlots(
  blueprints: RoutineBlueprint[],
  groupOf: (bp: RoutineBlueprint) => string,
): { key: string; meso: string; label: string; variants: RoutineBlueprint[] }[] {
  const byMeso = new Map<string, Map<string, RoutineBlueprint[]>>()
  for (const bp of blueprints) {
    const meso = bp.subcategory?.trim() || ''
    const rut = groupOf(bp)
    if (!byMeso.has(meso)) byMeso.set(meso, new Map())
    const ruts = byMeso.get(meso)!
    if (!ruts.has(rut)) ruts.set(rut, [])
    ruts.get(rut)!.push(bp)
  }
  const out: { key: string; meso: string; label: string; variants: RoutineBlueprint[] }[] = []
  for (const meso of [...byMeso.keys()].sort(sortNames)) {
    const ruts = byMeso.get(meso)!
    for (const rut of [...ruts.keys()].sort(sortNames)) {
      const list = ruts.get(rut)!.slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'es'))
      if (rut) out.push({ key: `${meso}/${rut}`, meso, label: rut, variants: list })
      else for (const bp of list) out.push({ key: `${meso}/#${bp.id}`, meso, label: bp.name, variants: [bp] })
    }
  }
  return out
}
