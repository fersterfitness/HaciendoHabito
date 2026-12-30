import { forwardRef, isValidElement, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import {
  CalendarClock,
  CheckCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  ClipboardList,
  Copy,
  HeartPulse,
  LayoutGrid,
  Ruler,
  Users,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import {
  AvatarV2,
  CardV2,
  GreetingV2,
  MetaChipV2,
  PageV2,
  PillButtonV2,
  PulseCardV2,
  SectionTitleV2,
  SegmentedV2,
  StatStripV2,
  TagV2,
  TaskCardV2,
  TASK_LIST_V2,
  TASK_PANEL_V2,
} from '@/components/v2/ui'
import { TopBarV2 } from '@/components/v2/TopBarV2'
import { birthdayMessage } from '@/components/dashboard/BirthdayGreetings'
import { PriceIncreaseNotice } from '@/components/dashboard/PriceIncreaseNotice'
import { NextConsultCardV2 } from '@/components/dashboard/NextConsultCardV2'
import { SuggestedMenuCardV2 } from '@/components/dashboard/SuggestedMenuCardV2'
import { MenuPatientPicker } from '@/components/nutrition/SeasonalMenusV2'
import type { SeasonalMenuTemplate } from '@/lib/nutrition/seasonalMenuLibrary'
import { GettingStartedV2 } from '@/components/dashboard/GettingStartedV2'
import { UrgentMessagesPanelV2 } from '@/components/dashboard/UrgentMessagesPanelV2'
import { WebRequestsPanelV2 } from '@/components/dashboard/WebRequestsPanelV2'
import { DaySummaryCardV2 } from '@/components/dashboard/DaySummaryCardV2'
import { UpcomingConsultCardV2 } from '@/components/dashboard/UpcomingConsultCardV2'
import { recordMenuUse } from '@/lib/nutrition/menuSuggestions'
import { canSeeTraining } from '@/config/navigation'
import { markReminderSent, useActiveStudents, useIncomes, useSentReminders } from '@/data/finance'
import { useWebPlanPrices } from '@/data/priceIncrease'
import { useAppNavigate } from '@/hooks/useAppNavigate'
import { loadNutritionistOps } from '@/lib/dashboard/nutritionistOps'
import { buildNutritionistToday, tomorrowReminderMessage, type TodayAppointment } from '@/lib/dashboard/nutritionistToday'
import { buildPaymentBoard, monthKey, reminderMessage, webPlanPriceMap, type StudentPaymentRow } from '@/lib/finance/studentPayments'
import { supabase } from '@/lib/supabase'
import { copyWhatsAppMessage, normalizePhoneForWhatsApp, shareToWhatsApp, WHATSAPP_DIRECT_PASTE_HINT } from '@/lib/whatsapp'
import { cn, formatCurrency } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { daysToBirthday, firstName, fmtDay, greetingFor, greetName, namesPreview as names } from '@/lib/dashboard/homeFormat'
import { TrainerHomeV2 } from './home/TrainerHomeV2'


type AppointmentLite = {
  id: string
  title: string
  starts_at: string
  ends_at: string | null
  status: string
  student?: { full_name?: string | null } | null
}

type Filter = 'all' | 'cobros' | 'turnos' | 'seguimiento'

const DAY_MS = 86_400_000

/**
 * Turnos de mañana a los que ya se les mandó (o se descartó) el recordatorio. Se guarda en
 * `appointment_reminders` (canal whatsapp) para que valga en todos los dispositivos; esta copia local
 * hace que la tarjeta se vaya al instante y cubre si la escritura falla.
 */
const REMINDED_KEY = 'hh-appt-reminded'
function readReminded(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(REMINDED_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}
function saveReminded(ids: Set<string>) {
  try {
    localStorage.setItem(REMINDED_KEY, JSON.stringify([...ids].slice(-200)))
  } catch {
    /* sin almacenamiento: vuelve a salir al recargar */
  }
}

/** Cada tarjeta de «Para hoy»: entran en cascada y, al resolverse, se van hacia el costado. */
// Con forwardRef: AnimatePresence en modo «popLayout» necesita medir cada tarjeta al sacarla.
const AnimatedTask = forwardRef<HTMLDivElement, { index: number; late?: boolean; children: ReactNode }>(function AnimatedTask({ index, late, children }, ref) {
  return (
    <motion.div
      ref={ref}
      layout
      // Lo atrasado va arriba (order 1) y lo de hoy abajo (order 3); los títulos de grupo ocupan 0 y 2.
      style={{ order: late ? 1 : 3 }}
      className="sm:grid sm:grid-cols-subgrid"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, transition: { delay: Math.min(index, 8) * 0.045, type: 'spring', stiffness: 320, damping: 30 } }}
      exit={{ opacity: 0, scale: 0.96, x: 24, transition: { duration: 0.22 } }}
    >
      {children}
    </motion.div>
  )
})

/** Plata corta para la franja del celu: $296k, $1,2M. */
const shortMoney = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace('.', ',')}M` : n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${Math.round(n)}`

/** Inicio v2: el entrenador tiene el suyo (tablero); los demás profesionales, la lista «Para hoy». */
export function DashboardV2Page() {
  const { user, profile } = useAuthStore()
  if (user && canSeeTraining(profile?.role)) return <TrainerHomeV2 ownerId={user.id} />
  return <ProfessionalHomeV2 />
}

/**
 * Inicio de la nutricionista (y del resto de los profesionales): lo que hay que hacer hoy en una sola lista
 * (con la acción en la misma fila), la agenda y los cumpleaños al costado (si hay).
 */
function ProfessionalHomeV2() {
  const { user, profile } = useAuthStore()
  const navigate = useAppNavigate()
  const role = profile?.role
  const handlesMoney = role === 'nutritionist'
  const [filter, setFilter] = useState<Filter>('all')

  const today = useMemo(() => new Date(), [])
  const isNutri = role === 'nutritionist'
  const [menuToUse, setMenuToUse] = useState<SeasonalMenuTemplate | null>(null)
  // Reloj para la cuenta regresiva de la próxima consulta.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  const [reminded, setReminded] = useState(readReminded)
  const period = monthKey(today)

  const studentsQ = useActiveStudents()
  const incomesQ = useIncomes()
  const sentQ = useSentReminders(period)
  const students = useMemo(() => studentsQ.data ?? [], [studentsQ.data])
  /** Foto del alumno por nombre (las tareas traen el nombre; los alumnos activos, la ruta de la foto). */
  const photoByName = useMemo(() => new Map(students.filter((s) => s.avatar_path).map((s) => [s.full_name, s.avatar_path])), [students])
  const photo = (name: string) => photoByName.get(name) ?? null

  // Semana de lunes a domingo, para la tira de días de la agenda.
  const weekStart = useMemo(() => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    return d
  }, [today])
  const [selectedDay, setSelectedDay] = useState(() => (today.getDay() + 6) % 7)

  const appointmentsQ = useQuery({
    queryKey: ['v2', 'appointments-week', user?.id, format(weekStart, 'yyyy-MM-dd')],
    enabled: Boolean(user),
    queryFn: async () => {
      const end = new Date(weekStart.getTime() + 7 * DAY_MS)
      const { data } = await supabase
        .from('appointments')
        .select('id, title, starts_at, ends_at, status, student:students(full_name)')
        .eq('owner_id', user!.id)
        .in('status', ['scheduled', 'confirmed'])
        .gte('starts_at', weekStart.toISOString())
        .lt('starts_at', end.toISOString())
        .order('starts_at')
      return (data ?? []) as unknown as AppointmentLite[]
    },
  })

  // Nutricionista: turnos de hoy y mañana (con teléfono), quién tiene turno a futuro, registros de síntomas y seguimiento.
  const nutriQ = useQuery({
    queryKey: ['v2', 'nutri-today', user?.id, format(today, 'yyyy-MM-dd')],
    enabled: Boolean(user) && isNutri,
    queryFn: async () => {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
      const end = new Date(start.getTime() + 2 * DAY_MS)
      const since = new Date(start.getTime() - 14 * DAY_MS).toISOString().slice(0, 10)
      const [appts, future, checkins, ops] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, student_id, title, starts_at, ends_at, status, student:students(full_name, phone)')
          .eq('owner_id', user!.id)
          .in('status', ['scheduled', 'confirmed'])
          .gte('starts_at', start.toISOString())
          .lt('starts_at', end.toISOString())
          .order('starts_at'),
        supabase
          .from('appointments')
          .select('student_id')
          .eq('owner_id', user!.id)
          .in('status', ['scheduled', 'confirmed'])
          .gte('starts_at', new Date().toISOString())
          .limit(1000),
        supabase
          .from('nutrition_symptom_checkins')
          .select('student_id, logged_at, digestive_discomfort_0_10, adherence_1_5')
          .eq('owner_id', user!.id)
          .gte('logged_at', since)
          .limit(2000),
        loadNutritionistOps(user!.id),
      ])
      const apptIds = ((appts.data ?? []) as { id: string }[]).map((a) => a.id)
      const sent = apptIds.length
        ? await supabase
            .from('appointment_reminders')
            .select('appointment_id')
            .in('appointment_id', apptIds)
            .eq('channel', 'whatsapp')
            .eq('status', 'sent')
        : { data: [] }
      type Row = {
        id: string
        student_id: string | null
        title: string | null
        starts_at: string
        ends_at: string | null
        status: string
        student?: { full_name?: string | null; phone?: string | null } | null
      }
      return {
        appointments: ((appts.data ?? []) as unknown as Row[]).map<TodayAppointment>((a) => ({
          id: a.id,
          student_id: a.student_id,
          starts_at: a.starts_at,
          ends_at: a.ends_at,
          status: a.status,
          title: a.title,
          full_name: a.student?.full_name ?? a.title ?? 'Turno',
          phone: a.student?.phone ?? null,
        })),
        // Lista y no Set: el resultado se guarda en el navegador y un Set vuelve como objeto vacío.
        withFuture: ((future.data ?? []) as { student_id: string | null }[]).map((r) => r.student_id).filter((x): x is string => !!x),
        checkins: (checkins.data ?? []) as {
          student_id: string
          logged_at: string
          digestive_discomfort_0_10: number | null
          adherence_1_5: number | null
        }[],
        ops,
        remindedIds: ((sent.data ?? []) as { appointment_id: string }[]).map((r) => r.appointment_id),
      }
    },
  })
  const remindedAll = useMemo(() => new Set([...reminded, ...(nutriQ.data?.remindedIds ?? [])]), [reminded, nutriQ.data])
  const nutri = useMemo(
    () =>
      buildNutritionistToday({
        appointments: nutriQ.data?.appointments ?? [],
        // Array.isArray: en el navegador puede quedar guardado el formato viejo (un Set serializado como {}).
        withFutureAppointment: new Set(Array.isArray(nutriQ.data?.withFuture) ? nutriQ.data.withFuture : []),
        checkins: nutriQ.data?.checkins ?? [],
        patients: students.map((s) => ({ id: s.id, full_name: s.full_name, phone: s.phone ?? null })),
        overdueControls: nutriQ.data?.ops.overdueControls ?? [],
        pendingAnamnesis: nutriQ.data?.ops.pendingAnamnesis ?? [],
        reminded: remindedAll,
        now,
      }),
    [nutriQ.data, students, remindedAll, now],
  )

  const plansQ = useWebPlanPrices(handlesMoney)
  const board = useMemo(() => {
    const incomes = (incomesQ.data ?? []).filter((i) => (i.scope ?? 'business') === 'business' && i.student_id)
    return buildPaymentBoard({
      students,
      incomes,
      month: new Date(today.getFullYear(), today.getMonth(), 1),
      today,
      planPrices: webPlanPriceMap(plansQ.data),
    })
  }, [students, incomesQ.data, today, plansQ.data])

  const payItems = useMemo(() => {
    const sent = new Set((sentQ.data ?? []).map((r) => `${r.student_id}:${r.kind}`))
    return board.filter((r) => r.reminder && !sent.has(`${r.studentId}:${r.reminder}`))
  }, [board, sentQ.data])

  const money = useMemo(() => {
    const cobrado = board.reduce((a, r) => a + r.paid, 0)
    const esperado = board.reduce((a, r) => a + Math.max(r.expected, r.paid), 0)
    const owing = board.filter(
      (r) => r.state === 'vencido' || r.state === 'falta' || r.state === 'parcial' || (r.state === 'pendiente' && r.timing !== 'antes'),
    ).length
    return {
      cobrado,
      esperado,
      porCobrar: Math.max(0, esperado - cobrado),
      owing,
    }
  }, [board])

  const birthdays = useMemo(
    () =>
      students
        .filter((s) => s.birth_date)
        .map((s) => ({ s, days: daysToBirthday(s.birth_date!, today) }))
        .filter((x) => x.days <= 7)
        .sort((a, b) => a.days - b.days),
    [students, today],
  )

  const weekAppointments = useMemo(() => appointmentsQ.data ?? [], [appointmentsQ.data])
  const dayIndex = (iso: string) => Math.floor((new Date(iso).getTime() - weekStart.getTime()) / DAY_MS)
  const todayIndex = (today.getDay() + 6) % 7
  const appointmentsToday = weekAppointments.filter((a) => dayIndex(a.starts_at) === todayIndex)
  const dayAppointments = weekAppointments.filter((a) => dayIndex(a.starts_at) === selectedDay)

  const nutriCounts = isNutri
    ? {
        turnos: nutri.tomorrow.length,
        seguimiento: nutri.symptoms.length + (nutri.overdue.length ? 1 : 0) + (nutri.anamnesis.length ? 1 : 0),
      }
    : { turnos: 0, seguimiento: 0 }
  const pendingCount = nutriCounts.turnos + nutriCounts.seguimiento + (handlesMoney ? payItems.length : 0)
  const loading = studentsQ.isPending || (handlesMoney && incomesQ.isPending) || (isNutri && nutriQ.isPending)

  async function sendOrCopy(message: string, phone: string | null | undefined) {
    const digits = normalizePhoneForWhatsApp(phone)
    if (digits) {
      const res = await shareToWhatsApp({ message, phoneDigits: digits })
      if (res.mode === 'clipboard') toast.success(WHATSAPP_DIRECT_PASTE_HINT, { duration: 6000 })
      return
    }
    if (await copyWhatsAppMessage(message)) toast.success('Sin teléfono cargado: mensaje copiado')
    else toast.error('No se pudo copiar')
  }

  async function remind(r: StudentPaymentRow) {
    if (!r.reminder) return
    await sendOrCopy(reminderMessage(r.reminder, r.fullName), r.phone)
    const err = await markReminderSent({
      student_id: r.studentId,
      period,
      kind: r.reminder,
    })
    if (err) toast.error(err)
  }

  async function dismiss(r: StudentPaymentRow) {
    if (!r.reminder) return
    const err = await markReminderSent({
      student_id: r.studentId,
      period,
      kind: r.reminder,
    })
    if (err) toast.error(err)
    else toast.success(`${firstName(r.fullName)} salió de la lista`)
  }

  function markReminded(id: string) {
    setReminded((prev) => {
      const next = new Set(prev)
      next.add(id)
      saveReminded(next)
      return next
    })
    if (!user) return
    const at = new Date().toISOString()
    void supabase
      .from('appointment_reminders')
      .insert({ owner_id: user.id, appointment_id: id, channel: 'whatsapp', scheduled_for: at, sent_at: at, status: 'sent', error_message: null })
      .then(({ error }) => {
        if (error) console.warn('No se pudo guardar el recordatorio', error.message)
      })
  }

  async function remindAppointment(a: TodayAppointment) {
    await sendOrCopy(tomorrowReminderMessage(a.full_name, a.starts_at), a.phone)
    markReminded(a.id)
  }

  const dateLabel = format(today, "EEEE d 'de' MMMM", { locale: es })
  const counts = {
    cobros: handlesMoney ? payItems.length : 0,
    turnos: nutriCounts.turnos,
    seguimiento: nutriCounts.seguimiento,
  }
  const show = (f: Exclude<Filter, 'all'>) => filter === 'all' || filter === f
  const toggle = (f: Filter) => setFilter((cur) => (cur === f || f === 'all' ? 'all' : f))

  const tiles: {
    key: Exclude<Filter, 'all'>
    label: string
    visible: boolean
  }[] = [
    {
      key: 'turnos',
      label: 'Turnos',
      visible: isNutri,
    },
    {
      key: 'seguimiento',
      label: 'Seguimiento',
      visible: isNutri,
    },
    {
      key: 'cobros',
      label: 'Cobros',
      visible: handlesMoney,
    },
  ]

  const filterTiles = tiles.filter((t) => t.visible && (counts[t.key] > 0 || filter === t.key))

  const fmtTime = (iso: string) => format(new Date(iso), 'HH:mm')
  let taskIndex = 0
  let lateShown = 0
  let onTimeShown = 0
  const T = (key: string, node: ReactNode) => {
    const late = isValidElement<{ late?: boolean }>(node) && !!node.props.late
    if (late) lateShown++
    else onTimeShown++
    return (
      <AnimatedTask key={key} index={taskIndex++} late={late}>
        {node}
      </AnimatedTask>
    )
  }
  const groupTitle = (label: string, count: number, order: number) => (
    <p style={{ order }} className="bg-surface-panel/50 px-3.5 py-1.5 text-2xs font-medium text-ink-muted sm:px-4">
      {label} · <span className="tabular-nums">{count}</span>
    </p>
  )

  /** Los números del mes en una franja: abajo en el celu, en la columna derecha en la compu. */
  const monthStripV2 = (
    <StatStripV2
      filled
      items={[
        {
          label: 'Turnos hoy',
          value: appointmentsQ.isPending ? '—' : String(appointmentsToday.length),
          tone: 'sky' as const,
          onClick: () => navigate('/appointments'),
        },
        {
          label: 'Activos',
          value: loading ? '—' : String(students.length),
          tone: 'mint' as const,
          onClick: () => navigate(role === 'nutritionist' ? '/nutrition' : '/students'),
        },
        ...(handlesMoney
          ? [{
              label: 'Cobrado',
              value: loading ? '—' : shortMoney(money.cobrado),
              tone: 'peach' as const,
              progress: money.esperado > 0 ? money.cobrado / money.esperado : undefined,
              onClick: () => navigate('/finances'),
            }]
          : []),
      ]}
    />
  )

  const nextConsult =
    isNutri && nutri.next ? (
      <NextConsultCardV2
        appointment={nutri.next}
        inProgress={nutri.nextInProgress}
        later={nutri.laterToday}
        symptom={nutri.symptoms.find((x) => x.id === nutri.next!.student_id) ?? null}
        avatarPath={students.find((st) => st.id === nutri.next!.student_id)?.avatar_path ?? null}
        now={now}
        onOpen={() => navigate(`/nutrition/${nutri.next!.student_id}`)}
        onStart={() => navigate(`/nutrition/${nutri.next!.student_id}?consulta=1`)}
      />
    ) : isNutri && user && !nutriQ.isPending ? (
      // Sin más consultas hoy: cómo cerró el día (si hubo agenda).
      // Y el próximo turno de la agenda, para que el Inicio no quede vacío.
      <div className="space-y-4">
        <DaySummaryCardV2 ownerId={user.id} tomorrowToRemind={nutri.tomorrow.length} onGo={(href) => navigate(href)} />
        <UpcomingConsultCardV2 ownerId={user.id} onGo={(href) => navigate(href)} />
      </div>
    ) : null

  return (
    <MotionConfig reducedMotion="user">
      {isNutri ? (
        <MenuPatientPicker
          menu={menuToUse}
          onClose={() => setMenuToUse(null)}
          onPick={(studentId) => {
            const id = menuToUse?.id
            setMenuToUse(null)
            if (id) recordMenuUse(id)
            if (id) navigate(`/nutrition/${studentId}?tab=plan&menu=${encodeURIComponent(id)}`)
          }}
        />
      ) : null}
      <TopBarV2
        title="Inicio"
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              icon={<LayoutGrid className="h-3.5 w-3.5" />}
              onClick={() => navigate('/dashboard/completo')}
            >
              Estadísticas
            </Button>
            <Button size="sm" icon={<CalendarPlus className="h-3.5 w-3.5" />} onClick={() => navigate('/appointments')}>
              Agendar turno
            </Button>
          </>
        }
      />
      <PageV2>
        <GreetingV2
          eyebrow={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}
          title={`${greetingFor(today)}${greetName(profile?.full_name) ? `, ${greetName(profile?.full_name)}` : ''}`}
        >
          {loading
            ? 'Cargando lo de hoy…'
            : pendingCount
              ? `Tenés ${pendingCount} ${pendingCount === 1 ? 'cosa' : 'cosas'} para resolver.`
              : 'No hay nada urgente.'}
        </GreetingV2>

        {user ? (
          <div className="mb-8 empty:hidden">
            <UrgentMessagesPanelV2 ownerId={user.id} onOpenStudent={(sid) => navigate(`/students/${sid}`)} onOpenRoutine={(rid) => navigate(`/routines/${rid}`)} />
          </div>
        ) : null}
        {user ? (
          <div className="mb-8 empty:hidden">
            <WebRequestsPanelV2 userId={user.id} onOpen={(rid) => navigate(`/mi-pagina?solicitud=${rid}`)} />
          </div>
        ) : null}
        {isNutri && user && !studentsQ.isPending ? (
          <div className="mb-8 empty:hidden">
            <GettingStartedV2
              ownerId={user.id}
              hasPatients={students.length > 0}
              onGo={(href) => navigate(href)}
              variant="nutritionist"
            />
          </div>
        ) : null}
        {/* Celu y tablet: la próxima consulta va antes que la agenda (en la compu, arriba de «Para hoy»). */}
        {nextConsult ? <div className="mb-8 empty:hidden lg:hidden">{nextConsult}</div> : null}
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <section className="min-w-0">
            {nextConsult ? <div className="mb-8 hidden lg:block lg:empty:hidden">{nextConsult}</div> : null}
            <SectionTitleV2>Para hoy</SectionTitleV2>

            {loading ? (
              <div className={TASK_PANEL_V2}>
              <div className={TASK_LIST_V2}>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3">
                    <Skeleton className="h-5 w-5 rounded-md" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-1/2" />
                      <Skeleton className="h-3 w-3/4" />
                    </div>
                  </div>
                ))}
              </div>
              </div>
            ) : pendingCount === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="hh-pastel rounded-2xl bg-pastel-mint px-5 py-8 text-center"
              >
                <motion.span
                  initial={{ scale: 0, rotate: -30 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 16, delay: 0.1 }}
                  className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface-card text-pastel-mint-ink"
                >
                  <Check className="h-5 w-5" />
                </motion.span>
                <p className="text-[15px] font-medium text-pastel-mint-ink">Todo al día</p>
                <p className="mt-1 text-[13px] text-ink-secondary">
                  {isNutri
                    ? 'No hay turnos para recordar, cobros ni pacientes para revisar.'
                    : 'No hay cobros ni turnos pendientes para hoy.'}
                </p>
              </motion.div>
            ) : (
              <div className={TASK_PANEL_V2}>
              {filterTiles.length > 1 ? (
                <div className="overflow-x-auto px-3.5 py-3 scrollbar-hide sm:px-4 max-md:[&>div]:flex-nowrap">
                  <SegmentedV2
                    size="sm"
                    value={filter}
                    onChange={(f) => toggle(f)}
                    options={[{ value: 'all' as Filter, label: 'Todo', count: pendingCount }, ...filterTiles.map((t) => ({ value: t.key as Filter, label: t.label, count: counts[t.key] }))]}
                  />
                </div>
              ) : null}
              <div className={TASK_LIST_V2}>
                <AnimatePresence mode="popLayout" initial>
                {show('turnos')
                  ? nutri.tomorrow.map((a) =>
                      T(
                        `turno-${a.id}`,
                        <TaskCardV2
                          title={a.full_name}
                          mark={<AvatarV2 name={a.full_name} path={photo(a.full_name)} />}
                          description={`Mañana a las ${fmtTime(a.starts_at)}. Mandale el recordatorio para que confirme.`}
                          onOpen={a.student_id ? () => navigate(`/nutrition/${a.student_id}`) : undefined}
                          tags={<TagV2 tone="neutral">Turno de mañana</TagV2>}
                          meta={<MetaChipV2 icon={CalendarClock}>{fmtTime(a.starts_at)}</MetaChipV2>}
                          actions={
                            <>
                              <PillButtonV2 onClick={() => markReminded(a.id)} title="Sacarlo de la lista sin mandar nada">
                                Ya le avisé
                              </PillButtonV2>
                              <PillButtonV2 primary icon={WhatsAppIcon} onClick={() => void remindAppointment(a)}>
                                Recordar
                              </PillButtonV2>
                            </>
                          }
                        />,
                      ),
                    )
                  : null}

                {show('seguimiento')
                  ? nutri.symptoms.map((p) =>
                      T(
                        `sintoma-${p.id}`,
                        <TaskCardV2
                          title={p.full_name}
                          mark={<AvatarV2 name={p.full_name} path={photo(p.full_name)} />}
                          description={`${p.detail} en su registro del ${fmtDay(p.loggedAt.slice(0, 10))}. Conviene escribirle antes de la próxima consulta.`}
                          onOpen={() => navigate(`/nutrition/${p.id}?tab=historia`)}
                          tags={
                            <>
                              <TagV2 tone="neutral">Seguimiento</TagV2>
                              <TagV2 tone="rose">Malestar o adherencia</TagV2>
                            </>
                          }
                          meta={<MetaChipV2 icon={HeartPulse}>{fmtDay(p.loggedAt.slice(0, 10))}</MetaChipV2>}
                          actions={
                            <>
                              <PillButtonV2 icon={WhatsAppIcon} title="Escribirle por WhatsApp" onClick={() => void sendOrCopy(`Hola ${firstName(p.full_name)}, vi tu registro. ¿Cómo seguís?`, p.phone)} />
                              <PillButtonV2 primary onClick={() => navigate(`/nutrition/${p.id}?tab=historia`)}>
                                Ver registro
                              </PillButtonV2>
                            </>
                          }
                        />,
                      ),
                    )
                  : null}

                {show('seguimiento') && nutri.overdue.length
                  ? T(
                      'controles',
                      <TaskCardV2
                        icon={Ruler}
                        title={`${nutri.overdue.length} ${nutri.overdue.length === 1 ? 'paciente necesita' : 'pacientes necesitan'} control y no tienen turno`}
                        description={names(nutri.overdue)}
                        onOpen={() => navigate('/nutrition')}
                        tags={<TagV2 tone="neutral">Seguimiento</TagV2>}
                        meta={<MetaChipV2 icon={Ruler}>Más de 6 semanas</MetaChipV2>}
                        actions={
                          <PillButtonV2 primary onClick={() => navigate('/nutrition')}>
                            Ver pacientes
                          </PillButtonV2>
                        }
                      />,
                    )
                  : null}

                {show('seguimiento') && nutri.anamnesis.length
                  ? T(
                      'anamnesis',
                      <TaskCardV2
                        icon={ClipboardList}
                        title={`${nutri.anamnesis.length} ${nutri.anamnesis.length === 1 ? 'anamnesis sin responder' : 'anamnesis sin responder'}`}
                        description={`${names(nutri.anamnesis)}. Les mandaste el link y todavía no la completaron.`}
                        onOpen={() => navigate(`/nutrition/${nutri.anamnesis[0]!.id}`)}
                        tags={<TagV2 tone="neutral">Seguimiento</TagV2>}
                        meta={<MetaChipV2 icon={ClipboardList}>Link enviado</MetaChipV2>}
                        actions={
                          <PillButtonV2 onClick={() => navigate(`/nutrition/${nutri.anamnesis[0]!.id}`)}>
                            Abrir
                          </PillButtonV2>
                        }
                      />,
                    )
                  : null}

                {show('cobros')
                  ? payItems.map((r) => {
                      const debt = Math.max(0, r.expected - r.paid)
                      const isToday = r.timing === 'hoy'
                      const overdue = r.reminder === 'overdue'
                      return (
                        T(`cobro-${r.studentId}`, <TaskCardV2
                          late={!isToday}
                          title={r.fullName}
                          mark={<AvatarV2 name={r.fullName} path={photo(r.fullName)} />}
                          onOpen={() => navigate(isNutri ? `/nutrition/${r.studentId}` : `/students/${r.studentId}`)}
                          description={
                            isToday
                              ? 'Hoy es su día de pago. Mandale el recordatorio armado.'
                              : overdue
                                ? 'Pasaron 7 días hábiles desde su fecha de pago.'
                                : 'Ya pasó su fecha de pago y todavía no figura.'
                          }
                          tags={
                            <>
                              <TagV2 tone="neutral">Cobro</TagV2>
                              <TagV2 tone={isToday ? 'butter' : r.state === 'vencido' ? 'lavender' : 'rose'}>
                                {isToday ? 'Paga hoy' : r.state === 'vencido' ? 'Vencido' : 'Falta pagar'}
                              </TagV2>
                            </>
                          }
                          meta={
                            <>
                              {r.dueDate ? <MetaChipV2 icon={CalendarDays}>{fmtDay(r.dueDate)}</MetaChipV2> : null}
                              {debt > 0 ? <MetaChipV2 icon={Wallet}>{formatCurrency(debt)}</MetaChipV2> : null}
                            </>
                          }
                          actions={
                            <>
                              <PillButtonV2
                                onClick={() => void dismiss(r)}
                                icon={CheckCheck}
                                title="Ya le avisé: sacarlo de la lista sin mandar nada"
                              />
                              <PillButtonV2
                                primary
                                icon={WhatsAppIcon}
                                onClick={() => void remind(r)}
                              >
                                Recordar
                              </PillButtonV2>
                            </>
                          }
                        />)
                      )
                    })
                  : null}

                </AnimatePresence>
                {/* Los títulos solo si hay de las dos clases; el orden visual lo da `order`. */}
                {lateShown > 0 && onTimeShown > 0 ? groupTitle('Atrasado', lateShown, 0) : null}
                {lateShown > 0 && onTimeShown > 0 ? groupTitle('Hoy', onTimeShown, 2) : null}
                {filter !== 'all' && counts[filter] === 0 ? (
                  <p className="col-span-full px-5 py-6 text-center text-[13px] text-ink-muted">
                    Nada pendiente acá.
                  </p>
                ) : null}
              </div>
              </div>
            )}

            {/* Compu, nutricionista: los números del mes a la vista, debajo de lo de hoy. */}
            {isNutri ? (
              <div className="mt-8 hidden lg:block">
                <SectionTitleV2>Este mes</SectionTitleV2>
                {monthStripV2}
              </div>
            ) : null}
          </section>

          <aside className="space-y-4 max-lg:contents">
            <CardV2
              // En el celu, para la nutricionista la agenda va primero.
              className={isNutri ? 'max-lg:order-first' : undefined}
              title={selectedDay === todayIndex ? 'Turnos de hoy' : `Turnos del ${format(new Date(weekStart.getTime() + selectedDay * DAY_MS), 'EEEE d', { locale: es })}`}
              action={
                <button
                  type="button"
                  onClick={() => navigate('/appointments')}
                  className="text-[12px] text-ink-muted hover:text-ink-primary"
                >
                  Ver todo
                </button>
              }
            >
              <div className="grid grid-cols-7 gap-1 px-3 pb-3 pt-3">
                {Array.from({ length: 7 }, (_, i) => {
                  const d = new Date(weekStart.getTime() + i * DAY_MS)
                  const on = i === selectedDay
                  const has = weekAppointments.some((a) => dayIndex(a.starts_at) === i)
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedDay(i)}
                      aria-pressed={on}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-xl py-2 transition-colors',
                        on ? 'bg-ink-primary text-surface-base' : 'text-ink-secondary hover:bg-surface-elevated',
                      )}
                    >
                      <span className={cn('text-[11px] capitalize', on ? 'opacity-70' : 'text-ink-muted')}>
                        {format(d, 'EEEEEE', { locale: es })}
                      </span>
                      <span className={cn('text-[14px] font-medium tabular-nums', i === todayIndex && !on && 'text-ink-primary')}>
                        {d.getDate()}
                      </span>
                      <span
                        className={cn('h-1 w-1 rounded-full', has ? (on ? 'bg-surface-base' : 'bg-pastel-peach-accent') : 'bg-transparent')}
                      />
                    </button>
                  )
                })}
              </div>
              <div className="space-y-2 px-3 pb-3">
                {appointmentsQ.isPending ? (
                  <Skeleton className="h-14 w-full rounded-xl" />
                ) : dayAppointments.length === 0 ? (
                  <p className="rounded-xl bg-surface-panel px-4 py-5 text-center text-[13px] text-ink-muted">Sin turnos este día</p>
                ) : (
                  dayAppointments.map((a) => (
                    <div key={a.id} className="rounded-xl bg-surface-panel px-3.5 py-3">
                      <div className="flex items-start gap-2">
                        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-primary">
                          {a.student?.full_name ?? a.title}
                        </p>
                        {a.status === 'confirmed' ? (
                          <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-surface-card px-2 text-[11px] font-medium text-ink-secondary ring-1 ring-inset ring-surface-border">
                            <Check className="h-3 w-3 text-status-active" />
                            Confirmado
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[12px] tabular-nums text-ink-secondary">
                        {fmtTime(a.starts_at)}
                        {a.ends_at ? ` – ${fmtTime(a.ends_at)}` : ''}
                        {a.student?.full_name && a.title ? ` · ${a.title}` : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </CardV2>

            {isNutri ? (
              <SuggestedMenuCardV2 onUse={setMenuToUse} onSeeAll={() => navigate('/nutrition/menus')} />
            ) : null}

            {/* Compu: los números del mes debajo de los turnos (la nutricionista los tiene a la izquierda). */}
            {isNutri ? null : (
              <div className="hidden lg:block">
                <SectionTitleV2>Este mes</SectionTitleV2>
                {monthStripV2}
              </div>
            )}
            {birthdays.length ? (
            <CardV2 title="Cumpleaños" className="max-lg:order-last">
              {(
                <ul className="px-2 pb-2 pt-1">
                  {birthdays.map(({ s, days }) => (
                    <li key={s.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                      <AvatarV2 name={s.full_name} path={photo(s.full_name)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink-primary">{s.full_name}</p>
                        <p className="text-[12px] text-ink-muted">
                          {days === 0
                            ? 'Hoy'
                            : days === 1
                              ? 'Mañana'
                              : `En ${days} días · ${fmtDay(s.birth_date!.slice(0, 10).replace(/^\d{4}/, String(today.getFullYear())))}`}
                        </p>
                      </div>
                      <PillButtonV2
                        icon={WhatsAppIcon}
                        title="Saludo por WhatsApp"
                        onClick={() => void sendOrCopy(birthdayMessage(s.full_name), s.phone)}
                      />
                      <PillButtonV2
                        icon={Copy}
                        title="Copiar saludo"
                        onClick={() =>
                          void copyWhatsAppMessage(birthdayMessage(s.full_name)).then((ok) =>
                            ok ? toast.success('Saludo copiado') : toast.error('No se pudo copiar'),
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CardV2>
            ) : null}
          </aside>
        </div>

        {/* Los números del mes: después de lo de hoy. */}
        <section className="mt-10 lg:hidden">
          <SectionTitleV2>Este mes</SectionTitleV2>
        {/* Celu: los tres números en una franja. */}
        <div className="md:hidden">
          {monthStripV2}
        </div>

        {/* Números del mes, cada uno con su avance. */}
        <div className="hidden gap-3 md:grid md:grid-cols-3">
            <PulseCardV2
              icon={CalendarClock}
              tone="sky"
              title="Turnos de hoy"
              value={appointmentsQ.isPending ? null : appointmentsToday.length}
              caption={appointmentsToday[0] ? `El próximo a las ${fmtTime(appointmentsToday[0].starts_at)}` : 'Agenda libre'}
              onClick={() => navigate('/appointments')}
            />
          <PulseCardV2
            icon={Users}
            tone="mint"
            title={isNutri ? 'Pacientes activos' : 'Alumnos activos'}
            value={loading ? null : students.length}
            caption="En seguimiento"
            onClick={() => navigate(role === 'nutritionist' ? '/nutrition' : '/students')}
          />
          {handlesMoney ? (
            <PulseCardV2
              icon={Wallet}
              tone="peach"
              title={`Cobrado en ${format(today, 'MMMM', { locale: es })}`}
              value={loading ? null : money.cobrado}
              format={(n) => formatCurrency(Math.round(n))}
              caption={
                money.esperado > 0
                  ? `de ${formatCurrency(money.esperado)}${money.owing ? ` · ${money.owing} por cobrar` : ''}`
                  : 'Sin cuotas cargadas'
              }
              progress={money.esperado > 0 ? money.cobrado / money.esperado : undefined}
              onClick={() => navigate('/finances')}
            />
          ) : null}
        </div>

        </section>

        {/* Lo que el Inicio anterior también mostraba y se resuelve desde acá. */}
        <div className="mt-10 space-y-4">
          {handlesMoney ? <PriceIncreaseNotice /> : null}
          <Button type="button" variant="ghost" size="sm" className="text-ink-muted sm:hidden" onClick={() => navigate('/dashboard/completo')}>
            Ver estadísticas del mes
          </Button>
        </div>
      </PageV2>
    </MotionConfig>
  )
}

