import { supabase } from '@/lib/supabase'
import { fetchAllPages } from '@/lib/routine/trainingMonitor'
import type { Student, StudentRmRecord } from '@/types/database'
import { FACTORY_PROFILE, type VolumeData } from '@/lib/volume/volumeData'
import {
  computeWeekVolume,
  MUSCLE_IDS,
  muscleTarget,
  volumeStatus,
  type MuscleId,
  type VolumeExerciseInput,
  type VolumeSettings,
  type VolumeStatus,
  type WeekVolume,
} from '@/lib/volume/trainingVolume'
import { toDailyMetrics, type DailyMetric, type RawDayLog, type RoutineSpan } from './metrics'
import type { SetLog } from './strength'
import type { DashHabit, HabitLogLite } from './habits'

/**
 * Dashboard por alumno (etapa 1): solo lectura de lo que ya existe. No crea tablas ni cambia datos,
 * salvo las tareas del alumno (trainer_tasks, la misma tabla de las tareas del Inicio).
 */

export interface DashRoutine {
  id: string
  name: string
  objective: string
  start_date: string | null
  end_date: string | null
  status: string
  completed_at: string | null
  student_enabled_at: string | null
}

export interface DashCore {
  student: Student
  routines: DashRoutine[]
  spans: RoutineSpan[]
  /** Rutina activa (o por vencer); si no hay, null. */
  activeId: string | null
  days: DailyMetric[]
  /** Días planificados por rutina y semana: `${routineId}:${week}` → ids de días. */
  plannedDays: Map<string, string[]>
  /** Día de la rutina → { rutina, semana, nombre }. */
  dayInfo: Map<string, { routineId: string; week: number; name: string }>
  pendingPayments: number
  rmRecords: StudentRmRecord[]
  cycles: { cycle_start_date: string; cycle_length: number }[]
  onPill: boolean
  urgent: { kind: string; message: string; created_at: string }[]
}

type BlockRow = { id: string; routine_id: string; name: string; sort_order: number; start_date: string | null; end_date: string | null; phase_type?: string | null }
type DayRow = { id: string; block_id: string; day_name: string; sort_order: number }

const ACTIVE = new Set(['activa', 'por_vencer'])

export async function loadDashboardCore(ownerId: string, studentId: string, today: string): Promise<DashCore> {
  const [studentRes, routinesRes] = await Promise.all([
    supabase.from('students').select('*').eq('id', studentId).maybeSingle(),
    supabase
      .from('routines')
      .select('id, name, objective, start_date, end_date, status, completed_at, student_enabled_at')
      .eq('owner_id', ownerId)
      .eq('student_id', studentId)
      .neq('status', 'cancelada')
      .order('start_date'),
  ])
  if (studentRes.error || !studentRes.data) throw new Error(studentRes.error?.message ?? 'No se encontró el alumno')
  const routines = ((routinesRes.data ?? []) as DashRoutine[]).filter((r) => r.status !== 'borrador' || r.student_enabled_at)
  const ids = routines.map((r) => r.id)

  const [blocksRes, dayLogs, incomeRes, rmRes, cyclesRes, pillRes, urgentRes] = await Promise.all([
    ids.length
      ? supabase.from('routine_blocks').select('id, routine_id, name, sort_order, start_date, end_date, phase_type').in('routine_id', ids).order('sort_order')
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? fetchAllPages<RawDayLog>((from, to) => supabase.from('routine_day_logs').select('*').in('routine_id', ids).order('routine_day_id').range(from, to))
      : Promise.resolve([] as RawDayLog[]),
    supabase.from('income').select('id').eq('owner_id', ownerId).eq('student_id', studentId).eq('status', 'pendiente').lte('income_date', today),
    supabase.from('student_rm_records').select('*, exercise:exercise_library(id, name)').eq('student_id', studentId).order('tested_at'),
    supabase.from('menstrual_cycles').select('cycle_start_date, cycle_length').eq('student_id', studentId),
    supabase.from('student_cycle_settings').select('on_pill').eq('student_id', studentId).maybeSingle(),
    supabase
      .from('student_urgent_messages')
      .select('kind, message, created_at')
      .eq('owner_id', ownerId)
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  const blocks = (blocksRes.data ?? []) as BlockRow[]
  const blockIds = blocks.map((b) => b.id)
  const dayRows = blockIds.length
    ? await fetchAllPages<DayRow>((from, to) =>
        supabase.from('routine_days').select('id, block_id, day_name, sort_order').in('block_id', blockIds).order('sort_order').order('id').range(from, to),
      )
    : []

  const weekOfBlock = new Map<string, number>()
  const spans: RoutineSpan[] = routines.map((r) => {
    const own = blocks.filter((b) => b.routine_id === r.id).sort((a, b) => a.sort_order - b.sort_order)
    own.forEach((b, i) => weekOfBlock.set(b.id, i + 1))
    return {
      id: r.id,
      name: r.name?.trim() || 'Rutina',
      start: r.start_date,
      end: r.end_date,
      status: r.status,
      weeks: own.map((b, i) => ({
        index: i + 1,
        name: b.name?.trim() || `Semana ${i + 1}`,
        start: b.start_date,
        end: b.end_date,
        phase: b.phase_type ?? null,
        dayIds: dayRows.filter((d) => d.block_id === b.id).map((d) => d.id),
      })),
    }
  })
  const blockRoutine = new Map(blocks.map((b) => [b.id, b.routine_id]))
  const weekOfDay = new Map<string, number>()
  const dayInfo = new Map<string, { routineId: string; week: number; name: string }>()
  const plannedDays = new Map<string, string[]>()
  for (const d of dayRows) {
    const week = weekOfBlock.get(d.block_id)
    const routineId = blockRoutine.get(d.block_id)
    if (week == null || !routineId) continue
    weekOfDay.set(d.id, week)
    dayInfo.set(d.id, { routineId, week, name: d.day_name })
    const k = `${routineId}:${week}`
    plannedDays.set(k, [...(plannedDays.get(k) ?? []), d.id])
  }

  const active = routines.find((r) => ACTIVE.has(r.status))
  return {
    student: studentRes.data as Student,
    routines,
    spans,
    activeId: active?.id ?? null,
    days: toDailyMetrics(dayLogs, weekOfDay),
    plannedDays,
    dayInfo,
    pendingPayments: incomeRes.error ? 0 : (incomeRes.data ?? []).length,
    rmRecords: (rmRes.data ?? []) as StudentRmRecord[],
    cycles: (cyclesRes.data ?? []) as DashCore['cycles'],
    onPill: !!(pillRes.data as { on_pill?: boolean } | null)?.on_pill,
    urgent: (urgentRes.data ?? []) as DashCore['urgent'],
  }
}

/** Última semana terminada de la rutina activa: días planificados y terminados. */
export function lastFinishedWeek(core: Pick<DashCore, 'spans' | 'activeId' | 'days' | 'plannedDays'>, today: string) {
  const span = core.spans.find((s) => s.id === core.activeId)
  const week = span?.weeks.filter((w) => w.end && w.end < today).pop()
  if (!span || !week) return null
  const planned = core.plannedDays.get(`${span.id}:${week.index}`) ?? []
  const done = core.days.filter((d) => d.routineId === span.id && d.week === week.index && d.status === 'done').length
  return { planned: planned.length, done: Math.min(done, planned.length), label: `S${week.index}` }
}

// ─── Series y planificación (pestañas Rutina y Fuerza) ──────────────────────

export interface PlannedExercise {
  id: string
  dayId: string
  exerciseId: string
  name: string
  sets: number | null
  rir: number | null
  rpe: number | null
  percentRm: number | null
}

export interface ExerciseFeedback {
  routineExerciseId: string
  name: string
  note: string
  effort: number | null
  date: string
}

export interface TrainingDetail {
  sets: SetLog[]
  planned: PlannedExercise[]
  feedback: ExerciseFeedback[]
}

type ExRow = { id: string; day_id: string; exercise_id: string; sets: number | null; rir: number | null; rpe: number | null; percent_rm: number | null; exercise: { name: string | null } | null }
type LogRow = { routine_exercise_id: string; routine_id: string; weight_kg: number | null; reps: number | null; completed: boolean | null; created_at: string }
type FbRow = { routine_exercise_id: string; note: string; effort: number | null; updated_at: string }

export async function loadTrainingDetail(core: Pick<DashCore, 'routines' | 'dayInfo' | 'days'>): Promise<TrainingDetail> {
  const ids = core.routines.map((r) => r.id)
  const dayIds = [...core.dayInfo.keys()]
  if (!ids.length || !dayIds.length) return { sets: [], planned: [], feedback: [] }
  const exRows: ExRow[] = []
  for (let i = 0; i < dayIds.length; i += 150) {
    const part = dayIds.slice(i, i + 150)
    const rows = await fetchAllPages<ExRow>((from, to) =>
      supabase
        .from('routine_exercises')
        .select('id, day_id, exercise_id, sets, rir, rpe, percent_rm, exercise:exercise_library(name)')
        .in('day_id', part)
        .order('id')
        .range(from, to),
    )
    exRows.push(...rows)
  }
  const [setRows, fbRows] = await Promise.all([
    fetchAllPages<LogRow>((from, to) =>
      supabase
        .from('routine_exercise_logs')
        .select('routine_exercise_id, routine_id, weight_kg, reps, completed, created_at')
        .in('routine_id', ids)
        .order('id')
        .range(from, to),
    ),
    fetchAllPages<FbRow>((from, to) =>
      supabase
        .from('routine_exercise_feedback')
        .select('routine_exercise_id, note, effort, updated_at')
        .in('routine_id', ids)
        .order('routine_exercise_id')
        .range(from, to),
    ),
  ])
  const exById = new Map(exRows.map((e) => [e.id, e]))
  // Fecha real de la serie: la del día cerrado si existe; si no, cuando la anotó.
  const doneDate = new Map(core.days.map((d) => [d.routineDayId, d.date]))
  const sets: SetLog[] = []
  for (const l of setRows) {
    const ex = exById.get(l.routine_exercise_id)
    if (!ex) continue
    const info = core.dayInfo.get(ex.day_id)
    sets.push({
      exerciseId: ex.exercise_id,
      exerciseName: ex.exercise?.name?.trim() || 'Ejercicio',
      weightKg: l.weight_kg == null ? null : Number(l.weight_kg),
      reps: l.reps,
      completed: l.completed !== false,
      date: doneDate.get(ex.day_id) ?? l.created_at.slice(0, 10),
      week: info?.week ?? null,
      routineId: l.routine_id,
      dayId: ex.day_id,
      routineExerciseId: ex.id,
    })
  }
  return {
    sets,
    planned: exRows.map((e) => ({
      id: e.id,
      dayId: e.day_id,
      exerciseId: e.exercise_id,
      name: e.exercise?.name?.trim() || 'Ejercicio',
      sets: e.sets,
      rir: e.rir,
      rpe: e.rpe,
      percentRm: e.percent_rm,
    })),
    feedback: fbRows
      .filter((f) => f.note.trim() || f.effort != null)
      .map((f) => ({
        routineExerciseId: f.routine_exercise_id,
        name: exById.get(f.routine_exercise_id)?.exercise?.name?.trim() || 'Ejercicio',
        note: f.note.trim(),
        effort: f.effort,
        date: f.updated_at.slice(0, 10),
      }))
      .sort((a, b) => b.date.localeCompare(a.date)),
  }
}

// ─── Volumen por músculo (Resumen, Fuerza y volumen, Cierre) ────────────────

export interface RoutineVolume {
  routineId: string
  weeks: { index: number; name: string; start: string | null; end: string | null; volume: WeekVolume }[]
  settings: VolumeSettings
}

type VolBlock = {
  id: string
  name: string | null
  sort_order: number
  start_date: string | null
  end_date: string | null
  days: { id: string; day_name: string; sort_order: number; exercises: VolumeExerciseInput[] }[]
}

/** Series efectivas por músculo de cada semana de la rutina, con la misma cuenta del panel Volumen. */
export async function loadRoutineVolume(routineId: string, data: VolumeData): Promise<RoutineVolume> {
  const { data: blocks, error } = await supabase
    .from('routine_blocks')
    .select('id, name, sort_order, start_date, end_date, days:routine_days(id, day_name, sort_order, exercises:routine_exercises(*, exercise:exercise_library(name, muscle_group:muscle_groups(slug))))')
    .eq('routine_id', routineId)
    .order('sort_order')
  if (error) throw new Error(error.message)
  const settings = (data.profiles.find((p) => p.is_default) ?? data.profiles[0] ?? FACTORY_PROFILE).settings
  const ctx = { settings, factorOverrides: data.factorOverrides, methodNames: data.methodNames }
  return {
    routineId,
    settings,
    weeks: ((blocks ?? []) as unknown as VolBlock[]).map((b, i) => ({
      index: i + 1,
      name: b.name?.trim() || `Semana ${i + 1}`,
      start: b.start_date,
      end: b.end_date,
      volume: computeWeekVolume([...(b.days ?? [])].sort((a, c) => a.sort_order - c.sort_order), ctx),
    })),
  }
}

export function weekStatus(vol: WeekVolume, settings: VolumeSettings): Record<MuscleId, VolumeStatus> {
  return Object.fromEntries(MUSCLE_IDS.map((id) => [id, volumeStatus(vol.weighted[id], muscleTarget(settings, id))])) as Record<MuscleId, VolumeStatus>
}

// ─── Cuerpo y nutrición ─────────────────────────────────────────────────────

export interface BodyData {
  weights: { date: string; kg: number; source: 'registro' | 'medición' }[]
  measurements: { date: string; weight: number | null; bmi: number | null; fat: number | null; muscle: number | null }[]
  activePlan: { kcal: number | null; updated: string } | null
  followup: { last: string | null; next: string | null } | null
  symptoms: { date: string; discomfort: number | null; adherence: number | null; notes: string | null }[]
  photos: number
}

export async function loadBody(ownerId: string, studentId: string): Promise<BodyData> {
  const [w, m, plan, fu, sym, photos] = await Promise.all([
    supabase.from('student_weight_logs').select('logged_at, weight_kg').eq('student_id', studentId).order('logged_at'),
    supabase.from('nutrition_measurements').select('measured_at, weight_kg, bmi, body_fat_pct, muscle_mass_kg').eq('student_id', studentId).order('measured_at'),
    supabase.from('nutrition_patient_plan_versions').select('total_kcal, updated_at').eq('student_id', studentId).eq('is_active', true).limit(1),
    supabase.from('nutrition_patient_followups').select('last_consultation_date, next_consultation_date').eq('owner_id', ownerId).eq('student_id', studentId).limit(1),
    supabase
      .from('nutrition_symptom_checkins')
      .select('logged_at, digestive_discomfort_0_10, adherence_1_5, notes')
      .eq('student_id', studentId)
      .order('logged_at', { ascending: false })
      .limit(30),
    supabase.from('student_progress_photos').select('id', { count: 'exact', head: true }).eq('student_id', studentId),
  ])
  type M = { measured_at: string; weight_kg: number | null; bmi: number | null; body_fat_pct: number | null; muscle_mass_kg: number | null }
  const measurements = ((m.data ?? []) as M[]).map((x) => ({ date: x.measured_at.slice(0, 10), weight: x.weight_kg, bmi: x.bmi, fat: x.body_fat_pct, muscle: x.muscle_mass_kg }))
  const weights = [
    ...((w.data ?? []) as { logged_at: string; weight_kg: number }[]).map((x) => ({ date: x.logged_at.slice(0, 10), kg: Number(x.weight_kg), source: 'registro' as const })),
    ...measurements.filter((x) => x.weight != null).map((x) => ({ date: x.date, kg: Number(x.weight), source: 'medición' as const })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const p = ((plan.data ?? []) as { total_kcal: number | null; updated_at: string }[])[0]
  const f = ((fu.data ?? []) as { last_consultation_date: string | null; next_consultation_date: string | null }[])[0]
  type S = { logged_at: string; digestive_discomfort_0_10: number | null; adherence_1_5: number | null; notes: string | null }
  return {
    weights,
    measurements,
    activePlan: p ? { kcal: p.total_kcal, updated: p.updated_at.slice(0, 10) } : null,
    followup: f ? { last: f.last_consultation_date, next: f.next_consultation_date } : null,
    symptoms: ((sym.data ?? []) as S[]).map((s) => ({ date: s.logged_at.slice(0, 10), discomfort: s.digestive_discomfort_0_10, adherence: s.adherence_1_5, notes: s.notes })),
    photos: photos.count ?? 0,
  }
}

// ─── Notas y cierre ─────────────────────────────────────────────────────────

export interface ClosingData {
  review: { review: string; rating: number | null; share_ok: boolean; created_at: string } | null
  pdfs: { sent_at: string | null; sent_via: string | null; created_at: string }[]
  coachNotes: { id: string; content: string; is_done: boolean; created_at: string }[]
}

export async function loadClosing(ownerId: string, studentId: string, routineId: string | null): Promise<ClosingData> {
  const [rev, pdfs, notes] = await Promise.all([
    routineId ? supabase.from('routine_month_reviews').select('review, rating, share_ok, created_at').eq('routine_id', routineId).maybeSingle() : Promise.resolve({ data: null }),
    routineId ? supabase.from('routine_pdfs').select('sent_at, sent_via, created_at').eq('routine_id', routineId).order('created_at', { ascending: false }).limit(10) : Promise.resolve({ data: [] }),
    supabase.from('student_routine_notes').select('id, content, is_done, created_at').eq('owner_id', ownerId).eq('student_id', studentId).order('created_at', { ascending: false }).limit(50),
  ])
  return {
    review: (rev.data ?? null) as ClosingData['review'],
    pdfs: (pdfs.data ?? []) as ClosingData['pdfs'],
    coachNotes: (notes.data ?? []) as ClosingData['coachNotes'],
  }
}

// ─── Hábitos (Bienestar) ────────────────────────────────────────────────────

export interface HabitsData {
  habits: DashHabit[]
  logs: HabitLogLite[]
}

/** Hábitos asignados al alumno (y los que marcó aunque ya no los tenga) con sus registros del último año. */
export async function loadHabits(studentId: string, today: string): Promise<HabitsData> {
  const from = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`
  const [selRes, logRows] = await Promise.all([
    supabase.from('student_habit_selections').select('habit_id, created_at').eq('student_id', studentId),
    fetchAllPages<{ habit_id: string; log_date: string }>((first, last) =>
      supabase
        .from('habit_logs')
        .select('habit_id, log_date')
        .eq('student_id', studentId)
        .gte('log_date', from)
        .lte('log_date', today)
        .order('log_date')
        .order('habit_id')
        .range(first, last),
    ),
  ])
  const sels = (selRes.data ?? []) as { habit_id: string; created_at: string | null }[]
  const logs = logRows.map((l) => ({ habitId: l.habit_id, date: l.log_date }))
  const ids = [...new Set([...sels.map((s) => s.habit_id), ...logs.map((l) => l.habitId)])]
  if (!ids.length) return { habits: [], logs: [] }
  const { data } = await supabase.from('habits').select('id, name, sort_order').in('id', ids).order('sort_order')
  const since = new Map(sels.map((s) => [s.habit_id, s.created_at?.slice(0, 10) ?? null]))
  const firstLog = new Map<string, string>()
  for (const l of logs) if (!firstLog.has(l.habitId) || l.date < firstLog.get(l.habitId)!) firstLog.set(l.habitId, l.date)
  const habits = ((data ?? []) as { id: string; name: string }[]).map((h) => {
    // Si marcó días antes de la fecha de asignación (se reasignó), cuenta desde el primer registro.
    const s = since.get(h.id) ?? null
    const f = firstLog.get(h.id) ?? null
    return { id: h.id, name: h.name.trim() || 'Hábito', since: s && f && f < s ? f : s, assigned: since.has(h.id) }
  })
  return { habits, logs }
}
