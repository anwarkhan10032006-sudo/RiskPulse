import { Router } from 'express';
import { z } from 'zod';
import * as networkController from '../controllers/network.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const networkCustomerParamSchema = {
  params: z.object({
    customerId: z.string().trim().min(1, 'customerId is required'),
  }),
};

router.use(authenticate);

router.get(
  '/:customerId',
  validate(networkCustomerParamSchema),
  networkController.getCustomerNetwork
);

export default router;
