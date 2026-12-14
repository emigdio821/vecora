import { addMonths, format, parseISO } from 'date-fns'
import { monthRuns } from '@/components/reports/common'
import type { CurrencyCode } from '@/lib/enums'
import type { Defaulter, DefaultersReport, OwedAmount } from '@/lib/services/defaulters-report'
import { formatCurrency, ISO_DAY } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import type { Locale } from '@/paraglide/runtime'

// The defaulters report's rules for the PDF and the image alike, so both read the same.

/** From this many overdue months a row is tinted amber, like the treasurer's sheet. */
export const WARNING_MONTHS = 2
/** From this many, red. */
export const SEVERE_MONTHS = 3

const TINT = {
  warning: '#fef3c7',
  severe: '#fee2e2',
}

/** A house's row color for its overdue months; none below WARNING_MONTHS. */
export function rowTint(months: number): string | undefined {
  if (months >= SEVERE_MONTHS) return TINT.severe
  if (months >= WARNING_MONTHS) return TINT.warning
  return undefined
}

/** Amounts in another currency than the HOA's carry its code; several are added with "+". */
export function formatOwed(owed: OwedAmount[], home: CurrencyCode, language: Locale): string {
  return owed
    .map((amount) => formatCurrency(amount.total, amount.currency, { home, locale: language }))
    .join(' + ')
}

/** Months owed in full across every house that owes: overdue ones and previous debts'. */
export function owedMonthCount(report: DefaultersReport): number {
  return report.defaulters.reduce((count, house) => count + house.monthCount, 0)
}

/** Every month from the first to the last, both included. */
function monthsBetween(first: string, last: string): string[] {
  const result: string[] = []
  let month = parseISO(first)
  const end = parseISO(last)
  while (month <= end) {
    result.push(format(month, ISO_DAY))
    month = addMonths(month, 1)
  }
  return result
}

/**
 * What a house owes for, oldest first: the previous debt's months, the overdue
 * ones, then the months owing just their late fee.
 */
export function defaulterMonths(house: Defaulter, language: Locale): string {
  const locale = { locale: language }
  const parts: string[] = []
  if (house.previousDebt) {
    const months = monthRuns(
      monthsBetween(house.previousDebt.fromMonth, house.previousDebt.toMonth),
      language,
    )
    parts.push(m.reports_defaulters_previous_months({ months }, locale))
  }
  if (house.months.length > 0) {
    parts.push(monthRuns(house.months, language))
  }
  if (house.lateFeeMonths.length > 0) {
    parts.push(
      m.reports_defaulters_late_fee_months({ months: monthRuns(house.lateFeeMonths, language) }, locale),
    )
  }
  return parts.join(', ')
}

/** The periods picked, oldest first, and the previous debts when they're in. */
export function reportedPeriods(report: DefaultersReport, language: Locale): string {
  const names = report.periods.map((period) => period.name)
  if (report.includesPreviousDebts) {
    names.unshift(m.reports_defaulters_previous_debts({}, { locale: language }))
  }
  return names.join(', ')
}
