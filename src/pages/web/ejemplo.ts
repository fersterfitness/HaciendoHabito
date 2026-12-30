import type { MarketplaceDirectoryRow, MarketplacePlan } from '@/lib/marketplace'

/**
 * Contenido de EJEMPLO de la web nueva (/web-nueva). Nombres, planes y precios inventados.
 * Usa las mismas formas que la base (`marketplace_directory` y `marketplace_plans`): cuando esté el contenido real,
 * alcanza con reemplazar estas dos listas por `useDirectory` y `usePublicProfessional`.
 */
export type WebProfessional = Pick<MarketplaceDirectoryRow, 'id' | 'slug' | 'nombre' | 'rol' | 'especialidades' | 'modalidad' | 'ubicacion' | 'foto_url'> & {
  bio: string
  enfoque: string
  planes: Pick<MarketplacePlan, 'id' | 'titulo' | 'precio' | 'duracion' | 'incluye'>[]
}

const plan = (id: string, titulo: string, precio: number, incluye: string[]): WebProfessional['planes'][number] => ({ id, titulo, precio, duracion: 'mensual', incluye })

export const PROFESIONALES_EJEMPLO: WebProfessional[] = [
  {
    id: 'e1', slug: 'martin-ejemplo', nombre: 'Martín Ejemplo', rol: 'entrenador', especialidades: ['Fuerza', 'Hipertrofia'], modalidad: ['online'], ubicacion: 'Buenos Aires', foto_url: null,
    bio: 'Rutinas de fuerza para gente que trabaja, estudia y quiere progresar con tres o cuatro días por semana.',
    enfoque: 'Pocos ejercicios, bien hechos, y una progresión que se entiende.',
    planes: [
      plan('e1a', 'Plan base', 40000, ['Rutina mensual en la app', 'Ajustes una vez por mes', 'Consultas por WhatsApp']),
      plan('e1b', 'Plan seguimiento', 55000, ['Todo lo del plan base', 'Corrección de técnica por video', 'Devolución todas las semanas']),
    ],
  },
  {
    id: 'e2', slug: 'carla-modelo', nombre: 'Carla Modelo', rol: 'entrenador', especialidades: ['Running', 'Funcional'], modalidad: ['online', 'presencial'], ubicacion: 'La Plata', foto_url: null,
    bio: 'Acompaña a quienes corren su primera carrera y a quienes quieren bajar su marca sin lesionarse.',
    enfoque: 'Primero la constancia, después el ritmo.',
    planes: [
      plan('e2a', 'Primeros 10K', 38000, ['Plan de carrera semanal', 'Fuerza para corredores', 'Consultas por WhatsApp']),
      plan('e2b', 'Media maratón', 52000, ['Plan de carrera semanal', 'Fuerza para corredores', 'Una videollamada por mes']),
    ],
  },
  {
    id: 'e3', slug: 'lucia-muestra', nombre: 'Lucía Muestra', rol: 'nutricionista', especialidades: ['Nutrición deportiva', 'Hábitos'], modalidad: ['online'], ubicacion: 'Rosario', foto_url: null,
    bio: 'Planes de alimentación que se cocinan con lo que hay en casa y se sostienen los fines de semana.',
    enfoque: 'Sin alimentos prohibidos. Con un orden que se puede repetir.',
    planes: [
      plan('e3a', 'Consulta y plan', 30000, ['Consulta inicial', 'Plan de alimentación', 'Lista de compras']),
      plan('e3b', 'Seguimiento mensual', 45000, ['Todo lo de Consulta y plan', 'Control cada 15 días', 'Cambios al plan cuando haga falta']),
    ],
  },
  {
    id: 'e4', slug: 'diego-prueba', nombre: 'Diego Prueba', rol: 'nutricionista', especialidades: ['Antropometría', 'Composición corporal'], modalidad: ['presencial'], ubicacion: 'Lomas de Zamora', foto_url: null,
    bio: 'Mediciones para saber qué está cambiando de verdad, más allá del número de la balanza.',
    enfoque: 'Medir, explicar y decidir juntos el próximo paso.',
    planes: [plan('e4a', 'Antropometría y plan', 48000, ['Medición completa', 'Informe explicado', 'Plan de alimentación'])],
  },
  {
    id: 'e5', slug: 'paula-muestra', nombre: 'Paula Muestra', rol: 'psicologo', especialidades: ['Competencia', 'Motivación'], modalidad: ['online'], ubicacion: 'Córdoba', foto_url: null,
    bio: 'Trabaja con deportistas que se frenan antes de competir y con quienes siempre abandonan al segundo mes.',
    enfoque: 'Herramientas concretas para usar en la semana.',
    planes: [plan('e5a', 'Cuatro sesiones', 60000, ['Una sesión por semana', 'Ejercicios entre sesiones'])],
  },
  {
    id: 'e6', slug: 'nico-ejemplo', nombre: 'Nico Ejemplo', rol: 'kinesiologo', especialidades: ['Vuelta al deporte', 'Rodilla'], modalidad: ['presencial'], ubicacion: 'Lanús', foto_url: null,
    bio: 'Para volver a entrenar después de una lesión, coordinando las cargas con tu entrenador.',
    enfoque: 'Volver de a poco y sin miedo al movimiento.',
    planes: [plan('e6a', 'Vuelta al entrenamiento', 50000, ['Evaluación', 'Plan de ejercicios', 'Control a los 15 días'])],
  },
]

/** Lugares para material real y autorizado. No se inventan testimonios. */
export const HISTORIAS_EJEMPLO = [
  { id: 'h1', tipo: 'video' as const, titulo: 'Video de un alumno', detalle: 'Qué buscaba, cómo fue el acompañamiento y qué aprendió. Un minuto, grabado en vertical.' },
  { id: 'h2', tipo: 'foto' as const, titulo: 'Foto y una frase', detalle: 'Una frase dicha por la persona, con su nombre y su permiso.' },
  { id: 'h3', tipo: 'foto' as const, titulo: 'Un caso con contexto', detalle: 'De dónde partió, qué hizo cada profesional y cuánto tiempo llevó.' },
]
