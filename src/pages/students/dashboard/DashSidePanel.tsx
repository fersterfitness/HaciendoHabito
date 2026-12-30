import { useEffect, useMemo, useState } from 'react'
import { Check, Plus, Settings2, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { AvatarV2 } from '@/components/v2/ui'
import { ymdLocal } from '@/data/dailyTasks'
import { fmtDay } from '@/lib/dashboard/homeFormat'
import { addTrainerTask, deleteTrainerTask, fetchTrainerTasks, setTrainerTaskDone, type TrainerTask } from '@/lib/dashboard/trainerTasks'
import { controlSmClassName } from '@/lib/formControlClasses'
import { muscleLabel } from '@/lib/routine/dailyCheckin'
import { lastFinishedWeek } from '@/lib/studentDashboard/load'
import { painZones } from '@/lib/studentDashboard/metrics'
import { estimatedRmByExercise, sustainedDeviation } from '@/lib/studentDashboard/strength'
import {
  DEFAULT_THRESHOLDS,
  LIGHT_LABEL,
  loadThresholds,
  saveThresholds,
  trafficLight,
  type TrafficThresholds,
} from '@/lib/studentDashboard/trafficLight'
import { MUSCLE_IDS, VOLUME_MUSCLES } from '@/lib/volume/trainingVolume'
import { weekStatus } from '@/lib/studentDashboard/load'
import { cn } from '@/lib/utils'
import { focusWeekIndex, type DashCtx } from './dashContext'
import { LightDot } from './dashUi'
import { useMonthPayment } from './useMonthPayment'

const LEVEL_LABEL: Record<string, string> = { inicial: 'Inicial', intermedio: 'Intermedio', avanzado: 'Avanzado' }

/** Columna fija: ficha con semáforo, tareas con este alumno y alertas. */
export function DashSidePanel({ ctx }: { ctx: DashCtx }) {
  const { core, today } = ctx
  const payment = useMonthPayment(core.student, core.pendingPayments)
  const [thresholds, setThresholds] = useState<TrafficThresholds>(loadThresholds)
  const [editing, setEditing] = useState(false)

  const active = core.spans.find((s) => s.id === core.activeId) ?? null
  const weekNow = active ? active.weeks.find((w) => w.start && w.end && w.start <= today && today <= w.end) : undefined
  const light = useMemo(
    () =>
      trafficLight(
        {
          today,
          hasActiveRoutine: !!active,
          activeStart: active?.start ?? null,
          days: core.days.filter((d) => !active || d.routineId === active.id || d.date >= (active.start ?? '')),
          lastWeek: lastFinishedWeek(core, today),
          pendingPayments: core.pendingPayments,
        },
        thresholds,
      ),
    [core, today, active, thresholds],
  )

  const alerts = useMemo(() => {
    const out: { text: string; tone: 'red' | 'yellow' }[] = light.reasons.map((r) => ({ text: r.text, tone: r.light }))
    for (const z of painZones(core.days)) {
      if (z.currentStreak >= 3) out.push({ text: `${muscleLabel(z.area)}: molestia ${z.currentStreak} registros seguidos`, tone: 'red' })
    }
    const vol = ctx.volume?.focus
    const wk = focusWeekIndex(ctx)
    const week = vol?.weeks.find((w) => w.index === wk)
    if (vol && week) {
      const st = weekStatus(week.volume, vol.settings)
      const name = (id: string) => VOLUME_MUSCLES.find((m) => m.id === id)?.label ?? id
      const high = MUSCLE_IDS.filter((id) => st[id] === 'high').map(name)
      if (high.length) out.push({ text: `Por encima del rango en S${wk}: ${high.join(', ')}`, tone: 'yellow' })
    }
    if (ctx.detail) {
      const est = estimatedRmByExercise(ctx.detail.sets)
      for (const [exId, e] of est) {
        const tests = core.rmRecords.filter((r) => r.exercise_id === exId && r.source === 'test')
        const last = tests[tests.length - 1]
        const dev = last ? sustainedDeviation(e.points, last.rm_kg) : null
        if (dev) out.push({ text: `${e.name}: RM estimado ${dev === 'up' ? 'arriba' : 'abajo'} del testeado más de 5 %`, tone: 'yellow' })
      }
    }
    return out
  }, [light, core, ctx])

  const s = core.student
  const cycle = s.gender === 'F' ? (core.onPill ? 'usa pastillas' : core.cycles.length ? 'registrado' : 'sin registrar') : null

  return (
    // En celular el envoltorio desaparece: la ficha va arriba y tareas y alertas debajo de las pestañas.
    <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
      <section className="order-1 rounded-2xl border border-surface-border bg-surface-card p-4 lg:order-none">
        <div className="flex items-center gap-3">
          <AvatarV2 name={s.full_name} path={s.avatar_path} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-ink-primary">{s.full_name}</p>
            {active ? (
              <p className="truncate text-xs text-ink-muted">
                {active.name}
                {weekNow ? ` · S${weekNow.index}/${active.weeks.length}` : ''}
              </p>
            ) : (
              <p className="text-xs text-ink-muted">Sin rutina activa</p>
            )}
          </div>
        </div>
        <dl className="mt-3 grid gap-1 text-xs text-ink-secondary">
          <div>
            Nivel: {LEVEL_LABEL[s.level] ?? s.level}
            {active ? ` · ${core.plannedDays.get(`${active.id}:${weekNow?.index ?? 1}`)?.length ?? 0} días por semana` : ''}
          </div>
          <div>
            Pago: {payment.value}
            {cycle ? ` · Ciclo: ${cycle}` : ''}
          </div>
        </dl>

        <div className="mt-3 rounded-xl bg-surface-elevated/60 p-3">
          <div className="flex items-center gap-2">
            <LightDot light={light.light} />
            <span className="text-xs font-semibold text-ink-primary">Semáforo: {LIGHT_LABEL[light.light]}</span>
            <Button type="button" variant="ghost" size="iconSm" className="ml-auto" aria-label="Ajustar umbrales" title="Ajustar umbrales" onClick={() => setEditing((v) => !v)}>
              <Settings2 className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">{light.summary}</p>
          {editing ? (
            <ThresholdsForm
              value={thresholds}
              onChange={(t) => {
                setThresholds(t)
                saveThresholds(t)
              }}
            />
          ) : null}
        </div>
      </section>

      <div className="order-3 min-w-0 lg:order-none">
        <StudentTasks ownerId={ctx.ownerId} studentId={ctx.studentId} />
      </div>

      <section className="order-3 rounded-2xl border border-surface-border bg-surface-card p-4 lg:order-none">
        <h2 className="text-sm font-semibold text-ink-primary">Alertas</h2>
        {alerts.length ? (
          <ul className="mt-2 space-y-1.5">
            {alerts.map((a, i) => (
              <li key={i} className="flex gap-2 text-xs text-ink-secondary">
                <LightDot light={a.tone} className="mt-1" />
                <span>{a.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-ink-muted">Sin alertas.</p>
        )}
      </section>
    </div>
  )
}

function ThresholdsForm({ value, onChange }: { value: TrafficThresholds; onChange: (t: TrafficThresholds) => void }) {
  const field = (key: keyof TrafficThresholds, label: string, min: number, max: number) => (
    <label className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value[key]}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n) && n >= min && n <= max) onChange({ ...value, [key]: n })
        }}
        className={cn(controlSmClassName, 'w-16 text-right')}
      />
    </label>
  )
  return (
    <div className="mt-3 grid gap-1.5 border-t border-surface-border pt-3">
      {field('noDataYellow', 'Días sin cargar: amarillo', 1, 30)}
      {field('noDataRed', 'Días sin cargar: rojo', 1, 60)}
      {field('sorenessRising', 'Molestias subiendo (registros)', 2, 10)}
      {field('stressLevel', 'Estrés desde', 1, 5)}
      {field('stressDays', 'Estrés alto (registros)', 1, 10)}
      {field('compliancePct', 'Cumplimiento mínimo (%)', 0, 100)}
      <p className="text-3xs text-ink-muted">Dos avisos amarillos juntos pasan a rojo. Queda guardado en este navegador.</p>
      <Button type="button" variant="ghost" size="sm" onClick={() => onChange(DEFAULT_THRESHOLDS)}>
        Volver a los valores iniciales
      </Button>
    </div>
  )
}

/** Tareas del entrenador con este alumno: las mismas del Inicio (trainer_tasks). */
function StudentTasks({ ownerId, studentId }: { ownerId: string; studentId: string }) {
  const [tasks, setTasks] = useState<TrainerTask[] | null>(null)
  const [text, setText] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void fetchTrainerTasks(ownerId).then((all) => alive && setTasks(all ? all.filter((t) => t.student_id === studentId) : null))
    return () => {
      alive = false
    }
  }, [ownerId, studentId])

  async function add() {
    if (!text.trim()) return
    setBusy(true)
    try {
      const t = await addTrainerTask(ownerId, text, studentId, due || null)
      setTasks((prev) => [...(prev ?? []), t])
      setText('')
      setDue('')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  async function toggle(t: TrainerTask) {
    const done = !t.done_at
    setTasks((prev) => prev?.map((x) => (x.id === t.id ? { ...x, done_at: done ? new Date().toISOString() : null } : x)) ?? null)
    try {
      await setTrainerTaskDone(t.id, done)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar')
    }
  }

  async function remove(t: TrainerTask) {
    setTasks((prev) => prev?.filter((x) => x.id !== t.id) ?? null)
    try {
      await deleteTrainerTask(t.id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo borrar')
    }
  }

  const visible = (tasks ?? []).filter((t) => !t.done_at || Date.now() - new Date(t.done_at).getTime() < 7 * 86_400_000)

  return (
    <section className="rounded-2xl border border-surface-border bg-surface-card p-4">
      <h2 className="text-sm font-semibold text-ink-primary">Tareas con este alumno</h2>
      <p className="text-xs text-ink-muted">También aparecen en tus tareas del Inicio.</p>
      {tasks === null ? (
        <p className="mt-2 text-xs text-ink-muted">Las tareas no están disponibles todavía.</p>
      ) : (
        <ul className="mt-2 divide-y divide-surface-border">
          {visible.map((t) => (
            <li key={t.id} className="group flex items-center gap-2 py-1.5">
              <Button
                type="button"
                variant="ghost"
                size="iconSm"
                role="checkbox"
                aria-checked={!!t.done_at}
                aria-label={t.done_at ? 'Marcar como pendiente' : 'Marcar como hecha'}
                onClick={() => void toggle(t)}
                className={cn('h-5 w-5 rounded border border-surface-border p-0', t.done_at && 'border-status-ok bg-status-ok/15 text-status-ok-ink')}
              >
                {t.done_at ? <Check className="h-3 w-3" /> : null}
              </Button>
              <span className={cn('min-w-0 flex-1 text-xs', t.done_at ? 'text-ink-muted line-through' : 'text-ink-primary')}>
                {t.text}
                {!t.done_at && (t.due_on || t.started_at) ? (
                  <span className={cn('block text-2xs tabular-nums', t.due_on && t.due_on < ymdLocal(new Date()) ? 'text-status-expired' : 'text-ink-muted')}>
                    {[t.started_at ? 'En progreso' : '', t.due_on ? `${t.due_on < ymdLocal(new Date()) ? 'Venció' : 'Vence'} el ${fmtDay(t.due_on)}` : ''].filter(Boolean).join(' · ')}
                  </span>
                ) : null}
              </span>
              <Button type="button" variant="ghost" size="iconSm" aria-label="Borrar tarea" onClick={() => void remove(t)} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
          {!visible.length ? <li className="py-1.5 text-xs text-ink-muted">Sin tareas pendientes.</li> : null}
        </ul>
      )}
      {tasks !== null ? (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nueva tarea" maxLength={300} className={cn(controlSmClassName, 'min-w-0 basis-full')} />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Fecha límite (opcional)" title="Fecha límite (opcional)" className={cn(controlSmClassName, 'min-w-0 flex-1')} />
          <Button type="submit" size="sm" variant="secondary" disabled={busy || !text.trim()} aria-label="Agregar tarea">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      ) : null}
    </section>
  )
}
