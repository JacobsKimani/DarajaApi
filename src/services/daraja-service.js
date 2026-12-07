import { getApiHost, requiredEnv } from '../utils/mpesa-config.js';

let accessToken = null;
let tokenExpiresAt = 0;
let tokenRequest = null;

export function createTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

async function readJsonResponse(response, operation) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`${operation} returned a non-JSON response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const detail = payload?.errorMessage
      || payload?.error_description
      || payload?.ResponseDescription
      || payload?.ResultDesc
      || payload?.fault?.faultstring;
    const error = new Error(detail || `${operation} failed with HTTP ${response.status}.`);
    error.status = response.status;
    error.errorCode = payload?.errorCode;
    throw error;
  }
  return payload;
}

async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiresAt - 30_000) {
    return accessToken;
  }
  if (tokenRequest) {
    return tokenRequest;
  }

  tokenRequest = (async () => {
    const consumerKey = requiredEnv('MPESA_CONSUMER_KEY');
    const consumerSecret = requiredEnv('MPESA_CONSUMER_SECRET');
    const url = `${getApiHost()}/oauth/v1/generate?grant_type=client_credentials`;
    const credentials = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const response = await fetch(url, {
      headers: { Authorization: `Basic ${credentials}` },
    });
    const payload = await readJsonResponse(response, 'OAuth token request');

    if (typeof payload.access_token !== 'string') {
      throw new Error('Safaricom did not return an access token.');
    }

    accessToken = payload.access_token;
    const expiresIn = Number(payload.expires_in) || 3599;
    tokenExpiresAt = Date.now() + expiresIn * 1000;
    return accessToken;
  })();

  try {
    return await tokenRequest;
  } finally {
    tokenRequest = null;
  }
}

export async function postDaraja(endpoint, body, operation) {
  const token = await getAccessToken();
  const response = await fetch(`${getApiHost()}${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return readJsonResponse(response, operation);
}
