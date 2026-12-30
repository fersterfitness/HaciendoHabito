import { useState, type ReactNode } from 'react'
import { ChevronsLeft, ChevronsRight, Check, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { AvatarV2 } from '@/components/v2/ui'
import { KIND_LABEL, PRIORITY_LABEL, type BoardColumn, type BoardItem, type Priority } from '@/lib/dashboard/board'
import type { Light } from '@/lib/studentDashboard/trafficLight'
import { LIGHT_LABEL } from '@/lib/studentDashboard/trafficLight'
import { LightDot } from '@/pages/students/dashboard/dashUi'
import { cn } from '@/lib/utils'

export interface BoardAction {
  label: string
  onClick: () => void
  icon?: ReactNode
  title?: string
}

export interface BoardCard extends BoardItem {
  /** Reemplaza al nombre del tipo («Alimentación», «Solicitud web»). */
  tag?: string
  title: string
  detail?: string | null
  /** Antigüedad o vencimiento, ya escrito («Desde el 28/12», «Vence en 3 días»). */
  when?: string | null
  student?: { id: string; name: string; avatar: string | null; light?: Light } | null
  onOpenStudent?: () => void
  /** Hasta dos: la primera es la principal. */
  actions: BoardAction[]
  /** Marcar hecha (o vista). Solo donde queda guardado. */
  onDone?: () => void
  doneLabel?: string
  onDelete?: () => void
}

export interface DoneItem {
  id: string
  title: string
  tag: string
  at: string
  onUndo: () => void
}

const PRIORITY_DOT: Record<Priority, string> = {
  vencida: 'bg-status-expired',
  muy_urgente: 'bg-brand-primary',
  hoy: 'bg-status-warn',
  proxima: 'bg-ink-muted',
  sin_fecha: 'border border-ink-muted bg-transparent',
}

export function PriorityMark({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-2xs text-ink-secondary', className)}>
      <span className={cn('h-2 w-2 rounded-full', PRIORITY_DOT[priority])} aria-hidden />
      {PRIORITY_LABEL[priority]}
    </span>
  )
}

function Card({ card: c }: { card: BoardCard }) {
  return (
    <li className="rounded-xl border border-surface-border bg-surface-panel p-3">
      <div className="flex items-center gap-2">
        <span className="min-w-0 truncate rounded-md bg-surface-elevated px-1.5 py-0.5 text-2xs font-medium text-ink-secondary">{c.tag ?? KIND_LABEL[c.kind]}</span>
        <PriorityMark priority={c.priority} className="ml-auto" />
      </div>
      <div className="mt-2 flex items-start gap-2.5">
        {c.student ? (
          <span className="relative shrink-0">
            <AvatarV2 name={c.student.name} path={c.student.avatar} />
            {c.student.light ? (
              <span className="absolute -bottom-0.5 -right-0.5 inline-flex rounded-full ring-2 ring-surface-panel" title={`Semáforo: ${LIGHT_LABEL[c.student.light]}`}>
                <LightDot light={c.student.light} />
              </span>
            ) : null}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-line break-words text-sm font-medium leading-snug text-ink-primary">{c.title}</p>
          {c.student && c.onOpenStudent ? (
            <Button type="button" variant="ghost" className="h-auto max-w-full justify-start p-0 text-xs font-normal text-ink-secondary hover:bg-transparent hover:underline [&>span]:min-w-0" onClick={c.onOpenStudent}>
              <span className="truncate">{c.student.name}</span>
            </Button>
          ) : null}
          {c.detail ? <p className="mt-0.5 line-clamp-3 break-words text-xs text-ink-secondary">{c.detail}</p> : null}
          {c.when ? <p className="mt-1 text-2xs tabular-nums text-ink-muted">{c.when}</p> : null}
        </div>
      </div>
      {c.actions.length || c.onDone || c.onDelete ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {c.actions.map((a, i) => (
            <Button key={a.label} type="button" size="sm" variant={i === 0 ? 'secondary' : 'ghost'} icon={a.icon} title={a.title} onClick={a.onClick}>
              {a.label}
            </Button>
          ))}
          <span className="ml-auto flex items-center gap-0.5">
            {c.onDelete ? <IconButton tone="danger" label={`Borrar: ${c.title}`} icon={<X className="h-3.5 w-3.5" />} onClick={c.onDelete} /> : null}
            {c.onDone ? <IconButton tone="brand" variant="outline" label={`${c.doneLabel ?? 'Marcar hecha'}: ${c.title}`} title={c.doneLabel ?? 'Marcar hecha'} icon={<Check className="h-4 w-4" />} onClick={c.onDone} /> : null}
          </span>
        </div>
      ) : null}
    </li>
  )
}

/** «En progreso» aparece cuando hay alguna empezada: vacía solo achicaría las demás. */
const COLUMNS: { key: BoardColumn; title: string; empty: string }[] = [
  { key: 'hoy', title: 'Hoy / urgente', empty: 'Nada urgente. Buen momento para adelantar lo de la semana.' },
  { key: 'semana', title: 'Esta semana', empty: 'Nada pendiente para el resto de la semana.' },
  { key: 'progreso', title: 'En progreso', empty: '' },
  { key: 'sin_fecha', title: 'Sin fecha · Mis tareas', empty: 'No tenés tareas anotadas. Escribí una acá arriba.' },
]

const COLUMN = 'flex w-[84vw] max-w-sm shrink-0 snap-start flex-col rounded-2xl border border-surface-border bg-surface-card lg:w-auto lg:max-w-none lg:max-h-[max(24rem,calc(100dvh-18rem))]'

/**
 * Tablero del Inicio. En la compu cada columna tiene su propio desplazamiento; en el celu se pasa de una a otra
 * deslizando. No hay arrastrar y soltar: casi todas las fechas salen de los datos (un pago, un vencimiento) y mover
 * la tarjeta no cambiaría nada. Las tareas propias cambian de estado y de fecha con sus botones, y queda guardado.
 */
export function HomeBoard({ cards, done, filtered, newTask }: { cards: BoardCard[]; done: DoneItem[]; filtered: boolean; newTask: ReactNode }) {
  const [doneOpen, setDoneOpen] = useState(false)
  const columns = COLUMNS.filter((c) => c.key !== 'progreso' || cards.some((x) => x.column === 'progreso'))
  const four = columns.length === 4
  return (
    <div
      className={cn(
        '-mx-4 flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-2 scrollbar-hide lg:mx-0 lg:grid lg:snap-none lg:px-0',
        !four && 'lg:overflow-visible',
        four
          ? cn('lg:overflow-x-auto', doneOpen ? 'lg:grid-cols-[repeat(5,minmax(15rem,1fr))]' : 'lg:grid-cols-[repeat(4,minmax(13rem,1fr))_3rem]')
          : doneOpen
            ? 'lg:grid-cols-4'
            : 'lg:grid-cols-[repeat(3,minmax(0,1fr))_3rem]',
      )}
    >
      {columns.map(({ key, title, empty }) => {
        const list = cards.filter((c) => c.column === key)
        return (
          <section key={key} aria-label={title} className={COLUMN}>
            <h3 className="flex items-center gap-2 px-3.5 pb-2 pt-3 text-sm font-semibold text-ink-primary">
              {title}
              <span className="ml-auto rounded-md bg-surface-elevated px-1.5 text-xs font-medium tabular-nums text-ink-secondary">{list.length}</span>
            </h3>
            {key === 'sin_fecha' ? newTask : null}
            {list.length ? (
              <ul className="min-h-0 space-y-2 overflow-y-auto overscroll-contain px-2.5 pb-2.5">
                {list.map((c) => (
                  <Card key={c.id} card={c} />
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-6 pt-3 text-center text-xs text-ink-muted">{filtered ? 'Nada acá con este filtro.' : empty}</p>
            )}
          </section>
        )
      })}
      {doneOpen ? (
        <section aria-label="Hechas esta semana" className={COLUMN}>
          <h3 className="flex items-center gap-2 px-3.5 pb-2 pt-3 text-sm font-semibold text-ink-primary">
            Hechas esta semana
            <span className="ml-auto rounded-md bg-surface-elevated px-1.5 text-xs font-medium tabular-nums text-ink-secondary">{done.length}</span>
            <IconButton label="Plegar las hechas" icon={<ChevronsRight className="h-4 w-4" />} onClick={() => setDoneOpen(false)} />
          </h3>
          {done.length ? (
            <ul className="min-h-0 divide-y divide-surface-border overflow-y-auto overscroll-contain px-3.5 pb-2">
              {done.map((d) => (
                <li key={d.id} className="flex items-start gap-2 py-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-xs text-ink-secondary line-through decoration-ink-muted/60">{d.title}</p>
                    <p className="text-2xs text-ink-muted">
                      {d.tag} · {d.at}
                    </p>
                  </div>
                  <IconButton label={`Volver a pendiente: ${d.title}`} title="Deshacer" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={d.onUndo} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 pb-6 pt-3 text-center text-xs text-ink-muted">Todavía ninguna. Lo que tildes queda acá, por si querés deshacerlo.</p>
          )}
        </section>
      ) : (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={false}
          aria-label={`Ver las hechas esta semana: ${done.length}`}
          onClick={() => setDoneOpen(true)}
          className="h-64 w-12 shrink-0 snap-end rounded-2xl border border-surface-border bg-surface-card px-0 text-xs font-medium text-ink-secondary"
        >
          <span className="flex h-full flex-col items-center gap-2 py-3">
            <ChevronsLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="rounded-md bg-surface-elevated px-1.5 tabular-nums">{done.length}</span>
            <span className="[writing-mode:vertical-rl]">Hechas esta semana</span>
          </span>
        </Button>
      )}
    </div>
  )
}
