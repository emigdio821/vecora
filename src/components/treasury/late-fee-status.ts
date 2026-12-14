import type { TransactionQueryData } from '@/tanstack-queries/treasury'

// A fee's late fee, as the ledger and the defaulters report see it: paid late
// (after its period's due day) and without its late fee row, it's owed unless
// the board forgave it. The same rule as src/lib/services/defaulters-report.ts.

export type LateFeeStatus = 'owed' | 'waived'

/** The day a month's fee is due: paying on it is on time. */
function dueOn(feeMonth: string, dueDay: number): string {
  return `${feeMonth.slice(0, 8)}${String(dueDay).padStart(2, '0')}`
}

function isFee(transaction: TransactionQueryData): boolean {
  return transaction.category.key === 'fee' && transaction.feeMonth !== null
}

/** Owed or forgiven for a fee paid late without its late fee; null otherwise (on time, charged, not a fee). */
export function lateFeeStatus(transaction: TransactionQueryData): LateFeeStatus | null {
  if (!isFee(transaction) || transaction.feeMonth === null) return null
  if (transaction.lateFeeCharged || transaction.period.lateFee <= 0) return null
  if (transaction.occurredOn <= dueOn(transaction.feeMonth, transaction.period.dueDay)) return null
  return transaction.lateFeeWaived ? 'waived' : 'owed'
}

/**
 * Whether its late fee can still be charged: a fee whose month has none yet.
 * Paid on time counts too, for a late payment recorded with the wrong day.
 */
export function canChargeLateFee(transaction: TransactionQueryData): boolean {
  return isFee(transaction) && !transaction.lateFeeCharged && transaction.period.lateFee > 0
}
