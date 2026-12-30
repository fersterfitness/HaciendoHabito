import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import type { StudentTab } from '@/lib/students/studentHref'
import { onTabListKeyDown } from '@/lib/tabKeyboard'
import { cn } from '@/lib/utils'
import { DASH_TABS } from './dashContext'

/** Solapas de la pantalla del alumno: fijas debajo de la barra superior; en el celu se deslizan. */
export function StudentTabBar({ value, onChange }: { value: StudentTab; onChange: (t: StudentTab) => void }) {
  const list = useRef<HTMLDivElement>(null)
  // La elegida siempre a la vista (en el celu entran tres).
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (el && list.current) list.current.scrollTo({ left: el.offsetLeft - 24 })
  }, [value])
  return (
    <div className="sticky top-14 z-20 border-b border-surface-border bg-surface-base/95 backdrop-blur-md lg:top-[52px]">
      <div
        ref={list}
        role="tablist"
        aria-label="Secciones del alumno"
        onKeyDown={onTabListKeyDown}
        className="relative mx-auto flex w-full max-w-[96rem] gap-1 overflow-x-auto px-2 scrollbar-hide lg:px-6"
      >
        {DASH_TABS.map(({ value: v, label, icon: Icon }) => {
          const on = v === value
          return (
            <Button
              key={v}
              type="button"
              role="tab"
              variant="ghost"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(v)}
              className={cn(
                'relative h-11 shrink-0 gap-1.5 px-2.5 text-xs hover:bg-transparent',
                on ? 'font-semibold text-brand-primary hover:text-brand-primary' : 'text-ink-secondary',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
              {on ? <span className="absolute inset-x-2 bottom-0 h-0.5 bg-brand-primary" aria-hidden /> : null}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
