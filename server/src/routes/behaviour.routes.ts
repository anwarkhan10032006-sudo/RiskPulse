import { Router } from 'express';
import * as behaviourController from '../controllers/behaviour.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  behaviourCustomerParamSchema,
  getBehaviourEventsSchema,
  ingestBehaviourEventsSchema,
} from '../validators/behaviour.validator';

const router = Router();

router.use(authenticate);

router.post(
  '/events',
  validate(ingestBehaviourEventsSchema),
  behaviourController.ingestBehaviourEvents
);
router.get(
  '/:customerId/analysis',
  validate(behaviourCustomerParamSchema),
  behaviourController.analyzeCustomerBehaviour
);
router.get(
  '/:customerId',
  validate(getBehaviourEventsSchema),
  behaviourController.getCustomerBehaviourEvents
);

export default router;
