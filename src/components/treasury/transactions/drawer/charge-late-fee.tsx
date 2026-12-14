import { zodResolver } from '@hookform/resolvers/zod'
import { IconAlertCircle } from '@tabler/icons-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useForm } from 'react-hook-form'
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
import { useFormatCurrency } from '@/hooks/use-currency'
import { formatMonth, ISO_DAY } from '@/lib/utils'
import { type ChargeLateFeeInput, chargeLateFeeSchema } from '@/lib/validations/treasury'
import { m } from '@/paraglide/messages'
import { chargeLateFee } from '@/server-actions/treasury'
import { PRESIDENCY_QUERY_KEY } from '@/tanstack-queries/presidency'
import { TREASURY_QUERY_KEY, type TransactionQueryData } from '@/tanstack-queries/treasury'
import { ReceiptFields } from '../../receipt-fields'

const FORM_ID = 'charge-late-fee-form'

function defaultValues(feeId: string): ChargeLateFeeInput {
  return {
    feeId,
    occurredOn: format(new Date(), ISO_DAY),
    paymentMethod: 'cash',
    folio: '',
    reference: '',
    notes: '',
  }
}

interface ChargeLateFeeDrawerProps {
  /** The fee whose month's late fee is being paid. */
  fee: TransactionQueryData
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The late fee of a fee's month, paid after the fee, on its own receipt. */
export function ChargeLateFeeDrawer({ fee, open, onOpenChange }: ChargeLateFeeDrawerProps) {
  const queryClient = useQueryClient()
  const formatCurrency = useFormatCurrency()
  const month = formatMonth(fee.feeMonth)
  const house = fee.property ? m.common_house_label({ number: fee.property.number }) : m.common_field_house()

  const form = useForm<ChargeLateFeeInput>({
    resolver: zodResolver(chargeLateFeeSchema),
    defaultValues: defaultValues(fee.id),
  })

  const mutation = useMutation({
    mutationFn: async (values: ChargeLateFeeInput) => {
      const result = await chargeLateFee(values)
      if (result.error !== undefined) throw new Error(result.error)
      return result.data
    },
    onSuccess: (charged, values) => {
      void queryClient.invalidateQueries({ queryKey: [TREASURY_QUERY_KEY] })
      // Each period counts its movements; any at all blocks deleting it.
      void queryClient.invalidateQueries({ queryKey: [PRESIDENCY_QUERY_KEY, 'periods'] })
      toastManager.add({
        type: 'success',
        title: m.treasury_late_fee_charged(),
        description: m.treasury_late_fee_charged_description({
          house,
          month,
          amount: formatCurrency(charged.amount, fee.currency),
          folio: values.folio,
        }),
      })
      onOpenChange(false)
    },
    onError: (error) => {
      form.setError('root', { message: error.message })
    },
  })

  const handleOpenChange: DrawerPrimitive.Root.Props['onOpenChange'] = (nextOpen, eventDetails) => {
    if (!nextOpen && mutation.isPending) {
      eventDetails.cancel()
      return
    }
    onOpenChange(nextOpen)
  }

  function handleOpenChangeComplete(isOpen: boolean) {
    if (!isOpen) {
      form.reset(defaultValues(fee.id))
      mutation.reset()
    }
  }

  // Still busy after a save, until the drawer has closed and reset the mutation.
  const isBusy = mutation.isPending || mutation.isSuccess

  return (
    <Drawer
      position="right"
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <DrawerPopup>
        <DrawerHeader>
          <DrawerTitle>{m.treasury_charge_late_fee()}</DrawerTitle>
          <DrawerDescription>{m.treasury_charge_late_fee_description({ month, house })}</DrawerDescription>
        </DrawerHeader>

        <DrawerPanel>
          <Form
            id={FORM_ID}
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
          >
            <ReceiptFields form={form} disabled={isBusy} />

            {/* At the rate of the fee's period, as recording it on time would have charged. */}
            <Alert>
              <AlertDescription>
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 text-sm tabular-nums">
                  <dt className="font-medium">{m.treasury_total_to_receive()}</dt>
                  <dd className="text-right font-medium text-foreground">
                    {formatCurrency(fee.period.lateFee, fee.currency)}
                  </dd>
                </dl>
              </AlertDescription>
            </Alert>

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
            {m.treasury_record()}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  )
}
