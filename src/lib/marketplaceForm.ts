/**
 * Formulario propio de cada profesional (feedback nov19, tanda 6). El profesional arma sus preguntas; desde
 * cada solicitud le manda al cliente un link (`/f/:token`) para completarlo. La fecha de pago va siempre y
 * es obligatoria. Necesita 20261126120000_marketplace_formularios.sql.
 */

export const FORMS_MIGRATION = '20261126120000_marketplace_formularios.sql'

export type FormQuestionType = 'corta' | 'larga' | 'opciones' | 'si_no' | 'fecha'

export interface FormQuestion {
  id: string
  texto: string
  tipo: FormQuestionType
  /** Solo para `opciones`. */
  opciones: string[]
  obligatoria: boolean
}

export interface FormAnswer {
  pregunta: string
  respuesta: string
}

export const FORM_QUESTION_TYPES: { value: FormQuestionType; label: string }[] = [
  { value: 'corta', label: 'Respuesta corta' },
  { value: 'larga', label: 'Párrafo' },
  { value: 'opciones', label: 'Elegir una opción' },
  { value: 'si_no', label: 'Sí / No' },
  { value: 'fecha', label: 'Fecha' },
]

export const MAX_QUESTIONS = 30
export const MAX_QUESTION_LEN = 200
export const MAX_ANSWER_LEN = 1500

/** Preguntas con las que arranca un profesional que todavía no armó las suyas. */
export const DEFAULT_QUESTIONS: FormQuestion[] = [
  { id: 'edad', texto: 'Edad', tipo: 'corta', opciones: [], obligatoria: true },
  { id: 'objetivo', texto: '¿Cuál es tu objetivo principal?', tipo: 'larga', opciones: [], obligatoria: true },
  { id: 'lesiones', texto: '¿Tenés alguna lesión, dolor o problema de salud que debamos saber?', tipo: 'larga', opciones: [], obligatoria: true },
  { id: 'disponibilidad', texto: '¿Cuántos días por semana podés entrenar?', tipo: 'opciones', opciones: ['1 o 2', '3', '4', '5 o más'], obligatoria: false },
]

export const PAY_DAY_QUESTION = '¿Qué día del mes te parece más cómodo para realizar el abono mensual de tu plan?'

/** `'1'`…`'28'` o `'ultimo'`, igual que el formulario de inscripción. */
export const PAY_DAY_OPTIONS: { value: string; label: string }[] = [
  ...Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: `El ${i + 1}` })),
  { value: 'ultimo', label: 'El último día del mes' },
]

export function payDayLabel(v: string | null | undefined): string {
  if (!v) return ''
  return v === 'ultimo' ? 'el último día del mes' : `el día ${v} de cada mes`
}

let seq = 0
export function newQuestionId(): string {
  seq += 1
  return `q${Date.now().toString(36)}${seq}`
}

/** Lo que viene de la base, limpio. `null` (sin fila) → las preguntas de base. */
export function normalizeQuestions(raw: unknown): FormQuestion[] {
  if (!Array.isArray(raw)) return DEFAULT_QUESTIONS
  const out: FormQuestion[] = []
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') continue
    const texto = typeof r.texto === 'string' ? r.texto.trim().slice(0, MAX_QUESTION_LEN) : ''
    if (!texto) continue
    const tipo = FORM_QUESTION_TYPES.some((t) => t.value === r.tipo) ? (r.tipo as FormQuestionType) : 'corta'
    const opciones = Array.isArray(r.opciones)
      ? (r.opciones as unknown[]).filter((o): o is string => typeof o === 'string' && o.trim() !== '').map((o) => o.trim().slice(0, 80)).slice(0, 12)
      : []
    // «Elegir una opción» con menos de dos opciones no sirve: queda como respuesta corta.
    const finalTipo = tipo === 'opciones' && opciones.length < 2 ? 'corta' : tipo
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : newQuestionId(),
      texto,
      tipo: finalTipo,
      opciones: finalTipo === 'opciones' ? opciones : [],
      obligatoria: r.obligatoria === true,
    })
    if (out.length >= MAX_QUESTIONS) break
  }
  return out
}

/** Problemas al guardar las preguntas (vacío = se puede guardar). */
export function questionProblems(qs: FormQuestion[]): string[] {
  const out: string[] = []
  qs.forEach((q, i) => {
    if (!q.texto.trim()) out.push(`La pregunta ${i + 1} está vacía.`)
    if (q.tipo === 'opciones' && q.opciones.filter((o) => o.trim()).length < 2) out.push(`La pregunta ${i + 1} necesita al menos 2 opciones.`)
  })
  if (qs.length > MAX_QUESTIONS) out.push(`Se pueden cargar hasta ${MAX_QUESTIONS} preguntas.`)
  return out
}

/** Para guardar: sin espacios de más ni opciones vacías. */
export function cleanQuestions(qs: FormQuestion[]): FormQuestion[] {
  return qs.map((q) => ({
    ...q,
    texto: q.texto.trim().slice(0, MAX_QUESTION_LEN),
    opciones: q.tipo === 'opciones' ? q.opciones.map((o) => o.trim()).filter(Boolean).slice(0, 12) : [],
  }))
}

const isBirthQuestion = (texto: string) => /nacimiento/i.test(texto)

/** Fecha del calendario (`AAAA-MM-DD`) válida; la de nacimiento, además, entre 1900 y hoy. */
function validDate(q: FormQuestion, iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(iso))) return false
  return !isBirthQuestion(q.texto) || (iso >= '1900-01-01' && iso <= new Date().toLocaleDateString('sv'))
}

/** Errores del cliente al enviar, por id de pregunta (`pago` para el día de pago). */
export function answerErrors(qs: FormQuestion[], answers: Record<string, string>, payDay: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const q of qs) {
    const v = (answers[q.id] ?? '').trim()
    if (q.obligatoria && !v) out[q.id] = 'Completá esta pregunta.'
    else if (q.tipo === 'fecha' && v && !validDate(q, v)) out[q.id] = 'Revisá la fecha.'
  }
  if (!PAY_DAY_OPTIONS.some((o) => o.value === payDay)) out.pago = 'Elegí el día que te quede más cómodo.'
  return out
}

/** Lo que se guarda: la pregunta como texto, así no cambia si después el profesional la edita. Las fechas, dd/mm/aaaa. */
export function buildAnswers(qs: FormQuestion[], answers: Record<string, string>): FormAnswer[] {
  return qs.map((q) => {
    const v = (answers[q.id] ?? '').trim().slice(0, MAX_ANSWER_LEN)
    return { pregunta: q.texto, respuesta: q.tipo === 'fecha' ? v.split('-').reverse().join('/') : v }
  })
}

export function requestFormUrl(token: string): string {
  return `${window.location.origin}/f/${token}`
}

export function requestFormMessage(clientName: string, professionalName: string, token: string): string {
  const first = clientName.trim().split(/\s+/)[0] ?? ''
  return `Hola ${first}! Para arrancar con ${professionalName}, completá este formulario con tus datos (son unos minutos): ${requestFormUrl(token)}`
}

/** Lo que precarga «Crear alumno» desde una solicitud del marketplace. */
export interface StudentPrefill {
  full_name: string
  email: string
  phone: string
  /** `AAAA-MM-DD`, si contestó su fecha de nacimiento; si no, ''. */
  birth_date: string
  notes: string
  /** Día del mes (31 = último día), del formulario. */
  payment_day: number | null
  /** Solo si el plan es mensual. */
  monthly_fee: number | null
}

interface RequestForStudent {
  cliente_nombre: string
  cliente_email: string
  cliente_whatsapp: string
  plan_titulo: string
  plan_precio: number
  plan_duracion: string
  deporte: string
  objetivo: string
  form_respuestas?: FormAnswer[] | null
  form_dia_pago?: string | null
  /** Con 20261223120000 la ficha muestra las respuestas aparte, y no hace falta copiarlas a las notas. */
  student_id?: string | null
}

/** WhatsApp como lo escribe el cliente («11 2345-6789», «+54 9 11…») al formato de la ficha. Si no se reconoce, queda igual. */
function toStudentPhone(raw: string): string {
  const national = raw.replace(/\D/g, '').replace(/^(?:00)?54/, '').replace(/^9(?=\d{10}$)/, '').replace(/^0/, '')
  if (national.length !== 10) return raw.trim()
  const area = national.startsWith('11') ? 2 : 3
  return `+54 ${national.slice(0, area)} ${national.slice(area)}`
}

export function requestToStudentPrefill(r: RequestForStudent): StudentPrefill {
  const day = r.form_dia_pago === 'ultimo' ? 31 : Number(r.form_dia_pago)
  const lines = [r.deporte ? `Deporte: ${r.deporte}.` : '', r.objetivo ? `Objetivo: ${r.objetivo}` : ''].filter(Boolean)
  const answers = (r.form_respuestas ?? []).filter((a) => a.respuesta.trim())
  if (!('student_id' in r)) for (const a of answers) lines.push('', a.pregunta.trim(), a.respuesta.trim())
  const birth = answers.find((a) => isBirthQuestion(a.pregunta) && /^\d{2}\/\d{2}\/\d{4}$/.test(a.respuesta.trim()))
  return {
    full_name: r.cliente_nombre.trim(),
    email: r.cliente_email.trim(),
    phone: toStudentPhone(r.cliente_whatsapp),
    birth_date: birth ? birth.respuesta.trim().split('/').reverse().join('-') : '',
    notes: lines.join('\n').trim(),
    payment_day: Number.isInteger(day) && day >= 1 && day <= 31 ? day : null,
    monthly_fee: r.plan_duracion === 'mensual' && r.plan_precio > 0 ? r.plan_precio : null,
  }
}
