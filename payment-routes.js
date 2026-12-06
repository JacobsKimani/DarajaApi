import { Router } from 'express';
import * as paymentController from '../controllers/payment-controller.js';

const router = Router();

router.post('/', paymentController.create);
router.get('/:id', paymentController.get);
router.post('/:id/query', paymentController.query);

export default router;
