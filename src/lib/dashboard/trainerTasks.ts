import { supabase } from '@/lib/supabase'

/**
 * Feedback nov24 (punto 5): tareas propias del entrenador en el Inicio, generales o de un alumno, con check.
 * Requiere 20261128120000_tareas_del_entrenador.sql. La fecha límite y «En progreso», además,
 * 20261230130000_tareas_con_fecha_y_en_progreso.sql: sin esa, el resto anda igual y al usarlas avisa qué falta.
 */
export const TRAINER_TASKS_MIGRATION = '20261128120000_tareas_del_entrenador.sql'
export const TRAINER_TASKS_DATES_MIGRATION = '20261230130000_tareas_con_fecha_y_en_progreso.sql'
export const TRAINER_TASK_MAX = 300
/** Las hechas se siguen viendo (para deshacer) durante esta cantidad de días. */
export const DONE_VISIBLE_DAYS = 7

export interface TrainerTask {
  id: string
  student_id: string | null
  text: string
  done_at: string | null
  created_at: string
  /** Fecha límite (YYYY-MM-DD). */
  due_on: string | null
  /** Con valor y sin `done_at` = en progreso. */
  started_at: string | null
}

const fromRow = (r: Partial<TrainerTask>): TrainerTask => ({
  id: r.id!,
  student_id: r.student_id ?? null,
  text: r.text ?? '',
  done_at: r.done_at ?? null,
  created_at: r.created_at!,
  due_on: r.due_on ?? null,
  started_at: r.started_at ?? null,
})

const friendly = (msg: string | undefined) =>
  /due_on|started_at/.test(msg ?? '') ? `Falta correr la migración ${TRAINER_TASKS_DATES_MIGRATION}` : /trainer_tasks/.test(msg ?? '') && /exist|schema cache/i.test(msg ?? '') ? `Falta correr la migración ${TRAINER_TASKS_MIGRATION}` : (msg ?? 'Error')

/** `null` sin la migración. */
export async function fetchTrainerTasks(ownerId: string): Promise<TrainerTask[] | null> {
  const { data, error } = await supabase.from('trainer_tasks').select('*').eq('owner_id', ownerId).order('created_at')
  if (error) return null
  return ((data ?? []) as Partial<TrainerTask>[]).map(fromRow)
}

export async function addTrainerTask(ownerId: string, text: string, studentId: string | null, dueOn: string | null = null): Promise<TrainerTask> {
  const clean = text.trim().slice(0, TRAINER_TASK_MAX)
  if (!clean) throw new Error('Escribí la tarea')
  const { data, error } = await supabase
    .from('trainer_tasks')
    .insert({ owner_id: ownerId, text: clean, student_id: studentId, ...(dueOn ? { due_on: dueOn } : {}) })
    .select('*')
    .single()
  if (error) throw new Error(friendly(error.message))
  return fromRow(data as Partial<TrainerTask>)
}

export async function setTrainerTaskDone(id: string, done: boolean): Promise<void> {
  const { error } = await supabase.from('trainer_tasks').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id)
  if (error) throw new Error(friendly(error.message))
}

export type TrainerTaskPatch = Partial<Pick<TrainerTask, 'text' | 'student_id' | 'due_on' | 'started_at'>>

/** Guarda solo lo que cambió. */
export async function updateTrainerTask(id: string, patch: TrainerTaskPatch): Promise<void> {
  const next = { ...patch }
  if (next.text != null) {
    next.text = next.text.trim().slice(0, TRAINER_TASK_MAX)
    if (!next.text) throw new Error('Escribí la tarea')
  }
  const { error } = await supabase.from('trainer_tasks').update(next).eq('id', id)
  if (error) throw new Error(friendly(error.message))
}

export async function deleteTrainerTask(id: string): Promise<void> {
  const { error } = await supabase.from('trainer_tasks').delete().eq('id', id)
  if (error) throw new Error(friendly(error.message))
}

/** Pendientes (las más viejas primero) y hechas de la última semana (las últimas primero). */
export function splitTrainerTasks(tasks: TrainerTask[], now = new Date()): { pending: TrainerTask[]; done: TrainerTask[] } {
  const since = now.getTime() - DONE_VISIBLE_DAYS * 86_400_000
  const pending = tasks.filter((t) => !t.done_at).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const done = tasks
    .filter((t) => t.done_at && new Date(t.done_at).getTime() >= since)
    .sort((a, b) => b.done_at!.localeCompare(a.done_at!))
  return { pending, done }
}
