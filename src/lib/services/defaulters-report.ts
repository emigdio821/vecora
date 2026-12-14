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
//   * A month paid late without its late fee still owes that late fee, unless
//     the board forgave it (the fee row's lateFeeWaived). It's the fee row's
//     own period that says when it was late and what the late fee is, as
//     recordFeePayment charged it. Those months aren't overdue: their fee is paid.
//   * A previous debt (what a house owed when the app started) adds what's
//     left of it, and its months, when every period is reported or it's picked.
//   * Houses are identified by number only: the report is meant to be shared.
import { addMonths, differenceInCalendarMonths, format, parseISO, startOfMonth } from 'date-fns'
import { and, asc, eq, gte, inArray, isNull, lte, type SQL, sql } from 'drizzle-orm'
import type { Database } from '@/lib/db/client'
import { periods, properties, transactionCategories, transactions } from '@/lib/db/schema'
import type { CurrencyCode } from '@/lib/enums'
import { ISO_DAY } from '@/lib/utils'
import { listPreviousDebts } from './previous-debts'
import { feeDueOn } from './treasury'

/** What a house (or every house) owes in one currency; amounts in different currencies never add up. */
export interface OwedAmount {
  currency: CurrencyCode
  fees: number
  lateFees: number
  previousDebt: number
  total: number
}

export interface DefaulterPreviousDebt {
  fromMonth: string
  toMonth: string
  /** Months from fromMonth to toMonth, both included. */
  months: number
}

export interface Defaulter {
  house: string
  /** Overdue fee months without a fee, oldest first ("2026-11-01"). */
  months: string[]
  /** Months whose fee is paid but whose late fee is still owed, oldest first. */
  lateFeeMonths: string[]
  /** What's left of the house's previous debt, when reported and not paid off. */
  previousDebt: DefaulterPreviousDebt | null
  /** Months owed in full: the overdue ones plus the previous debt's. What the row's color goes by. */
  monthCount: number
  /** One entry per currency: just one unless the periods' currencies differ. */
  owed: OwedAmount[]
}

/** Dates are "YYYY-MM-DD" strings and amounts plain numbers. */
export interface DefaultersReport {
  /** The day the report is as of, in the residential's time. */
  today: string
  /** The periods reported, oldest first: those picked that have started. */
  periods: { id: string; name: string }[]
  /** Nothing was picked: every period that has started, and the previous debts. */
  allPeriods: boolean
  /** The previous debts are in. */
  includesPreviousDebts: boolean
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

/** Every month a period covers, first to last, whether due yet or not. */
function periodMonths(period: ReportedPeriod): string[] {
  const result: string[] = []
  const lastMonth = startOfMonth(parseISO(period.endsOn))
  let month = startOfMonth(parseISO(period.startsOn))
  while (month <= lastMonth) {
    result.push(format(month, ISO_DAY))
    month = addMonths(month, 1)
  }
  return result
}

/** Cents of one kind of debt, in one currency. */
interface OwedCents {
  currency: CurrencyCode
  fees: number
  lateFees: number
  previousDebt: number
}

/** Cents per currency, while adding up. */
type CentsByCurrency = Map<CurrencyCode, { fees: number; lateFees: number; previousDebt: number }>

function addCents(totals: CentsByCurrency, owed: OwedCents) {
  const current = totals.get(owed.currency) ?? { fees: 0, lateFees: 0, previousDebt: 0 }
  totals.set(owed.currency, {
    fees: current.fees + owed.fees,
    lateFees: current.lateFees + owed.lateFees,
    previousDebt: current.previousDebt + owed.previousDebt,
  })
}

function toOwed(totals: CentsByCurrency): OwedAmount[] {
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, cents]) => ({
      currency,
      fees: cents.fees / 100,
      lateFees: cents.lateFees / 100,
      previousDebt: cents.previousDebt / 100,
      total: (cents.fees + cents.lateFees + cents.previousDebt) / 100,
    }))
}

/** Late fees still owed, by house: months paid late whose late fee wasn't paid nor forgiven. */
async function owedLateFees(
  db: Database,
  months: string[],
): Promise<Map<string, { month: string; currency: CurrencyCode; cents: number }[]>> {
  const result = new Map<string, { month: string; currency: CurrencyCode; cents: number }[]>()
  if (months.length === 0) {
    return result
  }

  const fees = await db
    .select({
      propertyId: transactions.propertyId,
      feeMonth: transactions.feeMonth,
      occurredOn: transactions.occurredOn,
      currency: transactions.currency,
      dueDay: periods.dueDay,
      lateFee: periods.lateFee,
    })
    .from(transactions)
    .innerJoin(transactionCategories, eq(transactionCategories.id, transactions.categoryId))
    .innerJoin(periods, eq(periods.id, transactions.periodId))
    .where(
      and(
        eq(transactionCategories.key, 'fee'),
        isNull(transactions.deletedAt),
        eq(transactions.lateFeeWaived, false),
        inArray(transactions.feeMonth, months),
      ),
    )
  const lateFeeRows = await db
    .select({ propertyId: transactions.propertyId, feeMonth: transactions.feeMonth })
    .from(transactions)
    .innerJoin(transactionCategories, eq(transactionCategories.id, transactions.categoryId))
    .where(
      and(
        eq(transactionCategories.key, 'late_fee'),
        isNull(transactions.deletedAt),
        inArray(transactions.feeMonth, months),
      ),
    )
  const charged = new Set(lateFeeRows.map((row) => `${row.propertyId} ${row.feeMonth}`))

  for (const fee of fees) {
    if (!fee.propertyId || !fee.feeMonth || fee.lateFee <= 0) {
      continue
    }
    if (fee.occurredOn <= feeDueOn(fee.feeMonth, fee.dueDay)) {
      continue
    }
    if (charged.has(`${fee.propertyId} ${fee.feeMonth}`)) {
      continue
    }
    const list = result.get(fee.propertyId) ?? []
    list.push({ month: fee.feeMonth, currency: fee.currency, cents: Math.round(fee.lateFee * 100) })
    result.set(fee.propertyId, list)
  }
  return result
}

export interface DefaultersReportInput {
  /** The periods picked; null for every period (and the previous debts). */
  periodIds: string[] | null
  /** With a pick, whether the previous debts are in it. */
  includePreviousDebts: boolean
  today: string
}

/**
 * The report as of `today`, for the periods picked, or every one. Periods
 * that haven't started add nothing.
 */
export async function defaultersReport(
  db: Database,
  { periodIds, includePreviousDebts, today }: DefaultersReportInput,
): Promise<DefaultersReport> {
  const allPeriods = periodIds === null
  const includesPrevious = allPeriods || includePreviousDebts
  let periodFilter: SQL | undefined
  if (periodIds !== null) {
    // Nothing picked but the previous debts: no period at all.
    periodFilter = periodIds.length > 0 ? inArray(periods.id, periodIds) : sql`false`
  }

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
    includesPreviousDebts: includesPrevious,
    houses: houses.length,
    months: due.length,
    defaulters: [],
    totals: [],
  }

  // Periods never overlap, so the months are unique; the first and last bound the fee rows to read.
  let paid = new Set<string>()
  if (due.length > 0) {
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
    paid = new Set(paidRows.map((row) => `${row.propertyId} ${row.feeMonth}`))
  }

  // Any month of the periods: a month paid ahead can't be late, so only those already due add any.
  const lateFees = await owedLateFees(db, reported.flatMap(periodMonths))

  const previousDebts = new Map<string, { debt: DefaulterPreviousDebt; owed: OwedCents }>()
  if (includesPrevious) {
    for (const debt of await listPreviousDebts(db)) {
      if (debt.remaining <= 0) {
        continue
      }
      const months = differenceInCalendarMonths(parseISO(debt.toMonth), parseISO(debt.fromMonth)) + 1
      previousDebts.set(debt.propertyId, {
        debt: { fromMonth: debt.fromMonth, toMonth: debt.toMonth, months },
        owed: {
          currency: debt.currency,
          fees: 0,
          lateFees: 0,
          previousDebt: Math.round(debt.remaining * 100),
        },
      })
    }
  }

  const totals: CentsByCurrency = new Map()
  for (const house of houses) {
    const unpaid = due.filter((month) => !paid.has(`${house.id} ${month.month}`))
    const houseLateFees = lateFees.get(house.id) ?? []
    const previous = previousDebts.get(house.id)
    if (unpaid.length === 0 && houseLateFees.length === 0 && !previous) {
      continue
    }

    const owed: CentsByCurrency = new Map()
    const parts: OwedCents[] = []
    for (const month of unpaid) {
      parts.push({
        currency: month.currency,
        fees: month.feeCents,
        lateFees: month.lateFeeCents,
        previousDebt: 0,
      })
    }
    for (const lateFee of houseLateFees) {
      parts.push({ currency: lateFee.currency, fees: 0, lateFees: lateFee.cents, previousDebt: 0 })
    }
    if (previous) {
      parts.push(previous.owed)
    }
    for (const part of parts) {
      addCents(owed, part)
      addCents(totals, part)
    }

    let previousMonths = 0
    if (previous) {
      previousMonths = previous.debt.months
    }
    report.defaulters.push({
      house: house.number,
      months: unpaid.map((month) => month.month),
      lateFeeMonths: houseLateFees.map((lateFee) => lateFee.month).sort(),
      previousDebt: previous ? previous.debt : null,
      monthCount: unpaid.length + previousMonths,
      owed: toOwed(owed),
    })
  }

  report.defaulters.sort((a, b) => a.house.localeCompare(b.house, 'es', { numeric: true }))
  report.totals = toOwed(totals)
  return report
}
