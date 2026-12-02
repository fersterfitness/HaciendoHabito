import { controlSelectClassName } from '@/lib/formControlClasses'
import { directoryToolbarBtnClassName } from '@/lib/primaryGradientCtaClasses'
import { ActionMenuV2 } from '@/components/v2/ActionMenuV2'
import { IconButton } from '@/components/ui/IconButton'
import { IS_V2 } from '@/lib/uiVersion'
import { SegmentedV2 } from '@/components/v2/ui'
import { Fragment, useEffect, useState, useRef, useMemo, type ReactNode } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useAppNavigate } from '@/hooks/useAppNavigate'
import { CountUp } from '@/components/ui/CountUp'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import {
  Plus,
  TrendingUp,
  TrendingDown,
  Search,
  Pencil,
  Trash2,
  Download,
  MessageCircle,
  AlertCircle,
  ChevronDown,
  Scale,
  Clock,
  type LucideIcon,
} from 'lucide-react'
import { PaymentMethodBadge } from '@/components/ui/PaymentMethodIcon'
import {
  deleteExpense,
  deleteIncome,
  useActiveStudents,
  useExpenses,
  useFinanceProfessionals,
  useFinanceStudentNames,
  useFinanceView,
  useIncomes,
  type IncomeWithStudent,
} from '@/data/finance'
import { useAuthStore } from '@/stores/authStore'
import { Header } from '@/components/layout/Header'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn, formatDate, formatCurrency } from '@/lib/utils'
import { useSlashSearchFocus } from '@/hooks/useSlashSearchFocus'
import { Button } from '@/components/ui/Button'
import type { Income, Expense, Student } from '@/types/database'
import { studentMonthlyFeeAmount } from '@/lib/students/studentTrainerPrefs'
import toast from 'react-hot-toast'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts'
import { chartAxis, chartBarCursor, chartBarRadius, chartGrid, compactCurrency } from '@/components/charts/chartKit'
import { normalizePhoneForWhatsApp, buildWhatsAppUrl } from '@/lib/whatsapp'
import { tableRowEnterStyle } from '@/lib/tableRowEnterAnimation'
import { PaymentsBoard } from '@/components/finances/PaymentsBoard'
import { FinanceFlowChartV2 } from '@/components/finances/FinanceFlowChartV2'
import { PriceIncreasePanel } from '@/components/finances/PriceIncreasePanel'
import { SegmentedControl } from '@/components/ui/SegmentedControl'

type Tab = 'income' | 'expenses'
const MES_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

const MES_LABELS_FULL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

const METHOD_LABEL: Record<string, string> = {
  efectivo_ars: 'Efectivo',
  efectivo_debito: 'Efectivo / Débito',
  cuenta_dni: 'Cuenta DNI',
  mercadopago: 'MercadoPago',
  debito: 'Débito',
  tarjeta_credito: 'Crédito',
  transferencia: 'Transferencia',
  otro: 'Otro',
}

const STATUS_CSV_LABEL: Record<string, string> = {
  cobrado: 'Cobrado',
  pendiente: 'Pendiente',
  cancelado: 'Cancelado',
}

const EXPENSE_TYPE_LABEL_CSV: Record<string, string> = {
  fijo: 'Fijo',
  variable: 'Variable',
}

function buildPaymentReminderWaUrl(phone: string | null | undefined, studentName: string, amount: number, mesLabel: string): string | null {
  const digits = normalizePhoneForWhatsApp(phone)
  if (!digits) return null
  const msg = [
    `Hola ${studentName}, te recuerdo que la cuota de ${mesLabel} está pendiente.`,
    '',
    `Monto: ${formatCurrency(amount)}`,
    '',
    'Cualquier consulta sobre el método de pago, avisame. Gracias!',
  ].join('\n')
  return buildWhatsAppUrl(digits, msg)
}

function expenseTypePillClass(expenseType: string): string {
  const base = 'inline-flex rounded border px-2 py-0.5 text-3xs font-semibold '
  if (expenseType === 'fijo') {
    return cn(
      base,
      'border-zinc-400/55 bg-ink-muted/10 text-ink-primary ',
    )
  }
  return cn(
    base,
    'border-status-expiring/45 bg-status-expiring/15 text-status-expiring',
  )
}

type MetricTone = 'default' | 'featured' | 'warning' | 'negative'

/** Tarjeta de métrica (mismo lenguaje que los KPIs del Inicio). */
function MetricTile({
  label,
  value,
  valueClassName,
  containerClassName,
  tone = 'default',
  icon: Icon,
}: {
  label: string
  value: ReactNode
  valueClassName?: string
  containerClassName?: string
  tone?: MetricTone
  icon?: LucideIcon
}) {
  const featured = tone === 'featured'
  return (
    <div
      className={cn(
        'group relative flex flex-col gap-1.5 overflow-hidden rounded-2xl border p-3 sm:p-4',
        'transition-colors duration-150',
        featured
          ? 'hh-cta border-transparent text-white'
          : 'border-surface-border bg-surface-card',
        containerClassName,
      )}
    >
      <div className="relative flex items-center gap-2">
        {Icon ? (
          <span
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-lg',
              featured ? 'bg-white/20 text-white' : 'bg-surface-elevated text-ink-secondary',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </span>
        ) : null}
        <p className={cn('text-2xs font-semibold ', featured ? 'text-white/85' : 'text-ink-muted')}>
          {label}
        </p>
      </div>
      <p
        className={cn(
          'relative text-lg font-semibold tracking-tight tabular-nums sm:text-2xl',
          valueClassName ??
            (featured
              ? 'text-white'
              : tone === 'negative'
                  ? 'text-status-expired'
                  : 'text-ink-primary'),
        )}
      >
        {value}
      </p>
    </div>
  )
}

/** Tooltip propio — Recharts suele usar labels oscuros ilegibles; acá definimos texto explícito. */
function AnnualIncomeTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ value?: unknown }>
  label?: unknown
}) {
  if (!active || !payload?.length) return null
  const raw = payload[0]?.value
  const value =
    typeof raw === 'number' ? raw : Number(typeof raw === 'string' ? raw.replace(',', '.') : raw ?? NaN)

  const safeLabel = label != null ? String(label) : '—'

  return (
    <div className="pointer-events-none min-w-[7.5rem] rounded-xl border border-surface-border bg-surface-card/95 px-3 py-2 text-left shadow-pop backdrop-blur">
      <p className="text-2xs font-semibold text-ink-primary">{safeLabel}</p>
      <p className="mt-1 font-semibold tabular-nums leading-tight text-body-sm text-brand-primary">
        {Number.isFinite(value) ? formatCurrency(value) : formatCurrency(0)}
      </p>
      <p className="mt-1.5 border-t border-surface-border pt-1.5 text-3xs font-medium text-ink-secondary ">
        Cobrado (ingresos)
      </p>
    </div>
  )
}

export function FinancesPage() {
  const navigate = useAppNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuthStore()

  const [tab, setTab] = useState<Tab>((searchParams.get('tab') as Tab) === 'expenses' ? 'expenses' : 'income')
  // Superadmin de Finanzas (Tomi): puede mirar los números de otros profesionales, solo para leer.
  const professionals = useFinanceProfessionals().data ?? []
  const isFinanceSuperadmin = professionals.length > 0
  const viewOwner = useFinanceView((s) => s.owner)
  const setViewOwner = useFinanceView((s) => s.setOwner)
  useEffect(() => () => setViewOwner(null), [setViewOwner])
  const readOnly = viewOwner !== null && viewOwner !== user?.id
  const studentNames = useFinanceStudentNames(isFinanceSuperadmin && readOnly).data
  const proName = useMemo(() => new Map(professionals.map((p) => [p.id, p.full_name])), [professionals])
  const incomesQuery = useIncomes()
  const expensesQuery = useExpenses()
  const studentsQuery = useActiveStudents()
  const incomes = useMemo(() => {
    const list = incomesQuery.data ?? []
    if (!studentNames) return list
    // Cobros ajenos: el nombre del alumno no viene en la consulta (RLS); se completa aparte.
    return list.map((i) =>
      i.student?.full_name || !i.student_id ? i : ({ ...i, student: { full_name: studentNames.get(i.student_id) ?? '' } }) as IncomeWithStudent,
    )
  }, [incomesQuery.data, studentNames])
  const expenses = useMemo(() => expensesQuery.data ?? [], [expensesQuery.data])
  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data])
  const loading = incomesQuery.isPending || expensesQuery.isPending
  const [search, setSearch] = useState('')
  /** v2: movimientos de a tandas (sin scroll interno). */
  const [shownRows, setShownRows] = useState(ROWS_STEP)
  const [scopeFilter, setScopeFilter] = useState<'all' | 'business' | 'personal'>('business')
  useEffect(() => setShownRows(ROWS_STEP), [tab, search, scopeFilter])

  const [deleteIncomeTarget, setDeleteIncomeTarget] = useState<IncomeWithStudent | null>(null)
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState(false)
  const dataUpdatedAt = incomesQuery.dataUpdatedAt ? new Date(incomesQuery.dataUpdatedAt) : null
  const financesSearchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const err = incomesQuery.error ?? expensesQuery.error
    if (err) toast.error(err.message)
  }, [incomesQuery.error, expensesQuery.error])

  useSlashSearchFocus(financesSearchRef)

  // Listas memorizadas: los contadores animados re-renderizan la página en cada cuadro y
  // recharts reinicia su animación si el array del gráfico cambia de referencia (bucle infinito).
  const incomesFiltered = useMemo(
    () => incomes.filter((i) => scopeFilter === 'all' || (i.scope ?? 'business') === scopeFilter),
    [incomes, scopeFilter],
  )

  const expensesFiltered = expenses.filter((e) => {
    if (scopeFilter === 'all') return true
    return (e.scope ?? 'business') === scopeFilter
  })

  const filteredIncomes = useMemo(
    () =>
      incomesFiltered.filter(
        (i) =>
          i.description.toLowerCase().includes(search.toLowerCase()) ||
          (i.student?.full_name ?? '').toLowerCase().includes(search.toLowerCase()) ||
          i.category.toLowerCase().includes(search.toLowerCase()) ||
          i.income_type.toLowerCase().includes(search.toLowerCase()),
      ),
    [incomesFiltered, search],
  )
  const filteredExpenses = expensesFiltered.filter(
    (e) =>
      e.description.toLowerCase().includes(search.toLowerCase()) ||
      e.category.toLowerCase().includes(search.toLowerCase()) ||
      (e.subcategory ?? '').toLowerCase().includes(search.toLowerCase()),
  )

  /** Totales alineados al listado cuando hay búsqueda en la pestaña activa. */
  const incomesForAggregates = tab === 'income' && search.trim() !== '' ? filteredIncomes : incomesFiltered
  const expensesForAggregates = tab === 'expenses' && search.trim() !== '' ? filteredExpenses : expensesFiltered
  /** Cuotas de alumnos: solo cobros HH (negocio). */
  const businessIncomesOnly = incomes.filter((i) => (i.scope ?? 'business') === 'business')

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t === 'expenses' || t === 'income') setTab(t)
  }, [searchParams])

  function switchTab(t: Tab) {
    setTab(t)
    setSearch('')
    setSearchParams({ tab: t })
  }

  async function handleDeleteIncome() {
    if (!deleteIncomeTarget || !user) return
    setDeleting(true)
    try {
      await deleteIncome(deleteIncomeTarget.id, user.id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo eliminar')
      return
    } finally {
      setDeleting(false)
    }
    toast.success('Ingreso eliminado')
    setDeleteIncomeTarget(null)
  }

  async function handleDeleteExpense() {
    if (!deleteExpenseTarget || !user) return
    setDeleting(true)
    try {
      await deleteExpense(deleteExpenseTarget.id, user.id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo eliminar')
      return
    } finally {
      setDeleting(false)
    }
    toast.success('Gasto eliminado')
    setDeleteExpenseTarget(null)
  }

  const totalIngresos = incomesForAggregates.filter((i) => i.status === 'cobrado').reduce((s, i) => s + i.amount, 0)
  const totalPendiente = incomesForAggregates.filter((i) => i.status === 'pendiente').reduce((s, i) => s + i.amount, 0)
  const totalGastos = expensesForAggregates.reduce((s, e) => s + e.amount, 0)
  const balance = totalIngresos - totalGastos

  const now = new Date()
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`


  /** Caja práctica (feedback entrenador): efectivo neto del mes + gastos Cuenta DNI → sugerencia «a transferir». Solo ámbito personal. */
  const personalCashTransferHint = useMemo(() => {
    const cashMethods = ['efectivo_ars', 'efectivo_debito'] as const
    const inc = incomes.filter((i) => (i.scope ?? 'business') === 'personal' && i.status === 'cobrado' && i.income_date.startsWith(thisMonthKey))
    const exp = expenses.filter((e) => (e.scope ?? 'business') === 'personal' && e.expense_date.startsWith(thisMonthKey))
    const efectivoIn = inc.filter((i) => cashMethods.includes(i.payment_method as (typeof cashMethods)[number])).reduce((s, i) => s + i.amount, 0)
    const efectivoOut = exp.filter((e) => cashMethods.includes(e.payment_method as (typeof cashMethods)[number])).reduce((s, e) => s + e.amount, 0)
    const efectivoNet = efectivoIn - efectivoOut
    const gastosDni = exp.filter((e) => e.payment_method === 'cuenta_dni').reduce((s, e) => s + e.amount, 0)
    const ingresosDni = inc.filter((i) => i.payment_method === 'cuenta_dni').reduce((s, i) => s + i.amount, 0)
    const totalATransferir = efectivoNet + gastosDni
    return { efectivoIn, efectivoOut, efectivoNet, gastosDni, ingresosDni, totalATransferir }
  }, [incomes, expenses, thisMonthKey])

  const deudores = students
    .map((s) => {
      const cuota = studentMonthlyFeeAmount(s)
      if (cuota == null) return null
      const paid = businessIncomesOnly
        .filter((i) => i.status === 'cobrado' && i.student_id === s.id && i.income_date.startsWith(thisMonthKey))
        .reduce((sum, i) => sum + i.amount, 0)
      if (paid >= cuota) return null
      return { student: s, cuota, paid, pending: cuota - paid }
    })
    .filter(Boolean) as { student: Student; cuota: number; paid: number; pending: number }[]

  const annualChartData = useMemo(() => {
    const base = new Date()
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth() - 11 + i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const total = incomesForAggregates
        .filter((inc) => inc.status === 'cobrado' && inc.income_date.startsWith(key))
        .reduce((s, inc) => s + inc.amount, 0)
      return { mes: MES_LABELS[d.getMonth()], total, isCurrent: key === thisMonthKey }
    })
  }, [incomesForAggregates, thisMonthKey])

  function exportCSV() {
    const isIncome = tab === 'income'
    const rows = isIncome
      ? [
          ['Fecha', 'Monto', 'Estado', 'Alumno', 'Tipo', 'Categoría', 'Método de pago', 'Descripción', 'Notas'],
          ...filteredIncomes.map((i) => [
            i.income_date,
            String(i.amount),
            STATUS_CSV_LABEL[i.status] ?? i.status,
            i.student?.full_name ?? '',
            i.income_type,
            i.category,
            METHOD_LABEL[i.payment_method] ?? i.payment_method,
            i.description,
            i.notes ?? '',
          ]),
        ]
      : [
          ['Fecha', 'Monto', 'Tipo', 'Descripción', 'Categoría', 'Subcategoría', 'Método de pago', 'Notas'],
          ...filteredExpenses.map((e) => [
            e.expense_date,
            String(e.amount),
            EXPENSE_TYPE_LABEL_CSV[e.expense_type] ?? e.expense_type,
            e.description,
            e.category,
            e.subcategory ?? '',
            METHOD_LABEL[e.payment_method] ?? e.payment_method,
            e.notes ?? '',
          ]),
        ]
    const csv = 'sep=;\n' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${isIncome ? 'ingresos' : 'gastos'}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    const n = Math.max(0, rows.length - 1)
    toast.success(n === 1 ? 'CSV descargado (1 fila)' : `CSV descargado (${n} filas)`)
  }

  /** Rejilla neutra · barras naranja de marca (mes actual más intenso) */
  const barFillDefault = 'rgb(var(--brand-primary) / 0.28)' // meses anteriores (el actual va con degradé)

  return (
    <div>
      <Header
        title="Finanzas"
        actions={
          IS_V2 ? (
            <>
              <Button size="sm" variant="secondary" icon={<TrendingDown className="h-3.5 w-3.5" />} onClick={() => navigate('/finances/expenses/new')} aria-label="Nuevo gasto">
                <span className="max-sm:sr-only">Gasto</span>
              </Button>
              <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => navigate('/finances/income/new')}>
                Ingreso
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="max-w-[1600px] space-y-4 px-4 py-5 lg:px-6 lg:py-6">
        {isFinanceSuperadmin ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label htmlFor="finance-owner" className="text-xs font-medium text-ink-secondary">
              Finanzas de
            </label>
            <select
              id="finance-owner"
              value={viewOwner ?? user?.id ?? ''}
              onChange={(e) => setViewOwner(e.target.value === user?.id ? null : e.target.value)}
              className="hh-focus h-9 min-w-[14rem] rounded-lg border border-surface-border bg-surface-card px-3 text-sm font-medium text-ink-primary outline-none"
            >
              <option value={user?.id ?? ''}>Mis finanzas</option>
              <option value="all">Todos los profesionales</option>
              {professionals
                .filter((p) => p.id !== user?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name || 'Sin nombre'}
                  </option>
                ))}
            </select>
            {readOnly ? (
              <span className="text-xs text-ink-muted">Solo lectura: los cobros y gastos los carga cada profesional.</span>
            ) : null}
          </div>
        ) : null}
        {IS_V2 ? (
          <SegmentedV2
            value={scopeFilter}
            onChange={(v) => setScopeFilter(v)}
            options={[
              { value: 'business' as const, label: 'Haciéndolo Hábito' },
              { value: 'personal' as const, label: 'Personal' },
              { value: 'all' as const, label: 'Todo' },
            ]}
          />
        ) : null}
        {/* KPI */}
        <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4', IS_V2 && 'hidden')}>
          <MetricTile label="Balance neto" value={<CountUp value={balance} format={formatCurrency} duration={2600} enabled={!loading} />} tone={balance < 0 ? 'negative' : 'default'} icon={Scale} />
          <MetricTile label="Cobrado total" value={<CountUp value={totalIngresos} format={formatCurrency} duration={2200} enabled={!loading} />} icon={TrendingUp} />
          <MetricTile label="Pendiente" value={<CountUp value={totalPendiente} format={formatCurrency} duration={2200} enabled={!loading} />} tone={totalPendiente > 0 ? 'warning' : 'default'} icon={Clock} />
          <MetricTile label="Total gastos" value={<CountUp value={totalGastos} format={formatCurrency} duration={2200} enabled={!loading} />} icon={TrendingDown} />
        </div>
        {IS_V2 && !loading ? <FinanceFlowChartV2 incomes={incomesFiltered} expenses={expensesFiltered} /> : null}
        <p className={cn('text-2xs leading-relaxed text-ink-muted', IS_V2 && 'hidden')}>
          Los montos siguen el filtro &ldquo;
          {scopeFilter === 'all' ? 'Todos los ámbitos' : scopeFilter === 'business' ? 'Haciéndolo hábito' : 'Vida personal'}
          &rdquo;.
          {search.trim() !== ''
            ? ` Con búsqueda activa en la pestaña ${tab === 'income' ? 'Ingresos' : 'Gastos'}, balance y barras cuentan solo filas que coinciden con esa búsqueda.`
            : ''}
          {' '}En ingresos, el desglose por método usa solo montos marcados como cobrados (plata efectiva).
        </p>

        {scopeFilter === 'personal' && !loading && (
          <div className="rounded-xl border border-surface-border/80 bg-surface-muted/25 px-4 py-3 ">
            <p className="text-2xs font-semibold text-ink-primary">Caja personal · {MES_LABELS_FULL[now.getMonth()]} {now.getFullYear()}</p>
            <p className="mt-1 text-3xs leading-relaxed text-ink-muted">
              <strong className="text-ink-secondary">Efectivo neto</strong> (ingresos en efectivo − gastos en efectivo) +{' '}
              <strong className="text-ink-secondary">gastos pagados con Cuenta DNI</strong> = referencia de{' '}
              <strong className="text-ink-primary">total a transferir</strong> a tu cuenta. Los ingresos que entran por Cuenta DNI
              (ej. sueldo) se muestran aparte: no suman a «a transferir», pero sí al balance general del mes.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <MetricTile label="Ingresos efectivo (mes)" value={formatCurrency(Math.round(personalCashTransferHint.efectivoIn))} />
              <MetricTile label="Gastos efectivo (mes)" value={formatCurrency(Math.round(personalCashTransferHint.efectivoOut))} />
              <MetricTile label="Efectivo disponible (neto)" value={formatCurrency(Math.round(personalCashTransferHint.efectivoNet))} />
              <MetricTile label="Gastos Cuenta DNI" value={formatCurrency(Math.round(personalCashTransferHint.gastosDni))} />
              <MetricTile
                label="Ingresos Cuenta DNI"
                value={formatCurrency(Math.round(personalCashTransferHint.ingresosDni))}
                containerClassName="lg:col-span-1"
              />
            </div>
            <p className="mt-2 rounded-md bg-surface-card/80 px-2 py-1.5 text-center text-2xs tabular-nums text-ink-secondary ">
              {formatCurrency(Math.round(personalCashTransferHint.efectivoNet))} + {formatCurrency(Math.round(personalCashTransferHint.gastosDni))} ={' '}
              <span className="font-semibold text-ink-primary">{formatCurrency(Math.round(personalCashTransferHint.totalATransferir))}</span>
              <span className="text-ink-muted"> · total referencia a transferir</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-2xs">
              <Link
                to="/finances/income/new?scope=personal&method=cuenta_dni&desc=Sueldo%20%2F%20acreditaci%C3%B3n%20DNI"
                className="font-medium text-brand-secondary underline-offset-2 hover:underline"
              >
                + Ingreso Cuenta DNI (ej. sueldo)
              </Link>
              <span className="text-ink-muted">·</span>
              <Link
                to="/finances/income/new?scope=personal&method=efectivo_ars"
                className="font-medium text-brand-secondary underline-offset-2 hover:underline"
              >
                + Ingreso efectivo
              </Link>
            </div>
          </div>
        )}


        {/* Cobros de alumnos por mes: quién pagó, cuánto, por qué medio; vencidos con WhatsApp */}
        {/* Cuotas y aumento: acciones sobre los propios alumnos; no aplican al mirar finanzas ajenas. */}
        {scopeFilter !== 'personal' && !readOnly ? <PaymentsBoard /> : null}
        {scopeFilter !== 'personal' && !readOnly ? <PriceIncreasePanel /> : null}

        {/* Tabs (estilo rutinas / listados) */}
        {IS_V2 ? (
          <div className="flex flex-col gap-3 pt-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-medium text-ink-primary">Movimientos</h2>
              <SegmentedV2
                value={tab}
                onChange={(v) => switchTab(v)}
                options={[
                  { value: 'income' as const, label: 'Ingresos', count: incomesFiltered.length },
                  { value: 'expenses' as const, label: 'Gastos', count: expensesFiltered.length },
                ]}
              />
            </div>
            <div className="flex items-center gap-2 lg:ml-auto">
              <div className="min-w-0 flex-1 lg:w-64 lg:flex-none">
                <Input
                  ref={financesSearchRef}
                  type="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={tab === 'income' ? 'Buscar ingreso…' : 'Buscar gasto…'}
                  leftIcon={<Search className="h-4 w-4" />}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label={tab === 'income' ? 'Buscar ingresos por alumno, tipo o categoría' : 'Buscar gastos por descripción o categoría'}
                />
              </div>
              <Button type="button" variant="soft" onClick={exportCSV} title="Exportar a CSV" className={directoryToolbarBtnClassName}>
                <Download className="h-4 w-4 opacity-70" aria-hidden />
                CSV
              </Button>
            </div>
          </div>
        ) : null}
        <SegmentedControl
          ariaLabel="Movimientos"
          className={cn('mt-1', IS_V2 && 'hidden')}
          value={tab}
          onChange={(id) => switchTab(id as typeof tab)}
          items={[
            { id: 'income', label: 'Ingresos', icon: TrendingUp, count: incomesFiltered.length },
            { id: 'expenses', label: 'Gastos', icon: TrendingDown, count: expensesFiltered.length },
          ]}
        />

        {/* Búsqueda + acciones (como otros módulos) */}
        <div className={cn('flex flex-col gap-3 md:flex-row md:items-center md:gap-3', IS_V2 && 'hidden')}>
          <div className="min-h-10 min-w-0 flex-1">
            {IS_V2 ? null : (
            <Input
              ref={financesSearchRef}
              placeholder={
                tab === 'income'
                  ? 'Buscar por alumno, tipo, categoría…'
                  : 'Buscar por descripción o categoría…'
              }
              leftIcon={<Search className="h-4 w-4 text-ink-muted " />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={tab === 'income' ? 'Buscar ingresos' : 'Buscar gastos'}
              className={cn(
                'h-10 rounded-md border-surface-border/75 text-sm shadow-none ',
                'focus-visible:border-surface-inputBorder focus-visible:ring-1 focus-visible:ring-surface-inputBorder/50 ',
              )}
            />
            )}
          </div>
          <div className={cn('relative md:w-[210px]', IS_V2 && 'hidden')}>
            <select
              aria-label="Filtrar por ámbito"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as 'all' | 'business' | 'personal')}
              className={cn(controlSelectClassName, 'appearance-none pr-9')}
            >
              <option value="business">Haciéndolo hábito</option>
              <option value="personal">Vida personal</option>
              <option value="all">Todos los ámbitos</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          </div>
          <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end md:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={exportCSV}
              title="Exportar CSV"
              className="h-10 shrink-0"
              icon={<Download className="h-4 w-4 text-ink-muted" aria-hidden />}
            >
              CSV
            </Button>
            <Button
              type="button"
              variant="gradientSecondary"
              className={IS_V2 ? 'hidden' : undefined}
              title={tab === 'income' ? 'Registrar ingreso' : 'Registrar gasto'}
              onClick={() => navigate(tab === 'income' ? '/finances/income/new' : '/finances/expenses/new')}
              icon={<Plus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />}
            >
              {tab === 'income' ? 'Nuevo ingreso' : 'Nuevo gasto'}
            </Button>
          </div>
        </div>
        {dataUpdatedAt && !loading && !IS_V2 ? (
          <p className="text-3xs text-ink-muted tabular-nums">
            Datos actualizados ·{' '}
            {dataUpdatedAt.toLocaleString('es-AR', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        ) : null}

        {/* Desglose por método de pago */}
        {!loading && (tab === 'income' ? incomesFiltered.length : expensesFiltered.length) > 0 && (() => {
          const rowsBase =
            tab === 'income'
              ? search.trim() ? filteredIncomes : incomesFiltered
              : search.trim() ? filteredExpenses : expensesFiltered
          const rows =
            tab === 'income'
              ? rowsBase.filter((r) => (r as Income).status === 'cobrado')
              : rowsBase
          const byMethod: Record<string, number> = {}
          rows.forEach((r) => {
            const m = r.payment_method ?? 'otro'
            byMethod[m] = (byMethod[m] ?? 0) + r.amount
          })
          const entries = Object.entries(byMethod).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
          if (entries.length === 0) return null
          const grandTotal = entries.reduce((s, [, v]) => s + v, 0)
          if (IS_V2)
            return (
              <div className="-mx-4 flex items-center gap-x-5 overflow-x-auto whitespace-nowrap px-4 text-xs text-ink-secondary [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:gap-y-2 sm:overflow-visible sm:px-0">
                <span className="shrink-0 text-ink-muted">{tab === 'income' ? 'Cobrado' : 'Gastado'} por medio</span>
                {entries.map(([method, total]) => (
                  <span key={method} className="inline-flex shrink-0 items-center gap-2">
                    <PaymentMethodBadge method={method as Income['payment_method']} />
                    <span className="font-medium tabular-nums text-ink-primary">{formatCurrency(total)}</span>
                  </span>
                ))}
                {entries.length > 1 ? (
                  <span className="shrink-0 sm:ml-auto">
                    Total <span className="ml-1 font-semibold tabular-nums text-ink-primary">{formatCurrency(grandTotal)}</span>
                  </span>
                ) : null}
              </div>
            )
          return (
            <div className="rounded-md border border-surface-border/70 bg-surface-card px-4 py-3 ">
              <p className="mb-2.5 text-2xs font-semibold text-ink-muted">
                {tab === 'income' ? 'Ingresos cobrados' : 'Gastos registrados'} por método de pago
              </p>
              <p className={cn('-mt-2 mb-2.5 text-2xs text-ink-muted', IS_V2 && 'hidden')}>
                Vas viendo cada canal por separado; el total reproduce la suma de esas cifras ({formatCurrency(grandTotal)}).
              </p>
              <div className="flex flex-wrap gap-2">
                {entries.map(([method, total]) => (
                  <div
                    key={method}
                    className="flex min-w-[9.5rem] flex-1 flex-col gap-1 rounded-lg border border-surface-border/60 bg-surface-elevated/60 px-3 py-2 sm:min-w-0 sm:flex-initial sm:flex-row sm:items-center"
                  >
                    <PaymentMethodBadge method={method as Income['payment_method']} />
                    <span className="text-sm font-semibold tabular-nums text-ink-primary">{formatCurrency(total)}</span>
                  </div>
                ))}
                <div className="flex min-w-[9.5rem] flex-1 flex-col gap-0.5 rounded-lg border border-surface-inputBorder/50 bg-surface-elevated/60 px-3 py-2 sm:flex-initial sm:justify-center">
                  <span className="text-2xs font-medium text-ink-muted">Total ({entries.length} {entries.length === 1 ? 'medio' : 'medios'})</span>
                  <span className="text-sm font-bold tabular-nums text-ink-primary">{formatCurrency(grandTotal)}</span>
                </div>
              </div>
            </div>
          )
        })()}

        {/* Listados compactos */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner size="lg" accent="trainerCta" />
          </div>
        ) : tab === 'income' ? (
          filteredIncomes.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="h-8 w-8" />}
              title="Sin ingresos registrados"
              description="Registrá tus cobros para llevar el control financiero."
              action={{ label: 'Nuevo ingreso', onClick: () => navigate('/finances/income/new'), icon: <Plus className="h-4 w-4" /> }}
            />
          ) : (
            <section className={cn('overflow-hidden border bg-surface-card shadow-none', IS_V2 ? 'rounded-2xl border-surface-border' : 'rounded-md border-surface-border/70')}>
              <div className={cn('border-b border-surface-border/55 bg-surface-elevated/35 px-3 py-2', IS_V2 && 'hidden')}>
                <h2 className="text-sm font-semibold tracking-tight text-ink-primary">Listado</h2>
                <p className="truncate text-2xs text-ink-muted">{filteredIncomes.length === 1 ? '1 movimiento' : `${filteredIncomes.length} movimientos`}</p>
              </div>
              <div className={IS_V2 ? 'overflow-x-auto' : 'max-h-[min(60vh,28rem)] overflow-auto lg:max-h-[min(65vh,32rem)]'}>
                <table className={cn('w-full border-collapse text-body-sm leading-snug hh-table', IS_V2 ? 'sm:min-w-[900px]' : 'min-w-[900px]')}>
                  <thead className="sticky top-0 z-[1] border-b border-surface-border/70 bg-surface-card/92 backdrop-blur-md">
                    <tr className="text-left">
                      <th className={cn('whitespace-nowrap px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>Fecha</th>
                      <th className="px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4">Concepto</th>
                      <th className="hidden px-3 py-2 text-3xs font-medium text-ink-muted md:table-cell md:px-4">Tipo · categoría</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right text-3xs font-medium text-ink-muted sm:px-4">Monto</th>
                      <th className={cn('whitespace-nowrap px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>Estado</th>
                      <th className={cn('px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>Medio · notas</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right text-3xs font-medium text-ink-muted sm:px-4">{IS_V2 ? <span className="sr-only">Acciones</span> : 'Acciones'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/70 bg-surface-card">
                    {(IS_V2 ? filteredIncomes.slice(0, shownRows) : filteredIncomes).map((income, rowIndex, list) => (
                      <Fragment key={income.id}>
                      {IS_V2 ? (
                        <MonthDivider
                          date={income.income_date}
                          prev={list[rowIndex - 1]?.income_date}
                          colSpan={7}
                          total={monthTotal(filteredIncomes, income.income_date, (i) => i.income_date, (i) => (i.status === 'cobrado' ? i.amount : 0))}
                          totalLabel="cobrado"
                        />
                      ) : null}
                      <tr
                        style={IS_V2 ? undefined : tableRowEnterStyle(rowIndex)}
                        className="transition-colors hover:bg-surface-elevated/85 "
                      >
                        <td className={cn('hh-row-drop-in whitespace-nowrap px-3 py-2 text-xs text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>{formatDate(income.income_date)}</td>
                        <td className="hh-row-drop-in max-w-[12rem] px-3 py-2 sm:max-w-none sm:px-4">
                          <p className="truncate font-semibold text-ink-primary" title={income.student?.full_name ?? income.description}>
                            {income.student?.full_name || income.description}
                          </p>
                          {viewOwner === 'all' ? <p className="truncate text-2xs text-ink-muted">{proName.get(income.owner_id) ?? 'Otro profesional'}</p> : null}
                          <p className="truncate text-2xs text-ink-muted md:hidden">
                            {IS_V2 ? <span className="sm:hidden">{formatDate(income.income_date)} · </span> : null}
                            {income.income_type} · {income.category}
                          </p>
                        </td>
                        <td className="hh-row-drop-in hidden max-w-[14rem] truncate px-3 py-2 text-ink-secondary md:table-cell md:px-4" title={`${income.income_type} · ${income.category}`}>
                          {income.income_type} · {income.category}
                        </td>
                        <td className="hh-row-drop-in whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ink-primary sm:px-4">
                          {formatCurrency(income.amount)}
                          {IS_V2 && income.status !== 'cobrado' ? <Badge status={income.status} className="ml-auto mt-1 flex w-fit text-3xs sm:hidden" /> : null}
                        </td>
                        <td className={cn('hh-row-drop-in px-3 py-2 sm:px-4', IS_V2 && 'max-sm:hidden')}>
                          {IS_V2 && income.status === 'cobrado' ? (
                            <span className="text-2xs text-ink-muted">Cobrado</span>
                          ) : (
                            <Badge status={income.status} className="text-3xs" />
                          )}
                        </td>
                        <td className={cn('hh-row-drop-in max-w-[20rem] px-3 py-2 sm:px-4', IS_V2 && 'max-sm:hidden')}>
                          <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                            <PaymentMethodBadge method={income.payment_method} className="shrink-0" />
                            {income.notes?.trim() ? (
                              <span
                                className="min-w-0 flex-1 whitespace-pre-wrap text-2xs leading-snug text-ink-muted"
                                title={income.notes}
                              >
                                {income.notes.trim()}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="hh-row-drop-in px-3 py-1.5 sm:px-4">
                          {readOnly ? null : <MovementRowActions
                            name={income.student?.full_name ?? income.description ?? 'ingreso'}
                            onEdit={() => navigate(`/finances/income/${income.id}/edit`)}
                            onDelete={() => setDeleteIncomeTarget(income)}
                          />}
                        </td>
                      </tr>
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              {IS_V2 ? <ShowMoreRows shown={shownRows} total={filteredIncomes.length} onMore={() => setShownRows((n) => n + ROWS_STEP)} /> : null}
            </section>
          )
        ) : filteredExpenses.length === 0 ? (
          <EmptyState
            icon={<TrendingDown className="h-8 w-8" />}
            title="Sin gastos registrados"
            description="Registrá tus gastos para llevar el control financiero."
            action={{ label: 'Nuevo gasto', onClick: () => navigate('/finances/expenses/new'), icon: <Plus className="h-4 w-4" /> }}
          />
        ) : (
          <section className={cn('overflow-hidden border bg-surface-card shadow-none', IS_V2 ? 'rounded-2xl border-surface-border' : 'rounded-md border-surface-border/70')}>
            <div className={cn('border-b border-surface-border/55 bg-surface-elevated/35 px-3 py-2', IS_V2 && 'hidden')}>
              <h2 className="text-sm font-semibold tracking-tight text-ink-primary">Listado</h2>
              <p className="truncate text-2xs text-ink-muted">{filteredExpenses.length === 1 ? '1 gasto' : `${filteredExpenses.length} gastos`}</p>
            </div>
            <div className={IS_V2 ? 'overflow-x-auto' : 'max-h-[min(60vh,28rem)] overflow-auto lg:max-h-[min(65vh,32rem)]'}>
              <table className={cn('w-full border-collapse text-body-sm leading-snug hh-table', IS_V2 ? 'sm:min-w-[760px]' : 'min-w-[760px]')}>
                <thead className="sticky top-0 z-[1] border-b border-surface-border/70 bg-surface-card/92 backdrop-blur-md">
                  <tr className="text-left">
                    <th className={cn('whitespace-nowrap px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>Fecha</th>
                    <th className="px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4">Descripción</th>
                    <th className="hidden px-3 py-2 text-3xs font-medium text-ink-muted sm:table-cell sm:px-4">Categoría</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right text-3xs font-medium text-ink-muted sm:px-4">Monto</th>
                    <th className={cn('whitespace-nowrap px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>Tipo</th>
                    <th className={cn('px-3 py-2.5 text-3xs font-semibold text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>Medio · notas</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right text-3xs font-medium text-ink-muted sm:px-4">{IS_V2 ? <span className="sr-only">Acciones</span> : 'Acciones'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border/70 bg-surface-card">
                  {(IS_V2 ? filteredExpenses.slice(0, shownRows) : filteredExpenses).map((expense, rowIndex, list) => (
                    <Fragment key={expense.id}>
                    {IS_V2 ? (
                      <MonthDivider
                        date={expense.expense_date}
                        prev={list[rowIndex - 1]?.expense_date}
                        colSpan={7}
                        total={monthTotal(filteredExpenses, expense.expense_date, (e) => e.expense_date, (e) => e.amount)}
                        totalLabel="gastado"
                      />
                    ) : null}
                    <tr
                      style={IS_V2 ? undefined : tableRowEnterStyle(rowIndex)}
                      className="transition-colors hover:bg-surface-elevated/85 "
                    >
                      <td className={cn('hh-row-drop-in whitespace-nowrap px-3 py-2 text-xs text-ink-muted sm:px-4', IS_V2 && 'max-sm:hidden')}>{formatDate(expense.expense_date)}</td>
                      <td className="hh-row-drop-in max-w-[14rem] px-3 py-2 sm:max-w-none sm:px-4">
                        <p className="truncate font-semibold text-ink-primary" title={expense.description}>
                          {expense.description}
                        </p>
                        {viewOwner === 'all' ? <p className="truncate text-2xs text-ink-muted">{proName.get(expense.owner_id) ?? 'Otro profesional'}</p> : null}
                        {IS_V2 ? (
                          <p className="truncate text-2xs text-ink-muted sm:hidden">
                            {formatDate(expense.expense_date)} · {expense.category}
                          </p>
                        ) : expense.subcategory ? (
                          <p className="truncate text-2xs text-ink-muted sm:hidden">{expense.subcategory}</p>
                        ) : null}
                      </td>
                      <td className="hh-row-drop-in hidden truncate px-3 py-2 text-ink-secondary sm:table-cell sm:px-4" title={expense.category}>
                        {expense.category}
                        {expense.subcategory ? ` · ${expense.subcategory}` : ''}
                      </td>
                      <td className="hh-row-drop-in whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ink-primary sm:px-4">{formatCurrency(expense.amount)}</td>
                      <td className={cn('hh-row-drop-in px-3 py-2 sm:px-4', IS_V2 && 'max-sm:hidden')}>
                        <span className={expenseTypePillClass(expense.expense_type)}>
                          {expense.expense_type === 'fijo' ? 'Fijo' : 'Variable'}
                        </span>
                      </td>
                      <td className={cn('hh-row-drop-in max-w-[20rem] px-3 py-2 sm:px-4', IS_V2 && 'max-sm:hidden')}>
                        <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                          <PaymentMethodBadge method={expense.payment_method} className="shrink-0" />
                          {expense.notes?.trim() ? (
                            <span
                              className="min-w-0 flex-1 whitespace-pre-wrap text-2xs leading-snug text-ink-muted"
                              title={expense.notes ?? undefined}
                            >
                              {expense.notes.trim()}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="hh-row-drop-in px-3 py-1.5 sm:px-4">
                        {readOnly ? null : (
                          <MovementRowActions
                            name={expense.description}
                            onEdit={() => navigate(`/finances/expenses/${expense.id}/edit`)}
                            onDelete={() => setDeleteExpenseTarget(expense)}
                          />
                        )}
                      </td>
                    </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {IS_V2 ? <ShowMoreRows shown={shownRows} total={filteredExpenses.length} onMore={() => setShownRows((n) => n + ROWS_STEP)} /> : null}
          </section>
        )}

        {/* v2: no se muestra; la tabla de cobros de arriba ya lista a quién le falta pagar, con «Recordar» y «Marcar pagado». */}
        {!IS_V2 && deudores.length > 0 && (
          <section className="overflow-hidden rounded-md border border-surface-border/70 bg-surface-card p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2 gap-y-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-status-expiring" aria-hidden />
              <p className="text-sm font-semibold text-ink-primary">Cuotas pendientes — {MES_LABELS_FULL[now.getMonth()]}</p>
              <span className="ml-auto inline-flex rounded border border-status-expiring/45 bg-status-expiring/15 px-2 py-0.5 text-3xs font-semibold text-status-expiring">
                {deudores.length}
              </span>
            </div>
            <div className="space-y-2">
              {deudores.map(({ student, cuota, paid, pending }) => {
                const waUrl = buildPaymentReminderWaUrl(student.phone, student.full_name, pending, MES_LABELS_FULL[now.getMonth()])
                return (
                  <div
                    key={student.id}
                    className="flex flex-wrap items-center gap-3 rounded-md border border-surface-border/60 bg-surface-elevated/40 px-3 py-2 "
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-primary">{student.full_name}</p>
                      <p className="text-xs text-ink-muted">
                        Cuota {formatCurrency(cuota)}
                        {paid > 0 && <> · Cobrado {formatCurrency(paid)}</>}
                        {' · '}
                        <span className="font-medium text-status-expiring">Pendiente {formatCurrency(pending)}</span>
                      </p>
                    </div>
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-surface-inputBorder/70 bg-transparent px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-surface-inputBorder hover:bg-surface-elevated hover:text-ink-primary "
                      >
                        <WhatsAppIcon className="h-3.5 w-3.5" v1={<MessageCircle className="h-3.5 w-3.5" aria-hidden />} />
                        Recordar
                      </a>
                    ) : (
                      <span className="text-3xs text-ink-muted">Sin teléfono</span>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Gráfico anual */}
        {/* v2: no se muestra; el gráfico de ingresos y gastos de arriba tiene la vista de 12 meses. */}
        <section className={cn('overflow-hidden rounded-2xl border border-surface-border/90 bg-surface-card p-4 shadow-card', IS_V2 && 'hidden')}>
          {(() => {
            const total = annualChartData.reduce((acc, d) => acc + d.total, 0)
            const withData = annualChartData.filter((d) => d.total > 0).length
            return (
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-2xs font-semibold text-ink-muted">Ingresos cobrados · últimos 12 meses</p>
                  <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-ink-primary">{formatCurrency(total)}</p>
                </div>
                <p className="text-2xs text-ink-muted">
                  Promedio {formatCurrency(withData ? Math.round(total / withData) : 0)} / mes con cobros
                </p>
              </div>
            )
          })()}
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={annualChartData} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="annual-current" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={IS_V2 ? '#F2C860' : '#ff8a3d'} />
                  <stop offset="100%" stopColor={IS_V2 ? 'rgb(var(--chart-1))' : '#ec3d12'} />
                </linearGradient>
              </defs>
              <CartesianGrid {...chartGrid} />
              <XAxis dataKey="mes" {...chartAxis} />
              <YAxis {...chartAxis} width={44} tickFormatter={(v: number) => (v === 0 ? '' : compactCurrency(v))} />
              <Tooltip content={<AnnualIncomeTooltip />} cursor={chartBarCursor} wrapperStyle={{ outline: 'none' }} />
              <Bar dataKey="total" radius={chartBarRadius} maxBarSize={30}>
                {annualChartData.map((entry, index) => (
                  <Cell key={index} fill={entry.isCurrent ? 'url(#annual-current)' : barFillDefault} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>

      <ConfirmDialog
        open={!!deleteIncomeTarget}
        onClose={() => setDeleteIncomeTarget(null)}
        onConfirm={handleDeleteIncome}
        title="¿Eliminar ingreso?"
        description={`Se eliminará el ingreso de ${deleteIncomeTarget ? formatCurrency(deleteIncomeTarget.amount) : ''}. Esta acción no se puede deshacer.`}
        confirmLabel="Sí, eliminar"
        loading={deleting}
      />
      <ConfirmDialog
        open={!!deleteExpenseTarget}
        onClose={() => setDeleteExpenseTarget(null)}
        onConfirm={handleDeleteExpense}
        title="¿Eliminar gasto?"
        description={`Se eliminará "${deleteExpenseTarget?.description}". Esta acción no se puede deshacer.`}
        confirmLabel="Sí, eliminar"
        loading={deleting}
      />
    </div>
  )
}

/** Acciones de una fila de movimientos. v2: «Editar» a la vista y «Eliminar» dentro del menú «…». */
function MovementRowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  if (IS_V2)
    return (
      <div className="flex items-center justify-end gap-0.5">
        <IconButton onClick={onEdit} label={`Editar ${name}`} title="Editar" icon={<Pencil className="h-3.5 w-3.5" />} />
        <ActionMenuV2 label={`Más acciones de ${name}`} items={[{ label: 'Eliminar', icon: <Trash2 />, danger: true, onClick: onDelete }]} />
      </div>
    )
  return (
    <div className="flex items-center justify-end gap-1">
      <Button type="button" variant="ghost" size="iconSm" onClick={onEdit} title="Editar" aria-label="Editar">
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="iconSm"
        onClick={onDelete}
        className="hover:bg-status-expired/10 hover:text-status-expired"
        title="Eliminar"
        aria-label="Eliminar"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}

const ROWS_STEP = 25

function monthTotal<T>(rows: T[], date: string, dateOf: (r: T) => string, amountOf: (r: T) => number): number {
  const key = date.slice(0, 7)
  return rows.reduce((acc, r) => (dateOf(r).slice(0, 7) === key ? acc + amountOf(r) : acc), 0)
}

/** v2 · Separador de mes en los movimientos, con el total del mes (de todo el listado filtrado). */
function MonthDivider({ date, prev, colSpan, total, totalLabel }: { date: string; prev?: string; colSpan: number; total: number; totalLabel: string }) {
  if (prev && prev.slice(0, 7) === date.slice(0, 7)) return null
  const [y, m] = date.split('-')
  return (
    <tr>
      <td colSpan={colSpan} className="bg-surface-elevated/50 px-3 py-1.5 sm:px-4">
        <div className="flex items-baseline gap-3 text-2xs sm:justify-between">
          <span className="font-semibold text-ink-primary">
            {MES_LABELS_FULL[Number(m) - 1]} {y}
          </span>
          <span className="tabular-nums text-ink-muted">
            {formatCurrency(total)} {totalLabel}
          </span>
        </div>
      </td>
    </tr>
  )
}

function ShowMoreRows({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (total <= shown) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-surface-border/70 px-3 py-2.5 text-2xs text-ink-muted sm:px-4">
      <span>
        Mostrando {shown} de {total}
      </span>
      <Button type="button" size="sm" variant="secondary" onClick={onMore}>
        Ver {Math.min(ROWS_STEP, total - shown)} más
      </Button>
    </div>
  )
}
