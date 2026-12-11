import { Router } from 'express';
import { z } from 'zod';
import * as muleController from '../controllers/mule.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

router.use(authenticate);

router.get('/', muleController.listMulePatterns);
router.get(
  '/:customerId/evidence',
  validate({
    params: z.object({ customerId: z.string().trim().min(1) }),
  }),
  muleController.getCustomerMuleEvidence
);

export default router;
