import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Flag,
  Merge,
  Palette,
  Plus,
  Scissors,
  Trash2,
  Undo2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { confirmDialog, promptDialog } from '@/components/ui/dialogs'
import { ActionMenuV2, type ActionMenuItem } from '@/components/v2/ActionMenuV2'
import { controlSmClassName } from '@/lib/formControlClasses'
import { blockColor, blockTypeLabel, shiftYmd, weekStartDates } from '@/lib/macrocycle/macrocycle'
import type { PainEvent } from '@/lib/checkIn/painEvents'
import { moveRoutine, type DayLogSummary, type MacroRoutine, type PlanBlock } from '@/lib/macrocycle/macrocycleData'
import {
  deleteMacro,
  deleteMilestone,
  keep,
  macroWeeks,
  MACRO_COLORS,
  MESO_COLORS,
  MESO_TEMPLATES,
  mondayOfYmd,
  moveWeekRows,
  newId,
  remapWeeks,
  saveMacro,
  saveMesos,
  saveMilestone,
  saveWeekRow,
  schedule,
  weeksUntil,
  type MacroWithChildren,
  type Macrocycle,
  type Mesocycle,
  type MilestoneKind,
  type PlannedMeso,
  type WeekRow,
} from '@/lib/macrocycle/structure'
import { type Landmark, type VolumeLandmarks } from '@/lib/volume/landmarks'
import { VOLUME_MUSCLES, type MuscleId } from '@/lib/volume/trainingVolume'
import type { WeekLoad } from '@/components/routines/MacrocyclePlanViews'

const COL = 84
const LABEL = 150
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const dayMonth = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`
const dec = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
const LEGS: MuscleId[] = ['cuadriceps', 'femoral', 'gluteo', 'aductores', 'gemelos']

/** «Todos», un músculo, o «pierna» (cuádriceps, femoral, glúteo, aductores y gemelos). */
type MuscleFilter = '' | 'pierna' | MuscleId

type Snapshot = {
  macro: Macrocycle
  mesos: Mesocycle[]
  rows: Map<string, WeekRow>
  routineShifts: { id: string; days: number }[]
}

type Props = {
  studentId: string
  macro: MacroWithChildren
  rows: Map<string, WeekRow>
  rowsFull: boolean
  plans: PlanBlock[]
  routines: MacroRoutine[]
  loads: Map<string, WeekLoad>
  dayLogs: Map<string, DayLogSummary>
  today: string
  onReload: () => Promise<void>
  onDeleted: () => void
  onOpenRoutine: (id: string) => void
  /**
   * Feedback 08/12: un solo calendario. Semanas que se muestran antes y después del macrociclo (rutinas
   * viejas o que siguen), sin mesociclo, para ver todo el camino del alumno en la misma línea.
   */
  before?: number
  after?: number
  /** Molestias que marcó el alumno (chequeo diario y check-ins), por día. */
  pains?: PainEvent[]
}

/** Una columna de la línea: semana del macrociclo (con su mesociclo) o de antes/después (sin). */
type Col = { start: string; index: number | null; meso: Mesocycle | null }

/** Texto que se edita con doble clic (Enter guarda, Esc cancela). */
function InlineText({
  value,
  onSave,
  placeholder,
  className,
  multiline,
  single,
}: {
  value: string
  onSave: (v: string) => void
  placeholder?: string
  className?: string
  multiline?: boolean
  /** Con un clic (para las notas). */
  single?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const done = () => {
    setEditing(false)
    if (text.trim() !== value.trim()) onSave(text)
  }
  if (editing) {
    const common = {
      autoFocus: true,
      value: text,
      onBlur: done,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
          setText(value)
          setEditing(false)
        }
        if (e.key === 'Enter' && !(multiline && e.shiftKey)) {
          e.preventDefault()
          done()
        }
      },
      className: cn(controlSmClassName, 'w-full text-xs', multiline ? 'min-h-16 py-1.5' : 'h-8'),
    }
    return multiline ? (
      <textarea {...common} onChange={(e) => setText(e.target.value)} />
    ) : (
      <input {...common} onChange={(e) => setText(e.target.value)} />
    )
  }
  return (
    <span
      role="button"
      tabIndex={0}
      title={single ? 'Tocá para editar' : 'Doble clic para editar'}
      onClick={single ? () => setEditing(true) : undefined}
      onDoubleClick={() => setEditing(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') setEditing(true)
      }}
      className={cn('cursor-text', !value.trim() && 'text-ink-muted', className)}
    >
      {value.trim() || placeholder}
    </span>
  )
}

/** Curva suave (Catmull-Rom → Bézier) por los puntos. */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return ''
  let d = `M${pts[0]!.x},${pts[0]!.y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[i + 2] ?? p2
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += ` C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`
  }
  return d
}

function planBlockOf(plans: PlanBlock[], monday: string): PlanBlock | null {
  const sunday = shiftYmd(monday, 6)!
  return plans.find((p) => p.start_date <= sunday && p.end_date >= monday) ?? null
}

/** Feedback 04/12 (boceto v11): Línea general con Macrociclo › Mesociclo › Semana, todo editable. */
export function MacrocycleStructureView({
  studentId,
  macro,
  rows,
  rowsFull,
  plans,
  routines,
  loads,
  dayLogs,
  today,
  onReload,
  onDeleted,
  onOpenRoutine,
  before = 0,
  after = 0,
  pains = [],
}: Props) {
  const [muscle, setMuscle] = useState<MuscleFilter>('')
  const [busy, setBusy] = useState(false)
  const [undo, setUndo] = useState<Snapshot[]>([])
  const [colorFor, setColorFor] = useState<string | null>(null)
  const [landmarkWeek, setLandmarkWeek] = useState<string | null>(null)
  const [targetWeek, setTargetWeek] = useState<string | null>(null)
  const [milestonesOpen, setMilestonesOpen] = useState(false)
  const [datesOpen, setDatesOpen] = useState(false)
  const [drag, setDrag] = useState<{ id: string; x0: number; delta: number } | null>(null)
  const dragRef = useRef(drag)
  dragRef.current = drag
  const dragMeso = useRef<string | null>(null)

  const mesos = macro.mesos
  const weeks = useMemo(() => macroWeeks(macro, mesos), [macro, mesos])
  const sched = useMemo(() => schedule(macro, mesos), [macro, mesos])
  const n = weeks.length
  /** Columnas: las semanas de antes, las del macrociclo y las de después. */
  const cols = useMemo<Col[]>(() => {
    const first = mondayOfYmd(macro.start_date)
    const pre = Array.from({ length: before }, (_, k) => ({ start: shiftYmd(first, (k - before) * 7)!, index: null, meso: null }))
    const lastStart = weeks.length ? weeks[weeks.length - 1]!.start : shiftYmd(first, -7)!
    const post = Array.from({ length: after }, (_, k) => ({ start: shiftYmd(lastStart, (k + 1) * 7)!, index: null, meso: null }))
    return [...pre, ...weeks.map((w) => ({ start: w.start, index: w.index, meso: w.meso })), ...post]
  }, [macro.start_date, weeks, before, after])
  const N = cols.length
  /** Desplazamiento (px) donde empieza el macrociclo. */
  const X0 = before * COL
  const width = LABEL + Math.max(1, N) * COL
  const colColor = (c: Col) =>
    c.meso
      ? (c.meso.color ?? MESO_COLORS[mesos.indexOf(c.meso) % MESO_COLORS.length]!)
      : (() => {
          const b = planBlockOf(plans, c.start)
          return b ? blockColor(b.block_type, b.color) : '#94a3b8'
        })()
  // Al abrir (o cambiar el rango) se posiciona en la semana de hoy, con un par de semanas de contexto.
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const i = cols.findIndex((c) => today >= c.start && today <= shiftYmd(c.start, 6)!)
    const at = i >= 0 ? i : before
    el.scrollLeft = Math.max(0, LABEL + (at - 3) * COL)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [before, after])
  const painsByWeek = useMemo(() => {
    const map = new Map<string, PainEvent[]>()
    for (const p of pains) {
      const m = mondayOfYmd(p.date)
      map.set(m, [...(map.get(m) ?? []), p])
    }
    return map
  }, [pains])

  // Semana del calendario → días de la rutina que caen en ella (para marcar la semana completa).
  const weekDays = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const r of routines) {
      if (r.status === 'cancelada') continue
      const starts = weekStartDates(r.start_date, r.weeks)
      for (const w of r.weeks) {
        const s = starts.get(w.id)
        if (!s) continue
        const m = mondayOfYmd(s)
        if (!map.has(m)) map.set(m, w.days.map((d) => d.id))
      }
    }
    return map
  }, [routines])

  // ───────── Cambios de estructura (con deshacer) ─────────

  async function commit(nextMacro: Macrocycle, planned: PlannedMeso[], opts: { askRoutines?: boolean } = {}) {
    if (busy) return
    setBusy(true)
    const snap: Snapshot = { macro: { ...macro }, mesos: mesos.map((m) => ({ ...m })), rows: new Map(rows), routineShifts: [] }
    const { moves, dropped } = remapWeeks(macro, mesos, nextMacro, planned)
    const changedMacro = (['title', 'notes', 'color', 'start_date', 'end_date', 'hidden'] as const).some((k) => nextMacro[k] !== macro[k])
    let err: string | null = null
    if (changedMacro) err = (await saveMacro(nextMacro)).error
    if (!err) err = await saveMesos(macro.id, mesos, planned.map(({ sources: _s, ...m }) => m))
    if (!err) err = await moveWeekRows(studentId, rows, moves, dropped)
    // Rutinas que caen en semanas que se corrieron: se corren con ellas si el entrenador quiere.
    if (!err && opts.askRoutines !== false) {
      const shifts = routines
        .filter((r) => r.status !== 'cancelada' && r.start_date)
        .map((r) => {
          const from = mondayOfYmd(r.start_date)
          const to = moves.get(from)
          return to && to !== from ? { r, days: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) } : null
        })
        .filter((x): x is { r: MacroRoutine; days: number } => !!x)
      if (shifts.length) {
        const ok = await confirmDialog({
          title: `¿Correr también ${shifts.length === 1 ? 'la rutina' : `${shifts.length} rutinas`}?`,
          description: `${shifts.map((s) => `${s.r.name} (${s.days > 0 ? '+' : ''}${s.days / 7} sem)`).join(', ')}. Si no, quedan en sus fechas.`,
          confirmLabel: 'Correrlas',
        })
        if (ok) {
          for (const s of shifts) {
            const e = await moveRoutine(s.r, s.days)
            if (e) {
              err = e
              break
            }
            snap.routineShifts.push({ id: s.r.id, days: s.days })
          }
        }
      }
    }
    setBusy(false)
    if (err) toast.error(err)
    setUndo((u) => [...u.slice(-19), snap])
    await onReload()
  }

  async function undoLast() {
    const snap = undo[undo.length - 1]
    if (!snap || busy) return
    setBusy(true)
    let err = (await saveMacro(snap.macro)).error
    if (!err) err = await saveMesos(macro.id, mesos, snap.mesos)
    if (!err) {
      const dates = new Set([...rows.keys(), ...snap.rows.keys()])
      for (const d of dates) {
        const before = snap.rows.get(d)
        const now = rows.get(d)
        if (JSON.stringify(before) === JSON.stringify(now)) continue
        err = await saveWeekRow(studentId, before ?? { week_start: d, label: null, note: null, volume_landmarks: null, target_sets: null, target_rpe: null })
        if (err) break
      }
    }
    if (!err) {
      for (const s of snap.routineShifts) {
        const r = routines.find((x) => x.id === s.id)
        if (r) err = await moveRoutine(r, -s.days)
        if (err) break
      }
    }
    setBusy(false)
    if (err) toast.error(err)
    setUndo((u) => u.slice(0, -1))
    await onReload()
  }

  const plannedAll = () => mesos.map(keep)
  const saveMacroField = (patch: Partial<Macrocycle>) => void commit({ ...macro, ...patch }, plannedAll(), { askRoutines: false })
  const saveMeso = (id: string, patch: Partial<Mesocycle>) =>
    void commit(macro, mesos.map((m) => (m.id === id ? { ...keep(m), ...patch } : keep(m))), { askRoutines: false })

  function resize(id: string, weeksCount: number) {
    const next = Math.max(1, Math.min(104, weeksCount))
    void commit(
      macro,
      mesos.map((m) => {
        if (m.id !== id) return keep(m)
        return { ...m, weeks: next, sources: Array.from({ length: next }, (_, k) => (k < m.weeks ? { mesoId: m.id, offset: k } : null)) }
      }),
    )
  }

  function move(id: string, to: number) {
    const list = mesos.map(keep)
    const from = list.findIndex((m) => m.id === id)
    if (from < 0 || to < 0 || to >= list.length || from === to) return
    const [item] = list.splice(from, 1)
    list.splice(to, 0, item!)
    void commit(macro, list)
  }

  async function split(m: Mesocycle) {
    if (m.weeks < 2) {
      toast.error('Para partirlo tiene que tener al menos 2 semanas.')
      return
    }
    const ans = await promptDialog({
      title: `Partir «${m.title}»`,
      description: `¿En qué semana del mesociclo arranca la segunda parte? (2 a ${m.weeks})`,
      defaultValue: String(Math.ceil(m.weeks / 2) + 1),
      confirmLabel: 'Partir',
    })
    const at = Number(ans) - 1
    if (!ans || !Number.isInteger(at) || at < 1 || at >= m.weeks) return
    const second: PlannedMeso = {
      ...m,
      id: newId(),
      title: `${m.title} (2)`,
      notes: null,
      weeks: m.weeks - at,
      sources: Array.from({ length: m.weeks - at }, (_, k) => ({ mesoId: m.id, offset: at + k })),
    }
    const list: PlannedMeso[] = []
    for (const x of mesos) {
      if (x.id !== m.id) list.push(keep(x))
      else list.push({ ...x, weeks: at, sources: Array.from({ length: at }, (_, k) => ({ mesoId: x.id, offset: k })) }, second)
    }
    void commit(macro, list, { askRoutines: false })
  }

  function mergeNext(m: Mesocycle) {
    const i = mesos.findIndex((x) => x.id === m.id)
    const next = mesos[i + 1]
    if (!next) return
    const list: PlannedMeso[] = []
    mesos.forEach((x, j) => {
      if (j === i + 1) return
      if (j !== i) {
        list.push(keep(x))
        return
      }
      list.push({
        ...x,
        weeks: x.weeks + next.weeks,
        notes: [x.notes?.trim(), next.notes?.trim()].filter(Boolean).join('\n') || null,
        sources: [...keep(x).sources, ...keep(next).sources],
      })
    })
    void commit(macro, list, { askRoutines: false })
  }

  function duplicate(m: Mesocycle) {
    const list: PlannedMeso[] = []
    for (const x of mesos) {
      list.push(keep(x))
      if (x.id === m.id) list.push({ ...x, id: newId(), title: `${x.title} (copia)`, sources: Array.from({ length: x.weeks }, () => null) })
    }
    void commit(macro, list)
  }

  async function remove(m: Mesocycle) {
    const ok = await confirmDialog({
      title: `¿Borrar el mesociclo «${m.title}»?`,
      description: `Se borran sus ${m.weeks} semanas del plan (etiquetas, notas y MEV/MAV de esas semanas). Las rutinas no se borran; los mesociclos que siguen se corren para atrás.`,
      confirmLabel: 'Borrar mesociclo',
    })
    if (!ok) return
    void commit(macro, mesos.filter((x) => x.id !== m.id).map(keep))
  }

  function addMeso(t: { title: string; weeks: number; color: string } | null) {
    const color = t?.color ?? MESO_COLORS[mesos.length % MESO_COLORS.length]!
    void commit(
      macro,
      [
        ...mesos.map(keep),
        {
          id: newId(),
          macrocycle_id: macro.id,
          title: t?.title ?? `Mesociclo ${mesos.length + 1}`,
          notes: null,
          color,
          weeks: t?.weeks ?? 4,
          sort_order: mesos.length,
          sources: Array.from({ length: t?.weeks ?? 4 }, () => null),
        },
      ],
      { askRoutines: false },
    )
  }

  async function removeMacro() {
    const ok = await confirmDialog({
      title: `¿Borrar el macrociclo «${macro.title}»?`,
      description: 'Se borran sus mesociclos, notas e hitos. Las rutinas y las anotaciones por semana no se borran.',
      confirmLabel: 'Borrar macrociclo',
    })
    if (!ok) return
    const err = await deleteMacro(macro.id)
    if (err) toast.error(err)
    else onDeleted()
  }

  // Estirar un mesociclo arrastrando su borde derecho.
  useEffect(() => {
    if (!drag) return
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current
      if (d) setDrag({ ...d, delta: Math.round((e.clientX - d.x0) / COL) })
    }
    const onUp = () => {
      const d = dragRef.current
      setDrag(null)
      if (!d || !d.delta) return
      const m = mesos.find((x) => x.id === d.id)
      if (m) resize(m.id, m.weeks + d.delta)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id])

  // ───────── Datos por semana ─────────

  const setsOf = (monday: string): number | null => {
    const l = loads.get(monday)
    if (!l) return null
    if (!muscle) return l.sets
    if (muscle === 'pierna') return LEGS.reduce((a, m) => a + (l.muscles[m] ?? 0), 0)
    return l.muscles[muscle] ?? 0
  }
  const landmarkOf = (monday: string): Landmark | null => {
    if (!muscle || muscle === 'pierna') return null
    return rows.get(monday)?.volume_landmarks?.[muscle] ?? planBlockOf(plans, monday)?.volume_landmarks?.[muscle] ?? null
  }
  const vols = cols.map((w) => {
    const auto = setsOf(w.start)
    const target = rows.get(w.start)?.target_sets ?? null
    return auto != null && auto > 0 ? { v: auto, planned: false } : target != null && !muscle ? { v: target, planned: true } : null
  })
  const maxV = Math.max(1, ...vols.map((x) => x?.v ?? 0))
  const avg = vols.filter(Boolean).length ? vols.reduce((a, x) => a + (x?.v ?? 0), 0) / vols.filter(Boolean).length : null
  const rpes = cols.map((w) => loads.get(w.start)?.rpe ?? rows.get(w.start)?.target_rpe ?? null)

  async function saveRow(monday: string, patch: Partial<WeekRow>) {
    const base = rows.get(monday) ?? { week_start: monday, label: null, note: null, volume_landmarks: null, target_sets: null, target_rpe: null }
    const err = await saveWeekRow(studentId, { ...base, ...patch })
    if (err) toast.error(err)
    await onReload()
  }

  const rowLabel = (title: string, sub?: ReactNode) => (
    <div style={{ width: LABEL }} className="shrink-0 pr-3">
      <p className="text-xs font-semibold text-ink-primary">{title}</p>
      {sub ? <div className="text-3xs text-ink-muted">{sub}</div> : null}
    </div>
  )
  /** Posición de algo que empieza en la semana `first` del macrociclo. */
  const segStyle = (first: number, count: number) => ({ left: X0 + first * COL + 2, width: count * COL - 4 })
  const singles = macro.milestones.filter((m) => m.kind === 'single' && m.date)
  const nextSingle = [...singles].filter((m) => m.date! >= today).sort((a, b) => a.date!.localeCompare(b.date!))[0]
  const goal = nextSingle?.date ?? (macro.end_date && macro.end_date >= today ? macro.end_date : null)
  const lastWeek = weeks[weeks.length - 1]
  const muscleLabel =
    muscle === 'pierna' ? 'pierna' : muscle ? VOLUME_MUSCLES.find((m) => m.id === muscle)?.label.toLowerCase() : null
  const editingLandmark = landmarkWeek && muscle && muscle !== 'pierna' ? landmarkWeek : null

  return (
    <div className="space-y-3">
      {/* Barra: músculo, deshacer */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-surface-border/90 bg-surface-card px-3 py-2 shadow-card">
        <span className="text-xs font-semibold text-ink-secondary">Ver gráfico:</span>
        {(
          [
            ['', 'Todos (volumen total)'],
            ['pecho', 'Pecho'],
            ['espalda', 'Espalda'],
            ['pierna', 'Pierna'],
          ] as const
        ).map(([id, label]) => (
          <Button key={id || 'all'} type="button" size="sm" variant={muscle === id ? 'secondary' : 'ghost'} onClick={() => setMuscle(id)} className="rounded-full">
            {label}
          </Button>
        ))}
        <select
          value={['', 'pecho', 'espalda', 'pierna'].includes(muscle) ? '' : muscle}
          onChange={(e) => setMuscle((e.target.value || '') as MuscleFilter)}
          className={cn(controlSmClassName, 'h-8 w-auto text-xs')}
          aria-label="Otro músculo"
        >
          <option value="">Otro músculo…</option>
          {VOLUME_MUSCLES.filter((m) => m.id !== 'pecho' && m.id !== 'espalda').map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-ink-muted">{avg != null ? `Promedio ${dec(avg)} series/semana` : null}</span>
        <Button type="button" size="sm" variant="outline" disabled={!undo.length || busy} onClick={() => void undoLast()}>
          <Undo2 className="h-3.5 w-3.5" /> Deshacer
        </Button>
      </div>

      {!rowsFull ? (
        <p className="text-3xs text-ink-muted">Para guardar etiquetas, MEV/MAV y objetivos por semana falta la migración 20261204120000_macrocycle_structure.sql.</p>
      ) : null}

      <div ref={scroller} className="overflow-x-auto rounded-2xl border border-surface-border/90 bg-surface-card p-4 shadow-card">
        <div style={{ width: width + COL }} className={cn('space-y-2.5', busy && 'pointer-events-none opacity-70')}>
          {/* 1 · Macrociclo */}
          <div className="flex items-stretch">
            {rowLabel('Macrociclo', 'título y notas')}
            <div
              className="relative shrink-0 rounded-xl border border-surface-border bg-surface-elevated/40 px-3 py-2"
              style={{ width: Math.max(1, n) * COL - 4, marginLeft: X0 + 2, borderTop: `3px solid ${macro.color ?? '#a78bfa'}` }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <InlineText
                  value={macro.title}
                  onSave={(v) => saveMacroField({ title: v.toUpperCase() })}
                  className="text-sm font-bold uppercase tracking-wide text-ink-primary"
                />
                <span className="text-2xs text-ink-muted">
                  {n} sem · {weeks[0] ? dayMonth(weeks[0].start) : ''}
                  {lastWeek ? ` → ${dayMonth(shiftYmd(lastWeek.start, 6)!)}` : ''}
                  {macro.end_date ? ` · objetivo ${dayMonth(macro.end_date)}` : ' · plan abierto'}
                </span>
                {goal ? (
                  <span className="rounded-full bg-status-expired/15 px-2 py-0.5 text-3xs font-semibold text-status-expired">
                    {nextSingle ? `${nextSingle.title}: ` : ''}faltan {weeksUntil(today, goal)} sem
                  </span>
                ) : null}
                {macro.milestones
                  .filter((m) => m.kind === 'optional' && !m.date)
                  .map((m) => (
                    <span key={m.id} className="rounded-full bg-surface-border/60 px-2 py-0.5 text-3xs text-ink-secondary">
                      <Flag className="mr-1 inline h-3 w-3" />
                      {m.title} · sin fecha
                    </span>
                  ))}
                <span className="ml-auto flex items-center gap-1">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDatesOpen((v) => !v)}>
                    Fechas
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setMilestonesOpen((v) => !v)}>
                    <Flag className="h-3.5 w-3.5" /> Hitos
                  </Button>
                  <Button
                    type="button"
                    size="iconSm"
                    variant="ghost"
                    aria-label={macro.hidden ? 'Mostrar notas' : 'Ocultar notas'}
                    title={macro.hidden ? 'Mostrar notas' : 'Ocultar notas'}
                    onClick={() => saveMacroField({ hidden: !macro.hidden })}
                  >
                    {macro.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                  <ActionMenuV2
                    label="Acciones del macrociclo"
                    items={[
                      ...MESO_COLORS.slice(0, 6).map((c) => ({
                        label: c === macro.color ? 'Color actual' : 'Usar este color',
                        icon: <span className="inline-block h-3 w-3 rounded-full" style={{ background: c }} />,
                        onClick: () => saveMacroField({ color: c }),
                      })),
                      'divider',
                      { label: 'Borrar macrociclo', icon: <Trash2 />, danger: true, onClick: () => void removeMacro() },
                    ]}
                  />
                </span>
              </div>
            </div>
          </div>

          {datesOpen ? (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-surface-border bg-surface-elevated/40 px-3 py-2 text-xs" style={{ marginLeft: LABEL }}>
              <label className="grid gap-1">
                <span className="text-3xs text-ink-muted">Inicio (se corre todo)</span>
                <input
                  type="date"
                  defaultValue={macro.start_date}
                  className={cn(controlSmClassName, 'h-8')}
                  onChange={(e) => {
                    if (e.target.value) void commit({ ...macro, start_date: mondayOfYmd(e.target.value) }, plannedAll())
                  }}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-3xs text-ink-muted">Fecha objetivo (vacía = plan abierto)</span>
                <input
                  type="date"
                  defaultValue={macro.end_date ?? ''}
                  className={cn(controlSmClassName, 'h-8')}
                  onChange={(e) => saveMacroField({ end_date: e.target.value || null })}
                />
              </label>
              <p className="max-w-sm text-3xs text-ink-muted">Las fechas de las semanas salen del inicio y de las semanas de cada mesociclo: si estirás uno, se corren las demás.</p>
            </div>
          ) : null}

          {milestonesOpen ? <MilestonesEditor macro={macro} onChanged={onReload} /> : null}

          {/* Notas macro */}
          {!macro.hidden ? (
            <div className="flex items-start">
              {rowLabel('Notas macro')}
              <div className="shrink-0 rounded-xl border border-surface-border px-3 py-2 text-xs text-ink-secondary" style={{ width: Math.max(1, n) * COL - 4, marginLeft: X0 + 2 }}>
                <InlineText
                  single
                  multiline
                  value={macro.notes ?? ''}
                  onSave={(v) => saveMacroField({ notes: v })}
                  placeholder="+ notas del macrociclo (objetivo general, modelo, logística)"
                  className="whitespace-pre-line"
                />
              </div>
            </div>
          ) : null}

          {/* 2 · Mesociclos */}
          <div className="flex items-center">
            {rowLabel('Mesociclo', 'arrastrá el borde para estirar')}
            <div className="relative h-14 shrink-0" style={{ width: (N + 1) * COL }}>
              {sched.map((s) => {
                const color = s.meso.color ?? MESO_COLORS[s.index % MESO_COLORS.length]!
                const live = drag?.id === s.meso.id ? Math.max(1, s.meso.weeks + drag.delta) : s.meso.weeks
                return (
                  <div
                    key={s.meso.id}
                    draggable
                    onDragStart={(e) => {
                      dragMeso.current = s.meso.id
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      const id = dragMeso.current
                      dragMeso.current = null
                      if (id && id !== s.meso.id) move(id, s.index)
                    }}
                    style={{ ...segStyle(s.firstWeek, live), borderTop: `3px solid ${color}` }}
                    className="absolute top-0 flex h-14 items-center gap-1 rounded-xl border border-dashed border-surface-border bg-surface-elevated/40 pl-2.5 pr-1"
                  >
                    <div className="min-w-0 flex-1 text-center">
                      <InlineText
                        value={s.meso.title}
                        onSave={(v) => saveMeso(s.meso.id, { title: v })}
                        className="block truncate text-xs font-bold uppercase text-ink-primary"
                      />
                      <p className="text-3xs text-ink-muted">
                        {live} sem{live !== s.meso.weeks ? ` (antes ${s.meso.weeks})` : ''}
                      </p>
                    </div>
                    <ActionMenuV2
                      label={`Acciones de ${s.meso.title}`}
                      items={[
                        { label: 'Agregar una semana', icon: <Plus />, onClick: () => resize(s.meso.id, s.meso.weeks + 1) },
                        { label: 'Quitar una semana', icon: <Trash2 />, disabled: s.meso.weeks < 2, onClick: () => resize(s.meso.id, s.meso.weeks - 1) },
                        { label: 'Partir…', icon: <Scissors />, onClick: () => void split(s.meso) },
                        { label: 'Unir con el siguiente', icon: <Merge />, disabled: s.index === mesos.length - 1, onClick: () => mergeNext(s.meso) },
                        { label: 'Duplicar', icon: <Copy />, onClick: () => duplicate(s.meso) },
                        { label: 'Mover a la izquierda', icon: <ArrowLeft />, disabled: s.index === 0, onClick: () => move(s.meso.id, s.index - 1) },
                        { label: 'Mover a la derecha', icon: <ArrowRight />, disabled: s.index === mesos.length - 1, onClick: () => move(s.meso.id, s.index + 1) },
                        { label: 'Cambiar color', icon: <Palette />, onClick: () => setColorFor(s.meso.id) },
                        'divider',
                        { label: 'Borrar mesociclo', icon: <Trash2 />, danger: true, onClick: () => void remove(s.meso) },
                      ] satisfies ActionMenuItem[]}
                    />
                    <span
                      role="separator"
                      aria-label={`Estirar ${s.meso.title}`}
                      onPointerDown={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setDrag({ id: s.meso.id, x0: e.clientX, delta: 0 })
                      }}
                      className="absolute -right-1.5 top-2 h-10 w-3 cursor-ew-resize rounded-full hover:bg-brand-primary/30"
                    />
                  </div>
                )
              })}
              <div className="absolute top-0" style={{ left: X0 + n * COL + 2, width: COL - 4 }}>
                <ActionMenuV2
                  label="Agregar mesociclo"
                  items={[
                    { heading: 'Agregar mesociclo' },
                    { label: 'Vacío (4 semanas)', icon: <Plus />, onClick: () => addMeso(null) },
                    ...MESO_TEMPLATES.map((t) => ({
                      label: `${t.title} · ${t.weeks} sem`,
                      icon: <span className="inline-block h-3 w-3 rounded-full" style={{ background: t.color }} />,
                      onClick: () => addMeso(t),
                    })),
                  ]}
                />
                <p className="mt-1 text-3xs text-ink-muted">+ mesociclo</p>
              </div>
            </div>
          </div>

          {colorFor ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-surface-border bg-surface-elevated/40 px-3 py-2 text-xs" style={{ marginLeft: LABEL }}>
              <span className="text-ink-secondary">Color de «{mesos.find((m) => m.id === colorFor)?.title}»:</span>
              {MESO_COLORS.map((c) => (
                <Button
                  key={c}
                  type="button"
                  size="iconSm"
                  variant="ghost"
                  aria-label={`Color ${c}`}
                  onClick={() => {
                    saveMeso(colorFor, { color: c })
                    setColorFor(null)
                  }}
                >
                  <span className="h-5 w-5 rounded-full" style={{ background: c }} />
                </Button>
              ))}
              <Button type="button" size="sm" variant="ghost" onClick={() => setColorFor(null)}>
                Listo
              </Button>
            </div>
          ) : null}

          {/* Notas meso */}
          {!macro.hidden ? (
            <div className="flex items-stretch">
              {rowLabel('Notas meso')}
              <div className="relative min-h-12 shrink-0" style={{ width: N * COL }}>
                {sched.map((s) => (
                  <div
                    key={s.meso.id}
                    style={segStyle(s.firstWeek, s.meso.weeks)}
                    className="absolute top-0 min-h-12 rounded-xl border border-surface-border px-2.5 py-1.5 text-xs text-ink-secondary"
                  >
                    <InlineText
                      single
                      multiline
                      value={s.meso.notes ?? ''}
                      onSave={(v) => saveMeso(s.meso.id, { notes: v })}
                      placeholder="+ qué se hace en este bloque"
                      className="line-clamp-3 whitespace-pre-line"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Semana */}
          <div className="flex items-start">
            {rowLabel('Semana', before || after ? 'del macrociclo · fecha' : 'fecha planificada')}
            {cols.map((w) => {
              const now = today >= w.start && today <= shiftYmd(w.start, 6)!
              const days = weekDays.get(w.start) ?? []
              const done = days.length > 0 && days.every((id) => dayLogs.get(id)?.status === 'done')
              const marks = macro.milestones.filter(
                (m) =>
                  ((m.kind === 'single' || m.kind === 'optional') && m.date && m.date >= w.start && m.date <= shiftYmd(w.start, 6)!) ||
                  (m.kind === 'recurring_weekly' && w.meso),
              )
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 text-center">
                  <p className={cn('text-xs font-bold tabular-nums', now ? 'text-brand-primary' : 'text-ink-primary')}>
                    {w.index != null ? w.index + 1 : <span className="font-normal text-ink-muted">·</span>}
                    {done ? <Check className="ml-0.5 inline h-3 w-3 text-status-ok" aria-label="completada" /> : null}
                  </p>
                  <p className={cn('text-3xs', now ? 'font-semibold text-brand-primary' : 'text-ink-muted')}>{now ? `hoy · ${dayMonth(w.start)}` : dayMonth(w.start)}</p>
                  {marks.map((m) => (
                    <p key={m.id} className={cn('truncate text-3xs font-semibold', m.kind === 'single' ? 'text-status-expired' : 'text-ink-secondary')}>
                      <Flag className="mr-0.5 inline h-2.5 w-2.5" />
                      {m.kind === 'recurring_weekly' ? `${WEEKDAYS[m.weekday ?? 6]} ${m.title}` : m.title}
                    </p>
                  ))}
                </div>
              )
            })}
          </div>

          {/* Etapa (micro) */}
          <div className="flex items-center">
            {rowLabel('Etapa', 'etiqueta libre, color del meso')}
            {cols.map((w) => {
              const color = colColor(w)
              const own = rows.get(w.start)?.label ?? ''
              const fallback = blockTypeLabel(planBlockOf(plans, w.start)?.block_type)?.toLowerCase() ?? ''
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 px-0.5">
                  <div
                    className="flex h-8 items-center justify-center rounded-lg px-1 text-center text-2xs font-bold text-white"
                    style={{ background: color, opacity: own ? 1 : w.meso ? 0.75 : fallback ? 0.6 : 0.2 }}
                  >
                    <InlineText
                      value={own || fallback}
                      placeholder="+"
                      onSave={(v) => void saveRow(w.start, { label: v })}
                      className="truncate text-white"
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Volumen */}
          <div className="flex items-end">
            {rowLabel('Volumen', muscleLabel ? `series de ${muscleLabel} / semana` : 'series / semana · tocá una vacía para fijar un objetivo')}
            {cols.map((w, i) => {
              const v = vols[i]
              const color = colColor(w)
              const h = v ? Math.max(6, (v.v / maxV) * 84) : 0
              return (
                <div key={w.start} style={{ width: COL, height: 112 }} className="flex shrink-0 flex-col items-center justify-end gap-1 px-2">
                  {targetWeek === w.start ? (
                    <input
                      autoFocus
                      type="number"
                      min={0}
                      defaultValue={rows.get(w.start)?.target_sets ?? ''}
                      placeholder="series"
                      className={cn(controlSmClassName, 'h-8 w-full text-xs')}
                      onBlur={(e) => {
                        setTargetWeek(null)
                        const val = e.target.value === '' ? null : Number(e.target.value)
                        if (val !== (rows.get(w.start)?.target_sets ?? null)) void saveRow(w.start, { target_sets: val })
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                        if (e.key === 'Escape') setTargetWeek(null)
                      }}
                    />
                  ) : v ? (
                    <>
                      <span className="rounded-full bg-surface-elevated px-1.5 py-0.5 text-3xs font-semibold tabular-nums text-ink-primary">
                        {dec(v.v)}
                        {v.planned ? '*' : ''}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={v.planned ? 'Cambiar objetivo de volumen' : `${dec(v.v)} series`}
                        disabled={!v.planned}
                        onClick={() => setTargetWeek(w.start)}
                        className="w-full rounded-t-lg rounded-b-sm p-0 disabled:opacity-100"
                        style={{
                          height: h,
                          background: v.planned
                            ? `repeating-linear-gradient(135deg, ${color}55 0 6px, transparent 6px 11px)`
                            : `linear-gradient(180deg, ${color}, ${color}bb)`,
                          boxShadow: v.planned ? `inset 0 0 0 1px ${color}` : `inset 0 1px 0 rgb(255 255 255 / 0.35)`,
                        }}
                      >
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!rowsFull || !!muscle}
                      onClick={() => setTargetWeek(w.start)}
                      className="text-3xs text-ink-muted"
                    >
                      —
                    </Button>
                  )}
                </div>
              )
            })}
          </div>

          {/* Intensidad */}
          <div className="flex items-center">
            {rowLabel('Intensidad', 'RPE planificado')}
            {(() => {
              const H = 64
              const y = (v: number) => 8 + (1 - (Math.min(10, Math.max(5, v)) - 5) / 5) * (H - 22)
              const pts = rpes.map((r, i) => (r != null ? { x: i * COL + COL / 2, y: y(r), r } : null))
              const runs: { x: number; y: number; r: number }[][] = []
              let cur: { x: number; y: number; r: number }[] = []
              for (const p of pts) {
                if (!p) {
                  if (cur.length) runs.push(cur)
                  cur = []
                } else cur.push(p)
              }
              if (cur.length) runs.push(cur)
              return (
                <div className="relative shrink-0" style={{ width: N * COL, height: H }}>
                  <svg className="absolute inset-0" width={N * COL} height={H} aria-hidden>
                    {runs.map((run, k) =>
                      run.length > 1 ? (
                        <g key={k}>
                          <path
                            d={`${smoothPath(run)} L${run[run.length - 1]!.x},${H} L${run[0]!.x},${H} Z`}
                            fill="rgb(var(--ink-primary) / 0.06)"
                          />
                          <path d={smoothPath(run)} fill="none" stroke="rgb(var(--ink-primary))" strokeWidth={2} />
                        </g>
                      ) : null,
                    )}
                  </svg>
                  {pts.map((p, i) =>
                    p ? (
                      <span
                        key={i}
                        className="absolute -translate-x-1/2 -translate-y-full rounded-full bg-surface-elevated px-1.5 text-3xs font-semibold tabular-nums text-ink-primary"
                        style={{ left: p.x, top: p.y - 2 }}
                      >
                        {dec(p.r)}
                      </span>
                    ) : null,
                  )}
                </div>
              )
            })()}
          </div>

          {/* MEV / MAV */}
          <div className="flex items-center">
            {rowLabel('MEV / MAV', muscleLabel && muscle !== 'pierna' ? `de ${muscleLabel} · tocá para cargar` : 'elegí un músculo arriba')}
            {cols.map((w) => {
              const l = landmarkOf(w.start)
              const can = !!muscle && muscle !== 'pierna'
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 px-0.5">
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    disabled={!can || !rowsFull}
                    onClick={() => setLandmarkWeek(w.start)}
                    className={cn('w-full px-1 text-2xs tabular-nums', landmarkWeek === w.start && 'ring-2 ring-brand-primary')}
                  >
                    {l && (l.mev != null || l.mav_max != null || l.mav_min != null) ? (
                      <span>
                        <b>{l.mev ?? '–'}</b> / {l.mav_max ?? l.mav_min ?? '–'}
                      </span>
                    ) : (
                      <span className="text-ink-muted">{can ? '+' : '—'}</span>
                    )}
                  </Button>
                </div>
              )
            })}
          </div>

          {editingLandmark ? (
            <LandmarkEditor
              key={`${editingLandmark}-${muscle}`}
              muscleLabel={muscleLabel ?? ''}
              value={landmarkOf(editingLandmark)}
              onClose={() => setLandmarkWeek(null)}
              onSave={async (l, wholeMeso) => {
                const w = cols.find((x) => x.start === editingLandmark)
                const targets = wholeMeso && w?.meso ? cols.filter((x) => x.meso?.id === w.meso!.id).map((x) => x.start) : [editingLandmark]
                for (const t of targets) {
                  const cur: VolumeLandmarks = { ...(rows.get(t)?.volume_landmarks ?? {}) }
                  if (l) cur[muscle as MuscleId] = l
                  else delete cur[muscle as MuscleId]
                  const base = rows.get(t) ?? { week_start: t, label: null, note: null, volume_landmarks: null, target_sets: null, target_rpe: null }
                  const err = await saveWeekRow(studentId, { ...base, volume_landmarks: cur })
                  if (err) {
                    toast.error(err)
                    break
                  }
                }
                setLandmarkWeek(null)
                await onReload()
              }}
            />
          ) : null}

          {/* 3 · Anotaciones por semana */}
          <div className="flex items-stretch">
            {rowLabel('Anotac. semana', 'dolor, RPE, sueño, viaje…')}
            {cols.map((w) => {
              const note = rows.get(w.start)?.note ?? ''
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 px-0.5">
                  <div
                    className={cn(
                      'h-20 overflow-hidden rounded-lg border px-1.5 py-1 text-3xs leading-snug',
                      note ? 'hh-pastel border-transparent bg-pastel-butter text-pastel-butter-ink' : 'border-dashed border-surface-border text-ink-muted',
                    )}
                  >
                    <InlineText single multiline value={note} placeholder="+ anotar" onSave={(v) => void saveRow(w.start, { note: v })} className="line-clamp-5 whitespace-pre-line" />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Feedback 08/12: lo que hizo el alumno, en el calendario principal (antes estaba en la pestaña «Calendario»). */}
          <div className="flex items-center">
            {rowLabel('Entrenó', 'días terminados de la semana')}
            {cols.map((w) => {
              const days = weekDays.get(w.start) ?? []
              const done = days.filter((id) => dayLogs.get(id)?.status === 'done').length
              const missed = days.filter((id) => dayLogs.get(id)?.status === 'missed').length
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 px-0.5 text-center">
                  {days.length ? (
                    <span
                      className={cn(
                        'inline-block rounded-full px-2 py-0.5 text-3xs font-semibold tabular-nums',
                        done === days.length ? 'bg-status-ok/15 text-status-ok' : done ? 'bg-surface-elevated text-ink-primary' : 'text-ink-muted',
                      )}
                      title={`${done} de ${days.length} días terminados${missed ? ` · ${missed} sin poder entrenar` : ''}`}
                    >
                      {done}/{days.length}
                      {missed ? ` · ${missed}✕` : ''}
                    </span>
                  ) : (
                    <span className="text-3xs text-ink-muted">—</span>
                  )}
                </div>
              )
            })}
          </div>

          <div className="flex items-stretch">
            {rowLabel('Molestias', 'lo que marcó el alumno')}
            {cols.map((w) => {
              const list = painsByWeek.get(w.start) ?? []
              return (
                <div key={w.start} style={{ width: COL }} className="shrink-0 px-0.5">
                  {list.length ? (
                    <div
                      className="h-12 overflow-hidden rounded-lg bg-status-expired/10 px-1.5 py-1 text-3xs leading-snug text-status-expired"
                      title={list.map((p) => `${dayMonth(p.date)}${p.approximate ? ' (día del check-in)' : ''}: ${p.note || 'sin aclaración'}`).join(' · ')}
                    >
                      <span className="line-clamp-3">{list.map((p) => p.note || 'molestia').join(' · ')}</span>
                    </div>
                  ) : (
                    <div className="h-12" />
                  )}
                </div>
              )
            })}
          </div>

          {/* Rutinas */}
          <div className="flex items-center">
            {rowLabel('Rutinas', 'ya armadas')}
            <div className="relative h-9 shrink-0" style={{ width: N * COL }}>
              {(() => {
                const segs: { from: number; to: number; r: MacroRoutine }[] = []
                cols.forEach((w, i) => {
                  const sunday = shiftYmd(w.start, 6)!
                  const r = routines.find((x) => x.status !== 'cancelada' && x.start_date && x.end_date && x.start_date <= sunday && x.end_date >= w.start)
                  if (!r) return
                  const last = segs[segs.length - 1]
                  if (last && last.r.id === r.id && last.to === i - 1) last.to = i
                  else segs.push({ from: i, to: i, r })
                })
                return segs.map((s) => (
                  <Button
                    key={`${s.r.id}-${s.from}`}
                    type="button"
                    variant="soft"
                    size="sm"
                    onClick={() => onOpenRoutine(s.r.id)}
                    style={{ left: s.from * COL + 2, width: (s.to - s.from + 1) * COL - 4 }}
                    className={cn(
                      'absolute top-0 h-9 truncate text-2xs [&>span]:min-w-0',
                      s.r.status === 'borrador' && 'hh-pastel border border-dashed bg-pastel-butter text-pastel-butter-ink',
                    )}
                  >
                    <span className="truncate">{s.r.name}</span>
                    {s.r.status === 'completada' ? <Check className="h-3 w-3 shrink-0" /> : null}
                    {s.r.status === 'borrador' ? ' (borrador)' : null}
                  </Button>
                ))
              })()}
            </div>
          </div>
        </div>
      </div>
      <p className="text-3xs text-ink-muted">
        Doble clic para renombrar el macrociclo, un mesociclo o la etiqueta de una semana. Arrastrá un mesociclo sobre otro para cambiar el orden, o su borde derecho para estirarlo:
        las semanas, notas y (si querés) las rutinas se corren solas. Volumen y RPE salen de las rutinas; en semanas sin rutina podés fijar un objetivo (*).
      </p>
    </div>
  )
}

function LandmarkEditor({
  muscleLabel,
  value,
  onSave,
  onClose,
}: {
  muscleLabel: string
  value: Landmark | null
  onSave: (l: Landmark | null, wholeMeso: boolean) => void
  onClose: () => void
}) {
  const [l, setL] = useState<Landmark>(value ?? { mev: null, mav_min: null, mav_max: null, mrv: null })
  const field = (k: keyof Landmark, label: string) => (
    <label className="grid gap-1">
      <span className="text-3xs text-ink-muted">{label}</span>
      <input
        type="number"
        min={0}
        value={l[k] ?? ''}
        onChange={(e) => setL({ ...l, [k]: e.target.value === '' ? null : Number(e.target.value) })}
        className={cn(controlSmClassName, 'h-8 w-20 text-xs')}
      />
    </label>
  )
  const empty = l.mev == null && l.mav_min == null && l.mav_max == null && l.mrv == null
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-surface-border bg-surface-elevated/40 px-3 py-2" style={{ marginLeft: LABEL }}>
      <span className="self-center text-xs font-semibold text-ink-primary">Series semanales de {muscleLabel}</span>
      {field('mev', 'MEV')}
      {field('mav_min', 'MAV desde')}
      {field('mav_max', 'MAV hasta')}
      {field('mrv', 'MRV')}
      <Button type="button" size="sm" onClick={() => onSave(empty ? null : l, false)}>
        Esta semana
      </Button>
      <Button type="button" size="sm" variant="secondary" onClick={() => onSave(empty ? null : l, true)}>
        Todo el mesociclo
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onClose}>
        Cancelar
      </Button>
    </div>
  )
}

function MilestonesEditor({ macro, onChanged }: { macro: MacroWithChildren; onChanged: () => Promise<void> }) {
  const [kind, setKind] = useState<MilestoneKind>('single')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [weekday, setWeekday] = useState(6)
  const [busy, setBusy] = useState(false)
  async function add() {
    setBusy(true)
    const err = await saveMilestone({
      macrocycle_id: macro.id,
      kind,
      title: title || (kind === 'single' ? 'Competencia' : kind === 'recurring_weekly' ? 'Partido' : 'Test 1RM'),
      date: kind === 'recurring_weekly' ? null : date || null,
      weekday: kind === 'recurring_weekly' ? weekday : null,
    })
    setBusy(false)
    if (err) {
      toast.error(err)
      return
    }
    setTitle('')
    setDate('')
    await onChanged()
  }
  return (
    <div className="space-y-2 rounded-xl border border-surface-border bg-surface-elevated/40 px-3 py-2 text-xs" style={{ marginLeft: LABEL }}>
      {macro.milestones.length ? (
        <ul className="flex flex-wrap gap-2">
          {macro.milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-1 rounded-full bg-surface-card px-2 py-0.5">
              <Flag className="h-3 w-3" />
              {m.title} ·{' '}
              {m.kind === 'recurring_weekly' ? `todos los ${WEEKDAYS[m.weekday ?? 6]}` : m.date ? dayMonth(m.date) : 'sin fecha'}
              <Button
                type="button"
                size="iconSm"
                variant="ghost"
                aria-label={`Borrar ${m.title}`}
                onClick={async () => {
                  const err = await deleteMilestone(m.id)
                  if (err) toast.error(err)
                  await onChanged()
                }}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">Sin hitos. Ej.: competencia con fecha, partido todos los sábados o test de 1RM cuando decidas.</p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as MilestoneKind)} className={cn(controlSmClassName, 'h-8 w-auto text-xs')} aria-label="Tipo de hito">
          <option value="single">Competencia (fecha fija)</option>
          <option value="recurring_weekly">Todas las semanas</option>
          <option value="optional">Opcional (ej. test 1RM)</option>
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título" className={cn(controlSmClassName, 'h-8 w-40 text-xs')} />
        {kind === 'recurring_weekly' ? (
          <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} className={cn(controlSmClassName, 'h-8 w-auto text-xs')} aria-label="Día">
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        ) : (
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={cn(controlSmClassName, 'h-8 w-auto text-xs')} aria-label="Fecha" />
        )}
        <Button type="button" size="sm" disabled={busy || (kind === 'single' && !date)} onClick={() => void add()}>
          <Plus className="h-3.5 w-3.5" /> Agregar hito
        </Button>
      </div>
    </div>
  )
}

/**
 * Alta de un macrociclo: título, color, inicio y fecha objetivo opcional; arranca con un mesociclo.
 * Feedback 12/12 (16): queda siempre a la vista en la Línea general (sin botón «Nuevo macrociclo») para
 * crear uno al lado del otro; `defaultStart` es la semana siguiente al último.
 */
export function NewMacrocycleForm({
  studentId,
  defaultStart,
  defaultColor = MACRO_COLORS[0]!,
  onCreated,
  onCancel,
}: {
  studentId: string
  defaultStart: string
  defaultColor?: string
  onCreated: (id: string) => void
  onCancel?: () => void
}) {
  const [title, setTitle] = useState('')
  const [start, setStart] = useState(defaultStart)
  const [end, setEnd] = useState('')
  const [color, setColor] = useState(defaultColor)
  const [busy, setBusy] = useState(false)
  useEffect(() => setStart(defaultStart), [defaultStart])
  useEffect(() => setColor(defaultColor), [defaultColor])
  async function create() {
    setBusy(true)
    const { id, error } = await saveMacro({ student_id: studentId, title: (title || 'Macrociclo').toUpperCase(), notes: null, color, start_date: start, end_date: end || null, hidden: false })
    if (!error && id) {
      const err = await saveMesos(id, [], [{ id: newId(), macrocycle_id: id, title: 'Mesociclo 1', notes: null, color: MESO_COLORS[0]!, weeks: 4, sort_order: 0 }])
      if (err) toast.error(err)
    }
    setBusy(false)
    if (error || !id) {
      toast.error(error ?? 'No se pudo crear')
      return
    }
    setTitle('')
    setEnd('')
    onCreated(id)
  }
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2 rounded-2xl border border-dashed border-surface-border bg-surface-card px-4 py-3" style={{ boxShadow: `inset 3px 0 0 ${color}` }}>
      <p className="basis-full text-xs font-semibold text-ink-primary">Nuevo macrociclo</p>
      <label className="grid gap-1 text-xs">
        <span className="text-3xs text-ink-muted">Título</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej.: MACROCICLO ATR · 12 SEM" className={cn(controlSmClassName, 'h-9 w-64')} />
      </label>
      <label className="grid gap-1 text-xs">
        <span className="text-3xs text-ink-muted">Inicio</span>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={cn(controlSmClassName, 'h-9')} />
      </label>
      <label className="grid gap-1 text-xs">
        <span className="text-3xs text-ink-muted">Fecha objetivo (opcional)</span>
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={cn(controlSmClassName, 'h-9')} />
      </label>
      <div className="grid gap-1 text-xs">
        <span className="text-3xs text-ink-muted">Color</span>
        <div className="flex h-9 items-center gap-1.5" role="radiogroup" aria-label="Color del macrociclo">
          {MACRO_COLORS.map((c) => (
            <Button
              key={c}
              type="button"
              variant="ghost"
              size="iconSm"
              role="radio"
              aria-checked={c === color}
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
              className={cn('h-6 w-6 rounded-full p-0', c === color && 'ring-2 ring-ink-primary ring-offset-2 ring-offset-surface-card')}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <Button type="button" disabled={busy || !start} onClick={() => void create()}>
        <Plus className="h-4 w-4" /> Crear macrociclo
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      ) : null}
      <p className="basis-full text-3xs text-ink-muted">Sin fecha objetivo queda como plan abierto (ej. hipertrofia): se le agregan semanas o mesociclos cuando quieras.</p>
    </div>
  )
}
