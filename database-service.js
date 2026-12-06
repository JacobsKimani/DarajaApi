import pg from 'pg';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { requiredEnv } from '../utils/mpesa-config.js';
import { mpesaHakikishaAccounts } from '../schema/mpesa-hakikisha-accounts.js';

const { Pool } = pg;
let database;
let initialization;

function getDatabase() {
  if (!database) {
    const pool = new Pool({ connectionString: requiredEnv('DATABASE_URL') });
    database = drizzle(pool);
  }
  return database;
}

export async function initializeDatabase() {
  if (!initialization) {
    initialization = getDatabase()
      .select({ accountNumber: mpesaHakikishaAccounts.accountNumber })
      .from(mpesaHakikishaAccounts)
      .limit(1)
      .then(() => undefined)
      .catch((error) => {
        initialization = null;
        throw error;
      });
  }
  await initialization;
}

export async function findC2BHakikishaAccount(accountNumber) {
  await initializeDatabase();
  const [account] = await getDatabase()
    .select({ accountName: mpesaHakikishaAccounts.accountName })
    .from(mpesaHakikishaAccounts)
    .where(eq(mpesaHakikishaAccounts.accountNumber, accountNumber))
    .limit(1);
  return account?.accountName || null;
}

export async function saveC2BHakikishaAccount(accountNumber, accountName) {
  await initializeDatabase();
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
  const deleted = await getDatabase()
    .delete(mpesaHakikishaAccounts)
    .where(eq(mpesaHakikishaAccounts.accountNumber, accountNumber))
    .returning({ accountNumber: mpesaHakikishaAccounts.accountNumber });
  return deleted.length > 0;
}
