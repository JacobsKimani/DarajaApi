const PHONE_PATTERN = /^254[17]\d{8}$/;
const TRANSACTION_TYPES = new Set([
  'CustomerPayBillOnline',
  'CustomerBuyGoodsOnline',
]);

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function normalizePhoneNumber(value) {
  if (typeof value !== 'string') {
    throw new ValidationError('Enter a Kenyan M-Pesa phone number.');
  }

  const compact = value.trim().replace(/[\s()-]/g, '');
  let normalized;

  if (/^0[17]\d{8}$/.test(compact)) {
    normalized = `254${compact.slice(1)}`;
  } else if (/^\+?254[17]\d{8}$/.test(compact)) {
    normalized = compact.replace(/^\+/, '');
  } else {
    throw new ValidationError('Use a Kenyan mobile number, for example 0712345678 or 254712345678.');
  }

  if (!PHONE_PATTERN.test(normalized)) {
    throw new ValidationError('Use a Kenyan mobile number, for example 0712345678 or 254712345678.');
  }

  return normalized;
}

export function validatePaymentInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Payment details are required.');
  }

  const amount = Number(input.amount);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    throw new ValidationError('Amount must be a whole number greater than zero.');
  }

  const accountReference = typeof input.accountReference === 'string'
    ? input.accountReference.trim()
    : '';
  if (!accountReference) {
    throw new ValidationError('Account reference is required.');
  }

  const transactionDesc = typeof input.transactionDesc === 'string'
    ? input.transactionDesc.trim()
    : '';
  if (transactionDesc.length > 13) {
    throw new ValidationError('Description must be 13 characters or fewer.');
  }

  const transactionType = input.transactionType;
  if (!TRANSACTION_TYPES.has(transactionType)) {
    throw new ValidationError('Choose Pay Bill or Buy Goods.');
  }

  return {
    amount,
    phoneNumber: normalizePhoneNumber(input.phoneNumber),
    accountReference,
    transactionDesc,
    transactionType,
  };
}

export function parseStkCallback(body) {
  const callback = body && body.Body && body.Body.stkCallback;
  if (!callback || typeof callback.CheckoutRequestID !== 'string') {
    throw new ValidationError('M-Pesa callback is missing its checkout request ID.');
  }

  const resultCode = Number(callback.ResultCode);
  if (!Number.isInteger(resultCode)) {
    throw new ValidationError('M-Pesa callback is missing a valid result code.');
  }

  const metadataItems = callback.CallbackMetadata && callback.CallbackMetadata.Item;
  const metadata = Array.isArray(metadataItems)
    ? Object.fromEntries(metadataItems
      .filter((item) => item && typeof item.Name === 'string')
      .map((item) => [item.Name, item.Value]))
    : {};

  return {
    checkoutRequestId: callback.CheckoutRequestID,
    merchantRequestId: callback.MerchantRequestID || null,
    resultCode,
    resultDescription: callback.ResultDesc || '',
    status: resultCode === 0 ? 'paid' : 'failed',
    receiptNumber: typeof metadata.MpesaReceiptNumber === 'string'
      ? metadata.MpesaReceiptNumber
      : null,
    transactionDate: metadata.TransactionDate || null,
    phoneNumber: metadata.PhoneNumber ? String(metadata.PhoneNumber) : null,
    paidAmount: metadata.Amount === undefined ? null : Number(metadata.Amount),
  };
}
