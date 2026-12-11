import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as copilotController from '../controllers/copilot.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const copilotQuerySchema = {
  body: z
    .object({
      message: z
        .string()
        .trim()
        .min(1, 'Message cannot be empty')
        .max(1500, 'Message cannot exceed 1500 characters')
        .optional(),
      prompt: z
        .string()
        .trim()
        .min(1, 'Message cannot be empty')
        .max(1500, 'Message cannot exceed 1500 characters')
        .optional(),
      conversationId: z.string().trim().min(1).max(120).optional(),
    })
    .refine((data) => Boolean(data.message || data.prompt), {
      message: 'Message is required',
      path: ['message'],
    }),
};

router.use(authenticate);
router.use(authorize(Role.ADMIN, Role.INVESTIGATOR));

router.post(
  '/query',
  validate(copilotQuerySchema),
  copilotController.queryCopilot
);

router.delete(
  '/conversations/:conversationId',
  copilotController.clearConversation
);

router.post('/clear', copilotController.clearConversation);

export default router;
