import { NextFunction, Request, Response } from 'express';
import * as deviceService from '../services/device.service';
import {
  RegisterDeviceInput,
  VerifyDeviceInput,
} from '../validators/device.validator';

export async function registerDevice(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const device = await deviceService.registerDevice(
      req.body as RegisterDeviceInput
    );
    res.status(201).json({
      success: true,
      message: 'Device registered successfully',
      data: { device },
    });
  } catch (error) {
    next(error);
  }
}

export async function listCustomerDevices(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const devices = await deviceService.listCustomerDevices(
      String(req.params.customerId)
    );
    res.status(200).json({
      success: true,
      data: { devices },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyDeviceSignature(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await deviceService.verifyDeviceSignature(
      req.body as VerifyDeviceInput
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDeviceActivity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const activity = await deviceService.getDeviceActivity(
      String(req.params.deviceId)
    );
    res.status(200).json({
      success: true,
      data: activity,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDeviceClusters(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await deviceService.getCrossCustomerDeviceClusters();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}
