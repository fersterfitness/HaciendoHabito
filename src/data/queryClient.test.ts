import { QueryClient, dehydrate } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }))

import { computeListLights, type ListLightsInput } from '@/lib/studentDashboard/listLights'
import { DEFAULT_THRESHOLDS } from '@/lib/studentDashboard/trafficLight'
import { queryPersistOptions } from './queryClient'

it('no guarda en el navegador el semáforo ni el dashboard, que llevan Map', () => {
  const input: ListLightsInput = { studentIds: ['a'], routines: [], blocks: [], days: [], logs: [], pending: new Map(), today: '2026-12-22' }
  // Lo que pasaba al recargar: el Map vuelve de JSON como {} y la lista de alumnos se rompe.
  expect(() => computeListLights(JSON.parse(JSON.stringify(input)) as ListLightsInput, DEFAULT_THRESHOLDS)).toThrow()

  const qc = new QueryClient()
  qc.setQueryData(['student-list-lights', 'u'], input)
  qc.setQueryData(['dash-core', 'a'], { dayInfo: new Map() })
  qc.setQueryData(['students'], [{ id: 'a' }])
  expect(dehydrate(qc, queryPersistOptions.dehydrateOptions).queries.map((q) => q.queryKey[0])).toEqual(['students'])
})
