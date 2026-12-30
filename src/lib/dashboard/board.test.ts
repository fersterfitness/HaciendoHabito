import { describe, expect, it } from 'vitest'
import { filterBoard, glanceCounts, place, priorityOf, sortBoard } from './board'

const T = '2026-12-30'

describe('tablero del Inicio', () => {
  it('la prioridad sale de la fecha', () => {
    expect(priorityOf('2026-12-29', T)).toBe('vencida')
    expect(priorityOf(T, T)).toBe('hoy')
    expect(priorityOf('2027-01-02', T)).toBe('proxima')
    expect(priorityOf(null, T)).toBe('sin_fecha')
    expect(priorityOf(null, T, true)).toBe('muy_urgente')
    // Vencida manda sobre urgente.
    expect(priorityOf('2026-12-29', T, true)).toBe('vencida')
  })

  it('la columna sale de la prioridad, salvo que se fije', () => {
    expect(place({ id: 'a', kind: 'cobro', date: '2026-12-20' }, T).column).toBe('hoy')
    expect(place({ id: 'b', kind: 'cobro', date: '2027-01-02' }, T).column).toBe('semana')
    expect(place({ id: 'c', kind: 'tarea' }, T).column).toBe('sin_fecha')
    expect(place({ id: 'd', kind: 'inactivo', column: 'semana' }, T)).toMatchObject({ column: 'semana', priority: 'sin_fecha', date: null })
  })

  const items = [
    place({ id: 'sin', kind: 'rutina', column: 'semana' }, T),
    place({ id: 'ana', kind: 'rutina', column: 'semana', glances: ['sin_rutina'], onlyIn: 'sin_rutina' }, T),
    place({ id: 'cobro', kind: 'cobro', date: T }, T),
    place({ id: 'viejo', kind: 'cobro', date: '2026-12-01' }, T),
    place({ id: 'mia', kind: 'tarea', glances: ['mias'] }, T),
  ]

  it('las tarjetas de un acceso solo se ven al filtrar por él', () => {
    expect(filterBoard(items, { glance: null, kind: null, priority: null }).map((i) => i.id)).toEqual(['sin', 'cobro', 'viejo', 'mia'])
    expect(filterBoard(items, { glance: 'sin_rutina', kind: null, priority: null }).map((i) => i.id)).toEqual(['ana'])
    expect(filterBoard(items, { glance: null, kind: 'cobro', priority: 'vencida' }).map((i) => i.id)).toEqual(['viejo'])
  })

  it('cuenta lo real de cada acceso', () => {
    expect(glanceCounts(items)).toEqual({ hoy: 2, responder: 0, sin_rutina: 1, sin_datos: 0, mias: 1 })
  })

  it('ordena por prioridad y después por fecha', () => {
    expect(sortBoard(items).map((i) => i.id)).toEqual(['viejo', 'cobro', 'sin', 'ana', 'mia'])
  })
})
