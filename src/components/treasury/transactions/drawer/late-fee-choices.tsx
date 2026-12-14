import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatMonth } from '@/lib/utils'
import { m } from '@/paraglide/messages'

/** What happens to a late month's late fee on this receipt. */
export type LateFeeChoice = 'charge' | 'owed' | 'waived'

function choiceItems() {
  return [
    { value: 'charge', label: m.treasury_late_fee_choice_charge() },
    { value: 'owed', label: m.treasury_late_fee_choice_owed() },
    { value: 'waived', label: m.treasury_late_fee_choice_waived() },
  ] satisfies { value: LateFeeChoice; label: string }[]
}

function choiceOf(month: string, waived: string[], owed: string[]): LateFeeChoice {
  if (waived.includes(month)) return 'waived'
  if (owed.includes(month)) return 'owed'
  return 'charge'
}

interface LateFeeChoicesProps {
  /** The receipt's months paid after the due day, oldest first. */
  lateMonths: string[]
  dueDay: number
  /** Late months whose late fee the board forgave. */
  waived: string[]
  /** Late months whose late fee wasn't paid with the fee: owed, charged later. */
  owed: string[]
  onChange: (next: { waived: string[]; owed: string[] }) => void
  disabled?: boolean
}

/**
 * Per late month: charge the late fee on this receipt (the default), leave it
 * owed when the resident didn't pay it, or forgive it (the board's call). With
 * several months, one choice on top sets them all.
 */
export function LateFeeChoices({
  lateMonths,
  dueDay,
  waived,
  owed,
  onChange,
  disabled,
}: LateFeeChoicesProps) {
  const items = choiceItems()

  function setChoice(months: string[], choice: LateFeeChoice) {
    let nextWaived = waived.filter((month) => !months.includes(month))
    let nextOwed = owed.filter((month) => !months.includes(month))
    if (choice === 'waived') {
      nextWaived = [...nextWaived, ...months]
    }
    if (choice === 'owed') {
      nextOwed = [...nextOwed, ...months]
    }
    // In the receipt's order.
    onChange({
      waived: lateMonths.filter((month) => nextWaived.includes(month)),
      owed: lateMonths.filter((month) => nextOwed.includes(month)),
    })
  }

  const choices = lateMonths.map((month) => choiceOf(month, waived, owed))
  // Every month the same: the top choice shows it; mixed, it shows nothing picked.
  let allChoice: LateFeeChoice | null = null
  if (choices.every((choice) => choice === choices[0])) {
    allChoice = choices[0]
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">
          {m.treasury_late_fee_choices_title({ count: lateMonths.length })}
        </p>
        <p className="text-xs text-muted-foreground">
          {m.treasury_late_fee_choices_description({ count: lateMonths.length, dueDay })}
        </p>
      </div>

      {lateMonths.length > 1 && (
        <LateFeeChoiceRow
          label={m.treasury_late_fee_choice_all()}
          value={allChoice}
          items={items}
          onValueChange={(choice) => {
            setChoice(lateMonths, choice)
          }}
          disabled={disabled}
          strong
        />
      )}

      {lateMonths.map((month, index) => (
        <LateFeeChoiceRow
          key={month}
          label={formatMonth(month)}
          value={choices[index]}
          items={items}
          onValueChange={(choice) => {
            setChoice([month], choice)
          }}
          disabled={disabled}
        />
      ))}
    </div>
  )
}

interface LateFeeChoiceRowProps {
  label: string
  value: LateFeeChoice | null
  items: { value: LateFeeChoice; label: string }[]
  onValueChange: (choice: LateFeeChoice) => void
  disabled?: boolean
  strong?: boolean
}

function LateFeeChoiceRow({ label, value, items, onValueChange, disabled, strong }: LateFeeChoiceRowProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={strong ? 'text-sm font-medium' : 'text-sm'}>{label}</span>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next !== null) {
            onValueChange(next)
          }
        }}
        disabled={disabled}
      >
        <SelectTrigger className="w-44" aria-label={label}>
          <SelectValue placeholder={m.treasury_late_fee_choice_mixed()} />
        </SelectTrigger>
        <SelectPopup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  )
}
