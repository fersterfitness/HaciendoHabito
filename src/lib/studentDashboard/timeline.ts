import { muscleLabel } from '@/lib/routine/dailyCheckin'
import type { StudentRmRecord } from '@/types/database'
import type { DailyMetric } from './metrics'

/** Línea de tiempo del alumno: una sola lista por fecha, con filtro por tipo. */

export type TimelineKind = 'entreno' | 'bienestar' | 'mensaje' | 'fuerza' | 'cuerpo' | 'nota'

export const TIMELINE_LABEL: Record<TimelineKind, string> = {
  entreno: 'Entreno',
  bienestar: 'Bienestar',
  mensaje: 'Mensaje',
  fuerza: 'Fuerza',
  cuerpo: 'Peso y medidas',
  nota: 'Nota',
}

export interface TimelineEvent {
  date: string
  kind: TimelineKind
  title: string
  detail: string
}

export interface TimelineSources {
  days: DailyMetric[]
  dayName: (routineDayId: string) => string | null
  urgent: { kind: string; message: string; created_at: string }[]
  rm: StudentRmRecord[]
  weights?: { date: string; kg: number; source: string }[]
  notes?: { content: string; created_at: string; is_done?: boolean }[]
  tasks?: { text: string; created_at: string; done_at: string | null }[]
}

const fmt = (n: number) => String(n).replace('.', ',')

export function buildTimeline(s: TimelineSources): TimelineEvent[] {
  const out: TimelineEvent[] = []
  for (const d of s.days) {
    const day = s.dayName(d.routineDayId)
    if (d.status === 'done') {
      out.push({
        date: d.date,
        kind: 'entreno',
        title: `${day ?? 'Día'} terminado`,
        detail: [d.effort != null ? `esfuerzo ${d.effort}/10` : '', d.durationMin != null ? `${d.durationMin} min` : ''].filter(Boolean).join(' · '),
      })
    } else if (d.status === 'missed') {
      out.push({ date: d.date, kind: 'entreno', title: `${day ?? 'Día'} sin entrenar`, detail: d.missedReason || 'Sin motivo' })
    }
    const parts = [
      d.stress != null ? `estrés ${d.stress}` : '',
      d.soreness != null ? `molestias ${d.soreness}` : '',
      d.sleep != null ? `sueño ${d.sleep}` : '',
      d.painAreas.length ? `dolor: ${d.painAreas.map(muscleLabel).join(', ')}` : '',
    ].filter(Boolean)
    if (parts.length || d.checkinNote) out.push({ date: d.date, kind: 'bienestar', title: 'Chequeo', detail: [parts.join(', '), d.checkinNote].filter(Boolean).join(' · ') })
  }
  for (const m of s.urgent) {
    out.push({ date: m.created_at.slice(0, 10), kind: 'mensaje', title: m.kind === 'urgent' ? 'Mensaje urgente' : m.kind === 'pain' ? 'Aviso de dolor' : 'Aviso', detail: m.message })
  }
  for (const r of s.rm) {
    out.push({
      date: r.tested_at.slice(0, 10),
      kind: 'fuerza',
      title: r.source === 'test' ? 'Test de RM' : 'RM estimado cargado',
      detail: `${r.exercise?.name ?? 'Ejercicio'}: ${fmt(r.rm_kg)} kg`,
    })
  }
  for (const w of s.weights ?? []) out.push({ date: w.date, kind: 'cuerpo', title: w.source === 'medición' ? 'Medición' : 'Peso', detail: `${fmt(w.kg)} kg` })
  for (const n of s.notes ?? []) out.push({ date: n.created_at.slice(0, 10), kind: 'nota', title: n.is_done ? 'Nota (hecha)' : 'Nota', detail: n.content })
  for (const t of s.tasks ?? []) out.push({ date: t.created_at.slice(0, 10), kind: 'nota', title: t.done_at ? 'Tarea hecha' : 'Tarea', detail: t.text })
  return out.sort((a, b) => b.date.localeCompare(a.date))
}
