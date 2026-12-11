import { Role } from '@prisma/client';
import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN, Role.INVESTIGATOR, Role.ANALYST));

router.get('/overview', analyticsController.getOverview);

export default router;
