import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { m } from '@/paraglide/messages'
import type { TransactionQueryData } from '@/tanstack-queries/treasury'
import { lateFeeStatus } from '../../late-fee-status'
import { TransactionDetailsDrawer } from '../drawer/transaction-details'

interface TransactionDescriptionCellProps {
  transaction: TransactionQueryData
}

export function TransactionDescriptionCell({ transaction }: TransactionDescriptionCellProps) {
  const [isDetailsOpen, setDetailsOpen] = useState(false)
  const status = lateFeeStatus(transaction)

  return (
    <div className="w-0 min-w-full">
      <TransactionDetailsDrawer
        transaction={transaction}
        open={isDetailsOpen}
        onOpenChange={setDetailsOpen}
      />

      <Button
        variant="ghost"
        className="max-w-full justify-start"
        onClick={() => {
          setDetailsOpen(true)
        }}
      >
        <span className="truncate">{transaction.description}</span>
        {status === 'owed' && (
          <Badge variant="warning" className="shrink-0">
            {m.treasury_late_fee_status_owed()}
          </Badge>
        )}
        {status === 'waived' && (
          <Badge variant="secondary" className="shrink-0">
            {m.treasury_late_fee_status_waived()}
          </Badge>
        )}
      </Button>
    </div>
  )
}
