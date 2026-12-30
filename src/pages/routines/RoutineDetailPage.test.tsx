import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { buildExerciseTechnicalNotes, parseExerciseMeta } from '@/lib/routine/exerciseMeta'
import { useAuthStore } from '@/stores/authStore'

type Row = Record<string, unknown>

/** Base en memoria: lo justo para abrir la rutina, editar celdas, copiar y cambiar un ejercicio. */
const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))

vi.mock('@/lib/supabase', () => {
  const lib = (id: unknown) => db.tables.exercise_library!.find((e) => e.id === id)
  const withExercise = (r: Row): Row => ({ ...r, exercise: lib(r.exercise_id) })
  const shape = (table: string, r: Row): Row => {
    if (table === 'routine_exercises' || table === 'student_rm_records') return withExercise(r)
    if (table !== 'routine_blocks') return { ...r }
    const days = db.tables.routine_days!.filter((d) => d.block_id === r.id)
    return { ...r, days: days.map((d) => ({ ...d, exercises: db.tables.routine_exercises!.filter((e) => e.day_id === d.id).map(withExercise) })) }
  }
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = []
    let patch: Row | null = null
    let one = false
    const run = () => {
      const rows = (db.tables[table] ?? []).filter((r) => filters.every((f) => f(r)))
      if (patch) rows.forEach((r) => Object.assign(r, patch))
      const data = rows.map((r) => shape(table, r))
      return { data: one ? (data[0] ?? null) : data, error: null, count: data.length }
    }
    const q: Record<string, unknown> = new Proxy(
      {
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => (k.includes('.') || k.includes('>') || filters.push((r) => r[k] === v), q),
        in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
        single: () => ((one = true), q),
        maybeSingle: () => ((one = true), q),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      } as Record<string, unknown>,
      { get: (t, k: string) => (k in t ? t[k] : () => q) },
    )
    return q
  }
  const client = { from, rpc: () => Promise.resolve({ data: null, error: null }), auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }), getUser: async () => ({ data: { user: null } }) } }
  return { supabase: client, supabasePublic: client }
})

// El encabezado trae avisos y navegación que acá no hacen falta.
vi.mock('@/components/layout/Header', () => ({ Header: () => null }))
// El buscador de ejercicios no viene al caso: un botón que elige Peso muerto.
vi.mock('./detail/ExercisePicker', () => ({
  ExercisePicker: ({ onSelect }: { onSelect: (ex: unknown) => void }) => (
    <button onClick={() => onSelect({ id: 'muerto', name: 'Peso muerto' })}>Elegir peso muerto</button>
  ),
}))

import { RoutineDetailPage } from './RoutineDetailPage'

const Screen = () => (
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/routines/r1']}>
      <Routes><Route path="/routines/:id" element={<RoutineDetailPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>
)

const row = (over: Row): Row => ({
  sort_order: 0, sets: 2, reps_min: null, reps_max: null, reps_scheme: null, weight_kg: null, rir: null, rpe: null, rest_seconds: null,
  tempo: null, technical_notes: null, is_superset: false, superset_group: null, video_url: null, percent_rm: null, training_method_id: null, ...over,
})
const saved = (id: string) => db.tables.routine_exercises!.find((e) => e.id === id)!

describe('Armado de rutina: copiar celdas y 1RM (feedback 29/12)', () => {
  let host: HTMLDivElement
  let root: Root

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    useAuthStore.setState({ user: { id: 'owner' } as User })
    db.tables = {
      routines: [{ id: 'r1', name: 'Fuerza', student_id: 's1', status: 'activa', start_date: '2026-12-01', end_date: '2026-12-28', created_at: '2026-12-01', student: { id: 's1', full_name: 'Alumno de prueba' } }],
      routine_blocks: [{ id: 'b1', routine_id: 'r1', name: 'Semana 1', sort_order: 0, notes: null, start_date: null, end_date: null }],
      routine_days: [
        { id: 'd1', block_id: 'b1', day_name: 'Día 1', sort_order: 0 },
        { id: 'd2', block_id: 'b1', day_name: 'Día 2', sort_order: 1 },
      ],
      routine_exercises: [
        row({ id: 'e1', day_id: 'd1', exercise_id: 'camilla', reps_scheme: '15,12,10' }),
        row({ id: 'e2', day_id: 'd2', exercise_id: 'camilla', reps_scheme: '15,12,10' }),
        row({
          id: 'e3', day_id: 'd2', exercise_id: 'banca', sort_order: 1, weight_kg: 80,
          technical_notes: buildExerciseTechnicalNotes('', { percent1rm: '80', seriesPlan: [{ pct: '80', kg: '80', reps: '5' }, { pct: '80', kg: '80', reps: '5' }] }),
        }),
      ],
      exercise_library: [
        { id: 'camilla', name: 'Camilla de isquios', muscle_group: { slug: 'isquios', name: 'Isquios' } },
        { id: 'banca', name: 'Press de banca', muscle_group: { slug: 'multiarticulares', name: 'Multiarticulares' } },
        { id: 'muerto', name: 'Peso muerto', muscle_group: { slug: 'multiarticulares', name: 'Multiarticulares' } },
      ],
      student_rm_records: [
        { student_id: 's1', exercise_id: 'banca', rm_kg: 100 },
        { student_id: 's1', exercise_id: 'muerto', rm_kg: 160 },
      ],
    }
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () =>
      root.render(<Screen />),
    )
    await settle()
    for (const name of ['Día 1', 'Día 2']) await click([...host.querySelectorAll('.hh-day-name')].find((n) => n.textContent?.includes(name))!)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
  })

  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })
  const click = async (el: Element) => { await act(async () => (el as HTMLElement).click()); await settle() }
  const button = (text: string, at = 0) => [...document.body.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text)[at]!
  const type = (el: HTMLInputElement, value: string) =>
    act(async () => {
      el.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
  /** Pasar a otra celda (en el navegador el foco sale solo al tocar otra cosa). */
  const leave = (el: HTMLElement) => act(async () => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
  const day = (n: number) => host.querySelectorAll('.hh-day-row')[n]!.parentElement!
  const inputs = (n: number, label: string) =>
    [...day(n).querySelectorAll('label')].filter((l) => l.textContent === label).map((l) => l.parentElement!.querySelector('input')!)
  const planReps = (n: number) => [...day(n).querySelectorAll<HTMLInputElement>('input[title^="Reps, o tiempo"]')]
  const openPlan = async (n: number) => {
    if (!planReps(n).length) await click([...day(n).querySelectorAll('button')].find((b) => b.textContent?.startsWith('Plan serie por serie'))!)
  }

  it('al copiar a otro día va lo nuevo, en pantalla y guardado', async () => {
    await openPlan(0)
    await type(planReps(0)[0]!, 'AMRAP')
    await type(planReps(0)[1]!, 'AMRAP')
    await leave(planReps(0)[1]!)

    await click([...day(0).querySelectorAll('button')].find((b) => b.textContent?.startsWith('Copiar series/cargas'))!)
    await click([...document.body.querySelectorAll('label')].find((l) => l.textContent === 'Día 2')!.querySelector('input')!)
    await click(button('Copiar'))

    expect(saved('e2').reps_scheme).toBe('AMRAP,AMRAP')
    expect(parseExerciseMeta(saved('e2').technical_notes as string).meta.seriesPlan?.map((s) => s.reps)).toEqual(['AMRAP', 'AMRAP'])
    expect(inputs(1, 'Reps por serie')[0]!.value).toBe('AMRAP,AMRAP')
    expect(planReps(1)[0]!.value).toBe('AMRAP')
  })

  it('tocar otra celda enseguida no pierde lo de la anterior', async () => {
    await openPlan(0)
    await type(planReps(0)[0]!, 'AMRAP')
    await type(planReps(0)[1]!, 'AMRAP')
    await type(inputs(0, 'Descanso')[0]!, "2'")
    await leave(inputs(0, 'Descanso')[0]!)
    await settle()
    const { meta } = parseExerciseMeta(saved('e1').technical_notes as string)
    expect(saved('e1').reps_scheme).toBe('AMRAP,AMRAP')
    expect(meta.seriesPlan?.map((s) => s.reps)).toEqual(['AMRAP', 'AMRAP'])
    expect(meta.restText).toBe("2'")
  })

  it('al cambiar el ejercicio, el 80 % pasa a ser el de su propio 1RM', async () => {
    const change = [...day(1).querySelectorAll('button[title^="Cambiar ejercicio"]')][1]!
    await click(change)
    await click(button('Elegir peso muerto'))
    const { meta } = parseExerciseMeta(saved('e3').technical_notes as string)
    expect(saved('e3').exercise_id).toBe('muerto')
    expect(saved('e3').weight_kg).toBe(128)
    expect(meta.seriesPlan?.map((s) => s.kg)).toEqual(['128', '128'])
    expect(inputs(1, 'Peso kg')[1]!.value).toBe('128')
  })

  it('una fila que ya quedó con kilos de otro ejercicio avisa y se arregla con un toque', async () => {
    expect(host.textContent).not.toContain('no salen del 1RM')
    await act(async () => root.unmount())
    Object.assign(saved('e3'), { exercise_id: 'muerto' })
    root = createRoot(host)
    await act(async () =>
      root.render(<Screen />),
    )
    await settle()
    await click([...host.querySelectorAll('.hh-day-name')].find((n) => n.textContent?.includes('Día 2'))!)
    expect(host.textContent).toContain('no salen del 1RM de este ejercicio (160 kg)')
    await click(button('Recalcular'))
    await leave(day(1))
    await act(async () => { await new Promise((r) => setTimeout(r, 650)) })
    expect(saved('e3').weight_kg).toBe(128)
    expect(host.textContent).not.toContain('no salen del 1RM')
  })

  it('guarda los tiempos del contador en todos los ejercicios del circuito', async () => {
    const tap = (text: string) => click([...day(1).querySelectorAll('button')].find((b) => b.textContent?.includes(text))!)
    await tap('Crear circuito')
    await tap('Camilla de isquios')
    await tap('Press de banca')
    await tap('Crear circuito')
    await tap('Agregar contador')
    const macro = inputs(1, 'Macropausa')[0]!
    await type(macro, '2´')
    await leave(macro)
    expect(inputs(1, 'Macropausa')[0]!.value).toBe("2'")
    await type(inputs(1, 'Vueltas')[0]!, '')
    await leave(macro)
    await act(async () => { await new Promise((r) => setTimeout(r, 450)) })
    // Borrar las vueltas marca el campo pero no pisa lo guardado.
    expect(inputs(1, 'Vueltas')[0]!.getAttribute('aria-invalid')).toBe('true')
    for (const id of ['e2', 'e3']) {
      expect(parseExerciseMeta(saved(id).technical_notes as string).meta.circuitTimer).toEqual({ work: 30, rest: 20, rounds: 3, blockRest: 120 })
    }
    // El plan serie por serie del ejercicio sigue estando.
    expect(parseExerciseMeta(saved('e3').technical_notes as string).meta.seriesPlan).toHaveLength(2)
  })
})
