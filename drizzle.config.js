import 'dotenv/config';

import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('Set DATABASE_URL_UNPOOLED or DATABASE_URL to run Drizzle migrations.');
}

export default defineConfig({
  schema: './src/schema/*.js',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: databaseUrl },
});
