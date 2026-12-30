import type { UrgentMessage } from '@/lib/routine/studentTrainingLog'
import type { WeekAlert } from '@/lib/routine/trainingWeek'

/** Grupos del panel de avisos, en el orden en que conviene atenderlos. */
export const NOTICE_GROUPS = ['urgente', 'dolor', 'rutina', 'ultima', 'semana'] as const
export type NoticeGroup = (typeof NOTICE_GROUPS)[number]
export const NOTICE_LABEL: Record<NoticeGroup, string> = {
  urgente: 'Consulta urgente',
  dolor: 'Dolor puntual',
  rutina: 'Rutina terminada',
  ultima: 'Última semana',
  semana: 'Semana terminada',
}

const MESSAGE_GROUP: Record<UrgentMessage['kind'], NoticeGroup> = { urgent: 'urgente', pain: 'dolor', routine_done: 'rutina', last_week: 'ultima', week_done: 'semana' }
const ALERT_GROUP: Partial<Record<WeekAlert['kind'], NoticeGroup>> = { month_done: 'rutina', last_week: 'ultima', week_done: 'semana' }

export interface Notice {
  id: string
  group: NoticeGroup
  studentId: string
  studentName: string
  phone: string | null
  avatar: string | null
  routineId: string | null
  text: string
  /** ISO en que lo mandó el alumno. Los que calcula la app no tienen fecha. */
  at: string | null
  /** Mensaje sugerido (solo los que calcula la app). */
  whatsapp: string | null
  /** Qué hay que marcar como visto: el mensaje del alumno, el aviso calculado o los dos. */
  messageIds: string[]
  alertKeys: string[]
}

/**
 * Junta lo que mandó el alumno desde su link con lo que calcula la app por lo que registró. Si los dos dicen
 * lo mismo del mismo alumno, sale una sola vez.
 */
export function buildNotices(messages: UrgentMessage[], alerts: WeekAlert[], avatarOf: (studentId: string) => string | null = () => null): Notice[] {
  const out: Notice[] = messages.map((m) => ({
    id: `m:${m.id}`,
    group: MESSAGE_GROUP[m.kind],
    studentId: m.student_id,
    studentName: m.student_name,
    phone: m.student_phone,
    avatar: avatarOf(m.student_id),
    routineId: m.routine_id,
    text: m.message,
    at: m.created_at,
    whatsapp: null,
    messageIds: [m.id],
    alertKeys: [],
  }))
  for (const a of alerts) {
    const group = ALERT_GROUP[a.kind]
    if (!group) continue
    const same = out.find((n) => n.group === group && n.studentId === a.studentId)
    if (same) {
      same.alertKeys.push(a.key)
      same.routineId ??= a.routineId
      same.whatsapp ??= a.whatsapp
      continue
    }
    out.push({
      id: `a:${a.key}`,
      group,
      studentId: a.studentId,
      studentName: a.studentName,
      phone: a.studentPhone,
      avatar: a.studentAvatar,
      routineId: a.routineId,
      text: a.detail,
      at: null,
      whatsapp: a.whatsapp,
      messageIds: [],
      alertKeys: [a.key],
    })
  }
  return out
}

/** Por tipo y, adentro, del más viejo al más nuevo (los que no tienen fecha, al final). */
export function groupNotices(notices: Notice[]): { group: NoticeGroup; items: Notice[] }[] {
  return NOTICE_GROUPS.map((group) => ({
    group,
    items: notices.filter((n) => n.group === group).sort((a, b) => (a.at ?? '9999').localeCompare(b.at ?? '9999')),
  })).filter((g) => g.items.length > 0)
}
