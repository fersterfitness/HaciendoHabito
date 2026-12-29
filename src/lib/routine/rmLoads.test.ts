import { describe, expect, it } from 'vitest'
import { buildExerciseTechnicalNotes, parseExerciseMeta } from '@/lib/routine/exerciseMeta'
import { loadsMismatchRm, rebaseExerciseLoads } from '@/lib/routine/rmLoads'

// Press de banca al 80 % con 1RM de 100 kg.
const bench = {
  weight_kg: 80,
  percent_rm: null,
  technical_notes: buildExerciseTechnicalNotes('Bajar lento', { percent1rm: '80', seriesPlan: [{ pct: '80', kg: '80', reps: '5' }, { reps: 'AMRAP' }] }),
}

describe('rebaseExerciseLoads', () => {
  it('rehace los kilos con el 1RM nuevo y conserva reps y notas', () => {
    const next = rebaseExerciseLoads(bench, 160)
    expect(next.weight_kg).toBe(128)
    const { meta, userNotes } = parseExerciseMeta(next.technical_notes)
    expect(meta.seriesPlan).toEqual([{ pct: '80', kg: '128', reps: '5' }, { reps: 'AMRAP' }])
    expect(userNotes).toBe('Bajar lento')
  })

  it('sin 1RM quedan los porcentajes y se van los kilos ajenos', () => {
    const next = rebaseExerciseLoads(bench, null)
    expect(next.weight_kg).toBeNull()
    expect(parseExerciseMeta(next.technical_notes).meta.seriesPlan?.[0]).toEqual({ pct: '80', reps: '5' })
  })

  it('no toca el peso a mano ni inventa uno donde no había', () => {
    expect(rebaseExerciseLoads({ weight_kg: 40, technical_notes: 'x' }, 160)).toEqual({ weight_kg: 40, technical_notes: 'x' })
    expect(rebaseExerciseLoads({ ...bench, weight_kg: null }, 160).weight_kg).toBeNull()
  })

  it('usa el porcentaje de la columna si no está en la meta', () => {
    expect(rebaseExerciseLoads({ weight_kg: 80, percent_rm: 80, technical_notes: null }, 160).weight_kg).toBe(128)
  })
})

describe('loadsMismatchRm', () => {
  const seriesPlan = [{ pct: '80', kg: '80' }]
  it('avisa si los kilos salen de otro 1RM o no hay ninguno', () => {
    expect(loadsMismatchRm({ weightKg: null, seriesPlan }, 160)).toBe(true)
    expect(loadsMismatchRm({ weightKg: null, seriesPlan }, undefined)).toBe(true)
    expect(loadsMismatchRm({ weightKg: 80, percent1rm: '80' }, 160)).toBe(true)
  })
  it('no molesta con los que están bien, redondeados o puestos a mano', () => {
    expect(loadsMismatchRm({ weightKg: 80, percent1rm: '80', seriesPlan }, 100)).toBe(false)
    expect(loadsMismatchRm({ weightKg: 82.5, percent1rm: '80' }, 102.9)).toBe(false)
    expect(loadsMismatchRm({ weightKg: 60, seriesPlan: [{ reps: '5' }] }, undefined)).toBe(false)
  })
})
