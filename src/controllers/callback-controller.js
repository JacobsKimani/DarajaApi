import { processPaymentCallback } from '../services/payment-service.js';
import { requiredEnv, isAllowedMpesaIp } from '../utils/mpesa-config.js';
import { ValidationError } from '../utils/payment.js';
import { sameSecret } from '../utils/security.js';

export async function mpesaCallback(req, res, next) {
  try {
    if (!isAllowedMpesaIp(req.ip)) {
      console.warn(`Rejected M-Pesa callback from disallowed IP: ${req.ip}`);
      return res.status(403).json({ error: 'Callback source IP is not allowed.' });
    }

    const expectedToken = requiredEnv('MPESA_CALLBACK_TOKEN', 'MPESA_CALLBACK_SECRET');
    const receivedToken = typeof req.query.token === 'string' ? req.query.token : '';
    if (!sameSecret(receivedToken, expectedToken)) {
      console.warn(`Rejected M-Pesa callback with invalid token from IP: ${req.ip}`);
      return res.status(401).json({ error: 'Invalid callback token.' });
    }

    const processed = await processPaymentCallback(req.body);
    if (!processed) {
      console.warn('Received M-Pesa callback for an unknown checkout request.');
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback acknowledged.' });
    }
    console.log(`Processed M-Pesa callback for checkoutRequestId=${req.body?.Body?.stkCallback?.CheckoutRequestID}`);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback processed.' });
  } catch (error) {
    if (error instanceof ValidationError) {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
}
