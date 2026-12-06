import { Router } from 'express';
import * as hakikishaController from '../controllers/hakikisha-controller.js';
import { requireInternalApiKey, requireSafaricomIp } from '../utils/security.js';

const router = Router();

router.post('/b2c-hakikisha', requireInternalApiKey, hakikishaController.b2cHakikisha);
router.post('/c2b-hakikisha/oauth/token', requireSafaricomIp, hakikishaController.c2bToken);
router.post('/c2b-hakikisha/validate', requireSafaricomIp, hakikishaController.validateC2B);
router.put(
  '/c2b-hakikisha/accounts/:accountNumber',
  requireInternalApiKey,
  hakikishaController.upsertC2BAccount,
);
router.delete(
  '/c2b-hakikisha/accounts/:accountNumber',
  requireInternalApiKey,
  hakikishaController.removeC2BAccount,
);

export default router;
