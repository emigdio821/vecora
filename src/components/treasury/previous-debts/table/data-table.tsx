import { useQuery } from '@tanstack/react-query'
import type { Table } from '@tanstack/react-table'
import { useState } from 'react'
import { useCan } from '@/components/current-user-provider'
import { TanstackQueryError } from '@/components/shared/errors/tanstack-query'
import { DataTable } from '@/components/shared/table/data-table'
import { DataTableSearch } from '@/components/shared/table/data-table-search'
import type { DataTableFeatures } from '@/components/shared/table/features'
import { Button } from '@/components/ui/button'
import { m } from '@/paraglide/messages'
import { type PreviousDebtQueryData, previousDebtsQueryOptions } from '@/tanstack-queries/treasury'
import { PreviousDebtDrawer } from '../drawer/previous-debt-drawer'
import { previousDebtsTableColumns } from './columns'

// Same array on every render while loading, so the table doesn't recompute its rows.
const EMPTY_DEBTS: PreviousDebtQueryData[] = []

/** What each house owed when the app started, and what's left of it. */
export function PreviousDebtsDataTable() {
  const { data: debts = EMPTY_DEBTS, isLoading, error, refetch } = useQuery(previousDebtsQueryOptions)

  if (error) {
    return <TanstackQueryError refetch={refetch} />
  }

  return (
    <DataTable
      data={debts}
      tableId="previous-debts"
      columns={previousDebtsTableColumns}
      getRowId={(debt) => debt.id}
      // No initial sort: the query already orders them by house number.
      header={(table) => <PreviousDebtsDataTableHeader table={table} isLoading={isLoading} />}
      emptyMessage={m.treasury_previous_debts_empty()}
      isLoading={isLoading}
    />
  )
}

interface PreviousDebtsDataTableHeaderProps {
  table: Table<DataTableFeatures, PreviousDebtQueryData>
  isLoading: boolean
}

function PreviousDebtsDataTableHeader({ table, isLoading }: PreviousDebtsDataTableHeaderProps) {
  const canManage = useCan({ transaction: ['write'] })
  const [isCreateOpen, setCreateOpen] = useState(false)

  return (
    <>
      <PreviousDebtDrawer open={isCreateOpen} onOpenChange={setCreateOpen} />

      <div className="flex flex-col justify-between gap-2 sm:flex-row">
        <div className="flex gap-2">
          <DataTableSearch
            table={table}
            columnId="house"
            param="search-previous-debts"
            hint={m.treasury_search_previous_debts_hint()}
          />
        </div>

        {canManage && (
          <Button
            className="self-end"
            disabled={isLoading}
            onClick={() => {
              setCreateOpen(true)
            }}
          >
            {m.treasury_new_previous_debt()}
          </Button>
        )}
      </div>
    </>
  )
}
