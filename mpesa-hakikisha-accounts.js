import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const mpesaHakikishaAccounts = pgTable('mpesa_hakikisha_accounts', {
  accountNumber: text('account_number').primaryKey(),
  accountName: text('account_name').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check(
    'mpesa_hakikisha_accounts_account_number_length',
    sql`char_length(${table.accountNumber}) BETWEEN 1 AND 64`,
  ),
  check(
    'mpesa_hakikisha_accounts_account_name_length',
    sql`char_length(${table.accountName}) BETWEEN 1 AND 120`,
  ),
]);
