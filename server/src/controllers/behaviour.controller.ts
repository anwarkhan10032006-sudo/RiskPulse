import { NextFunction, Request, Response } from 'express';
import * as behaviourService from '../services/behaviour.service';
import { IngestBehaviourEventsInput } from '../validators/behaviour.validator';

export async function ingestBehaviourEvents(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await behaviourService.ingestBehaviourEvents(
      req.body as IngestBehaviourEventsInput
    );
    res.status(201).json({
      success: true,
      message: `Ingested ${result.ingestedCount} behaviour event(s)`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerBehaviourEvents(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = Number(req.query.limit ?? 50);
    const events = await behaviourService.getCustomerBehaviourEvents(
      String(req.params.customerId),
      limit
    );
    res.status(200).json({
      success: true,
      data: { events },
    });
  } catch (error) {
    next(error);
  }
}

export async function analyzeCustomerBehaviour(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const analysis = await behaviourService.analyzeCustomerBehaviour(
      String(req.params.customerId)
    );
    res.status(200).json({
      success: true,
      data: analysis,
    });
  } catch (error) {
    next(error);
  }
}
