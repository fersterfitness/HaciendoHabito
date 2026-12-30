/** Solapas de la pantalla del alumno (`/students/:id/dashboard?solapa=…`), en el orden en que se muestran. */
export const STUDENT_TABS = ['resumen', 'rutina', 'calendario', 'bienestar', 'fuerza', 'cuerpo', 'linea', 'cierre', 'datos'] as const
export type StudentTab = (typeof STUDENT_TABS)[number]

export function parseStudentTab(value: string | null): StudentTab {
  return STUDENT_TABS.find((t) => t === value) ?? 'resumen'
}

/** Dirección de la pantalla del alumno en una solapa. Solo para quien entrena: el resto usa `/students/:id`. */
export function studentHref(id: string, tab: StudentTab = 'resumen'): string {
  return tab === 'resumen' ? `/students/${id}/dashboard` : `/students/${id}/dashboard?solapa=${tab}`
}
