import { useCallback, useEffect, useRef } from 'react'

/**
 * Guardado diferido de cambios parciales: junta todo lo que se tocó mientras espera y lo manda en un solo envío.
 * (Con un debounce común, tocar un segundo campo antes de que se guarde el primero hacía perder el primero.)
 * `flush` guarda ya lo pendiente: al salir de la celda, para que copiar tome siempre lo último escrito.
 */
export function usePatchSaver<P extends object>(onSave: (patch: P) => void, delay = 600) {
  const pending = useRef<P | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveRef = useRef(onSave)
  saveRef.current = onSave

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const patch = pending.current
    pending.current = null
    if (patch) saveRef.current(patch)
  }, [])

  const save = useCallback(
    (patch: P) => {
      pending.current = { ...pending.current, ...patch } as P
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(flush, delay)
    },
    [delay, flush],
  )

  // Si la fila se cierra con algo pendiente, se guarda en el momento.
  useEffect(() => flush, [flush])

  return { save, flush }
}
