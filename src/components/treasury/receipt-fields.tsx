import { IconSelector } from '@tabler/icons-react'
import { useId, useState } from 'react'
import { type Control, Controller, type FieldValues, type UseFormReturn, useWatch } from 'react-hook-form'
import { PeriodCalendar } from '@/components/shared/period-calendar'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverPopup, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { PaymentMethod } from '@/lib/enums'
import { formatDay } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import { PAYMENT_METHOD_ITEMS } from './kind'

/** What every paper receipt asks for, whatever it pays. */
export interface ReceiptValues {
  occurredOn: string
  paymentMethod: PaymentMethod
  folio: string
  reference: string
  notes: string
}

interface ReceiptFieldsProps<T extends ReceiptValues & FieldValues> {
  form: UseFormReturn<T>
  disabled?: boolean
}

/**
 * The payment date, folio, method, transfer reference and notes of a receipt,
 * for the drawers that record one payment (a late fee, a previous debt).
 */
export function ReceiptFields<T extends ReceiptValues & FieldValues>({
  form,
  disabled,
}: ReceiptFieldsProps<T>) {
  // Every form here has these fields; react-hook-form can't narrow a generic form to them.
  const control = form.control as unknown as Control<ReceiptValues>
  const [isDateOpen, setDateOpen] = useState(false)
  const dateTriggerId = useId()
  const paymentMethod = useWatch({ control, name: 'paymentMethod' })

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="occurredOn"
          control={control}
          render={({ field, fieldState }) => (
            <Field
              name={field.name}
              invalid={fieldState.invalid}
              touched={fieldState.isTouched}
              dirty={fieldState.isDirty}
            >
              <FieldLabel id={`${dateTriggerId}-label`} htmlFor={dateTriggerId}>
                {m.treasury_payment_date()} <span className="text-destructive">*</span>
              </FieldLabel>
              <Popover open={isDateOpen} onOpenChange={setDateOpen}>
                <PopoverTrigger
                  id={dateTriggerId}
                  aria-labelledby={`${dateTriggerId}-label ${dateTriggerId}-value`}
                  ref={field.ref}
                  render={
                    <Button
                      variant="outline"
                      aria-invalid={fieldState.invalid}
                      disabled={disabled}
                      className="w-full justify-between pr-2"
                    >
                      <span id={`${dateTriggerId}-value`} className="truncate font-normal">
                        {formatDay(field.value)}
                      </span>
                      <IconSelector className="pointer-events-none size-4" />
                    </Button>
                  }
                />
                <PopoverPopup className="w-auto p-1">
                  <PeriodCalendar
                    value={field.value}
                    onChange={(day) => {
                      field.onChange(day)
                      setDateOpen(false)
                    }}
                  />
                </PopoverPopup>
              </Popover>
              <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
            </Field>
          )}
        />

        <Controller
          name="folio"
          control={control}
          render={({ field, fieldState }) => (
            <Field
              name={field.name}
              invalid={fieldState.invalid}
              touched={fieldState.isTouched}
              dirty={fieldState.isDirty}
            >
              <FieldLabel>
                {m.treasury_receipt_folio()} <span className="text-destructive">*</span>
              </FieldLabel>
              <Input {...field} autoComplete="off" disabled={disabled} />
              <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
            </Field>
          )}
        />
      </div>

      <Controller
        name="paymentMethod"
        control={control}
        render={({ field, fieldState }) => (
          <Field
            name={field.name}
            invalid={fieldState.invalid}
            touched={fieldState.isTouched}
            dirty={fieldState.isDirty}
          >
            <FieldLabel>
              {m.common_field_payment_method()} <span className="text-destructive">*</span>
            </FieldLabel>
            <Select
              items={PAYMENT_METHOD_ITEMS}
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value)
              }}
              disabled={disabled}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {PAYMENT_METHOD_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
            <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />

      {paymentMethod === 'transfer' && (
        <Controller
          name="reference"
          control={control}
          render={({ field, fieldState }) => (
            <Field
              name={field.name}
              invalid={fieldState.invalid}
              touched={fieldState.isTouched}
              dirty={fieldState.isDirty}
            >
              <FieldLabel>
                {m.treasury_transfer_reference()} <span className="text-destructive">*</span>
              </FieldLabel>
              <Input {...field} autoComplete="off" disabled={disabled} />
              <FieldDescription>{m.treasury_transfer_reference_description()}</FieldDescription>
              <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
            </Field>
          )}
        />
      )}

      <Controller
        name="notes"
        control={control}
        render={({ field, fieldState }) => (
          <Field
            name={field.name}
            invalid={fieldState.invalid}
            touched={fieldState.isTouched}
            dirty={fieldState.isDirty}
          >
            <FieldLabel>{m.common_field_notes()}</FieldLabel>
            <Textarea {...field} rows={3} className="max-h-40" disabled={disabled} />
            <FieldDescription>{m.treasury_fee_notes_description()}</FieldDescription>
            <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />
    </>
  )
}
