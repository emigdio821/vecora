import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogClose,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogPopup,
  ResponsiveAlertDialogTitle,
} from '@/components/shared/responsive-alert-dialog'
import {
  UNDO_TOAST_TIMEOUT_MS,
  undoDelete,
} from '@/components/treasury/transactions/dialog/delete-transactions'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { useFormatCurrency } from '@/hooks/use-currency'
import { formatDay } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import { deleteTransactions } from '@/server-actions/treasury'
import {
  type PreviousDebtPaymentQueryData,
  type PreviousDebtQueryData,
  TREASURY_QUERY_KEY,
} from '@/tanstack-queries/treasury'

interface DeletePreviousDebtPaymentAlertDialogProps {
  debt: PreviousDebtQueryData
  /** Null while closed: the dialog stays mounted so it can animate out. */
  payment: PreviousDebtPaymentQueryData | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Soft-deletes a payment, like deleting its movement in Transactions: what's
 * left of the debt goes back up, and the toast's Undo brings it back.
 */
export function DeletePreviousDebtPaymentAlertDialog({
  debt,
  payment,
  open,
  onOpenChange,
}: DeletePreviousDebtPaymentAlertDialogProps) {
  const queryClient = useQueryClient()
  const formatCurrency = useFormatCurrency()
  const house = m.common_house_label({ number: debt.houseNumber })

  const mutation = useMutation({
    mutationFn: async (deleting: PreviousDebtPaymentQueryData) => {
      const result = await deleteTransactions([deleting.id])
      if (result.error !== undefined) throw new Error(result.error)
    },
    onSuccess: (_, deleting) => {
      void queryClient.invalidateQueries({ queryKey: [TREASURY_QUERY_KEY] })

      const toastId = toastManager.add({
        type: 'success',
        title: m.treasury_previous_debt_payment_deleted(),
        description: m.treasury_previous_debt_payment_deleted_description({
          house,
          amount: formatCurrency(deleting.amount, deleting.currency),
          folio: deleting.folio ?? '',
          remaining: formatCurrency(remainingAfter(debt, deleting), debt.currency),
        }),
        timeout: UNDO_TOAST_TIMEOUT_MS,
        actionProps: {
          children: m.common_action_undo(),
          onClick: () => {
            toastManager.close(toastId)
            void undoDelete(queryClient, [deleting.id])
          },
        },
      })
      onOpenChange(false)
    },
    onError: (error) => {
      toastManager.add({ type: 'error', title: m.common_delete_failed(), description: error.message })
    },
  })

  const handleOpenChange = (nextOpen: boolean, eventDetails: { cancel: () => void }) => {
    if (!nextOpen && mutation.isPending) {
      eventDetails.cancel()
      return
    }
    onOpenChange(nextOpen)
  }

  // Still busy after a delete, until the dialog has closed and reset the mutation.
  const isBusy = mutation.isPending || mutation.isSuccess

  return (
    <ResponsiveAlertDialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(isOpen) => {
        // Clears `success`, which keeps the buttons busy while the dialog closes.
        if (!isOpen) {
          mutation.reset()
        }
      }}
    >
      <ResponsiveAlertDialogPopup>
        {payment !== null && (
          <ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogTitle>
              {m.treasury_delete_previous_debt_payment_title({
                amount: formatCurrency(payment.amount, payment.currency),
              })}
            </ResponsiveAlertDialogTitle>
            <ResponsiveAlertDialogDescription>
              {m.treasury_delete_previous_debt_payment_description({
                folio: payment.folio ?? '',
                date: formatDay(payment.occurredOn),
                house,
                remaining: formatCurrency(remainingAfter(debt, payment), debt.currency),
              })}{' '}
              {m.treasury_delete_undo_hint()}
            </ResponsiveAlertDialogDescription>
          </ResponsiveAlertDialogHeader>
        )}

        <ResponsiveAlertDialogFooter>
          <ResponsiveAlertDialogClose render={<Button variant="ghost" />} disabled={isBusy}>
            {m.common_action_cancel()}
          </ResponsiveAlertDialogClose>
          <Button
            variant="destructive"
            loading={isBusy}
            disabled={payment === null}
            onClick={() => {
              if (payment !== null) {
                mutation.mutate(payment)
              }
            }}
          >
            {m.common_action_delete()}
          </Button>
        </ResponsiveAlertDialogFooter>
      </ResponsiveAlertDialogPopup>
    </ResponsiveAlertDialog>
  )
}

/** What's left of the debt once this payment no longer counts, in whole cents. */
function remainingAfter(debt: PreviousDebtQueryData, payment: PreviousDebtPaymentQueryData): number {
  return Math.round((debt.remaining + payment.amount) * 100) / 100
}
