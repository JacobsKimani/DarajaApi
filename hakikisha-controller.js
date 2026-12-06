import {
  createC2BAccessToken,
  isValidC2BToken,
  requestB2CHakikisha,
  validateC2BAccount,
} from '../services/hakikisha-service.js';
import {
  deleteC2BHakikishaAccount,
  saveC2BHakikishaAccount,
} from '../services/database-service.js';
import { requiredEnv } from '../utils/mpesa-config.js';
import { ValidationError } from '../utils/payment.js';
import {
  basicCredentials,
  bearerToken,
  sameSecret,
} from '../utils/security.js';

export async function b2cHakikisha(req, res, next) {
  try {
    const result = await requestB2CHakikisha(req.body);
    return res.set('Cache-Control', 'no-store').json(result);
  } catch (error) {
    return next(error);
  }
}

export function c2bToken(req, res) {
  const grantType = req.query.grant_type || req.body?.grant_type;
  if (grantType !== 'client_credentials') {
    return res.status(400).json({
      error: 'unsupported_grant_type',
      error_description: 'Only client_credentials is supported.',
    });
  }

  let expectedUsername;
  let expectedPassword;
  try {
    expectedUsername = requiredEnv('C2B_HAKISHA_USERNAME');
    expectedPassword = requiredEnv('C2B_HAKISHA_PASSWORD');
  } catch {
    return res.status(503).json({
      error: 'server_error',
      error_description: 'C2B Hakikisha credentials are not configured.',
    });
  }

  const credentials = basicCredentials(req.get('authorization'));
  const usernameMatches = credentials
    ? sameSecret(credentials.username, expectedUsername)
    : false;
  const passwordMatches = credentials
    ? sameSecret(credentials.password, expectedPassword)
    : false;
  if (!usernameMatches || !passwordMatches) {
    res.set('WWW-Authenticate', 'Basic realm="C2B Hakikisha token"');
    return res.status(401).json({
      error: 'invalid_client',
      error_description: 'Client authentication failed.',
    });
  }

  const expiresIn = 3600;
  const accessToken = createC2BAccessToken(expiresIn);
  return res.set('Cache-Control', 'no-store').json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
  });
}

export async function validateC2B(req, res, next) {
  try {
    const token = bearerToken(req.get('authorization'));
    if (!isValidC2BToken(token)) {
      return res.status(401).json({ error: 'Invalid or expired bearer token.' });
    }

    const result = await validateC2BAccount(req.body);
    if (!result.accountName) {
      return res.status(400).json({
        requestId: result.request.requestId,
        errorMessage: 'Invalid account number',
      });
    }
    return res.json(result.response);
  } catch (error) {
    return next(error);
  }
}

export async function upsertC2BAccount(req, res, next) {
  try {
    const accountNumber = req.params.accountNumber.trim();
    const accountName = typeof req.body?.accountName === 'string'
      ? req.body.accountName.trim()
      : '';
    if (!accountNumber || accountNumber.length > 64) {
      throw new ValidationError('Account number must be 1–64 characters.');
    }
    if (!accountName || accountName.length > 120) {
      throw new ValidationError('Account name must be 1–120 characters.');
    }
    await saveC2BHakikishaAccount(accountNumber, accountName);
    return res.status(200).json({ accountNumber, accountName });
  } catch (error) {
    return next(error);
  }
}

export async function removeC2BAccount(req, res, next) {
  try {
    const deleted = await deleteC2BHakikishaAccount(req.params.accountNumber);
    if (!deleted) {
      return res.status(404).json({ error: 'C2B Hakikisha account was not found.' });
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
