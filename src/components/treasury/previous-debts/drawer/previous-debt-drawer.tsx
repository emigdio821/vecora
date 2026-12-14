import { zodResolver } from '@hookform/resolvers/zod'
import { IconAlertCircle } from '@tabler/icons-react'
import { type UseMutationResult, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { houseLabel } from '@/components/shared/pickers/houses-picker'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { DrawerPrimitive } from '@/components/ui/drawer'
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
import { Form } from '@/components/ui/form'
import { toastManager } from '@/components/ui/toast'
import { useCurrency } from '@/hooks/use-currency'
import { type PreviousDebtInput, previousDebtSchema } from '@/lib/validations/treasury'
import { m } from '@/paraglide/messages'
import { createPreviousDebt, updatePreviousDebt } from '@/server-actions/treasury'
import { housesPickerQueryOptions } from '@/tanstack-queries/houses'
import { type PreviousDebtQueryData, TREASURY_QUERY_KEY } from '@/tanstack-queries/treasury'
import { PreviousDebtFormFields } from './previous-debt-form-fields'

const FORM_ID = 'previous-debt-form'

type SaveMutation = UseMutationResult<{ id: string }, Error, PreviousDebtInput>

interface PreviousDebtDrawerProps {
  /** Editing this one; none to create. */
  debt?: PreviousDebtQueryData
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Creates a house's previous debt, or edits one (its house stays). */
export function PreviousDebtDrawer({ debt, open, onOpenChange }: PreviousDebtDrawerProps) {
  const queryClient = useQueryClient()
  const isEdit = debt !== undefined

  const mutation = useMutation({
    mutationFn: async (values: PreviousDebtInput) => {
      const result = debt ? await updatePreviousDebt(debt.id, values) : await createPreviousDebt(values)
      if (result.error !== undefined) throw new Error(result.error)
      return result.data
    },
    onSuccess: (_data, values) => {
      void queryClient.invalidateQueries({ queryKey: [TREASURY_QUERY_KEY, 'previous-debts'] })

      let house = m.common_field_house()
      if (debt) {
        house = m.common_house_label({ number: debt.houseNumber })
      } else {
        const picked = queryClient
          .getQueryData(housesPickerQueryOptions.queryKey)
          ?.find((h) => h.id === values.propertyId)
        if (picked) {
          house = houseLabel(picked)
        }
      }
      toastManager.add({
        type: 'success',
        title: isEdit ? m.treasury_previous_debt_updated() : m.treasury_previous_debt_created(),
        description: house,
      })
      onOpenChange(false)
    },
  })

  const handleOpenChange: DrawerPrimitive.Root.Props['onOpenChange'] = (nextOpen, eventDetails) => {
    if (!nextOpen && mutation.isPending) {
      eventDetails.cancel()
      return
    }
    onOpenChange(nextOpen)
  }

  return (
    <Drawer
      position="right"
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(isOpen) => {
        // Clears `success`, which keeps the form busy while the drawer slides out.
        if (!isOpen) {
          mutation.reset()
        }
      }}
    >
      <DrawerPopup>
        <DrawerHeader>
          <DrawerTitle>
            {isEdit ? m.treasury_edit_previous_debt() : m.treasury_new_previous_debt()}
          </DrawerTitle>
          <DrawerDescription>
            {isEdit
              ? m.treasury_edit_previous_debt_description()
              : m.treasury_new_previous_debt_description()}
          </DrawerDescription>
        </DrawerHeader>

        {/* Mounted only while the drawer is open, so the form always starts
            from the current row and a refetch mid-edit can't reset it. */}
        <PreviousDebtForm debt={debt} mutation={mutation} />
      </DrawerPopup>
    </Drawer>
  )
}

function PreviousDebtForm({ debt, mutation }: { debt?: PreviousDebtQueryData; mutation: SaveMutation }) {
  const home = useCurrency()

  let defaultValues: PreviousDebtInput = {
    propertyId: '',
    fromMonth: '',
    toMonth: '',
    amount: null as unknown as number,
    notes: '',
  }
  if (debt) {
    defaultValues = {
      propertyId: debt.propertyId,
      fromMonth: debt.fromMonth,
      toMonth: debt.toMonth,
      amount: debt.amount,
      notes: debt.notes ?? '',
    }
  }

  const form = useForm<PreviousDebtInput>({
    resolver: zodResolver(previousDebtSchema),
    defaultValues,
  })

  // Still busy after a save, until the drawer has closed and reset the mutation.
  const isBusy = mutation.isPending || mutation.isSuccess

  return (
    <>
      <DrawerPanel>
        <Form
          id={FORM_ID}
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) =>
            mutation.mutate(values, {
              // Per-call callback so the error lands in this form instance.
              onError: (error) => form.setError('root', { message: error.message }),
            }),
          )}
        >
          <PreviousDebtFormFields
            form={form}
            currency={debt ? debt.currency : home}
            disabled={isBusy}
            lockedHouse={debt?.houseNumber}
          />

          {form.formState.errors.root && (
            <Alert variant="error">
              <IconAlertCircle />
              <AlertTitle>{m.common_error()}</AlertTitle>
              <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
            </Alert>
          )}
        </Form>
      </DrawerPanel>

      <DrawerFooter>
        <DrawerClose render={<Button variant="ghost" />} disabled={isBusy}>
          {m.common_action_cancel()}
        </DrawerClose>
        <Button type="submit" form={FORM_ID} disabled={isBusy} loading={isBusy}>
          {m.common_action_save()}
        </Button>
      </DrawerFooter>
    </>
  )
}
