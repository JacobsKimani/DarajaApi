import { sql } from 'drizzle-orm';
import { check, numeric, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const mpesaTransactions = pgTable('mpesa_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  operation: text('operation').notNull(),
  status: text('status').notNull().default('PENDING'),
  amount: numeric('amount'),
  phone: text('phone'),
  externalReference: text('external_reference'),
  idempotencyKey: text('idempotency_key'),
  requestFingerprint: text('request_fingerprint'),
  merchantRequestId: text('merchant_request_id'),
  checkoutRequestId: text('checkout_request_id'),
  conversationId: text('conversation_id'),
  originatorConversationId: text('originator_conversation_id'),
  mpesaReceipt: text('mpesa_receipt'),
  resultCode: text('result_code'),
  resultDescription: text('result_description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check(
    'mpesa_transactions_amount_nonnegative',
    sql`${table.amount} IS NULL OR ${table.amount} > 0`,
  ),
]);
