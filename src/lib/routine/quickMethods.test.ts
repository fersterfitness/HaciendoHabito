import { describe, expect, it } from 'vitest'
import { isBasicLift, methodTargets } from './quickMethods'

describe('botones rápidos de métodos', () => {
  it('reconoce los básicos y deja afuera las variantes', () => {
    for (const n of ['Sentadilla libre', 'Press de banca', 'Press banca plano', 'Peso Muerto convencional', 'Press Militar']) expect(isBasicLift(n), n).toBe(true)
    for (const n of ['Sentadilla búlgara', 'Peso muerto rumano', 'Curl de bíceps', 'Press militar con mancuernas', null]) expect(isBasicLift(n), String(n)).toBe(false)
    expect(isBasicLift('Hip thrust', true)).toBe(true)
  })

  const ex = (id: string, exercise_id: string) => ({ id, exercise_id })
  const blocks = [
    { sort_order: 1, days: [{ id: 'd2', day_name: 'Día 1', exercises: [ex('b1', 'A'), ex('b2', 'C'), ex('b3', 'A')] }, { id: 'd3', day_name: 'Día 2', exercises: [ex('x', 'A')] }] },
    { sort_order: 0, days: [{ id: 'd1', day_name: 'Día 1', exercises: [ex('a1', 'A'), ex('a2', 'B'), ex('a3', 'A')] }] },
  ]
  const ids = (l: { exercise: { id: string }; week: number }[]) => l.map((t) => `${t.week}:${t.exercise.id}`)

  it('solo este día', () => {
    expect(ids(methodTargets(blocks, 'd1', ['a1', 'a2'], false))).toEqual(['0:a1', '0:a2'])
  })
  it('en las otras semanas toca el mismo ejercicio del mismo día, y respeta el repetido', () => {
    expect(ids(methodTargets(blocks, 'd1', ['a3', 'a2'], true))).toEqual(['0:a2', '0:a3', '1:b3'])
  })
})
