import interItalicUrl from '@fontsource/inter/files/inter-latin-400-italic.woff?inline'
import interRegularUrl from '@fontsource/inter/files/inter-latin-400-normal.woff?inline'
import interSemiBoldItalicUrl from '@fontsource/inter/files/inter-latin-600-italic.woff?inline'
import interSemiBoldUrl from '@fontsource/inter/files/inter-latin-600-normal.woff?inline'
import { Font, Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import { addMonths, format, parseISO } from 'date-fns'
import { capitalize, dateLocale, formatMonth, ISO_DAY, intlLocale } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import type { Locale } from '@/paraglide/runtime'

// What every PDF shares: fonts, colors, page margins, the header and footer
// repeated on each page, and how houses and months read. Only react-pdf
// primitives here: no DOM, no Tailwind.

/** The server may run in UTC; documents are read, and dated, in the residential's time. */
export const RESIDENTIAL_TIME_ZONE = 'America/Mexico_City'

// Inter, like the app. The app's variable woff2 would render every weight as
// regular here, so this uses the static woff files, bundled as data URLs;
// react-pdf embeds just the glyphs the document uses.
const FONT_FAMILY = 'Inter'
const FONT_FACES = [
  { src: interRegularUrl, fontWeight: 400, fontStyle: 'normal' },
  { src: interItalicUrl, fontWeight: 400, fontStyle: 'italic' },
  { src: interSemiBoldUrl, fontWeight: 600, fontStyle: 'normal' },
  { src: interSemiBoldItalicUrl, fontWeight: 600, fontStyle: 'italic' },
] as const

Font.register({ family: FONT_FAMILY, fonts: [...FONT_FACES] })

// The built-in hyphenation is English ("mantenimien-to"); wrap whole words.
Font.registerHyphenationCallback((word) => [word])

/** The part of a fontkit font the fix below touches. */
interface GlyphCache {
  getGlyph: (id: number, codePoints?: number[]) => { codePoints: number[] }
}

/**
 * fontkit keeps each glyph with the characters it was first asked for. Embedding a
 * composite glyph (":" or "…" are built from ".", "á" from "a") asks for its parts with
 * none, and react-pdf keeps one font per face for the life of the server: once a PDF
 * embedded a semibold ":" before any semibold ".", every later one mapped "." to no
 * character, and the letter before it went missing ("1. Registro" printed ". Registro").
 * A glyph asked for with its characters gets them back.
 */
function keepGlyphCharacters(font: GlyphCache) {
  const getGlyph = font.getGlyph.bind(font)
  font.getGlyph = (id, codePoints = []) => {
    const glyph = getGlyph(id, codePoints)
    if (glyph.codePoints.length === 0 && codePoints.length > 0) {
      glyph.codePoints = codePoints
    }
    return glyph
  }
}

let fontsReady: Promise<void> | null = null

/** Loads the fonts, with the fix above, before the first PDF. Await it before rendering one. */
export function preparePdfFonts(): Promise<void> {
  if (fontsReady === null) {
    fontsReady = Promise.all(
      FONT_FACES.map(async (face) => {
        const descriptor = { fontFamily: FONT_FAMILY, fontWeight: face.fontWeight, fontStyle: face.fontStyle }
        await Font.load(descriptor)
        const font = Font.getFont(descriptor).data as unknown as GlyphCache | null
        if (font) {
          keepGlyphCharacters(font)
        }
      }),
    ).then(
      () => undefined,
      (error: unknown) => {
        // Tried again with the next PDF instead of failing every one after it.
        fontsReady = null
        throw error
      },
    )
  }
  return fontsReady
}

/** The part of a fontkit font measureText uses. */
interface TextMeasure {
  unitsPerEm: number
  layout: (text: string) => { advanceWidth: number }
}

/** How wide a line of text prints in Inter, in points. The fonts must be ready (preparePdfFonts). */
export function measureText(text: string, fontWeight: 400 | 600, fontSize: number): number {
  const descriptor = { fontFamily: FONT_FAMILY, fontWeight, fontStyle: 'normal' as const }
  const font = Font.getFont(descriptor).data as unknown as TextMeasure | null
  if (!font) {
    return 0
  }
  return (font.layout(text).advanceWidth / font.unitsPerEm) * fontSize
}

export const COLOR = {
  text: '#111827',
  muted: '#6b7280',
  border: '#e5e7eb',
  panel: '#f9fafb',
  income: '#15803d',
  expense: '#b91c1c',
  /** A balance below zero, like the app's balance. */
  destructive: '#b91c1c',
}

export const layoutStyles = StyleSheet.create({
  page: {
    paddingTop: 84,
    paddingBottom: 56,
    paddingHorizontal: 40,
    fontFamily: 'Inter',
    fontSize: 9,
    color: COLOR.text,
  },
  header: {
    position: 'absolute',
    top: 32,
    left: 40,
    right: 40,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLOR.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Fixed height, width from the image's own proportions (capped for wide
  // wordmarks), so the name sits right next to it whatever the shape.
  logo: { height: 32, maxWidth: 120, objectFit: 'contain', objectPosition: 'left' },
  residential: { fontSize: 13, fontWeight: 600 },
  headerSubtitle: { fontSize: 9, color: COLOR.muted, marginTop: 2 },
  headerAside: { fontSize: 10, fontWeight: 600, textAlign: 'right' },
  footer: {
    position: 'absolute',
    bottom: 28,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: COLOR.muted,
  },
})

/**
 * "2 de Octubre de 2026 a las 3:15 p.m.", months capitalized like the rest of
 * the app. Intl puts a narrow no-break space (U+202F) before "p.m.", which the
 * PDF font has no glyph for, so every space becomes a plain one.
 */
function formatGeneratedAt(date: Date, language: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(language), {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: RESIDENTIAL_TIME_ZONE,
  })
    .formatToParts(date)
    .map((part) => (part.type === 'month' ? capitalize(part.value) : part.value))
    .join('')
    .replace(/\s/g, ' ')
}

/** House numbers in reading order: "B3" before "B10". */
export function byHouse(a: string, b: string): number {
  return a.localeCompare(b, 'es', { numeric: true })
}

/**
 * Sorted fee months as runs: "Enero – Julio 2026, Septiembre 2026" instead of
 * nine month names in a row.
 */
export function monthRuns(months: string[], language: Locale): string {
  const runs: { first: string; last: string }[] = []
  for (const month of months) {
    const run = runs.at(-1)
    if (run && format(addMonths(parseISO(run.last), 1), ISO_DAY) === month) {
      run.last = month
    } else {
      runs.push({ first: month, last: month })
    }
  }

  return runs
    .map(({ first, last }) => {
      if (first === last) return formatMonth(first, language)
      const firstLabel =
        first.slice(0, 4) === last.slice(0, 4)
          ? format(parseISO(first), 'MMMM', { locale: dateLocale(language) })
          : formatMonth(first, language)
      return `${firstLabel} – ${formatMonth(last, language)}`
    })
    .join(', ')
}

interface PageHeaderProps {
  residentialName: string
  /** PNG bytes; without it the header shows only the name. */
  logo: Buffer | null
  /** Under the name: what the document is. */
  subtitle: string
  /** On the right: the date or range it covers. */
  aside: string
}

/** Logo, name and what the document is, repeated at the top of every page. */
export function PageHeader({ residentialName, logo, subtitle, aside }: PageHeaderProps) {
  return (
    <View style={layoutStyles.header} fixed>
      <View style={layoutStyles.brand}>
        {logo && <Image style={layoutStyles.logo} src={{ data: logo, format: 'png' }} />}
        <View>
          <Text style={layoutStyles.residential}>{residentialName}</Text>
          <Text style={layoutStyles.headerSubtitle}>{subtitle}</Text>
        </View>
      </View>
      <Text style={layoutStyles.headerAside}>{aside}</Text>
    </View>
  )
}

interface PageFooterProps {
  generatedBy: string
  generatedAt: Date
  language: Locale
}

/** Who generated it and when, and the page number, repeated at the bottom of every page. */
export function PageFooter({ generatedBy, generatedAt, language }: PageFooterProps) {
  const locale = { locale: language }

  return (
    <View style={layoutStyles.footer} fixed>
      <Text>
        {m.reports_pdf_generated(
          { date: formatGeneratedAt(generatedAt, language), name: generatedBy },
          locale,
        )}
      </Text>
      <Text
        render={({ pageNumber, totalPages }) =>
          m.reports_pdf_page({ page: pageNumber, total: totalPages }, locale)
        }
      />
    </View>
  )
}
