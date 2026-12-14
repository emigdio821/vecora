import { IconDots } from '@tabler/icons-react'
import { useState } from 'react'
import { useCan } from '@/components/current-user-provider'
import { Button } from '@/components/ui/button'
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu'
import { m } from '@/paraglide/messages'
import type { PreviousDebtQueryData } from '@/tanstack-queries/treasury'
import { DeletePreviousDebtAlertDialog } from '../dialog/delete-previous-debt'
import { PreviousDebtDrawer } from '../drawer/previous-debt-drawer'
import { RecordPreviousDebtPaymentDrawer } from '../drawer/record-payment'

interface ActionsProps {
  debt: PreviousDebtQueryData
}

/**
 * Writers only. Paying while something's left; deleting only while nothing
 * was ever paid (a deleted payment still points at it).
 */
export function PreviousDebtsTableActions({ debt }: ActionsProps) {
  const canManage = useCan({ transaction: ['write'] })
  const [isPayOpen, setPayOpen] = useState(false)
  const [isEditOpen, setEditOpen] = useState(false)
  const [isDeleteOpen, setDeleteOpen] = useState(false)

  if (!canManage) return null

  const house = m.common_house_label({ number: debt.houseNumber })

  return (
    <>
      <RecordPreviousDebtPaymentDrawer debt={debt} open={isPayOpen} onOpenChange={setPayOpen} />
      <PreviousDebtDrawer debt={debt} open={isEditOpen} onOpenChange={setEditOpen} />
      <DeletePreviousDebtAlertDialog debt={debt} open={isDeleteOpen} onOpenChange={setDeleteOpen} />

      <Menu>
        <MenuTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              className="ms-auto flex"
              aria-label={m.treasury_actions_for({ name: house })}
            >
              <IconDots className="size-4" />
            </Button>
          }
        />
        <MenuPopup align="end" className="max-w-42">
          <MenuGroup>
            <MenuGroupLabel className="my-1.5 line-clamp-2 py-0 wrap-break-word">{house}</MenuGroupLabel>

            {debt.remaining > 0 && (
              <MenuItem
                onClick={() => {
                  setPayOpen(true)
                }}
              >
                {m.treasury_record_previous_debt_payment()}
              </MenuItem>
            )}

            <MenuItem
              onClick={() => {
                setEditOpen(true)
              }}
            >
              {m.common_action_edit()}
            </MenuItem>

            {debt.paymentCount === 0 && (
              <MenuItem
                variant="destructive"
                onClick={() => {
                  setDeleteOpen(true)
                }}
              >
                {m.common_action_delete()}
              </MenuItem>
            )}
          </MenuGroup>
        </MenuPopup>
      </Menu>
    </>
  )
}
