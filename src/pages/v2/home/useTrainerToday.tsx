import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { markReminderSent, unmarkReminderSent, useActiveStudents, useIncomes, useSentReminders } from '@/data/finance'
import { useDailyMissions, ymdLocal, type DailyTaskRow, type MissionDef } from '@/data/dailyTasks'
import { fetchNewWebRequests } from '@/data/marketplace'
import { useWebPlanPrices } from '@/data/priceIncrease'
import { fetchRoutineList, routineKeys } from '@/data/routines'
import { loadWeekStatusByOwner } from '@/lib/checkIn/routineWeekProgress'
import { loadWeeklyPeriodStartYmd, weeklyPeriodMondayUtc } from '@/lib/checkIn/weeklyPeriod'
import { loadStudentsMissingCheckIn } from '@/lib/dashboard/dashboardTrainerOps'
import { daysFromToday, namesPreview } from '@/lib/dashboard/homeFormat'
import { lastWeekSpans } from '@/lib/dashboard/workCalendar'
import { buildPaymentBoard, monthKey, webPlanPriceMap, type StudentPaymentRow } from '@/lib/finance/studentPayments'
import { fetchUnreadUrgentMessages } from '@/lib/routine/studentTrainingLog'
import { buildWeekAlerts, loadWeekAlertData } from '@/lib/routine/trainingWeek'
import { computeListLights, loadListLightsInput } from '@/lib/studentDashboard/listLights'
import { loadThresholds } from '@/lib/studentDashboard/trafficLight'
import { studentHref } from '@/lib/students/studentHref'
import { supabase } from '@/lib/supabase'
import { TRAINER_WEEKLY_REMINDERS, isTrainerReminderHighlightedToday } from '@/lib/trainerWeeklyReminders'

const DAY_MS = 86_400_000

/** Copy de los avisos semanales del entrenador. */
export const WEEKLY_COPY: Record<string, { title: string; meta: string; cta: string; href: string }> = {
  'checkins-send-friday': {
    title: 'Hoy es viernes: mandá el feedback semanal',
    meta: 'Link general al grupo o uno por alumno desde Consulta semanal',
    cta: 'Ir a enviar',
    href: '/feedback',
  },
  'off-context-wednesday': {
    title: 'Hoy es miércoles: Saliendo de contexto',
    meta: 'Armá el hilo de la semana',
    cta: 'Armar el hilo',
    href: '/contexto',
  },
}

/** Todo lo que el Inicio del entrenador calcula para hoy, ya cruzado con lo que tildó. */
export function useTrainerToday(ownerId: string, today: Date) {
  const period = monthKey(today)
  const todayKey = ymdLocal(today)
  const weekStart = useMemo(() => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    return d
  }, [today])
  const weekKey = ymdLocal(weekStart)

  const studentsQ = useActiveStudents()
  const incomesQ = useIncomes()
  const sentQ = useSentReminders(period)
  const plansQ = useWebPlanPrices()
  const students = useMemo(() => studentsQ.data ?? [], [studentsQ.data])
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students])

  const routinesQ = useQuery({ queryKey: routineKeys.list(ownerId), queryFn: () => fetchRoutineList(ownerId) })

  // Feedback nov3: el alumno avisa «terminé mi semana X» desde su link; le toca la devolución (los lunes).
  const devolutionsQ = useQuery({
    queryKey: ['v2', 'week-done-notices', ownerId],
    queryFn: async () => {
      const since = new Date(today.getTime() - 8 * DAY_MS)
      const { data, error } = await supabase
        .from('student_urgent_messages')
        .select('id, student_id, week_number, created_at')
        .eq('owner_id', ownerId)
        .eq('kind', 'week_done')
        .gte('created_at', since.toISOString())
        .order('created_at', { ascending: false })
      if (error) return []
      return (data ?? []) as { id: string; student_id: string; week_number: number | null; created_at: string }[]
    },
  })

  // Alumnos que en su último aviso marcaron que cerraron el mes o están en la última semana.
  const closingQ = useQuery({ queryKey: ['v2', 'closing-month', ownerId], queryFn: async () => [...(await loadWeekStatusByOwner(ownerId)).entries()] })

  // Planes de alimentación que vencen en una semana (o vencieron hace poco) y siguen vigentes.
  const mealPlansQ = useQuery({
    queryKey: ['v2', 'meal-plans-ending', ownerId, todayKey],
    queryFn: async () => {
      const { data } = await supabase
        .from('trainer_student_meal_plans')
        .select('id, title, end_date, student_id, student:students(full_name, status)')
        .eq('owner_id', ownerId)
        .is('completed_at', null)
        .not('end_date', 'is', null)
        .gte('end_date', ymdLocal(new Date(today.getTime() - 14 * DAY_MS)))
        .lte('end_date', ymdLocal(new Date(today.getTime() + 7 * DAY_MS)))
      return ((data ?? []) as unknown as {
        id: string
        title: string
        end_date: string
        student_id: string
        student?: { full_name?: string | null; status?: string | null } | null
      }[]).filter((m) => (m.student?.status ?? 'activo') === 'activo')
    },
  })

  const messagesQ = useQuery({
    queryKey: ['v2', 'urgent-messages', ownerId],
    queryFn: () => fetchUnreadUrgentMessages(ownerId),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const requestsQ = useQuery({
    queryKey: ['marketplace', 'new-requests', ownerId],
    queryFn: () => fetchNewWebRequests(ownerId),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
  // Lo que registró cada alumno en su rutina: avisos de la semana y fechas de la última semana.
  const trainingQ = useQuery({
    queryKey: ['v2', 'training-week', ownerId, todayKey],
    staleTime: 60_000,
    queryFn: async () => {
      const [data, missing] = await Promise.all([
        loadWeekAlertData(ownerId),
        loadStudentsMissingCheckIn(ownerId, weeklyPeriodMondayUtc(loadWeeklyPeriodStartYmd(ownerId))),
      ])
      if (!data) return { alerts: [], lastWeeks: [] }
      return {
        alerts: buildWeekAlerts({
          routines: data.routines,
          statusOf: (id) => data.status.get(id),
          missingForm: new Set(missing.map((m) => m.id)),
          today,
          todayYmd: todayKey,
        }),
        lastWeeks: lastWeekSpans(data.routines),
      }
    },
  })
  const lightIds = useMemo(() => students.map((s) => s.id).sort(), [students])
  const lightsQ = useQuery({
    queryKey: ['student-list-lights', ownerId, lightIds, todayKey],
    queryFn: () => loadListLightsInput(ownerId, lightIds, todayKey),
    enabled: lightIds.length > 0,
    staleTime: 5 * 60_000,
  })
  const lights = useMemo(() => (lightsQ.data ? computeListLights(lightsQ.data, loadThresholds()) : undefined), [lightsQ.data])

  const board = useMemo(
    () =>
      buildPaymentBoard({
        students,
        incomes: (incomesQ.data ?? []).filter((i) => (i.scope ?? 'business') === 'business' && i.student_id),
        month: new Date(today.getFullYear(), today.getMonth(), 1),
        today,
        planPrices: webPlanPriceMap(plansQ.data),
      }),
    [students, incomesQ.data, today, plansQ.data],
  )
  const payItems = useMemo(() => {
    const sent = new Set((sentQ.data ?? []).map((r) => `${r.student_id}:${r.kind}`))
    return board.filter((r) => r.reminder && !sent.has(`${r.studentId}:${r.reminder}`))
  }, [board, sentQ.data])
  /** Todavía no pagaron y su día cae más adelante en esta misma semana. */
  const payingThisWeek = useMemo(() => {
    const sunday = ymdLocal(new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6))
    return board.filter((r) => r.timing === 'antes' && r.state === 'pendiente' && r.dueDate && r.dueDate > todayKey && r.dueDate <= sunday)
  }, [board, weekStart, todayKey])
  const money = useMemo(
    () => ({
      cobrado: board.reduce((a, r) => a + r.paid, 0),
      esperado: board.reduce((a, r) => a + Math.max(r.expected, r.paid), 0),
      owing: board.filter((r) => r.state === 'vencido' || r.state === 'falta' || r.state === 'parcial' || (r.state === 'pendiente' && r.timing !== 'antes')).length,
    }),
    [board],
  )

  const without = useMemo(() => {
    const withRoutine = new Set((routinesQ.data ?? []).filter((r) => r.student_id && (r.status === 'activa' || r.status === 'por_vencer')).map((r) => r.student_id))
    return routinesQ.data ? students.filter((s) => !withRoutine.has(s.id)) : []
  }, [routinesQ.data, students])

  const weekly = useMemo(() => TRAINER_WEEKLY_REMINDERS.filter((r) => WEEKLY_COPY[r.id] && isTrainerReminderHighlightedToday(r, today)), [today])
  const devolutions = useMemo(
    () => (devolutionsQ.data ?? []).flatMap((m) => { const student = byId.get(m.student_id); return student ? [{ ...m, student }] : [] }),
    [devolutionsQ.data, byId],
  )
  const closing = useMemo(
    () =>
      (closingQ.data ?? []).flatMap(([id, st]) => {
        const student = byId.get(id)
        return student && (st.finished || st.lastWeek) ? [{ student, st }] : []
      }),
    [closingQ.data, byId],
  )
  const mealPlans = useMemo(
    () => (mealPlansQ.data ?? []).map((m) => ({ m, days: daysFromToday(m.end_date, today) })).sort((a, b) => a.days - b.days),
    [mealPlansQ.data, today],
  )

  // Las claves se guardan en la base: si cambian, lo ya tildado vuelve a aparecer.
  const keys = useMemo(
    () => ({
      closing: (studentId: string, at: string | null) => `cierre:${studentId}:${(at ?? '').slice(0, 10)}`,
      weekly: (id: string) => `aviso:${id}:${todayKey}`,
      mealPlan: (id: string) => `plan-fin:${id}`,
      devolution: (id: string) => `devolucion:${id}`,
      without: `rutina-sin:${weekKey}`,
      cobro: (r: StudentPaymentRow) => `cobro:${r.studentId}:${period}:${r.reminder}`,
    }),
    [todayKey, weekKey, period],
  )

  const defs = useMemo<MissionDef[]>(() => {
    const out: MissionDef[] = []
    for (const r of weekly) {
      const c = WEEKLY_COPY[r.id]!
      out.push({ key: keys.weekly(r.id), category: 'avisos', title: c.title, detail: c.meta, href: c.href })
    }
    for (const { m, days } of mealPlans)
      out.push({
        key: keys.mealPlan(m.id),
        category: 'avisos',
        title: `Plan de alimentación de ${m.student?.full_name ?? 'Alumno'}`,
        detail: days < 0 ? 'Venció: armá el que sigue.' : 'Está por vencer: armá el que sigue.',
        href: '/meal-plans',
      })
    for (const d of devolutions)
      out.push({
        key: keys.devolution(d.id),
        category: 'feedback',
        title: `Devolución a ${d.student.full_name}${d.week_number ? `: terminó su semana ${d.week_number}` : ''}`,
        href: studentHref(d.student_id, 'bienestar'),
      })
    for (const { student, st } of closing)
      out.push({
        key: keys.closing(student.id, st.submittedAt),
        category: 'rutinas',
        title: `${student.full_name} ${st.finished ? 'cerró su mes' : 'está en su última semana'}: armá la que sigue`,
        href: studentHref(student.id, 'rutina'),
      })
    if (without.length) out.push({ key: keys.without, category: 'rutinas', title: `${without.length} sin rutina activa`, detail: namesPreview(without), href: '/students' })
    for (const r of payItems) out.push({ key: keys.cobro(r), category: 'cobros', title: `Cobrar a ${r.fullName}`, href: studentHref(r.studentId, 'datos') })
    return out
  }, [weekly, mealPlans, devolutions, closing, without, payItems, keys])

  const missions = useDailyMissions(ownerId, defs, today)
  const defByKey = useMemo(() => new Map(defs.map((d) => [d.key, d])), [defs])

  /** Tilda y avisa con «Deshacer» a mano, por si fue sin querer. */
  function complete(target: string | DailyTaskRow) {
    const def = typeof target === 'string' ? defByKey.get(target) : target
    if (!def) return
    missions.complete(def)
    toast(
      (t) => (
        <span className="flex items-center gap-3 text-sm">
          <span className="min-w-0 max-w-[16rem] truncate">Hecha: {def.title}</span>
          <Button
            type="button"
            variant="soft"
            size="sm"
            onClick={() => {
              missions.undo(def)
              toast.dismiss(t.id)
            }}
          >
            Deshacer
          </Button>
        </span>
      ),
      { duration: 6000 },
    )
  }
  async function undo(row: DailyTaskRow) {
    missions.undo(row)
    // Cobro: también vuelve a la lista de avisos de pago (si se había marcado como avisado).
    const m = /^cobro:([^:]+):([^:]+):(due|overdue)$/.exec(row.task_key)
    if (m) await unmarkReminderSent({ student_id: m[1]!, period: m[2]!, kind: m[3] as 'due' | 'overdue' })
  }
  async function markPaymentNotified(r: StudentPaymentRow): Promise<boolean> {
    if (!r.reminder) return false
    const err = await markReminderSent({ student_id: r.studentId, period, kind: r.reminder })
    if (err) toast.error(err)
    return !err
  }

  return {
    today,
    todayKey,
    weekStart,
    loading: studentsQ.isPending || incomesQ.isPending || !missions.ready,
    routinesLoading: routinesQ.isPending,
    devolutionsLoading: devolutionsQ.isPending,
    students,
    byId,
    lights,
    messages: messagesQ.data ?? [],
    requests: requestsQ.data ?? [],
    alerts: trainingQ.data?.alerts ?? [],
    lastWeeks: trainingQ.data?.lastWeeks ?? [],
    weekly,
    mealPlans,
    devolutions,
    closing,
    without,
    payItems,
    payingThisWeek,
    money,
    keys,
    missions,
    complete,
    undo,
    markPaymentNotified,
  }
}

export type TrainerToday = ReturnType<typeof useTrainerToday>
