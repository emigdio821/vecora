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
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { m } from '@/paraglide/messages'
import { deletePreviousDebt } from '@/server-actions/treasury'
import { type PreviousDebtQueryData, TREASURY_QUERY_KEY } from '@/tanstack-queries/treasury'

interface DeletePreviousDebtAlertDialogProps {
  debt: PreviousDebtQueryData
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Hard delete. Only offered while it has no payments (see actions.tsx). */
export function DeletePreviousDebtAlertDialog({
  debt,
  open,
  onOpenChange,
}: DeletePreviousDebtAlertDialogProps) {
  const queryClient = useQueryClient()
  const house = m.common_house_label({ number: debt.houseNumber })

  const mutation = useMutation({
    mutationFn: async () => {
      const result = await deletePreviousDebt(debt.id)
      if (result.error !== undefined) throw new Error(result.error)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [TREASURY_QUERY_KEY, 'previous-debts'] })
      toastManager.add({ type: 'success', title: m.treasury_previous_debt_deleted(), description: house })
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
        <ResponsiveAlertDialogHeader>
          <ResponsiveAlertDialogTitle>
            {m.treasury_delete_previous_debt_title({ house })}
          </ResponsiveAlertDialogTitle>
          <ResponsiveAlertDialogDescription>
            {m.treasury_delete_previous_debt_description()}
          </ResponsiveAlertDialogDescription>
        </ResponsiveAlertDialogHeader>

        <ResponsiveAlertDialogFooter>
          <ResponsiveAlertDialogClose render={<Button variant="ghost" />} disabled={isBusy}>
            {m.common_action_cancel()}
          </ResponsiveAlertDialogClose>
          <Button
            variant="destructive"
            loading={isBusy}
            onClick={() => {
              mutation.mutate()
            }}
          >
            {m.common_action_delete()}
          </Button>
        </ResponsiveAlertDialogFooter>
      </ResponsiveAlertDialogPopup>
    </ResponsiveAlertDialog>
  )
}
