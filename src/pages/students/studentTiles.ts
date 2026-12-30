import type { Tone } from '@/components/v2/ui'
import type { LatestWeekStatus } from '@/lib/checkIn/latestWeekStatus'
import { upcomingPaymentLabel, type StudentPaymentRow } from '@/lib/finance/studentPayments'
import { effectivePaymentStatus } from '@/lib/studentPlanAssignments'
import type { StudentPlanAssignment } from '@/types/database'

/** `tone` solo cuando hay algo para resolver; lo normal va sin color para que lo urgente se vea. */
export type Tile = { tone: Tone | null; value: string; hint: string }

/** Cómo viene la rutina: en qué semana está (según su último feedback) o si no tiene. */
export function routineTile(hasRoutine: boolean, totalWeeks: number, w: LatestWeekStatus): Tile {
  if (!hasRoutine) return { tone: null, value: '—', hint: 'Sin rutina activa' }
  if (w.finished) return { tone: 'rose', value: 'Mes cerrado', hint: 'Armale la que sigue' }
  if (w.lastWeek) return { tone: 'butter', value: 'Última semana', hint: totalWeeks ? `de ${totalWeeks}` : 'de su rutina' }
  if (w.weekNumber && totalWeeks) return { tone: null, value: `Semana ${w.weekNumber}`, hint: `de ${totalWeeks}` }
  return { tone: null, value: totalWeeks ? `${totalWeeks} semanas` : 'Con rutina', hint: 'Todavía sin feedback' }
}

/**
 * Feedback nov24 (2): el pago sale de Finanzas (lo mismo que muestra el tablero de cobros). El estado del plan
 * asignado no se entera de los cobros y dejaba «Pago pendiente» a quien ya pagó.
 */
function financeTile(r: StudentPaymentRow, hint: string): Tile {
  if (r.gifted || r.state === 'sin_cargo') return { tone: null, value: 'Bonificado', hint }
  if (r.state === 'pagado') return { tone: null, value: 'Pagó el mes', hint }
  if (r.state === 'vencido') return { tone: 'rose', value: 'Pago vencido', hint }
  if (r.state === 'falta') return { tone: 'butter', value: 'Falta pagar', hint }
  if (r.state === 'parcial') return { tone: 'butter', value: 'Pago parcial', hint }
  if (r.timing === 'hoy') return { tone: 'butter', value: 'Paga hoy', hint }
  return { tone: null, value: upcomingPaymentLabel(r), hint }
}

/** Plan contratado y cómo viene el pago. */
export function planTile(plan: StudentPlanAssignment | undefined, payment?: StudentPaymentRow): Tile {
  if (paysByFinance(payment)) {
    return financeTile(payment, plan?.plan_name_snapshot ?? 'Cuota mensual')
  }
  if (!plan) return { tone: null, value: '—', hint: 'Sin plan' }
  const status = effectivePaymentStatus(plan)
  const name = plan.plan_name_snapshot
  if (status === 'overdue') return { tone: 'rose', value: 'Pago vencido', hint: name }
  if (status === 'pending') return { tone: 'butter', value: 'Pago pendiente', hint: name }
  if (status === 'cancelled') return { tone: null, value: 'Cancelado', hint: name }
  return { tone: null, value: 'Al día', hint: name }
}

export const STATUS_LABEL: Record<string, string> = { activo: 'Activo', inactivo: 'Inactivo', pausado: 'En pausa', suspendido: 'Suspendido' }

/** El pago del mes se manda por Finanzas si ahí hay con qué decirlo; si no, por el plan asignado. */
const paysByFinance = (p?: StudentPaymentRow): p is StudentPaymentRow => !!p && (p.dueDay != null || p.paidCount > 0 || p.gifted)

/** ¿Ya pasó su fecha y no pagó? La misma cuenta que muestra la fila. */
export function isPaymentOverdue(plan: StudentPlanAssignment | undefined, payment?: StudentPaymentRow): boolean {
  if (paysByFinance(payment)) return payment.state === 'vencido' || payment.state === 'falta'
  return !!plan && effectivePaymentStatus(plan) === 'overdue'
}
