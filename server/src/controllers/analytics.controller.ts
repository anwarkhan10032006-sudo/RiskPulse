import { NextFunction, Request, Response } from 'express';
import * as analyticsService from '../services/analytics.service';

export async function getOverview(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await analyticsService.getAdvancedAnalyticsOverview();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
