import { NextFunction, Request, Response } from 'express';
import * as simulatorService from '../services/simulator.service';
import { ApiError } from '../utils/ApiError';

export async function listScenarios(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await simulatorService.listSimulationScenariosAndHistory();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function runScenario(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const result = await simulatorService.executeSimulationScenario(
      req.body.scenarioCode,
      req.user.id,
      req.ip
    );
    res.status(201).json({
      success: true,
      message: 'Fraud attack simulation executed through live RiskPulse pipeline',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
