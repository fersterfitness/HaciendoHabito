import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { useQueryClient } from '@tanstack/react-query'
import { Flag, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { AvatarV2 } from '@/components/v2/ui'
import { groupNotices, NOTICE_LABEL, type Notice } from '@/lib/dashboard/notices'
import { useDialogLayer } from '@/lib/dialogLayer'
import { markUrgentMessageRead, type UrgentMessage } from '@/lib/routine/studentTrainingLog'
import { buildWhatsAppDirectUrl, buildWhatsAppUrl, normalizePhoneForWhatsApp } from '@/lib/whatsapp'

/** Marca como vistos los mensajes de alumnos y los saca de la lista al instante. */
export function useMarkMessagesRead(ownerId: string) {
  const qc = useQueryClient()
  return async (ids: string[]) => {
    if (!ids.length) return
    try {
      await Promise.all(ids.map(markUrgentMessageRead))
      qc.setQueryData<UrgentMessage[]>(['v2', 'urgent-messages', ownerId], (prev) => (prev ?? []).filter((m) => !ids.includes(m.id)))
    } catch {
      toast.error('No se pudo marcar como vista')
      void qc.invalidateQueries({ queryKey: ['v2', 'urgent-messages', ownerId] })
    }
  }
}

/** «⚑ 8 avisos» en la barra del Inicio. Al tocarla se abre el panel con los avisos agrupados por tipo. */
export function NoticesPill({
  notices,
  onSeen,
  onOpenStudent,
  onOpenRoutine,
}: {
  notices: Notice[]
  onSeen: (list: Notice[]) => void
  onOpenStudent: (studentId: string) => void
  onOpenRoutine: (routineId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const n = notices.length
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="rounded-full"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={n ? `${n} ${n === 1 ? 'aviso' : 'avisos'} de alumnos` : 'Avisos de alumnos: ninguno'}
        icon={<Flag className="h-3.5 w-3.5" aria-hidden />}
        onClick={() => setOpen(true)}
      >
        {n ? <span className="v2-count shrink-0 rounded-md px-1.5 text-2xs font-semibold leading-[18px] tabular-nums">{n}</span> : null}
        <span className="hidden sm:inline">{n === 1 ? 'aviso' : 'avisos'}</span>
      </Button>
      {open ? (
        <NoticesPanel
          notices={notices}
          onSeen={onSeen}
          onClose={() => setOpen(false)}
          onOpenStudent={(id) => {
            setOpen(false)
            onOpenStudent(id)
          }}
          onOpenRoutine={(id) => {
            setOpen(false)
            onOpenRoutine(id)
          }}
        />
      ) : null}
    </>
  )
}

function NoticesPanel({
  notices,
  onSeen,
  onClose,
  onOpenStudent,
  onOpenRoutine,
}: {
  notices: Notice[]
  onSeen: (list: Notice[]) => void
  onClose: () => void
  onOpenStudent: (studentId: string) => void
  onOpenRoutine: (routineId: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogLayer(true, onClose, ref)
  const groups = groupNotices(notices)

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-overlay-in bg-black/60" aria-hidden onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="avisos-titulo"
        tabIndex={-1}
        className="relative flex h-full w-full max-w-md flex-col border-l border-surface-border bg-surface-card shadow-pop focus:outline-none"
      >
        <header className="flex items-center gap-2 border-b border-surface-border px-4 py-3">
          <h2 id="avisos-titulo" className="text-base font-semibold text-ink-primary">
            Avisos de alumnos
          </h2>
          {notices.length ? <span className="v2-count rounded-md px-1.5 text-2xs font-semibold leading-[18px] tabular-nums">{notices.length}</span> : null}
          <span className="ml-auto">
            <IconButton size="md" label="Cerrar avisos" icon={<X className="h-4 w-4" />} onClick={onClose} />
          </span>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {groups.length === 0 ? <p className="px-4 py-12 text-center text-sm text-ink-muted">Ningún aviso sin ver. Cuando un alumno termine su semana o te escriba, aparece acá.</p> : null}
          {groups.map(({ group, items }) => (
            <section key={group} aria-label={NOTICE_LABEL[group]} className="border-b border-surface-border last:border-0">
              <div className="flex items-center gap-2 px-4 pb-1 pt-3.5">
                <h3 className="text-xs font-semibold text-ink-secondary">
                  {NOTICE_LABEL[group]} <span className="font-normal tabular-nums text-ink-muted">{items.length}</span>
                </h3>
                {items.length > 1 ? (
                  <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 text-2xs text-ink-muted" onClick={() => onSeen(items)}>
                    Marcar todas como vistas
                  </Button>
                ) : null}
              </div>
              <ul className="divide-y divide-surface-border px-4">
                {items.map((n) => (
                  <NoticeRow key={n.id} notice={n} onSeen={() => onSeen([n])} onOpenStudent={() => onOpenStudent(n.studentId)} onOpenRoutine={onOpenRoutine} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function NoticeRow({ notice: n, onSeen, onOpenStudent, onOpenRoutine }: { notice: Notice; onSeen: () => void; onOpenStudent: () => void; onOpenRoutine: (id: string) => void }) {
  const digits = normalizePhoneForWhatsApp(n.phone)
  const write = () => window.open(n.whatsapp ? buildWhatsAppUrl(digits!, n.whatsapp) : buildWhatsAppDirectUrl(digits!), '_blank', 'noopener')
  // Lo que escribió el alumno se responde; lo que hizo se revisa en su rutina.
  const answer = !!digits && (n.group === 'urgente' || !n.routineId)
  return (
    <li className="flex gap-3 py-3">
      <AvatarV2 name={n.studentName} path={n.avatar} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <Button type="button" variant="ghost" className="h-auto min-w-0 justify-start p-0 text-sm font-medium text-ink-primary hover:bg-transparent hover:underline [&>span]:min-w-0" onClick={onOpenStudent}>
            <span className="truncate">{n.studentName}</span>
          </Button>
          {n.at ? <span className="shrink-0 text-2xs text-ink-muted">{formatDistanceToNow(new Date(n.at), { addSuffix: true, locale: es })}</span> : null}
        </div>
        <p className="mt-0.5 whitespace-pre-line break-words text-xs text-ink-secondary">{n.text}</p>
        <div className="mt-2 flex items-center gap-1.5">
          {answer ? (
            <Button type="button" size="sm" variant="secondary" icon={<WhatsAppIcon className="h-3.5 w-3.5" />} onClick={write}>
              Responder
            </Button>
          ) : (
            <Button type="button" size="sm" variant="secondary" onClick={() => (n.routineId ? onOpenRoutine(n.routineId) : onOpenStudent())}>
              Revisar
            </Button>
          )}
          {!answer && digits ? <IconButton label={`Escribirle a ${n.studentName} por WhatsApp`} icon={<WhatsAppIcon className="h-4 w-4" />} onClick={write} /> : null}
          <Button type="button" size="sm" variant="ghost" className="ml-auto text-ink-muted" onClick={onSeen}>
            Vista
          </Button>
        </div>
      </div>
    </li>
  )
}
