import { NextFunction, Request, Response } from 'express';
import * as networkService from '../services/network.service';

export async function getCustomerNetwork(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const graph = await networkService.getCustomerNetwork(
      String(req.params.customerId)
    );
    res.status(200).json({
      success: true,
      data: graph,
    });
  } catch (error) {
    next(error);
  }
}
