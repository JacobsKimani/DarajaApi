import crypto from 'node:crypto';
import {
  createC2BHakikishaResponse,
  validateB2CHakikishaInput,
  validateC2BHakikishaRequest,
} from '../utils/hakikisha.js';
import { getShortCode, requiredEnv } from '../utils/mpesa-config.js';
import { sameSecret } from '../utils/security.js';
import { findC2BHakikishaAccount } from './database-service.js';
import { postDaraja } from './daraja-service.js';

function c2bTokenKey() {
  const username = requiredEnv('C2B_HAKISHA_USERNAME');
  const password = requiredEnv('C2B_HAKISHA_PASSWORD');
  return crypto.createHash('sha256').update(`${username}\0${password}`).digest();
}

export async function requestB2CHakikisha(input) {
  const shortcode = requiredEnv('MPESA_B2C_SHORT_CODE', 'MPESA_SHORT_CODE', 'MPESA_SHORTCODE');
  const details = validateB2CHakikishaInput(input, shortcode);
  return postDaraja('/mpesa/b2c/hakikisha/v1/hakikisha', {
    header: {
      requestID: crypto.randomUUID(),
      timestamp: String(Math.floor(Date.now() / 1000)),
    },
    body: details,
  }, 'B2C Hakikisha request');
}

export function createC2BAccessToken(expiresIn) {
  const payload = Buffer.from(JSON.stringify({
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    nonce: crypto.randomBytes(16).toString('base64url'),
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', c2bTokenKey()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function isValidC2BToken(token) {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) {
    return false;
  }
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return false;
  }
  if (!claims || typeof claims !== 'object'
    || !Number.isSafeInteger(claims.expiresAt)
    || claims.expiresAt <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expectedSignature = crypto.createHmac('sha256', c2bTokenKey())
    .update(payload)
    .digest('base64url');
  return sameSecret(signature, expectedSignature);
}

export async function validateC2BAccount(input) {
  const request = validateC2BHakikishaRequest(input, getShortCode());
  const accountName = await findC2BHakikishaAccount(request.accountNumber);
  if (!accountName) {
    return { request, accountName: null };
  }
  return {
    request,
    accountName,
    response: createC2BHakikishaResponse(request, accountName),
  };
}
