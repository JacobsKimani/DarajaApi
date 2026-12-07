import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import hakikishaRoutes from './routes/hakikisha-routes.js';
import mpesaRoutes from './routes/mpesa-routes.js';
import paymentRoutes from './routes/payment-routes.js';
import { errorHandler } from './utils/error-handler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');

const app = express();

const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS);
if (Number.isInteger(trustProxyHops) && trustProxyHops > 0) {
  app.set('trust proxy', trustProxyHops);
}

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(publicDir));

app.use('/api/payments', paymentRoutes);
app.use('/api/mpesa', mpesaRoutes);
app.use('/api/mpesa', hakikishaRoutes);

app.use(errorHandler);

export default app;
