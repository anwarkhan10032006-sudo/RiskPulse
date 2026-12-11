import { NextFunction, Request, Response } from 'express';
import * as copilotService from '../services/copilot.service';
import { ApiError } from '../utils/ApiError';

export async function queryCopilot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const result = await copilotService.runGroundedCopilotQuery(
      req.body,
      req.user.id,
      req.ip
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
