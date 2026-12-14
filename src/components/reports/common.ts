import { addMonths, format, parseISO } from 'date-fns'
import { capitalize, dateLocale, formatMonth, ISO_DAY, intlLocale } from '@/lib/utils'
import type { Locale } from '@/paraglide/runtime'

// What the PDFs and the images share, so both read alike: colors, the
// residential's time, and how houses, months and dates are written.

/** The server may run in UTC; reports are read, and dated, in the residential's time. */
export const RESIDENTIAL_TIME_ZONE = 'America/Mexico_City'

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

/**
 * "2 de Octubre de 2026 a las 3:15 p.m.", months capitalized like the rest of
 * the app. Intl puts a narrow no-break space (U+202F) before "p.m.", which the
 * PDF font has no glyph for, so every space becomes a plain one.
 */
export function formatGeneratedAt(date: Date, language: Locale): string {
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

const LONG_DAY_PATTERNS: Record<Locale, string> = {
  es: "d 'de' MMMM 'de' yyyy",
  en: 'MMMM d, yyyy',
}

/**
 * "14 de Diciembre de 2026" from a "YYYY-MM-DD" date: the month spelled out,
 * like the monthly report's "Noviembre 2026" and the footer's date.
 */
export function formatLongDay(day: string, language: Locale): string {
  return format(parseISO(day), LONG_DAY_PATTERNS[language], { locale: dateLocale(language) })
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
