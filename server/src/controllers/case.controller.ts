import { NextFunction, Request, Response } from 'express';
import * as caseService from '../services/case.service';
import { ApiError } from '../utils/ApiError';
import {
  AddCaseAttachmentInput,
  AddCaseFeedbackInput,
  AddCaseNoteInput,
  CreateCaseInput,
  ListCasesQuery,
  ReviewCaseInput,
  UpdateCaseInput,
} from '../validators/case.validator';

function getClientIp(req: Request): string | undefined {
  return (
    (req.headers['x-forwarded-for'] as string | undefined)
      ?.split(',')[0]
      ?.trim() || req.ip
  );
}

export async function listCases(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await caseService.listCases(
      req.query as unknown as ListCasesQuery
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function createCase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');

    const investigationCase = await caseService.createCase(
      req.body as CreateCaseInput,
      req.user.id,
      getClientIp(req)
    );
    res.status(201).json({
      success: true,
      message: 'Investigation case created successfully',
      data: { case: investigationCase },
    });
  } catch (error) {
    next(error);
  }
}

export async function getCaseById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const investigationCase = await caseService.getCaseById(
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      data: { case: investigationCase },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');

    const investigationCase = await caseService.updateCase(
      String(req.params.id),
      req.body as UpdateCaseInput,
      req.user.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: 'Investigation case updated successfully',
      data: { case: investigationCase },
    });
  } catch (error) {
    next(error);
  }
}

export async function addCaseNote(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');

    const note = await caseService.addCaseNote(
      String(req.params.id),
      req.body as AddCaseNoteInput,
      req.user.id
    );
    res.status(201).json({
      success: true,
      message: 'Investigation note added successfully',
      data: { note },
    });
  } catch (error) {
    next(error);
  }
}

export async function addCaseFeedback(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');

    const feedback = await caseService.addCaseFeedback(
      String(req.params.id),
      req.body as AddCaseFeedbackInput,
      req.user.id,
      getClientIp(req)
    );
    res.status(201).json({
      success: true,
      message: 'Investigator feedback recorded successfully',
      data: { feedback },
    });
  } catch (error) {
    next(error);
  }
}

export async function listAssignees(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const assignees = await caseService.listCaseAssignees();
    res.status(200).json({ success: true, data: { assignees } });
  } catch (error) {
    next(error);
  }
}

export async function addCaseAttachment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const result = await caseService.addCaseAttachment(
      String(req.params.id),
      req.body as AddCaseAttachmentInput,
      req.user.id,
      getClientIp(req)
    );
    res.status(201).json({
      success: true,
      message: 'Evidence reference attached to case',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function reviewCase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const updated = await caseService.reviewCase(
      String(req.params.id),
      req.body as ReviewCaseInput,
      req.user.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: 'Supervisor review recorded',
      data: { case: updated },
    });
  } catch (error) {
    next(error);
  }
}

export async function exportCaseReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const report = await caseService.buildCaseReport(
      String(req.params.id),
      req.user.id,
      getClientIp(req)
    );
    res.status(200).json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
}
