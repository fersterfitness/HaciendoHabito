import type { ButtonHTMLAttributes } from 'react'

/** Botón de la app del alumno (estilos propios de public-routine.css). */
export function HhrButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} />
}
