// Who owes maintenance fees, which months and how much, for the periods the
// treasurer picks: what the defaulters report (the PDF) needs.
//
//   * A fee month is overdue once its period's due day has passed. Paying on
//     the due day is on time (recordFeePayment in ./treasury), so a house that
//     hasn't paid this month yet, before then, isn't behind.
//   * Each overdue month owes its period's monthly fee plus its late fee: what
//     recording the payment today would charge.
//   * A period's months run from its first month to today's; one that hasn't
//     started has none. Only live houses count, like the fee status.
//   * A month is paid when it has a live fee row, whenever it was recorded.
//   * Houses are identified by number only: the report is meant to be shared.
import { addMonths, format, parseISO, startOfMonth } from 'date-fns'
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm'
import type { Database } from '@/lib/db/client'
import { periods, properties, transactionCategories, transactions } from '@/lib/db/schema'
import type { CurrencyCode } from '@/lib/enums'
import { ISO_DAY } from '@/lib/utils'

/** What a house (or every house) owes in one currency; amounts in different currencies never add up. */
export interface OwedAmount {
  currency: CurrencyCode
  fees: number
  lateFees: number
  total: number
}

export interface Defaulter {
  house: string
  /** Overdue fee months without a fee, oldest first ("2026-11-01"). */
  months: string[]
  /** One entry per currency: just one unless the periods' currencies differ. */
  owed: OwedAmount[]
}

/** Dates are "YYYY-MM-DD" strings and amounts plain numbers. */
export interface DefaultersReport {
  /** The day the report is as of, in the residential's time. */
  today: string
  /** The periods reported, oldest first: those picked that have started. */
  periods: { id: string; name: string }[]
  /** Nothing was picked: every period that has started. */
  allPeriods: boolean
  /** Live houses. */
  houses: number
  /** Overdue fee months across the periods; 0 when none has come due yet. */
  months: number
  /** Houses with at least one overdue month, sorted by number. */
  defaulters: Defaulter[]
  totals: OwedAmount[]
}

interface ReportedPeriod {
  id: string
  name: string
  startsOn: string
  endsOn: string
  monthlyFee: number
  lateFee: number
  dueDay: number
  currency: CurrencyCode
}

/** One overdue fee month, with what its period charges for it, in cents. */
interface OverdueMonth {
  month: string
  currency: CurrencyCode
  feeCents: number
  lateFeeCents: number
}

/** The period's months up to today's whose due day has passed. */
function overdueMonths(period: ReportedPeriod, today: string): OverdueMonth[] {
  const result: OverdueMonth[] = []
  let lastDay = today
  if (period.endsOn < today) {
    lastDay = period.endsOn
  }
  const lastMonth = startOfMonth(parseISO(lastDay))

  let month = startOfMonth(parseISO(period.startsOn))
  while (month <= lastMonth) {
    const monthDay = format(month, ISO_DAY)
    const dueOn = `${monthDay.slice(0, 8)}${String(period.dueDay).padStart(2, '0')}`
    if (dueOn < today) {
      result.push({
        month: monthDay,
        currency: period.currency,
        feeCents: Math.round(period.monthlyFee * 100),
        lateFeeCents: Math.round(period.lateFee * 100),
      })
    }
    month = addMonths(month, 1)
  }

  return result
}

/** Cents per currency, while adding up. */
type CentsByCurrency = Map<CurrencyCode, { fees: number; lateFees: number }>

function addCents(totals: CentsByCurrency, month: OverdueMonth) {
  const current = totals.get(month.currency) ?? { fees: 0, lateFees: 0 }
  totals.set(month.currency, {
    fees: current.fees + month.feeCents,
    lateFees: current.lateFees + month.lateFeeCents,
  })
}

function toOwed(totals: CentsByCurrency): OwedAmount[] {
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, cents]) => ({
      currency,
      fees: cents.fees / 100,
      lateFees: cents.lateFees / 100,
      total: (cents.fees + cents.lateFees) / 100,
    }))
}

/**
 * The report as of `today`, for the periods in `periodIds`; an empty list
 * means every period. Periods that haven't started add nothing.
 */
export async function defaultersReport(
  db: Database,
  { periodIds, today }: { periodIds: string[]; today: string },
): Promise<DefaultersReport> {
  const allPeriods = periodIds.length === 0
  const periodFilter = allPeriods ? undefined : inArray(periods.id, periodIds)

  const reported: ReportedPeriod[] = await db
    .select({
      id: periods.id,
      name: periods.name,
      startsOn: periods.startsOn,
      endsOn: periods.endsOn,
      monthlyFee: periods.monthlyFee,
      lateFee: periods.lateFee,
      dueDay: periods.dueDay,
      currency: periods.currency,
    })
    .from(periods)
    .where(and(lte(periods.startsOn, today), periodFilter))
    .orderBy(asc(periods.startsOn))

  const houses = await db
    .select({ id: properties.id, number: properties.number })
    .from(properties)
    .where(isNull(properties.deletedAt))

  const due = reported.flatMap((period) => overdueMonths(period, today))

  const report: DefaultersReport = {
    today,
    periods: reported.map((period) => ({ id: period.id, name: period.name })),
    allPeriods,
    houses: houses.length,
    months: due.length,
    defaulters: [],
    totals: [],
  }
  if (due.length === 0) {
    return report
  }

  // Periods never overlap, so the months are unique; the first and last bound the fee rows to read.
  const firstMonth = due[0].month
  const lastMonth = due[due.length - 1].month
  const paidRows = await db
    .select({ propertyId: transactions.propertyId, feeMonth: transactions.feeMonth })
    .from(transactions)
    .innerJoin(transactionCategories, eq(transactionCategories.id, transactions.categoryId))
    .where(
      and(
        eq(transactionCategories.key, 'fee'),
        isNull(transactions.deletedAt),
        gte(transactions.feeMonth, firstMonth),
        lte(transactions.feeMonth, lastMonth),
      ),
    )
  const paid = new Set(paidRows.map((row) => `${row.propertyId} ${row.feeMonth}`))

  const totals: CentsByCurrency = new Map()
  for (const house of houses) {
    const unpaid = due.filter((month) => !paid.has(`${house.id} ${month.month}`))
    if (unpaid.length === 0) {
      continue
    }

    const owed: CentsByCurrency = new Map()
    for (const month of unpaid) {
      addCents(owed, month)
      addCents(totals, month)
    }
    report.defaulters.push({
      house: house.number,
      months: unpaid.map((month) => month.month),
      owed: toOwed(owed),
    })
  }

  report.defaulters.sort((a, b) => a.house.localeCompare(b.house, 'es', { numeric: true }))
  report.totals = toOwed(totals)
  return report
}
