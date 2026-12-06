import { Router } from 'express';
import { mpesaCallback } from '../controllers/callback-controller.js';

const router = Router();

router.post('/callback', mpesaCallback);

export default router;
