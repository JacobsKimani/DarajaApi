import 'dotenv/config';

import ngrok from '@ngrok/ngrok';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './src/app.js';
import { closeDatabase, initializeDatabase } from './src/services/database-service.js';
import { payments } from './src/services/payment-service.js';
import { getMpesaEnvironment } from './src/utils/mpesa-config.js';

const port = Number(process.env.PORT || 3000);
const environment = getMpesaEnvironment();
const isMainModule = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

let activeNgrokSession = null;
let activeNgrokListener = null;

async function startNgrokTunnel() {
  const authtoken = process.env.NGROK_AUTHTOKEN?.trim();
  if (!authtoken) {
    return;
  }
  const domain = process.env.NGROK_DOMAIN?.trim();
  const poolingEnabled = process.env.NGROK_POOLING?.trim().toLowerCase() !== 'false';
  try {
    const session = await new ngrok.SessionBuilder()
      .authtoken(authtoken)
      .connect();
    const builder = session.httpEndpoint().poolingEnabled(poolingEnabled);
    if (domain) {
      builder.domain(domain);
    }
    const listener = await builder.listenAndForward(`http://127.0.0.1:${port}`);
    activeNgrokSession = session;
    activeNgrokListener = listener;

    const tunnelUrl = listener.url();
    if (tunnelUrl) {
      console.log(`ngrok tunnel active (pooling=${poolingEnabled}): ${tunnelUrl}`);
      const currentCallbackUrl = process.env.MPESA_CALLBACK_BASE_URL?.trim();
      if (!currentCallbackUrl || currentCallbackUrl === 'https://your-public-api.example.com') {
        process.env.MPESA_CALLBACK_BASE_URL = tunnelUrl;
        console.log(`M-Pesa callback base URL set to ${tunnelUrl}`);
      }
      if (!process.env.TRUST_PROXY_HOPS?.trim()) {
        app.set('trust proxy', 1);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Could not start ngrok tunnel: ${message}`);
  }
}

async function shutdown(server) {
  await Promise.allSettled([
    activeNgrokListener?.close(),
    activeNgrokSession?.close(),
    closeDatabase(),
    new Promise((resolve) => server.close(() => resolve())),
  ]);
  process.exit(0);
}

if (isMainModule) {
  initializeDatabase()
    .then(() => {
      const server = app.listen(port, '0.0.0.0', () => {
        console.log(`M-Pesa API listening on http://0.0.0.0:${port}`);
        if (environment === 'production') {
          console.warn('Production M-Pesa environment selected. Confirm go-live approval and callback access controls.');
        }
        void startNgrokTunnel();
      });
      process.once('SIGINT', () => void shutdown(server));
      process.once('SIGTERM', () => void shutdown(server));
    })
    .catch((error) => {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`Could not initialize the M-Pesa database: ${errorName}: ${errorMessage}`);
      process.exitCode = 1;
    });
}

export { app, payments };
