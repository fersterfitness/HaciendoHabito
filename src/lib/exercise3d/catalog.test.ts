import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readClip } from '@/vendor/talktofit-player/asset'
import { EXERCISES_3D, findExercise3D } from './catalog'

const DATA = join(process.cwd(), 'public', 'exercise3d')

describe('findExercise3D', () => {
  it.each([
    ['PRESS BANCA', 'barbell-bench-press'],
    ['Sentadilla  con barra ', 'barbell-squat'],
    ['Jalon al pecho prono', 'lat-pulldown'],
    ['Vuelos laterales c/m', 'dumbbell-lateral-raise'],
    ['Vuelos laterales con mancuernas', 'dumbbell-lateral-raise'],
    ['Curl martillo c/mancuerna', 'dumbbell-hammer-curl'],
    ['Extension polea c/soga', 'cable-rope-pushdown'],
    ['Búlgaras', 'bulgarian-split-squat'],
  ])('reconoce «%s»', (name, id) => {
    expect(findExercise3D(name)?.id).toBe(id)
  })

  it.each([
    'Press banca agarre cerrado',
    'Press inclinado c/m',
    'Sentadilla goblet',
    'Peso muerto',
    'Peso muerto rumano c/m',
    'Vuelos laterales polea',
    'Curl martillo en polea',
    'Flexiones arrodillado',
    'Jalon al pecho supino',
    '',
    null,
  ])('no inventa un modelo para «%s»', (name) => {
    expect(findExercise3D(name)).toBeNull()
  })

  it('no repite un alias en dos ejercicios', () => {
    for (const e of EXERCISES_3D) for (const a of e.aliases) expect(findExercise3D(a)?.id, a).toBe(e.id)
  })
})

describe('archivos 3D', () => {
  const clips = EXERCISES_3D.flatMap((e) => (['male', 'female'] as const).map((sex) => [e, sex] as const))

  it.each(clips.map(([e, sex]) => [`${e.id}-${sex}`, e] as const))('%s tiene todo lo que necesita', (file, e) => {
    const bytes = readFileSync(join(DATA, 'clips', `${file}.bin`))
    const { header } = readClip(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    // El primer grupo es el resto del cuerpo; después, uno por músculo.
    expect(header.counts).toHaveLength(e.muscles.length + 1)
    for (const m of e.mistakes) expect(header.guides, m.id).toHaveProperty(m.id)
    const equipment = [header.prop, header.stationary, ...(header.pieces ?? []).map(([n]) => n), ...(header.rigid ?? [])]
    expect(existsSync(join(DATA, 'posters', `${file}.webp`))).toBe(true)
    const shared = [`rigs/${header.rig}`, ...equipment.filter(Boolean).map((n) => `equipment/${n}`)]
    for (const path of shared) for (const ext of ['json', 'bin']) expect(existsSync(join(DATA, `${path}.${ext}`)), path).toBe(true)
  })
})
