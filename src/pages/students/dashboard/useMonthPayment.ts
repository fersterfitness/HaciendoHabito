import { useMemo } from 'react'
import { useIncomes } from '@/data/finance'
import { useWebPlanPrices } from '@/data/priceIncrease'
import { buildPaymentBoard, webPlanPriceMap } from '@/lib/finance/studentPayments'
import type { Light } from '@/lib/studentDashboard/trafficLight'
import type { Student } from '@/types/database'
import { planTile } from '../studentTiles'

const LIGHT: Partial<Record<string, Light>> = { rose: 'red', butter: 'yellow' }

/**
 * El pago del mes con la misma cuenta que la lista de alumnos y Finanzas, para que no digan cosas distintas.
 * Si en Finanzas no hay con qué decirlo, quedan los cobros cargados como pendientes.
 */
export function useMonthPayment(student: Student, pending: number): { value: string; light?: Light } {
  const incomes = useIncomes()
  const prices = useWebPlanPrices()
  return useMemo(() => {
    if (!incomes.data) return { value: '…' }
    const today = new Date()
    const [row] = buildPaymentBoard({
      students: [{ ...student, created_at: null }],
      incomes: incomes.data,
      month: new Date(today.getFullYear(), today.getMonth(), 1),
      today,
      planPrices: webPlanPriceMap(prices.data),
    })
    const tile = planTile(undefined, row)
    if (tile.value !== '—') return { value: tile.value, light: tile.tone ? LIGHT[tile.tone] : undefined }
    return pending ? { value: `${pending} pendiente${pending > 1 ? 's' : ''}`, light: 'red' } : { value: 'sin pendientes' }
  }, [student, pending, incomes.data, prices.data])
}
