import { Navigate } from 'react-router-dom'

/** Las plantillas viven en Base de datos → Rutinas modelo. */
export function RoutineBlueprintsPage() {
  return <Navigate to="/exercises/blueprints" replace />
}
