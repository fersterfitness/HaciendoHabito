import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { TopBarV2 } from '@/components/v2/TopBarV2'
import { useAppNavigate } from '@/hooks/useAppNavigate'
import { loadDashboardCore, loadRoutineVolume, loadTrainingDetail } from '@/lib/studentDashboard/load'
import { daysIn, periodWindow, type DashPeriod } from '@/lib/studentDashboard/metrics'
import { loadVolumeData } from '@/lib/volume/volumeData'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'
import { type DashCtx } from './dashContext'
import { DashSidePanel } from './DashSidePanel'
import { Empty } from './dashUi'
import { LatestEvents, ResumenTab } from './tabs/ResumenTab'
import { BienestarTab } from './tabs/BienestarTab'
import { RutinaTab } from './tabs/RutinaTab'
import { FuerzaVolumenTab } from './tabs/FuerzaVolumenTab'
import { CuerpoTab } from './tabs/CuerpoTab'
import { TimelineTab } from './tabs/TimelineTab'
import { CierreTab } from './tabs/CierreTab'
import { MacrocycleCalendarPanel } from '@/components/routines/MacrocycleCalendarPanel'
import { StudentDetailView } from '@/pages/students/StudentDetailPage'
import type { StudentSection } from '@/pages/students/studentDetail/studentDetailShared'
import { parseStudentTab, type StudentTab } from '@/lib/students/studentHref'
import { PeriodControl } from './PeriodControl'
import { StudentTabBar } from './StudentTabBar'

/** Solapas que además muestran una parte de la ficha (lo que se edita): la rutina va arriba; el resto, debajo de los gráficos. */
const SECTION: Partial<Record<StudentTab, StudentSection>> = { rutina: 'rutina', bienestar: 'bienestar', fuerza: 'fuerza', cuerpo: 'cuerpo', datos: 'datos' }
/** Sin gráficos por período: ahí el selector no cambiaría nada, así que no se muestra. */
const NO_PERIOD: StudentTab[] = ['calendario', 'datos']

/**
 * La pantalla del alumno: gráficos y ficha en un solo lugar. La solapa va en la dirección
 * (`?solapa=`), así cada enlace de la app abre donde corresponde.
 */
export function StudentDashboardPage() {
  const { id = '' } = useParams()
  const { user } = useAuthStore()
  const navigate = useAppNavigate()
  const today = format(new Date(), 'yyyy-MM-dd')
  const [params, setParams] = useSearchParams()
  const tab = parseStudentTab(params.get('solapa'))
  const setTab = (t: StudentTab) => setParams(t === 'resumen' ? {} : { solapa: t }, { replace: true })
  const qc = useQueryClient()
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
        goTo: setTab,
      }
    : null

  const section = SECTION[tab]
  const activeSpan = core?.spans.find((s) => s.id === core.activeId)
  const weekByDate = activeSpan?.weeks.find((w) => w.start && w.end && w.start <= today && today <= w.end)?.index
  const charts = ctx ? (
    <div key="graficos" className="min-w-0">
      {tab === 'resumen' ? <ResumenTab ctx={ctx} /> : null}
      {tab === 'rutina' ? <RutinaTab ctx={ctx} /> : null}
      {tab === 'bienestar' ? <BienestarTab ctx={ctx} /> : null}
      {tab === 'fuerza' ? <FuerzaVolumenTab ctx={ctx} /> : null}
      {tab === 'cuerpo' ? <CuerpoTab ctx={ctx} /> : null}
      {tab === 'linea' ? <TimelineTab ctx={ctx} /> : null}
      {tab === 'cierre' ? <CierreTab ctx={ctx} /> : null}
    </div>
  ) : null
  // Con `key`, al pasar de una solapa a otra la ficha no se vuelve a cargar aunque cambie de lugar.
  const file = section ? (
    <StudentDetailView
      key={`ficha-${id}`}
      studentId={id}
      variant="embedded"
      section={section}
      weekByDate={weekByDate}
      onStudentPatch={() => void qc.invalidateQueries({ queryKey: ['dash-core', id] })}
    />
  ) : null
  const wide = tab === 'calendario'

  return (
    <>
      <TopBarV2 title={core ? core.student.full_name : 'Alumno'} showBack />
      {coreQ.isError ? (
        // Alumnos que se ven pero no son propios: la ficha de siempre muestra lo que haya.
        <StudentDetailView studentId={id} variant="embedded" section="datos" />
      ) : (
        <>
          <StudentTabBar value={tab} onChange={setTab} />
          <div className="v2-own mx-auto w-full max-w-[96rem] px-4 pb-14 pt-4 lg:px-8">
            {!ctx ? (
              <Empty>Cargando…</Empty>
            ) : (
              <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-5', !wide && 'lg:grid-cols-[17rem_minmax(0,1fr)]', tab === 'resumen' && '2xl:grid-cols-[17rem_minmax(0,1fr)_19rem]')}>
                {wide ? null : (
                  // En el celu la columna (semáforo, tareas y alertas) se ve en Resumen; en las demás solapas va directo el contenido.
                  <aside className={tab === 'resumen' ? 'contents lg:sticky lg:top-28 lg:block' : 'hidden lg:sticky lg:top-28 lg:block'}>
                    <DashSidePanel ctx={ctx} />
                  </aside>
                )}
                <main className="order-2 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:order-none">
                  {NO_PERIOD.includes(tab) ? null : (
                    <PeriodControl
                      period={period}
                      offset={offset}
                      win={win}
                      hasPrev={!!prevWin}
                      core={ctx.core}
                      onChange={(p, o) => {
                        setPeriod(p)
                        setOffset(o)
                      }}
                    />
                  )}
                  {wide ? (
                    <MacrocycleCalendarPanel
                      open
                      docked
                      studentId={id}
                      studentName={ctx.core.student.full_name}
                      onChanged={() => void qc.invalidateQueries({ queryKey: ['dash-core', id] })}
                      className="min-w-0 rounded-2xl border border-surface-border"
                    />
                  ) : null}
                  {tab === 'rutina' ? [file, charts] : [charts, file]}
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
      )}
    </>
  )
}
