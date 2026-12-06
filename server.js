import 'dotenv/config';

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './src/app.js';
import { initializeDatabase } from './src/services/database-service.js';
import { payments } from './src/services/payment-service.js';
import { getMpesaEnvironment } from './src/utils/mpesa-config.js';

const port = Number(process.env.PORT || 3000);
const environment = getMpesaEnvironment();
const isMainModule = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  initializeDatabase()
    .then(() => {
      app.listen(port, () => {
        console.log(`M-Pesa API listening on http://localhost:${port}`);
        if (environment === 'production') {
          console.warn('Production M-Pesa environment selected. Confirm go-live approval and callback access controls.');
        }
      });
    })
    .catch((error) => {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`Could not initialize the M-Pesa database: ${errorName}: ${errorMessage}`);
      process.exitCode = 1;
    });
}

export { app, payments };
