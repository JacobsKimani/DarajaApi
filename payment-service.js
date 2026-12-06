import crypto from 'node:crypto';
import { createCallbackUrl, getShortCode, requiredEnv } from '../utils/mpesa-config.js';
import { parseStkCallback, validatePaymentInput } from '../utils/payment.js';
import { createTimestamp, postDaraja } from './daraja-service.js';

export const payments = new Map();

export async function createPayment(input) {
  const details = validatePaymentInput(input);
  const shortcode = getShortCode();
  const passkey = requiredEnv('MPESA_PASSKEY');
  const timestamp = createTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
  const requestBody = {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: details.transactionType,
    Amount: details.amount,
    PartyA: details.phoneNumber,
    PartyB: shortcode,
    PhoneNumber: details.phoneNumber,
    CallBackURL: createCallbackUrl(),
    AccountReference: details.accountReference,
  };
  if (details.transactionDesc) {
    requestBody.TransactionDesc = details.transactionDesc;
  }

  const result = await postDaraja(
    '/mpesa/stkpush/v1/processrequest',
    requestBody,
    'STK Push request',
  );
  if (String(result.ResponseCode) !== '0' || !result.CheckoutRequestID) {
    throw new Error(result.ResponseDescription || 'Safaricom did not accept the STK Push request.');
  }

  const payment = {
    id: crypto.randomUUID(),
    checkoutRequestId: result.CheckoutRequestID,
    merchantRequestId: result.MerchantRequestID || null,
    phoneNumber: details.phoneNumber,
    amount: details.amount,
    accountReference: details.accountReference,
    status: 'pending',
    resultDescription: result.ResponseDescription || 'STK Push sent; waiting for customer confirmation.',
    receiptNumber: null,
    createdAt: new Date().toISOString(),
  };
  payments.set(payment.id, payment);
  return payment;
}

export async function queryPayment(id) {
  const payment = payments.get(id);
  if (!payment) {
    return null;
  }
  if (payment.status !== 'pending') {
    return {
      paymentId: payment.id,
      status: payment.status,
      receiptNumber: payment.receiptNumber,
      message: payment.resultDescription,
    };
  }

  const shortcode = getShortCode();
  const timestamp = createTimestamp();
  const password = Buffer.from(
    `${shortcode}${requiredEnv('MPESA_PASSKEY')}${timestamp}`,
  ).toString('base64');
  const result = await postDaraja('/mpesa/stkpushquery/v1/query', {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: timestamp,
    CheckoutRequestID: payment.checkoutRequestId,
  }, 'STK Push query');
  if (String(result.ResponseCode) !== '0') {
    throw new Error(result.ResponseDescription || 'Safaricom did not accept the status query.');
  }

  return {
    paymentId: payment.id,
    status: payment.status,
    queryAccepted: true,
    message: result.ResponseDescription || 'Status query accepted; awaiting the payment callback.',
  };
}

export function getPayment(id) {
  const payment = payments.get(id);
  if (!payment) {
    return null;
  }
  return {
    paymentId: payment.id,
    amount: payment.amount,
    status: payment.status,
    resultDescription: payment.resultDescription,
    receiptNumber: payment.receiptNumber,
    createdAt: payment.createdAt,
  };
}

export function processPaymentCallback(body) {
  const result = parseStkCallback(body);
  const payment = [...payments.values()].find(
    (item) => item.checkoutRequestId === result.checkoutRequestId,
  );
  if (!payment) {
    return false;
  }

  Object.assign(payment, {
    status: result.status,
    resultDescription: result.resultDescription,
    receiptNumber: result.receiptNumber,
    transactionDate: result.transactionDate,
  });
  return true;
}
