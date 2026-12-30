import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Check, ImageIcon, MapPin, Play, Plus, Search, X } from 'lucide-react'
import { RoleIcon } from '@/components/marketplace/PublicShell'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { MARKETPLACE_ROLES, MARKETPLACE_SPORTS, durationPer, formatPrice, modalityLabel, roleArea, roleLabel, whatsappDigits, type MarketplaceRole } from '@/lib/marketplace'
import { getInitials } from '@/lib/utils'
import { HISTORIAS_EJEMPLO, PROFESIONALES_EJEMPLO, type WebProfessional } from './ejemplo'
import { HeroFigure } from './HeroFigure'
import './web-nueva.css'

const PASOS = [
  { titulo: 'Conocés y elegís', texto: 'Mirás qué hace cada profesional, cómo trabaja y cuánto sale.' },
  { titulo: 'Armás tu equipo', texto: 'Sumás un plan de cada uno. El total es la suma, sin letra chica.' },
  { titulo: 'Mandás tu solicitud', texto: 'Dejás tus datos y te escriben por WhatsApp para arrancar.' },
]

/** professionalId → planId elegido. */
type Team = Record<string, string>

const planOf = (p: WebProfessional, planId: string | undefined) => p.planes.find((x) => x.id === planId) ?? null
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/**
 * Web nueva, de ejemplo (respuesta del entrenador, 30/12/2026: «armalo como ejemplo, después cargo lo real»).
 * No se enlaza desde ningún lado, no aparece en buscadores y su formulario no envía nada.
 */
export function WebNuevaPage() {
  const [team, setTeam] = useState<Team>({})
  const [rol, setRol] = useState<MarketplaceRole | ''>('')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const catalogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const before = document.title
    document.title = 'Web nueva (ejemplo) · Haciéndolo Hábito'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.append(robots)
    return () => {
      document.title = before
      robots.remove()
    }
  }, [])

  const list = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    return PROFESIONALES_EJEMPLO.filter((p) => (!rol || p.rol === rol) && words.every((w) => norm([p.nombre, roleLabel(p.rol), roleArea(p.rol), p.ubicacion, ...p.especialidades].join(' ')).includes(w)))
  }, [rol, q])
  const chosen = PROFESIONALES_EJEMPLO.flatMap((p) => {
    const plan = planOf(p, team[p.id])
    return plan ? [{ p, plan }] : []
  })
  const total = chosen.reduce((n, c) => n + c.plan.precio, 0)
  const open = PROFESIONALES_EJEMPLO.find((p) => p.id === openId) ?? null

  const pick = (p: WebProfessional, planId: string) => setTeam((t) => ({ ...t, [p.id]: planId }))
  const drop = (id: string) =>
    setTeam((t) => {
      const next = { ...t }
      delete next[id]
      return next
    })
  const goRole = (r: MarketplaceRole) => {
    setQ('')
    setRol(r)
    catalogRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="hhw">
      <p className="hhw-notice" role="note">
        Web de ejemplo: los profesionales, los planes y los precios son inventados.
      </p>
      <header className="hhw-bar">
        <a href="#inicio" className="hhw-logo">
          <img src="/app-icon.svg" alt="" width={34} height={34} />
          <span>Haciéndolo Hábito</span>
        </a>
        <nav aria-label="Principal">
          <a href="#profesionales">Profesionales</a>
          <a href="#historias">Historias</a>
          <a href="#como-funciona">Cómo funciona</a>
        </nav>
        <a href="#equipo" className="hhw-btn is-small">
          Mi equipo{chosen.length ? <b>{chosen.length}</b> : null}
        </a>
      </header>

      <section className="hhw-hero" id="inicio">
        <div className="hhw-hero-text">
          <h1>
            Armá tu equipo. <em>Hacelo hábito.</em>
          </h1>
          <p>Elegí quién te entrena, quién te ordena la comida y quién te acompaña. Cada profesional con su plan y su precio, todos detrás del mismo objetivo: el tuyo.</p>
          <div className="hhw-actions">
            <a href="#profesionales" className="hhw-btn">
              Armar mi equipo <ArrowRight size={18} aria-hidden />
            </a>
            <a href="#como-funciona" className="hhw-link">
              Cómo funciona
            </a>
          </div>
        </div>
        <HeroFigure />
      </section>

      <section className="hhw-catalog" id="profesionales" ref={catalogRef}>
        <div className="hhw-catalog-list">
          <h2>Elegí a tus profesionales</h2>
          <label className="hhw-search">
            <Search size={18} aria-hidden />
            <input type="search" placeholder="Nombre, especialidad o ciudad" aria-label="Buscar profesional" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="hhw-chips" role="group" aria-label="Filtrar por área">
            <Button variant="ghost" type="button" aria-pressed={!rol} onClick={() => setRol('')}>
              Todos
            </Button>
            {MARKETPLACE_ROLES.map((r) => (
              <Button variant="ghost" key={r.value} type="button" aria-pressed={rol === r.value} onClick={() => setRol(r.value)}>
                {r.area}
              </Button>
            ))}
          </div>
          {list.length ? (
            <ul className="hhw-cards">
              {list.map((p) => (
                <ProfessionalCard key={p.id} p={p} planId={team[p.id]} onPick={(id) => pick(p, id)} onDrop={() => drop(p.id)} onOpen={() => setOpenId(p.id)} />
              ))}
            </ul>
          ) : (
            <p className="hhw-empty">
              Nadie coincide con esa búsqueda.{' '}
              <Button variant="ghost"
                type="button"
                className="hhw-link"
                onClick={() => {
                  setQ('')
                  setRol('')
                }}
              >
                Ver a todos
              </Button>
            </p>
          )}
        </div>
        <TeamBoard chosen={chosen} total={total} onDrop={drop} onRole={goRole} />
      </section>

      <section className="hhw-together">
        <h2>Cuando se hablan entre ellos, vos no hacés de mensajero</h2>
        <div className="hhw-together-cols">
          <div>
            <RoleIcon rol="entrenador" className="hhw-icon" />
            <h3>Tu entrenador</h3>
            <p>Sabe si estás en una etapa de comer menos y ajusta el volumen antes de que llegues agotado.</p>
          </div>
          <div>
            <RoleIcon rol="nutricionista" className="hhw-icon" />
            <h3>Tu nutricionista</h3>
            <p>Sabe qué días entrenás fuerte y acomoda las comidas alrededor de esos días.</p>
          </div>
          <div className="is-you">
            <h3>Vos</h3>
            <p>Seguís un solo camino. Podés empezar con uno y sumar al otro cuando quieras: no es un paquete cerrado.</p>
          </div>
        </div>
      </section>

      <section className="hhw-stories" id="historias">
        <h2>Historias contadas por quienes las vivieron</h2>
        <ul>
          {HISTORIAS_EJEMPLO.map((h) => (
            <li key={h.id} className={h.tipo === 'video' ? 'is-video' : undefined}>
              <span className="hhw-slot" aria-hidden>
                {h.tipo === 'video' ? <Play size={30} /> : <ImageIcon size={28} />}
              </span>
              <h3>{h.titulo}</h3>
              <p>{h.detalle}</p>
            </li>
          ))}
        </ul>
        <p className="hhw-muted">Estos lugares esperan material real y con permiso. No se inventan testimonios.</p>
      </section>

      <section className="hhw-steps" id="como-funciona">
        <h2>Cómo funciona</h2>
        <ol>
          {PASOS.map((s) => (
            <li key={s.titulo}>
              <h3>{s.titulo}</h3>
              <p>{s.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <RequestForm chosen={chosen} total={total} />

      <footer className="hhw-foot">
        <span>Haciéndolo Hábito</span>
        <span>Cada profesional carga sus planes y sus precios.</span>
      </footer>

      {chosen.length ? (
        <a href="#equipo" className="hhw-teambar">
          <span>
            <b>Tu equipo · {chosen.length}</b>
            <small>{chosen.map((c) => c.p.nombre.split(' ')[0]).join(', ')}</small>
          </span>
          <strong>{formatPrice(total)}</strong>
          <ArrowRight size={20} aria-hidden />
        </a>
      ) : null}

      <Modal open={!!open} onClose={() => setOpenId(null)} title={open?.nombre} description={open ? `${roleLabel(open.rol)} · ${open.ubicacion} · ${modalityLabel(open.modalidad)}` : undefined} size="lg">
        {open ? (
          <div className="hhw-profile">
            <p>{open.bio}</p>
            <p>
              <b>Cómo trabaja.</b> {open.enfoque}
            </p>
            <PlanPicker p={open} planId={team[open.id]} onPick={(id) => pick(open, id)} onDrop={() => drop(open.id)} detailed />
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function PlanPicker({ p, planId, onPick, onDrop, detailed = false }: { p: WebProfessional; planId?: string; onPick: (planId: string) => void; onDrop: () => void; detailed?: boolean }) {
  return (
    <ul className="hhw-plans" aria-label={`Planes de ${p.nombre}`}>
      {p.planes.map((plan) => {
        const on = plan.id === planId
        return (
          <li key={plan.id}>
            <button type="button" aria-pressed={on} aria-label={`${on ? 'Quitar' : 'Sumar'} ${plan.titulo} de ${p.nombre}, ${formatPrice(plan.precio)}`} onClick={() => (on ? onDrop() : onPick(plan.id))}>
              <span className="hhw-plan-name">
                {plan.titulo}
                {detailed ? <small>{plan.incluye.join(' · ')}</small> : null}
              </span>
              <span className="hhw-plan-price">
                {formatPrice(plan.precio)}
                <small>{durationPer(plan.duracion)}</small>
              </span>
              <span className="hhw-plan-mark" aria-hidden>
                {on ? <Check size={16} /> : <Plus size={16} />}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function ProfessionalCard({ p, planId, onPick, onDrop, onOpen }: { p: WebProfessional; planId?: string; onPick: (id: string) => void; onDrop: () => void; onOpen: () => void }) {
  return (
    <li className="hhw-card" data-on={!!planId}>
      <div className="hhw-card-top">
        <span className="hhw-photo">
          {p.foto_url ? <img src={p.foto_url} alt="" loading="lazy" /> : <RoleIcon rol={p.rol} className="hhw-photo-icon" />}
        </span>
        <div>
          <p className="hhw-role">{roleLabel(p.rol)}</p>
          <h3>{p.nombre}</h3>
          <p className="hhw-place">
            <MapPin size={14} aria-hidden /> {p.ubicacion} · {modalityLabel(p.modalidad)}
          </p>
        </div>
      </div>
      <p className="hhw-bio">{p.bio}</p>
      <p className="hhw-tags">{p.especialidades.join(' · ')}</p>
      <PlanPicker p={p} planId={planId} onPick={onPick} onDrop={onDrop} />
      <Button variant="ghost" type="button" className="hhw-link" onClick={onOpen}>
        Conocer a {p.nombre.split(' ')[0]}
      </Button>
    </li>
  )
}

/** La pizarra: cada área es un puesto. Los libres invitan a completarlos; los ocupados se pueden cambiar o quitar. */
function TeamBoard({ chosen, total, onDrop, onRole }: { chosen: { p: WebProfessional; plan: WebProfessional['planes'][number] }[]; total: number; onDrop: (id: string) => void; onRole: (r: MarketplaceRole) => void }) {
  return (
    <aside className="hhw-board" id="equipo" aria-label="Tu equipo">
      <h2>Tu equipo</h2>
      <ul className="hhw-spots">
        {MARKETPLACE_ROLES.map((r) => {
          const own = chosen.filter((c) => c.p.rol === r.value)
          if (!own.length)
            return (
              <li key={r.value}>
                <button type="button" className="hhw-spot is-free" onClick={() => onRole(r.value)}>
                  <span className="hhw-spot-mark" aria-hidden>
                    <Plus size={20} />
                  </span>
                  <span className="hhw-spot-text">
                    <b>{r.area}</b>
                    <small>Puesto libre</small>
                  </span>
                </button>
              </li>
            )
          return own.map(({ p, plan }) => (
            <li key={p.id}>
              <div className="hhw-spot">
                <span className="hhw-spot-mark" aria-hidden>
                  {getInitials(p.nombre)}
                </span>
                <span className="hhw-spot-text">
                  <b>{p.nombre}</b>
                  <small>
                    {plan.titulo} · {formatPrice(plan.precio)}
                  </small>
                </span>
                <Button variant="ghost" type="button" className="hhw-spot-drop" aria-label={`Quitar a ${p.nombre}`} onClick={() => onDrop(p.id)}>
                  <X size={18} aria-hidden />
                </Button>
              </div>
            </li>
          ))
        })}
      </ul>
      <p className="hhw-total" aria-live="polite">
        <span>{chosen.length ? `Total de ${chosen.length} ${chosen.length === 1 ? 'plan' : 'planes'}` : 'Sumá un plan para empezar'}</span>
        <strong>{formatPrice(total)}</strong>
      </p>
      <a href="#solicitud" className="hhw-btn is-wide" aria-disabled={!chosen.length} onClick={(e) => !chosen.length && e.preventDefault()}>
        Continuar <ArrowRight size={18} aria-hidden />
      </a>
    </aside>
  )
}

type Field = 'nombre' | 'apellido' | 'whatsapp' | 'email' | 'deporte' | 'objetivo'
const EMPTY: Record<Field, string> = { nombre: '', apellido: '', whatsapp: '', email: '', deporte: '', objetivo: '' }

/** El formulario valida como el definitivo, pero en el ejemplo no manda nada (el real usa `submitTeamRequest`). */
function RequestForm({ chosen, total }: { chosen: { p: WebProfessional; plan: WebProfessional['planes'][number] }[]; total: number }) {
  const [v, setV] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<Field | 'equipo', string>>>({})
  const [sent, setSent] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (!chosen.length) next.equipo = 'Primero sumá al menos un plan a tu equipo.'
    if (v.nombre.trim().length < 2) next.nombre = 'Escribí tu nombre.'
    if (v.apellido.trim().length < 2) next.apellido = 'Escribí tu apellido.'
    const digits = whatsappDigits(v.whatsapp)
    if (!digits || digits.length > 15) next.whatsapp = 'Escribí tu WhatsApp con código de área.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) next.email = 'Revisá el email.'
    setErrors(next)
    const first = Object.keys(next).find((k) => k !== 'equipo')
    if (first) return formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
    if (!next.equipo) setSent(true)
  }

  const field = (name: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="hhw-field">
      {label}
      <input name={name} value={v[name]} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `hhw-${name}` : undefined} onChange={(e) => setV({ ...v, [name]: e.target.value })} {...props} />
      {errors[name] ? (
        <span id={`hhw-${name}`} className="hhw-error">
          {errors[name]}
        </span>
      ) : null}
    </label>
  )

  return (
    <section className="hhw-request" id="solicitud">
      <div>
        <h2>Mandá tu solicitud</h2>
        <p>
          {chosen.length ? `Vas con ${chosen.map((c) => c.p.nombre.split(' ')[0]).join(', ')}: ${formatPrice(total)}. ` : ''}
          Acá no se cobra nada. El pago se coordina por WhatsApp.
        </p>
      </div>
      {sent ? (
        <div className="hhw-sent" role="status">
          <h3>Así se va a ver la confirmación</h3>
          <p>Es una web de ejemplo: no se envió ni se guardó nada. En la definitiva, la solicitud llega a la app de los profesionales.</p>
          <Button variant="ghost" type="button" className="hhw-link" onClick={() => setSent(false)}>
            Volver al formulario
          </Button>
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} noValidate>
          {field('nombre', 'Nombre', { autoComplete: 'given-name', maxLength: 40 })}
          {field('apellido', 'Apellido', { autoComplete: 'family-name', maxLength: 40 })}
          {field('whatsapp', 'WhatsApp', { type: 'tel', autoComplete: 'tel', maxLength: 30 })}
          {field('email', 'Email', { type: 'email', autoComplete: 'email', maxLength: 120 })}
          <label className="hhw-field is-wide">
            Deporte o actividad (opcional)
            <select name="deporte" value={v.deporte} onChange={(e) => setV({ ...v, deporte: e.target.value })}>
              <option value="">Elegí uno</option>
              {MARKETPLACE_SPORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="hhw-field is-wide">
            ¿Qué querés lograr? (opcional)
            <textarea name="objetivo" rows={3} maxLength={800} value={v.objetivo} onChange={(e) => setV({ ...v, objetivo: e.target.value })} />
          </label>
          {errors.equipo ? (
            <p className="hhw-error is-wide" role="alert">
              {errors.equipo}
            </p>
          ) : null}
          <Button variant="ghost" type="submit" className="hhw-btn is-wide">
            Enviar solicitud
          </Button>
        </form>
      )}
    </section>
  )
}
