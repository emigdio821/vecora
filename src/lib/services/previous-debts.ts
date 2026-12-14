// Previous debts: what a house already owed when the app started (see the
// model in src/lib/db/schema/treasury.ts).
//
//   * Its months come before the first period's: from that one on, the app
//     counts every month itself, so the two never overlap.
//   * The amount is the treasurer's, as the old board left it: the app has no
//     rates for those months.
//   * What's left is the amount minus its live payments. A payment never takes
//     it below zero, and the amount can't go below what's been paid.
//   * Payments are income in the previous-debt category, on their own receipt,
//     in the period of the day they're paid.
import { and, asc, desc, eq, isNull, min, sql } from 'drizzle-orm'
import type { Database, Transaction } from '@/lib/db/client'
import { periods, previousDebts, properties, transactions } from '@/lib/db/schema'
import type { Actor } from './actor'
import { ServiceError } from './errors'
import { hoaCurrency } from './settings'
import { monthLabel, periodCovering, requireReference, systemCategoryId } from './treasury'

type PaymentMethod = (typeof transactions.$inferSelect)['paymentMethod']

/** Cents, so sums of amounts compare exactly. */
function cents(amount: number): number {
  return Math.round(amount * 100)
}

/** "Septiembre 2024 - Mayo 2026", or one month alone. */
export function previousDebtLabel(fromMonth: string, toMonth: string): string {
  if (fromMonth === toMonth) {
    return monthLabel(fromMonth)
  }
  return `${monthLabel(fromMonth)} - ${monthLabel(toMonth)}`
}

/** The first day of the first period's first month; null when there are no periods yet. */
export async function firstPeriodMonth(tx: Transaction): Promise<string | null> {
  const [row] = await tx.select({ startsOn: min(periods.startsOn) }).from(periods)
  if (!row || !row.startsOn) {
    return null
  }
  return `${row.startsOn.slice(0, 8)}01`
}

async function requireBeforePeriods(tx: Transaction, toMonth: string): Promise<void> {
  const first = await firstPeriodMonth(tx)
  if (first !== null && toMonth >= first) {
    throw new ServiceError('previous_debt_in_period', first)
  }
}

/** What its live payments add up to, in cents. */
async function paidCents(tx: Transaction, previousDebtId: string): Promise<number> {
  const [row] = await tx
    .select({ paid: sql<string>`coalesce(sum(${transactions.amount}), 0)` })
    .from(transactions)
    .where(and(eq(transactions.previousDebtId, previousDebtId), isNull(transactions.deletedAt)))
  return cents(Number(row.paid))
}

/** Fails when any of these debts has more paid than it owes (a payment restored after another one). */
export async function requireNotOverpaid(tx: Transaction, ids: string[]): Promise<void> {
  for (const id of ids) {
    const [debt] = await tx
      .select({ amount: previousDebts.amount })
      .from(previousDebts)
      .where(eq(previousDebts.id, id))
      .for('update')
    if (debt && (await paidCents(tx, id)) > cents(debt.amount)) {
      throw new ServiceError('previous_debt_overpaid', id)
    }
  }
}

export interface PreviousDebtFields {
  fromMonth: string
  toMonth: string
  amount: number
  notes: string | null
}

export async function createPreviousDebt(
  tx: Transaction,
  actor: Actor,
  input: PreviousDebtFields & { propertyId: string },
): Promise<{ id: string }> {
  await requireBeforePeriods(tx, input.toMonth)

  const [house] = await tx
    .select({ id: properties.id })
    .from(properties)
    .where(and(eq(properties.id, input.propertyId), isNull(properties.deletedAt)))
    .limit(1)
  if (!house) {
    throw new ServiceError('not_found', `house ${input.propertyId}`)
  }

  const [created] = await tx
    .insert(previousDebts)
    .values({
      propertyId: input.propertyId,
      fromMonth: input.fromMonth,
      toMonth: input.toMonth,
      amount: input.amount,
      currency: await hoaCurrency(tx),
      notes: input.notes,
      createdBy: actor.id,
    })
    .returning({ id: previousDebts.id })
  return created
}

/** Its months, amount and notes; the house stays. Null when it's gone. */
export async function updatePreviousDebt(
  tx: Transaction,
  id: string,
  input: PreviousDebtFields,
): Promise<{ id: string } | null> {
  const [current] = await tx
    .select({ id: previousDebts.id })
    .from(previousDebts)
    .where(eq(previousDebts.id, id))
    .for('update')
  if (!current) {
    return null
  }
  await requireBeforePeriods(tx, input.toMonth)
  if (cents(input.amount) < (await paidCents(tx, id))) {
    throw new ServiceError('previous_debt_overpaid', id)
  }

  await tx
    .update(previousDebts)
    .set({ fromMonth: input.fromMonth, toMonth: input.toMonth, amount: input.amount, notes: input.notes })
    .where(eq(previousDebts.id, id))
  return { id }
}

/** Only while nothing ever paid it: a deleted payment still points at it, for the history. */
export async function deletePreviousDebt(tx: Transaction, id: string): Promise<{ id: string } | null> {
  const [payment] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.previousDebtId, id))
    .limit(1)
  if (payment) {
    throw new ServiceError('previous_debt_has_payments', id)
  }

  const [deleted] = await tx
    .delete(previousDebts)
    .where(eq(previousDebts.id, id))
    .returning({ id: previousDebts.id })
  return deleted ?? null
}

export interface PreviousDebtPaymentInput {
  previousDebtId: string
  amount: number
  occurredOn: string
  folio: string
  paymentMethod: PaymentMethod
  reference: string | null
  notes: string | null
}

/** Part or all of what's left, on one receipt. The debt's row is locked, so two payments can't both fit. */
export async function recordPreviousDebtPayment(
  tx: Transaction,
  actor: Actor,
  input: PreviousDebtPaymentInput,
): Promise<{ id: string; remaining: number }> {
  requireReference(input.paymentMethod, input.reference)

  const [debt] = await tx
    .select({
      id: previousDebts.id,
      propertyId: previousDebts.propertyId,
      fromMonth: previousDebts.fromMonth,
      toMonth: previousDebts.toMonth,
      amount: previousDebts.amount,
      currency: previousDebts.currency,
    })
    .from(previousDebts)
    .where(eq(previousDebts.id, input.previousDebtId))
    .for('update')
  if (!debt) {
    throw new ServiceError('not_found', `previous debt ${input.previousDebtId}`)
  }

  const remainingCents = cents(debt.amount) - (await paidCents(tx, debt.id))
  if (cents(input.amount) > remainingCents) {
    throw new ServiceError('previous_debt_overpaid', debt.id)
  }

  const period = await periodCovering(tx, input.occurredOn)
  const [created] = await tx
    .insert(transactions)
    .values({
      kind: 'income',
      categoryId: await systemCategoryId(tx, 'previous_debt'),
      periodId: period.id,
      propertyId: debt.propertyId,
      previousDebtId: debt.id,
      amount: input.amount,
      currency: debt.currency,
      occurredOn: input.occurredOn,
      paymentMethod: input.paymentMethod,
      folio: input.folio,
      reference: input.reference,
      description: `Adeudo anterior ${previousDebtLabel(debt.fromMonth, debt.toMonth)}`,
      notes: input.notes,
      createdBy: actor.id,
    })
    .returning({ id: transactions.id })

  return { id: created.id, remaining: (remainingCents - cents(input.amount)) / 100 }
}

/** A previous debt's live payments, newest first. Deleted ones stay in the table, but don't count. */
export async function listPreviousDebtPayments(tx: Database | Transaction, previousDebtId: string) {
  return tx
    .select({
      id: transactions.id,
      occurredOn: transactions.occurredOn,
      folio: transactions.folio,
      paymentMethod: transactions.paymentMethod,
      reference: transactions.reference,
      amount: transactions.amount,
      currency: transactions.currency,
      notes: transactions.notes,
    })
    .from(transactions)
    .where(and(eq(transactions.previousDebtId, previousDebtId), isNull(transactions.deletedAt)))
    .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt))
}

/** Every previous debt with what's been paid of it, by house number. Soft-deleted houses included: the debt is still theirs. */
export async function listPreviousDebts(tx: Database | Transaction) {
  const rows = await tx
    .select({
      id: previousDebts.id,
      propertyId: previousDebts.propertyId,
      houseNumber: properties.number,
      houseDeleted: sql<boolean>`${properties.deletedAt} is not null`,
      fromMonth: previousDebts.fromMonth,
      toMonth: previousDebts.toMonth,
      amount: previousDebts.amount,
      currency: previousDebts.currency,
      notes: previousDebts.notes,
      paid: sql<string>`coalesce((
        select sum(t.amount) from ${transactions} t
        where t.previous_debt_id = ${previousDebts.id} and t.deleted_at is null
      ), 0)`,
      paymentCount: sql<number>`(
        select count(*)::int from ${transactions} t where t.previous_debt_id = ${previousDebts.id}
      )`,
    })
    .from(previousDebts)
    .innerJoin(properties, eq(properties.id, previousDebts.propertyId))
    .orderBy(asc(properties.number))

  return rows
    .map((row) => {
      const paid = Number(row.paid)
      return { ...row, paid, remaining: (cents(row.amount) - cents(paid)) / 100 }
    })
    .sort((a, b) => a.houseNumber.localeCompare(b.houseNumber, 'es', { numeric: true }))
}
