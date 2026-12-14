import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { COLOR, formatLongDay } from '@/components/reports/common'
import {
  defaulterMonths,
  formatOwed,
  owedMonthCount,
  reportedPeriods,
  rowTint,
  SEVERE_MONTHS,
  WARNING_MONTHS,
} from '@/components/reports/defaulters'
import type { CurrencyCode } from '@/lib/enums'
import type { DefaultersReport } from '@/lib/services/defaulters-report'
import { intlLocale } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import type { Locale } from '@/paraglide/runtime'
import { layoutStyles, PageFooter, PageHeader } from './layout'

// Rendered on the server by /reports/defaulters. Only react-pdf primitives
// here: no DOM, no Tailwind. The image (../image/defaulters-report.tsx) has
// the same contents: change one, change the other.

const COLUMN = {
  house: 56,
  count: 44,
  amount: 104,
}

const styles = StyleSheet.create({
  section: { marginBottom: 18 },
  sectionHint: { fontSize: 8, color: COLOR.muted, marginBottom: 6 },
  summary: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  summaryBox: {
    flex: 1,
    padding: 8,
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 4,
    backgroundColor: COLOR.panel,
  },
  summaryLabel: { fontSize: 8, color: COLOR.muted, marginBottom: 3 },
  summaryValue: { fontSize: 12, fontWeight: 600 },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLOR.text,
    paddingBottom: 3,
    paddingHorizontal: 4,
    fontWeight: 600,
    fontSize: 8,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: COLOR.border,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  totalRow: { flexDirection: 'row', paddingTop: 4, paddingHorizontal: 4, fontWeight: 600 },
  cell: { paddingRight: 6 },
  empty: { color: COLOR.muted, paddingVertical: 4 },
  note: { fontSize: 7.5, color: COLOR.muted, marginTop: 4 },
})

interface DefaultersReportDocumentProps {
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

export function DefaultersReportDocument({
  report,
  residentialName,
  currency,
  language,
  logo,
  generatedBy,
  generatedAt,
}: DefaultersReportDocumentProps) {
  const locale = { locale: language }
  const today = formatLongDay(report.today, language)
  const periodNames = reportedPeriods(report, language)
  const owedMonths = owedMonthCount(report)

  return (
    <Document
      title={m.reports_defaulters_document_title({ date: today }, locale)}
      author={residentialName}
      creator="Vecora"
      producer="Vecora"
      language={intlLocale(language)}
    >
      <Page size="A4" style={layoutStyles.page}>
        <PageHeader
          residentialName={residentialName}
          logo={logo}
          subtitle={m.reports_defaulters_title({}, locale)}
          aside={today}
        />

        <View style={styles.section}>
          <View style={styles.summary}>
            <SummaryBox
              label={m.reports_defaulters_houses_label({}, locale)}
              value={m.reports_defaulters_houses_value(
                { defaulters: report.defaulters.length, houses: report.houses },
                locale,
              )}
            />
            <SummaryBox label={m.reports_defaulters_months_label({}, locale)} value={String(owedMonths)} />
          </View>
          {/* Every period is the default and goes without saying; a narrowed choice is named. */}
          {!report.allPeriods && (
            <Text style={styles.sectionHint}>
              {m.reports_defaulters_periods({ periods: periodNames }, locale)}
            </Text>
          )}
        </View>

        {report.months === 0 && report.defaulters.length === 0 && (
          <Text style={styles.empty}>{m.reports_defaulters_nothing_due({}, locale)}</Text>
        )}
        {report.months > 0 && report.defaulters.length === 0 && (
          <Text style={styles.empty}>{m.reports_pdf_all_up_to_date({}, locale)}</Text>
        )}

        {report.defaulters.length > 0 && (
          <View style={styles.section}>
            {/* Repeated on every page the table spans. */}
            <View style={styles.tableHeader} fixed>
              <Text style={[styles.cell, { width: COLUMN.house }]}>{m.common_field_house({}, locale)}</Text>
              <Text style={[styles.cell, { flex: 1 }]}>{m.reports_defaulters_column_months({}, locale)}</Text>
              <Text style={[styles.cell, { width: COLUMN.count, textAlign: 'right' }]}>
                {m.reports_defaulters_column_count({}, locale)}
              </Text>
              <Text style={[styles.cell, { width: COLUMN.amount, textAlign: 'right' }]}>
                {m.reports_defaulters_column_amount({}, locale)}
              </Text>
            </View>

            {report.defaulters.map((house) => {
              const tint = rowTint(house.monthCount)
              return (
                // Rows never split across pages.
                <View
                  key={house.house}
                  style={[styles.row, tint ? { backgroundColor: tint } : {}]}
                  wrap={false}
                >
                  <Text style={[styles.cell, { width: COLUMN.house }]}>{house.house}</Text>
                  <Text style={[styles.cell, { flex: 1 }]}>{defaulterMonths(house, language)}</Text>
                  <Text style={[styles.cell, { width: COLUMN.count, textAlign: 'right' }]}>
                    {String(house.monthCount)}
                  </Text>
                  <Text style={[styles.cell, { width: COLUMN.amount, textAlign: 'right' }]}>
                    {formatOwed(house.owed, currency, language)}
                  </Text>
                </View>
              )
            })}

            <View style={styles.totalRow} wrap={false}>
              <Text style={[styles.cell, { flex: 1 }]}>{m.common_field_total({}, locale)}</Text>
              <Text style={[styles.cell, { width: COLUMN.count, textAlign: 'right' }]}>
                {String(owedMonths)}
              </Text>
              <Text style={[styles.cell, { width: COLUMN.amount, textAlign: 'right' }]}>
                {formatOwed(report.totals, currency, language)}
              </Text>
            </View>

            <Text style={styles.note}>
              {m.reports_defaulters_tint_note({ warning: WARNING_MONTHS, severe: SEVERE_MONTHS }, locale)}
            </Text>
          </View>
        )}

        <PageFooter generatedBy={generatedBy} generatedAt={generatedAt} language={language} />
      </Page>
    </Document>
  )
}

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryBox}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  )
}
