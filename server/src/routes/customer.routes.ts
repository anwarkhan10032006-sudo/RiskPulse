import { Role } from '@prisma/client';
import { Router } from 'express';
import * as customerController from '../controllers/customer.controller';
import * as transactionController from '../controllers/transaction.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createBeneficiarySchema,
  createCustomerSchema,
  customerIdParamSchema,
  listCustomersSchema,
  updateCustomerSchema,
} from '../validators/customer.validator';
import { customerTransactionsSchema } from '../validators/transaction.validator';

const router = Router();

router.use(authenticate);

router.post('/', validate(createCustomerSchema), customerController.createCustomer);
router.get('/', validate(listCustomersSchema), customerController.listCustomers);
router.get(
  '/:id',
  validate(customerIdParamSchema),
  customerController.getCustomerById
);
router.patch(
  '/:id',
  authorize(Role.ADMIN, Role.INVESTIGATOR),
  validate(updateCustomerSchema),
  customerController.updateCustomer
);
router.get(
  '/:id/activity',
  validate(customerIdParamSchema),
  customerController.getCustomerActivity
);
router.get(
  '/:id/risk',
  validate(customerIdParamSchema),
  customerController.getCustomerRisk
);
router.get(
  '/:id/transactions',
  validate(customerTransactionsSchema),
  transactionController.getCustomerTransactions
);
router.post(
  '/:id/beneficiaries',
  validate(createBeneficiarySchema),
  customerController.addBeneficiary
);

export default router;
