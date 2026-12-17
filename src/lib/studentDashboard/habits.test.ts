import { describe, expect, it } from 'vitest'
import { habitCompliance, habitCross, habitGrid, overallCompliance } from './habits'
import type { DailyMetric } from './metrics'

const habits = [
  { id: 'agua', name: 'Agua', since: null },
  { id: 'paseo', name: 'Caminar', since: '2026-12-10' },
]
const logs = [
  { habitId: 'agua', date: '2026-12-08' },
  { habitId: 'agua', date: '2026-12-10' },
  { habitId: 'agua', date: '2026-12-10' },
  { habitId: 'paseo', date: '2026-12-11' },
  { habitId: 'paseo', date: '2026-12-20' },
]

describe('habitCompliance', () => {
  it('cuenta hasta hoy y desde que tiene el hábito asignado, sin repetir días', () => {
    const rows = habitCompliance(habits, logs, '2026-12-07', '2026-12-13', '2026-12-12')
    expect(rows[0]).toMatchObject({ done: 2, days: 6, pct: 33 })
    expect(rows[1]).toMatchObject({ done: 1, days: 3, pct: 33 })
    expect(overallCompliance(rows)).toBe(33)
  })
  it('sin días que cuenten no hay porcentaje', () => {
    const rows = habitCompliance(habits, logs, '2026-12-01', '2026-12-05', '2026-12-12')
    expect(rows[1]).toMatchObject({ days: 0, pct: null })
  })
})

describe('habitGrid', () => {
  it('marca null antes de la asignación', () => {
    const grid = habitGrid(habits, logs, '2026-12-11', 3)
    expect(grid.map((g) => g.date)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11'])
    expect(grid[0]!.done).toEqual({ agua: false, paseo: null })
    expect(grid[1]!.done).toEqual({ agua: true, paseo: false })
    expect(grid[2]!.done).toEqual({ agua: false, paseo: true })
  })
})

describe('habitCross', () => {
  const day = (date: string, stress: number): DailyMetric =>
    ({ date, stress, energy: null, sleep: null } as unknown as DailyMetric)
  it('compara días con la mitad de los hábitos o más contra el resto', () => {
    const l = [
      { habitId: 'agua', date: '2026-12-01' },
      { habitId: 'agua', date: '2026-12-02' },
    ]
    const r = habitCross([day('2026-12-01', 2), day('2026-12-02', 2), day('2026-12-03', 4), day('2026-12-04', 5)], [habits[0]!], l, ['stress'])
    expect(r).toEqual({ good: 2, bad: 2, rows: [{ key: 'stress', withHabits: 2, without: 4.5 }] })
  })
  it('con pocos días no compara', () => {
    expect(habitCross([day('2026-12-01', 2)], [habits[0]!], [], ['stress'])).toBeNull()
  })
})
