import { useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { fetchMembership, MEMBERSHIP_LABEL, membershipPrices, membershipStatus, planKind, rememberPin, type Membership, type MembershipAnswer } from '@/lib/routine/membership'
import type { StudentExtras } from '@/lib/routine/studentAppExtras'

const longDay = (ymd: string) => format(new Date(`${ymd}T12:00:00`), "d 'de' MMMM", { locale: es })

type Contact = { whatsapp?: string | null; proName?: string }

/** «Membresía»: plan, precio y fechas de pago. Se abre con los últimos 4 números del celular del alumno. */
export function MembershipCard({ token, answer, payment, onAnswer, ...contact }: { token: string; answer: MembershipAnswer; payment?: StudentExtras['payment'] | null; onAnswer: (a: MembershipAnswer) => void } & Contact) {
  return (
    <section className="hhr-card hhr-member" aria-label="Membresía">
      {answer.ok ? <Detail data={answer.data} payment={payment} {...contact} /> : <Unlock token={token} answer={answer} onAnswer={onAnswer} {...contact} />}
    </section>
  )
}

function WhatsAppLink({ whatsapp, proName, text }: Contact & { text: string }) {
  if (!whatsapp) return null
  return (
    <a className="hhr-pay-link" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
      <MessageCircle size={16} strokeWidth={2} aria-hidden /> Escribirle a {proName || 'tu entrenador'}
    </a>
  )
}

function Unlock({ token, answer, onAnswer, ...contact }: { token: string; answer: Extract<MembershipAnswer, { ok: false }>; onAnswer: (a: MembershipAnswer) => void } & Contact) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function open(e: FormEvent) {
    e.preventDefault()
    if (pin.length !== 4 || busy) return
    setBusy(true)
    setFailed(false)
    const res = await fetchMembership(token, pin)
    setBusy(false)
    if (!res) return setFailed(true)
    rememberPin(token, res.ok ? pin : null)
    if (!res.ok) setPin('')
    onAnswer(res)
  }

  const pro = contact.proName || 'tu entrenador'
  return (
    <>
      <h2>Tu membresía</h2>
      {answer.reason === 'no_phone' ? (
        <p className="hhr-member-note">Para abrirla hace falta tu celular. Pedile a {pro} que lo cargue en tu ficha.</p>
      ) : answer.reason === 'blocked' ? (
        <p className="hhr-member-note">Hubo varios intentos fallidos. Probá de nuevo en una hora o pedile a {pro} que revise el celular que tiene cargado.</p>
      ) : (
        <>
          <p className="hhr-member-note">Poné los últimos 4 números de tu celular para ver tu plan y tus fechas de pago. En este celular te lo pedimos una sola vez.</p>
          <form className="hhr-member-pin" onSubmit={(e) => void open(e)}>
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="0000"
              aria-label="Últimos 4 números de tu celular"
              aria-invalid={answer.reason === 'wrong'}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
            <Button type="submit" variant="ghost" disabled={pin.length !== 4 || busy}>
              {busy ? 'Abriendo…' : 'Ver'}
            </Button>
          </form>
          {failed ? (
            <p className="hhr-member-note is-err" role="alert">No se pudo abrir. Revisá tu conexión e intentá de nuevo.</p>
          ) : answer.reason === 'wrong' ? (
            <p className="hhr-member-note is-err" role="alert">
              Esos números no coinciden con el celular cargado.{answer.left != null ? ` ${answer.left === 1 ? 'Te queda 1 intento' : `Te quedan ${answer.left} intentos`}.` : ''}
            </p>
          ) : null}
        </>
      )}
      {answer.reason === 'no_phone' || answer.reason === 'blocked' ? <WhatsAppLink {...contact} text="¡Hola! No puedo abrir mi membresía en la app. ¿Me revisás el celular que tenés cargado?" /> : null}
    </>
  )
}

function Detail({ data, payment, ...contact }: { data: Membership; payment?: StudentExtras['payment'] | null } & Contact) {
  const { state, due, days } = membershipStatus(data.vip, payment, data.today)
  const prices = membershipPrices(data)
  const both = data.team.some((t) => t.type === 'trainer') && data.team.some((t) => t.type === 'nutritionist')
  const last = payment?.last_paid_on ?? null
  const note =
    state === 'vip'
      ? 'Tu plan no tiene costo: no hay nada para pagar.'
      : state === 'vencida'
        ? `Tu fecha era el ${longDay(due!)}. Si ya pagaste, avisale a ${contact.proName || 'tu entrenador'} para que lo registre.`
        : state === 'por_vencer'
          ? days === 0
            ? 'Hoy es tu fecha de pago.'
            : days === 1
              ? 'Mañana es tu fecha de pago.'
              : `Faltan ${days} días para tu próximo pago.`
          : state === 'sin_fecha'
            ? 'Todavía no hay una fecha de pago cargada.'
            : null
  return (
    <>
      <div className="hhr-member-head">
        <h2>Tu membresía</h2>
        <span className={`hhr-member-state is-${state}`}>{MEMBERSHIP_LABEL[state]}</span>
      </div>
      {data.vip ? (
        <div className="hhr-member-plan">
          <b>Plan VIP</b>
          <span>{both ? 'Entrenamiento y nutrición' : 'Asesoría personalizada'}</span>
        </div>
      ) : data.plans.length ? (
        data.plans.map((p, i) => (
          <div className="hhr-member-plan" key={`${p.name}-${i}`}>
            <b>{p.name}</b>
            <span>{[planKind(p), p.professional ? `con ${p.professional}` : '', prices.each[i]].filter(Boolean).join(' · ')}</span>
          </div>
        ))
      ) : (
        <p className="hhr-member-note">Todavía no figura el nombre de tu plan. Consultale a {contact.proName || 'tu entrenador'}.</p>
      )}
      {prices.total ? (
        <p className="hhr-member-price">
          {prices.total.price} <small>{prices.total.period}</small>
        </p>
      ) : null}
      {note ? <p className="hhr-member-note">{note}</p> : null}
      <dl className="hhr-member-rows">
        {data.vip ? null : (
          <>
            <div>
              <dt>Último pago</dt>
              <dd>{last ? longDay(last) : 'Sin registrar'}</dd>
            </div>
            <div>
              <dt>{state === 'vencida' ? 'Venció' : 'Próximo pago'}</dt>
              <dd>{due ? longDay(due) : 'Sin fecha'}</dd>
            </div>
          </>
        )}
        {data.team.length ? (
          <div>
            <dt>Te acompañan</dt>
            <dd>
              {data.team.map((t) => (
                <span key={`${t.type}-${t.name}`}>
                  {t.name} ({t.type === 'nutritionist' ? 'nutrición' : 'entrenamiento'})
                </span>
              ))}
            </dd>
          </div>
        ) : null}
      </dl>
      {data.vip ? null : <WhatsAppLink {...contact} text="¡Hola! Te escribo por mi membresía." />}
    </>
  )
}
