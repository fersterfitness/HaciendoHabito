import { useEffect, useMemo, useState } from 'react'
import { CalendarRange } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { controlSmClassName } from '@/lib/formControlClasses'
import { cn } from '@/lib/utils'
import { shiftYmd } from '@/lib/macrocycle/macrocycle'
import { loadStructure, mondayOfYmd, schedule, type MacroWithChildren } from '@/lib/macrocycle/structure'

type Span = { id: string; start_date: string | null; end_date: string | null; status: string }
type Slot = { key: string; macro: MacroWithChildren; mesoTitle: string; firstFree: string | null; freeWeeks: number; start: string; end: string; weekOffset: number }

/**
 * Feedback 08/12: al crear la rutina, enlazarla a un macrociclo ya armado. Se elige «Macrociclo › Mesociclo»
 * y la fecha de inicio (y la duración) se ponen en la primera semana libre de ese mesociclo, así la rutina
 * cae en su lugar del camino. Abajo muestra en qué parte del macrociclo queda la fecha elegida.
 */
export function MacroLinkPicker({
  studentId,
  startDate,
  excludeRoutineId,
  onPick,
}: {
  studentId: string
  startDate: string
  excludeRoutineId?: string
  onPick: (startDate: string, weeks: number) => void
}) {
  const [macros, setMacros] = useState<MacroWithChildren[]>([])
  const [routines, setRoutines] = useState<Span[]>([])

  useEffect(() => {
    let alive = true
    void loadStructure(studentId)
      .then((s) => {
        if (alive) setMacros(s.macros)
      })
      .catch(() => undefined)
    void supabase
      .from('routines')
      .select('id, start_date, end_date, status')
      .eq('student_id', studentId)
      .then(({ data }) => {
        if (alive) setRoutines(((data ?? []) as Span[]).filter((r) => r.id !== excludeRoutineId && r.status !== 'cancelada'))
      })
    return () => {
      alive = false
    }
  }, [studentId, excludeRoutineId])

  const slots = useMemo<Slot[]>(() => {
    const taken = (monday: string) => {
      const sunday = shiftYmd(monday, 6)!
      return routines.some((r) => r.start_date && r.end_date && r.start_date <= sunday && r.end_date >= monday)
    }
    return macros.flatMap((macro) =>
      schedule(macro, macro.mesos).map((s) => {
        let firstFree: string | null = null
        let freeWeeks = 0
        for (let k = 0; k < s.meso.weeks; k++) {
          const monday = shiftYmd(s.start, k * 7)!
          if (!firstFree && !taken(monday)) firstFree = monday
          if (firstFree && monday >= firstFree) freeWeeks++
        }
        return { key: s.meso.id, macro, mesoTitle: s.meso.title, firstFree, freeWeeks, start: s.start, end: s.end, weekOffset: s.firstWeek }
      }),
    )
  }, [macros, routines])

  const where = useMemo(() => {
    if (!startDate) return null
    const monday = mondayOfYmd(startDate)
    const s = slots.find((x) => monday >= x.start && monday <= x.end)
    if (!s) return null
    const week = s.weekOffset + Math.round((Date.parse(monday) - Date.parse(s.start)) / (7 * 86400000)) + 1
    return `${s.macro.title} › ${s.mesoTitle} · semana ${week} del macrociclo`
  }, [slots, startDate])

  if (!macros.length) return null
  const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

  return (
    <div className="space-y-1.5 rounded-xl border border-surface-border/90 bg-surface-elevated/50 px-3 py-2.5">
      <label className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
        <CalendarRange className="h-3.5 w-3.5 text-brand-primary" />
        <span className="font-semibold text-ink-primary">Enlazar a un macrociclo</span>
        <select
          className={cn(controlSmClassName, 'h-8 min-w-0 flex-1 cursor-pointer text-xs')}
          value=""
          onChange={(e) => {
            const s = slots.find((x) => x.key === e.target.value)
            if (s?.firstFree) onPick(s.firstFree, Math.max(1, s.freeWeeks))
          }}
        >
          <option value="">Elegí el mesociclo…</option>
          {slots.map((s) => (
            <option key={s.key} value={s.key} disabled={!s.firstFree}>
              {s.macro.title} › {s.mesoTitle} ({fmt(s.start)}–{fmt(s.end)}){s.firstFree ? (s.firstFree !== s.start ? ` · libre desde ${fmt(s.firstFree)}` : '') : ' · ya tiene rutina'}
            </option>
          ))}
        </select>
      </label>
      <p className="text-3xs text-ink-muted">
        {where ? (
          <>
            Con esta fecha queda en <strong className="text-ink-secondary">{where}</strong>.
          </>
        ) : (
          'Con esta fecha queda fuera de los macrociclos armados. Elegí un mesociclo para ubicarla en el camino.'
        )}
      </p>
    </div>
  )
}
