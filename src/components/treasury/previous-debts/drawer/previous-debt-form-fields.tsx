import { Controller, type UseFormReturn } from 'react-hook-form'
import { HousesPicker } from '@/components/shared/pickers/houses-picker'
import { Badge } from '@/components/ui/badge'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupText } from '@/components/ui/input-group'
import { NumberField, NumberFieldInput } from '@/components/ui/number-field'
import { Textarea } from '@/components/ui/textarea'
import type { CurrencyCode } from '@/lib/enums'
import { currencySymbol, formatMonth, intlLocale, MONEY_FORMAT, MONEY_STEP } from '@/lib/utils'
import type { PreviousDebtInput } from '@/lib/validations/treasury'
import { m } from '@/paraglide/messages'
import { MonthPicker, useFirstPeriodMonth } from './month-picker'

interface PreviousDebtFormFieldsProps {
  form: UseFormReturn<PreviousDebtInput>
  currency: CurrencyCode
  disabled?: boolean
  /** Editing: the house is fixed, and shown by its number. */
  lockedHouse?: string
}

/** Shared by the create and edit drawers. */
export function PreviousDebtFormFields({
  form,
  currency,
  disabled,
  lockedHouse,
}: PreviousDebtFormFieldsProps) {
  const firstPeriodMonth = useFirstPeriodMonth()

  return (
    <>
      <Controller
        name="propertyId"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field
            name={field.name}
            invalid={fieldState.invalid}
            touched={fieldState.isTouched}
            dirty={fieldState.isDirty}
          >
            <FieldLabel>
              {m.common_field_house()} <span className="text-destructive">*</span>
            </FieldLabel>
            {lockedHouse === undefined ? (
              <HousesPicker
                value={field.value || null}
                onValueChange={(value) => {
                  field.onChange(value ?? '')
                }}
                inputRef={field.ref}
                disabled={disabled}
              />
            ) : (
              <Badge variant="outline" size="lg">
                {m.common_house_label({ number: lockedHouse })}
              </Badge>
            )}
            <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="fromMonth"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field
              name={field.name}
              invalid={fieldState.invalid}
              touched={fieldState.isTouched}
              dirty={fieldState.isDirty}
            >
              <FieldLabel>
                {m.treasury_previous_debt_from()} <span className="text-destructive">*</span>
              </FieldLabel>
              <MonthPicker
                value={field.value}
                onValueChange={field.onChange}
                inputRef={field.ref}
                disabled={disabled}
                aria-invalid={fieldState.invalid}
              />
              <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
            </Field>
          )}
        />

        <Controller
          name="toMonth"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field
              name={field.name}
              invalid={fieldState.invalid}
              touched={fieldState.isTouched}
              dirty={fieldState.isDirty}
            >
              <FieldLabel>
                {m.treasury_previous_debt_to()} <span className="text-destructive">*</span>
              </FieldLabel>
              <MonthPicker
                value={field.value}
                onValueChange={field.onChange}
                inputRef={field.ref}
                disabled={disabled}
                aria-invalid={fieldState.invalid}
              />
              <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
            </Field>
          )}
        />
      </div>
      {firstPeriodMonth !== null && (
        <p className="-mt-2 text-xs text-muted-foreground">
          {m.treasury_previous_debt_months_description({ month: formatMonth(firstPeriodMonth) })}
        </p>
      )}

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
                disabled={disabled}
              >
                <NumberFieldInput ref={field.ref} className="text-left" inputMode="decimal" />
              </NumberField>
              <InputGroupAddon>
                <InputGroupText>{currencySymbol(currency)}</InputGroupText>
              </InputGroupAddon>
              <InputGroupAddon align="inline-end">
                <InputGroupText>{currency}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            <FieldDescription>{m.treasury_previous_debt_amount_description()}</FieldDescription>
            <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />

      <Controller
        name="notes"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field
            name={field.name}
            invalid={fieldState.invalid}
            touched={fieldState.isTouched}
            dirty={fieldState.isDirty}
          >
            <FieldLabel>{m.common_field_notes()}</FieldLabel>
            <Textarea {...field} rows={3} className="max-h-40" disabled={disabled} />
            <FieldError match={!!fieldState.error}>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />
    </>
  )
}
