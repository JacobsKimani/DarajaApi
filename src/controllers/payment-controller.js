import {
  createPayment as createPaymentService,
  getPayment,
  queryPayment,
} from '../services/payment-service.js';

export async function create(req, res, next) {
  try {
    const payment = await createPaymentService(req.body);
    return res.status(202).json({
      paymentId: payment.id,
      status: payment.status,
      message: payment.resultDescription,
    });
  } catch (error) {
    return next(error);
  }
}

export async function query(req, res, next) {
  try {
    const result = await queryPayment(req.params.id);
    if (!result) {
      return res.status(404).json({
        error: 'Payment was not found. It may have expired after a server restart.',
      });
    }
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function get(req, res, next) {
  try {
    const payment = await getPayment(req.params.id);
    if (!payment) {
      return res.status(404).json({
        error: 'Payment was not found. It may have expired after a server restart.',
      });
    }
    return res.json(payment);
  } catch (error) {
    return next(error);
  }
}
