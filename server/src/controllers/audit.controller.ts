import { NextFunction, Request, Response } from 'express';
import * as auditService from '../services/audit.service';
import { ApiError } from '../utils/ApiError';

export async function listLogs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await auditService.listAuditTrail({
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      entityType:
        typeof req.query.entityType === 'string' ? req.query.entityType : undefined,
      userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 30,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getRiskAndProfileHistory(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await auditService.getRiskAndProfileHistory();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function listRetentionPolicies(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const policies = await auditService.ensureRetentionPolicies();
    res.status(200).json({ success: true, data: { policies } });
  } catch (error) {
    next(error);
  }
}

export async function updateRetentionPolicy(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const policy = await auditService.updateRetentionPolicy(
      String(req.params.category),
      Number(req.body.retentionDays),
      req.user.id,
      req.ip
    );
    res.status(200).json({
      success: true,
      message: 'Retention policy updated',
      data: { policy },
    });
  } catch (error) {
    next(error);
  }
}

export async function exportAuditReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const report = await auditService.exportComplianceBundle(
      format,
      req.user.id,
      req.ip
    );
    res.status(200).json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
}
