import crypto from 'node:crypto';
import { createCallbackUrl, getPartyB, getShortCode, requiredEnv } from '../utils/mpesa-config.js';
import { parseStkCallback, validatePaymentInput } from '../utils/payment.js';
import { createTimestamp, postDaraja } from './daraja-service.js';
import {
  findStkTransactionById,
  saveStkTransaction,
  updateStkTransactionResult,
} from './database-service.js';

export const payments = new Map();

export async function createPayment(input) {
  const details = validatePaymentInput(input);
  const shortcode = getShortCode();
  const partyB = getPartyB(details.transactionType, shortcode);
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
    PartyB: partyB,
    PhoneNumber: details.phoneNumber,
    CallBackURL: createCallbackUrl(),
    AccountReference: details.accountReference,
    TransactionDesc: details.transactionDesc || 'Payment',
  };

  const result = await postDaraja(
    '/mpesa/stkpush/v1/processrequest',
    requestBody,
    'STK Push request',
  );
  if (String(result.ResponseCode) !== '0' || !result.CheckoutRequestID) {
    throw new Error(result.ResponseDescription || 'Safaricom did not accept the STK Push request.');
  }
  console.log(`STK Push accepted by Daraja: checkoutRequestId=${result.CheckoutRequestID}`);

  const payment = await saveStkTransaction({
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
  });
  payments.set(payment.id, payment);
  return payment;
}

export async function queryPayment(id) {
  const payment = payments.get(id) || await findStkTransactionById(id);
  if (!payment) {
    return null;
  }
  payments.set(payment.id, payment);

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
  let result;
  try {
    result = await postDaraja('/mpesa/stkpushquery/v1/query', {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: payment.checkoutRequestId,
    }, 'STK Push query');
  } catch (error) {
    const status = error && typeof error === 'object' ? error.status : undefined;
    const errorCode = error && typeof error === 'object' ? String(error.errorCode || '') : '';
    const message = error instanceof Error ? error.message : String(error);
    if (errorCode === '500.001.1001' || /being processed/i.test(message)) {
      return {
        paymentId: payment.id,
        status: payment.status,
        queryAccepted: false,
        message: 'Transaction is still being processed by Safaricom. Approve the prompt on your phone or wait for the callback.',
      };
    }
    if (status === 500 || status === 502 || status === 503 || status === 504 || errorCode.startsWith('500.')) {
      return {
        paymentId: payment.id,
        status: payment.status,
        queryAccepted: false,
        message: 'Safaricom status check is temporarily unavailable. Still waiting for the payment callback.',
      };
    }
    throw error;
  }
  if (String(result.ResponseCode) !== '0') {
    throw new Error(result.ResponseDescription || 'Safaricom did not accept the status query.');
  }

  if (result.ResultCode !== undefined && String(result.ResultCode) !== '0') {
    const failed = await updateStkTransactionResult(payment.checkoutRequestId, {
      status: 'failed',
      resultCode: result.ResultCode,
      resultDescription: result.ResultDesc || 'The payment was not completed.',
      receiptNumber: null,
    });
    if (failed) {
      payments.set(failed.id, failed);
    }
    return {
      paymentId: payment.id,
      status: 'failed',
      resultCode: String(result.ResultCode),
      message: result.ResultDesc || 'The payment was not completed.',
    };
  }

  return {
    paymentId: payment.id,
    status: payment.status,
    queryAccepted: true,
    message: result.ResultDesc || result.ResponseDescription || 'Status query accepted; awaiting the payment callback.',
  };
}

export async function getPayment(id) {
  const payment = await findStkTransactionById(id) || payments.get(id);
  if (!payment) {
    return null;
  }
  payments.set(payment.id, payment);
  return {
    paymentId: payment.id,
    amount: payment.amount,
    status: payment.status,
    resultDescription: payment.resultDescription,
    receiptNumber: payment.receiptNumber,
    createdAt: payment.createdAt,
  };
}

export async function processPaymentCallback(body) {
  const result = parseStkCallback(body);
  const updated = await updateStkTransactionResult(result.checkoutRequestId, result);
  if (!updated) {
    const inMemory = [...payments.values()].find(
      (item) => item.checkoutRequestId === result.checkoutRequestId,
    );
    if (!inMemory) {
      return false;
    }
    if (inMemory.status === 'pending') {
      Object.assign(inMemory, {
        status: result.status,
        resultDescription: result.resultDescription,
        receiptNumber: result.receiptNumber,
        transactionDate: result.transactionDate,
      });
    }
    return true;
  }

  payments.set(updated.id, updated);
  return true;
}
