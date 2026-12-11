import { NextFunction, Request, Response } from 'express';
import * as alertService from '../services/alert.service';
import { ApiError } from '../utils/ApiError';
import {
  AlertHistoryQuery,
  ListAlertsQuery,
  ResolveAlertInput,
} from '../validators/alert.validator';

function getClientIp(req: Request): string | undefined {
  return (
    (req.headers['x-forwarded-for'] as string | undefined)
      ?.split(',')[0]
      ?.trim() || req.ip
  );
}

export async function listAlerts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await alertService.listAlerts(
      req.query as unknown as ListAlertsQuery
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listAlertHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await alertService.listAlertHistory(
      req.query as unknown as AlertHistoryQuery
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAlertById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const alert = await alertService.getAlertById(String(req.params.id));
    res.status(200).json({
      success: true,
      data: { alert },
    });
  } catch (error) {
    next(error);
  }
}

export async function acknowledgeAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required');
    }

    const alert = await alertService.acknowledgeAlert(
      String(req.params.id),
      req.user.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: 'Alert acknowledged successfully',
      data: { alert },
    });
  } catch (error) {
    next(error);
  }
}

export async function resolveAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required');
    }

    const alert = await alertService.resolveAlert(
      String(req.params.id),
      req.body as ResolveAlertInput,
      req.user.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: 'Alert resolved successfully',
      data: { alert },
    });
  } catch (error) {
    next(error);
  }
}
