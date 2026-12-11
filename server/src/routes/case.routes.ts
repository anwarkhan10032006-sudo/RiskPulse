import { Role } from '@prisma/client';
import { Router } from 'express';
import * as caseController from '../controllers/case.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  addCaseFeedbackSchema,
  addCaseNoteSchema,
  caseIdParamSchema,
  createCaseSchema,
  listCasesSchema,
  updateCaseSchema,
} from '../validators/case.validator';

const router = Router();

router.use(authenticate);

router.get('/', validate(listCasesSchema), caseController.listCases);
router.post('/', validate(createCaseSchema), caseController.createCase);
router.get('/:id', validate(caseIdParamSchema), caseController.getCaseById);
router.patch(
  '/:id',
  authorize(Role.ADMIN, Role.INVESTIGATOR),
  validate(updateCaseSchema),
  caseController.updateCase
);
router.post(
  '/:id/notes',
  validate(addCaseNoteSchema),
  caseController.addCaseNote
);
router.post(
  '/:id/feedback',
  authorize(Role.ADMIN, Role.INVESTIGATOR),
  validate(addCaseFeedbackSchema),
  caseController.addCaseFeedback
);

export default router;
