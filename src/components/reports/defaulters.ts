import type { CurrencyCode } from '@/lib/enums'
import type { DefaultersReport, OwedAmount } from '@/lib/services/defaulters-report'
import { formatCurrency } from '@/lib/utils'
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

/** Overdue months across every house that owes. */
export function owedMonthCount(report: DefaultersReport): number {
  return report.defaulters.reduce((count, house) => count + house.months.length, 0)
}
