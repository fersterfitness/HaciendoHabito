import { useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { blockColor, blockTypeLabel, shiftYmd, weekStartDates, type CalendarWeek } from '@/lib/macrocycle/macrocycle'
import { saveWeekNote, type DayLogSummary, type MacroRoutine, type PlanBlock } from '@/lib/macrocycle/macrocycleData'
import { landmarkText } from '@/lib/volume/landmarks'
import { VOLUME_MUSCLES, type MuscleId } from '@/lib/volume/trainingVolume'
import { controlSmClassName } from '@/lib/formControlClasses'

/** Volumen (series) y RPE planificados de una semana del calendario, con las series por músculo. */
export type WeekLoad = { sets: number; rpe: number | null; routines: string[]; muscles: Partial<Record<MuscleId, number>> }

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const dayMonth = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`
const dec = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')

/** Bloque del entrenador que más días cubre de la semana (lunes a domingo). */
function blockOfWeek(plans: PlanBlock[], monday: string): PlanBlock | null {
  const sunday = shiftYmd(monday, 6)!
  let best: PlanBlock | null = null
  let bestDays = 0
  for (const p of plans) {
    if (p.end_date < monday || p.start_date > sunday) continue
    const from = p.start_date > monday ? p.start_date : monday
    const to = p.end_date < sunday ? p.end_date : sunday
    const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1
    if (days > bestDays) {
      best = p
      bestDays = days
    }
  }
  return best
}

function routineOfWeek(routines: MacroRoutine[], monday: string): MacroRoutine | null {
  const sunday = shiftYmd(monday, 6)!
  return routines.find((r) => r.status !== 'cancelada' && r.start_date && r.end_date && r.start_date <= sunday && r.end_date >= monday) ?? null
}

type Segment<T> = { from: number; to: number; item: T | null }

/** Semanas seguidas con el mismo bloque (o la misma rutina) en una sola celda. */
function segments<T extends { id: string }>(list: (T | null)[]): Segment<T>[] {
  const out: Segment<T>[] = []
  list.forEach((item, i) => {
    const last = out[out.length - 1]
    if (last && (last.item?.id ?? null) === (item?.id ?? null)) last.to = i
    else out.push({ from: i, to: i, item })
  })
  return out
}

const isDeload = (p: PlanBlock | null) => p?.block_type === 'descarga'

type TimelineProps = {
  /** Semanas del año elegido y de los vecinos: una rutina que cruza el fin de año se ve entera. */
  weeks: CalendarWeek[]
  year: number
  plans: PlanBlock[]
  routines: MacroRoutine[]
  loads: Map<string, WeekLoad>
  today: string
  onOpenPlan: (p: PlanBlock) => void
  onNewPlan: (start: string, end: string) => void
  onOpenRoutine: (id: string) => void
}

const COL = 76
const LABEL = 150

/** Boceto 1: la línea general del macrociclo, semana por semana. */
export function MacrocycleTimeline({ weeks, year, plans, routines, loads, today, onOpenPlan, onNewPlan, onOpenRoutine }: TimelineProps) {
  // Solo el tramo con etapas o rutinas (con una semana de margen a cada lado).
  const range = useMemo(() => {
    const from = `${year}-01-01`
    const to = `${year}-12-31`
    const inYear = (x: { start: string; end: string } | null) => !!x && x.start <= to && x.end >= from
    const used = weeks
      .map((w, i) => {
        const b = blockOfWeek(plans, w.start)
        const r = routineOfWeek(routines, w.start)
        return inYear(b && { start: b.start_date, end: b.end_date }) || inYear(r && { start: r.start_date, end: r.end_date }) ? i : -1
      })
      .filter((i) => i >= 0)
    if (!used.length) return [] as CalendarWeek[]
    return weeks.slice(Math.max(0, used[0]! - 1), Math.min(weeks.length, used[used.length - 1]! + 2))
  }, [weeks, year, plans, routines])

  const firstWithLandmarks = useMemo(() => {
    for (const m of VOLUME_MUSCLES) if (plans.some((p) => p.volume_landmarks?.[m.id])) return m.id
    return null
  }, [plans])
  const [muscle, setMuscle] = useState<MuscleId | ''>('')
  const shownMuscle = muscle || firstWithLandmarks || ''

  if (!range.length) {
    return (
      <div className="rounded-2xl border border-dashed border-surface-border bg-surface-card px-4 py-10 text-center text-sm text-ink-muted">
        Todavía no hay etapas ni rutinas con fechas este año. Creá el macrociclo, marcá etapas en la vista «Amplia (año)» o armá una rutina.
      </div>
    )
  }

  const blocks = range.map((w) => blockOfWeek(plans, w.start))
  const stageSegs = segments(blocks)
  const routineSegs = segments(range.map((w) => routineOfWeek(routines, w.start)))
  const setsOf = (w: CalendarWeek) => {
    const l = loads.get(w.start)
    if (!l) return 0
    return shownMuscle ? l.muscles[shownMuscle] ?? 0 : l.sets
  }
  const maxSets = Math.max(1, ...range.map(setsOf))
  const BAR_H = 72
  const RPE_H = 56
  const rpePoints = range.map((w, i) => ({ i, rpe: loads.get(w.start)?.rpe ?? null }))
  const rpeY = (v: number) => 6 + (1 - (Math.min(10, Math.max(5, v)) - 5) / 5) * (RPE_H - 12)
  const lines: string[] = []
  let cur: string[] = []
  for (const p of rpePoints) {
    if (p.rpe == null) {
      if (cur.length > 1) lines.push(cur.join(' '))
      cur = []
      continue
    }
    cur.push(`${p.i * COL + COL / 2},${rpeY(p.rpe)}`)
  }
  if (cur.length > 1) lines.push(cur.join(' '))
  const width = LABEL + range.length * COL
  const muscleLabel = VOLUME_MUSCLES.find((m) => m.id === shownMuscle)?.label.toLowerCase()

  const rowLabel = (title: string, sub?: React.ReactNode) => (
    // Feedback 04/12: la columna de títulos no queda pegada (tapaba las semanas al desplazar).
    <div style={{ width: LABEL }} className="shrink-0 bg-surface-card pr-3">
      <p className="text-xs font-semibold text-ink-primary">{title}</p>
      {sub ? <div className="text-3xs text-ink-muted">{sub}</div> : null}
    </div>
  )
  const span = (s: Segment<unknown>) => ({ left: s.from * COL + 2, width: (s.to - s.from + 1) * COL - 4 })

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl border border-surface-border/90 bg-surface-card p-4 shadow-card">
        <div style={{ width }} className="space-y-3">
          {/* Semanas */}
          <div className="flex items-end">
            {rowLabel('Semana')}
            {range.map((w, i) => {
              const now = w.days.includes(today)
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 text-center">
                  <p className={cn('text-xs font-bold tabular-nums', now ? 'text-brand-primary' : 'text-ink-primary')}>{i + 1}</p>
                  <p className={cn('text-3xs', now ? 'font-semibold text-brand-primary' : 'text-ink-muted')}>{now ? 'hoy' : dayMonth(w.start)}</p>
                </div>
              )
            })}
          </div>

          {/* Etapas */}
          <div className="flex items-center">
            {rowLabel('Etapa', 'tocá para editarla')}
            <div className="relative h-12 shrink-0" style={{ width: range.length * COL }}>
              {stageSegs.map((s) =>
                s.item ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={s.from}
                    type="button"
                    onClick={() => onOpenPlan(s.item!)}
                    style={{ ...span(s), background: blockColor(s.item.block_type, s.item.color) }}
                    className="absolute top-0 flex h-12 justify-start overflow-hidden rounded-xl px-2.5 text-left text-white hover:text-white hover:opacity-90 [&>span]:min-w-0"
                    title={s.item.title}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-xs font-bold">{isDeload(s.item) && s.to === s.from ? 'Desc.' : s.item.title}</span>
                      {s.to > s.from && !(blockTypeLabel(s.item.block_type) && s.item.title.startsWith(blockTypeLabel(s.item.block_type)!)) ? (
                        <span className="truncate text-3xs opacity-90">{blockTypeLabel(s.item.block_type) ?? ''}</span>
                      ) : null}
                    </span>
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={s.from}
                    type="button"
                    onClick={() => onNewPlan(range[s.from]!.start, shiftYmd(range[s.to]!.start, 6)!)}
                    style={span(s)}
                    className="absolute top-0 flex h-12 items-center justify-center rounded-xl border border-dashed border-surface-border text-3xs text-ink-muted hover:border-brand-primary/50 hover:text-brand-primary"
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                ),
              )}
            </div>
          </div>

          {/* Volumen */}
          <div className="flex items-end">
            {rowLabel('Volumen', shownMuscle ? `series de ${muscleLabel} por semana` : 'series por semana')}
            {range.map((w, i) => {
              const v = setsOf(w)
              const b = blocks[i]
              return (
                <div key={w.start} style={{ width: COL, height: BAR_H + 14 }} className="flex shrink-0 flex-col items-center justify-end gap-0.5">
                  {v > 0 ? (
                    <>
                      <span className="text-3xs tabular-nums text-ink-muted">{dec(v)}</span>
                      <span
                        className="w-3/4 rounded-md"
                        style={{ height: Math.max(4, (v / maxSets) * BAR_H), background: b ? blockColor(b.block_type, b.color) : 'rgb(var(--ink-muted) / 0.35)' }}
                        title={`${dec(v)} series${loads.get(w.start)?.routines.length ? ` · ${loads.get(w.start)!.routines.join(', ')}` : ''}`}
                      />
                    </>
                  ) : (
                    <span className="text-3xs text-ink-muted">—</span>
                  )}
                </div>
              )
            })}
          </div>

          {/* Intensidad */}
          <div className="flex items-center">
            {rowLabel('Intensidad', 'RPE planificado')}
            <div className="relative shrink-0" style={{ width: range.length * COL, height: RPE_H }}>
              <svg className="absolute inset-0" width={range.length * COL} height={RPE_H} aria-hidden>
                {lines.map((pts, k) => (
                  <polyline key={k} points={pts} fill="none" stroke="rgb(var(--ink-primary))" strokeWidth={2} strokeLinejoin="round" />
                ))}
                {rpePoints.map((p) =>
                  p.rpe != null ? (
                    <g key={p.i}>
                      <circle cx={p.i * COL + COL / 2} cy={rpeY(p.rpe)} r={3} fill="rgb(var(--ink-primary))" />
                      <text x={p.i * COL + COL / 2 + 6} y={rpeY(p.rpe) - 5} fontSize={9} fill="rgb(var(--ink-muted))">
                        {dec(p.rpe)}
                      </text>
                    </g>
                  ) : null,
                )}
              </svg>
            </div>
          </div>

          {/* MEV / MAV */}
          <div className="flex items-center">
            {rowLabel(
              'MEV / MAV',
              <select
                value={shownMuscle}
                onChange={(e) => setMuscle(e.target.value as MuscleId | '')}
                className={cn(controlSmClassName, 'mt-1 h-7 w-full text-3xs')}
                aria-label="Grupo muscular"
              >
                <option value="">Todos (volumen total)</option>
                {VOLUME_MUSCLES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>,
            )}
            <div className="relative h-9 shrink-0" style={{ width: range.length * COL }}>
              {stageSegs.map((s) => {
                if (!s.item) return null
                const text = shownMuscle ? landmarkText(s.item.volume_landmarks?.[shownMuscle]) : ''
                return (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={s.from}
                    type="button"
                    onClick={() => onOpenPlan(s.item!)}
                    style={span(s)}
                    className="absolute top-0 flex h-9 items-center justify-center truncate rounded-lg bg-surface-elevated px-2 text-3xs tabular-nums text-ink-secondary hover:text-ink-primary"
                  >
                    {text || (isDeload(s.item) ? '½' : shownMuscle ? '+' : '—')}
                  </Button>
                )
              })}
            </div>
          </div>

          {/* Anotaciones */}
          <div className="flex items-stretch">
            {rowLabel('Anotaciones')}
            <div className="relative h-16 shrink-0" style={{ width: range.length * COL }}>
              {stageSegs.map((s) =>
                s.item ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={s.from}
                    type="button"
                    onClick={() => onOpenPlan(s.item!)}
                    style={span(s)}
                    title={s.item.notes ?? undefined}
                    className={cn(
                      'absolute top-0 h-16 items-start justify-start overflow-hidden whitespace-normal [&>span]:items-start rounded-lg border border-dashed border-surface-border px-2 py-1.5 text-left text-3xs font-normal leading-snug',
                      s.item.notes ? 'text-ink-secondary' : 'text-ink-muted',
                    )}
                  >
                    <span className="line-clamp-3">{s.item.notes?.trim() || '+ anotar'}</span>
                  </Button>
                ) : null,
              )}
            </div>
          </div>

          {/* Rutinas */}
          <div className="flex items-center">
            {rowLabel('Rutinas', 'las que ya armaste')}
            <div className="relative h-9 shrink-0" style={{ width: range.length * COL }}>
              {routineSegs.map((s) =>
                s.item ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={s.from}
                    type="button"
                    onClick={() => onOpenRoutine(s.item!.id)}
                    style={span(s)}
                    className={cn(
                      'absolute top-0 flex h-9 items-center justify-center gap-1 truncate rounded-lg px-2 text-3xs [&>span]:min-w-0',
                      s.item.status === 'borrador'
                        ? 'hh-pastel border border-dashed border-pastel-butter-ink/40 bg-pastel-butter text-pastel-butter-ink'
                        : 'bg-surface-elevated text-ink-secondary hover:text-ink-primary',
                    )}
                  >
                    <span className="truncate">{s.item.name}</span>
                    {s.item.status === 'completada' ? <Check className="h-3 w-3 shrink-0" /> : null}
                    {s.item.status === 'borrador' ? <span className="shrink-0">(borrador)</span> : null}
                  </Button>
                ) : null,
              )}
            </div>
          </div>
        </div>
      </div>
      <p className="text-3xs text-ink-muted">
        Volumen y RPE salen de las rutinas que armaste. MEV y MAV se cargan en cada etapa (tocala). Elegí un músculo para ver sus series contra el MEV y el MAV.
      </p>
    </div>
  )
}

type MonthProps = {
  studentId: string
  weeks: CalendarWeek[]
  plans: PlanBlock[]
  routines: MacroRoutine[]
  loads: Map<string, WeekLoad>
  dayLogs: Map<string, DayLogSummary>
  notes: Map<string, string>
  notesReady: boolean
  notesHint: string
  today: string
  onNotesChange: (notes: Map<string, string>) => void
}

/** Boceto 2: mes a mes, lo planificado contra lo que hizo el alumno. */
export function MacrocycleMonthView({ studentId, weeks, plans, routines, loads, dayLogs, notes, notesReady, notesHint, today, onNotesChange }: MonthProps) {
  const currentMonth = weeks.find((w) => w.days.includes(today))?.month ?? 0
  const [month, setMonth] = useState(currentMonth)
  const [editing, setEditing] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const monthWeeks = weeks.filter((w) => w.month === month)
  const yearNum = weeks[0]?.year ?? Number(today.slice(0, 4))

  // Semana del calendario → días de la rutina que caen en ella.
  const routineDays = useMemo(() => {
    const map = new Map<string, { routine: MacroRoutine; dayIds: string[] }>()
    for (const r of routines) {
      if (r.status === 'cancelada') continue
      const starts = weekStartDates(r.start_date, r.weeks)
      for (const w of r.weeks) {
        const s = starts.get(w.id)
        if (!s) continue
        const d = new Date(`${s}T12:00:00`)
        const dow = d.getDay()
        d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow))
        const monday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        if (!map.has(monday)) map.set(monday, { routine: r, dayIds: w.days.map((x) => x.id) })
      }
    }
    return map
  }, [routines])

  async function save(weekStart: string) {
    setSaving(true)
    const err = await saveWeekNote(studentId, weekStart, text)
    setSaving(false)
    if (err) {
      toast.error(err)
      return
    }
    const next = new Map(notes)
    if (text.trim()) next.set(weekStart, text.trim())
    else next.delete(weekStart)
    onNotesChange(next)
    setEditing(null)
  }

  const stageName = monthWeeks
    .map((w) => blockOfWeek(plans, w.start))
    .filter((p): p is PlanBlock => !!p)
    .map((p) => blockTypeLabel(p.block_type) ?? p.title)
    .filter((v, i, a) => a.indexOf(v) === i)
    .join(' · ')

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-surface-border/90 bg-surface-card p-4 shadow-card">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-surface-border bg-surface-elevated/60">
            <Button variant="ghost" size="icon" type="button" disabled={month === 0} onClick={() => setMonth((m) => m - 1)} aria-label="Mes anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[7rem] text-center text-sm font-semibold text-ink-primary">
              {MONTHS[month]} {yearNum}
            </span>
            <Button variant="ghost" size="icon" type="button" disabled={month === 11} onClick={() => setMonth((m) => m + 1)} aria-label="Mes siguiente">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {stageName ? <span className="text-sm font-semibold text-ink-secondary">{stageName}</span> : null}
        </div>
        {!notesReady ? <p className="mb-2 text-3xs text-ink-muted">{notesHint}</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-y-1.5 text-xs">
            <thead>
              <tr className="text-left text-3xs font-semibold uppercase tracking-wide text-ink-muted">
                <th className="px-3">Semana</th>
                <th className="px-3">Etapa</th>
                <th className="px-3">Días</th>
                <th className="px-3">Planificado</th>
                <th className="px-3">Hizo el alumno</th>
                <th className="px-3">Ajuste</th>
              </tr>
            </thead>
            <tbody>
              {monthWeeks.map((w) => {
                const block = blockOfWeek(plans, w.start)
                const rd = routineDays.get(w.start)
                const logs = (rd?.dayIds ?? []).map((id) => dayLogs.get(id) ?? null)
                const done = logs.filter((l) => l?.status === 'done').length
                const avg = (k: 'effort' | 'energy') => {
                  const v = logs.map((l) => l?.[k]).filter((x): x is number => x != null)
                  return v.length ? dec(v.reduce((a, b) => a + b, 0) / v.length) : null
                }
                const load = loads.get(w.start)
                const now = w.days.includes(today)
                const started = logs.some((l) => l?.status) || w.start <= today
                const note = notes.get(w.start)
                return (
                  <tr key={w.start} className="align-middle">
                    <td className="rounded-l-xl border-y border-l border-surface-border bg-surface-elevated/40 px-3 py-2.5 font-semibold text-ink-primary">
                      {dayMonth(w.start)}
                      {now ? <span className="ml-1.5 rounded-full bg-brand-primary px-1.5 py-0.5 text-3xs font-semibold text-white">hoy</span> : null}
                      {rd ? <p className="truncate text-3xs font-normal text-ink-muted">{rd.routine.name}</p> : null}
                    </td>
                    <td className="border-y border-surface-border bg-surface-elevated/40 px-3 py-2.5">
                      {block ? (
                        <span className="rounded-full px-2 py-0.5 text-3xs font-semibold text-white" style={{ background: blockColor(block.block_type, block.color) }}>
                          {blockTypeLabel(block.block_type) ?? block.title}
                        </span>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="border-y border-surface-border bg-surface-elevated/40 px-3 py-2.5">
                      {logs.length ? (
                        <span className="flex gap-1">
                          {logs.map((l, i) => (
                            <span
                              key={i}
                              className={cn(
                                'h-4 w-4 rounded',
                                l?.status === 'done' ? 'bg-status-ok' : l?.status === 'missed' ? 'bg-status-expired' : 'bg-surface-border',
                              )}
                              title={l?.status === 'done' ? 'Entrenó' : l?.status === 'missed' ? 'No entrenó' : 'Pendiente'}
                            />
                          ))}
                        </span>
                      ) : (
                        <span className="text-ink-muted">sin rutina</span>
                      )}
                    </td>
                    <td className="border-y border-surface-border bg-surface-elevated/40 px-3 py-2.5 font-semibold tabular-nums text-ink-primary">
                      {load ? `${load.sets} series${load.rpe != null ? ` · RPE ${dec(load.rpe)}` : ''}` : '—'}
                    </td>
                    <td className="border-y border-surface-border bg-surface-elevated/40 px-3 py-2.5 tabular-nums text-ink-secondary">
                      {!logs.length
                        ? '—'
                        : !started
                          ? <span className="text-ink-muted">todavía no empezó</span>
                          : [`${done}/${logs.length} días`, avg('effort') ? `esfuerzo ${avg('effort')}` : null, avg('energy') ? `energía ${avg('energy')}` : null]
                              .filter(Boolean)
                              .join(' · ')}
                    </td>
                    <td className="rounded-r-xl border-y border-r border-surface-border bg-surface-elevated/40 px-3 py-2.5">
                      {editing === w.start ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            autoFocus
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void save(w.start)
                              if (e.key === 'Escape') setEditing(null)
                            }}
                            className={cn(controlSmClassName, 'h-8 min-w-0 flex-1 text-xs')}
                            placeholder="Ej.: bajar press 1 serie"
                          />
                          <Button type="button" size="sm" disabled={saving} onClick={() => void save(w.start)}>
                            Guardar
                          </Button>
                        </div>
                      ) : (
                        <Button
                    variant="ghost"
                    size="sm"
                          type="button"
                          disabled={!notesReady}
                          onClick={() => {
                            setText(note ?? '')
                            setEditing(w.start)
                          }}
                          className={cn(
                            'h-auto max-w-xs justify-start whitespace-normal rounded-lg px-2 py-1 text-left text-xs font-normal',
                            note ? 'hh-pastel bg-pastel-butter text-pastel-butter-ink' : 'text-ink-muted hover:text-ink-primary disabled:opacity-50',
                          )}
                        >
                          {note || '+ anotar'}
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-3xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-status-ok" /> Entrenó</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-status-expired" /> No entrenó</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-surface-border" /> Pendiente</span>
          <span>«Hizo el alumno» sale de su link: días cerrados, esfuerzo y chequeo.</span>
        </p>
      </div>
    </div>
  )
}
