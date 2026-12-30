import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { addTrainerTask, deleteTrainerTask, fetchTrainerTasks, setTrainerTaskDone, splitTrainerTasks, updateTrainerTask, type TrainerTask, type TrainerTaskPatch } from '@/lib/dashboard/trainerTasks'

/** Tareas propias del entrenador (`trainer_tasks`): generales o de un alumno, con pendiente / en progreso / hecha. */
export function useTrainerTasks(ownerId: string) {
  const qc = useQueryClient()
  const key = ['v2', 'trainer-tasks', ownerId]
  const q = useQuery({ queryKey: key, queryFn: () => fetchTrainerTasks(ownerId), staleTime: 30_000 })
  const set = (fn: (prev: TrainerTask[]) => TrainerTask[]) => qc.setQueryData<TrainerTask[] | null>(key, (prev) => (prev ? fn(prev) : prev))
  const { pending, done } = useMemo(() => splitTrainerTasks(q.data ?? []), [q.data])
  const fail = (e: unknown, fallback: string) => {
    toast.error(e instanceof Error ? e.message : fallback)
    void qc.invalidateQueries({ queryKey: key })
  }
  return {
    /** Falta la tabla: no se puede anotar. */
    missing: q.data === null,
    pending,
    done,
    async add(text: string, studentId: string | null, dueOn: string | null): Promise<boolean> {
      try {
        const t = await addTrainerTask(ownerId, text, studentId, dueOn)
        set((prev) => [...prev, t])
        return true
      } catch (e) {
        fail(e, 'No se pudo guardar la tarea')
        return false
      }
    },
    async toggle(t: TrainerTask, isDone: boolean) {
      set((prev) => prev.map((x) => (x.id === t.id ? { ...x, done_at: isDone ? new Date().toISOString() : null } : x)))
      try {
        await setTrainerTaskDone(t.id, isDone)
      } catch (e) {
        fail(e, 'No se pudo guardar')
      }
    },
    async update(t: TrainerTask, patch: TrainerTaskPatch): Promise<boolean> {
      set((prev) => prev.map((x) => (x.id === t.id ? { ...x, ...patch } : x)))
      try {
        await updateTrainerTask(t.id, patch)
        return true
      } catch (e) {
        fail(e, 'No se pudo guardar')
        return false
      }
    },
    async remove(t: TrainerTask) {
      set((prev) => prev.filter((x) => x.id !== t.id))
      try {
        await deleteTrainerTask(t.id)
      } catch (e) {
        fail(e, 'No se pudo borrar')
      }
    },
  }
}
