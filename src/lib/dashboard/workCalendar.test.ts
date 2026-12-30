import { describe, expect, it } from 'vitest'
import type { AlertRoutine } from '@/lib/routine/trainingWeek'
import { eventsOn, lastWeekSpans, monthGrid, weekdaysOf, type CalendarEvent } from './workCalendar'

const block = (id: string, start: string | null, end: string | null) => ({ id, name: null, start_date: start, end_date: end, dayIds: [], loggedSets: 0 })
const routine = (id: string, blocks: AlertRoutine['blocks']): AlertRoutine => ({ id, studentId: `s-${id}`, studentName: id, studentPhone: null, blocks })
const event = (id: string, start: string, end = start, time: string | null = null): CalendarEvent => ({
  id, layer: 'avisos', start, end, time, title: id, detail: null, student: null, href: null, priority: null,
})

describe('calendario de trabajo', () => {
  it('arma semanas completas de lunes a domingo', () => {
    const days = monthGrid(new Date(2027, 0, 1))
    expect(days[0]).toBe('2026-12-28')
    expect(days[days.length - 1]).toBe('2027-01-31')
    expect(days).toHaveLength(35)
    expect(weekdaysOf(days, 3)).toEqual(['2026-12-30', '2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'])
  })

  it('la última semana sale solo con fechas cargadas', () => {
    const spans = lastWeekSpans([
      routine('ana', [block('1', '2026-12-21', '2026-12-27'), block('2', '2026-12-28', '2027-01-03')]),
      routine('beto', [block('1', null, null), block('2', null, null)]),
      routine('caro', [block('1', '2026-12-28', '2027-01-03')]),
    ])
    expect(spans).toHaveLength(1)
    expect(spans[0]).toMatchObject({ studentId: 's-ana', start: '2026-12-28', end: '2027-01-03' })
  })

  it('un período aparece en todos sus días y lo que tiene hora va primero', () => {
    const list = [event('periodo', '2026-12-28', '2027-01-03'), event('turno', '2026-12-30', '2026-12-30', '09:00'), event('otro', '2027-01-04')]
    expect(eventsOn(list, '2026-12-30').map((e) => e.id)).toEqual(['turno', 'periodo'])
    expect(eventsOn(list, '2027-01-04').map((e) => e.id)).toEqual(['otro'])
  })
})
