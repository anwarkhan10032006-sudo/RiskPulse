import { NextFunction, Request, Response } from 'express';
import * as networkService from '../services/network.service';

export async function getDefaultNetwork(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rootId = await networkService.getDefaultNetworkRootCustomerId();
    const graph = await networkService.getCustomerNetwork(rootId, { depth: 2 });
    res.status(200).json({
      success: true,
      data: graph,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerNetwork(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const depth = req.query.depth ? Number(req.query.depth) : 1;
    const expandIds = req.query.expand
      ? String(req.query.expand)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const graph = await networkService.getCustomerNetwork(
      String(req.params.customerId),
      { depth, expandCustomerIds: expandIds }
    );
    res.status(200).json({
      success: true,
      data: graph,
    });
  } catch (error) {
    next(error);
  }
}

export async function listNetworkHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await networkService.listNetworkHistory(
      String(req.params.customerId)
    );
    res.status(200).json({
      success: true,
      data: { items },
    });
  } catch (error) {
    next(error);
  }
}

export async function saveNetworkSnapshot(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const snapshot = await networkService.saveNetworkHistorySnapshot(
      String(req.params.customerId),
      req.user!.id,
      req.body ?? {},
      req.ip
    );
    res.status(201).json({
      success: true,
      message: 'Network investigation snapshot saved',
      data: { snapshot },
    });
  } catch (error) {
    next(error);
  }
}

export async function exportNetworkReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const report = await networkService.buildNetworkExportReport(
      String(req.params.customerId),
      req.user!.id,
      format,
      req.ip
    );
    res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    next(error);
  }
}
