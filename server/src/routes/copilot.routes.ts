import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as copilotController from '../controllers/copilot.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const copilotQuerySchema = {
  body: z.object({
    prompt: z.string().trim().min(2, 'Prompt is required').max(2000),
    caseId: z.string().trim().min(1).optional(),
    customerId: z.string().trim().min(1).optional(),
    transactionId: z.string().trim().min(1).optional(),
  }),
};

router.use(authenticate);
router.use(authorize(Role.ADMIN, Role.INVESTIGATOR));

router.post(
  '/query',
  validate(copilotQuerySchema),
  copilotController.queryCopilot
);

export default router;
