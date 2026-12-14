import { formatMonth } from '@/lib/utils'

/** "Septiembre 2024 – Mayo 2026", or the one month, in the screen's language. */
export function previousDebtMonths(debt: { fromMonth: string; toMonth: string }): string {
  if (debt.fromMonth === debt.toMonth) {
    return formatMonth(debt.fromMonth)
  }
  return `${formatMonth(debt.fromMonth)} – ${formatMonth(debt.toMonth)}`
}
