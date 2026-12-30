import { Coffee, Send } from 'lucide-react'
import { SegmentedControl } from '@/components/ui/SegmentedControl'

/** «Mensajes»: lo que se manda por WhatsApp a los alumnos, en un solo menú. */
export function MessagesTabsV2() {
  return (
    <SegmentedControl
      ariaLabel="Tipo de mensaje"
      fullWidth
      className="max-w-md"
      items={[
        { id: 'recursos', to: '/resources', label: 'Recursos', icon: Send },
        { id: 'contexto', to: '/contexto', label: 'Saliendo de contexto', icon: Coffee },
      ]}
    />
  )
}
