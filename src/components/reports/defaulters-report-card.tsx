import {
  IconChevronDown,
  IconDownload,
  IconFileTypePdf,
  IconPhoto,
  IconReportMoney,
} from '@tabler/icons-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardFrame,
  CardFrameAction,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
  CardPanel,
} from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toastManager } from '@/components/ui/toast'
import { useToday } from '@/hooks/use-today'
import { ISO_DAY } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import { periodsQueryOptions } from '@/tanstack-queries/presidency'
import { previousDebtsQueryOptions } from '@/tanstack-queries/treasury'
import { downloadReport } from './download'
import { NoReportDatesPicker } from './financial-report-cards'

type ReportFormat = 'pdf' | 'png'

const CONTENT_TYPE: Record<ReportFormat, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
}

/** The picker's choice for the previous debts, next to the periods' ids. */
const PREVIOUS_DEBTS = 'previous-debts'

interface DownloadInput {
  /** Period ids, and PREVIOUS_DEBTS when picked. */
  picked: string[]
  allPeriods: boolean
  format: ReportFormat
}

/**
 * Nothing in the URL: every period that has started, and the previous debts.
 * No format: the PDF.
 */
function downloadDefaultersReport(input: DownloadInput) {
  const params = new URLSearchParams()
  if (!input.allPeriods) {
    for (const id of input.picked) {
      if (id === PREVIOUS_DEBTS) {
        params.set('previous', '1')
      } else {
        params.append('period', id)
      }
    }
  }
  if (input.format === 'png') {
    params.set('format', 'png')
  }
  const query = params.size > 0 ? `?${params}` : ''
  return downloadReport(`/reports/defaulters${query}`, CONTENT_TYPE[input.format])
}

/**
 * Houses with overdue fees, the months and what they owe, over the periods
 * picked: every period that has started, unless narrowed down.
 */
export function DefaultersReportCard() {
  const today = useToday()
  const pickerId = useId()
  const { data: periods, isError } = useQuery(periodsQueryOptions)
  // No list to narrow down: every period, which the route answers for anyway.
  const loadFailed = periods === undefined && isError

  // Newest first, like the query. A period that hasn't started owes nothing yet.
  const started = useMemo(() => {
    const todayDay = format(today, ISO_DAY)
    return (periods ?? []).filter((period) => period.startsOn <= todayDay)
  }, [periods, today])
  const hasNoPeriods = periods !== undefined && started.length === 0

  // Offered while some house still owes some of it.
  const { data: previousDebts } = useQuery(previousDebtsQueryOptions)
  const hasPreviousDebts = (previousDebts ?? []).some((debt) => debt.remaining > 0)

  // Every choice in the picker: the previous debts (oldest) first, then the periods.
  const options = useMemo(() => {
    const ids = started.map((period) => period.id)
    if (hasPreviousDebts) {
      return [PREVIOUS_DEBTS, ...ids]
    }
    return ids
  }, [started, hasPreviousDebts])

  // Null until the treasurer changes it: everything.
  const [picked, setPicked] = useState<string[] | null>(null)
  let selected = options
  if (picked !== null) {
    selected = picked
  }
  const allPeriods = loadFailed || options.every((id) => selected.includes(id))
  const canDownload = loadFailed || (periods !== undefined && !hasNoPeriods && selected.length > 0)

  const mutation = useMutation({
    mutationFn: downloadDefaultersReport,
    onSuccess: () => {
      toastManager.add({ type: 'success', title: m.reports_downloaded() })
    },
    onError: (error) => {
      toastManager.add({ type: 'error', title: m.common_error(), description: error.message })
    },
  })

  /** "Todos los periodos", or the ones picked from oldest to newest. */
  function selectedLabel(ids: string[]): string {
    if (loadFailed) return m.reports_defaulters_all_periods_label()
    // Nothing to pick from yet: not an empty choice.
    if (periods === undefined) return m.common_loading()
    if (ids.length === 0) return m.reports_defaulters_pick_period()
    if (options.every((id) => ids.includes(id))) return m.reports_defaulters_all_periods_label()
    const names = started
      .filter((period) => ids.includes(period.id))
      .reverse()
      .map((period) => period.name)
    if (ids.includes(PREVIOUS_DEBTS)) {
      names.unshift(m.reports_defaulters_previous_debts())
    }
    return names.join(', ')
  }

  return (
    <CardFrame className="w-full">
      <CardFrameHeader>
        <CardFrameTitle>{m.reports_defaulters_title()}</CardFrameTitle>
        <CardFrameDescription>{m.reports_defaulters_description()}</CardFrameDescription>
        <CardFrameAction>
          <IconReportMoney className="text-muted-foreground" />
        </CardFrameAction>
      </CardFrameHeader>
      <Card className="@container">
        <CardPanel className="flex flex-col gap-3 @md:flex-row @md:items-end">
          <Field className="min-w-0 @md:flex-1">
            <FieldLabel
              id={`${pickerId}-label`}
              // The Select registers itself with the field; the stand-in doesn't, so point at it here.
              {...(hasNoPeriods ? { htmlFor: pickerId } : {})}
            >
              {m.reports_defaulters_periods_label()}
            </FieldLabel>
            {hasNoPeriods ? (
              <NoReportDatesPicker id={pickerId} />
            ) : (
              <Select
                multiple
                value={selected}
                disabled={periods === undefined}
                onValueChange={(value: string[]) => {
                  setPicked(value)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={m.common_loading()}>
                    {(value: string[]) => selectedLabel(value)}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  {hasPreviousDebts && (
                    <SelectItem value={PREVIOUS_DEBTS}>{m.reports_defaulters_previous_debts()}</SelectItem>
                  )}
                  {started.map((period) => (
                    <SelectItem key={period.id} value={period.id}>
                      {period.name}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            )}
            {periods !== undefined && !hasNoPeriods && selected.length === 0 && (
              <FieldDescription>{m.reports_defaulters_pick_period_hint()}</FieldDescription>
            )}
          </Field>

          <Menu>
            <MenuTrigger
              render={<Button loading={mutation.isPending} disabled={mutation.isPending || !canDownload} />}
            >
              <IconDownload />
              {m.reports_download()}
              <IconChevronDown />
            </MenuTrigger>
            <MenuPopup align="end">
              <MenuItem
                onClick={() => {
                  mutation.mutate({ picked: selected, allPeriods, format: 'pdf' })
                }}
              >
                <IconFileTypePdf />
                {m.reports_format_pdf()}
              </MenuItem>
              <MenuItem
                onClick={() => {
                  mutation.mutate({ picked: selected, allPeriods, format: 'png' })
                }}
              >
                <IconPhoto />
                {m.reports_format_image()}
              </MenuItem>
            </MenuPopup>
          </Menu>
        </CardPanel>
      </Card>
    </CardFrame>
  )
}
