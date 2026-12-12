/**
 * Línea general: Macrociclo › Mesociclo › Semana (feedback del entrenador 04/12/2026,
 * migración 20261204120000_macrocycle_structure.sql).
 *
 * Los mesociclos van seguidos: sus fechas salen del inicio del macrociclo y de las semanas de los
 * anteriores, así estirar o mover uno corre los demás solo. Lo que cuelga de cada semana (etiqueta,
 * nota, MEV/MAV, objetivo) se guarda por fecha (lunes) en `macrocycle_week_notes`; al cambiar la
 * estructura se corre con `remapWeeks`.
 */

import { supabase } from '@/lib/supabase'
import { shiftYmd } from '@/lib/macrocycle/macrocycle'
import { normalizeLandmarks, type VolumeLandmarks } from '@/lib/volume/landmarks'

export const STRUCTURE_SQL_HINT =
  'Para armar macrociclos y mesociclos falta correr en Supabase la migración 20261204120000_macrocycle_structure.sql.'

export type Macrocycle = {
  id: string
  student_id: string
  title: string
  notes: string | null
  color: string | null
  start_date: string
  /** Fecha objetivo (competencia). Vacía = plan abierto. */
  end_date: string | null
  hidden: boolean
}

export type Mesocycle = {
  id: string
  macrocycle_id: string
  title: string
  notes: string | null
  color: string | null
  weeks: number
  sort_order: number
}

export type MilestoneKind = 'single' | 'recurring_weekly' | 'optional'

export type Milestone = {
  id: string
  macrocycle_id: string
  kind: MilestoneKind
  title: string
  date: string | null
  /** 0 = domingo … 6 = sábado (para el semanal). */
  weekday: number | null
}

/** Lo que cuelga de una semana (lunes). */
export type WeekRow = {
  week_start: string
  label: string | null
  note: string | null
  volume_landmarks: VolumeLandmarks | null
  target_sets: number | null
  target_rpe: number | null
}

export type MacroWithChildren = Macrocycle & { mesos: Mesocycle[]; milestones: Milestone[] }

export const MESO_COLORS = ['#3b82f6', '#f97316', '#f43f5e', '#a78bfa', '#34d399', '#eab308', '#14b8a6', '#64748b']

/** Colores para distinguir un macrociclo del otro (feedback 12/12, 16). */
export const MACRO_COLORS = ['#a78bfa', '#38bdf8', '#f97316', '#34d399', '#f43f5e', '#eab308']

/** Sugerencias al agregar un mesociclo: siempre se pueden renombrar, partir o estirar. */
export const MESO_TEMPLATES: { title: string; weeks: number; color: string }[] = [
  { title: 'Base', weeks: 4, color: '#14b8a6' },
  { title: 'Acumulación', weeks: 6, color: '#3b82f6' },
  { title: 'Intensificación', weeks: 4, color: '#f97316' },
  { title: 'Descarga', weeks: 1, color: '#34d399' },
  { title: 'Realización', weeks: 2, color: '#f43f5e' },
  { title: 'Específico', weeks: 3, color: '#a78bfa' },
]

// ───────────── Cálculos (sin base) ─────────────

export function mondayOfYmd(date: string): string {
  const d = new Date(`${date}T12:00:00`)
  const dow = d.getDay()
  return shiftYmd(date, dow === 0 ? -6 : 1 - dow)!
}

export type ScheduledMeso = { meso: Mesocycle; index: number; firstWeek: number; start: string; end: string }

/** Cada mesociclo con su primera semana (0 = la del inicio del macrociclo) y sus fechas. */
export function schedule(macro: Pick<Macrocycle, 'start_date'>, mesos: Mesocycle[]): ScheduledMeso[] {
  const start = mondayOfYmd(macro.start_date)
  let week = 0
  return [...mesos]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((meso, index) => {
      const s = shiftYmd(start, week * 7)!
      const item = { meso, index, firstWeek: week, start: s, end: shiftYmd(s, meso.weeks * 7 - 1)! }
      week += meso.weeks
      return item
    })
}

export type MacroWeek = { index: number; start: string; meso: Mesocycle; offset: number }

/** Las semanas del macrociclo, una por una, con su mesociclo. */
export function macroWeeks(macro: Pick<Macrocycle, 'start_date'>, mesos: Mesocycle[]): MacroWeek[] {
  const out: MacroWeek[] = []
  for (const s of schedule(macro, mesos)) {
    for (let k = 0; k < s.meso.weeks; k++) out.push({ index: s.firstWeek + k, start: shiftYmd(s.start, k * 7)!, meso: s.meso, offset: k })
  }
  return out
}

/** De dónde viene cada semana de un mesociclo después de un cambio: (mesociclo viejo, semana) o nueva. */
export type WeekSource = { mesoId: string; offset: number } | null
export type PlannedMeso = Mesocycle & { sources: WeekSource[] }

/** Mesociclo sin cambios: cada semana viene de sí misma. */
export function keep(m: Mesocycle): PlannedMeso {
  return { ...m, sources: Array.from({ length: m.weeks }, (_, k) => ({ mesoId: m.id, offset: k })) }
}

/**
 * Fecha vieja → fecha nueva de cada semana que sigue existiendo. Las semanas viejas que no aparecen
 * (se acortó o borró el mesociclo) quedan afuera: lo que tenían se borra.
 */
export function remapWeeks(
  oldMacro: Pick<Macrocycle, 'start_date'>,
  oldMesos: Mesocycle[],
  newMacro: Pick<Macrocycle, 'start_date'>,
  newMesos: PlannedMeso[],
): { moves: Map<string, string>; dropped: string[] } {
  const oldStart = new Map<string, string>()
  for (const w of macroWeeks(oldMacro, oldMesos)) oldStart.set(`${w.meso.id}:${w.offset}`, w.start)
  const moves = new Map<string, string>()
  const kept = new Set<string>()
  for (const s of schedule(newMacro, newMesos)) {
    const planned = s.meso as PlannedMeso
    planned.sources.forEach((src, k) => {
      if (!src) return
      const from = oldStart.get(`${src.mesoId}:${src.offset}`)
      if (!from) return
      kept.add(from)
      moves.set(from, shiftYmd(s.start, k * 7)!)
    })
  }
  const dropped = [...oldStart.values()].filter((d) => !kept.has(d))
  return { moves, dropped }
}

export function totalWeeks(mesos: Mesocycle[]): number {
  return mesos.reduce((a, m) => a + m.weeks, 0)
}

/** Semanas que faltan desde `today` hasta `date` (0 si ya pasó). */
export function weeksUntil(today: string, date: string): number {
  const ms = Date.parse(`${date}T12:00:00`) - Date.parse(`${today}T12:00:00`)
  return Math.max(0, Math.ceil(ms / (7 * 86400000)))
}

// ───────────── Base de datos ─────────────

export async function loadStructure(studentId: string): Promise<{ ready: boolean; macros: MacroWithChildren[] }> {
  const { data: macros, error } = await supabase.from('macrocycles').select('*').eq('student_id', studentId).order('start_date')
  if (error) return { ready: false, macros: [] }
  const list = (macros ?? []) as Macrocycle[]
  if (!list.length) return { ready: true, macros: [] }
  const ids = list.map((m) => m.id)
  const [mesos, milestones] = await Promise.all([
    supabase.from('mesocycles').select('*').in('macrocycle_id', ids).order('sort_order'),
    supabase.from('macrocycle_milestones').select('*').in('macrocycle_id', ids),
  ])
  const mesoList = (mesos.data ?? []) as Mesocycle[]
  const msList = (milestones.data ?? []) as Milestone[]
  return {
    ready: true,
    macros: list.map((m) => ({
      ...m,
      mesos: mesoList.filter((x) => x.macrocycle_id === m.id).sort((a, b) => a.sort_order - b.sort_order),
      milestones: msList.filter((x) => x.macrocycle_id === m.id),
    })),
  }
}

/** Filas por semana. `full` false = sin la migración 04/12 (solo la nota). */
export async function loadWeekRows(studentId: string): Promise<{ rows: Map<string, WeekRow>; ready: boolean; full: boolean }> {
  const full = await supabase
    .from('macrocycle_week_notes')
    .select('week_start, note, label, volume_landmarks, target_sets, target_rpe')
    .eq('student_id', studentId)
  const res = full.error ? await supabase.from('macrocycle_week_notes').select('week_start, note').eq('student_id', studentId) : full
  const rows = new Map<string, WeekRow>()
  if (res.error) return { rows, ready: false, full: false }
  for (const r of (res.data ?? []) as Partial<WeekRow>[]) {
    rows.set(r.week_start!, {
      week_start: r.week_start!,
      note: r.note ?? null,
      label: r.label ?? null,
      volume_landmarks: r.volume_landmarks ? normalizeLandmarks(r.volume_landmarks) : null,
      target_sets: r.target_sets != null ? Number(r.target_sets) : null,
      target_rpe: r.target_rpe != null ? Number(r.target_rpe) : null,
    })
  }
  return { rows, ready: true, full: !full.error }
}

const isEmptyRow = (r: Omit<WeekRow, 'week_start'>) =>
  !r.label?.trim() && !r.note?.trim() && !(r.volume_landmarks && Object.keys(r.volume_landmarks).length) && r.target_sets == null && r.target_rpe == null

/** Guarda la fila de una semana (o la borra si quedó vacía). */
export async function saveWeekRow(studentId: string, row: WeekRow): Promise<string | null> {
  if (isEmptyRow(row)) {
    const { error } = await supabase.from('macrocycle_week_notes').delete().eq('student_id', studentId).eq('week_start', row.week_start)
    return error?.message ?? null
  }
  const { error } = await supabase.from('macrocycle_week_notes').upsert(
    {
      student_id: studentId,
      week_start: row.week_start,
      note: row.note?.trim() || null,
      label: row.label?.trim() || null,
      volume_landmarks: row.volume_landmarks && Object.keys(row.volume_landmarks).length ? row.volume_landmarks : null,
      target_sets: row.target_sets,
      target_rpe: row.target_rpe,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'student_id,week_start' },
  )
  return error?.message ?? null
}

/** Corre las filas de semana según `moves` y borra las de `dropped`. */
export async function moveWeekRows(
  studentId: string,
  rows: Map<string, WeekRow>,
  moves: Map<string, string>,
  dropped: string[],
): Promise<string | null> {
  const touched = [...new Set([...dropped, ...[...moves].filter(([a, b]) => a !== b).map(([a]) => a)])].filter((d) => rows.has(d))
  if (!touched.length) return null
  const { error: delErr } = await supabase.from('macrocycle_week_notes').delete().eq('student_id', studentId).in('week_start', touched)
  if (delErr) return delErr.message
  for (const from of touched) {
    const to = moves.get(from)
    const row = rows.get(from)
    if (!to || !row) continue
    const err = await saveWeekRow(studentId, { ...row, week_start: to })
    if (err) return err
  }
  return null
}

export async function saveMacro(m: Omit<Macrocycle, 'id'> & { id?: string }): Promise<{ id: string | null; error: string | null }> {
  const payload = {
    student_id: m.student_id,
    title: m.title.trim() || 'Macrociclo',
    notes: m.notes?.trim() || null,
    color: m.color,
    start_date: mondayOfYmd(m.start_date),
    end_date: m.end_date || null,
    hidden: m.hidden,
    updated_at: new Date().toISOString(),
  }
  const res = m.id
    ? await supabase.from('macrocycles').update(payload).eq('id', m.id).select('id').single()
    : await supabase.from('macrocycles').insert(payload).select('id').single()
  return { id: (res.data as { id: string } | null)?.id ?? null, error: res.error?.message ?? null }
}

export async function deleteMacro(id: string): Promise<string | null> {
  const { error } = await supabase.from('macrocycles').delete().eq('id', id)
  return error?.message ?? null
}

/**
 * Deja los mesociclos del macrociclo como `list` (en ese orden): actualiza los que siguen, crea los
 * nuevos (id vacío o que no existe) y borra los que ya no están.
 */
export async function saveMesos(macrocycleId: string, before: Mesocycle[], list: Mesocycle[]): Promise<string | null> {
  const keepIds = new Set(list.map((m) => m.id))
  const removed = before.filter((m) => !keepIds.has(m.id)).map((m) => m.id)
  if (removed.length) {
    const { error } = await supabase.from('mesocycles').delete().in('id', removed)
    if (error) return error.message
  }
  const existing = new Set(before.map((m) => m.id))
  const rows = list.map((m, i) => ({
    id: m.id,
    macrocycle_id: macrocycleId,
    title: m.title.trim() || `Mesociclo ${i + 1}`,
    notes: m.notes?.trim() || null,
    color: m.color,
    weeks: Math.max(1, Math.min(104, Math.round(m.weeks))),
    sort_order: i,
    updated_at: new Date().toISOString(),
  }))
  const updates = rows.filter((r) => existing.has(r.id))
  const inserts = rows.filter((r) => !existing.has(r.id))
  if (updates.length) {
    const { error } = await supabase.from('mesocycles').upsert(updates)
    if (error) return error.message
  }
  if (inserts.length) {
    const { error } = await supabase.from('mesocycles').insert(inserts)
    if (error) return error.message
  }
  return null
}

export async function saveMilestone(m: Omit<Milestone, 'id'> & { id?: string }): Promise<string | null> {
  const payload = { macrocycle_id: m.macrocycle_id, kind: m.kind, title: m.title.trim() || 'Hito', date: m.date || null, weekday: m.weekday }
  const { error } = m.id
    ? await supabase.from('macrocycle_milestones').update(payload).eq('id', m.id)
    : await supabase.from('macrocycle_milestones').insert(payload)
  return error?.message ?? null
}

export async function deleteMilestone(id: string): Promise<string | null> {
  const { error } = await supabase.from('macrocycle_milestones').delete().eq('id', id)
  return error?.message ?? null
}

export function newId(): string {
  return crypto.randomUUID()
}
