import { NextFunction, Request, Response } from 'express';
import * as copilotService from '../services/copilot.service';
import { ApiError } from '../utils/ApiError';

export async function queryCopilot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required');
    }

    const message: string = req.body.message ?? req.body.prompt;
    const result = await copilotService.runGeminiCopilotQuery(
      {
        message,
        conversationId: req.body.conversationId,
      },
      { id: req.user.id, role: req.user.role },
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

export async function clearConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required');
    }

    const conversationId =
      (req.params.conversationId ? String(req.params.conversationId) : undefined) ??
      (typeof req.body?.conversationId === 'string'
        ? req.body.conversationId
        : undefined);

    copilotService.clearCopilotConversation(req.user.id, conversationId);

    res.status(200).json({
      success: true,
      message: 'Conversation cleared',
    });
  } catch (error) {
    next(error);
  }
}
