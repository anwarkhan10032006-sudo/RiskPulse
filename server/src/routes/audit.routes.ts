import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as auditController from '../controllers/audit.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN, Role.INVESTIGATOR));

router.get('/logs', auditController.listLogs);
router.get('/history', auditController.getRiskAndProfileHistory);
router.get('/retention', auditController.listRetentionPolicies);
router.patch(
  '/retention/:category',
  authorize(Role.ADMIN),
  validate({
    params: z.object({ category: z.string().trim().min(1) }),
    body: z.object({ retentionDays: z.coerce.number().int().min(7).max(3650) }),
  }),
  auditController.updateRetentionPolicy
);
router.get('/export', auditController.exportAuditReport);

export default router;
