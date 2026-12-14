import { useQuery } from '@tanstack/react-query'
import { addMonths, format, parseISO, startOfMonth, subYears } from 'date-fns'
import { useMemo } from 'react'
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
} from '@/components/ui/combobox'
import { useToday } from '@/hooks/use-today'
import { formatMonth, ISO_DAY } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import { periodsQueryOptions } from '@/tanstack-queries/presidency'

/** How far back a previous debt can go. */
const YEARS_BACK = 10

/**
 * The first day of the first period's month, which a previous debt must end
 * before (the service's rule); null without periods.
 */
export function useFirstPeriodMonth(): string | null {
  const { data: periods } = useQuery(periodsQueryOptions)
  return useMemo(() => {
    if (!periods || periods.length === 0) return null
    const first = periods.reduce(
      (earliest, period) => (period.startsOn < earliest ? period.startsOn : earliest),
      periods[0].startsOn,
    )
    return `${first.slice(0, 8)}01`
  }, [periods])
}

/** Every month a previous debt may cover, newest first: up to the one before the first period. */
function useMonthItems(): string[] {
  const firstPeriodMonth = useFirstPeriodMonth()
  const today = useToday()
  return useMemo(() => {
    let last = startOfMonth(today)
    if (firstPeriodMonth !== null) {
      last = addMonths(parseISO(firstPeriodMonth), -1)
    }
    const first = subYears(last, YEARS_BACK)
    const items: string[] = []
    let month = last
    while (month >= first) {
      items.push(format(month, ISO_DAY))
      month = addMonths(month, -1)
    }
    return items
  }, [firstPeriodMonth, today])
}

interface MonthPickerProps {
  /** "YYYY-MM-01", or empty for none. */
  value: string
  onValueChange: (value: string) => void
  inputRef?: React.Ref<HTMLInputElement>
  disabled?: boolean
  'aria-invalid'?: boolean
}

/** One month before the first period, searchable by name ("sept 2024"). */
export function MonthPicker({ value, onValueChange, inputRef, disabled, ...props }: MonthPickerProps) {
  const items = useMonthItems()

  return (
    <Combobox
      items={items}
      itemToStringLabel={formatMonth}
      value={value || null}
      onValueChange={(next: string | null | undefined) => {
        onValueChange(next ?? '')
      }}
      inputRef={inputRef}
      disabled={disabled}
      autoHighlight
    >
      <ComboboxInput placeholder={m.treasury_search_month()} aria-invalid={props['aria-invalid']} />
      <ComboboxPopup>
        <ComboboxEmpty>{m.common_no_results()}</ComboboxEmpty>
        <ComboboxList>
          {(month: string) => (
            <ComboboxItem key={month} value={month}>
              {formatMonth(month)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  )
}
