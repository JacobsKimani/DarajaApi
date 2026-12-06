import { normalizePhoneNumber, ValidationError } from './payment.js';

function requireRecord(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  return input;
}

export function validateB2CHakikishaInput(input, configuredShortcode) {
  const body = requireRecord(input);
  return {
    msisdn: normalizePhoneNumber(body.msisdn || body.phoneNumber),
    shortcode: configuredShortcode,
  };
}

export function validateC2BHakikishaRequest(input, configuredShortcode) {
  const body = requireRecord(input);
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
  const timestamp = body.timestamp === undefined || body.timestamp === null
    ? ''
    : String(body.timestamp).trim();
  const accountNumber = typeof body.accountNumber === 'string'
    ? body.accountNumber.trim()
    : '';
  const shortcode = body.shortcode === undefined || body.shortcode === null
    ? ''
    : String(body.shortcode).trim();

  if (!requestId || requestId.length > 128) {
    throw new ValidationError('A valid requestId is required.');
  }
  if (!timestamp || (!/^\d+$/.test(timestamp) && Number.isNaN(Date.parse(timestamp)))) {
    throw new ValidationError('A valid UNIX or ISO 8601 timestamp is required.');
  }
  if (!accountNumber || accountNumber.length > 64) {
    throw new ValidationError('A valid accountNumber is required.');
  }
  if (shortcode !== configuredShortcode) {
    throw new ValidationError('shortcode does not match the configured business shortcode.');
  }

  return { requestId, timestamp, accountNumber, shortcode };
}

export function createC2BHakikishaResponse(request, accountName, now = new Date()) {
  return {
    requestId: request.requestId,
    timestamp: Math.floor(now.getTime() / 1000),
    accountName,
    accountNumber: request.accountNumber,
    shortcode: request.shortcode,
  };
}
