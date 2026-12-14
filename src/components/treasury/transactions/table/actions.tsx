import { IconDots } from '@tabler/icons-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useCan } from '@/components/current-user-provider'
import { Button } from '@/components/ui/button'
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu'
import { toastManager } from '@/components/ui/toast'
import { m } from '@/paraglide/messages'
import { setLateFeeWaived } from '@/server-actions/treasury'
import { TREASURY_QUERY_KEY, type TransactionQueryData } from '@/tanstack-queries/treasury'
import { canChargeLateFee, lateFeeStatus } from '../../late-fee-status'
import { DeleteTransactionsAlertDialog } from '../dialog/delete-transactions'
import { ChargeLateFeeDrawer } from '../drawer/charge-late-fee'
import { EditTransactionDrawer } from '../drawer/edit-transaction'

interface ActionsProps {
  transaction: TransactionQueryData
}

/**
 * Writers only, so readers see no menu; details open from the concept cell.
 * A fee paid late without its late fee can have it charged now, forgiven, or
 * the pardon taken back.
 */
export function TransactionsTableActions({ transaction }: ActionsProps) {
  const canManage = useCan({ transaction: ['write'] })
  const queryClient = useQueryClient()
  const [isEditOpen, setEditOpen] = useState(false)
  const [isDeleteOpen, setDeleteOpen] = useState(false)
  const [isChargeOpen, setChargeOpen] = useState(false)
  const status = lateFeeStatus(transaction)

  const waiveMutation = useMutation({
    mutationFn: async (waived: boolean) => {
      const result = await setLateFeeWaived(transaction.id, waived)
      if (result.error !== undefined) throw new Error(result.error)
      return result.data
    },
    onSuccess: ({ waived }) => {
      void queryClient.invalidateQueries({ queryKey: [TREASURY_QUERY_KEY] })
      toastManager.add({
        type: 'success',
        title: waived ? m.treasury_late_fee_waived() : m.treasury_late_fee_unwaived(),
        description: transaction.description,
      })
    },
    onError: (error) => {
      toastManager.add({ type: 'error', title: m.common_error(), description: error.message })
    },
  })

  if (!canManage) return null

  return (
    <>
      <EditTransactionDrawer transaction={transaction} open={isEditOpen} onOpenChange={setEditOpen} />
      <DeleteTransactionsAlertDialog
        transactions={[transaction]}
        open={isDeleteOpen}
        onOpenChange={setDeleteOpen}
      />
      {canChargeLateFee(transaction) && (
        <ChargeLateFeeDrawer fee={transaction} open={isChargeOpen} onOpenChange={setChargeOpen} />
      )}

      <Menu>
        <MenuTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              className="ms-auto flex"
              aria-label={m.treasury_actions_for({ name: transaction.description })}
            >
              <IconDots className="size-4" />
            </Button>
          }
        />
        <MenuPopup align="end" className="max-w-42">
          <MenuGroup>
            <MenuGroupLabel className="my-1.5 line-clamp-2 py-0 wrap-break-word">
              {transaction.description}
            </MenuGroupLabel>

            <MenuItem
              onClick={() => {
                setEditOpen(true)
              }}
            >
              {m.common_action_edit()}
            </MenuItem>

            {canChargeLateFee(transaction) && (
              <MenuItem
                onClick={() => {
                  setChargeOpen(true)
                }}
              >
                {m.treasury_charge_late_fee()}
              </MenuItem>
            )}
            {status === 'owed' && (
              <MenuItem
                disabled={waiveMutation.isPending}
                onClick={() => {
                  waiveMutation.mutate(true)
                }}
              >
                {m.treasury_waive_late_fee()}
              </MenuItem>
            )}
            {status === 'waived' && (
              <MenuItem
                disabled={waiveMutation.isPending}
                onClick={() => {
                  waiveMutation.mutate(false)
                }}
              >
                {m.treasury_unwaive_late_fee()}
              </MenuItem>
            )}

            <MenuItem
              variant="destructive"
              onClick={() => {
                setDeleteOpen(true)
              }}
            >
              {m.common_action_delete()}
            </MenuItem>
          </MenuGroup>
        </MenuPopup>
      </Menu>
    </>
  )
}
