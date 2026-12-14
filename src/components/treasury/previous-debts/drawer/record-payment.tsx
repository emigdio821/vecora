import { zodResolver } from '@hookform/resolvers/zod'
import { IconAlertCircle } from '@tabler/icons-react'
import { type UseMutationResult, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Controller, useForm } from 'react-hook-form'
import { ReceiptFields } from '@/components/treasury/receipt-fields'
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
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { InputGroup, InputGroupAddon, InputGroupText } from '@/components/ui/input-group'
import { NumberField, NumberFieldInput } from '@/components/ui/number-field'
import { toastManager } from '@/components/ui/toast'
import { useFormatCurrency } from '@/hooks/use-currency'
import { useToday } from '@/hooks/use-today'
import { currencySymbol, intlLocale, ISO_DAY, MONEY_FORMAT, MONEY_STEP } from '@/lib/utils'
import { type PreviousDebtPaymentInput, previousDebtPaymentSchema } from '@/lib/validations/treasury'
import { m } from '@/paraglide/messages'
import { recordPreviousDebtPayment } from '@/server-actions/treasury'
import { PRESIDENCY_QUERY_KEY } from '@/tanstack-queries/presidency'
import { type PreviousDebtQueryData, TREASURY_QUERY_KEY } from '@/tanstack-queries/treasury'
import { previousDebtMonths } from '../months'

const FORM_ID = 'previous-debt-payment-form'

type PaymentMutation = UseMutationResult<{ id: string; remaining: number }, Error, PreviousDebtPaymentInput>

interface RecordPreviousDebtPaymentDrawerProps {
  debt: PreviousDebtQueryData
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** One receipt paying part or all of what's left of a previous debt. */
export function RecordPreviousDebtPaymentDrawer({
  debt,
  open,
  onOpenChange,
}: RecordPreviousDebtPaymentDrawerProps) {
  const queryClient = useQueryClient()
  const formatCurrency = useFormatCurrency()
  const house = m.common_house_label({ number: debt.houseNumber })

  const mutation = useMutation({
    mutationFn: async (values: PreviousDebtPaymentInput) => {
      const result = await recordPreviousDebtPayment(values)
      if (result.error !== undefined) throw new Error(result.error)
      return result.data
    },
    onSuccess: (payment, values) => {
      void queryClient.invalidateQueries({ queryKey: [TREASURY_QUERY_KEY] })
      // Each period counts its movements; any at all blocks deleting it.
      void queryClient.invalidateQueries({ queryKey: [PRESIDENCY_QUERY_KEY, 'periods'] })

      const description = {
        house,
        amount: formatCurrency(values.amount, debt.currency),
        folio: values.folio,
        remaining: formatCurrency(payment.remaining, debt.currency),
      }
      toastManager.add({
        type: 'success',
        title: m.treasury_previous_debt_payment_recorded(),
        description:
          payment.remaining > 0
            ? m.treasury_previous_debt_payment_recorded_description(description)
            : m.treasury_previous_debt_payment_paid_off_description(description),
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
          <DrawerTitle>{m.treasury_record_previous_debt_payment()}</DrawerTitle>
          <DrawerDescription>
            {m.treasury_record_previous_debt_payment_description({ house, months: previousDebtMonths(debt) })}
          </DrawerDescription>
        </DrawerHeader>

        {/* Mounted only while open: it starts from what's left now. */}
        <PaymentForm debt={debt} mutation={mutation} />
      </DrawerPopup>
    </Drawer>
  )
}

function PaymentForm({ debt, mutation }: { debt: PreviousDebtQueryData; mutation: PaymentMutation }) {
  const formatCurrency = useFormatCurrency()
  const today = useToday()
  const remaining = formatCurrency(debt.remaining, debt.currency)

  // What's left caps it; the service checks again against the rows as they are then.
  const schema = previousDebtPaymentSchema.refine((data) => data.amount <= debt.remaining, {
    path: ['amount'],
    error: () => m.treasury_amount_at_most({ amount: remaining }),
  })

  const form = useForm<PreviousDebtPaymentInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      previousDebtId: debt.id,
      amount: debt.remaining,
      occurredOn: format(today, ISO_DAY),
      paymentMethod: 'cash',
      folio: '',
      reference: '',
      notes: '',
    },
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
          <Controller
            name="amount"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field
                name={field.name}
                invalid={fieldState.invalid}
                touched={fieldState.isTouched}
                dirty={fieldState.isDirty}
              >
                <FieldLabel>
                  {m.common_field_amount()} <span className="text-destructive">*</span>
                </FieldLabel>
                <InputGroup>
                  <NumberField
                    value={field.value ?? null}
                    onValueChange={(value) => {
                      field.onChange(value)
                    }}
                    min={0}
                    locale={intlLocale()}
                    format={MONEY_FORMAT}
                    step={MONEY_STEP}
                    disabled={isBusy}
                  >
                    <NumberFieldInput ref={field.ref} className="text-left" inputMode="decimal" />
                  </NumberField>
                  <InputGroupAddon>
                    <InputGroupText>{currencySymbol(debt.currency)}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupAddon align="inline-end">
                    <InputGroupText>{debt.currency}</InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
                <p className="text-xs text-muted-foreground">
                  {m.treasury_previous_debt_remaining({ amount: remaining })}
                </p>
                <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
              </Field>
            )}
          />

          <ReceiptFields form={form} disabled={isBusy} />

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
    </>
  )
}
