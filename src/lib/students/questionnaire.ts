import {
  fersterEquipmentLabel,
  fersterGoalLabel,
  fersterIntensityLabel,
  fersterLifestyleLabel,
  fersterMealsLabel,
  fersterSessionLabel,
  fersterSleepLabel,
  fersterTrainingSinceLabel,
  studentGenderLabel,
} from '@/lib/fersterIntakeLabels'
import { PAY_DAY_QUESTION, payDayLabel, type FormAnswer, type FormQuestion } from '@/lib/marketplaceForm'
import { formatDate } from '@/lib/utils'
import type { Student } from '@/types/database'

/**
 * Cuestionario del alumno en la ficha y el dashboard. El que vino de la web muestra lo que contestó; el que
 * ya entrenaba, las mismas preguntas completadas con los datos de su ficha. Solo lee: no guarda nada.
 */

export type QuestionnaireStudent = Pick<
  Student,
  'birth_date' | 'weight_kg' | 'height_cm' | 'target_weight_kg' | 'gender' | 'document_id' | 'address' | 'email' | 'phone' | 'intake_ferster' | 'payment_day_from' | 'payment_day_to'
>

export interface QuestionnaireRequest {
  form_respuestas: FormAnswer[] | null
  form_dia_pago: string | null
  form_enviado_at: string | null
}

export interface QuestionnaireRow {
  pregunta: string
  /** Vacía: no hay dato. */
  respuesta: string
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function ageOn(birth: string, today: string): number {
  const [y, m, d] = birth.slice(0, 10).split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return ty! - y! - (tm! < m! || (tm === m && td! < d!) ? 1 : 0)
}

/** Lo que la ficha ya sabe sobre una pregunta escrita por el profesional; '' si no hay dato o no se reconoce. */
export function knownAnswer(pregunta: string, s: QuestionnaireStudent, today: string): string {
  const t = plain(pregunta)
  const i = s.intake_ferster
  const has = (re: RegExp) => re.test(t)

  if (has(/nacimiento|cumplean/)) return s.birth_date ? formatDate(s.birth_date.slice(0, 10)) : ''
  if (has(/\bedad\b|cuantos anos ten/)) return s.birth_date ? `${ageOn(s.birth_date, today)} años` : ''
  if (has(/peso (objetivo|ideal|deseado)/)) return s.target_weight_kg != null ? `${s.target_weight_kg} kg` : ''
  if (has(/objetivo|lograr|\bmeta\b/)) return i?.main_goal ? fersterGoalLabel(i.main_goal) : ''
  if (has(/lesion|dolor|molestia|salud|patolog|medicacion|enfermedad/)) {
    const out: string[] = []
    if (i?.pathology) out.push(`Patología o medicación: ${i.pathology === 'yes' ? `Sí${i.pathology_detail ? ` — ${i.pathology_detail}` : ''}` : 'No'}`)
    if (i?.discomfort_exercises?.trim()) out.push(`Ejercicios incómodos o que no puede realizar: ${i.discomfort_exercises.trim()}`)
    return out.join('\n')
  }
  if (has(/incomod|ejercicios? que no/)) return i?.discomfort_exercises?.trim() ?? ''
  if (has(/(dias|veces).*semana/)) return i?.days_per_week ? `${i.days_per_week} por semana` : ''
  if (has(/suplement/)) return i?.supplements ? (i.supplements === 'yes' ? 'Sí' : 'No') : ''
  if (has(/cuatro comidas|4 comidas/)) return i?.four_meals ? fersterMealsLabel(i.four_meals) : ''
  if (has(/horas.*(dormi|sueno)|cuanto dormi/)) return i?.sleep_hours ? fersterSleepLabel(i.sleep_hours) : ''
  if (has(/(tiempo|duracion|cuanto).*(sesion|entrenamiento)/)) return i?.session_duration ? fersterSessionLabel(i.session_duration) : ''
  if (has(/(cuanto|desde cuando).*entren|experiencia|antiguedad/)) return i?.training_since ? fersterTrainingSinceLabel(i.training_since) : ''
  if (has(/intensidad/)) return i?.training_intensity ? fersterIntensityLabel(i.training_intensity) : ''
  if (has(/estilo de vida|sedentari/)) return i?.lifestyle ? fersterLifestyleLabel(i.lifestyle) : ''
  if (has(/equipo|equipamiento|donde.*entren/)) return i?.equipment ? fersterEquipmentLabel(i.equipment) : ''
  if (has(/\bpeso\b|cuanto pesas/)) return s.weight_kg != null ? `${s.weight_kg} kg` : ''
  if (has(/altura|estatura|cuanto medis/)) return s.height_cm != null ? `${s.height_cm} cm` : ''
  if (has(/genero|\bsexo\b/)) return studentGenderLabel(s.gender, i?.gender_other)
  if (has(/\bdni\b|documento/)) return s.document_id?.trim() ?? ''
  if (has(/direccion|domicilio/)) return s.address?.trim() ?? ''
  if (has(/\be-?mail\b|correo/)) return s.email?.trim() ?? ''
  if (has(/telefono|whatsapp|celular/)) return s.phone?.trim() ?? ''
  return ''
}

function studentPayDay(s: QuestionnaireStudent): string {
  const day = s.payment_day_to ?? s.payment_day_from
  return day ? payDayLabel(day > 28 ? 'ultimo' : String(day)) : ''
}

export function buildQuestionnaire(
  student: QuestionnaireStudent,
  questions: FormQuestion[],
  request: QuestionnaireRequest | null,
  today: string,
): { rows: QuestionnaireRow[]; answeredAt: string | null } {
  const answeredAt = request?.form_enviado_at ?? null
  const base: QuestionnaireRow[] = answeredAt
    ? (request?.form_respuestas ?? []).map((a) => ({ pregunta: a.pregunta, respuesta: a.respuesta.trim() }))
    : questions.map((q) => ({ pregunta: q.texto, respuesta: '' }))
  const rows = base.map((r) => ({ ...r, respuesta: r.respuesta || knownAnswer(r.pregunta, student, today) }))
  rows.push({ pregunta: PAY_DAY_QUESTION, respuesta: (answeredAt && payDayLabel(request?.form_dia_pago)) || studentPayDay(student) })
  return { rows, answeredAt }
}
