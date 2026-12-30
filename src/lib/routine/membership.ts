import { numericFromPriceLabel } from '@/lib/publicIntakePlanPricing'
import { nextPaymentDue, PAYMENT_REMINDER_DAYS, type StudentExtras } from '@/lib/routine/studentAppExtras'
import { supabasePublic } from '@/lib/supabasePublic'

/** Membresía en el link del alumno (20261230140000_membresia_del_alumno.sql). */

export interface MembershipPlan {
  name: string
  /** De Planes Web: solo entrenamiento, con nutrición o completo. */
  segment?: string | null
  /** De la web de profesionales: con quién es el plan. */
  professional?: string | null
  role?: string | null
  /** `monthly`, `months3`… (plan asignado) o `mensual`, `x3`… (web). */
  period?: string | null
  amount?: number | null
  price_label?: string | null
  since?: string | null
}

export interface Membership {
  today: string
  vip: boolean
  plans: MembershipPlan[]
  monthly_fee: number | null
  team: { name: string; type: 'trainer' | 'nutritionist' }[]
}

export type MembershipAnswer = { ok: true; data: Membership } | { ok: false; reason: 'pin' | 'wrong' | 'blocked' | 'no_phone'; left?: number }

/** `null`: la base todavía no tiene la función (o falló). Sin `pin` solo dice si hace falta. */
export async function fetchMembership(token: string, pin: string | null): Promise<MembershipAnswer | null> {
  try {
    const { data, error } = await supabasePublic.rpc('get_shared_student_membership', { p_token: token, p_pin: pin })
    if (error || data == null) return null
    const d = data as { ok?: boolean; reason?: string; left?: number } & Partial<Membership>
    if (!d.ok) return { ok: false, reason: d.reason === 'wrong' || d.reason === 'blocked' || d.reason === 'no_phone' ? d.reason : 'pin', left: d.left }
    return { ok: true, data: { today: d.today ?? new Date().toISOString().slice(0, 10), vip: !!d.vip, plans: d.plans ?? [], monthly_fee: d.monthly_fee ?? null, team: d.team ?? [] } }
  } catch {
    return null
  }
}

export type MembershipState = 'vip' | 'activa' | 'por_vencer' | 'vencida' | 'sin_fecha'
export const MEMBERSHIP_LABEL: Record<MembershipState, string> = {
  vip: 'Plan VIP',
  activa: 'Activa',
  por_vencer: 'Por renovar',
  vencida: 'Pago pendiente',
  sin_fecha: 'Sin fecha de pago',
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / 86_400_000)

/**
 * Estado y próximo pago, con la misma cuenta que los recordatorios. A quien todavía no tiene el plan cargado
 * no se le marca nada: se le muestra lo que hay, sin decir que debe.
 */
export function membershipStatus(vip: boolean, p: StudentExtras['payment'] | null | undefined, today: string): { state: MembershipState; due: string | null; days: number | null } {
  if (vip) return { state: 'vip', due: null, days: null }
  if (!p || p.plan_loaded === false) return { state: 'sin_fecha', due: null, days: null }
  const due = nextPaymentDue(p, today)
  if (!due) return { state: p.due_on && p.last_paid_on ? 'activa' : 'sin_fecha', due: null, days: null }
  const days = daysBetween(today, due)
  return { state: days < 0 ? 'vencida' : days <= PAYMENT_REMINDER_DAYS ? 'por_vencer' : 'activa', due, days }
}

/** «Entrenamiento», «Nutrición» o «Entrenamiento y nutrición». */
export function planKind(p: Pick<MembershipPlan, 'segment' | 'role'>): string | null {
  if (p.role === 'nutricionista' || p.segment === 'with_nutritionist') return 'Nutrición'
  if (p.segment === 'full') return 'Entrenamiento y nutrición'
  if (p.role === 'entrenador' || p.segment === 'solo') return 'Entrenamiento'
  if (p.role === 'psicologo') return 'Psicología deportiva'
  if (p.role === 'kinesiologo') return 'Kinesiología'
  return null
}

const PERIOD: Record<string, string> = {
  monthly: 'por mes', mensual: 'por mes',
  months3: 'cada 3 meses', x3: 'cada 3 meses',
  months6: 'cada 6 meses', x6: 'cada 6 meses',
  annual: 'por año', anual: 'por año',
  sesion: 'por sesión',
}
const isMonthly = (p: MembershipPlan) => !p.period || PERIOD[p.period] === 'por mes'

export interface MembershipPrices {
  /** Precio de cada plan, solo si suman lo que paga. */
  each: (string | null)[]
  total: { price: string; period: string } | null
}

/** Lo que paga: la cuota de la ficha si el plan es mensual; si no hay, el precio de sus planes. Sin dato, no se inventa. */
export function membershipPrices(m: Pick<Membership, 'plans' | 'monthly_fee' | 'vip'>): MembershipPrices {
  const none = m.plans.map(() => null)
  if (m.vip) return { each: none, total: null }
  const amounts = m.plans.map((p) => Number(p.amount ?? 0) || numericFromPriceLabel(p.price_label ?? ''))
  const sameMonthly = m.plans.every(isMonthly)
  const fee = Number(m.monthly_fee ?? 0)
  const known = amounts.length > 0 && amounts.every((n) => n > 0)
  const samePeriod = new Set(m.plans.map((p) => PERIOD[p.period ?? 'monthly'] ?? '')).size === 1
  const sum = known && samePeriod ? amounts.reduce((a, b) => a + b, 0) : 0
  const total = fee > 0 && sameMonthly ? fee : sum
  const money = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
  return {
    each: known && m.plans.length > 1 && (total === sum || !samePeriod) ? amounts.map(money) : none,
    total: total > 0 ? { price: money(total), period: sameMonthly ? 'por mes' : (PERIOD[m.plans[0]?.period ?? ''] ?? '') } : null,
  }
}

// ───────────── Clave en este dispositivo ─────────────

const PIN_KEY = (token: string) => `hh-membresia:${token}`
export function savedPin(token: string): string | null {
  try {
    return localStorage.getItem(PIN_KEY(token))
  } catch {
    return null
  }
}
export function rememberPin(token: string, pin: string | null): void {
  try {
    if (pin) localStorage.setItem(PIN_KEY(token), pin)
    else localStorage.removeItem(PIN_KEY(token))
  } catch {
    /* sin almacenamiento: se pide cada vez */
  }
}
