import { describe, expect, it } from 'vitest'
import { parseStudentTab, STUDENT_TABS, studentHref } from '@/lib/students/studentHref'
import { DASH_TABS } from './dashboard/dashContext'
import { routineOffsets } from './dashboard/routineOffsets'

describe('pantalla única del alumno', () => {
  it('las solapas van en el orden pedido', () => {
    expect(DASH_TABS.map((t) => t.value)).toEqual([...STUDENT_TABS])
    expect(DASH_TABS.map((t) => t.label)).toEqual(['Resumen', 'Rutina', 'Calendario', 'Bienestar', 'Fuerza y volumen', 'Cuerpo y nutrición', 'Línea de tiempo', 'Notas y cierre', 'Datos del alumno'])
  })

  it('el enlace lleva a la solapa y una desconocida cae en Resumen', () => {
    expect(studentHref('x')).toBe('/students/x/dashboard')
    expect(studentHref('x', 'datos')).toBe('/students/x/dashboard?solapa=datos')
    expect(parseStudentTab('datos')).toBe('datos')
    expect(parseStudentTab('cualquiera')).toBe('resumen')
    expect(parseStudentTab(null)).toBe('resumen')
  })

  it('las rutinas del selector se cuentan desde la activa', () => {
    const r = (id: string, start: string | null) => ({ id, name: id, start, end: null, status: 'x', weeks: [] })
    const spans = [r('vieja', '2026-10-01'), r('activa', '2026-11-01'), r('proxima', '2027-01-01'), r('sinfecha', null)]
    expect(routineOffsets(spans, 'activa')).toEqual([
      { id: 'proxima', name: 'proxima', offset: 1 },
      { id: 'activa', name: 'activa', offset: 0 },
      { id: 'vieja', name: 'vieja', offset: -1 },
    ])
    expect(routineOffsets(spans, null)[0]).toMatchObject({ id: 'proxima', offset: 0 })
  })
})
