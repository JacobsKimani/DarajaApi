import { ValidationError } from './payment.js';

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  if (error instanceof ValidationError) {
    return res.status(400).json({ error: error.message });
  }

  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  console.error(`M-Pesa or database request failed: ${errorName}: ${errorMessage}`);
  const status = /Missing required configuration|MPESA_ENV|MPESA_SHORT_CODE|MPESA_SHORTCODE|MPESA_CALLBACK_URL|callback URL|C2B_HAKISHA/.test(errorMessage)
    ? 503
    : 502;
  return res.status(status).json({
    error: status === 503
      ? 'M-Pesa integration is not configured. Check server environment settings.'
      : 'The M-Pesa request could not be completed.',
  });
}
