import { IconDownload, IconReportMoney } from '@tabler/icons-react'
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
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toastManager } from '@/components/ui/toast'
import { useToday } from '@/hooks/use-today'
import { ISO_DAY } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import { periodsQueryOptions } from '@/tanstack-queries/presidency'
import { downloadReport } from './download'
import { NoReportDatesPicker } from './financial-report-cards'

/** No period in the URL: every period that has started, which the PDF then says. */
function downloadDefaultersReport({ periodIds, allPeriods }: { periodIds: string[]; allPeriods: boolean }) {
  const params = new URLSearchParams()
  if (!allPeriods) {
    for (const id of periodIds) {
      params.append('period', id)
    }
  }
  const query = params.size > 0 ? `?${params}` : ''
  return downloadReport(`/reports/defaulters${query}`, 'application/pdf')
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

  // Null until the treasurer changes it: every period.
  const [picked, setPicked] = useState<string[] | null>(null)
  let selected = started.map((period) => period.id)
  if (picked !== null) {
    selected = picked
  }
  const allPeriods = loadFailed || started.every((period) => selected.includes(period.id))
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
    if (started.every((period) => ids.includes(period.id))) return m.reports_defaulters_all_periods_label()
    return started
      .filter((period) => ids.includes(period.id))
      .reverse()
      .map((period) => period.name)
      .join(', ')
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

          <Button
            loading={mutation.isPending}
            disabled={mutation.isPending || !canDownload}
            onClick={() => {
              mutation.mutate({ periodIds: selected, allPeriods })
            }}
          >
            <IconDownload />
            {m.reports_download_pdf()}
          </Button>
        </CardPanel>
      </Card>
    </CardFrame>
  )
}
