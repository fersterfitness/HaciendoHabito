import { Navigate, useSearchParams } from 'react-router-dom'
import { TrainerResourcesPage } from '@/pages/training/TrainerResourcesPage'
import { Header } from '@/components/layout/Header'
import { MessagesTabsV2 } from '@/components/v2/MessagesTabsV2'
import { IS_V2 } from '@/lib/uiVersion'

/**
 * Feedback nov3: «Consultas semanales» dejó de existir. Las respuestas de cada alumno están en su ficha
 * (Progreso); «Enviar» y «Formularios» se fueron porque el chequeo diario es obligatorio en el link.
 * Queda Recursos como menú propio. `/feedback` redirige para no romper links viejos.
 */
export function FeedbackPage() {
  const [params] = useSearchParams()
  return <Navigate to={params.get('tab') === 'recursos' ? '/resources' : '/students'} replace />
}

/** Recursos: plantillas de texto y recordatorios de envío por WhatsApp. */
export function ResourcesPage() {
  return (
    <div>
      <Header title={IS_V2 ? 'Mensajes' : 'Recursos'} />
      {IS_V2 ? (
        <div className="px-4 pb-2 pt-4 lg:px-6">
          <MessagesTabsV2 />
        </div>
      ) : null}
      <TrainerResourcesPage embedded />
    </div>
  )
}
