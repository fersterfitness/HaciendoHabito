import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { useQuery } from '@tanstack/react-query'
import { addDays, format } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import { Activity, CalendarDays, Check, Columns3, Copy, Dumbbell, MessageSquare, Plus, Search, Wallet } from 'lucide-react'
import { AdminNewStudentsPanelV2 } from '@/components/dashboard/AdminNewStudentsPanelV2'
import { birthdayMessage } from '@/components/dashboard/BirthdayGreetings'
import { GettingStartedV2 } from '@/components/dashboard/GettingStartedV2'
import { MonthReviewsPanelV2 } from '@/components/dashboard/MonthReviewsPanelV2'
import { PriceIncreaseNotice } from '@/components/dashboard/PriceIncreaseNotice'
import { firstName as monitorName, useTrainingMonitor } from '@/components/dashboard/TrainingMonitorCardV2'
import { WebIntakeAccessRequestsPanel } from '@/components/settings/WebIntakeAccessRequestsPanel'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { Skeleton } from '@/components/ui/Skeleton'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { TopBarV2 } from '@/components/v2/TopBarV2'
import { AvatarV2, CardV2, PageV2, PulseCardV2, SectionTitleV2 } from '@/components/v2/ui'
import { ymdLocal, type TaskCategory } from '@/data/dailyTasks'
import { useAppNavigate } from '@/hooks/useAppNavigate'
import {
  filterBoard,
  glanceCounts,
  KIND_LABEL,
  ownTaskColumn,
  place,
  PRIORITIES,
  PRIORITY_LABEL,
  sortBoard,
  type BoardFilter,
  type BoardKind,
  type Glance,
  type Priority,
} from '@/lib/dashboard/board'
import { daysFromToday, daysToBirthday, firstName, fmtDay, greetingFor, greetName, namesPreview } from '@/lib/dashboard/homeFormat'
import { buildNotices, type Notice } from '@/lib/dashboard/notices'
import { TRAINER_TASK_MAX, type TrainerTask } from '@/lib/dashboard/trainerTasks'
import { reminderMessage, type StudentPaymentRow } from '@/lib/finance/studentPayments'
import { controlSmClassName } from '@/lib/formControlClasses'
import { openGlobalSearch } from '@/lib/globalSearch'
import { dismissAlert, readDismissedAlerts } from '@/lib/routine/trainingWeek'
import { studentHref, type StudentTab } from '@/lib/students/studentHref'
import { supabase } from '@/lib/supabase'
import { cn, formatCurrency } from '@/lib/utils'
import { buildWhatsAppDirectUrl, buildWhatsAppUrl, copyWhatsAppMessage, normalizePhoneForWhatsApp, shareToWhatsApp, WHATSAPP_DIRECT_PASTE_HINT } from '@/lib/whatsapp'
import { useAuthStore } from '@/stores/authStore'
import { useNavCounts } from '@/stores/navCounts'
import { HomeBoard, type BoardCard, type DoneItem } from './HomeBoard'
import { NoticesPill, useMarkMessagesRead } from './NoticesPill'
import { TaskDialog } from './TaskDialog'
import { useTrainerTasks } from './useTrainerTasks'
import { useTrainerToday, WEEKLY_COPY } from './useTrainerToday'
import { WorkCalendar, type UndatedItem } from './WorkCalendar'

const CATEGORY_KIND: Record<TaskCategory, BoardKind> = { feedback: 'progreso', rutinas: 'rutina', avisos: 'aviso', cobros: 'cobro' }
const GLANCES: { key: Glance; label: string }[] = [
  { key: 'hoy', label: 'Para hoy' },
  { key: 'responder', label: 'Por responder' },
  { key: 'sin_rutina', label: 'Sin rutina activa' },
  { key: 'sin_datos', label: 'Sin cargar datos +1 semana' },
  { key: 'mias', label: 'Mis tareas pendientes' },
]
const NO_FILTER: BoardFilter = { glance: null, kind: null, priority: null }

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

type AppointmentLite = { id: string; title: string | null; starts_at: string; ends_at: string | null; status: string; student?: { full_name?: string | null } | null }

/**
 * Inicio del entrenador: saludo con lo que queda para hoy, los avisos de alumnos en una píldora, «Hoy de un
 * vistazo» y el tablero (o el calendario). Turnos y números del mes, debajo.
 */
export function TrainerHomeV2({ ownerId }: { ownerId: string }) {
  const profile = useAuthStore((s) => s.profile)
  const navigate = useAppNavigate()
  const today = useMemo(() => new Date(), [])
  const data = useTrainerToday(ownerId, today)
  const { students, byId, lights, missions, keys, todayKey, weekStart, loading } = data
  const tasks = useTrainerTasks(ownerId)
  const [editingId, setEditingId] = useState<string | null>(null)
  const markRead = useMarkMessagesRead(ownerId)
  const [seen, setSeen] = useState(readDismissedAlerts)
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER)
  const [params, setParams] = useSearchParams()
  const view = params.get('vista') === 'calendario' ? 'calendario' : 'tablero'
  const setView = (v: 'tablero' | 'calendario') => setParams(v === 'calendario' ? { vista: v } : {}, { replace: true })
  const [day, setDay] = useState(todayKey)

  const go = (id: string, tab?: StudentTab) => navigate(studentHref(id, tab))
  const who = (id: string | null | undefined) => {
    const s = id ? byId.get(id) : undefined
    return s ? { id: s.id, name: s.full_name, avatar: s.avatar_path ?? null, light: lights?.get(s.id)?.light } : null
  }
  const dismiss = (list: string[]) => {
    let next = seen
    for (const k of list) next = dismissAlert(k)
    setSeen(next)
  }

  const notices = buildNotices(
    data.messages,
    data.alerts.filter((a) => !seen.includes(a.key)),
    (id) => byId.get(id)?.avatar_path ?? null,
  )
  function seeNotices(list: Notice[]) {
    dismiss(list.flatMap((n) => n.alertKeys))
    void markRead(list.flatMap((n) => n.messageIds))
  }

  // ── Tarjetas ──
  const cards: BoardCard[] = []
  /** Tarjeta de una tarea que calcula la app: lo tildado queda guardado y no vuelve. */
  const mission = (key: string, build: (since: string) => Omit<BoardCard, 'onDone'>) => {
    const st = missions.stateOf(key)
    if (!st.done) cards.push({ ...build(st.firstSeen), onDone: () => data.complete(key) })
  }
  const openAnd = (key: string, href: string) => () => {
    data.complete(key)
    navigate(href)
  }

  for (const m of data.messages) {
    if (m.kind !== 'urgent' && m.kind !== 'pain') continue
    const digits = normalizePhoneForWhatsApp(m.student_phone)
    cards.push({
      ...place({ id: `aviso:${m.id}`, kind: 'aviso', urgent: true, glances: ['responder'] }, todayKey),
      tag: m.kind === 'pain' ? 'Dolor puntual' : 'Consulta urgente',
      title: m.kind === 'pain' ? 'Revisá el dolor que marcó' : 'Respondé su consulta',
      detail: m.message,
      when: `Lo mandó el ${fmtDay(ymdLocal(new Date(m.created_at)))}`,
      student: who(m.student_id) ?? { id: m.student_id, name: m.student_name, avatar: null },
      onOpenStudent: () => go(m.student_id, 'bienestar'),
      actions: [
        ...(digits ? [{ label: 'Responder', icon: <WhatsAppIcon className="h-3.5 w-3.5" />, onClick: () => void window.open(buildWhatsAppDirectUrl(digits), '_blank', 'noopener') }] : []),
        ...(m.routine_id ? [{ label: 'Abrir rutina', onClick: () => navigate(`/routines/${m.routine_id}`) }] : []),
      ],
      onDone: () => void markRead([m.id]),
      doneLabel: 'Marcar como vista',
    })
  }
  for (const r of data.requests)
    cards.push({
      ...place({ id: `solicitud:${r.id}`, kind: 'aviso', urgent: true, glances: ['responder'] }, todayKey),
      tag: 'Solicitud web',
      title: `${r.cliente_nombre} pidió ${r.plan_titulo}`,
      detail: r.profesional ? `Con ${r.profesional}` : null,
      when: `Llegó el ${fmtDay(ymdLocal(new Date(r.created_at)))}`,
      actions: [{ label: 'Ver solicitud', onClick: () => navigate(`/mi-pagina?solicitud=${r.id}`) }],
    })
  for (const row of missions.orphans)
    cards.push({
      ...place({ id: `pend:${row.task_key}`, kind: CATEGORY_KIND[row.category], date: row.first_seen_on }, todayKey),
      title: row.title,
      detail: row.detail,
      when: `Pendiente desde el ${fmtDay(row.first_seen_on)}`,
      actions: row.href
        ? [
            {
              label: 'Abrir',
              onClick: () => {
                data.complete(row)
                navigate(row.href!)
              },
            },
          ]
        : [],
      onDone: () => data.complete(row),
    })
  for (const r of data.weekly) {
    const c = WEEKLY_COPY[r.id]!
    const key = keys.weekly(r.id)
    mission(key, () => ({
      ...place({ id: key, kind: 'aviso', date: todayKey }, todayKey),
      tag: 'Aviso de la semana',
      title: c.title,
      detail: c.meta,
      actions: [{ label: c.cta, onClick: openAnd(key, c.href) }],
    }))
  }
  for (const { m, days } of data.mealPlans) {
    const key = keys.mealPlan(m.id)
    mission(key, () => ({
      ...place({ id: key, kind: 'aviso', date: m.end_date.slice(0, 10) }, todayKey),
      tag: 'Alimentación',
      title: 'Armá el plan de alimentación que sigue',
      detail: `«${m.title}»`,
      when: days < 0 ? `Venció hace ${-days} ${days === -1 ? 'día' : 'días'}` : days === 0 ? 'Vence hoy' : days === 1 ? 'Vence mañana' : `Vence en ${days} días`,
      student: who(m.student_id) ?? { id: m.student_id, name: m.student?.full_name ?? 'Alumno', avatar: null },
      onOpenStudent: () => go(m.student_id, 'cuerpo'),
      actions: [{ label: 'Armar el que sigue', onClick: openAnd(key, '/nutrition/planning') }],
    }))
  }
  for (const d of data.devolutions) {
    const key = keys.devolution(d.id)
    mission(key, (since) => ({
      ...place({ id: key, kind: 'progreso', date: since }, todayKey),
      title: `Hacele la devolución${d.week_number ? ` de la semana ${d.week_number}` : ' de la semana'}`,
      when: `Avisó que la terminó el ${fmtDay(ymdLocal(new Date(d.created_at)))}`,
      student: who(d.student_id),
      onOpenStudent: () => go(d.student_id),
      actions: [{ label: 'Ver su progreso', onClick: openAnd(key, studentHref(d.student_id, 'bienestar')) }],
    }))
  }
  const lastWeekOf = new Map(data.lastWeeks.map((w) => [w.studentId, w]))
  for (const { student, st } of data.closing) {
    const key = keys.closing(student.id, st.submittedAt)
    const span = lastWeekOf.get(student.id)
    const ends = !st.finished && span && span.end >= todayKey ? span.end : null
    mission(key, (since) => ({
      ...place(st.finished ? { id: key, kind: 'rutina', date: since, urgent: true } : { id: key, kind: 'rutina', date: ends, column: ends === todayKey ? 'hoy' : 'semana' }, todayKey),
      tag: st.finished ? 'Rutina · cerró el mes' : 'Rutina · última semana',
      title: 'Armale la rutina que sigue',
      when: ends ? `Termina el ${fmtDay(ends)}` : st.submittedAt ? `Avisó el ${fmtDay(ymdLocal(new Date(st.submittedAt)))}` : null,
      student: who(student.id),
      onOpenStudent: () => go(student.id),
      actions: [{ label: 'Ir a su rutina', onClick: openAnd(key, studentHref(student.id, 'rutina')) }],
    }))
  }
  if (data.without.length)
    mission(keys.without, () => ({
      ...place({ id: keys.without, kind: 'rutina', column: 'semana' }, todayKey),
      title: `${data.without.length} ${data.without.length === 1 ? 'alumno' : 'alumnos'} sin rutina activa`,
      detail: namesPreview(data.without),
      actions: [{ label: 'Ver uno por uno', onClick: () => setFilter({ ...NO_FILTER, glance: 'sin_rutina' }) }],
    }))
  for (const s of data.without)
    cards.push({
      ...place({ id: `sin-rutina:${s.id}`, kind: 'rutina', column: 'semana', glances: ['sin_rutina'], onlyIn: 'sin_rutina' }, todayKey),
      title: 'Sin rutina activa',
      student: who(s.id),
      onOpenStudent: () => go(s.id),
      actions: [
        { label: 'Crear rutina', onClick: () => navigate(`/routines?create=1&student=${s.id}`) },
        { label: 'Abrir ficha', onClick: () => go(s.id, 'datos') },
      ],
    })
  const remind = async (r: StudentPaymentRow, key: string) => {
    data.complete(key)
    await sendOrCopy(reminderMessage(r.reminder!, r.fullName), r.phone)
    await data.markPaymentNotified(r)
  }
  for (const r of data.payItems) {
    const key = keys.cobro(r)
    const debt = Math.max(0, r.expected - r.paid)
    if (missions.stateOf(key).done) continue
    cards.push({
      ...place({ id: key, kind: 'cobro', date: r.dueDate }, todayKey),
      title: r.timing === 'hoy' ? 'Hoy es su día de pago' : 'Pasó su día de pago y no figura',
      when: [r.dueDate ? `Vencía el ${fmtDay(r.dueDate)}`.replace('Vencía', r.timing === 'hoy' ? 'Vence' : 'Vencía') : '', debt > 0 ? formatCurrency(debt) : ''].filter(Boolean).join(' · '),
      student: who(r.studentId),
      onOpenStudent: () => go(r.studentId),
      actions: [
        { label: 'Recordar', icon: <WhatsAppIcon className="h-3.5 w-3.5" />, onClick: () => void remind(r, key) },
        { label: 'Ver pagos', onClick: () => go(r.studentId, 'datos') },
      ],
      onDone: () => {
        data.complete(key)
        void data.markPaymentNotified(r).then((ok) => ok && toast.success(`${firstName(r.fullName)} salió de la lista`))
      },
      doneLabel: 'Ya le avisé',
    })
  }
  for (const r of data.payingThisWeek)
    cards.push({
      ...place({ id: `paga:${r.studentId}`, kind: 'cobro', date: r.dueDate }, todayKey),
      title: 'Paga esta semana',
      when: [`Vence el ${fmtDay(r.dueDate)}`, r.expected > r.paid ? formatCurrency(r.expected - r.paid) : ''].filter(Boolean).join(' · '),
      student: who(r.studentId),
      onOpenStudent: () => go(r.studentId),
      actions: [{ label: 'Ver pagos', onClick: () => go(r.studentId, 'datos') }],
    })
  for (const a of data.alerts) {
    if (a.kind !== 'inactive' && a.kind !== 'no_record') continue
    const isSeen = seen.includes(a.key)
    // «No registró nada esta semana» todavía no llega a la semana sin cargar: no suma en ese acceso.
    if (isSeen && a.kind === 'no_record') continue
    const digits = normalizePhoneForWhatsApp(a.studentPhone)
    cards.push({
      ...place({ id: a.key, kind: 'inactivo', column: 'semana', glances: a.kind === 'inactive' ? ['sin_datos'] : [], onlyIn: isSeen ? 'sin_datos' : undefined }, todayKey),
      title: a.kind === 'inactive' ? 'Escribile: no está cargando datos' : 'No registró nada esta semana',
      detail: a.kind === 'inactive' ? a.detail : null,
      student: who(a.studentId) ?? { id: a.studentId, name: a.studentName, avatar: a.studentAvatar },
      onOpenStudent: () => go(a.studentId),
      actions: [
        ...(digits ? [{ label: 'Escribirle', icon: <WhatsAppIcon className="h-3.5 w-3.5" />, onClick: () => void window.open(buildWhatsAppUrl(digits, a.whatsapp), '_blank', 'noopener') }] : []),
        { label: 'Abrir rutina', onClick: () => navigate(`/routines/${a.routineId}`) },
      ],
      onDone: isSeen ? undefined : () => dismiss([a.key]),
      doneLabel: 'Marcar como visto',
    })
  }
  const weekAhead = ymdLocal(addDays(today, 7))
  for (const t of tasks.pending)
    cards.push({
      ...place({ id: `tarea:${t.id}`, kind: 'tarea', date: t.due_on, column: ownTaskColumn(t, todayKey, weekAhead), glances: ['mias'] }, todayKey),
      title: t.text,
      when: taskWhen(t, today),
      student: who(t.student_id),
      onOpenStudent: t.student_id ? () => go(t.student_id!) : undefined,
      actions: [
        t.started_at
          ? { label: 'Volver a pendiente', onClick: () => void tasks.update(t, { started_at: null }) }
          : { label: 'Empezar', title: 'Pasarla a «En progreso»', onClick: () => void tasks.update(t, { started_at: new Date().toISOString() }) },
        { label: 'Editar', onClick: () => setEditingId(t.id) },
      ],
      onDone: () => void tasks.toggle(t, true),
      onDelete: () => void tasks.remove(t),
    })

  const counts = glanceCounts(cards)
  const visible = sortBoard(filterBoard(cards, filter))
  const filtered = !!(filter.glance || filter.kind || filter.priority)
  const kinds = (Object.keys(KIND_LABEL) as BoardKind[]).filter((k) => cards.some((c) => c.kind === k && !c.onlyIn))

  const doneAt = (iso: string) => format(new Date(iso), "EEEE HH:mm", { locale: es })
  const monday = weekStart.getTime()
  const done: DoneItem[] = [
    ...missions.completedThisWeek.map((r) => ({ iso: r.completed_at!, id: r.task_key, title: r.title, tag: KIND_LABEL[CATEGORY_KIND[r.category]], onUndo: () => void data.undo(r) })),
    ...tasks.done.filter((t) => new Date(t.done_at!).getTime() >= monday).map((t) => ({ iso: t.done_at!, id: t.id, title: t.text, tag: KIND_LABEL.tarea, onUndo: () => void tasks.toggle(t, false) })),
  ]
    .sort((a, b) => b.iso.localeCompare(a.iso))
    .map(({ iso, ...d }) => ({ ...d, at: doneAt(iso) }))

  // Números del día para el menú lateral: los mismos que se ven acá.
  const setNavCounts = useNavCounts((st) => st.setCounts)
  const overduePayments = data.payItems.filter((r) => r.timing !== 'hoy').length
  useEffect(() => {
    if (loading) return
    setNavCounts({
      ...(counts.hoy ? { '/dashboard': { n: counts.hoy, tone: 'accent' as const } } : {}),
      ...(overduePayments ? { '/finances': { n: overduePayments, tone: 'alert' as const } } : {}),
    })
  }, [loading, counts.hoy, overduePayments, setNavCounts])

  // ── Turnos ──
  const appointmentsQ = useQuery({
    queryKey: ['v2', 'appointments-week', ownerId, ymdLocal(weekStart)],
    queryFn: async () => {
      const { data: rows } = await supabase
        .from('appointments')
        .select('id, title, starts_at, ends_at, status, student:students(full_name)')
        .eq('owner_id', ownerId)
        .in('status', ['scheduled', 'confirmed'])
        .gte('starts_at', weekStart.toISOString())
        .lt('starts_at', addDays(weekStart, 7).toISOString())
        .order('starts_at')
      return (rows ?? []) as unknown as AppointmentLite[]
    },
  })
  const appointments = appointmentsQ.data ?? []
  const week = Array.from({ length: 7 }, (_, i) => ymdLocal(addDays(weekStart, i)))
  const birthdays = students
    .filter((s) => s.birth_date)
    .map((s) => ({ s, days: daysToBirthday(s.birth_date!, today) }))
    .filter((x) => x.days <= 7)
    .sort((a, b) => a.days - b.days)

  const undated: UndatedItem[] = sortBoard(filterBoard(cards, NO_FILTER))
    .filter((c) => !c.date)
    .map((c) => ({
      id: c.id,
      tag: c.tag ?? KIND_LABEL[c.kind],
      title: c.title,
      student: c.student ?? null,
      href: c.student ? studentHref(c.student.id) : c.id === keys.without ? '/students' : null,
      taskId: c.kind === 'tarea' ? c.id.slice('tarea:'.length) : undefined,
    }))

  const editing = tasks.pending.find((t) => t.id === editingId) ?? null
  const name = greetName(profile?.full_name)
  const doneToday = missions.completedToday.length + tasks.done.filter((t) => ymdLocal(new Date(t.done_at!)) === todayKey).length
  const weekClosers = new Set(data.devolutions.map((d) => d.student_id)).size
  const withRoutine = Math.max(0, students.length - data.without.length)

  return (
    <MotionConfig reducedMotion="user">
      <TopBarV2
        title="Inicio"
        actions={
          <>
            <Button type="button" variant="ghost" size="sm" className="hidden text-ink-muted lg:inline-flex" icon={<Search className="h-3.5 w-3.5" />} onClick={() => openGlobalSearch()}>
              Buscar <kbd className="rounded border border-surface-border px-1 text-3xs">Ctrl+K</kbd>
            </Button>
            <NoticesPill notices={notices} onSeen={seeNotices} onOpenStudent={(id) => go(id)} onOpenRoutine={(id) => navigate(`/routines/${id}`)} />
            <Button type="button" size="sm" aria-label="Nuevo alumno" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => navigate('/students?create=1')}>
              <span className="hidden sm:inline">Nuevo alumno</span>
            </Button>
          </>
        }
      />
      <PageV2 className="max-w-[96rem] pt-4 lg:px-8 lg:pt-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-2xs text-ink-muted first-letter:uppercase">{format(today, "EEEE d 'de' MMMM", { locale: es })}</p>
            <h2 className="text-lg font-semibold leading-tight text-ink-primary">
              {greetingFor(today)}
              {name ? `, ${name}` : ''}
              <span className="font-normal text-ink-secondary">
                {' · '}
                {loading
                  ? 'cargando lo de hoy…'
                  : counts.hoy
                    ? `${counts.hoy === 1 ? 'queda 1 cosa' : `quedan ${counts.hoy} cosas`} para resolver hoy`
                    : doneToday
                      ? 'todo listo por hoy'
                      : 'nada urgente por hoy'}
              </span>
            </h2>
          </div>
          {/* Tocar un día abre su agenda en el calendario. */}
          <div role="group" aria-label="Días de esta semana" className="flex w-full gap-1 sm:w-auto">
            {week.map((d) => {
              const has = appointments.some((a) => ymdLocal(new Date(a.starts_at)) === d)
              const on = view === 'calendario' ? d === day : d === todayKey
              return (
                <Button
                  key={d}
                  type="button"
                  variant="ghost"
                  aria-label={`Agenda del ${format(new Date(`${d}T12:00:00`), "EEEE d 'de' MMMM", { locale: es })}${has ? ', con turnos' : ''}`}
                  aria-current={d === todayKey ? 'date' : undefined}
                  className={cn('h-12 flex-1 rounded-xl px-0 sm:w-11 sm:flex-none', on ? 'v2-tab-on hover:opacity-90' : 'text-ink-secondary')}
                  onClick={() => {
                    setDay(d)
                    setView('calendario')
                  }}
                >
                  <span className="flex flex-col items-center gap-0.5">
                    <span className="text-3xs opacity-80">{format(new Date(`${d}T12:00:00`), 'EEEEEE', { locale: es })}</span>
                    <span className="text-sm font-semibold tabular-nums">{Number(d.slice(8))}</span>
                    <span className={cn('h-1 w-1 rounded-full', has ? 'bg-current' : 'bg-transparent')} aria-hidden />
                  </span>
                </Button>
              )
            })}
          </div>
        </div>

        {!data.loading && students.length === 0 ? (
          <div className="mb-4 empty:hidden">
            <GettingStartedV2 ownerId={ownerId} hasPatients={false} onGo={(href) => navigate(href)} variant="trainer" />
          </div>
        ) : null}

        <section aria-label="Hoy de un vistazo" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 scrollbar-hide lg:mx-0 lg:grid lg:grid-cols-5 lg:px-0">
          {GLANCES.map((g) => {
            const on = filter.glance === g.key && view === 'tablero'
            return (
              <Button
                key={g.key}
                type="button"
                variant="ghost"
                aria-pressed={on}
                onClick={() => {
                  setView('tablero')
                  setFilter({ ...NO_FILTER, glance: on ? null : g.key })
                }}
                className={cn('h-10 shrink-0 justify-start gap-2 rounded-xl border bg-surface-card px-3 text-xs font-normal', on ? 'border-brand-primary text-ink-primary' : 'border-surface-border text-ink-secondary')}
              >
                <span className="text-base font-semibold tabular-nums text-ink-primary">{loading ? '–' : counts[g.key]}</span>
                <span className="truncate">{g.label}</span>
              </Button>
            )
          })}
        </section>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Cómo ver tu trabajo" className="flex rounded-lg border border-surface-border p-0.5">
            {(
              [
                ['tablero', 'Tablero', Columns3],
                ['calendario', 'Calendario', CalendarDays],
              ] as const
            ).map(([v, label, Icon]) => (
              <Button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                variant="ghost"
                size="sm"
                icon={<Icon className="h-3.5 w-3.5" />}
                className={cn('h-8 rounded-md', view === v ? 'v2-tab-on' : 'text-ink-muted')}
                onClick={() => setView(v)}
              >
                {label}
              </Button>
            ))}
          </div>
          {view === 'tablero' ? (
            <div className="ml-auto flex items-center gap-1.5">
              {filtered ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => setFilter(NO_FILTER)}>
                  Ver todo
                </Button>
              ) : null}
              <select
                aria-label="Filtrar por tipo"
                className={cn(controlSmClassName, 'h-8 px-2 text-xs')}
                value={filter.kind ?? ''}
                onChange={(e) => setFilter({ ...filter, kind: (e.target.value || null) as BoardKind | null })}
              >
                <option value="">Todos los tipos</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar por prioridad"
                className={cn(controlSmClassName, 'h-8 px-2 text-xs')}
                value={filter.priority ?? ''}
                onChange={(e) => setFilter({ ...filter, priority: (e.target.value || null) as Priority | null })}
              >
                <option value="">Toda prioridad</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {!loading && !missions.persistent ? (
          <p className="mb-3 text-2xs text-ink-muted">Falta correr el SQL 20261109120000_trainer_daily_tasks.sql: lo que tildes se pierde al recargar.</p>
        ) : null}
        {view === 'calendario' ? (
          <WorkCalendar ownerId={ownerId} data={data} notices={notices} undated={undated} tasks={tasks.pending} day={day} onDay={setDay} onGo={(href) => navigate(href)} onTask={setEditingId} />
        ) : loading ? (
          <div className="grid gap-3 lg:grid-cols-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-64 rounded-2xl" />
            ))}
          </div>
        ) : (
          <HomeBoard cards={visible} done={done} filtered={filtered} newTask={<NewTask students={students} missing={tasks.missing} onAdd={tasks.add} />} />
        )}

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
          <WeekAppointments week={week} todayKey={todayKey} list={appointments} loading={appointmentsQ.isPending} onAll={() => navigate('/appointments')} />
          <div className="min-w-0 space-y-6">
            <section>
              <SectionTitleV2>Este mes</SectionTitleV2>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <TrainedTodayCard ownerId={ownerId} onOpen={() => navigate('/monitor')} />
                <PulseCardV2
                  icon={MessageSquare}
                  tone="peach"
                  title="Cerraron la semana"
                  value={data.devolutionsLoading || loading ? null : weekClosers}
                  suffix={`/ ${students.length}`}
                  caption="Avisaron en los últimos 8 días"
                  progress={students.length ? weekClosers / students.length : undefined}
                  onClick={() => navigate('/students')}
                />
                <PulseCardV2
                  icon={Dumbbell}
                  tone="peach"
                  title="Con rutina activa"
                  value={loading || data.routinesLoading ? null : withRoutine}
                  suffix={`/ ${students.length}`}
                  caption={data.without.length ? `${data.without.length} sin rutina` : 'Todos con rutina'}
                  progress={students.length ? withRoutine / students.length : undefined}
                  onClick={() => navigate('/students')}
                />
                <PulseCardV2
                  icon={Wallet}
                  tone="peach"
                  title={`Cobrado en ${format(today, 'MMMM', { locale: es })}`}
                  value={loading ? null : data.money.cobrado}
                  format={(n) => formatCurrency(Math.round(n))}
                  caption={data.money.esperado > 0 ? `de ${formatCurrency(data.money.esperado)}${data.money.owing ? ` · ${data.money.owing} por cobrar` : ''}` : 'Sin cuotas cargadas'}
                  progress={data.money.esperado > 0 ? data.money.cobrado / data.money.esperado : undefined}
                  onClick={() => navigate('/finances')}
                />
              </div>
            </section>
            <MonthReviewsPanelV2 ownerId={ownerId} />
            {profile?.role === 'admin' ? <AdminNewStudentsPanelV2 /> : null}
            {profile?.role === 'trainer' && !data.loading && students.length > 0 ? <GettingStartedV2 ownerId={ownerId} hasPatients onGo={(href) => navigate(href)} variant="trainer" /> : null}
            <PriceIncreaseNotice />
            <WebIntakeAccessRequestsPanel variant="dashboard" />
            {birthdays.length ? (
              <CardV2 title="Cumpleaños">
                <ul className="px-2 pb-2 pt-1">
                  {birthdays.map(({ s, days }) => (
                    <li key={s.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                      <AvatarV2 name={s.full_name} path={s.avatar_path ?? null} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink-primary">{s.full_name}</p>
                        <p className="text-xs text-ink-muted">{days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días · ${fmtDay(s.birth_date)}`}</p>
                      </div>
                      <IconButton size="md" label={`Saludar a ${s.full_name} por WhatsApp`} icon={<WhatsAppIcon className="h-4 w-4" />} onClick={() => void sendOrCopy(birthdayMessage(s.full_name), s.phone)} />
                      <IconButton
                        size="md"
                        label={`Copiar el saludo para ${s.full_name}`}
                        icon={<Copy className="h-4 w-4" />}
                        onClick={() => void copyWhatsAppMessage(birthdayMessage(s.full_name)).then((ok) => (ok ? toast.success('Saludo copiado') : toast.error('No se pudo copiar')))}
                      />
                    </li>
                  ))}
                </ul>
              </CardV2>
            ) : null}
          </div>
        </div>
      </PageV2>
      {editing ? <TaskDialog key={editing.id} task={editing} students={students} onSave={(patch) => tasks.update(editing, patch)} onClose={() => setEditingId(null)} /> : null}
    </MotionConfig>
  )
}

/** «Vence hoy», «Venció el 3/01», «Vence el 8/01»; sin fecha, cuándo se anotó. */
function taskWhen(t: TrainerTask, today: Date): string {
  if (!t.due_on) return `Anotada el ${fmtDay(ymdLocal(new Date(t.created_at)))}`
  const n = daysFromToday(t.due_on, today)
  return n < 0 ? `Venció el ${fmtDay(t.due_on)}` : n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `Vence el ${fmtDay(t.due_on)}`
}

/** Alta de una tarea propia, arriba de su columna. */
function NewTask({ students, missing, onAdd }: { students: { id: string; full_name: string }[]; missing: boolean; onAdd: (text: string, studentId: string | null, dueOn: string | null) => Promise<boolean> }) {
  const [text, setText] = useState('')
  const [studentId, setStudentId] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  if (missing) return <p className="px-3.5 pb-3 text-2xs text-ink-muted">Falta correr el SQL 20261128120000_tareas_del_entrenador.sql para poder anotar tareas.</p>
  return (
    <form
      className="space-y-1.5 px-2.5 pb-2.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim() || busy) return
        setBusy(true)
        void onAdd(text, studentId || null, due || null).then((ok) => {
          setBusy(false)
          if (!ok) return
          setText('')
          setStudentId('')
          setDue('')
        })
      }}
    >
      <input className={cn(controlSmClassName, 'w-full px-2.5')} placeholder="Nueva tarea" maxLength={TRAINER_TASK_MAX} value={text} onChange={(e) => setText(e.target.value)} aria-label="Nueva tarea" />
      <div className="flex flex-wrap gap-1.5">
        <select className={cn(controlSmClassName, 'min-w-0 flex-1 basis-32 px-2')} value={studentId} onChange={(e) => setStudentId(e.target.value)} aria-label="Alumno de la tarea">
          <option value="">General</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
            </option>
          ))}
        </select>
        <input type="date" className={cn(controlSmClassName, 'min-w-0 flex-1 basis-32 px-2')} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Fecha límite (opcional)" title="Fecha límite (opcional)" />
        <Button type="submit" size="sm" variant="secondary" loading={busy} disabled={!text.trim()}>
          Agregar
        </Button>
      </div>
    </form>
  )
}

function WeekAppointments({ week, todayKey, list, loading, onAll }: { week: string[]; todayKey: string; list: AppointmentLite[]; loading: boolean; onAll: () => void }) {
  const [day, setDay] = useState(todayKey)
  const dayOf = (a: AppointmentLite) => ymdLocal(new Date(a.starts_at))
  const time = (iso: string) => format(new Date(iso), 'HH:mm')
  const items = list.filter((a) => dayOf(a) === day)
  return (
    <CardV2
      title={day === todayKey ? 'Turnos de hoy' : `Turnos del ${format(new Date(`${day}T12:00:00`), 'EEEE d', { locale: es })}`}
      action={
        <Button type="button" variant="ghost" size="sm" className="text-ink-muted" onClick={onAll}>
          Ver todo
        </Button>
      }
    >
      <div className="grid grid-cols-7 gap-1 p-3">
        {week.map((d) => {
          const on = d === day
          const has = list.some((a) => dayOf(a) === d)
          return (
            <Button key={d} type="button" variant="ghost" aria-pressed={on} onClick={() => setDay(d)} className={cn('h-12 rounded-xl px-0', on ? 'v2-tab-on' : 'text-ink-secondary')}>
              <span className="flex flex-col items-center gap-0.5">
                <span className="text-3xs opacity-80">{format(new Date(`${d}T12:00:00`), 'EEEEEE', { locale: es })}</span>
                <span className="text-sm font-medium tabular-nums">{Number(d.slice(8))}</span>
                <span className={cn('h-1 w-1 rounded-full', has ? 'bg-brand-primary' : 'bg-transparent')} aria-hidden />
              </span>
            </Button>
          )
        })}
      </div>
      <div className="space-y-2 px-3 pb-3">
        {loading ? (
          <Skeleton className="h-14 w-full rounded-xl" />
        ) : items.length === 0 ? (
          <p className="rounded-xl bg-surface-panel px-4 py-5 text-center text-xs text-ink-muted">Sin turnos este día</p>
        ) : (
          items.map((a) => (
            <div key={a.id} className="rounded-xl bg-surface-panel px-3.5 py-3">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink-primary">{a.student?.full_name ?? a.title ?? 'Turno'}</p>
                {a.status === 'confirmed' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-2xs text-ink-secondary">
                    <Check className="h-3 w-3 text-status-ok" aria-hidden /> Confirmado
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                {time(a.starts_at)}
                {a.ends_at ? ` – ${time(a.ends_at)}` : ''}
                {a.student?.full_name && a.title ? ` · ${a.title}` : ''}
              </p>
            </div>
          ))
        )}
      </div>
    </CardV2>
  )
}

/** Entrenamientos de hoy, según lo que van anotando desde su link. Sin rutinas activas no se muestra. */
function TrainedTodayCard({ ownerId, onOpen }: { ownerId: string; onOpen: () => void }) {
  const { rows, loading, empty } = useTrainingMonitor(ownerId)
  if (empty) return null
  const live = rows.filter((r) => r.state === 'live')
  const trained = rows.filter((r) => r.state === 'live' || r.state === 'done' || r.state === 'deviated').length
  return (
    <PulseCardV2
      icon={Activity}
      tone="peach"
      title="Entrenamientos hoy"
      value={loading ? null : trained}
      suffix={`/ ${rows.length}`}
      caption={live.length ? `Ahora: ${live.slice(0, 2).map((r) => monitorName(r.studentName)).join(', ')}${live.length > 2 ? ` y ${live.length - 2} más` : ''}` : 'Nadie entrenando ahora'}
      progress={rows.length ? trained / rows.length : undefined}
      onClick={onOpen}
    />
  )
}
