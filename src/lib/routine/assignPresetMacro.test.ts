import { describe, expect, it } from 'vitest'
import { mesoRuns, presetSlots } from './assignPresetMacro'
import type { RoutineBlueprint } from '@/types/database'

const bp = (id: string, sub: string, group: string, sort = 0) =>
  ({ id, name: id, subcategory: sub, sort_order: sort, payload: { routine_group: group, blocks: [{}, {}] } }) as unknown as RoutineBlueprint

describe('macrociclo preestablecido', () => {
  it('ordena mesociclo → rutina y agrupa variantes', () => {
    const slots = presetSlots([bp('b', '2 Fuerza', 'R1'), bp('a1', '1 Base', 'R1'), bp('a2', '1 Base', 'R1', 1), bp('c', '1 Base', 'R2')], (x) => (x.payload as { routine_group: string }).routine_group)
    expect(slots.map((s) => `${s.meso}/${s.label}:${s.variants.map((v) => v.id).join(',')}`)).toEqual(['1 Base/R1:a1,a2', '1 Base/R2:c', '2 Fuerza/R1:b'])
  })
  it('suma semanas de mesociclos seguidos', () => {
    expect(mesoRuns([{ meso: 'A', weeks: 4 }, { meso: 'A', weeks: 3 }, { meso: 'B', weeks: 5 }])).toEqual([{ title: 'A', weeks: 7 }, { title: 'B', weeks: 5 }])
  })
})
