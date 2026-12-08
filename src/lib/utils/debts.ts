import { getCurrentAnnoScout, normalizeAnnoScout } from './payment'
import { getIndividualMonthlyQuotaAmount } from './monthlyQuota'

export const SCOUT_FEE_MONTHS = [
  'novembre',
  'dicembre',
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
] as const

export type ScoutFeeMonth = (typeof SCOUT_FEE_MONTHS)[number]

type DebtScout = {
  id: string
  quota_censimento: boolean | null
  importo_censimento: number | null
}

type DebtQuota = {
  ragazzo_id: string | null
  anno_scout: string
  importo_mensile?: number | null
} & Partial<Record<ScoutFeeMonth, boolean | null>>

type DebtEvent = {
  id: string
  nome_evento: string
  quota_standard: number | null
}

type DebtParticipation = {
  ragazzo_id: string | null
  evento_id: string | null
  riscosso: boolean | null
  quota_dovuta: number | null
  stato_presenza?: string | null
}

const validAmount = (value: unknown, fallback = 0) => {
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0 ? amount : fallback
}

export function getScoutMonthsUpTo(referenceDate = new Date(), currentYear = getCurrentAnnoScout(referenceDate)): ScoutFeeMonth[] {
  const year = normalizeAnnoScout(currentYear)
  const actualYear = getCurrentAnnoScout(referenceDate)
  if (year < actualYear) return [...SCOUT_FEE_MONTHS]
  if (year > actualYear) return []
  const month = referenceDate.getMonth()
  if (month === 9) return []
  if (month === 10) return SCOUT_FEE_MONTHS.slice(0, 1)
  if (month === 11) return SCOUT_FEE_MONTHS.slice(0, 2)
  if (month >= 0 && month <= 5) return SCOUT_FEE_MONTHS.slice(0, month + 3)
  return [...SCOUT_FEE_MONTHS]
}


export function getEventIdsToSettle(
  participations: Array<Pick<DebtParticipation, 'evento_id' | 'riscosso'>>,
  dueEventIds: string[],
  selectedUnpaidEventIds: string[]
): string[] {
  const due = new Set(dueEventIds)
  const selected = new Set(selectedUnpaidEventIds)
  return Array.from(new Set(
    participations
      .filter(item => item.evento_id && item.riscosso !== true && due.has(item.evento_id) && !selected.has(item.evento_id))
      .map(item => item.evento_id as string)
  ))
}

export function calculateScoutDebt({
  scout,
  quote,
  events,
  participations,
  currentYear,
  activeMonths,
  monthlyFee,
  censusFee,
}: {
  scout: DebtScout
  quote: DebtQuota[]
  events: DebtEvent[]
  participations: DebtParticipation[]
  currentYear: string
  activeMonths: ScoutFeeMonth[]
  monthlyFee: number
  censusFee: number
}) {
  const normalizedYear = normalizeAnnoScout(currentYear)
  const scoutQuote = quote.filter(item =>
    item.ragazzo_id === scout.id && normalizeAnnoScout(item.anno_scout) === normalizedYear
  )
  const unpaidMonths = activeMonths.filter(month => !scoutQuote.some(item => item[month] === true))
  const monthlyQuotaAmount = getIndividualMonthlyQuotaAmount(scoutQuote, validAmount(monthlyFee))
  const quoteDebt = unpaidMonths.length * monthlyQuotaAmount

  const unpaidEventDetails = participations
    .filter(item => {
      const attendance = String(item.stato_presenza || '').trim().toUpperCase()
      const isChargeableAttendance = attendance === 'PRESENTE' || attendance === 'PENDOLARE'
      return item.ragazzo_id === scout.id
        && item.riscosso !== true
        && isChargeableAttendance
        && events.some(event => event.id === item.evento_id)
    })
    .map(item => {
      const event = events.find(candidate => candidate.id === item.evento_id)
      const eventFee = validAmount(event?.quota_standard)
      return {
        eventoId: item.evento_id,
        nome: event?.nome_evento || 'Evento Reparto',
        cost: item.quota_dovuta == null ? eventFee : validAmount(item.quota_dovuta, eventFee),
      }
    })
  const eventiDebt = unpaidEventDetails.reduce((total, item) => total + item.cost, 0)

  const censimentoDue = scout.quota_censimento !== true
  const defaultCensusFee = validAmount(censusFee)
  const censimentoCost = scout.importo_censimento == null
    ? defaultCensusFee
    : validAmount(scout.importo_censimento, defaultCensusFee)
  const censimentoDebt = censimentoDue ? censimentoCost : 0

  return {
    unpaidMonths,
    monthlyQuotaAmount,
    quoteDebt,
    unpaidEventDetails,
    eventiDebt,
    censimentoDue,
    censimentoCost,
    censimentoDebt,
    totalDebt: quoteDebt + eventiDebt + censimentoDebt,
    pendenzeCount: unpaidMonths.length + unpaidEventDetails.length + (censimentoDue ? 1 : 0),
  }
}
