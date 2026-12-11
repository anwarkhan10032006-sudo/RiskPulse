import { NextFunction, Request, Response } from 'express';
import * as muleService from '../services/mule.service';

export async function listMulePatterns(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customerId =
      typeof req.query.customerId === 'string' && req.query.customerId.trim()
        ? req.query.customerId.trim()
        : undefined;
    const data = await muleService.analyzeMulePatterns(customerId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerMuleEvidence(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await muleService.analyzeMulePatterns(
      String(req.params.customerId)
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
