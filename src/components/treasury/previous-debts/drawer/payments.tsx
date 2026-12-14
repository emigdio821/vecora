import { IconTrash } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { PAYMENT_METHOD_LABEL } from '@/components/treasury/kind'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormatCurrency } from '@/hooks/use-currency'
import { formatDay } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import {
  type PreviousDebtPaymentQueryData,
  type PreviousDebtQueryData,
  previousDebtPaymentsQueryOptions,
} from '@/tanstack-queries/treasury'
import { DeletePreviousDebtPaymentAlertDialog } from '../dialog/delete-payment'
import { previousDebtMonths } from '../months'

interface PreviousDebtPaymentsDrawerProps {
  debt: PreviousDebtQueryData
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** A previous debt's payments, each deletable when it was recorded by mistake. */
export function PreviousDebtPaymentsDrawer({ debt, open, onOpenChange }: PreviousDebtPaymentsDrawerProps) {
  const formatCurrency = useFormatCurrency()
  const house = m.common_house_label({ number: debt.houseNumber })

  return (
    <Drawer position="right" open={open} onOpenChange={onOpenChange}>
      <DrawerPopup>
        <DrawerHeader>
          <DrawerTitle>{m.treasury_previous_debt_payments_title()}</DrawerTitle>
          <DrawerDescription>
            {m.treasury_previous_debt_payments_description({ house, months: previousDebtMonths(debt) })}
          </DrawerDescription>
        </DrawerHeader>

        <DrawerPanel className="flex flex-col gap-4">
          <dl className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
            <div>
              <dt className="text-muted-foreground">{m.treasury_column_owed()}</dt>
              <dd className="font-medium tabular-nums">{formatCurrency(debt.amount, debt.currency)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{m.treasury_column_paid()}</dt>
              <dd className="font-medium tabular-nums">{formatCurrency(debt.paid, debt.currency)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{m.treasury_column_remaining()}</dt>
              <dd className="font-medium tabular-nums">{formatCurrency(debt.remaining, debt.currency)}</dd>
            </div>
          </dl>

          {/* Mounted only while open: the payments load when they're looked at. */}
          {open && <PaymentList debt={debt} />}
        </DrawerPanel>

        <DrawerFooter>
          <DrawerClose render={<Button variant="ghost" />}>{m.common_action_close()}</DrawerClose>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  )
}

function PaymentList({ debt }: { debt: PreviousDebtQueryData }) {
  const { data: payments, isPending, isError } = useQuery(previousDebtPaymentsQueryOptions(debt.id))
  // Kept after closing, so the dialog doesn't go blank while it animates out.
  const [deleting, setDeleting] = useState<PreviousDebtPaymentQueryData | null>(null)
  const [isDeleteOpen, setDeleteOpen] = useState(false)

  return (
    <>
      {/* Outside the states below: deleting the last payment empties the list while the dialog closes. */}
      <DeletePreviousDebtPaymentAlertDialog
        debt={debt}
        payment={deleting}
        open={isDeleteOpen}
        onOpenChange={setDeleteOpen}
      />
      <PaymentListContent
        payments={payments}
        isPending={isPending}
        isError={isError}
        onDelete={(payment) => {
          setDeleting(payment)
          setDeleteOpen(true)
        }}
      />
    </>
  )
}

interface PaymentListContentProps {
  payments: PreviousDebtPaymentQueryData[] | undefined
  isPending: boolean
  isError: boolean
  onDelete: (payment: PreviousDebtPaymentQueryData) => void
}

function PaymentListContent({ payments, isPending, isError, onDelete }: PaymentListContentProps) {
  const formatCurrency = useFormatCurrency()

  if (isPending) {
    return <PaymentListSkeleton />
  }

  if (isError || payments === undefined) {
    return <p className="text-sm text-destructive">{m.common_load_failed_description()}</p>
  }

  if (payments.length === 0) {
    return <p className="text-sm text-muted-foreground">{m.treasury_previous_debt_no_payments()}</p>
  }

  return (
    <ul className="divide-y rounded-lg border">
      {payments.map((payment) => {
        const details = [
          formatDay(payment.occurredOn),
          payment.folio ? `${m.common_field_folio()} ${payment.folio}` : null,
          PAYMENT_METHOD_LABEL[payment.paymentMethod],
          payment.reference,
        ]
          .filter(Boolean)
          .join(' · ')

        return (
          <li key={payment.id} className="flex items-start gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium tabular-nums">{formatCurrency(payment.amount, payment.currency)}</p>
              <p className="text-sm text-muted-foreground">{details}</p>
              {payment.notes && (
                <p className="mt-1 text-sm wrap-break-word whitespace-pre-line">{payment.notes}</p>
              )}
            </div>
            <Button
              size="icon-sm"
              variant="ghost"
              className="text-destructive"
              aria-label={m.treasury_delete_previous_debt_payment_for({ folio: payment.folio ?? '' })}
              onClick={() => {
                onDelete(payment)
              }}
            >
              <IconTrash className="size-4" />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

/** The list's own rows: amount, then date · folio · method, and the delete button. */
function PaymentListSkeleton() {
  return (
    <ul className="divide-y rounded-lg border" aria-busy="true" aria-label={m.common_loading()}>
      {['w-24', 'w-20'].map((amountWidth) => (
        <li key={amountWidth} className="flex items-start gap-3 p-3">
          <div className="min-w-0 flex-1">
            {/* Each line as tall as its text, so the rows don't jump when it loads. */}
            <div className="flex h-6 items-center">
              <Skeleton className={`h-4 ${amountWidth}`} />
            </div>
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-56 max-w-full" />
            </div>
          </div>
          {/* The ghost delete button shows only its icon. */}
          <div className="flex size-8 shrink-0 items-center justify-center sm:size-7">
            <Skeleton className="size-4 rounded-sm" />
          </div>
        </li>
      ))}
    </ul>
  )
}
