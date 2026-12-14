import type { Badge } from '@/components/ui/badge'
import { CURRENCIES } from '@/lib/enums'
import {
  formatCurrency,
  formatDate,
  formatDay,
  formatMonth,
  getRoleLabel,
  intlLocale,
  MONEY_FORMAT,
} from '@/lib/utils'
import { CURRENCY_LABEL, defaultResidentialLabel, LANGUAGE_LABEL } from '@/lib/validations/settings'
import { m } from '@/paraglide/messages'
import type { LogEntryQueryData } from '@/tanstack-queries/logs'

/*
 * Turns raw audit rows (table names, column names, enum values, jsonb) into
 * the Spanish the admin reads in the activity log table and drawer.
 */

export type RowData = Record<string, unknown>

/** Same order as the sidebar so the filter feels familiar. */
export const SECTION_LABEL: Record<string, string> = {
  get transactions() {
    return m.common_section_transactions()
  },
  get previous_debts() {
    return m.logs_section_previous_debts()
  },
  get transaction_categories() {
    return m.logs_section_transaction_categories()
  },
  get periods() {
    return m.common_section_periods()
  },
  get amenity_reservations() {
    return m.common_section_reservations()
  },
  get amenities() {
    return m.common_section_amenities()
  },
  get maintenance_requests() {
    return m.common_section_maintenance()
  },
  get security_requests() {
    return m.common_section_security()
  },
  // Only the board signs in, so the accounts are its members; their roles live on them.
  get users() {
    return m.common_section_hoa_board()
  },
  get properties() {
    return m.common_section_houses()
  },
  get residents() {
    return m.common_section_residents()
  },
  get property_residents() {
    return m.logs_section_property_residents()
  },
  get vehicles() {
    return m.logs_section_vehicles()
  },
  get document_templates() {
    return m.logs_section_document_templates()
  },
  get settings() {
    return m.common_section_settings()
  },
}

export const SECTIONS = Object.keys(SECTION_LABEL)

export function sectionLabel(tableName: string) {
  return SECTION_LABEL[tableName] ?? tableName
}

/** Derived from the operation and, for updates, from what changed. */
export type LogAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'restored'
  | 'paid'
  | 'rejected'
  | 'reopened'
  | 'cancelled'

export const ACTIONS: LogAction[] = [
  'created',
  'updated',
  'deleted',
  'restored',
  'paid',
  'rejected',
  'reopened',
  'cancelled',
]

export const ACTION_LABEL: Record<LogAction, string> = {
  get created() {
    return m.logs_action_created()
  },
  get updated() {
    return m.logs_action_updated()
  },
  get deleted() {
    return m.logs_action_deleted()
  },
  get restored() {
    return m.logs_action_restored()
  },
  get paid() {
    return m.logs_action_paid()
  },
  get rejected() {
    return m.logs_action_rejected()
  },
  get reopened() {
    return m.logs_action_reopened()
  },
  get cancelled() {
    return m.logs_action_cancelled()
  },
}

export const ACTION_BADGE_VARIANT: Record<LogAction, React.ComponentProps<typeof Badge>['variant']> = {
  created: 'success',
  updated: 'info',
  deleted: 'error',
  restored: 'secondary',
  paid: 'success',
  rejected: 'warning',
  reopened: 'secondary',
  cancelled: 'warning',
}

export function entryAction(entry: LogEntryQueryData): LogAction {
  if (entry.operation === 'insert') return 'created'
  if (entry.operation === 'delete') return 'deleted'

  const changed = entry.changedFields ?? []
  const after = entry.newData ?? {}

  // Houses, residents and transactions are soft-deleted: an update to deleted_at.
  if (changed.includes('deleted_at')) return after.deleted_at ? 'deleted' : 'restored'
  // Request status changes only through the treasurer's actions; back to pending is a reopen.
  if (changed.includes('status')) {
    if (after.status === 'paid') return 'paid'
    if (after.status === 'rejected') return 'rejected'
    if (after.status === 'pending') return 'reopened'
  }
  // Paid bookings are cancelled, not deleted, by the treasurer.
  if (changed.includes('cancelled_at')) return 'cancelled'
  return 'updated'
}

/** Who made the change; "Sistema" when nobody did (the app's own jobs, migrations, seeds). */
export function actorName(entry: LogEntryQueryData) {
  return entry.actor?.name || m.common_system()
}

/** The row's own data: what it looked like after the change, or before if it was deleted. */
export function entryRow(entry: LogEntryQueryData): RowData {
  return entry.newData ?? entry.oldData ?? {}
}

function refName(entry: LogEntryQueryData, id: unknown) {
  return typeof id === 'string' ? entry.refs[id] : undefined
}

/** The admin plugin keeps a member's roles as one comma-separated column. */
function rolesText(value: unknown): string {
  return asText(value)
    .split(',')
    .filter(Boolean)
    .map((role) => getRoleLabel(role))
    .join(', ')
}

/** jsonb values are `unknown`; only scalars have a sensible text form. */
function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/**
 * The log mixes rows from any point in time, so amounts always carry their
 * code. Amenity fees have no currency of their own: just the number.
 */
function formatAmount(row: RowData, value: unknown): string {
  const currency = CURRENCIES.find((c) => c === row.currency)
  const text = asText(value)
  return currency
    ? `${formatCurrency(text, currency)} ${currency}`
    : new Intl.NumberFormat(intlLocale(), MONEY_FORMAT).format(Number(text))
}

/**
 * Settings is a single row, so its label (the residential's name) says nothing about what
 * happened. Each change is spelled out instead, in plain words for whoever reads the log.
 */
function settingsSummary(entry: LogEntryQueryData): string {
  const before = entry.oldData ?? {}
  const after = entry.newData ?? {}
  const changedFields = entry.changedFields ?? []

  const changes: string[] = []

  if (changedFields.includes('residential_name')) {
    const name = asText(after.residential_name)
    if (name) {
      changes.push(m.logs_summary_residential_name_changed({ name }))
    } else {
      // Emptying the name brings back the app's generic one.
      changes.push(m.logs_summary_residential_name_reset())
    }
  }

  if (changedFields.includes('logo_path')) {
    if (!after.logo_path) {
      changes.push(m.logs_summary_logo_removed())
    } else if (!before.logo_path) {
      changes.push(m.logs_summary_logo_added())
    } else {
      changes.push(m.logs_summary_logo_updated())
    }
  }

  if (changedFields.includes('currency')) {
    const currency = CURRENCIES.find((code) => code === after.currency)
    const currencyLabel = currency ? CURRENCY_LABEL[currency] : asText(after.currency)
    changes.push(m.logs_summary_currency_changed({ currency: currencyLabel }))
  }

  if (changedFields.includes('default_language')) {
    const languageLabel = enumLabel(after.default_language) ?? asText(after.default_language)
    changes.push(m.logs_summary_language_changed({ language: languageLabel }))
  }

  if (changes.length > 0) {
    return changes.join(' - ')
  }

  // Nothing worth naming changed (or the row was created): the name the app shows.
  return entry.label || defaultResidentialLabel()
}

/** One line for the "what" column: the label plus whatever makes it unambiguous. */
export function entrySummary(entry: LogEntryQueryData): string {
  const row = entryRow(entry)
  const { label } = entry

  switch (entry.tableName) {
    case 'transactions': {
      // Descriptions don't name the house; the movement's property does.
      const house = refName(entry, row.property_id)
      const summary = house ? `${label} - ${m.common_house_label({ number: house })}` : label
      return row.amount == null ? summary : `${summary} - ${formatAmount(row, row.amount)}`
    }
    case 'maintenance_requests':
    case 'security_requests':
      return row.amount == null ? label : `${label} - ${formatAmount(row, row.amount)}`
    case 'amenity_reservations': {
      const amenity = refName(entry, row.amenity_id)
      const summary = `${amenity ? `${amenity} - ` : ''}${m.common_house_label({ number: label })} - ${formatDay(asText(row.reserved_on))}`
      return row.amount == null ? summary : `${summary} - ${formatAmount(row, row.amount)}`
    }
    case 'property_residents': {
      const resident = refName(entry, row.resident_id) ?? m.logs_resident()
      const relationship = enumLabel(row.relationship)
      return `${m.common_house_label({ number: label })} - ${resident}${relationship ? ` (${relationship.toLowerCase()})` : ''}`
    }
    case 'properties':
      return m.common_house_label({ number: label })
    // The trigger gives previous debts no label: the refs have its house, the row its amount.
    case 'previous_debts': {
      const house = refName(entry, row.property_id)
      const summary = house ? m.common_house_label({ number: house }) : m.logs_section_previous_debts()
      return row.amount == null ? summary : `${summary} - ${formatAmount(row, row.amount)}`
    }
    // The trigger gives vehicles no label: the row has the plate, and the refs its house.
    case 'vehicles': {
      const plate = asText(row.plate)
      const house = refName(entry, row.property_id)
      return house ? `${m.common_house_label({ number: house })} - ${plate}` : plate
    }
    case 'users': {
      // Written by its own trigger, on the account (see entryChanges).
      if (entry.changedFields?.includes('password')) {
        return `${label} - ${m.logs_summary_password_changed()}`
      }
      // An invited member's first password: they've just got in.
      if (entry.changedFields?.includes('password_set')) {
        return `${label} - ${m.logs_summary_account_activated()}`
      }
      const roles = rolesText(row.role)
      // Leaving the board empties the roles; the account stays for the log.
      if (entry.operation === 'update' && entry.changedFields?.includes('role') && !roles) {
        return `${label} - ${m.logs_summary_board_removed()}`
      }
      return roles ? `${label} - ${roles}` : label
    }
    case 'settings':
      return settingsSummary(entry)
    default:
      return label
  }
}

/* ----------------------------------------------------------------------------
 * Field-level details for the drawer
 * ------------------------------------------------------------------------- */

/** Column names are shared across tables, so one map covers them all. */
const FIELD_LABEL: Record<string, string> = {
  get number() {
    return m.logs_field_number()
  },
  get plate() {
    return m.logs_field_plate()
  },
  get rfid_serial() {
    return m.logs_field_rfid_serial()
  },
  get notes() {
    return m.common_field_notes()
  },
  get first_name() {
    return m.logs_field_first_name()
  },
  get last_name() {
    return m.logs_field_last_name()
  },
  get phone() {
    return m.common_field_phone()
  },
  get email() {
    return m.common_field_email()
  },
  get name() {
    return m.common_field_name()
  },
  get key() {
    return m.logs_field_key()
  },
  get is_active() {
    return m.logs_field_is_active()
  },
  get starts_on() {
    return m.logs_field_starts_on()
  },
  get ends_on() {
    return m.logs_field_ends_on()
  },
  get monthly_fee() {
    return m.logs_field_monthly_fee()
  },
  get late_fee() {
    return m.logs_field_late_fee()
  },
  get due_day() {
    return m.logs_field_due_day()
  },
  get kind() {
    return m.common_field_type()
  },
  get category_id() {
    return m.common_field_category()
  },
  get period_id() {
    return m.logs_field_period()
  },
  get property_id() {
    return m.common_field_house()
  },
  get resident_id() {
    return m.logs_resident()
  },
  get user_id() {
    return m.logs_field_account()
  },
  get role() {
    return m.logs_field_role()
  },
  get relationship() {
    return m.logs_field_relationship()
  },
  get header_title() {
    return m.documents_field_header_title()
  },
  get residential_name() {
    return m.logs_field_residential_name()
  },
  get logo_path() {
    return m.logs_field_logo()
  },
  get default_language() {
    return m.logs_field_default_language()
  },
  get currency() {
    return m.logs_field_currency()
  },
  get amount() {
    return m.common_field_amount()
  },
  get occurred_on() {
    return m.common_field_date()
  },
  get requested_on() {
    return m.common_field_date()
  },
  get reserved_on() {
    return m.logs_field_reserved_on()
  },
  get fee_month() {
    return m.logs_field_fee_month()
  },
  get late_fee_waived() {
    return m.logs_field_late_fee_waived()
  },
  get from_month() {
    return m.logs_field_from_month()
  },
  get to_month() {
    return m.logs_field_to_month()
  },
  get payment_method() {
    return m.common_field_payment_method()
  },
  get folio() {
    return m.common_field_folio()
  },
  get reference() {
    return m.common_field_reference()
  },
  get description() {
    return m.common_field_description()
  },
  get title() {
    return m.common_field_description()
  },
  get details() {
    return m.common_field_details()
  },
  get status() {
    return m.common_field_status()
  },
  get rejection_reason() {
    return m.logs_field_rejection_reason()
  },
  get transaction_id() {
    return m.logs_field_transaction()
  },
  get amenity_id() {
    return m.logs_field_amenity()
  },
  get amenity_reservation_id() {
    return m.logs_field_reservation()
  },
  get default_fee() {
    return m.logs_field_default_fee()
  },
  get created_by() {
    return m.logs_field_created_by()
  },
  get resolved_by() {
    return m.logs_field_resolved_by()
  },
  get resolved_at() {
    return m.logs_field_resolved_at()
  },
  get cancelled_at() {
    return m.logs_field_cancelled_at()
  },
  get cancelled_by() {
    return m.logs_field_cancelled_by()
  },
  get deleted_at() {
    return m.logs_field_deleted_at()
  },
  get deleted_by() {
    return m.logs_field_deleted_by()
  },
  get created_at() {
    return m.logs_field_created_at()
  },
  get is_main_admin() {
    return m.logs_field_is_main_admin()
  },
  get welcomed_at() {
    return m.logs_field_welcomed_at()
  },
  get must_change_password() {
    return m.logs_field_must_change_password()
  },
  get password() {
    return m.auth_field_password()
  },
  get password_set() {
    return m.auth_field_password()
  },
}

/** Columns that mean something else in one table than in the rest. */
const TABLE_FIELD_LABEL: Record<string, Record<string, () => string>> = {
  // Elsewhere a description or a title is a movement's or a request's concept.
  document_templates: {
    description: () => m.documents_template_field_description(),
    title: () => m.documents_field_title(),
  },
}

export function fieldLabel(field: string, tableName: string) {
  const tableLabel = TABLE_FIELD_LABEL[tableName]?.[field]
  if (tableLabel) {
    return tableLabel()
  }
  return FIELD_LABEL[field] ?? field
}

/**
 * Bookkeeping columns nobody needs to see: `key` is a category's internal code, a
 * payment's previous debt is already in its description, and the rest of the
 * account's are Better Auth's (the app neither verifies emails nor bans).
 */
const HIDDEN_FIELDS = new Set([
  'id',
  'updated_at',
  'singleton',
  'key',
  'previous_debt_id',
  'email_verified',
  'image',
  'banned',
  'ban_reason',
  'ban_expires',
])

const CURRENCY_FIELDS = new Set(['amount', 'monthly_fee', 'late_fee', 'default_fee'])
const DAY_FIELDS = new Set(['occurred_on', 'requested_on', 'reserved_on', 'starts_on', 'ends_on'])
const TIMESTAMP_FIELDS = new Set(['created_at', 'resolved_at', 'cancelled_at', 'deleted_at', 'welcomed_at'])

/** Enum values don't collide across tables, so one flat map is enough. */
const ENUM_LABEL: Record<string, string> = {
  get income() {
    return m.logs_enum_income()
  },
  get expense() {
    return m.logs_enum_expense()
  },
  get cash() {
    return m.common_payment_method_cash()
  },
  get transfer() {
    return m.common_payment_method_transfer()
  },
  get pending() {
    return m.logs_enum_pending()
  },
  get paid() {
    return m.logs_enum_paid()
  },
  get rejected() {
    return m.logs_enum_rejected()
  },
  get owner() {
    return m.common_relationship_owner()
  },
  get tenant() {
    return m.common_relationship_tenant()
  },
  get family() {
    return m.common_relationship_family()
  },
  get unconfirmed() {
    return m.common_relationship_unconfirmed()
  },
  get car() {
    return m.common_vehicle_kind_car()
  },
  get motorcycle() {
    return m.common_vehicle_kind_motorcycle()
  },
  get cameras() {
    return m.logs_enum_cameras()
  },
  get guards() {
    return m.logs_enum_guards()
  },
  get access() {
    return m.logs_enum_access()
  },
  get equipment() {
    return m.logs_enum_equipment()
  },
  get supplies() {
    return m.logs_enum_supplies()
  },
  get other() {
    return m.logs_enum_other()
  },
  ...LANGUAGE_LABEL,
}

function enumLabel(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  return ENUM_LABEL[value] ?? (getRoleLabel(value) !== value ? getRoleLabel(value) : undefined)
}

/** Human version of one column value; empty string when there's nothing to show. */
export function formatFieldValue(entry: LogEntryQueryData, field: string, value: unknown): string {
  if (value == null || value === '') return ''
  if (typeof value === 'boolean') return value ? m.common_yes() : m.common_no()
  const text = asText(value)
  if (CURRENCY_FIELDS.has(field)) return formatAmount(entryRow(entry), value)
  if (field === 'fee_month' || field === 'from_month' || field === 'to_month') return formatMonth(text)
  if (field === 'role') return rolesText(value)
  if (DAY_FIELDS.has(field)) return formatDay(text)
  if (TIMESTAMP_FIELDS.has(field)) return formatDate(text)
  return refName(entry, value) ?? enumLabel(value) ?? text
}

export interface FieldChange {
  field: string
  before: string
  after: string
  /** Shown instead of before and after, for a change whose values the log doesn't keep. */
  note?: string
}

/**
 * What to list in the drawer: every column on create/delete, only the changed
 * ones on update. Empty values are dropped on create/delete since they say nothing.
 */
export function entryChanges(entry: LogEntryQueryData): FieldChange[] {
  const before = entry.oldData ?? {}
  const after = entry.newData ?? {}

  const fields =
    entry.operation === 'update'
      ? (entry.changedFields ?? [])
      : Object.keys(entry.operation === 'insert' ? after : before)

  return fields
    .filter((field) => !HIDDEN_FIELDS.has(field))
    .map((field) => {
      // A password change names the field, never the password.
      if (field === 'password') {
        return { field, before: '', after: '', note: m.logs_password_not_kept() }
      }
      if (field === 'password_set') {
        return { field, before: '', after: '', note: m.logs_password_set_not_kept() }
      }
      return {
        field,
        before: formatFieldValue(entry, field, before[field]),
        after: formatFieldValue(entry, field, after[field]),
      }
    })
    .filter((change) => change.before || change.after || change.note)
}
