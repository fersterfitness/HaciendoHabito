import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { copyWhatsAppMessage } from '@/lib/whatsapp'
import { StudentRoutineLinkCard } from './StudentRoutineLinkCard'

vi.mock('@/stores/authStore', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'coach' } }) }))
vi.mock('@/lib/whatsapp', () => ({ copyWhatsAppMessage: vi.fn(async () => true) }))
vi.mock('@/lib/routine/sharedRoutine', async (original) => ({
  ...(await original<typeof import('@/lib/routine/sharedRoutine')>()),
  findRoutineShareToken: vi.fn(async () => 'token-1'),
}))

let host: HTMLDivElement
let root: Root
beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<StudentRoutineLinkCard studentId="student" />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

it('«Ver como alumno» abre la vista previa, que no guarda nada', () => {
  const link = [...host.querySelectorAll('a')].find((a) => a.textContent?.includes('Ver como alumno'))
  expect(link?.getAttribute('href')).toMatch(/\/rutina\/token-1\?vista=entrenador$/)
})

it('al alumno se le copia el enlace real, no la vista previa', async () => {
  const copy = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Copiar enlace'))
  await act(async () => copy?.click())
  expect(copyWhatsAppMessage).toHaveBeenCalledWith(expect.stringMatching(/\/rutina\/token-1$/))
})
