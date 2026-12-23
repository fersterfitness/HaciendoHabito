import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { DEFAULT_QUESTIONS, normalizeQuestions, type FormQuestion } from '@/lib/marketplaceForm'
import type { QuestionnaireRequest } from '@/lib/students/questionnaire'

type Prof = { id: string; nombre: string; user_id: string | null; managed_by: string | null }

/** El perfil de la web propio de esta cuenta: el vinculado, si no el que lleva su nombre, si no el único que maneja. */
export function ownProfessional(list: Prof[], userId: string, userName: string): Prof | null {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  return list.find((p) => p.user_id === userId) ?? list.find((p) => norm(p.nombre) === norm(userName)) ?? (list.length === 1 ? list[0]! : null)
}

/** Preguntas del profesional y, si el alumno vino de la web, lo que contestó. */
export function useStudentQuestionnaire(studentId: string, userId: string | undefined, userName: string) {
  return useQuery({
    queryKey: ['marketplace', 'student-questionnaire', studentId, userId],
    enabled: Boolean(userId && studentId),
    staleTime: 30_000,
    queryFn: async (): Promise<{ questions: FormQuestion[]; request: QuestionnaireRequest | null }> => {
      const [reqRes, profRes] = await Promise.all([
        // Sin 20261223120000_solicitudes_alumno_y_avisos.sql no existe student_id: se sigue con los datos de la ficha.
        supabase
          .from('marketplace_requests')
          .select('form_respuestas, form_dia_pago, form_enviado_at')
          .eq('student_id', studentId)
          .not('form_enviado_at', 'is', null)
          .order('form_enviado_at', { ascending: false })
          .limit(1),
        supabase.from('marketplace_professionals').select('id, nombre, user_id, managed_by').or(`managed_by.eq.${userId},user_id.eq.${userId}`).order('created_at'),
      ])
      const request = reqRes.error ? null : ((reqRes.data?.[0] as QuestionnaireRequest | undefined) ?? null)
      const prof = ownProfessional((profRes.data ?? []) as Prof[], userId!, userName)
      if (!prof) return { questions: DEFAULT_QUESTIONS, request }
      const form = await supabase.from('marketplace_forms').select('preguntas').eq('professional_id', prof.id).maybeSingle()
      return { questions: normalizeQuestions((form.data as { preguntas?: unknown } | null)?.preguntas ?? null), request }
    },
  })
}
