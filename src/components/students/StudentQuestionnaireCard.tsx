import { format } from 'date-fns'
import { ClipboardList } from 'lucide-react'
import { useStudentQuestionnaire } from '@/data/studentQuestionnaire'
import { buildQuestionnaire } from '@/lib/students/questionnaire'
import { cn, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import type { Student } from '@/types/database'

/** v2 · Cuestionario del profesional con lo que contestó el alumno o, si ya entrenaba, con los datos de su ficha. */
export function StudentQuestionnaireCard({ student }: { student: Student }) {
  const user = useAuthStore((s) => s.user)
  const profile = useAuthStore((s) => s.profile)
  const q = useStudentQuestionnaire(student.id, user?.id, profile?.full_name ?? '')
  if (!q.data) return null
  const { rows, answeredAt } = buildQuestionnaire(student, q.data.questions, q.data.request, format(new Date(), 'yyyy-MM-dd'))

  return (
    <section aria-labelledby="cuestionario-alumno" className="rounded-2xl border border-surface-border bg-surface-card p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
        <div>
          <h3 id="cuestionario-alumno" className="text-sm font-semibold text-ink-primary">
            Cuestionario
          </h3>
          <p className="text-xs text-ink-muted">
            {answeredAt ? `Lo completó el ${formatDate(answeredAt)}` : 'Completado con los datos que ya estaban en su ficha'}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map((r, i) => (
          <div key={i} className="min-w-0 rounded-xl bg-surface-elevated/60 px-3.5 py-2.5">
            <dt className="text-xs text-ink-muted">{r.pregunta}</dt>
            <dd className={cn('mt-0.5 whitespace-pre-line break-words text-sm', r.respuesta ? 'font-medium text-ink-primary first-letter:uppercase' : 'text-ink-muted')}>
              {r.respuesta || 'Sin dato'}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
