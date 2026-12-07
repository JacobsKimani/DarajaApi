import crypto from 'node:crypto';
import pg from 'pg';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { getEnvValue } from '../utils/mpesa-config.js';
import { mpesaHakikishaAccounts } from '../schema/mpesa-hakikisha-accounts.js';
import { mpesaTransactions } from '../schema/mpesa-transactions.js';

const { Pool } = pg;
let poolInstance;
let database;
let initialization;
let useMock = false;
const mockAccounts = new Map();
const mockTransactions = new Map();

function getDatabase() {
  if (!database) {
    const connectionString = getEnvValue('DATABASE_URL');
    if (!connectionString) {
      return null;
    }
    const maxPoolSize = Number(getEnvValue('DB_POOL_MAX')) || 10;
    poolInstance = new Pool({
      connectionString,
      max: maxPoolSize,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5000,
    });
    poolInstance.on('error', (error) => {
      console.warn(`PostgreSQL pool error: ${error.message}`);
    });
    database = drizzle(poolInstance);
  }
  return database;
}

export async function closeDatabase() {
  if (poolInstance) {
    const pool = poolInstance;
    poolInstance = null;
    database = null;
    await pool.end();
  }
}

export async function initializeDatabase() {
  if (useMock) {
    return;
  }
  if (!initialization) {
    const db = getDatabase();
    if (!db) {
      useMock = true;
      console.warn('[AI Studio] DATABASE_URL not set — using in-memory mock store');
      return;
    }
    initialization = db
      .select({ accountNumber: mpesaHakikishaAccounts.accountNumber })
      .from(mpesaHakikishaAccounts)
      .limit(1)
      .then(() => undefined)
      .catch((error) => {
        useMock = true;
        initialization = null;
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[AI Studio] Database not connected (${message}) — using in-memory mock store`);
      });
  }
  await initialization;
}

export async function findC2BHakikishaAccount(accountNumber) {
  await initializeDatabase();
  if (useMock) {
    return mockAccounts.get(accountNumber) || null;
  }
  const [account] = await getDatabase()
    .select({ accountName: mpesaHakikishaAccounts.accountName })
    .from(mpesaHakikishaAccounts)
    .where(eq(mpesaHakikishaAccounts.accountNumber, accountNumber))
    .limit(1);
  return account?.accountName || null;
}

export async function saveC2BHakikishaAccount(accountNumber, accountName) {
  await initializeDatabase();
  if (useMock) {
    mockAccounts.set(accountNumber, accountName);
    return;
  }
  await getDatabase()
    .insert(mpesaHakikishaAccounts)
    .values({ accountNumber, accountName })
    .onConflictDoUpdate({
      target: mpesaHakikishaAccounts.accountNumber,
      set: { accountName, updatedAt: new Date() },
    });
}

export async function deleteC2BHakikishaAccount(accountNumber) {
  await initializeDatabase();
  if (useMock) {
    return mockAccounts.delete(accountNumber);
  }
  const deleted = await getDatabase()
    .delete(mpesaHakikishaAccounts)
    .where(eq(mpesaHakikishaAccounts.accountNumber, accountNumber))
    .returning({ accountNumber: mpesaHakikishaAccounts.accountNumber });
  return deleted.length > 0;
}

function normalizeStatus(dbStatus) {
  const upper = String(dbStatus || 'PENDING').toUpperCase();
  if (upper === 'PAID' || upper === 'COMPLETED' || upper === 'SUCCESS') {
    return 'paid';
  }
  if (upper === 'FAILED') {
    return 'failed';
  }
  return 'pending';
}

function mapTransactionRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    checkoutRequestId: row.checkoutRequestId,
    merchantRequestId: row.merchantRequestId || null,
    phoneNumber: row.phone,
    amount: row.amount === null ? null : Number(row.amount),
    accountReference: row.externalReference,
    status: normalizeStatus(row.status),
    resultDescription: row.resultDescription || '',
    receiptNumber: row.mpesaReceipt || null,
    createdAt: row.createdAt instanceof Date
      ? row.createdAt.toISOString()
      : String(row.createdAt),
  };
}

export async function saveStkTransaction(payment) {
  await initializeDatabase();
  const id = payment.id || crypto.randomUUID();
  if (useMock) {
    const record = { ...payment, id };
    mockTransactions.set(id, record);
    return record;
  }
  const [inserted] = await getDatabase()
    .insert(mpesaTransactions)
    .values({
      id,
      operation: 'STK_PUSH',
      status: 'PENDING',
      amount: String(payment.amount),
      phone: payment.phoneNumber,
      externalReference: payment.accountReference,
      merchantRequestId: payment.merchantRequestId,
      checkoutRequestId: payment.checkoutRequestId,
      resultDescription: payment.resultDescription,
    })
    .returning();
  return mapTransactionRow(inserted);
}

export async function findStkTransactionById(id) {
  await initializeDatabase();
  if (useMock) {
    return mockTransactions.get(id) || null;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return null;
  }
  const [row] = await getDatabase()
    .select()
    .from(mpesaTransactions)
    .where(eq(mpesaTransactions.id, id))
    .limit(1);
  return mapTransactionRow(row);
}

export async function findStkTransactionByCheckoutId(checkoutRequestId) {
  await initializeDatabase();
  if (useMock) {
    return [...mockTransactions.values()].find(
      (item) => item.checkoutRequestId === checkoutRequestId,
    ) || null;
  }
  const [row] = await getDatabase()
    .select()
    .from(mpesaTransactions)
    .where(eq(mpesaTransactions.checkoutRequestId, checkoutRequestId))
    .limit(1);
  return mapTransactionRow(row);
}

export async function updateStkTransactionResult(checkoutRequestId, result) {
  await initializeDatabase();
  const existing = await findStkTransactionByCheckoutId(checkoutRequestId);
  if (!existing) {
    return null;
  }
  if (existing.status !== 'pending') {
    return existing;
  }

  const nextDbStatus = result.status === 'paid' ? 'PAID' : 'FAILED';
  if (useMock) {
    Object.assign(existing, {
      status: result.status,
      resultDescription: result.resultDescription,
      receiptNumber: result.receiptNumber ?? null,
    });
    return existing;
  }

  const [updated] = await getDatabase()
    .update(mpesaTransactions)
    .set({
      status: nextDbStatus,
      resultCode: result.resultCode === undefined || result.resultCode === null
        ? null
        : String(result.resultCode),
      resultDescription: result.resultDescription || null,
      mpesaReceipt: result.receiptNumber || null,
      updatedAt: new Date(),
    })
    .where(eq(mpesaTransactions.id, existing.id))
    .returning();
  return mapTransactionRow(updated);
}
