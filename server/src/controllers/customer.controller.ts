import { NextFunction, Request, Response } from 'express';
import * as customerService from '../services/customer.service';
import * as identityVerificationService from '../services/identityVerification.service';
import {
  CreateBeneficiaryInput,
  CreateCustomerInput,
  EnrollReferenceFaceInput,
  ListCustomersQuery,
  UpdateCustomerInput,
  VerifyCustomerIdentityInput,
} from '../validators/customer.validator';

function getClientIp(req: Request): string | undefined {
  return (
    (req.headers['x-forwarded-for'] as string | undefined)
      ?.split(',')[0]
      ?.trim() || req.ip
  );
}

export async function createCustomer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customer = await customerService.createCustomer(
      req.body as CreateCustomerInput,
      req.user?.id,
      getClientIp(req)
    );
    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function listCustomers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await customerService.listCustomers(
      req.query as unknown as ListCustomersQuery
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customer = await customerService.getCustomerById(
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCustomer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customer = await customerService.updateCustomer(
      String(req.params.id),
      req.body as UpdateCustomerInput,
      req.user?.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: 'Customer updated successfully',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerActivity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const activity = await customerService.getCustomerActivity(
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      data: activity,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerRisk(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const risk = await customerService.getCustomerRisk(String(req.params.id));
    res.status(200).json({
      success: true,
      data: risk,
    });
  } catch (error) {
    next(error);
  }
}

export async function addBeneficiary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const beneficiary = await customerService.addBeneficiary(
      String(req.params.id),
      req.body as CreateBeneficiaryInput,
      req.user?.id,
      getClientIp(req)
    );
    res.status(201).json({
      success: true,
      message: 'Beneficiary added successfully',
      data: { beneficiary },
    });
  } catch (error) {
    next(error);
  }
}

export async function enrollReferenceFace(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as EnrollReferenceFaceInput;
    const result = await identityVerificationService.enrollReferenceFace(
      String(req.params.id),
      body.imageDataUrl,
      req.user?.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: result.enrolled
        ? 'Reference face photo verified and saved successfully'
        : 'Reference face photo did not pass quality checks',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyCustomerIdentity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as VerifyCustomerIdentityInput;
    const result = await identityVerificationService.verifyCustomerIdentity(
      String(req.params.id),
      body.probeImage,
      body.captureMode,
      req.user?.id,
      getClientIp(req)
    );
    res.status(200).json({
      success: true,
      message: 'Identity verification check completed',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
