-- What 20261214211401_previous_debts can't declare: the category its payments
-- go in, the late fees left out before the app could tell forgiven from owed,
-- and the activity log's trigger.

-- Payments of a previous debt: a system category, like the fee's. In the HOA's
-- language (Spanish). If the treasurer already has a category of that name,
-- the app's own takes another one, so theirs keeps its rows as they are.
do $$
begin
  if exists (
    select 1 from transaction_categories
    where kind = 'income' and lower(name) = lower('Adeudo anterior')
  ) then
    insert into transaction_categories (kind, name, key)
    values ('income', 'Pago de adeudo anterior', 'previous_debt');
  else
    insert into transaction_categories (kind, name, key)
    values ('income', 'Adeudo anterior', 'previous_debt');
  end if;
end;
$$;
--> statement-breakpoint

-- Until now, a fee paid after its due day without a late fee meant the board
-- forgave it (it was waived when recording, or its late fee row was deleted).
-- Those stay forgiven, so nobody owes a late fee overnight. Late is the rule
-- recordFeePayment uses: paid after the due day of the fee's own period.
--
-- Bookkeeping, not something anyone on the board did: no activity log entry
-- per fee.
alter table transactions disable trigger transactions_audit;
--> statement-breakpoint

update transactions t
set late_fee_waived = true
from periods p, transaction_categories c
where p.id = t.period_id
  and c.id = t.category_id
  and c.key = 'fee'
  and p.late_fee > 0
  and t.occurred_on > t.fee_month + (p.due_day - 1)
  and not exists (
    select 1
    from transactions lf
    join transaction_categories lc on lc.id = lf.category_id and lc.key = 'late_fee'
    where lf.property_id = t.property_id
      and lf.fee_month = t.fee_month
      and lf.deleted_at is null
  );
--> statement-breakpoint

alter table transactions enable trigger transactions_audit;
--> statement-breakpoint

-- Previous debts write the activity log like every app table (see the audit
-- trigger in 20261024141821_database_rules). The log names them by their house,
-- from the refs (src/components/logs/entry.ts).
create trigger previous_debts_audit
  after insert or update or delete on public.previous_debts
  for each row execute function private.audit();
