import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as simulatorController from '../controllers/simulator.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();

const runScenarioSchema = {
  body: z.object({
    scenarioCode: z.enum([
      'ACCOUNT_TAKEOVER',
      'COORDINATED_MULTI_ACCOUNT',
      'MONEY_MULE_CHAIN',
      'SUSPICIOUS_BENEFICIARY_MOD',
      'RAPID_VELOCITY',
      'SHARED_DEVICE_ACROSS_ACCOUNTS',
    ]),
  }),
};

router.use(authenticate);
router.use(authorize(Role.ADMIN, Role.INVESTIGATOR));

router.get('/scenarios', simulatorController.listScenarios);
router.post('/run', validate(runScenarioSchema), simulatorController.runScenario);

export default router;
