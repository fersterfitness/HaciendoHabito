import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addDays, addMonths, format, parseISO, startOfMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Flag } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { AvatarV2 } from '@/components/v2/ui'
import { useIncomes } from '@/data/finance'
import { useWebPlanPrices } from '@/data/priceIncrease'
import { priorityOf } from '@/lib/dashboard/board'
import { eventsOn, monthGrid, weekdaysOf, type CalendarEvent, type CalendarLayer } from '@/lib/dashboard/workCalendar'
import { NOTICE_LABEL, type Notice } from '@/lib/dashboard/notices'
import type { TrainerTask } from '@/lib/dashboard/trainerTasks'
import { fmtDay } from '@/lib/dashboard/homeFormat'
import { buildPaymentBoard, webPlanPriceMap } from '@/lib/finance/studentPayments'
import { studentHref } from '@/lib/students/studentHref'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { PriorityMark } from './HomeBoard'
import { WEEKLY_COPY, type TrainerToday } from './useTrainerToday'

const LAYERS: { key: CalendarLayer; label: string }[] = [
  { key: 'tareas', label: 'Tareas y cobros' },
  { key: 'turnos', label: 'Turnos' },
  { key: 'avisos', label: 'Avisos de alumnos' },
]
const WEEKDAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']
/** Día de la semana (0 = domingo) de los avisos fijos que tienen texto propio. */
const WEEKLY_DAY: Record<string, number> = { 'off-context-wednesday': 3 }

export interface UndatedItem {
  id: string
  tag: string
  title: string
  student: { id: string; name: string; avatar: string | null } | null
  href: string | null
  taskId?: string
}

/**
 * Calendario de trabajo del Inicio: mes + agenda del día. Lo programado (turnos, tareas con fecha) va relleno;
 * lo informativo (avisos de alumnos) va con borde y banderita. Lo que no tiene fecha se lista aparte.
 */
export function WorkCalendar({
  ownerId,
  data,
  notices,
  undated,
  tasks,
  day,
  onDay,
  onGo,
  onTask,
}: {
  ownerId: string
  data: TrainerToday
  notices: Notice[]
  undated: UndatedItem[]
  /** Tareas propias sin hacer. */
  tasks: TrainerTask[]
  day: string
  onDay: (ymd: string) => void
  onGo: (href: string) => void
  onTask: (id: string) => void
}) {
  const [month, setMonth] = useState(() => startOfMonth(parseISO(day)))
  const [off, setOff] = useState<Set<CalendarLayer>>(new Set())
  const days = useMemo(() => monthGrid(month), [month])
  const from = days[0]!
  const to = days[days.length - 1]!
  const { students, byId, lastWeeks, todayKey, today } = data
  const incomes = useIncomes()
  const prices = useWebPlanPrices()

  const appointments = useQuery({
    queryKey: ['v2', 'appointments-range', ownerId, from, to],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from('appointments')
        .select('id, student_id, title, starts_at, ends_at, status')
        .eq('owner_id', ownerId)
        .in('status', ['scheduled', 'confirmed'])
        .gte('starts_at', parseISO(from).toISOString())
        .lt('starts_at', addDays(parseISO(to), 1).toISOString())
        .order('starts_at')
      if (error) throw error
      return (rows ?? []) as { id: string; student_id: string | null; title: string | null; starts_at: string; ends_at: string | null; status: string }[]
    },
  })
  const mealPlans = useQuery({
    queryKey: ['v2', 'meal-plans-range', ownerId, from, to],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from('trainer_student_meal_plans')
        .select('id, title, end_date, student_id')
        .eq('owner_id', ownerId)
        .is('completed_at', null)
        .gte('end_date', from)
        .lte('end_date', to)
      if (error) throw error
      return (rows ?? []) as { id: string; title: string; end_date: string; student_id: string }[]
    },
  })

  const events = useMemo<CalendarEvent[]>(() => {
    const who = (id: string | null) => {
      const s = id ? byId.get(id) : undefined
      return s ? { id: s.id, name: s.full_name, avatar: s.avatar_path ?? null } : null
    }
    const out: CalendarEvent[] = []
    const one = (e: Omit<CalendarEvent, 'end'>) => out.push({ ...e, end: e.start })
    for (const a of appointments.data ?? []) {
      const student = who(a.student_id)
      const at = new Date(a.starts_at)
      one({
        id: `turno:${a.id}`,
        layer: 'turnos',
        start: format(at, 'yyyy-MM-dd'),
        time: format(at, 'HH:mm'),
        title: student?.name ?? a.title ?? 'Turno',
        detail: [a.ends_at ? `hasta las ${format(new Date(a.ends_at), 'HH:mm')}` : '', student ? a.title : '', a.status === 'confirmed' ? 'confirmado' : ''].filter(Boolean).join(' · ') || null,
        student,
        href: '/appointments',
        priority: null,
      })
    }
    for (const r of buildPaymentBoard({
      students,
      incomes: (incomes.data ?? []).filter((i) => (i.scope ?? 'business') === 'business' && i.student_id),
      month,
      today,
      planPrices: webPlanPriceMap(prices.data),
    })) {
      if (!r.dueDate || r.state === 'pagado' || r.state === 'sin_cargo') continue
      one({
        id: `cobro:${r.studentId}:${r.dueDate}`,
        layer: 'tareas',
        start: r.dueDate,
        time: null,
        title: `Cobro de ${r.fullName}`,
        detail: 'Día de pago del mes',
        student: who(r.studentId),
        href: studentHref(r.studentId, 'datos'),
        priority: priorityOf(r.dueDate, todayKey),
      })
    }
    for (const t of tasks) {
      if (!t.due_on) continue
      const student = who(t.student_id)
      one({
        id: `tarea:${t.id}`,
        layer: 'tareas',
        start: t.due_on,
        time: null,
        title: t.text,
        detail: [t.started_at ? 'En progreso' : 'Tarea mía', student?.name].filter(Boolean).join(' · '),
        student,
        href: null,
        priority: priorityOf(t.due_on, todayKey),
        taskId: t.id,
      })
    }
    for (const m of mealPlans.data ?? []) {
      const student = who(m.student_id)
      if (!student) continue
      one({
        id: `plan:${m.id}`,
        layer: 'tareas',
        start: m.end_date.slice(0, 10),
        time: null,
        title: `Vence el plan de alimentación de ${student.name}`,
        detail: m.title,
        student,
        href: studentHref(m.student_id, 'cuerpo'),
        priority: priorityOf(m.end_date.slice(0, 10), todayKey),
      })
    }
    for (const [id, weekday] of Object.entries(WEEKLY_DAY)) {
      const c = WEEKLY_COPY[id]
      if (c) for (const d of weekdaysOf(days, weekday)) if (d >= todayKey) one({ id: `semana:${id}:${d}`, layer: 'tareas', start: d, time: null, title: c.cta, detail: 'Todos los miércoles', student: null, href: c.href, priority: priorityOf(d, todayKey) })
    }
    for (const w of lastWeeks)
      out.push({
        id: `ultima:${w.routineId}`,
        layer: 'avisos',
        start: w.start,
        end: w.end,
        time: null,
        title: `Última semana de ${w.studentName}`,
        detail: `Del ${fmtDay(w.start)} al ${fmtDay(w.end)}: preparale la rutina que sigue`,
        student: { id: w.studentId, name: w.studentName, avatar: w.avatar },
        href: `/routines/${w.routineId}`,
        priority: null,
        highlight: true,
      })
    for (const n of notices)
      if (n.at)
        one({
          id: `aviso:${n.id}`,
          layer: 'avisos',
          start: format(new Date(n.at), 'yyyy-MM-dd'),
          time: null,
          title: `${NOTICE_LABEL[n.group]} · ${n.studentName}`,
          detail: n.text,
          student: { id: n.studentId, name: n.studentName, avatar: n.avatar },
          href: n.routineId ? `/routines/${n.routineId}` : studentHref(n.studentId),
          priority: null,
        })
    for (const s of students) {
      if (!s.birth_date) continue
      for (const y of new Set([from.slice(0, 4), to.slice(0, 4)])) {
        const d = `${y}${s.birth_date.slice(4, 10)}`
        if (d >= from && d <= to) one({ id: `cumple:${s.id}:${y}`, layer: 'avisos', start: d, time: null, title: `Cumpleaños de ${s.full_name}`, detail: null, student: who(s.id), href: studentHref(s.id), priority: null })
      }
    }
    return out
  }, [appointments.data, mealPlans.data, incomes.data, prices.data, students, byId, lastWeeks, notices, tasks, days, from, to, month, today, todayKey])

  const visible = events.filter((e) => !off.has(e.layer))
  const agenda = eventsOn(visible, day)
  const failed = appointments.isError || mealPlans.isError
  const goMonth = (d: Date) => {
    setMonth(startOfMonth(d))
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <section aria-label="Mes" className="min-w-0 rounded-2xl border border-surface-border bg-surface-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <h3 className="min-w-[9rem] text-base font-semibold text-ink-primary first-letter:uppercase" aria-live="polite">
            {format(month, 'MMMM yyyy', { locale: es })}
          </h3>
          <IconButton label="Mes anterior" size="md" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => goMonth(addMonths(month, -1))} />
          <IconButton label="Mes siguiente" size="md" icon={<ChevronRight className="h-4 w-4" />} onClick={() => goMonth(addMonths(month, 1))} />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              goMonth(today)
              onDay(todayKey)
            }}
          >
            Hoy
          </Button>
          <div role="group" aria-label="Qué mostrar" className="flex flex-wrap gap-1.5 sm:ml-auto">
            {LAYERS.map((l) => {
              const on = !off.has(l.key)
              return (
                <Button
                  key={l.key}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-pressed={on}
                  className={cn('h-7 rounded-full border px-2.5 text-2xs', on ? 'border-brand-primary text-ink-primary' : 'border-surface-border text-ink-muted line-through')}
                  onClick={() =>
                    setOff((prev) => {
                      const next = new Set(prev)
                      if (!next.delete(l.key)) next.add(l.key)
                      return next
                    })
                  }
                >
                  {l.label}
                </Button>
              )
            })}
          </div>
        </div>
        {failed ? <p className="mt-3 text-xs text-status-expired">No se pudo cargar todo el mes. Probá de nuevo en un rato.</p> : null}
        <div className="mt-3 grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => (
            <span key={w} className="py-1 text-center text-2xs text-ink-muted">
              {w}
            </span>
          ))}
          {days.map((d) => {
            const list = eventsOn(visible, d)
            // Un período ocupa la celda del día en que empieza; en el resto de los días está en la agenda.
            const chips = list.filter((e) => e.start === d)
            const on = d === day
            const other = d.slice(0, 7) !== format(month, 'yyyy-MM')
            return (
              <Button
                key={d}
                type="button"
                variant="ghost"
                aria-pressed={on}
                aria-label={`${format(parseISO(d), "EEEE d 'de' MMMM", { locale: es })}: ${list.length ? `${list.length} en la agenda` : 'nada'}`}
                onClick={() => onDay(d)}
                className={cn(
                  'h-14 min-w-0 flex-col items-stretch justify-start gap-0 whitespace-normal rounded-lg bg-surface-panel p-1 text-left font-normal sm:h-24 sm:p-1.5 [&>span]:min-w-0 [&>span]:w-full',
                  on && 'bg-surface-elevated ring-2 ring-inset ring-brand-primary',
                  other && 'opacity-45',
                )}
              >
                <span className="flex w-full min-w-0 flex-col gap-0.5">
                  <span className={cn('flex h-5 w-5 items-center justify-center self-center rounded-full text-2xs tabular-nums sm:self-start', d === todayKey ? 'v2-tab-on font-semibold' : 'text-ink-secondary')}>
                    {Number(d.slice(8))}
                  </span>
                  <span className="flex justify-center gap-0.5 sm:hidden">
                    {chips.slice(0, 3).map((e) => (
                      <span key={e.id} className={cn('h-1.5 w-1.5 rounded-full', e.layer === 'avisos' ? 'border border-brand-primary' : e.layer === 'turnos' ? 'bg-ink-primary' : 'bg-brand-primary')} />
                    ))}
                  </span>
                  <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                    {chips.slice(0, 2).map((e) => (
                      <EventChip key={e.id} event={e} />
                    ))}
                    {chips.length > 2 ? <span className="text-3xs text-ink-muted">+{chips.length - 2} más</span> : null}
                  </span>
                </span>
              </Button>
            )
          })}
        </div>
        <p className="mt-2 text-2xs text-ink-muted">Relleno: turnos y tareas con fecha. Con borde y banderita: avisos para tener en cuenta.</p>
      </section>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <section aria-label="Agenda del día" className="rounded-2xl border border-surface-border bg-surface-card p-4">
          <h3 className="text-sm font-semibold text-ink-primary first-letter:uppercase">{format(parseISO(day), "EEEE d 'de' MMMM", { locale: es })}</h3>
          {appointments.isPending ? (
            <p className="py-6 text-center text-xs text-ink-muted">Cargando…</p>
          ) : agenda.length ? (
            <ul className="mt-2 divide-y divide-surface-border">
              {agenda.map((e) => (
                <li key={e.id} className="flex items-start gap-2.5 py-2.5">
                  {e.student ? <AvatarV2 name={e.student.name} path={e.student.avatar} /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-2xs text-ink-muted">
                      {e.layer === 'avisos' ? (
                        <span className={cn('inline-flex items-center gap-1', e.highlight && 'font-medium text-brand-primary')}>
                          <Flag className="h-3 w-3" aria-hidden /> Aviso
                        </span>
                      ) : (
                        <span>{e.layer === 'turnos' ? `Turno · ${e.time}` : 'Tarea'}</span>
                      )}
                      {e.priority ? <PriorityMark priority={e.priority} /> : null}
                    </p>
                    <p className="break-words text-sm text-ink-primary">{e.title}</p>
                    {e.detail ? <p className="line-clamp-3 break-words text-xs text-ink-secondary">{e.detail}</p> : null}
                    <div className="mt-1 flex gap-1.5">
                      {e.taskId ? (
                        <Button type="button" size="sm" variant="ghost" className="-ml-3 text-brand-primary" onClick={() => onTask(e.taskId!)}>
                          Editar o cambiar fecha
                        </Button>
                      ) : null}
                      {e.href ? (
                        <Button type="button" size="sm" variant="ghost" className="-ml-3 text-brand-primary" onClick={() => onGo(e.href!)}>
                          {e.layer === 'turnos' ? 'Ver en Turnos' : e.href.startsWith('/routines/') ? 'Abrir rutina' : 'Abrir'}
                        </Button>
                      ) : null}
                      {e.student && !e.href?.startsWith('/students/') ? (
                        <Button type="button" size="sm" variant="ghost" onClick={() => onGo(studentHref(e.student!.id))}>
                          Ver alumno
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-xs text-ink-muted">Nada agendado este día.</p>
          )}
        </section>
        <section aria-label="Sin fecha" className="rounded-2xl border border-surface-border bg-surface-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            Sin fecha <span className="font-normal tabular-nums text-ink-muted">{undated.length}</span>
          </h3>
          {undated.length ? (
            <ul className="mt-1 max-h-72 divide-y divide-surface-border overflow-y-auto">
              {undated.map((u) => (
                <li key={u.id} className="flex items-center gap-2.5 py-2">
                  {u.student ? <AvatarV2 name={u.student.name} path={u.student.avatar} size="sm" /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-xs text-ink-primary">{u.title}</p>
                    <p className="truncate text-2xs text-ink-muted">{[u.tag, u.student?.name].filter(Boolean).join(' · ')}</p>
                  </div>
                  {u.taskId || u.href ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => (u.taskId ? onTask(u.taskId) : onGo(u.href!))}>
                      {u.taskId ? 'Poner fecha' : 'Abrir'}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-xs text-ink-muted">Nada sin fecha.</p>
          )}
        </section>
      </div>
    </div>
  )
}

function EventChip({ event: e }: { event: CalendarEvent }) {
  const info = e.layer === 'avisos'
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1 rounded px-1 py-px text-3xs text-ink-primary',
        info ? cn('border border-dashed', e.highlight ? 'border-brand-primary' : 'border-ink-muted/50') : 'bg-surface-elevated',
      )}
    >
      {info ? <Flag className={cn('h-2.5 w-2.5 shrink-0', e.highlight ? 'text-brand-primary' : 'text-ink-muted')} aria-hidden /> : null}
      <span className="truncate">{e.time ? `${e.time} ${e.title}` : e.title}</span>
    </span>
  )
}
