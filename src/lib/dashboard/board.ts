/**
 * Tablero del Inicio del entrenador: qué va en cada columna y con qué prioridad.
 * La prioridad sale siempre de una fecha real (vencimiento, día de pago, día en que apareció la tarea);
 * lo que no tiene fecha queda como «Sin fecha», nunca con una inventada.
 */
export type Priority = 'vencida' | 'muy_urgente' | 'hoy' | 'proxima' | 'sin_fecha'
export const PRIORITIES: Priority[] = ['vencida', 'muy_urgente', 'hoy', 'proxima', 'sin_fecha']
export const PRIORITY_LABEL: Record<Priority, string> = {
  vencida: 'Vencida',
  muy_urgente: 'Muy urgente',
  hoy: 'Para hoy',
  proxima: 'Próxima',
  sin_fecha: 'Sin fecha',
}

export type BoardKind = 'aviso' | 'progreso' | 'cobro' | 'rutina' | 'tarea' | 'inactivo'
export const KIND_LABEL: Record<BoardKind, string> = {
  aviso: 'Aviso',
  progreso: 'Progreso',
  cobro: 'Cobro',
  rutina: 'Rutina',
  tarea: 'Tarea mía',
  inactivo: 'Inactivo',
}

/** `progreso`: solo tareas propias que el entrenador empezó. `sin_fecha`: también las propias con fecha más allá de la semana. */
export type BoardColumn = 'hoy' | 'semana' | 'progreso' | 'sin_fecha'
/** Los accesos de «Hoy de un vistazo»: cada uno filtra el tablero. */
export type Glance = 'hoy' | 'responder' | 'sin_rutina' | 'sin_datos' | 'mias'

export interface BoardItem {
  id: string
  kind: BoardKind
  /** YYYY-MM-DD real de la tarjeta, si tiene. */
  date: string | null
  priority: Priority
  column: BoardColumn
  glances: Glance[]
  /** Solo se ve al filtrar por ese acceso (en el tablero ya hay una tarjeta que lo resume, o se marcó como vista). */
  onlyIn?: Glance
}

export function priorityOf(date: string | null, today: string, urgent = false): Priority {
  if (date && date < today) return 'vencida'
  if (urgent) return 'muy_urgente'
  if (!date) return 'sin_fecha'
  return date === today ? 'hoy' : 'proxima'
}

export function columnOf(p: Priority): BoardColumn {
  return p === 'proxima' ? 'semana' : p === 'sin_fecha' ? 'sin_fecha' : 'hoy'
}

/** Columna de una tarea propia: manda el estado y, si no la empezó, la fecha. */
export function ownTaskColumn(t: { due_on: string | null; started_at: string | null }, today: string, weekAhead: string): BoardColumn {
  if (t.started_at) return 'progreso'
  if (!t.due_on || t.due_on > weekAhead) return 'sin_fecha'
  return t.due_on <= today ? 'hoy' : 'semana'
}

/** Completa prioridad, columna y accesos a partir de la fecha. `column` se puede fijar para lo que no tiene fecha. */
export function place(
  base: { id: string; kind: BoardKind; date?: string | null; urgent?: boolean; column?: BoardColumn; glances?: Glance[]; onlyIn?: Glance },
  today: string,
): BoardItem {
  const date = base.date ?? null
  const priority = priorityOf(date, today, base.urgent)
  const column = base.column ?? columnOf(priority)
  const glances = [...(base.glances ?? [])]
  // Empezada pero para hoy (o vencida): sigue contando en «Para hoy».
  if ((column === 'hoy' || (column === 'progreso' && columnOf(priority) === 'hoy')) && !base.onlyIn) glances.push('hoy')
  return { id: base.id, kind: base.kind, date, priority, column, glances, onlyIn: base.onlyIn }
}

export interface BoardFilter {
  glance: Glance | null
  kind: BoardKind | null
  priority: Priority | null
}

export function filterBoard<T extends BoardItem>(items: T[], f: BoardFilter): T[] {
  return items.filter(
    (i) => (f.glance ? i.glances.includes(f.glance) : !i.onlyIn) && (!f.kind || i.kind === f.kind) && (!f.priority || i.priority === f.priority),
  )
}

/** Lo más urgente arriba y, a igual prioridad, lo de fecha más vieja. */
export function sortBoard<T extends BoardItem>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || (a.date ?? '9999').localeCompare(b.date ?? '9999'),
  )
}

export function glanceCounts(items: BoardItem[]): Record<Glance, number> {
  const out: Record<Glance, number> = { hoy: 0, responder: 0, sin_rutina: 0, sin_datos: 0, mias: 0 }
  for (const i of items) for (const g of i.glances) out[g]++
  return out
}
