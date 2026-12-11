import { NextFunction, Request, Response } from 'express';
import * as dashboardService from '../services/dashboard.service';

export async function getOverview(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const overview = await dashboardService.getDashboardOverview();
    res.status(200).json({
      success: true,
      data: overview,
    });
  } catch (error) {
    next(error);
  }
}

export async function getRiskDistribution(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const distribution = await dashboardService.getRiskDistribution();
    res.status(200).json({
      success: true,
      data: distribution,
    });
  } catch (error) {
    next(error);
  }
}

export async function getTransactionTrends(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const days = Number(req.query.days ?? 7);
    const trends = await dashboardService.getTransactionTrends(days);
    res.status(200).json({
      success: true,
      data: trends,
    });
  } catch (error) {
    next(error);
  }
}

export async function getRecentAlerts(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const alerts = await dashboardService.getRecentAlerts();
    res.status(200).json({
      success: true,
      data: { alerts },
    });
  } catch (error) {
    next(error);
  }
}

export async function getRecentActivity(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const activity = await dashboardService.getRecentActivity();
    res.status(200).json({
      success: true,
      data: { activity },
    });
  } catch (error) {
    next(error);
  }
}
