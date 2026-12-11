import { Router } from 'express';
import * as transactionController from '../controllers/transaction.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createTransactionSchema,
  listTransactionsSchema,
  transactionIdParamSchema,
} from '../validators/transaction.validator';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  validate(createTransactionSchema),
  transactionController.ingestTransaction
);
router.get(
  '/',
  validate(listTransactionsSchema),
  transactionController.listTransactions
);
router.get(
  '/:id',
  validate(transactionIdParamSchema),
  transactionController.getTransactionById
);

export default router;
