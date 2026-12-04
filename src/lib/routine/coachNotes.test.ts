import { describe, expect, it } from 'vitest'
import { siblingTargets } from './coachNotes'

const ex = (id: string, lib: string, sort_order: number, group: number | null = null) => ({ id, exercise_id: lib, sort_order, is_superset: group != null, superset_group: group })
const weeks = [
  { days: [{ id: 'w1d1', sort_order: 0, exercises: [ex('a1', 'sentadilla', 0), ex('b1', 'press', 1, 7), ex('c1', 'remo', 2, 7)] }] },
  { days: [{ id: 'w2d1', sort_order: 0, exercises: [ex('a2', 'sentadilla', 0), ex('b2', 'press', 1, 9), ex('c2', 'remo', 2, 9)] }] },
]

describe('nota fija en todas las semanas', () => {
  it('encuentra el mismo ejercicio en las otras semanas', () => {
    expect(siblingTargets(weeks, { exerciseId: 'a1' })).toEqual([{ exerciseId: 'a2' }])
  })
  it('encuentra el mismo circuito aunque cambie su número de grupo', () => {
    expect(siblingTargets(weeks, { dayId: 'w1d1', circuitGroup: 7 })).toEqual([{ dayId: 'w2d1', circuitGroup: 9 }])
  })
})
