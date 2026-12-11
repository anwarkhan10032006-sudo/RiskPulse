import { Router } from 'express';
import { z } from 'zod';
import * as dashboardController from '../controllers/dashboard.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const trendsQuerySchema = {
  query: z.object({
    days: z.coerce.number().int().min(1).max(90).default(7),
  }),
};

router.use(authenticate);

router.get('/overview', dashboardController.getOverview);
router.get('/risk-distribution', dashboardController.getRiskDistribution);
router.get(
  '/transaction-trends',
  validate(trendsQuerySchema),
  dashboardController.getTransactionTrends
);
router.get('/recent-alerts', dashboardController.getRecentAlerts);
router.get('/activity', dashboardController.getRecentActivity);

export default router;
