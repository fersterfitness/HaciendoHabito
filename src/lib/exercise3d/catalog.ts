/**
 * Ejercicios con modelo 3D (prototipo: 10). El nombre que escribió el entrenador se compara con una
 * lista cerrada de alias: si no coincide entero no se ofrece el 3D, porque mostrar una variante
 * equivocada («Press banca agarre cerrado» → press banca común) es peor que no mostrar nada.
 * Músculos y errores están en el orden del `catalog.json` original; el player los busca por posición e id.
 */

export interface Muscle3D {
  name: string
  /** Cuánto trabaja, de 0 a 1. */
  share: number
}

export interface Mistake3D {
  id: string
  region: string
  label: string
}

export interface Exercise3D {
  /** Nombre del clip en `public/exercise3d/clips`. */
  id: string
  aliases: string[]
  muscles: Muscle3D[]
  mistakes: Mistake3D[]
}

export const EXERCISE_3D_DATA_URL = '/exercise3d'

/** Primer cuadro del modelo como imagen (640 px, fondo transparente): se ve mientras carga el 3D. */
export function exercise3DPoster(exercise: Exercise3D, sex: 'male' | 'female'): string {
  return `${EXERCISE_3D_DATA_URL}/posters/${exercise.id}-${sex}.webp`
}

const muscle = (name: string, share: number): Muscle3D => ({ name, share })
const mistake = (id: string, region: string, label: string): Mistake3D => ({ id, region, label })

export const EXERCISES_3D: Exercise3D[] = [
  {
    id: 'barbell-bench-press',
    aliases: ['Press banca', 'Press banca c/barra', 'Press banca plano', 'Press plano c/barra', 'Bench press'],
    muscles: [muscle('Pecho', 1), muscle('Hombro anterior', 0.6), muscle('Tríceps', 0.6)],
    mistakes: [
      mistake('flare', 'elbows', 'Codos muy abiertos'),
      mistake('half', 'chest', 'Bajar solo hasta la mitad'),
      mistake('hips', 'hips', 'Despegar la cadera del banco'),
    ],
  },
  {
    id: 'barbell-squat',
    aliases: ['Sentadilla con barra', 'Sentadilla trasera', 'Sentadilla trasera con barra', 'Back squat'],
    muscles: [muscle('Cuádriceps', 1), muscle('Glúteos', 0.9), muscle('Aductores', 0.5), muscle('Zona lumbar', 0.4), muscle('Isquiotibiales', 0.35)],
    mistakes: [
      mistake('knees', 'knees', 'Rodillas hacia adentro'),
      mistake('lean', 'torso', 'Caer con el pecho hacia adelante'),
      mistake('half', 'hips', 'Bajar poco'),
    ],
  },
  {
    id: 'barbell-romanian-deadlift',
    aliases: ['Peso muerto rumano', 'Peso muerto rumano con barra', 'Rumano con barra', 'RDL', 'RDL con barra'],
    muscles: [muscle('Isquiotibiales', 1), muscle('Glúteos', 0.9), muscle('Zona lumbar', 0.65), muscle('Aductores', 0.4), muscle('Antebrazos', 0.35), muscle('Espalda alta', 0.3)],
    mistakes: [
      mistake('back', 'back', 'Redondear la espalda'),
      mistake('squat', 'knees', 'Hacer sentadilla en vez de bisagra'),
      mistake('over', 'back', 'Irse hacia atrás al subir'),
    ],
  },
  {
    id: 'barbell-hip-thrust',
    aliases: ['Hip thrust', 'Hip thrust con barra', 'Empuje de cadera con barra'],
    muscles: [muscle('Glúteos', 1), muscle('Isquiotibiales', 0.7), muscle('Cuádriceps', 0.3), muscle('Core', 0.3)],
    mistakes: [
      mistake('half', 'hips', 'No subir la cadera del todo'),
      mistake('arch', 'back', 'Arquear la zona lumbar'),
      mistake('tempo', 'torso', 'Hacer las repeticiones apurado'),
    ],
  },
  {
    id: 'lat-pulldown',
    aliases: ['Jalón al pecho', 'Jalón al pecho prono', 'Jalón al pecho agarre prono', 'Lat pulldown'],
    muscles: [muscle('Dorsales', 1), muscle('Espalda alta', 0.7), muscle('Bíceps', 0.6), muscle('Hombro posterior', 0.4), muscle('Antebrazos', 0.4), muscle('Trapecio', 0.3)],
    mistakes: [
      mistake('swing', 'back', 'Tirarse muy hacia atrás'),
      mistake('half', 'elbows', 'Frenar la barra muy arriba'),
      mistake('shrug', 'shoulders', 'Subir los hombros a las orejas'),
    ],
  },
  {
    id: 'dumbbell-lateral-raise',
    aliases: ['Vuelos laterales', 'Vuelos laterales c/m', 'Elevaciones laterales', 'Elevaciones laterales c/m'],
    muscles: [muscle('Hombro lateral', 1), muscle('Hombro anterior', 0.4), muscle('Trapecio', 0.4)],
    mistakes: [
      mistake('swing', 'back', 'Balancear el cuerpo'),
      mistake('high', 'shoulders', 'Subir demasiado los brazos'),
      mistake('bent', 'elbows', 'Doblar mucho los codos'),
    ],
  },
  {
    id: 'dumbbell-hammer-curl',
    aliases: ['Curl martillo', 'Curl martillo c/m', 'Bíceps martillo', 'Hammer curl'],
    muscles: [muscle('Bíceps', 0.9), muscle('Antebrazos', 0.8)],
    mistakes: [
      mistake('swing', 'back', 'Balancear el cuerpo'),
      mistake('drift', 'elbows', 'Adelantar los codos'),
      mistake('wrists', 'wrists', 'Quebrar las muñecas hacia atrás'),
    ],
  },
  {
    id: 'cable-rope-pushdown',
    aliases: ['Extensión con soga', 'Extensión polea c/soga', 'Extensión de tríceps con soga', 'Tríceps con soga', 'Tríceps en polea con soga', 'Extensión de tríceps en polea con soga'],
    muscles: [muscle('Tríceps', 1), muscle('Antebrazos', 0.25)],
    mistakes: [
      mistake('drift', 'elbows', 'Adelantar los codos'),
      mistake('lean', 'torso', 'Empujar con el peso del cuerpo'),
      mistake('half', 'elbows', 'No estirar los brazos'),
    ],
  },
  {
    id: 'push-up',
    aliases: ['Flexiones', 'Flexiones de brazos', 'Push up', 'Lagartijas'],
    muscles: [muscle('Pecho', 1), muscle('Tríceps', 0.8), muscle('Hombro anterior', 0.7), muscle('Core', 0.4)],
    mistakes: [
      mistake('sag', 'hips', 'Dejar caer la cadera'),
      mistake('pike', 'hips', 'Cadera demasiado alta'),
      mistake('half', 'elbows', 'Bajar solo hasta la mitad'),
    ],
  },
  {
    id: 'bulgarian-split-squat',
    aliases: ['Búlgaras', 'Sentadilla búlgara', 'Estocada búlgara', 'Bulgarian split squat'],
    muscles: [muscle('Cuádriceps', 1), muscle('Glúteos', 0.9), muscle('Isquiotibiales', 0.45), muscle('Aductores', 0.4), muscle('Gemelos', 0.3)],
    mistakes: [
      mistake('knees', 'knees', 'Rodilla hacia adentro'),
      mistake('lean', 'torso', 'Volcar el torso sobre la pierna'),
      mistake('half', 'knees', 'Bajar poco la rodilla de atrás'),
    ],
  },
]

const FILLER = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'los'])

/** Mismas palabras = misma clave, sin importar orden, tildes, plurales ni abreviaturas («c/m»). */
function nameKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\bc\/\s*m\b/g, ' mancuerna ')
    .replace(/\bc\/\s*b\b/g, ' barra ')
    .replace(/\bc\//g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !FILLER.has(w))
    .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
    .sort()
    .join(' ')
}

const BY_NAME = new Map(EXERCISES_3D.flatMap((e) => e.aliases.map((a) => [nameKey(a), e] as const)))

export function findExercise3D(name: string | null | undefined): Exercise3D | null {
  return BY_NAME.get(nameKey(name ?? '')) ?? null
}
