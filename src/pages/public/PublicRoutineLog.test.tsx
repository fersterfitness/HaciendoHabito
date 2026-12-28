import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PublicRoutinePage } from './PublicRoutinePage'
import { canPreviewRoutine, fetchSharedRoutine, fetchSharedRoutineEnabled, saveSharedSet, type SharedRoutine } from '@/lib/routine/sharedRoutine'
import {
  EMPTY_DAY_LOG,
  fetchSharedExtras,
  saveSharedDayDuration,
  saveSharedDayStatus,
  saveSharedExerciseFeedback,
  saveSharedExerciseSelfNote,
  sendSharedRoutineNotice,
  type TrainingExtras,
} from '@/lib/routine/studentTrainingLog'
import { saveSharedDailyCheckin } from '@/lib/routine/dailyCheckin'
import { dismissSharedCoachNote, fetchCoachNotes, fetchShareOwner, saveCoachNote } from '@/lib/routine/coachNotes'

vi.mock('@/lib/routine/sharedRoutine', async (original) => ({
  ...(await original<typeof import('@/lib/routine/sharedRoutine')>()),
  fetchSharedRoutine: vi.fn(),
  saveSharedSet: vi.fn(),
  canPreviewRoutine: vi.fn(),
  fetchSharedRoutineEnabled: vi.fn(),
}))
vi.mock('@/lib/routine/studentTrainingLog', async (original) => ({
  ...(await original<typeof import('@/lib/routine/studentTrainingLog')>()),
  fetchSharedExtras: vi.fn(),
  saveSharedDayStatus: vi.fn(),
  saveSharedDayDuration: vi.fn(),
  saveSharedExerciseFeedback: vi.fn(),
  saveSharedExerciseSelfNote: vi.fn(),
  sendSharedUrgentMessage: vi.fn(),
  sendSharedRoutineNotice: vi.fn(),
}))
vi.mock('@/lib/routine/coachNotes', async (original) => ({
  ...(await original<typeof import('@/lib/routine/coachNotes')>()),
  fetchShareOwner: vi.fn(),
  fetchCoachNotes: vi.fn(),
  saveCoachNote: vi.fn(),
  dismissSharedCoachNote: vi.fn(),
}))
vi.mock('@/lib/routine/dailyCheckin', async (original) => ({
  ...(await original<typeof import('@/lib/routine/dailyCheckin')>()),
  saveSharedDailyCheckin: vi.fn(),
}))

const routine: SharedRoutine = {
  student_first_name: 'Alumno',
  student_gender: 'M',
  professional_name: 'Tomás Coach',
  professional_phone: null,
  feedback: null,
  routine: {
    name: 'Entrenamiento',
    objective: null,
    start_date: null,
    end_date: null,
    updated_at: null,
    blocks: [
      {
        id: 'block',
        name: 'Semana 1',
        start_date: null,
        end_date: null,
        days: [
          {
            id: 'day',
            day_name: 'Día A',
            muscle_focus: null,
            warmup_notes: null,
            exercises: [
              {
                id: 'ex', name: 'Sentadilla', sets: 2, reps_min: 8, reps_max: 8, reps_scheme: null, weight_kg: null, rir: null, rpe: null,
                rest_seconds: null, tempo: null, percent_rm: null, technical_notes: null, is_superset: false, superset_group: null,
                video_url: null, image_url: null, logs: [],
              },
            ],
          },
        ],
      },
    ],
  },
}

describe('registro del alumno en la rutina por link', () => {
  let host: HTMLDivElement
  let root: Root
  let fontStub: HTMLLinkElement

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    vi.clearAllMocks()
    vi.mocked(fetchSharedRoutine).mockResolvedValue(routine)
    vi.mocked(fetchSharedRoutineEnabled).mockResolvedValue(true)
    vi.mocked(saveSharedDailyCheckin).mockResolvedValue(undefined)
    vi.mocked(saveSharedDayStatus).mockResolvedValue(undefined)
    vi.mocked(saveSharedDayDuration).mockResolvedValue(undefined)
    vi.mocked(saveSharedExerciseFeedback).mockResolvedValue(undefined)
    fontStub = document.createElement('link')
    fontStub.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'
    document.head.append(fontStub)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
    fontStub.remove()
  })

  async function open(extras: TrainingExtras | null, url = '/rutina/test-token') {
    vi.mocked(fetchSharedExtras).mockResolvedValue(extras)
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/rutina/:token" element={<PublicRoutinePage />} />
          </Routes>
        </MemoryRouter>,
      ),
    )
  }
  const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement | undefined
  const click = (el: Element | undefined | null) => act(async () => (el as HTMLElement).click())
  const type = (el: Element | null, text: string) =>
    act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
      setter.call(el, text)
      el!.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const checkedDay = { day: { ...EMPTY_DAY_LOG, sleep: 4, checkin_at: '2026-11-13T10:00:00Z' } }

  it('sin la migración la página queda como antes: sin chequeo, cierre ni consulta urgente', async () => {
    await open(null)
    expect(host.querySelector('.hhr-ex-head')).not.toBeNull()
    expect(host.querySelector('.hhr-checkin')).toBeNull()
    expect(button('Terminé este entrenamiento')).toBeUndefined()
    expect(button('Consulta urgente')).toBeUndefined()
  })

  it('muestra el aviso obligatorio, pide el chequeo antes de los ejercicios y lo guarda', async () => {
    await open({ exercises: {}, days: {} })
    expect(host.querySelector('.hhr-must')?.textContent).toContain('LECTURA OBLIGATORIA')
    expect(host.querySelector('.hhr-ex-head')).toBeNull()
    await click(button('Entendí, completar mi chequeo'))

    // Un 4 en cada una de las ocho escalas, y las opciones (es su único día de la semana: suma los pasos).
    const scales = [...host.querySelectorAll('.hhr-checkin .hhr-scale')]
    expect(scales).toHaveLength(8)
    for (const s of scales) await click(s.querySelectorAll('button')[3])
    await click(button('6 a 7 h'))
    await click(host.querySelector('[aria-label="Tipo de dolor"] button:last-child'))
    await click(button('Menos de 5.000'))
    await click(button('Desbloquear mi rutina'))

    expect(saveSharedDailyCheckin).toHaveBeenCalledWith(
      'test-token',
      'day',
      expect.objectContaining({ energy: 4, nutrition: 4, sleep_hours: '6to7', pain_kind: 'none', steps_avg: 'lt5000', cycle_answer: null }),
    )
    expect(host.querySelector('.hhr-checkin')).toBeNull()
    expect(host.querySelector('.hhr-ex-head')).not.toBeNull()
    expect(host.querySelector('.hhr-checkin-line')?.textContent).toContain('Energía 4/5')
  })

  it('el último día de la rutina pide avisar al entrenador antes del chequeo', async () => {
    vi.mocked(sendSharedRoutineNotice).mockResolvedValue(undefined)
    await open({ exercises: {}, days: {}, notices: [] })
    expect(host.querySelector('.hhr-must')).toBeNull()
    expect(host.querySelector('.hhr-ex-head')).toBeNull()
    await click(button('que terminé hoy mi rutina'))
    expect(sendSharedRoutineNotice).toHaveBeenCalledWith('test-token', 'block', 'routine_done')
    expect(host.querySelector('.hhr-notice')).toBeNull()
    expect(host.querySelector('.hhr-must')).not.toBeNull()
  })

  it('con el aviso ya mandado va directo al chequeo', async () => {
    await open({ exercises: {}, days: {}, notices: [{ block_id: 'block', kind: 'routine_done' }] })
    expect(host.querySelector('.hhr-notice')).toBeNull()
    expect(host.querySelector('.hhr-must')).not.toBeNull()
  })

  it('el chequeo es obligatorio: sin responder todo no se desbloquea', async () => {
    await open({ exercises: {}, days: {} })
    expect(button('Responder después')).toBeUndefined()
    await click(button('Entendí, completar mi chequeo'))
    await click(button('Desbloquear mi rutina'))
    expect(saveSharedDailyCheckin).not.toHaveBeenCalled()
    expect(host.querySelector('.hhr-checkin .is-error')?.textContent).toContain('Te falta responder')
    expect(host.querySelector('.hhr-ex-head')).toBeNull()
  })

  it('cierra el día como terminado con el esfuerzo de la sesión', async () => {
    await open({ exercises: {}, days: { day: { ...EMPTY_DAY_LOG, sleep: 4, checkin_at: '2026-11-13T10:00:00Z' } } })
    await click(button('Terminé este entrenamiento'))
    expect(button('Guardar y terminar')!.disabled).toBe(true)
    await click(host.querySelectorAll('.hhr-close-form .hhr-scale button')[6])
    await click(button('Guardar y terminar'))
    expect(saveSharedDayStatus).toHaveBeenCalledWith('test-token', 'day', expect.objectContaining({ status: 'done', effort: 7 }))
    expect(saveSharedDayDuration).not.toHaveBeenCalled()
    expect(host.querySelector('.hhr-close.is-done')?.textContent).toContain('Entrenamiento terminado')
  })

  it('guarda los minutos si los escribe, y sin minutos no los manda', async () => {
    await open({ exercises: {}, days: { day: { ...EMPTY_DAY_LOG, sleep: 4, checkin_at: '2026-11-13T10:00:00Z' } } })
    await click(button('Terminé este entrenamiento'))
    await click(host.querySelectorAll('.hhr-close-form .hhr-scale button')[6])
    const input = host.querySelector('.hhr-close-form input[type="number"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '55')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(button('Guardar y terminar'))
    expect(saveSharedDayDuration).toHaveBeenCalledWith('test-token', 'day', 55)
    expect(host.querySelector('.hhr-close.is-done')?.textContent).toContain('55 min')
  })

  it('si los minutos no se guardan, el día queda cerrado igual', async () => {
    vi.mocked(saveSharedDayDuration).mockRejectedValue(new Error('Esto todavía no está activado.'))
    await open({ exercises: {}, days: { day: { ...EMPTY_DAY_LOG, sleep: 4, checkin_at: '2026-11-13T10:00:00Z' } } })
    await click(button('Terminé este entrenamiento'))
    await click(host.querySelectorAll('.hhr-close-form .hhr-scale button')[6])
    const input = host.querySelector('.hhr-close-form input[type="number"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '40')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(button('Guardar y terminar'))
    expect(host.querySelector('.hhr-close.is-done')?.textContent).toContain('Entrenamiento terminado')
    expect(host.querySelector('.hhr-close.is-done')?.textContent).not.toContain('40 min')
  })

  it('marca un día como no entrenado con el motivo', async () => {
    await open({ exercises: {}, days: { day: { ...EMPTY_DAY_LOG, sleep: 4, checkin_at: '2026-11-13T10:00:00Z' } } })
    await click(button('No pude entrenar este día'))
    await click(button('Marcar como no entrenado'))
    expect(saveSharedDayStatus).toHaveBeenCalledWith('test-token', 'day', expect.objectContaining({ status: 'missed' }))
    expect(host.querySelector('.hhr-close.is-missed')).not.toBeNull()
  })

  it('guarda el esfuerzo de un ejercicio y muestra la nota que ya había dejado', async () => {
    await open({ exercises: { ex: { note: 'Me molestó la rodilla', effort: null } }, days: { day: { ...EMPTY_DAY_LOG, sleep: 4, checkin_at: '2026-11-13T10:00:00Z' } } })
    await click(host.querySelector('.hhr-ex-head'))
    expect((host.querySelector('.hhr-exfb textarea') as HTMLTextAreaElement).value).toBe('Me molestó la rodilla')
    await click(host.querySelectorAll('.hhr-exfb .hhr-scale button')[7])
    expect(saveSharedExerciseFeedback).toHaveBeenCalledWith('test-token', 'ex', { note: 'Me molestó la rodilla', effort: 8 })
  })

  it('el cuadro para el entrenador aparece recién cuando lo pide', async () => {
    await open({ exercises: {}, days: checkedDay })
    await click(host.querySelector('.hhr-ex-head'))
    expect(host.querySelector('.hhr-exfb textarea')).toBeNull()
    await click(button('Contar una duda o molestia'))
    const box = host.querySelector('.hhr-exfb textarea') as HTMLTextAreaElement
    await type(box, ' Me tiró la espalda ')
    await act(async () => box.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    expect(saveSharedExerciseFeedback).toHaveBeenCalledWith('test-token', 'ex', { note: 'Me tiró la espalda', effort: null })
    expect(host.querySelector('.hhr-exfb textarea')).not.toBeNull()
  })

  it('el descanso se puede contar sin tildar una serie y saltear', async () => {
    const day = routine.routine!.blocks[0]!.days[0]!
    vi.mocked(fetchSharedRoutine).mockResolvedValue({
      ...routine,
      routine: { ...routine.routine!, blocks: [{ ...routine.routine!.blocks[0]!, days: [{ ...day, exercises: [{ ...day.exercises[0]!, rest_seconds: 90 }] }] }] },
    })
    await open({ exercises: {}, days: checkedDay })
    await click(host.querySelector('.hhr-ex-head'))
    await click(host.querySelector('.hhr-rest-start'))
    expect(host.querySelector('.hhr-rest b')?.textContent).toBe('1:30')
    expect(host.querySelector('.hhr-rest-start')).toBeNull()
    expect(saveSharedSet).not.toHaveBeenCalled()
    await click(button('Saltar'))
    expect(host.querySelector('.hhr-rest')).toBeNull()
    expect(host.querySelector('.hhr-rest-start')?.textContent).toContain('1:30')
  })

  it('al tildar una serie arranca el descanso, y «Siguiente» abre el próximo ejercicio', async () => {
    const day = routine.routine!.blocks[0]!.days[0]!
    const base = day.exercises[0]!
    vi.mocked(fetchSharedRoutine).mockResolvedValue({
      ...routine,
      routine: {
        ...routine.routine!,
        blocks: [{ ...routine.routine!.blocks[0]!, days: [{ ...day, exercises: [{ ...base, rest_seconds: 60 }, { ...base, id: 'ex2', name: 'Remo' }] }] }],
      },
    })
    vi.mocked(saveSharedSet).mockResolvedValue(undefined)
    await open({ exercises: {}, days: checkedDay })
    await click(host.querySelector('.hhr-ex-head'))
    expect(host.querySelector('.hhr-rest')).toBeNull()
    await click(host.querySelector('.hhr-setcheck'))
    expect(saveSharedSet).toHaveBeenCalledWith('test-token', 'ex', 1, null, true, null)
    expect(host.querySelector('.hhr-rest b')?.textContent).toBe('1:00')
    expect(host.querySelector('.hhr-next.is-ready')).toBeNull()
    await click(host.querySelectorAll('.hhr-setcheck')[1])
    expect(host.querySelector('.hhr-next.is-ready')).not.toBeNull()
    await click(button('Siguiente'))
    const open2 = host.querySelector('.hhr-ex.is-open .hhr-ex-name')
    expect(open2?.textContent).toBe('Remo')
    // El descanso sigue corriendo en el ejercicio nuevo y también en la lista.
    expect(host.querySelectorAll('.hhr-rest')).toHaveLength(1)
    expect(host.querySelector('.hhr-ex.is-open .hhr-rest')).not.toBeNull()
    expect(host.querySelectorAll('.hhr-ex.is-open')).toHaveLength(1)
    expect(button('Volver a la lista')).toBeTruthy()
    await click(button('Volver a la lista'))
    expect(host.querySelector('.hhr-ex.is-open')).toBeNull()
    expect(host.querySelector('.hhr-rest.is-floating b')?.textContent).toBe('1:00')
    await click(button('Saltar'))
    expect(host.querySelector('.hhr-rest')).toBeNull()
  })

  describe('«Hice lo indicado»', () => {
    const planned = (reps_min: number, reps_max: number, logs: { set: number; weight_kg: number | null; reps: number | null; completed: boolean }[] = []): SharedRoutine => {
      const day = routine.routine!.blocks[0]!.days[0]!
      return {
        ...routine,
        routine: { ...routine.routine!, blocks: [{ ...routine.routine!.blocks[0]!, days: [{ ...day, exercises: [{ ...day.exercises[0]!, weight_kg: 60, reps_min, reps_max, logs }] }] }] },
      }
    }
    const values = () => [...host.querySelectorAll<HTMLInputElement>('.hhr-kgfield input')].map((i) => i.value)

    it('anota lo indicado solo en las series tildadas y solo cuando lo toca', async () => {
      vi.mocked(fetchSharedRoutine).mockResolvedValue(planned(8, 8))
      vi.mocked(saveSharedSet).mockResolvedValue(undefined)
      await open({ exercises: {}, days: checkedDay })
      await click(host.querySelector('.hhr-ex-head'))
      expect(button('Hice lo indicado')).toBeUndefined()
      await click(host.querySelector('.hhr-setcheck'))
      expect(saveSharedSet).toHaveBeenLastCalledWith('test-token', 'ex', 1, null, true, null)
      await click(button('Hice lo indicado'))
      expect(saveSharedSet).toHaveBeenCalledTimes(2)
      expect(saveSharedSet).toHaveBeenLastCalledWith('test-token', 'ex', 1, 60, true, 8)
      expect(values()).toEqual(['8', '60', '', ''])
      expect(button('Hice lo indicado')).toBeUndefined()
    })

    it('con un rango de reps anota solo los kilos, y no pisa lo que ya escribió', async () => {
      vi.mocked(fetchSharedRoutine).mockResolvedValue(
        planned(8, 10, [{ set: 1, weight_kg: 55, reps: null, completed: true }, { set: 2, weight_kg: null, reps: 9, completed: true }]),
      )
      vi.mocked(saveSharedSet).mockResolvedValue(undefined)
      await open({ exercises: {}, days: checkedDay })
      await click(host.querySelector('.hhr-ex-head'))
      expect(button('Hice lo indicado')?.textContent).toContain('Anotar los kilos en la serie tildada')
      await click(button('Hice lo indicado'))
      expect(saveSharedSet).toHaveBeenCalledTimes(1)
      expect(saveSharedSet).toHaveBeenLastCalledWith('test-token', 'ex', 2, 60, true, 9)
      expect(values()).toEqual(['', '55', '9', '60'])
    })
  })

  it('el cierre del día ocupa poco hasta completar las series', async () => {
    vi.mocked(saveSharedSet).mockResolvedValue(undefined)
    await open({ exercises: {}, days: checkedDay })
    expect(host.querySelector('.hhr-close-actions.is-early')).not.toBeNull()
    await click(host.querySelector('.hhr-ex-head'))
    await click(host.querySelectorAll('.hhr-setcheck')[0])
    expect(host.textContent).toContain('Te falta 1 serie esta semana')
    await click(host.querySelectorAll('.hhr-setcheck')[1])
    expect(host.querySelector('.hhr-close-actions')).not.toBeNull()
    expect(host.querySelector('.hhr-close-actions.is-early')).toBeNull()
  })

  describe('peso total o por lado (feedback nov19, tanda 3)', () => {
    const withWeight = (): SharedRoutine => {
      const day = routine.routine!.blocks[0]!.days[0]!
      const base = day.exercises[0]!
      return {
        ...routine,
        routine: {
          ...routine.routine!,
          blocks: [{ ...routine.routine!.blocks[0]!, days: [{ ...day, exercises: [{
            ...base, weight_kg: 100, technical_notes: '[[META]]\n{"weightMode":"lado"}\n[[/META]]',
            logs: [{ set: 1, weight_kg: 40, reps: 8, completed: true }],
          }] }] }],
        },
      }
    }

    it('muestra lo indicado por lado y cambia el modo de lo ya anotado', async () => {
      vi.mocked(fetchSharedRoutine).mockResolvedValue(withWeight())
      vi.mocked(saveSharedSet).mockResolvedValue(undefined)
      await open({ exercises: {}, days: checkedDay, setModes: { ex: { 1: 'lado' } } })
      await click(host.querySelector('.hhr-ex-head'))
      expect(host.querySelector('.hhr-settarget')?.textContent).toContain('40 kg por lado')
      expect(host.querySelector('.hhr-sets-head')?.textContent).toContain('Kg por lado')
      expect(host.querySelector('.hhr-setprev')).toBeNull()
      const total = host.querySelector('.hhr-kgmode input[value="total"]') as HTMLInputElement
      expect((host.querySelector('.hhr-kgmode input[value="lado"]') as HTMLInputElement).checked).toBe(true)
      await click(total)
      expect(saveSharedSet).toHaveBeenCalledWith('test-token', 'ex', 1, 40, true, 8, 'total')
      expect(host.querySelector('.hhr-sets-head')?.textContent).not.toContain('por lado')
    })

    it('sin la migración no ofrece elegir y guarda como antes', async () => {
      vi.mocked(fetchSharedRoutine).mockResolvedValue(withWeight())
      await open({ exercises: {}, days: checkedDay })
      await click(host.querySelector('.hhr-ex-head'))
      expect(host.querySelector('.hhr-kgmode')).toBeNull()
      expect(host.querySelector('.hhr-settarget')?.textContent).toContain('40 kg por lado')
    })
  })

  it('muestra la nota propia del ejercicio en la tarjeta y adentro', async () => {
    await open({ exercises: {}, days: checkedDay, selfNotes: { sentadilla: 'Sacar pecho' } })
    expect(host.querySelector('.hhr-ex-mynote')?.textContent).toContain('Sacar pecho')
    await click(host.querySelector('.hhr-ex-head'))
    expect(host.querySelector('.hhr-mynote p')?.textContent).toBe('Sacar pecho')
  })

  it('guarda una nota propia nueva con el nombre del ejercicio como clave', async () => {
    vi.mocked(saveSharedExerciseSelfNote).mockResolvedValue(undefined)
    await open({ exercises: {}, days: checkedDay, selfNotes: {} })
    expect(host.querySelector('.hhr-ex-mynote')).toBeNull()
    await click(host.querySelector('.hhr-ex-head'))
    await click(button('Agregar una nota para mí'))
    await type(host.querySelector('.hhr-mynote textarea'), '  Bajar lento ')
    await click(button('Guardar nota'))
    expect(saveSharedExerciseSelfNote).toHaveBeenCalledWith('test-token', 'sentadilla', 'Bajar lento')
    expect(host.querySelector('.hhr-ex-mynote')?.textContent).toContain('Bajar lento')
    expect(host.querySelector('.hhr-mynote textarea')).toBeNull()
  })

  it('sin la migración de notas propias no ofrece agregarlas', async () => {
    await open({ exercises: {}, days: checkedDay })
    await click(host.querySelector('.hhr-ex-head'))
    expect(button('Agregar una nota para mí')).toBeUndefined()
  })

  describe('«Ver como profe» y notas para el alumno (feedback nov19, tanda 4)', () => {
    const withLog = (warmup: string | null = null): SharedRoutine => {
      const day = routine.routine!.blocks[0]!.days[0]!
      const base = day.exercises[0]!
      return {
        ...routine,
        routine: {
          ...routine.routine!,
          blocks: [{ ...routine.routine!.blocks[0]!, days: [{ ...day, warmup_notes: warmup, exercises: [{ ...base, logs: [{ set: 1, weight_kg: 60, reps: 8, completed: true }] }] }] }],
        },
      }
    }

    it('el entrenador ve lo anotado sin poder tocarlo, sin chequeo ni consulta, y deja una nota', async () => {
      vi.mocked(canPreviewRoutine).mockResolvedValue(true)
      vi.mocked(fetchSharedRoutine).mockResolvedValue(withLog())
      vi.mocked(fetchShareOwner).mockResolvedValue({ owner_id: 'owner', student_id: 'student' })
      vi.mocked(fetchCoachNotes).mockResolvedValue({})
      vi.mocked(saveCoachNote).mockResolvedValue({ note: 'Subí 2,5 kg', updated_at: '2026-11-19T10:00:00Z', dismissed_at: null })
      await open({ exercises: { ex: { note: 'Me costó', effort: 7 } }, days: {} }, '/rutina/test-token?vista=profe')
      expect(host.querySelector('.hhr-preview')?.textContent).toContain('Vista del entrenador')
      expect(host.querySelector('.hhr-must')).toBeNull()
      expect(host.querySelector('.hhr-checkin')).toBeNull()
      expect(button('Consulta urgente')).toBeUndefined()
      await click(host.querySelector('.hhr-ex-head'))
      const kg = host.querySelector('.hhr-kgfield:not(.hhr-repsfield) input') as HTMLInputElement
      expect(kg.value).toBe('60')
      // Lo del alumno queda dentro de un fieldset deshabilitado (el navegador deshabilita todo lo de adentro).
      const locked = (el: Element | null) => (el?.closest('fieldset') as HTMLFieldSetElement | null)?.disabled === true
      expect(locked(kg)).toBe(true)
      expect(locked(host.querySelector('.hhr-setcheck'))).toBe(true)
      expect((host.querySelector('.hhr-exfb textarea') as HTMLTextAreaElement).value).toBe('Me costó')
      expect(locked(host.querySelector('.hhr-exfb textarea'))).toBe(true)
      const note = host.querySelector('.hhr-coachnote.is-edit textarea') as HTMLTextAreaElement
      expect(locked(note)).toBe(false)
      await type(note, 'Subí 2,5 kg')
      await act(async () => note.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
      expect(saveCoachNote).toHaveBeenCalledWith('owner', 'student', 'sentadilla', 'Subí 2,5 kg')
      expect(host.querySelector('.hhr-ex-coachnote')?.textContent).toContain('Tu nota: Subí 2,5 kg')
    })

    it('el alumno ve la nota del entrenador y la puede ocultar', async () => {
      vi.mocked(dismissSharedCoachNote).mockResolvedValue(undefined)
      await open({ exercises: {}, days: checkedDay, coachNotes: { sentadilla: { note: 'Bajá lento', updated_at: '2026-11-19T10:00:00Z' } } })
      expect(host.querySelector('.hhr-ex-coachnote')?.textContent).toContain('Nota de Tomás')
      await click(host.querySelector('.hhr-ex-head'))
      expect(host.querySelector('.hhr-coachnote p')?.textContent).toBe('Bajá lento')
      await click(host.querySelector('.hhr-coachnote-hide input'))
      expect(dismissSharedCoachNote).toHaveBeenCalledWith('test-token', 'sentadilla')
      expect(host.querySelector('.hhr-coachnote')).toBeNull()
      expect(host.querySelector('.hhr-ex-coachnote')).toBeNull()
    })

    it('la entrada en calor muestra los videos pegados en el texto', async () => {
      vi.mocked(fetchSharedRoutine).mockResolvedValue(withLog('1) Movilidad de cadera https://youtu.be/dQw4w9WgXcQ\n2) 5 min de bici'))
      await open({ exercises: {}, days: checkedDay })
      const items = [...host.querySelectorAll('.hhr-warmup li')]
      expect(items[0]?.textContent).toBe('1) Movilidad de cadera')
      expect(items[0]?.querySelector('iframe')?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
      expect(items[1]?.querySelector('iframe')).toBeNull()
    })
  })

  it('modo explicación (feedback 04/12): sin habilitar, se ve entera, sin chequeo y sin poder anotar', async () => {
    vi.mocked(fetchSharedRoutine).mockResolvedValue({ ...routine, routine: { ...routine.routine!, id: 'r1' } })
    vi.mocked(fetchSharedRoutineEnabled).mockResolvedValue(false)
    await open({ exercises: {}, days: {} })
    expect(host.querySelector('.hhr-preview')?.textContent).toContain('Tu rutina nueva')
    expect(host.querySelector('.hhr-must')).toBeNull()
    expect(host.querySelector('fieldset.hhr-ro')?.hasAttribute('disabled')).toBe(true)
    expect(fetchSharedRoutineEnabled).toHaveBeenCalledWith('test-token', 'r1')
  })

  it('vista previa del entrenador: sin chequeo obligatorio y con el aviso arriba', async () => {
    vi.mocked(canPreviewRoutine).mockResolvedValue(true)
    await open({ exercises: {}, days: {} }, '/rutina/test-token?vista=entrenador')
    expect(host.querySelector('.hhr-preview')?.textContent).toContain('Vista previa del entrenador')
    expect(host.querySelector('.hhr-must')).toBeNull()
    expect(host.querySelector('.hhr-ex-head')).not.toBeNull()
    await click(host.querySelector('.hhr-preview-toggle input'))
    expect(host.querySelector('.hhr-must')).not.toBeNull()
  })

  it('con ?vista=entrenador pero sin ser el dueño, es el link normal', async () => {
    vi.mocked(canPreviewRoutine).mockResolvedValue(false)
    await open({ exercises: {}, days: {} }, '/rutina/test-token?vista=entrenador')
    expect(host.querySelector('.hhr-preview')).toBeNull()
    expect(host.querySelector('.hhr-must')).not.toBeNull()
  })
})
