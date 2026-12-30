import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/supabasePublic', () => ({ supabasePublic: {} }))

import { membershipPrices, membershipStatus, planKind } from './membership'
import { paymentNotice } from './studentAppExtras'

const pay = (day: number | null, last: string | null, extra = {}) => ({ day_from: day, day_to: day, paid_this_month: false, plan_loaded: true, last_paid_on: last, ...extra })

describe('estado de la membresía', () => {
  it('activa, por renovar y vencida según la próxima fecha', () => {
    expect(membershipStatus(false, pay(15, '2026-12-15'), '2026-12-20')).toEqual({ state: 'activa', due: '2027-01-15', days: 26 })
    expect(membershipStatus(false, pay(15, '2026-12-15'), '2027-01-12')).toMatchObject({ state: 'por_vencer', days: 3 })
    expect(membershipStatus(false, pay(15, '2026-12-15'), '2027-01-16')).toMatchObject({ state: 'vencida', due: '2027-01-15' })
  })
  it('si pasó el mes sin pagar, sigue marcando la fecha que falta, igual que el recordatorio', () => {
    const p = pay(30, '2026-11-30')
    expect(membershipStatus(false, p, '2027-01-10')).toMatchObject({ state: 'vencida', due: '2026-12-30' })
    expect(paymentNotice(p, '2027-01-10')?.level).toBe('late')
  })
  it('paga el 31: en un mes corto vence el último día', () => {
    expect(membershipStatus(false, pay(31, '2027-01-31'), '2027-02-10')).toMatchObject({ due: '2027-02-28' })
  })
  it('VIP no debe nada y al que no tiene el plan cargado no se le marca deuda', () => {
    expect(membershipStatus(true, pay(5, null), '2026-12-20').state).toBe('vip')
    expect(membershipStatus(false, pay(5, null, { plan_loaded: false }), '2026-12-20')).toEqual({ state: 'sin_fecha', due: null, days: null })
  })
  it('sin ningún pago registrado no reclama el mes pasado', () => {
    expect(membershipStatus(false, pay(10, null), '2027-01-05')).toMatchObject({ due: '2027-01-10' })
  })
})

describe('precio de la membresía', () => {
  it('manda la cuota de la ficha y, si no hay, el precio del plan', () => {
    const plans = [{ name: 'Hábitos premium', segment: 'full', period: 'monthly', price_label: '$50.000' }]
    expect(membershipPrices({ vip: false, plans, monthly_fee: 45000 }).total).toEqual({ price: '$45.000', period: 'por mes' })
    expect(membershipPrices({ vip: false, plans, monthly_fee: null }).total?.price).toBe('$50.000')
    expect(membershipPrices({ vip: true, plans, monthly_fee: 45000 }).total).toBeNull()
  })
  it('con dos profesionales suma los planes y muestra el precio de cada uno', () => {
    const plans = [{ name: 'A', role: 'entrenador', period: 'mensual', amount: 30000 }, { name: 'B', role: 'nutricionista', period: 'mensual', amount: 20000 }]
    expect(membershipPrices({ vip: false, plans, monthly_fee: null })).toEqual({ each: ['$30.000', '$20.000'], total: { price: '$50.000', period: 'por mes' } })
    expect(membershipPrices({ vip: false, plans, monthly_fee: 45000 }).each).toEqual([null, null])
    expect(plans.map(planKind)).toEqual(['Entrenamiento', 'Nutrición'])
  })
  it('sin datos no inventa un precio', () => {
    expect(membershipPrices({ vip: false, plans: [{ name: 'X' }], monthly_fee: null }).total).toBeNull()
  })
})
