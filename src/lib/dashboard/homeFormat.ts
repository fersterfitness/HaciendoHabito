const DAY_MS = 86_400_000

export const firstName = (full: string | null | undefined) => (full ?? '').trim().split(/\s+/)[0] ?? ''

/** Nombre para el saludo: nunca el mail (cuentas sin nombre cargado). */
export const greetName = (full: string | null | undefined) => {
  const n = firstName(full)
  return n.includes('@') ? '' : n
}

export function greetingFor(d: Date): string {
  const hour = d.getHours()
  return hour < 13 ? 'Buen día' : hour < 20 ? 'Buenas tardes' : 'Buenas noches'
}

/** «d/MM» a partir de YYYY-MM-DD (o de un ISO). */
export const fmtDay = (ymd: string | null | undefined) => (ymd ? `${Number(ymd.slice(8, 10))}/${ymd.slice(5, 7)}` : '')

export function namesPreview(list: { full_name: string | null }[]): string {
  return (
    list
      .slice(0, 4)
      .map((m) => firstName(m.full_name))
      .join(', ') + (list.length > 4 ? ` y ${list.length - 4} más` : '')
  )
}

export function daysFromToday(ymd: string, today: Date): number {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((new Date(y!, m! - 1, d!).getTime() - t0.getTime()) / DAY_MS)
}

export function daysToBirthday(birthDate: string, today: Date): number {
  const [, m, d] = birthDate.slice(0, 10).split('-').map(Number)
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  let next = new Date(today.getFullYear(), (m ?? 1) - 1, d ?? 1)
  if (next < t0) next = new Date(today.getFullYear() + 1, (m ?? 1) - 1, d ?? 1)
  return Math.round((next.getTime() - t0.getTime()) / DAY_MS)
}
