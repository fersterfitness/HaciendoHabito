import { normalizePersonName } from '@/lib/personName'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { useStudents } from '@/hooks/useStudents'
import { Button } from '@/components/ui/Button'
import { Input, Textarea, Select } from '@/components/ui/Input'
import { FormSection } from '@/components/ui/FormSection'
import { STUDENT_LEVELS, STUDENT_STATUSES } from '@/lib/constants'
import { canonicalizeArgentinaStudentPhone, STUDENT_PHONE_FORMAT_HINT } from '@/lib/studentPhone'
import { FormErrorSummary } from '@/components/ui/FormErrorSummary'
import {
  emptyToNull,
  parseHeightCmFromInput,
  parseLocaleNumber,
  parseLocaleNumberOrNull,
} from '@/lib/formUtils'
import { useAuthStore } from '@/stores/authStore'
import { IS_V2 } from '@/lib/uiVersion'
import { cn } from '@/lib/utils'
import type { StudentPrefill } from '@/lib/marketplaceForm'
import type { Student } from '@/types/database'

const PHONE_HINT = `Formato: ${STUDENT_PHONE_FORMAT_HINT} (solo dígitos, +54, espacios entre bloques).`

const schema = z
  .object({
    full_name: z.string().min(2, 'Mínimo 2 caracteres').max(100),
    document_id: z.string().max(32).optional().or(z.literal('')),
    email: z.string().email('Email inválido').optional().or(z.literal('')),
    phone: z.string().optional().or(z.literal('')),
    birth_date: z.string().optional().or(z.literal('')),
    gender: z.enum(['M', 'F', 'otro']).optional().or(z.literal('')),
    gender_other: z.string().max(120).optional().or(z.literal('')),
    address: z.string().max(500).optional().or(z.literal('')),
    weight_kg: z.union([z.string(), z.number()]).optional().or(z.literal('')),
    height_cm: z.union([z.string(), z.number()]).optional().or(z.literal('')),
    level: z.enum(['inicial', 'intermedio', 'avanzado']),
    status: z.enum(['activo', 'inactivo', 'pausado', 'baja']),
    plan_end_date: z.string().optional().or(z.literal('')),
    training_since: z.enum(['never', 'less_than_1y', '1_to_3y', 'more_than_3y']).optional().or(z.literal('')),
    days_per_week: z.coerce.number().int().min(1).max(10).optional().or(z.literal('')),
    lifestyle: z.enum(['sedentary', 'light', 'active', 'very_active']).optional().or(z.literal('')),
    training_intensity: z.enum(['light', 'moderate', 'intense', 'very_intense']).optional().or(z.literal('')),
    session_duration: z.enum(['30', '60', '90', '120_plus']).optional().or(z.literal('')),
    equipment: z.enum(['none', 'home', 'gym_basic', 'gym_advanced']).optional().or(z.literal('')),
    main_goal: z.enum(['healthy_life', 'sport', 'cut_lean', 'bulk']).optional().or(z.literal('')),
    pathology: z.enum(['no', 'yes']).optional().or(z.literal('')),
    pathology_detail: z.string().max(2000).optional().or(z.literal('')),
    discomfort_exercises: z.string().max(2000).optional().or(z.literal('')),
    four_meals: z.enum(['yes', 'no', 'rarely']).optional().or(z.literal('')),
    sleep_hours: z.enum(['lt5', '5_6', '6_7', '8_plus']).optional().or(z.literal('')),
    supplements: z.enum(['yes', 'no']).optional().or(z.literal('')),
    notes: z.string().optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (!data.phone?.trim()) return
    if (!canonicalizeArgentinaStudentPhone(data.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: PHONE_HINT,
        path: ['phone'],
      })
    }
    if (data.weight_kg !== '' && data.weight_kg != null) {
      const n =
        typeof data.weight_kg === 'number'
          ? data.weight_kg
          : parseLocaleNumber(String(data.weight_kg))
      if (Number.isNaN(n)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Peso inválido. Usá coma o punto (ej: 67,5)',
          path: ['weight_kg'],
        })
      } else if (n < 20 || n > 400) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Peso entre 20 y 400 kg',
          path: ['weight_kg'],
        })
      }
    }
    if (data.height_cm !== '' && data.height_cm != null) {
      const cm = parseHeightCmFromInput(String(data.height_cm))
      if (cm == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Altura inválida. Ej: 175 cm o 1,75 m',
          path: ['height_cm'],
        })
      } else if (cm < 50 || cm > 250) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Altura entre 50 y 250 cm',
          path: ['height_cm'],
        })
      }
    }
  })

type FormValues = z.infer<typeof schema>

/** Listas opcionales sin elegir. Sin el '' el navegador marca la primera opción y se guarda como respuesta. */
const EMPTY_SELECTS = {
  gender: '',
  training_since: '',
  lifestyle: '',
  training_intensity: '',
  session_duration: '',
  equipment: '',
  main_goal: '',
  pathology: '',
  four_meals: '',
  sleep_hours: '',
  supplements: '',
} as const

export type StudentFormContentProps = {
  /** Si está definido, modo edición */
  studentId?: string
  onCancel: () => void
  /** id del alumno creado o actualizado */
  onSuccess: (id: string) => void
  /** `modal`: más ancho en columna doble, rejillas más aireadas */
  variant?: 'page' | 'modal'
  /** Alta desde una solicitud del marketplace: datos del cliente, respuestas, día de pago y cuota. */
  prefill?: StudentPrefill
}

export function StudentFormContent({
  studentId,
  onCancel,
  onSuccess,
  variant = 'page',
  prefill,
}: StudentFormContentProps) {
  const isEditing = !!studentId
  const role = useAuthStore((state) => state.profile?.role)
  const entitySingular = role === 'nutritionist' ? 'paciente' : 'alumno'
  /** El nutricionista no carga nivel ni datos de entrenamiento: quedan con su valor por defecto. */
  const isNutritionist = role === 'nutritionist'
  const { createStudent, updateStudent } = useStudents()
  /** Desde una solicitud, el alumno ya contestó el formulario del profesional: se piden solo los datos básicos. */
  const [showAll, setShowAll] = useState(!(IS_V2 && prefill && !isEditing))

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      level: 'inicial',
      status: 'activo',
      ...EMPTY_SELECTS,
      ...(prefill ? { full_name: prefill.full_name, email: prefill.email, phone: prefill.phone, birth_date: prefill.birth_date, notes: prefill.notes } : {}),
    },
  })

  /** Cuestionario guardado del alumno que se edita; `undefined` mientras no cargó. */
  const savedIntake = useRef<Student['intake_ferster'] | undefined>(undefined)

  const genderValue = useWatch({ control, name: 'gender' })
  const pathologyValue = useWatch({ control, name: 'pathology' })

  useEffect(() => {
    if (!isEditing || !studentId) return
    supabase
      .from('students')
      .select('*')
      .eq('id', studentId)
      .single()
      .then(({ data }) => {
        if (!data) return
        const fi = data.intake_ferster as Record<string, unknown> | null
        savedIntake.current = data.intake_ferster as Student['intake_ferster']
        reset({
          full_name: data.full_name,
          email: data.email ?? '',
          phone: data.phone ?? '',
          birth_date: data.birth_date ?? '',
          level: data.level,
          gender: data.gender ?? '',
          gender_other: (fi?.gender_other as string) ?? '',
          status: data.status,
          plan_end_date: data.plan_end_date ?? '',
          notes: data.notes ?? '',
          document_id: data.document_id ?? '',
          address: data.address ?? '',
          weight_kg: data.weight_kg ?? '',
          height_cm: data.height_cm ?? '',
          training_since: (fi?.training_since as FormValues['training_since']) ?? '',
          days_per_week: (fi?.days_per_week as number) ?? '',
          lifestyle: (fi?.lifestyle as FormValues['lifestyle']) ?? '',
          training_intensity: (fi?.training_intensity as FormValues['training_intensity']) ?? '',
          session_duration: (fi?.session_duration as FormValues['session_duration']) ?? '',
          equipment: (fi?.equipment as FormValues['equipment']) ?? '',
          main_goal: (fi?.main_goal as FormValues['main_goal']) ?? '',
          pathology: (fi?.pathology as FormValues['pathology']) ?? '',
          pathology_detail: (fi?.pathology_detail as string) ?? '',
          discomfort_exercises: (fi?.discomfort_exercises as string) ?? '',
          four_meals: (fi?.four_meals as FormValues['four_meals']) ?? '',
          sleep_hours: (fi?.sleep_hours as FormValues['sleep_hours']) ?? '',
          supplements: (fi?.supplements as FormValues['supplements']) ?? '',
        })
      })
  }, [studentId, isEditing, reset])

  async function onSubmit(values: FormValues) {
    let phoneCanon: string | null = null
    if (values.phone?.trim()) {
      const canon = canonicalizeArgentinaStudentPhone(values.phone)
      if (!canon) return
      phoneCanon = canon
    }

    const saved = savedIntake.current
    const hasIntake = !!(
      saved ||
      values.training_since ||
      values.lifestyle ||
      values.main_goal ||
      values.pathology
    )
    const intakeFerster = hasIntake
      ? {
          version: 1,
          // Al editar se conserva lo que este formulario no muestra (adjuntos, forma de pago).
          ...saved,
          training_since: values.training_since ?? '',
          days_per_week: Number(values.days_per_week) || 0,
          lifestyle: values.lifestyle ?? '',
          training_intensity: values.training_intensity ?? '',
          session_duration: values.session_duration ?? '',
          equipment: values.equipment ?? '',
          main_goal: values.main_goal ?? '',
          pathology: values.pathology ?? '',
          pathology_detail: emptyToNull(values.pathology_detail),
          discomfort_exercises: values.discomfort_exercises ?? '',
          four_meals: values.four_meals ?? '',
          sleep_hours: values.sleep_hours ?? '',
          supplements: values.supplements ?? '',
          gender_other: emptyToNull(values.gender_other),
          submitted_at: saved?.submitted_at ?? new Date().toISOString(),
        }
      : null

    const payload = {
      full_name: normalizePersonName(values.full_name),
      email: emptyToNull(values.email),
      phone: phoneCanon,
      birth_date: emptyToNull(values.birth_date),
      level: values.level,
      gender: values.gender || null,
      status: values.status,
      plan_end_date: emptyToNull(values.plan_end_date),
      notes: emptyToNull(values.notes),
      document_id: emptyToNull(values.document_id),
      address: emptyToNull(values.address),
      weight_kg:
        values.weight_kg !== '' && values.weight_kg != null
          ? parseLocaleNumberOrNull(String(values.weight_kg))
          : null,
      height_cm:
        values.height_cm !== '' && values.height_cm != null
          ? parseHeightCmFromInput(String(values.height_cm))
          : null,
      ...(!isEditing && prefill
        ? {
            payment_day_from: prefill.payment_day,
            payment_day_to: prefill.payment_day,
            ...(prefill.monthly_fee ? { monthly_fee_amount: prefill.monthly_fee } : {}),
          }
        : {}),
    }

    if (isEditing && studentId) {
      // Solo lo que se edita acá: la foto, el cuestionario nutricional y el acceso del alumno no se tocan.
      const result = await updateStudent(studentId, intakeFerster ? { ...payload, intake_ferster: intakeFerster } : payload)
      if (result) onSuccess(studentId)
    } else {
      const result = await createStudent({ ...payload, intake_ferster: intakeFerster, profile_id: null, intake_nutrition: null, avatar_path: null })
      if (result) onSuccess(result.id)
    }
  }

  const isModal = variant === 'modal'
  const g2 = isModal
    ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5'
    : 'grid grid-cols-2 gap-4'
  const secClass = isModal ? 'space-y-5' : undefined

  /** Layout página (una columna); el modal duplica el markup en dos columnas — mantener alineados. */
  const fields: ReactNode = (
    <>
      <FormSection title="Datos personales" className={secClass}>
        <Input
          label="Nombre completo"
          required
          placeholder="Ej: Juan Pérez"
          error={errors.full_name?.message}
          {...register('full_name')}
        />
        <div className={g2}>
          <Input
            label="Email"
            type="email"
            placeholder="juan@email.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <Input
            label="Teléfono"
            type="tel"
            placeholder={STUDENT_PHONE_FORMAT_HINT}
            hint={PHONE_HINT}
            autoComplete="tel"
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>
        <div className={g2}>
          <Input label="Fecha de nacimiento" type="date" {...register('birth_date')} />
          <Select
            label="Género"
            options={[
              { value: 'M', label: 'Masculino' },
              { value: 'F', label: 'Femenino' },
              { value: 'otro', label: 'Otro' },
            ]}
            placeholder="Seleccionar"
            {...register('gender')}
          />
        </div>
        {genderValue === 'otro' && (
          <Input
            label="Especificar género"
            placeholder="..."
            error={errors.gender_other?.message}
            {...register('gender_other')}
          />
        )}
        <div className={g2}>
          <Input
            label="Documento (DNI / Pasaporte)"
            placeholder="Ej: 38123456"
            error={errors.document_id?.message}
            {...register('document_id')}
          />
          <Input
            label="Dirección"
            placeholder="Calle, número, ciudad"
            error={errors.address?.message}
            {...register('address')}
          />
        </div>
        <div className={g2}>
          <Input
            label="Peso (kg)"
            type="text"
            inputMode="decimal"
            placeholder="Ej: 67,5"
            hint="Podés usar coma o punto decimal"
            error={errors.weight_kg?.message}
            {...register('weight_kg')}
          />
          <Input
            label="Altura (cm)"
            type="text"
            inputMode="decimal"
            placeholder="Ej: 175 o 1,75 m"
            hint="En cm o en metros (1,75 → 175 cm)"
            error={errors.height_cm?.message}
            {...register('height_cm')}
          />
        </div>
      </FormSection>

      <FormSection title="Estado y plan" className={secClass}>
        <div className={g2}>
          {isNutritionist ? null : (
          <Select
            label="Nivel"
            required
            options={STUDENT_LEVELS}
            error={errors.level?.message}
            {...register('level')}
          />
          )}
          <Select
            label="Estado"
            required
            options={STUDENT_STATUSES}
            error={errors.status?.message}
            {...register('status')}
          />
        </div>
        <Input
          label="Vencimiento del plan"
          type="date"
          hint="Opcional — se muestra en la lista como días restantes"
          {...register('plan_end_date')}
        />
      </FormSection>

      {isNutritionist ? null : (
      <FormSection title="Entrenamiento y objetivo" className={secClass}>
        <div className={g2}>
          <Select
            label="Experiencia entrenando"
            options={[
              { value: 'never', label: 'Nunca entrené' },
              { value: 'less_than_1y', label: 'Menos de 1 año' },
              { value: '1_to_3y', label: '1 a 3 años' },
              { value: 'more_than_3y', label: 'Más de 3 años' },
            ]}
            placeholder="Seleccionar"
            {...register('training_since')}
          />
          <Input
            label="Días por semana"
            type="number"
            placeholder="3"
            error={errors.days_per_week?.message}
            {...register('days_per_week')}
          />
        </div>
        <div className={g2}>
          <Select
            label="Estilo de vida"
            options={[
              { value: 'sedentary', label: 'Sedentario' },
              { value: 'light', label: 'Levemente activo' },
              { value: 'active', label: 'Activo' },
              { value: 'very_active', label: 'Muy activo' },
            ]}
            placeholder="Seleccionar"
            {...register('lifestyle')}
          />
          <Select
            label="Intensidad habitual"
            options={[
              { value: 'light', label: 'Suave' },
              { value: 'moderate', label: 'Moderada' },
              { value: 'intense', label: 'Intensa' },
              { value: 'very_intense', label: 'Muy intensa' },
            ]}
            placeholder="Seleccionar"
            {...register('training_intensity')}
          />
        </div>
        <div className={g2}>
          <Select
            label="Duración de sesión"
            options={[
              { value: '30', label: '30 min' },
              { value: '60', label: '1 hora' },
              { value: '90', label: '1 hora 30 min' },
              { value: '120_plus', label: '2 horas o más' },
            ]}
            placeholder="Seleccionar"
            {...register('session_duration')}
          />
          <Select
            label="Equipamiento disponible"
            options={[
              { value: 'none', label: 'Sin equipamiento' },
              { value: 'home', label: 'Casa (básico)' },
              { value: 'gym_basic', label: 'Gimnasio básico' },
              { value: 'gym_advanced', label: 'Gimnasio completo' },
            ]}
            placeholder="Seleccionar"
            {...register('equipment')}
          />
        </div>
        <Select
          label="Objetivo principal"
          options={[
            { value: 'healthy_life', label: 'Vida saludable' },
            { value: 'sport', label: 'Rendimiento deportivo' },
            { value: 'cut_lean', label: 'Bajar de peso / definir' },
            { value: 'bulk', label: 'Aumentar masa muscular' },
          ]}
          placeholder="Seleccionar"
          {...register('main_goal')}
        />
      </FormSection>
      )}

      <FormSection title="Salud y hábitos" className={secClass}>
        <Select
          label="¿Tiene patologías o toma medicación?"
          options={[
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Sí' },
          ]}
          placeholder="Seleccionar"
          {...register('pathology')}
        />
        {pathologyValue === 'yes' && (
          <Textarea
            label="Describir patología / medicación"
            placeholder="Descripción detallada..."
            error={errors.pathology_detail?.message}
            {...register('pathology_detail')}
          />
        )}
        <Textarea
          label="Molestias o ejercicios que no puede realizar"
          placeholder="Ej: dolor de rodilla, no puede hacer sentadillas..."
          {...register('discomfort_exercises')}
        />
        <div className={g2}>
          <Select
            label="¿Hace 4 comidas al día?"
            options={[
              { value: 'yes', label: 'Sí, siempre' },
              { value: 'rarely', label: 'A veces' },
              { value: 'no', label: 'No' },
            ]}
            placeholder="Seleccionar"
            {...register('four_meals')}
          />
          <Select
            label="Horas de sueño"
            options={[
              { value: 'lt5', label: 'Menos de 5 hs' },
              { value: '5_6', label: '5 a 6 hs' },
              { value: '6_7', label: '6 a 7 hs' },
              { value: '8_plus', label: '8 hs o más' },
            ]}
            placeholder="Seleccionar"
            {...register('sleep_hours')}
          />
        </div>
        <Select
          label="¿Toma suplementos?"
          options={[
            { value: 'yes', label: 'Sí' },
            { value: 'no', label: 'No' },
          ]}
          placeholder="Seleccionar"
          {...register('supplements')}
        />
      </FormSection>

      <FormSection title="Observaciones" className={secClass}>
        <Textarea
          label="Notas internas"
          placeholder="Información adicional, restricciones, recordatorios..."
          {...register('notes')}
        />
      </FormSection>
    </>
  )

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className={cn(isModal ? 'space-y-8' : 'space-y-6')}
    >
      <FormErrorSummary errors={errors} />

      {!showAll ? (
        <div className="space-y-8">
          <FormSection title="Datos personales" className={secClass}>
            <div className={g2}>
              <Input label="Nombre completo" required error={errors.full_name?.message} {...register('full_name')} />
              <Input label="Teléfono" type="tel" placeholder={STUDENT_PHONE_FORMAT_HINT} hint={PHONE_HINT} error={errors.phone?.message} {...register('phone')} />
              <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
              <Select
                label="Género"
                options={[
                  { value: 'M', label: 'Masculino' },
                  { value: 'F', label: 'Femenino' },
                  { value: 'otro', label: 'Otro' },
                ]}
                placeholder="Seleccionar"
                {...register('gender')}
              />
            </div>
          </FormSection>
          <FormSection title="Lo que contestó en la web" className={secClass}>
            <Textarea label="Notas internas" className="min-h-[16rem]" {...register('notes')} />
          </FormSection>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            Cargar más datos (opcional)
          </Button>
        </div>
      ) : isModal ? (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-16 xl:gap-x-20 lg:items-start">
          <div className="flex min-w-0 flex-col gap-10">
            <FormSection title="Datos personales" className={secClass}>
              <Input
                label="Nombre completo"
                required
                placeholder="Ej: Juan Pérez"
                error={errors.full_name?.message}
                {...register('full_name')}
              />
              <div className={g2}>
                <Input
                  label="Email"
                  type="email"
                  placeholder="juan@email.com"
                  error={errors.email?.message}
                  {...register('email')}
                />
                <Input
                  label="Teléfono"
                  type="tel"
                  placeholder={STUDENT_PHONE_FORMAT_HINT}
                  hint={PHONE_HINT}
                  autoComplete="tel"
                  error={errors.phone?.message}
                  {...register('phone')}
                />
              </div>
              <div className={g2}>
                <Input label="Fecha de nacimiento" type="date" {...register('birth_date')} />
                <Select
                  label="Género"
                  options={[
                    { value: 'M', label: 'Masculino' },
                    { value: 'F', label: 'Femenino' },
                    { value: 'otro', label: 'Otro' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('gender')}
                />
              </div>
              {genderValue === 'otro' && (
                <Input
                  label="Especificar género"
                  placeholder="..."
                  error={errors.gender_other?.message}
                  {...register('gender_other')}
                />
              )}
              <div className={g2}>
                <Input
                  label="Documento (DNI / Pasaporte)"
                  placeholder="Ej: 38123456"
                  error={errors.document_id?.message}
                  {...register('document_id')}
                />
                <Input
                  label="Dirección"
                  placeholder="Calle, número, ciudad"
                  error={errors.address?.message}
                  {...register('address')}
                />
              </div>
              <div className={g2}>
                <Input
                  label="Peso (kg)"
                  type="text"
                  inputMode="decimal"
                  placeholder="Ej: 67,5"
                  hint="Podés usar coma o punto decimal"
                  error={errors.weight_kg?.message}
                  {...register('weight_kg')}
                />
                <Input
                  label="Altura (cm)"
                  type="text"
                  inputMode="decimal"
                  placeholder="Ej: 175 o 1,75 m"
                  hint="En cm o en metros (1,75 → 175 cm)"
                  error={errors.height_cm?.message}
                  {...register('height_cm')}
                />
              </div>
            </FormSection>

            <FormSection title="Estado y plan" className={secClass}>
              <div className={g2}>
                {isNutritionist ? null : (
                <Select
                  label="Nivel"
                  required
                  options={STUDENT_LEVELS}
                  error={errors.level?.message}
                  {...register('level')}
                />
                )}
                <Select
                  label="Estado"
                  required
                  options={STUDENT_STATUSES}
                  error={errors.status?.message}
                  {...register('status')}
                />
              </div>
              <Input
                label="Vencimiento del plan"
                type="date"
                hint="Opcional — se muestra en la lista como días restantes"
                {...register('plan_end_date')}
              />
            </FormSection>
          </div>

          <div className="flex min-w-0 flex-col gap-10">
            {isNutritionist ? null : (
            <FormSection title="Entrenamiento y objetivo" className={secClass}>
              <div className={g2}>
                <Select
                  label="Experiencia entrenando"
                  options={[
                    { value: 'never', label: 'Nunca entrené' },
                    { value: 'less_than_1y', label: 'Menos de 1 año' },
                    { value: '1_to_3y', label: '1 a 3 años' },
                    { value: 'more_than_3y', label: 'Más de 3 años' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('training_since')}
                />
                <Input
                  label="Días por semana"
                  type="number"
                  placeholder="3"
                  error={errors.days_per_week?.message}
                  {...register('days_per_week')}
                />
              </div>
              <div className={g2}>
                <Select
                  label="Estilo de vida"
                  options={[
                    { value: 'sedentary', label: 'Sedentario' },
                    { value: 'light', label: 'Levemente activo' },
                    { value: 'active', label: 'Activo' },
                    { value: 'very_active', label: 'Muy activo' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('lifestyle')}
                />
                <Select
                  label="Intensidad habitual"
                  options={[
                    { value: 'light', label: 'Suave' },
                    { value: 'moderate', label: 'Moderada' },
                    { value: 'intense', label: 'Intensa' },
                    { value: 'very_intense', label: 'Muy intensa' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('training_intensity')}
                />
              </div>
              <div className={g2}>
                <Select
                  label="Duración de sesión"
                  options={[
                    { value: '30', label: '30 min' },
                    { value: '60', label: '1 hora' },
                    { value: '90', label: '1 hora 30 min' },
                    { value: '120_plus', label: '2 horas o más' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('session_duration')}
                />
                <Select
                  label="Equipamiento disponible"
                  options={[
                    { value: 'none', label: 'Sin equipamiento' },
                    { value: 'home', label: 'Casa (básico)' },
                    { value: 'gym_basic', label: 'Gimnasio básico' },
                    { value: 'gym_advanced', label: 'Gimnasio completo' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('equipment')}
                />
              </div>
              <Select
                label="Objetivo principal"
                options={[
                  { value: 'healthy_life', label: 'Vida saludable' },
                  { value: 'sport', label: 'Rendimiento deportivo' },
                  { value: 'cut_lean', label: 'Bajar de peso / definir' },
                  { value: 'bulk', label: 'Aumentar masa muscular' },
                ]}
                placeholder="Seleccionar"
                {...register('main_goal')}
              />
            </FormSection>
            )}

            <FormSection title="Salud y hábitos" className={secClass}>
              <Select
                label="¿Tiene patologías o toma medicación?"
                options={[
                  { value: 'no', label: 'No' },
                  { value: 'yes', label: 'Sí' },
                ]}
                placeholder="Seleccionar"
                {...register('pathology')}
              />
              {pathologyValue === 'yes' && (
                <Textarea
                  label="Describir patología / medicación"
                  placeholder="Descripción detallada..."
                  error={errors.pathology_detail?.message}
                  {...register('pathology_detail')}
                />
              )}
              <Textarea
                label="Molestias o ejercicios que no puede realizar"
                placeholder="Ej: dolor de rodilla, no puede hacer sentadillas..."
                {...register('discomfort_exercises')}
              />
              <div className={g2}>
                <Select
                  label="¿Hace 4 comidas al día?"
                  options={[
                    { value: 'yes', label: 'Sí, siempre' },
                    { value: 'rarely', label: 'A veces' },
                    { value: 'no', label: 'No' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('four_meals')}
                />
                <Select
                  label="Horas de sueño"
                  options={[
                    { value: 'lt5', label: 'Menos de 5 hs' },
                    { value: '5_6', label: '5 a 6 hs' },
                    { value: '6_7', label: '6 a 7 hs' },
                    { value: '8_plus', label: '8 hs o más' },
                  ]}
                  placeholder="Seleccionar"
                  {...register('sleep_hours')}
                />
              </div>
              <Select
                label="¿Toma suplementos?"
                options={[
                  { value: 'yes', label: 'Sí' },
                  { value: 'no', label: 'No' },
                ]}
                placeholder="Seleccionar"
                {...register('supplements')}
              />
            </FormSection>

            <FormSection title="Observaciones" className={secClass}>
              <Textarea
                label="Notas internas"
                placeholder="Información adicional, restricciones, recordatorios..."
                {...register('notes')}
              />
            </FormSection>
          </div>
        </div>
      ) : (
        fields
      )}

      <div
        className={cn(
          'flex gap-3 pt-2',
          isModal && 'border-t border-surface-border/70 pt-6',
        )}
      >
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="gradientSecondary" className="flex-1" loading={isSubmitting}>
          {isEditing ? 'Guardar cambios' : `Crear ${entitySingular}`}
        </Button>
      </div>
    </form>
  )
}
