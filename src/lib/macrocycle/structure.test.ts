import { describe, expect, it } from 'vitest'
import { keep, macroWeeks, remapWeeks, schedule, type Mesocycle } from './structure'

const meso = (id: string, weeks: number, sort_order: number): Mesocycle => ({ id, macrocycle_id: 'm', title: id, notes: null, color: null, weeks, sort_order })
const macro = { start_date: '2026-12-16' } // miércoles → arranca el lunes 14/12

describe('estructura del macrociclo', () => {
  it('ordena los mesociclos seguidos desde el lunes del inicio', () => {
    const s = schedule(macro, [meso('T', 4, 1), meso('A', 6, 0)])
    expect(s.map((x) => [x.meso.id, x.firstWeek, x.start])).toEqual([
      ['A', 0, '2026-12-14'],
      ['T', 6, '2027-01-25'],
    ])
    expect(macroWeeks(macro, [meso('A', 2, 0)]).map((w) => w.start)).toEqual(['2026-12-14', '2026-12-21'])
  })

  it('al estirar un mesociclo se corren las semanas de los que siguen', () => {
    const before = [meso('A', 2, 0), meso('B', 2, 1)]
    const after = [{ ...meso('A', 3, 0), sources: [{ mesoId: 'A', offset: 0 }, { mesoId: 'A', offset: 1 }, null] }, keep(meso('B', 2, 1))]
    const { moves, dropped } = remapWeeks(macro, before, macro, after)
    expect(moves.get('2026-12-14')).toBe('2026-12-14')
    expect(moves.get('2026-12-28')).toBe('2027-01-04') // B semana 1
    expect(moves.get('2027-01-04')).toBe('2027-01-11') // B semana 2
    expect(dropped).toEqual([])
  })

  it('al borrar un mesociclo sus semanas se pierden y los siguientes vuelven para atrás', () => {
    const before = [meso('A', 1, 0), meso('B', 2, 1)]
    const { moves, dropped } = remapWeeks(macro, before, macro, [keep(meso('B', 2, 0))])
    expect(dropped).toEqual(['2026-12-14'])
    expect(moves.get('2026-12-21')).toBe('2026-12-14')
  })
})
