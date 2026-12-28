import { type PointerEvent, type RefObject, useRef } from 'react'

const CLOSE_PX = 110
const CLOSE_SPEED = 0.55

/** Arrastrar hacia abajo para cerrar, como los paneles del celular. Los manejadores van en la zona de agarre. */
export function useSheetDrag(sheetRef: RefObject<HTMLElement | null>, onClose: () => void) {
  const drag = useRef<{ y: number; time: number; dy: number } | null>(null)

  const move = (dy: number, settle: boolean) => {
    const sheet = sheetRef.current
    if (!sheet) return
    sheet.style.transition = settle ? '' : 'none'
    sheet.style.transform = dy ? `translateY(${dy}px)` : ''
  }

  const end = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const speed = d.dy / Math.max(1, e.timeStamp - d.time)
    if (d.dy > CLOSE_PX || (d.dy > 48 && speed > CLOSE_SPEED)) {
      if (sheetRef.current) sheetRef.current.style.transition = ''
      onClose()
    } else move(0, true)
  }

  return {
    onPointerDown: (e: PointerEvent) => {
      // Los botones de la cabecera se tocan, no se arrastran.
      if ((e.target as Element).closest('button')) return
      drag.current = { y: e.clientY, time: e.timeStamp, dy: 0 }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: PointerEvent) => {
      if (!drag.current) return
      drag.current.dy = Math.max(0, e.clientY - drag.current.y)
      move(drag.current.dy, false)
    },
    onPointerUp: end,
    onPointerCancel: () => {
      drag.current = null
      move(0, true)
    },
  }
}
