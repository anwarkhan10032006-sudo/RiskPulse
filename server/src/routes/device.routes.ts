import { Router } from 'express';
import * as deviceController from '../controllers/device.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  customerDevicesParamSchema,
  deviceActivityParamSchema,
  registerDeviceSchema,
  verifyDeviceSchema,
} from '../validators/device.validator';

const router = Router();

router.use(authenticate);

router.post(
  '/register',
  validate(registerDeviceSchema),
  deviceController.registerDevice
);
router.post(
  '/verify',
  validate(verifyDeviceSchema),
  deviceController.verifyDeviceSignature
);
router.get(
  '/clusters/overview',
  deviceController.getDeviceClusters
);
router.get(
  '/:deviceId/activity',
  validate(deviceActivityParamSchema),
  deviceController.getDeviceActivity
);
router.get(
  '/:customerId',
  validate(customerDevicesParamSchema),
  deviceController.listCustomerDevices
);

export default router;
