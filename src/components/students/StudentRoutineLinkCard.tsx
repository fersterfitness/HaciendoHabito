import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, ExternalLink, Link2, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/stores/authStore'
import { copyWhatsAppMessage } from '@/lib/whatsapp'
import { ensureRoutineShareToken, findRoutineShareToken, ROUTINE_SHARE_CHANGED, sharedRoutinePreviewUrl, sharedRoutineUrl } from '@/lib/routine/sharedRoutine'

/** The student's stable public link stays visible above every tab in their profile. */
export function StudentRoutineLinkCard({ studentId, hideUrl = false }: { studentId: string; /** Sin mostrar la dirección larga. */ hideUrl?: boolean }) {
  const ownerId = useAuthStore((s) => s.user?.id)
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)
  const load = useCallback(async () => {
    const version = ++request.current
    if (!ownerId) { setLoading(false); return }
    setError(null)
    try {
      const next = await findRoutineShareToken(ownerId, studentId)
      if (version === request.current) setToken(next)
    } catch (e) {
      if (version === request.current) {
        setToken(null)
        setError(e instanceof Error ? e.message : 'No se pudo cargar el enlace')
      }
    } finally {
      if (version === request.current) setLoading(false)
    }
  }, [ownerId, studentId])

  useEffect(() => {
    setToken(null)
    setLoading(true)
    void load()
    const refresh = () => { void load() }
    window.addEventListener(ROUTINE_SHARE_CHANGED, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      request.current++
      window.removeEventListener(ROUTINE_SHARE_CHANGED, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [load])

  async function create() {
    if (!ownerId) return
    setCreating(true)
    try {
      await ensureRoutineShareToken(ownerId, studentId)
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo crear el enlace')
    } finally { setCreating(false) }
  }

  const url = token ? sharedRoutineUrl(token) : null
  return (
    <section aria-label="Enlace de la rutina del alumno" className="rounded-2xl border border-surface-border bg-surface-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-elevated text-ink-primary"><Link2 className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink-primary">Rutina del alumno · enlace web</h2>
            {url && !hideUrl ? (
              <a href={url} target="_blank" rel="noopener noreferrer" title="El mismo enlace, siempre actualizado. No vence por fecha; generar uno nuevo invalida el anterior." className="mt-0.5 block truncate text-xs text-ink-muted underline-offset-4 hover:text-ink-secondary hover:underline">{url}</a>
            ) : (
              <p className="mt-0.5 text-xs text-ink-muted">El mismo enlace, siempre actualizado. No vence por fecha.</p>
            )}
          </div>
        </div>
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-ink-muted" aria-label="Cargando enlace" /> : url ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="primary" size="sm"><a href={token ? sharedRoutinePreviewUrl(token) : url} target="_blank" rel="noopener noreferrer" title="Vista previa para vos: sin chequeo obligatorio y sin guardar nada en los datos del alumno."><ExternalLink className="h-3.5 w-3.5" aria-hidden /> Ver como alumno</a></Button>
            <Button type="button" variant="secondary" size="sm" icon={<Copy className="h-3.5 w-3.5" aria-hidden />} onClick={() => void copyWhatsAppMessage(url).then((ok) => ok ? toast.success('Enlace copiado') : toast.error('No se pudo copiar. Seleccioná el enlace y copialo.'))}>Copiar enlace</Button>
          </div>
        ) : error ? (
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>Reintentar</Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" loading={creating} disabled={!ownerId} onClick={() => void create()}>Crear enlace del alumno</Button>
        )}
      </div>
      {error ? <p role="alert" className="mt-2 text-xs text-status-expired">{error}</p> : null}
    </section>
  )
}
