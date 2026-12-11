import { NextFunction, Request, Response } from 'express';
import * as riskEngineService from '../services/riskEngine.service';

export async function getConfig(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await riskEngineService.getRiskEngineSnapshot();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function patchRule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const updated = await riskEngineService.updateRiskRule(
      String(req.params.code),
      req.body,
      req.user!.id,
      req.ip
    );
    res.status(200).json({
      success: true,
      message: 'Risk rule updated',
      data: { rule: updated },
    });
  } catch (error) {
    next(error);
  }
}

export async function patchThresholds(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const updated = await riskEngineService.updateRiskThresholds(
      req.body,
      req.user!.id,
      req.ip
    );
    res.status(200).json({
      success: true,
      message: 'Risk thresholds updated',
      data: { config: updated },
    });
  } catch (error) {
    next(error);
  }
}
