import { createColumnHelper } from '@tanstack/react-table'
import { Money } from '@/components/shared/money'
import type { DataTableFeatures } from '@/components/shared/table/features'
import { DataTableSortableHeader } from '@/components/shared/table/sortable-header'
import { Badge } from '@/components/ui/badge'
import { normalizeString } from '@/lib/utils'
import { m } from '@/paraglide/messages'
import type { PreviousDebtQueryData } from '@/tanstack-queries/treasury'
import { previousDebtMonths } from '../months'
import { PreviousDebtsTableActions } from './actions'

const columnHelper = createColumnHelper<DataTableFeatures, PreviousDebtQueryData>()

export const previousDebtsTableColumns = columnHelper.columns([
  columnHelper.accessor('houseNumber', {
    id: 'house',
    size: 140,
    header: ({ column }) => <DataTableSortableHeader column={column} title={m.common_field_house()} />,
    cell: ({ getValue }) => <span className="truncate">{m.common_house_label({ number: getValue() })}</span>,
    sortFn: (rowA, rowB) =>
      rowA.original.houseNumber.localeCompare(rowB.original.houseNumber, 'es', { numeric: true }),
    filterFn: (row, _columnId, value: string) => {
      const filterValue = normalizeString(value)
      if (!filterValue) return true
      return normalizeString(row.original.houseNumber).includes(filterValue)
    },
  }),

  columnHelper.accessor('fromMonth', {
    id: 'months',
    size: 280,
    header: ({ column }) => <DataTableSortableHeader column={column} title={m.treasury_column_months()} />,
    cell: ({ row }) => (
      <div className="grid w-0 min-w-full gap-0.5">
        <span className="truncate">{previousDebtMonths(row.original)}</span>
        {row.original.notes && (
          <span className="truncate text-xs text-muted-foreground">{row.original.notes}</span>
        )}
      </div>
    ),
  }),

  columnHelper.accessor('amount', {
    id: 'amount',
    size: 130,
    header: ({ column }) => (
      <DataTableSortableHeader column={column} title={m.treasury_column_owed()} className="justify-end" />
    ),
    cell: ({ row, getValue }) => (
      <span className="block text-right whitespace-nowrap tabular-nums">
        <Money value={getValue()} currency={row.original.currency} />
      </span>
    ),
  }),

  columnHelper.accessor('paid', {
    id: 'paid',
    size: 130,
    header: ({ column }) => (
      <DataTableSortableHeader column={column} title={m.treasury_column_paid()} className="justify-end" />
    ),
    cell: ({ row, getValue }) => (
      <span className="block text-right whitespace-nowrap text-muted-foreground tabular-nums">
        <Money value={getValue()} currency={row.original.currency} />
      </span>
    ),
  }),

  columnHelper.accessor('remaining', {
    id: 'remaining',
    size: 140,
    header: ({ column }) => (
      <DataTableSortableHeader
        column={column}
        title={m.treasury_column_remaining()}
        className="justify-end"
      />
    ),
    cell: ({ row, getValue }) =>
      getValue() > 0 ? (
        <span className="block text-right font-medium whitespace-nowrap tabular-nums">
          <Money value={getValue()} currency={row.original.currency} />
        </span>
      ) : (
        <span className="flex justify-end">
          <Badge variant="success">{m.treasury_previous_debt_paid_off()}</Badge>
        </span>
      ),
  }),

  columnHelper.display({
    id: 'actions',
    size: 50,
    cell: ({ row }) => <PreviousDebtsTableActions debt={row.original} />,
  }),
])
