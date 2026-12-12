/**
 * Descanso escrito a mano por el entrenador → segundos.
 * Acepta «90», «45''», «2'», «2´», «1:30», «1'30», «2 min», y rangos («2-3'», «1´30-2´»): del rango se
 * usa el valor más corto. Un número solo de hasta 10 se toma como minutos («3» = 3 min); más, segundos.
 */
export function parseRestToSeconds(value: string): number | null {
  const v = value
    .trim()
    .toLowerCase()
    .replace(/[´’`′]/g, "'")
    .replace(/[″“”]/g, "''")
    .replace(/\s+/g, ' ')
  if (!v) return null
  const parts = v.split(/\s*(?:-|–|a|\/)\s*/).filter(Boolean)
  if (parts.length > 1) {
    const unitOfLast = unitOf(parts[parts.length - 1]!)
    const first = parts[0]!
    return parseOne(unitOf(first) ? first : unitOfLast === 'min' ? `${first}'` : unitOfLast === 's' ? `${first}''` : first)
  }
  return parseOne(v)
}

function unitOf(p: string): 'min' | 's' | null {
  if (/(''|"|s|seg|sec|segundos?)$/.test(p)) return 's'
  if (/('|m|min|minutos?)$/.test(p) || /^\d+\s*'\s*\d+$/.test(p)) return 'min'
  return null
}

function parseOne(raw: string): number | null {
  const p = raw.trim()
  if (/^\d+$/.test(p)) {
    const n = Number(p)
    return n <= 10 ? n * 60 : n
  }
  const mmss = p.match(/^(\d{1,2})\s*[:']\s*(\d{1,2})\s*(?:''|"|s)?$/)
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2])
  const sec = p.match(/^(\d+(?:[.,]\d+)?)\s*(?:''|"|s|seg|sec|segundos?)$/)
  if (sec) return Math.round(Number(sec[1]!.replace(',', '.')))
  const min = p.match(/^(\d+(?:[.,]\d+)?)\s*(?:'|m|min|minutos?)$/)
  if (min) return Math.round(Number(min[1]!.replace(',', '.')) * 60)
  return null
}
