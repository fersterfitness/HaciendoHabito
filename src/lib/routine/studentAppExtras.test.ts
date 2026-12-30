import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/supabasePublic', () => ({ supabasePublic: {} }))

import { businessDaysBetween, checkinAverages, cycleDay, cyclePhase, liftGainPct, liftProgress, paymentNotice, scaleTrends, weeklyProgress } from '@/lib/routine/studentAppExtras'
import { EMPTY_DAY_LOG } from '@/lib/routine/studentTrainingLog'
import type { SharedRoutineBlock, SharedRoutineExercise } from '@/lib/routine/sharedRoutine'

const ex = (id: string, name: string) => ({ id, name }) as SharedRoutineExercise
const block = (i: number, exercises: SharedRoutineExercise[]): SharedRoutineBlock => ({
  id: `b${i}`,
  name: `Semana ${i}`,
  start_date: null,
  end_date: null,
  days: [
    { id: `b${i}d1`, day_name: 'Día 1', muscle_focus: null, warmup_notes: null, exercises },
    { id: `b${i}d2`, day_name: 'Día 2', muscle_focus: null, warmup_notes: null, exercises: [] },
  ],
})

describe('paymentNotice', () => {
  const pay = (from: number | null, to: number | null, paid = false) => ({ day_from: from, day_to: to, paid_this_month: paid })
  it('avisa dentro de la ventana de pago', () => {
    expect(paymentNotice(pay(10, 10), '2026-11-10')?.title).toBe('Hoy es tu fecha de pago')
    expect(paymentNotice(pay(5, 10), '2026-11-07')?.level).toBe('due')
  })
  it('no avisa antes, ni si ya hay un cobro del mes, ni sin ventana cargada', () => {
    expect(paymentNotice(pay(10, 10), '2026-11-09')).toBeNull()
    expect(paymentNotice(pay(10, 10, true), '2026-11-10')).toBeNull()
    expect(paymentNotice(pay(null, null), '2026-11-10')).toBeNull()
  })
  it('recién insiste pasados más de 5 días hábiles', () => {
    // Vence el martes 10: 5 días hábiles después es el martes 17; el aviso fuerte sale el miércoles 18.
    expect(paymentNotice(pay(10, 10), '2026-11-17')).toBeNull()
    expect(paymentNotice(pay(10, 10), '2026-11-18')?.level).toBe('late')
  })
  it('un día 31 en un mes de 30 cae el último día', () => {
    expect(paymentNotice(pay(31, 31), '2026-11-30')?.level).toBe('due')
  })
})

describe('paymentNotice con el plan cargado', () => {
  const plan = (day: number | null, last: string | null, due: string | null = null) => ({
    day_from: day, day_to: day, paid_this_month: false, plan_loaded: true, last_paid_on: last, due_on: due,
  })
  const title = (p: ReturnType<typeof plan>, today: string) => paymentNotice(p, today)?.title ?? null
  it('avisa desde 5 días antes, el día anterior y el mismo día', () => {
    const p = plan(10, '2026-10-10')
    expect(title(p, '2026-11-04')).toBeNull()
    expect(title(p, '2026-11-05')).toBe('En 5 días es tu fecha de pago')
    expect(title(p, '2026-11-09')).toBe('Mañana es tu fecha de pago')
    expect(title(p, '2026-11-10')).toBe('Hoy es tu fecha de pago')
    expect(title(p, '2026-11-11')).toBeNull()
    expect(paymentNotice(p, '2026-11-18')?.level).toBe('late')
  })
  it('un pago del mes, o hasta 5 días adelantado, corta los avisos de esa fecha', () => {
    expect(title(plan(10, '2026-11-02'), '2026-11-08')).toBeNull()
    expect(title(plan(3, '2026-12-30'), '2027-01-02')).toBeNull()
    expect(title(plan(3, '2026-12-03'), '2026-12-29')).toBe('En 5 días es tu fecha de pago')
    expect(title(plan(3, '2026-12-03'), '2027-01-02')).toBe('Mañana es tu fecha de pago')
  })
  it('un plan de varios meses avisa por su vencimiento, no todos los meses', () => {
    const p = plan(10, '2026-10-01', '2027-01-01')
    expect(title(p, '2026-11-10')).toBeNull()
    expect(title(p, '2026-12-31')).toBe('Mañana es tu fecha de pago')
    expect(title(plan(10, '2026-12-29', '2027-01-01'), '2026-12-31')).toBeNull()
  })
  it('no reclama una fecha anterior al comienzo del plan', () => {
    const p = { ...plan(10, null), plan_since: '2026-11-20' }
    expect(title(p, '2026-11-25')).toBeNull()
    expect(title(p, '2026-12-05')).toBe('En 5 días es tu fecha de pago')
  })
  it('sin plan cargado desde la web no marca nada', () => {
    expect(paymentNotice({ ...plan(10, null), plan_loaded: false }, '2026-11-10')).toBeNull()
    expect(paymentNotice({ ...plan(10, null), plan_loaded: false }, '2026-11-30')).toBeNull()
  })
})

describe('businessDaysBetween', () => {
  it('saltea sábados y domingos', () => {
    expect(businessDaysBetween('2026-11-13', '2026-11-16')).toBe(1) // viernes → lunes
    expect(businessDaysBetween('2026-11-10', '2026-11-17')).toBe(5)
  })
})

describe('ciclo', () => {
  it('cuenta el día del ciclo desde el último inicio', () => {
    expect(cycleDay(['2026-11-10', '2026-10-13'], '2026-11-13')).toBe(4)
    expect(cycleDay([], '2026-11-13')).toBeNull()
    expect(cycleDay(['2026-06-01'], '2026-11-13')).toBeNull()
  })
  it('etapas orientativas', () => {
    expect(cyclePhase(2)).toBe('Menstruación')
    expect(cyclePhase(15)).toBe('Ovulación')
    expect(cyclePhase(22)).toBe('Fase lútea')
  })
})

describe('progreso', () => {
  const blocks = [block(1, [ex('a1', 'Sentadilla'), ex('p1', 'Press banca')]), block(2, [ex('a2', 'SENTADILLA'), ex('p2', 'Press banca')])]
  it('promedia el chequeo y cuenta los días cerrados por semana', () => {
    const weeks = weeklyProgress(blocks, {
      exercises: {},
      days: {
        b1d1: { ...EMPTY_DAY_LOG, status: 'done', sleep: 4, energy: 3, effort: 7 },
        b1d2: { ...EMPTY_DAY_LOG, status: 'missed', sleep: 2, energy: 3 },
      },
    })
    expect(weeks[0]).toMatchObject({ total: 2, done: 1, missed: 1, effort: 7 })
    expect(weeks[0]!.averages.sleep).toBe(3)
    expect(weeks[0]!.averages.stress).toBeNull()
    expect(weeks[1]).toMatchObject({ done: 0, missed: 0 })
  })
  it('compara el mejor peso de la primera semana con el de la última, sin importar mayúsculas', () => {
    const kg: Record<string, number[]> = { a1: [80, 85], a2: [90], p1: [60] }
    const lifts = liftProgress(blocks, (id) => kg[id] ?? [])
    expect(lifts).toEqual([{ name: 'Sentadilla', firstKg: 85, lastKg: 90, firstLabel: 'Semana 1', lastLabel: 'Semana 2' }])
  })
  it('muestra la mejora en % y no en kilos', () => {
    expect(liftGainPct({ firstKg: 80, lastKg: 90 })).toBe(13)
    expect(liftGainPct({ firstKg: 0, lastKg: 10 })).toBe(0)
  })
  it('tendencia de cada escala semana a semana, leída a favor del alumno', () => {
    const t = scaleTrends(blocks, {
      exercises: {},
      days: {
        b1d1: { ...EMPTY_DAY_LOG, energy: 2, stress: 4 },
        b2d1: { ...EMPTY_DAY_LOG, energy: 4, stress: 2, soreness: 3 },
      },
    })
    expect(t.find((x) => x.key === 'energy')).toMatchObject({ weeks: [2, 4], trend: 'better' })
    expect(t.find((x) => x.key === 'stress')!.trend).toBe('better')
    expect(t.find((x) => x.key === 'soreness')!.trend).toBeNull()
    expect(t.find((x) => x.key === 'sleep')).toBeUndefined()
  })
})

describe('checkinAverages (lo que ve el entrenador por semana y por rutina)', () => {
  const extras = {
    exercises: {},
    days: {
      a: { ...EMPTY_DAY_LOG, status: 'done' as const, sleep: 4, stress: 2, effort: 6 },
      b: { ...EMPTY_DAY_LOG, status: 'done' as const, sleep: 2, stress: 4, effort: 8 },
      c: { ...EMPTY_DAY_LOG, status: 'missed' as const },
    },
  }
  it('promedia solo los días con respuesta y cuenta los cerrados', () => {
    const a = checkinAverages(['a', 'b', 'c', 'd'], extras)
    expect(a).toMatchObject({ total: 4, done: 2, missed: 1, checkins: 2, effort: 7, withData: true })
    expect(a.averages.sleep).toBe(3)
    expect(a.averages.energy).toBeNull()
  })
  it('sin registros no hay nada para mostrar', () => {
    expect(checkinAverages(['x', 'y'], extras).withData).toBe(false)
  })
})
