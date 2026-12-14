import { z } from 'zod'
import { m } from '@/paraglide/messages'

/** Days the PDF report covers, both inclusive. Read from the URL by the route handler. */
export const reportRangeSchema = z
  .object({
    from: z.iso.date({ error: () => m.common_invalid_date() }),
    to: z.iso.date({ error: () => m.common_invalid_date() }),
  })
  .refine((data) => data.from <= data.to, {
    path: ['to'],
    error: () => m.reports_range_end_before_start(),
  })

export type ReportRange = z.infer<typeof reportRangeSchema>

/**
 * The defaulters report's URL: the periods (?period=, repeated; none is every
 * period) and the file (?format=png for the image; the PDF otherwise).
 */
// No period and no previous debts in the URL: everything. Otherwise just what's
// in it: `previous=1` alone is only the previous debts.
export const defaultersReportSchema = z.object({
  periodIds: z.array(z.uuid({ error: () => m.reports_invalid_periods() })),
  previousDebts: z.boolean(),
  format: z.enum(['pdf', 'png'], { error: () => m.reports_invalid_format() }).default('pdf'),
})
