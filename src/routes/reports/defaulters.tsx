import { renderToBuffer } from '@react-pdf/renderer'
import { createFileRoute } from '@tanstack/react-router'
import { DefaultersReportDocument } from '@/components/reports/pdf/defaulters-report'
import { preparePdfFonts, RESIDENTIAL_TIME_ZONE } from '@/components/reports/pdf/layout'
import { getCurrentUser } from '@/lib/auth/current-user'
import { db } from '@/lib/db'
import { getLogo, getSettings } from '@/lib/db/settings'
import { defaultersReport } from '@/lib/services/defaulters-report'
import { slugify } from '@/lib/utils'
import { defaultersReportSchema } from '@/lib/validations/reports'
import { defaultResidentialLabel } from '@/lib/validations/settings'
import { m } from '@/paraglide/messages'
import type { Locale } from '@/paraglide/runtime'

// Any board member can pull a report; the same gate as boardMiddleware, which
// server routes don't go through.

/** Today in the residential ("2026-12-14"): what's overdue depends on it, and the server may run in UTC. */
function residentialToday(): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: RESIDENTIAL_TIME_ZONE }).format(new Date())
}

/** "vecora-adeudos-loma-verde-coto-404-2026-12-14.pdf"; without a residential name, "vecora-adeudos-2026-12-14.pdf". */
function fileName(residentialName: string, today: string, language: Locale): string {
  const prefix = m.reports_defaulters_file_name_prefix({}, { locale: language })
  return `${[prefix, slugify(residentialName), today].filter(Boolean).join('-')}.pdf`
}

export const Route = createFileRoute('/reports/defaulters')({
  server: { handlers: { GET: ({ request }) => GET(request) } },
})

async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    return Response.json({ error: m.reports_sign_in_required() }, { status: 401 })
  }
  if (user.roles.length === 0 || user.mustSetPassword || user.mustChangePassword) {
    return Response.json({ error: m.common_no_permission() }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const input = defaultersReportSchema.safeParse({ periodIds: searchParams.getAll('period') })
  if (!input.success) {
    return Response.json(
      { error: input.error.issues[0]?.message ?? m.reports_invalid_periods() },
      { status: 400 },
    )
  }

  const today = residentialToday()
  const [report, settings] = await Promise.all([
    defaultersReport(db, { periodIds: input.data.periodIds, today }),
    getSettings(),
  ]).catch((error: unknown) => {
    console.error('defaulters_report failed', error)
    return [null, null] as const
  })
  if (!report || !settings) {
    return Response.json({ error: m.reports_generate_failed() }, { status: 500 })
  }

  const residentialName = settings.residentialName || defaultResidentialLabel(settings.defaultLanguage)
  const logo = settings.logoPath ? await getLogo(settings.logoPath) : null
  const generatedBy = user.isMainAdmin
    ? m.common_role_admin({}, { locale: settings.defaultLanguage })
    : user.name
  await preparePdfFonts()
  const pdf = await renderToBuffer(
    <DefaultersReportDocument
      report={report}
      residentialName={residentialName}
      currency={settings.currency}
      language={settings.defaultLanguage}
      logo={logo}
      generatedBy={generatedBy}
      generatedAt={new Date()}
    />,
  )

  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName(settings.residentialName, today, settings.defaultLanguage)}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
