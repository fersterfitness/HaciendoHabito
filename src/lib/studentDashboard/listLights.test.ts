import { describe, expect, it } from 'vitest'
import { computeListLights, type ListLightsInput } from './listLights'
import { DEFAULT_THRESHOLDS } from './trafficLight'
import type { RawDayLog } from './metrics'

const log = (day: string, date: string, over: Partial<RawDayLog> = {}): RawDayLog => ({
  routine_day_id: day,
  routine_id: 'r1',
  status: 'done',
  status_date: date,
  checkin_at: null,
  effort: 8,
  sleep: 4,
  energy: 4,
  stress: 2,
  soreness: 1,
  ...over,
})

const base: ListLightsInput = {
  studentIds: ['a', 'b', 'c'],
  routines: [{ id: 'r1', student_id: 'a', start_date: '2026-12-01' }],
  blocks: [
    { id: 'b1', routine_id: 'r1', sort_order: 0, start_date: '2026-12-01', end_date: '2026-12-07' },
    { id: 'b2', routine_id: 'r1', sort_order: 1, start_date: '2026-12-08', end_date: '2026-12-14' },
  ],
  days: [
    { id: 'd1', block_id: 'b1' },
    { id: 'd2', block_id: 'b1' },
    { id: 'd3', block_id: 'b1' },
    { id: 'd4', block_id: 'b2' },
    { id: 'd5', block_id: 'b2' },
    { id: 'd6', block_id: 'b2' },
  ],
  logs: [log('d1', '2026-12-01'), log('d2', '2026-12-03'), log('d3', '2026-12-05'), log('d4', '2026-12-08'), log('d5', '2026-12-10'), log('d6', '2026-12-12')],
  pending: new Map(),
  today: '2026-12-13',
}

describe('computeListLights', () => {
  it('verde al día, gris sin rutina activa', () => {
    const m = computeListLights(base, DEFAULT_THRESHOLDS)
    expect(m.get('a')!.light).toBe('green')
    expect(m.get('b')!.light).toBe('gray')
  })
  it('da la semana en curso y los días sin cargar', () => {
    const m = computeListLights(base, DEFAULT_THRESHOLDS)
    expect(m.get('a')).toMatchObject({ week: { index: 2, total: 2 }, idleDays: 1, lastWeek: { planned: 3, done: 3 } })
    expect(m.get('b')).toMatchObject({ week: null, idleDays: null, lastWeek: null })
    // Terminada la rutina ya no hay semana en curso.
    expect(computeListLights({ ...base, today: '2026-12-15' }, DEFAULT_THRESHOLDS).get('a')!.week).toBeNull()
  })
  it('usa la última semana terminada para el cumplimiento y suma el pago pendiente', () => {
    const logs = base.logs.filter((l) => !['d4', 'd5', 'd6'].includes(l.routine_day_id))
    // 2 de 3 en S2 (67 %) no baja del 66 %: solo el pago, amarillo.
    const ok = computeListLights({ ...base, today: '2026-12-15', logs: logs.concat(log('d4', '2026-12-08'), log('d6', '2026-12-14')), pending: new Map([['a', 1]]) }, DEFAULT_THRESHOLDS)
    expect(ok.get('a')!.reasons.map((r) => r.text)).toEqual(['Pago pendiente'])
    expect(ok.get('a')!.light).toBe('yellow')
    // 1 de 3 (33 %) más el pago: dos amarillos, rojo.
    const low = computeListLights({ ...base, today: '2026-12-15', logs: logs.concat(log('d6', '2026-12-14')), pending: new Map([['a', 1]]) }, DEFAULT_THRESHOLDS)
    expect(low.get('a')!.reasons.map((r) => r.text)).toEqual(['Cumplimiento del 33 % en S2', 'Pago pendiente'])
    expect(low.get('a')!.light).toBe('red')
  })
  it('días sin cargar pasan a rojo', () => {
    const m = computeListLights({ ...base, today: '2026-12-18' }, DEFAULT_THRESHOLDS)
    expect(m.get('a')!.light).toBe('red')
  })
})
