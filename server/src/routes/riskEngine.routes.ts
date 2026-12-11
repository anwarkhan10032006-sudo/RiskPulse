import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as riskEngineController from '../controllers/riskEngine.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const updateRuleSchema = {
  params: z.object({
    code: z.string().trim().min(1),
  }),
  body: z.object({
    enabled: z.boolean().optional(),
    weight: z.coerce.number().int().min(0).max(50).optional(),
    threshold: z.coerce.number().min(0).optional(),
  }),
};

const updateThresholdsSchema = {
  body: z.object({
    alertThreshold: z.coerce.number().int().min(10).max(95).optional(),
    flagThreshold: z.coerce.number().int().min(10).max(95).optional(),
    blockThreshold: z.coerce.number().int().min(20).max(100).optional(),
    modelVersion: z.string().trim().min(1).max(32).optional(),
  }),
};

router.use(authenticate);

router.get('/config', riskEngineController.getConfig);
router.patch(
  '/rules/:code',
  authorize(Role.ADMIN, Role.INVESTIGATOR),
  validate(updateRuleSchema),
  riskEngineController.patchRule
);
router.patch(
  '/thresholds',
  authorize(Role.ADMIN),
  validate(updateThresholdsSchema),
  riskEngineController.patchThresholds
);

export default router;
