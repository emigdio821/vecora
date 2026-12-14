import interRegularUrl from '@fontsource/inter/files/inter-latin-400-normal.woff?inline'
import interSemiBoldUrl from '@fontsource/inter/files/inter-latin-600-normal.woff?inline'
import { Resvg } from '@resvg/resvg-js'
import satori from 'satori'
import { COLOR, formatGeneratedAt, formatLongDay } from '@/components/reports/common'
import {
  defaulterMonths,
  formatOwed,
  owedMonthCount,
  reportedPeriods,
  rowTint,
  SEVERE_MONTHS,
  WARNING_MONTHS,
} from '@/components/reports/defaulters'
import { dataUrlBytes } from '@/lib/data-url'
import type { CurrencyCode } from '@/lib/enums'
import type { DefaultersReport } from '@/lib/services/defaulters-report'
import { m } from '@/paraglide/messages'
import type { Locale } from '@/paraglide/runtime'

// The defaulters report as a PNG, for sharing in a chat where a PDF is one tap
// too many. Rendered on the server by /reports/defaulters?format=png: satori
// lays the JSX out as SVG (flexbox only: every element with several children
// is display: flex) and resvg rasterizes it, like /api/og. The PDF
// (../pdf/defaulters-report.tsx) has the same contents: change one, change the other.

// satori can't read woff2, so these are fontsource's static woff files.
const interRegular = dataUrlBytes(interRegularUrl)
const interSemiBold = dataUrlBytes(interSemiBoldUrl)

/** Wide enough for a phone screen to show the table without zooming; the height follows the rows. */
const WIDTH = 1080
/** Rasterized at twice the layout size, so the text stays sharp when zoomed in. */
const SCALE = 2
const PADDING = 56

const COLUMN = {
  house: 110,
  count: 120,
  amount: 210,
}

interface DefaultersReportImageProps {
  report: DefaultersReport
  residentialName: string
  /** The HOA's current one; amounts in any other carry their code. */
  currency: CurrencyCode
  /** The HOA's default language, whoever downloads the report. */
  language: Locale
  /** PNG bytes; without it the header shows only the name. */
  logo: Buffer | null
  generatedBy: string
  generatedAt: Date
}

export async function renderDefaultersReportImage(
  props: DefaultersReportImageProps,
): Promise<Uint8Array<ArrayBuffer>> {
  const svg = await satori(<DefaultersReportImage {...props} />, {
    width: WIDTH,
    fonts: [
      { name: 'Inter', data: interRegular, weight: 400, style: 'normal' },
      { name: 'Inter', data: interSemiBold, weight: 600, style: 'normal' },
    ],
  })
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH * SCALE } }).render().asPng()
  return new Uint8Array(png)
}

function DefaultersReportImage({
  report,
  residentialName,
  currency,
  language,
  logo,
  generatedBy,
  generatedAt,
}: DefaultersReportImageProps) {
  const locale = { locale: language }
  const periodNames = reportedPeriods(report, language)
  const owedMonths = owedMonthCount(report)

  return (
    <div
      // No width: satori sizes the root to the canvas, padding included. A
      // width of 100% would add the padding on top and clip the right edge.
      style={{
        display: 'flex',
        flexDirection: 'column',
        padding: PADDING,
        backgroundColor: '#ffffff',
        fontFamily: 'Inter',
        fontSize: 18,
        color: COLOR.text,
      }}
    >
      {/* Header: logo, name and what it is; the date on the right. */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          paddingBottom: 18,
          marginBottom: 28,
          borderBottom: `2px solid ${COLOR.border}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {logo && (
            // Fixed height, width from the logo's own proportions, like the PDF's header.
            <img
              alt=""
              src={`data:image/png;base64,${logo.toString('base64')}`}
              style={{ height: 64, maxWidth: 240, objectFit: 'contain' }}
            />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 28, fontWeight: 600 }}>{residentialName}</span>
            <span style={{ fontSize: 18, color: COLOR.muted }}>{m.reports_defaulters_title({}, locale)}</span>
          </div>
        </div>
        <span style={{ fontSize: 20, fontWeight: 600 }}>{formatLongDay(report.today, language)}</span>
      </div>

      <div style={{ display: 'flex', gap: 16 }}>
        <SummaryBox
          label={m.reports_defaulters_houses_label({}, locale)}
          value={m.reports_defaulters_houses_value(
            { defaulters: report.defaulters.length, houses: report.houses },
            locale,
          )}
        />
        <SummaryBox label={m.reports_defaulters_months_label({}, locale)} value={String(owedMonths)} />
      </div>
      {/* Every period is the default and goes without saying; a narrowed choice is named. */}
      {!report.allPeriods && (
        <span style={{ marginTop: 12, fontSize: 16, color: COLOR.muted }}>
          {m.reports_defaulters_periods({ periods: periodNames }, locale)}
        </span>
      )}

      {report.months === 0 && report.defaulters.length === 0 && (
        <span style={{ marginTop: 28, color: COLOR.muted }}>
          {m.reports_defaulters_nothing_due({}, locale)}
        </span>
      )}
      {report.months > 0 && report.defaulters.length === 0 && (
        <span style={{ marginTop: 28, color: COLOR.muted }}>{m.reports_pdf_all_up_to_date({}, locale)}</span>
      )}

      {report.defaulters.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 32 }}>
          <div
            style={{
              display: 'flex',
              padding: '0 10px 8px',
              borderBottom: `2px solid ${COLOR.text}`,
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            <Cell width={COLUMN.house}>{m.common_field_house({}, locale)}</Cell>
            <Cell>{m.reports_defaulters_column_months({}, locale)}</Cell>
            <Cell width={COLUMN.count} right>
              {m.reports_defaulters_column_count({}, locale)}
            </Cell>
            <Cell width={COLUMN.amount} right>
              {m.reports_defaulters_column_amount({}, locale)}
            </Cell>
          </div>

          {report.defaulters.map((house) => (
            <div
              key={house.house}
              style={{
                display: 'flex',
                padding: '12px 10px',
                borderBottom: `1px solid ${COLOR.border}`,
                backgroundColor: rowTint(house.monthCount) ?? '#ffffff',
              }}
            >
              <Cell width={COLUMN.house}>{house.house}</Cell>
              <Cell>{defaulterMonths(house, language)}</Cell>
              <Cell width={COLUMN.count} right>
                {String(house.monthCount)}
              </Cell>
              <Cell width={COLUMN.amount} right>
                {formatOwed(house.owed, currency, language)}
              </Cell>
            </div>
          ))}

          <div style={{ display: 'flex', padding: '12px 10px 0', fontWeight: 600 }}>
            <Cell>{m.common_field_total({}, locale)}</Cell>
            <Cell width={COLUMN.count} right>
              {String(owedMonths)}
            </Cell>
            <Cell width={COLUMN.amount} right>
              {formatOwed(report.totals, currency, language)}
            </Cell>
          </div>

          <span style={{ marginTop: 16, fontSize: 15, color: COLOR.muted }}>
            {m.reports_defaulters_tint_note({ warning: WARNING_MONTHS, severe: SEVERE_MONTHS }, locale)}
          </span>
        </div>
      )}

      <span style={{ marginTop: 40, fontSize: 15, color: COLOR.muted }}>
        {m.reports_pdf_generated(
          { date: formatGeneratedAt(generatedAt, language), name: generatedBy },
          locale,
        )}
      </span>
    </div>
  )
}

/** A table cell: fixed width, or the rest of the row without one. */
function Cell({ width, right, children }: { width?: number; right?: boolean; children: string }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: right ? 'flex-end' : 'flex-start',
        textAlign: right ? 'right' : 'left',
        paddingRight: 12,
        ...(width ? { width } : { flex: 1 }),
      }}
    >
      {children}
    </div>
  )
}

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: 18,
        border: `1px solid ${COLOR.border}`,
        borderRadius: 10,
        backgroundColor: COLOR.panel,
      }}
    >
      <span style={{ fontSize: 16, color: COLOR.muted }}>{label}</span>
      <span style={{ fontSize: 26, fontWeight: 600 }}>{value}</span>
    </div>
  )
}
