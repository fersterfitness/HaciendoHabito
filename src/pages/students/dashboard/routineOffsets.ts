import type { RoutineSpan } from '@/lib/studentDashboard/metrics'

/**
 * Rutinas para elegir en el selector, de la más nueva a la más vieja, con el desplazamiento que entiende
 * `periodWindow('routine')`: 0 es la activa (o la última si no hay), -1 la anterior.
 */
export function routineOffsets(spans: RoutineSpan[], activeId: string | null): { id: string; name: string; offset: number }[] {
  const ordered = spans.filter((r) => r.start).sort((a, b) => a.start!.localeCompare(b.start!))
  const found = activeId ? ordered.findIndex((r) => r.id === activeId) : -1
  const base = found < 0 ? ordered.length - 1 : found
  return ordered.map((r, i) => ({ id: r.id, name: r.name, offset: i - base })).reverse()
}
