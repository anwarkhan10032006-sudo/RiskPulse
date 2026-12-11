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

const saveSnapshotSchema = {
  params: networkCustomerParamSchema.params,
  body: z.object({
    title: z.string().trim().max(200).optional(),
    summary: z.string().trim().max(2000).optional(),
  }),
};

router.use(authenticate);

router.get('/', networkController.getDefaultNetwork);

router.get(
  '/:customerId/history',
  validate(networkCustomerParamSchema),
  networkController.listNetworkHistory
);

router.post(
  '/:customerId/history',
  validate(saveSnapshotSchema),
  networkController.saveNetworkSnapshot
);

router.get(
  '/:customerId/export',
  validate(networkCustomerParamSchema),
  networkController.exportNetworkReport
);

router.get(
  '/:customerId',
  validate(networkCustomerParamSchema),
  networkController.getCustomerNetwork
);

export default router;
