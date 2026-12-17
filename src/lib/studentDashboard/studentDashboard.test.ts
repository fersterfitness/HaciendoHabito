import { describe, expect, it } from 'vitest'
import {
  cyclePhase,
  DEFAULT_READINESS_WEIGHTS,
  kpis,
  painZones,
  periodWindow,
  readinessIndex,
  series,
  toDailyMetrics,
  type RawDayLog,
  type RoutineSpan,
} from './metrics'
import { trafficLight } from './trafficLight'
import { epley, estimatedRmByExercise, sustainedDeviation } from './strength'

const log = (over: Partial<RawDayLog> & { routine_day_id: string }): RawDayLog => ({
  routine_id: 'r1',
  status: 'done',
  status_date: null,
  checkin_at: null,
  effort: null,
  sleep: null,
  energy: null,
  stress: null,
  soreness: null,
  ...over,
})

describe('toDailyMetrics', () => {
  it('usa la fecha real y la semana de la rutina, y descarta lo que no tiene fecha', () => {
    const m = toDailyMetrics(
      [log({ routine_day_id: 'd2', status_date: '2026-12-10' }), log({ routine_day_id: 'd1', checkin_at: '2026-12-08T10:00:00Z' }), log({ routine_day_id: 'd3' })],
      new Map([['d1', 1], ['d2', 2]]),
    )
    expect(m.map((x) => [x.date, x.week])).toEqual([['2026-12-08', 1], ['2026-12-10', 2]])
  })
  it('toma la duración solo de los días terminados', () => {
    const m = toDailyMetrics(
      [
        log({ routine_day_id: 'a', status_date: '2026-12-10', duration_min: 55 }),
        log({ routine_day_id: 'b', status_date: '2026-12-11', status: null, duration_min: 40 }),
      ],
      new Map(),
    )
    expect(m.map((x) => x.durationMin)).toEqual([55, null])
  })
})

describe('kpis', () => {
  it('ignora huecos y lee la variación a favor del alumno', () => {
    const cur = toDailyMetrics([log({ routine_day_id: 'a', status_date: '2026-12-10', stress: 4 }), log({ routine_day_id: 'b', status_date: '2026-12-11', stress: null })], new Map())
    const prev = toDailyMetrics([log({ routine_day_id: 'c', status_date: '2026-12-03', stress: 3 })], new Map())
    const [k] = kpis(['stress'], cur, prev)
    expect(k).toMatchObject({ value: 4, delta: 1, tone: 'worse' })
  })
})

describe('periodWindow', () => {
  const routines: RoutineSpan[] = [
    {
      id: 'r1',
      name: 'Rutina 6',
      start: '2026-12-07',
      end: '2026-12-27',
      status: 'activa',
      weeks: [
        { index: 1, name: 'S1', start: '2026-12-07', end: '2026-12-13', phase: null, dayIds: [] },
        { index: 2, name: 'S2', start: '2026-12-14', end: '2026-12-20', phase: null, dayIds: [] },
      ],
    },
  ]
  it('semana de la rutina si hoy cae en una, y la anterior con offset -1', () => {
    expect(periodWindow('week', '2026-12-16', 0, routines, 'r1')).toMatchObject({ from: '2026-12-14', basis: 'Semana de la rutina', week: 2 })
    expect(periodWindow('week', '2026-12-16', -1, routines, 'r1')).toMatchObject({ from: '2026-12-07', week: 1 })
  })
  it('semana calendario cuando no hay rutina activa', () => {
    expect(periodWindow('week', '2026-12-16', 0, routines, null)).toMatchObject({ from: '2026-12-14', to: '2026-12-20', basis: 'Semana calendario' })
  })
  it('series por día con huecos en null', () => {
    const w = periodWindow('week', '2026-12-16', 0, routines, null)
    const days = toDailyMetrics([log({ routine_day_id: 'a', status_date: '2026-12-15', effort: 7 })], new Map())
    const s = series(days, w, 'week', ['effort'])
    expect(s).toHaveLength(7)
    expect(s.map((x) => x.values.effort)).toEqual([null, 7, null, null, null, null, null])
  })
})

describe('readinessIndex', () => {
  it('promedia positivas y negativas invertidas, de 0 a 100', () => {
    expect(readinessIndex({ sleep: 5, energy: 5, recovery: 5, stress: 1, soreness: 1 }, DEFAULT_READINESS_WEIGHTS)).toBe(100)
    expect(readinessIndex({ sleep: 1, energy: null, recovery: null, stress: 5, soreness: null }, DEFAULT_READINESS_WEIGHTS)).toBe(0)
    expect(readinessIndex({ sleep: null, energy: null, recovery: null, stress: null, soreness: null }, DEFAULT_READINESS_WEIGHTS)).toBeNull()
  })
})

describe('painZones', () => {
  it('cuenta la racha de registros seguidos con la misma zona', () => {
    const days = toDailyMetrics(
      [
        log({ routine_day_id: 'a', status_date: '2026-12-01', pain_areas: ['lumbar'] }),
        log({ routine_day_id: 'b', status_date: '2026-12-03', pain_areas: [] }),
        log({ routine_day_id: 'c', status_date: '2026-12-05', pain_areas: ['lumbar'], soreness: 3 }),
        log({ routine_day_id: 'd', status_date: '2026-12-08', pain_areas: ['lumbar'], soreness: 4 }),
        log({ routine_day_id: 'e', status_date: '2026-12-10', pain_areas: ['lumbar', 'hombro'] }),
      ],
      new Map(),
    )
    const [lumbar, hombro] = painZones(days)
    expect(lumbar).toMatchObject({ area: 'lumbar', days: 4, currentStreak: 3, first: '2026-12-01', last: '2026-12-10', avgSoreness: 3.5 })
    expect(hombro).toMatchObject({ currentStreak: 1 })
  })
})

describe('cyclePhase', () => {
  const cycles = [{ cycle_start_date: '2026-12-01', cycle_length: 28 }]
  it('estima la fase por día del ciclo', () => {
    expect(cyclePhase('2026-12-03', cycles)).toEqual({ phase: 'menstrual', day: 3 })
    expect(cyclePhase('2026-12-08', cycles)?.phase).toBe('folicular')
    expect(cyclePhase('2026-12-14', cycles)?.phase).toBe('ovulacion')
    expect(cyclePhase('2026-12-21', cycles)?.phase).toBe('lutea')
    expect(cyclePhase('2026-11-30', cycles)).toBeNull()
  })
})

describe('trafficLight', () => {
  const base = { today: '2026-12-16', hasActiveRoutine: true, activeStart: '2026-12-01', lastWeek: null, pendingPayments: 0 }
  it('verde sin alertas', () => {
    const days = toDailyMetrics([log({ routine_day_id: 'a', status_date: '2026-12-15', stress: 2 })], new Map())
    expect(trafficLight({ ...base, days })).toMatchObject({ light: 'green', summary: 'Al día, sin alertas' })
  })
  it('amarillo a los 3 días sin cargar y rojo a los 5', () => {
    const days = toDailyMetrics([log({ routine_day_id: 'a', status_date: '2026-12-13' })], new Map())
    expect(trafficLight({ ...base, days }).light).toBe('yellow')
    expect(trafficLight({ ...base, days, today: '2026-12-18' }).light).toBe('red')
  })
  it('molestias subiendo y pago pendiente: rojo, con las dos razones', () => {
    const days = toDailyMetrics(
      [1, 2, 3].map((s, i) => log({ routine_day_id: `d${i}`, status_date: `2026-12-1${3 + i}`, soreness: s })),
      new Map(),
    )
    const r = trafficLight({ ...base, days, pendingPayments: 1 })
    expect(r.light).toBe('red')
    expect(r.reasons.map((x) => x.text)).toEqual(['Molestias subiendo 3 registros seguidos', 'Pago pendiente'])
  })
  it('cumplimiento bajo de la última semana', () => {
    const days = toDailyMetrics([log({ routine_day_id: 'a', status_date: '2026-12-15' })], new Map())
    expect(trafficLight({ ...base, days, lastWeek: { planned: 3, done: 1, label: 'S1' } }).reasons[0]?.text).toBe('Cumplimiento del 33 % en S1')
  })
  it('gris sin rutina activa', () => {
    expect(trafficLight({ ...base, hasActiveRoutine: false, days: [] }).light).toBe('gray')
  })
})

describe('RM estimado', () => {
  it('Epley y la mejor serie por semana', () => {
    expect(epley(100, 5)).toBe(116.7)
    expect(epley(100, 1)).toBe(100)
    const map = estimatedRmByExercise([
      { exerciseId: 'sq', exerciseName: 'Sentadilla', weightKg: 100, reps: 5, completed: true, date: '2026-12-01', week: 1, routineId: 'r1' },
      { exerciseId: 'sq', exerciseName: 'Sentadilla', weightKg: 105, reps: 5, completed: true, date: '2026-12-03', week: 1, routineId: 'r1' },
      { exerciseId: 'sq', exerciseName: 'Sentadilla', weightKg: 80, reps: 20, completed: true, date: '2026-12-08', week: 2, routineId: 'r1' },
      { exerciseId: 'sq', exerciseName: 'Sentadilla', weightKg: 110, reps: 3, completed: false, date: '2026-12-08', week: 2, routineId: 'r1' },
    ])
    expect(map.get('sq')!.points.map((x) => x.estimated)).toEqual([122.5])
  })
  it('avisa solo con desvío sostenido', () => {
    const pts = (xs: number[]) => xs.map((estimated, i) => ({ key: String(i), date: `2026-12-0${i + 1}`, estimated }))
    expect(sustainedDeviation(pts([100, 110]), 100)).toBeNull()
    expect(sustainedDeviation(pts([106, 107]), 100)).toBe('up')
    expect(sustainedDeviation(pts([90, 94]), 100)).toBe('down')
  })
})
