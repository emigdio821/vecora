CREATE TABLE "previous_debts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"from_month" date NOT NULL,
	"to_month" date NOT NULL,
	"amount" numeric(12,2) NOT NULL,
	"currency" "currency_code" NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "previous_debts_amount_positive" CHECK ("amount" > 0),
	CONSTRAINT "previous_debts_months_ordered" CHECK ("to_month" >= "from_month"),
	CONSTRAINT "previous_debts_months_first_day" CHECK (extract(day from "from_month") = 1 and extract(day from "to_month") = 1),
	CONSTRAINT "previous_debts_notes_not_blank" CHECK ("notes" is null or btrim("notes") <> '')
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "late_fee_waived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "previous_debt_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "previous_debts_property_unique" ON "previous_debts" ("property_id");--> statement-breakpoint
CREATE INDEX "transactions_previous_debt_id_idx" ON "transactions" ("previous_debt_id") WHERE "previous_debt_id" is not null;--> statement-breakpoint
ALTER TABLE "previous_debts" ADD CONSTRAINT "previous_debts_property_id_properties_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "previous_debts" ADD CONSTRAINT "previous_debts_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_previous_debt_id_previous_debts_id_fkey" FOREIGN KEY ("previous_debt_id") REFERENCES "previous_debts"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_previous_debt_needs_property" CHECK ("previous_debt_id" is null or ("kind" = 'income' and "property_id" is not null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_late_fee_waived_needs_month" CHECK (not "late_fee_waived" or "fee_month" is not null);