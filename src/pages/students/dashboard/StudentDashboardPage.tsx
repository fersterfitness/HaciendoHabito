import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { TopBarV2 } from '@/components/v2/TopBarV2'
import { SegmentedV2 } from '@/components/v2/ui'
import { Button } from '@/components/ui/Button'
import { useAppNavigate } from '@/hooks/useAppNavigate'
import { loadDashboardCore, loadRoutineVolume, loadTrainingDetail } from '@/lib/studentDashboard/load'
import { daysIn, periodWindow, type DashPeriod } from '@/lib/studentDashboard/metrics'
import { loadVolumeData } from '@/lib/volume/volumeData'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'
import { DASH_TABS, type DashCtx, type DashTab } from './dashContext'
import { DashSidePanel } from './DashSidePanel'
import { Empty, Panel } from './dashUi'
import { LatestEvents, ResumenTab } from './tabs/ResumenTab'
import { BienestarTab } from './tabs/BienestarTab'
import { RutinaTab } from './tabs/RutinaTab'
import { FuerzaVolumenTab } from './tabs/FuerzaVolumenTab'
import { CuerpoTab } from './tabs/CuerpoTab'
import { TimelineTab } from './tabs/TimelineTab'
import { CierreTab } from './tabs/CierreTab'
import { StudentQuestionnaireCard } from '@/components/students/StudentQuestionnaireCard'
import { FersterStudentIntakePanel } from '@/components/students/FersterStudentIntakePanel'

const PERIODS: { value: DashPeriod; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
  { value: 'routine', label: 'Rutina' },
]

/**
 * Dashboard por alumno (etapa 1, prueba): una sola ficha con gráficos para cruzar todo lo que carga
 * el alumno. Es aditivo: lee lo que ya existe y no cambia ninguna pantalla.
 */
export function StudentDashboardPage() {
  const { id = '' } = useParams()
  const { user } = useAuthStore()
  const navigate = useAppNavigate()
  const today = format(new Date(), 'yyyy-MM-dd')
  const [tab, setTab] = useState<DashTab>('resumen')
  const [period, setPeriod] = useState<DashPeriod>('week')
  const [offset, setOffset] = useState(0)

  const coreQ = useQuery({
    queryKey: ['dash-core', id, today],
    queryFn: () => loadDashboardCore(user!.id, id, today),
    enabled: !!user && !!id,
  })
  const core = coreQ.data
  const detailQ = useQuery({
    queryKey: ['dash-detail', id, core?.routines.length],
    queryFn: () => loadTrainingDetail(core!),
    enabled: !!core,
  })

  const win = useMemo(() => (core ? periodWindow(period, today, offset, core.spans, core.activeId) : null), [core, period, today, offset])
  const prevWin = useMemo(() => (core ? periodWindow(period, today, offset - 1, core.spans, core.activeId) : null), [core, period, today, offset])

  const { focusRoutineId, previousRoutineId } = useMemo(() => {
    if (!core) return { focusRoutineId: null, previousRoutineId: null }
    const ordered = core.routines.filter((r) => r.start_date).sort((a, b) => a.start_date!.localeCompare(b.start_date!))
    let focus = win?.routineId ?? null
    if (!focus && win && period !== 'day') {
      // La rutina que más se cruza con la ventana; si no, la activa o la última.
      focus = ordered.filter((r) => r.start_date! <= win.to && (r.end_date ?? today) >= win.from).pop()?.id ?? null
    }
    focus ??= core.activeId ?? ordered[ordered.length - 1]?.id ?? null
    const i = ordered.findIndex((r) => r.id === focus)
    return { focusRoutineId: focus, previousRoutineId: i > 0 ? ordered[i - 1]!.id : null }
  }, [core, win, period, today])

  const volumeQ = useQuery({
    queryKey: ['dash-volume', id, focusRoutineId, previousRoutineId],
    queryFn: async () => {
      const data = await loadVolumeData(id)
      const [focus, previous] = await Promise.all([
        focusRoutineId ? loadRoutineVolume(focusRoutineId, data) : Promise.resolve(null),
        previousRoutineId ? loadRoutineVolume(previousRoutineId, data) : Promise.resolve(null),
      ])
      return { data, focus, previous }
    },
    enabled: !!core,
  })

  const ctx: DashCtx | null = core
    ? {
        ownerId: user!.id,
        studentId: id,
        today,
        core,
        period,
        win,
        prevWin,
        cur: daysIn(core.days, win, period),
        prev: daysIn(core.days, prevWin, period),
        focusRoutineId,
        previousRoutineId,
        detail: detailQ.data,
        volume: volumeQ.data,
        openRoutine: (rid) => navigate(`/routines/${rid}`),
      }
    : null

  return (
    <>
      <TopBarV2 title={core ? `Dashboard · ${core.student.full_name}` : 'Dashboard del alumno'} showBack />
      <div className="v2-own mx-auto w-full max-w-[96rem] px-4 pb-14 pt-6 lg:px-8">
        {coreQ.isError ? (
          <Panel title="No se pudo cargar">
            <Empty>{coreQ.error instanceof Error ? coreQ.error.message : 'Error'}</Empty>
          </Panel>
        ) : !ctx ? (
          <Empty>Cargando…</Empty>
        ) : (
          <div className={cn('grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]', tab === 'resumen' && '2xl:grid-cols-[17rem_minmax(0,1fr)_19rem]')}>
            <aside className="contents lg:sticky lg:top-4 lg:block">
              <DashSidePanel ctx={ctx} onOpenProfile={() => navigate(`/students/${id}`)} />
            </aside>
            <main className="order-2 grid min-w-0 gap-4 lg:order-none">
              <div className="-mx-4 overflow-x-auto px-4 scrollbar-hide lg:mx-0 lg:px-0">
                <SegmentedV2 value={tab} onChange={setTab} options={DASH_TABS} />
              </div>
              {tab === 'datos' ? null : <div className="flex flex-wrap items-center gap-2">
                <SegmentedV2
                  size="sm"
                  value={period}
                  onChange={(p) => {
                    setPeriod(p)
                    setOffset(0)
                  }}
                  options={PERIODS}
                />
                <div className="ml-auto flex items-center gap-1">
                  <Button type="button" variant="ghost" size="iconSm" aria-label="Período anterior" onClick={() => setOffset((o) => o - 1)} disabled={!prevWin}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="min-w-0 text-center text-xs text-ink-primary">
                    <span className="font-medium first-letter:uppercase">{win?.label ?? 'Sin datos'}</span>
                    {win ? <span className="block text-3xs text-ink-muted">{win.basis}</span> : null}
                  </span>
                  <Button type="button" variant="ghost" size="iconSm" aria-label="Período siguiente" onClick={() => setOffset((o) => Math.min(0, o + 1))} disabled={offset >= 0}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>}
              {tab === 'resumen' ? <ResumenTab ctx={ctx} /> : null}
              {tab === 'rutina' ? <RutinaTab ctx={ctx} /> : null}
              {tab === 'bienestar' ? <BienestarTab ctx={ctx} /> : null}
              {tab === 'fuerza' ? <FuerzaVolumenTab ctx={ctx} /> : null}
              {tab === 'cuerpo' ? <CuerpoTab ctx={ctx} /> : null}
              {tab === 'linea' ? <TimelineTab ctx={ctx} /> : null}
              {tab === 'cierre' ? <CierreTab ctx={ctx} /> : null}
              {tab === 'datos' ? (
                <>
                  <StudentQuestionnaireCard student={ctx.core.student} />
                  <FersterStudentIntakePanel student={ctx.core.student} />
                </>
              ) : null}
              {tab === 'resumen' ? (
                <div className="2xl:hidden">
                  <LatestEvents ctx={ctx} onOpenAll={() => setTab('linea')} />
                </div>
              ) : null}
            </main>
            {tab === 'resumen' ? (
              <aside className="hidden 2xl:block">
                <LatestEvents ctx={ctx} onOpenAll={() => setTab('linea')} />
              </aside>
            ) : null}
          </div>
        )}
      </div>
    </>
  )
}
