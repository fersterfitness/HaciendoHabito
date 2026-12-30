import { describe, expect, it } from 'vitest'
import type { UrgentMessage } from '@/lib/routine/studentTrainingLog'
import type { WeekAlert } from '@/lib/routine/trainingWeek'
import { buildNotices, groupNotices } from './notices'

const msg = (id: string, kind: UrgentMessage['kind'], student: string, at: string): UrgentMessage => ({
  id,
  kind,
  routine_id: null,
  student_id: student,
  student_name: student,
  student_phone: null,
  message: 'hola',
  created_at: at,
})
const alert = (key: string, kind: WeekAlert['kind'], student: string): WeekAlert => ({
  key,
  kind,
  routineId: `r-${student}`,
  studentId: student,
  studentName: student,
  studentPhone: null,
  studentAvatar: null,
  title: '',
  detail: 'cerró todo',
  whatsapp: 'Hola',
})

describe('avisos de alumnos', () => {
  it('el mismo aviso por los dos caminos sale una vez y se marca en los dos', () => {
    const list = buildNotices([msg('1', 'week_done', 'ana', '2026-12-28T10:00:00Z')], [alert('k', 'week_done', 'ana'), alert('k2', 'week_done', 'beto')])
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ studentId: 'ana', messageIds: ['1'], alertKeys: ['k'], routineId: 'r-ana' })
    expect(list[1]).toMatchObject({ studentId: 'beto', messageIds: [], at: null })
  })

  it('los inactivos van al tablero, no a los avisos', () => {
    expect(buildNotices([], [alert('k', 'inactive', 'ana'), alert('k2', 'no_record', 'ana')])).toEqual([])
  })

  it('agrupa por tipo y ordena del más viejo al más nuevo', () => {
    const g = groupNotices(
      buildNotices(
        [msg('1', 'week_done', 'ana', '2026-12-29T10:00:00Z'), msg('2', 'week_done', 'beto', '2026-12-27T10:00:00Z'), msg('3', 'urgent', 'caro', '2026-12-30T10:00:00Z')],
        [alert('k', 'week_done', 'dani')],
      ),
    )
    expect(g.map((x) => x.group)).toEqual(['urgente', 'semana'])
    expect(g[1]!.items.map((n) => n.studentId)).toEqual(['beto', 'ana', 'dani'])
  })
})
