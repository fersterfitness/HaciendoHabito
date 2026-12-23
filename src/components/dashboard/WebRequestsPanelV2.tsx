import { useQuery } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { Inbox } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { fetchNewWebRequests } from '@/data/marketplace'

/** v2 · Inicio: solicitudes de la web sin responder. Quedan hasta que se contactan, aceptan o descartan. */
export function WebRequestsPanelV2({ userId, onOpen }: { userId: string; onOpen: (requestId: string) => void }) {
  const q = useQuery({
    queryKey: ['marketplace', 'new-requests', userId],
    queryFn: () => fetchNewWebRequests(userId),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
  const list = q.data ?? []
  if (list.length === 0) return null

  return (
    <section aria-labelledby="solicitudes-web" className="rounded-2xl border border-surface-border bg-surface-card">
      <h2 id="solicitudes-web" className="flex items-center gap-2 px-4 pt-3.5 text-sm font-semibold text-ink-primary">
        <Inbox className="h-4 w-4 text-ink-secondary" aria-hidden />
        {list.length === 1 ? 'Nueva solicitud de la web' : `${list.length} solicitudes nuevas de la web`}
      </h2>
      <ul className="divide-y divide-surface-border px-4 pb-1">
        {list.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink-primary">{r.cliente_nombre}</p>
              <p className="text-xs text-ink-secondary">
                {r.plan_titulo} con {r.profesional} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true, locale: es })}
              </p>
            </div>
            <Button size="sm" onClick={() => onOpen(r.id)}>
              Ver solicitud
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
