import { Role } from '@prisma/client';
import { Router } from 'express';
import * as alertController from '../controllers/alert.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  alertHistorySchema,
  alertIdParamSchema,
  listAlertsSchema,
  resolveAlertSchema,
} from '../validators/alert.validator';

const router = Router();

router.use(authenticate);

router.get('/', validate(listAlertsSchema), alertController.listAlerts);
router.get(
  '/history',
  validate(alertHistorySchema),
  alertController.listAlertHistory
);
router.get('/:id', validate(alertIdParamSchema), alertController.getAlertById);
router.patch(
  '/:id/acknowledge',
  authorize(Role.ADMIN, Role.INVESTIGATOR, Role.ANALYST),
  validate(alertIdParamSchema),
  alertController.acknowledgeAlert
);
router.patch(
  '/:id/resolve',
  authorize(Role.ADMIN, Role.INVESTIGATOR),
  validate(resolveAlertSchema),
  alertController.resolveAlert
);

export default router;
