/** MEV, MAV y MRV por grupo muscular (series semanales) que el entrenador fija en cada etapa del macrociclo. */

import { MUSCLE_IDS, type MuscleId, type VolumeSettings } from '@/lib/volume/trainingVolume'

export type Landmark = { mev: number | null; mav_min: number | null; mav_max: number | null; mrv: number | null }
export type VolumeLandmarks = Partial<Record<MuscleId, Landmark>>

export const LANDMARK_FIELDS = [
  { key: 'mev', label: 'MEV', hint: 'Mínimo de series semanales para crecer' },
  { key: 'mav_min', label: 'MAV desde', hint: 'Rango óptimo: desde' },
  { key: 'mav_max', label: 'MAV hasta', hint: 'Rango óptimo: hasta' },
  { key: 'mrv', label: 'MRV', hint: 'Máximo que puede recuperar' },
] as const satisfies readonly { key: keyof Landmark; label: string; hint: string }[]

function cleanNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 60 ? Math.round(n * 10) / 10 : null
}

export function isEmptyLandmark(l: Landmark | undefined): boolean {
  return !l || (l.mev == null && l.mav_min == null && l.mav_max == null && l.mrv == null)
}

/** Deja solo los músculos conocidos con al menos un valor. */
export function normalizeLandmarks(raw: unknown): VolumeLandmarks {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: VolumeLandmarks = {}
  for (const id of MUSCLE_IDS) {
    const r = o[id] as Record<string, unknown> | undefined
    if (!r || typeof r !== 'object') continue
    const l: Landmark = { mev: cleanNum(r.mev), mav_min: cleanNum(r.mav_min), mav_max: cleanNum(r.mav_max), mrv: cleanNum(r.mrv) }
    if (!isEmptyLandmark(l)) out[id] = l
  }
  return out
}

export function hasLandmarks(l: VolumeLandmarks | null | undefined): boolean {
  return !!l && Object.keys(l).length > 0
}

/**
 * Rango para el color de cada músculo: por debajo del MEV, bajo; por encima del MRV, pasado.
 * Lo que no cargó sale del perfil de volumen.
 */
export function applyLandmarks(settings: VolumeSettings, landmarks: VolumeLandmarks | null | undefined): VolumeSettings {
  if (!hasLandmarks(landmarks)) return settings
  const muscleTargets = { ...settings.muscleTargets }
  for (const id of MUSCLE_IDS) {
    const l = landmarks![id]
    if (isEmptyLandmark(l)) continue
    const base = muscleTargets[id] ?? { min: settings.targetMin, max: settings.targetMax }
    const min = l!.mev ?? l!.mav_min ?? base.min
    const max = Math.max(min, l!.mrv ?? l!.mav_max ?? base.max)
    muscleTargets[id] = { min, max }
  }
  return { ...settings, muscleTargets }
}

const n = (v: number | null) => String(v).replace('.', ',')

/** «MEV 8 · MAV 12–16 · MRV 20» (solo lo cargado). */
export function landmarkText(l: Landmark | undefined): string {
  if (isEmptyLandmark(l)) return ''
  const parts: string[] = []
  if (l!.mev != null) parts.push(`MEV ${n(l!.mev)}`)
  if (l!.mav_min != null || l!.mav_max != null) {
    parts.push(`MAV ${l!.mav_min != null && l!.mav_max != null ? `${n(l!.mav_min)}–${n(l!.mav_max)}` : n(l!.mav_min ?? l!.mav_max)}`)
  }
  if (l!.mrv != null) parts.push(`MRV ${n(l!.mrv)}`)
  return parts.join(' · ')
}

/** Avisos de valores que no siguen MEV ≤ MAV ≤ MRV. */
export function landmarkIssue(l: Landmark | undefined): string | null {
  if (isEmptyLandmark(l)) return null
  const seq = [l!.mev, l!.mav_min, l!.mav_max, l!.mrv].filter((v): v is number => v != null)
  for (let i = 1; i < seq.length; i++) if (seq[i]! < seq[i - 1]!) return 'Tiene que ir de menor a mayor: MEV, MAV, MRV.'
  return null
}
