import net from 'node:net';

const API_HOSTS = {
  sandbox: 'https://sandbox.safaricom.co.ke',
  production: 'https://api.safaricom.co.ke',
};

export function getEnvValue(...names) {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

export function requiredEnv(...names) {
  const value = getEnvValue(...names);
  if (!value) {
    throw new Error(`Missing required configuration: ${names[0]}`);
  }
  return value;
}

export function getMpesaEnvironment() {
  const configured = getEnvValue('MPESA_ENVIRONMENT', 'MPESA_ENV') || 'sandbox';
  const environment = configured.toLowerCase() === 'live'
    ? 'production'
    : configured.toLowerCase();
  if (!Object.hasOwn(API_HOSTS, environment)) {
    throw new Error('MPESA_ENVIRONMENT must be either "sandbox" or "production".');
  }
  return environment;
}

export function getApiHost() {
  return API_HOSTS[getMpesaEnvironment()];
}

export function getShortCode() {
  const shortcode = requiredEnv('MPESA_SHORT_CODE', 'MPESA_SHORTCODE');
  if (!/^\d{5,6}$/.test(shortcode)) {
    throw new Error('MPESA_SHORT_CODE must contain 5 or 6 digits.');
  }
  return shortcode;
}

export function createCallbackUrl() {
  const configuredUrl = getEnvValue('MPESA_CALLBACK_URL');
  const callbackBaseUrl = getEnvValue('MPESA_CALLBACK_BASE_URL');
  if (!configuredUrl && !callbackBaseUrl) {
    throw new Error('Missing required configuration: MPESA_CALLBACK_BASE_URL');
  }

  const callbackUrl = configuredUrl
    ? new URL(configuredUrl)
    : new URL('/api/mpesa/callback', callbackBaseUrl);
  if (callbackUrl.protocol !== 'https:') {
    throw new Error('M-Pesa callback URL must use HTTPS and be publicly reachable.');
  }
  callbackUrl.searchParams.set(
    'token',
    requiredEnv('MPESA_CALLBACK_TOKEN', 'MPESA_CALLBACK_SECRET'),
  );
  return callbackUrl.toString();
}

function normalizeIp(value) {
  if (typeof value !== 'string') {
    return '';
  }
  const ip = value.trim().replace(/^::ffff:/i, '');
  return net.isIP(ip) ? ip.toLowerCase() : '';
}

export function getAllowedMpesaIps() {
  return getEnvValue('MPESA_ALLOWED_IPS')
    .split(/[,\s;]+/)
    .map(normalizeIp)
    .filter(Boolean);
}

export function isAllowedMpesaIp(ip) {
  const normalizedIp = normalizeIp(ip);
  return Boolean(normalizedIp)
    && getAllowedMpesaIps().includes(normalizedIp);
}
