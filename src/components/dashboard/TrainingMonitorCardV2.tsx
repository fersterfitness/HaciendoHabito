import { useEffect, useId, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { buildTrainingMonitor, loadMonitorLogs, loadMonitorRoutines, monitorFeed, monitorSummary, weekActivity, weekMatrix } from '@/lib/routine/trainingMonitor'
import { cn } from '@/lib/utils'

/** Cada cuánto se vuelve a preguntar qué anotaron los alumnos (tarjeta del Inicio). */
const REFRESH_MS = 30_000
/** En la pantalla del monitor se pregunta más seguido, por si el aviso instantáneo no está habilitado. */
export const MONITOR_FAST_REFRESH_MS = 10_000

export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? full

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn('relative flex h-2 w-2', className)} aria-hidden>
      <span className="absolute inline-flex h-full w-full rounded-full bg-status-ok opacity-60 motion-safe:animate-ping" />
      <span className="relative inline-flex h-full w-full rounded-full bg-status-ok" />
    </span>
  )
}

/**
 * Datos del monitor (rutinas activas + lo anotado), compartidos por la pantalla y la tarjeta del Inicio.
 *
 * Tiempo real: se suscribe a los cambios de `routine_exercise_logs` y `routine_day_logs`; cada aviso
 * vuelve a pedir los datos al instante. Si esas tablas no están publicadas para tiempo real (falta la
 * migración 20261118120000_training_monitor_realtime.sql) no llega ningún aviso y queda el refresco
 * periódico, que en la pantalla del monitor es cada 10 segundos.
 */
export function useTrainingMonitor(ownerId: string, opts: { refreshMs?: number; realtime?: boolean } = {}) {
  const refreshMs = opts.refreshMs ?? REFRESH_MS
  const queryClient = useQueryClient()
  // Cada uso del hook (pantalla del monitor, avisos) abre su propio canal: con el mismo nombre se pisarían.
  const instance = useId()
  // El reloj avanza solo: así «entrenando ahora» caduca aunque no lleguen datos nuevos.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), Math.min(refreshMs, 15_000))
    return () => window.clearInterval(id)
  }, [refreshMs])

  const routinesQ = useQuery({
    queryKey: ['v2', 'training-monitor-routines', ownerId],
    staleTime: 5 * 60_000,
    queryFn: () => loadMonitorRoutines(ownerId),
  })
  const routineIds = useMemo(() => (routinesQ.data ?? []).map((r) => r.id).sort(), [routinesQ.data])
  const logsKey = useMemo(() => ['v2', 'training-monitor-logs', ownerId, routineIds.join(',')], [ownerId, routineIds])
  const logsQ = useQuery({
    queryKey: logsKey,
    enabled: routineIds.length > 0,
    refetchInterval: refreshMs,
    refetchOnWindowFocus: true,
    queryFn: () => loadMonitorLogs(routineIds),
  })

  // Aviso instantáneo: cada serie o cierre que guarda un alumno dispara un pedido de datos.
  const [pushed, setPushed] = useState(false)
  useEffect(() => {
    if (!opts.realtime || routineIds.length === 0) return
    let timer: number | null = null
    const bump = () => {
      setPushed(true)
      // Varias series seguidas → un solo pedido.
      if (timer == null)
        timer = window.setTimeout(() => {
          timer = null
          void queryClient.invalidateQueries({ queryKey: logsKey })
        }, 400)
    }
    const channel = supabase
      .channel(`training-monitor-${ownerId}-${instance}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'routine_exercise_logs' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'routine_day_logs' }, bump)
      .subscribe()
    return () => {
      if (timer != null) window.clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [opts.realtime, ownerId, routineIds.length, logsKey, queryClient, instance])

  const input = useMemo(
    () => ({ routines: routinesQ.data ?? [], setLogs: logsQ.data?.setLogs ?? [], dayLogs: logsQ.data?.dayLogs ?? [], feedback: logsQ.data?.feedback ?? [], now }),
    [routinesQ.data, logsQ.data, now],
  )
  const rows = useMemo(() => buildTrainingMonitor(input), [input])
  const week = useMemo(() => weekActivity(input), [input])
  const matrix = useMemo(() => weekMatrix(input), [input])
  const feed = useMemo(() => monitorFeed(input), [input])
  const summary = useMemo(() => monitorSummary({ rows, setLogs: input.setLogs, now: input.now }), [rows, input])
  const empty = !routinesQ.isPending && (routinesQ.data ?? []).length === 0
  return {
    rows,
    week,
    matrix,
    feed,
    summary,
    now,
    updatedAt: logsQ.dataUpdatedAt || now.getTime(),
    /** true cuando ya llegó al menos un aviso instantáneo en esta visita. */
    pushed,
    loading: routinesQ.isPending || (!empty && logsQ.isPending),
    empty,
  }
}
