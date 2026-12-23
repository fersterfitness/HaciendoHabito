import { describe, expect, it } from 'vitest'
import { DEFAULT_QUESTIONS } from '@/lib/marketplaceForm'
import type { FersterIntakeStored } from '@/types/database'
import { buildQuestionnaire, knownAnswer, type QuestionnaireStudent } from './questionnaire'

const empty: QuestionnaireStudent = {
  birth_date: null, weight_kg: null, height_cm: null, target_weight_kg: null, gender: null, document_id: null,
  address: null, email: null, phone: null, intake_ferster: null, payment_day_from: null, payment_day_to: null,
}
const old: QuestionnaireStudent = {
  ...empty,
  birth_date: '1980-12-24',
  weight_kg: 95,
  payment_day_to: 31,
  intake_ferster: { main_goal: 'healthy_life', days_per_week: 3, pathology: 'no', discomfort_exercises: 'Ninguno' } as FersterIntakeStored,
}
const TODAY = '2026-12-23'

describe('cuestionario del alumno', () => {
  it('el que ya entrenaba: las preguntas nuevas con los datos de su ficha', () => {
    const { rows, answeredAt } = buildQuestionnaire(old, DEFAULT_QUESTIONS, null, TODAY)
    expect(answeredAt).toBeNull()
    expect(rows.map((r) => r.respuesta)).toEqual([
      '45 años',
      'Vida saludable',
      'Patología o medicación: No\nEjercicios incómodos o que no puede realizar: Ninguno',
      '3 por semana',
      'el último día del mes',
    ])
  })

  it('sin datos no inventa nada', () => {
    expect(buildQuestionnaire(empty, DEFAULT_QUESTIONS, null, TODAY).rows.every((r) => r.respuesta === '')).toBe(true)
  })

  it('el que vino de la web: lo que contestó manda sobre la ficha', () => {
    const { rows, answeredAt } = buildQuestionnaire(
      old,
      DEFAULT_QUESTIONS,
      { form_respuestas: [{ pregunta: 'Edad', respuesta: '30' }, { pregunta: 'Peso', respuesta: '' }], form_dia_pago: '5', form_enviado_at: '2026-12-21T10:00:00Z' },
      TODAY,
    )
    expect(answeredAt).toBe('2026-12-21T10:00:00Z')
    expect(rows.map((r) => r.respuesta)).toEqual(['30', '95 kg', 'el día 5 de cada mes'])
  })

  it('reconoce preguntas escritas de otra forma y deja vacías las que no', () => {
    expect(knownAnswer('¿Cuál es tu fecha de nacimiento?', old, TODAY)).toBe('24/12/1980')
    expect(knownAnswer('¿Qué te gustaría LOGRAR?', old, TODAY)).toBe('Vida saludable')
    expect(knownAnswer('¿Cuál es tu color favorito?', old, TODAY)).toBe('')
  })
})
