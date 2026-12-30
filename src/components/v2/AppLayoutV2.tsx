import { useLayoutEffect } from 'react'
import { MobileNav } from '@/components/layout/MobileNav'
import { GlobalSearch } from '@/components/layout/GlobalSearch'
import { AnimatedOutlet } from '@/components/layout/AnimatedOutlet'
import { SidebarProvider } from '@/contexts/SidebarContext'
import { SidebarV2 } from './SidebarV2'
import { ShortcutsHelpV2 } from './ShortcutsHelpV2'
import { TrainingAlertsWatcherV2 } from '@/components/dashboard/TrainingAlertsWatcherV2'
import { canSeeTraining } from '@/config/navigation'
import { useAuthStore } from '@/stores/authStore'

/**
 * Marco de la v2: lienzo gris con la barra lateral y el contenido en un panel blanco con borde,
 * que es el que scrollea (en el celu, pantalla completa con la barra inferior de siempre).
 */
export function AppLayoutV2() {
  const pro = canSeeTraining(useAuthStore((s) => s.profile?.role))
  // Negro y naranja solo en la app del entrenador (ver `ui-pro` en index.css). En <html> para que lo tomen
  // también los menús y ventanas que se dibujan fuera de este marco.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle('ui-pro', pro)
    return () => root.classList.remove('ui-pro')
  }, [pro])
  return (
    <SidebarProvider>
      <div className="flex min-h-screen bg-[rgb(var(--v2-canvas))]">
        <SidebarV2 />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:py-2.5 lg:pr-2.5">
          <main className="v2-main relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-surface-base pb-[calc(5.75rem+env(safe-area-inset-bottom))] lg:h-[calc(100vh-1.25rem)] lg:flex-none lg:overflow-y-auto lg:rounded-[1.25rem] lg:pb-0 lg:shadow-[0_0_0_1px_rgb(0_0_0/0.04),0_1px_3px_rgb(0_0_0/0.04)] dark:lg:shadow-[0_0_0_1px_rgb(255_255_255/0.05)] print:h-auto print:overflow-visible print:border-0 print:pb-0 print:shadow-none">
            <AnimatedOutlet />
          </main>
        </div>
        <MobileNav />
      </div>
      <GlobalSearch />
      <ShortcutsHelpV2 />
      <TrainingAlertsWatcherV2 />
    </SidebarProvider>
  )
}
