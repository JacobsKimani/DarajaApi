import crypto from 'node:crypto';
import { isAllowedMpesaIp, requiredEnv } from './mpesa-config.js';

export function sameSecret(actualValue, expectedValue) {
  const actual = Buffer.from(actualValue);
  const expected = Buffer.from(expectedValue);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function basicCredentials(header) {
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header || '');
  if (!match) {
    return null;
  }
  const decoded = Buffer.from(match[1], 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator < 0) {
    return null;
  }
  return { username: decoded.slice(0, separator), password: decoded.slice(separator + 1) };
}

export function bearerToken(header) {
  const match = /^Bearer\s+(\S+)$/i.exec(header || '');
  return match ? match[1] : '';
}

export function requireInternalApiKey(req, res, next) {
  try {
    const expected = requiredEnv('MPESA_API_KEY');
    const received = req.get('x-api-key') || '';
    if (!sameSecret(received, expected)) {
      return res.status(401).json({ error: 'Invalid API key.' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireSafaricomIp(req, res, next) {
  if (!isAllowedMpesaIp(req.ip)) {
    return res.status(403).json({ error: 'Request source IP is not allowed.' });
  }
  return next();
}
