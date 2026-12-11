import { KycStatus, RiskLevel } from '@prisma/client';
import { z } from 'zod';

const profileFieldsSchema = z.object({
  address: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  occupation: z.string().trim().max(100).optional(),
  expectedMonthlyVolume: z.coerce.number().min(0).optional(),
  averageTransactionAmount: z.coerce.number().min(0).optional(),
  preferredCurrency: z.string().trim().min(3).max(10).optional(),
});

export const customerIdParamSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Customer ID is required'),
  }),
};

export const createCustomerSchema = {
  body: z
    .object({
      externalId: z.string().trim().min(1, 'externalId is required').max(100),
      fullName: z.string().trim().min(2, 'fullName is required').max(150),
      email: z.string().trim().email('Valid email is required').toLowerCase(),
      phone: z.string().trim().min(5, 'Phone number is required').max(30),
      kycStatus: z.nativeEnum(KycStatus).optional(),
      profile: profileFieldsSchema.optional(),
    })
    .merge(profileFieldsSchema),
};

export const listCustomersSchema = {
  query: z.object({
    search: z.string().trim().optional(),
    riskLevel: z.nativeEnum(RiskLevel).optional(),
    kycStatus: z.nativeEnum(KycStatus).optional(),
    isFlagged: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const updateCustomerSchema = {
  params: customerIdParamSchema.params,
  body: z
    .object({
      fullName: z.string().trim().min(2).max(150).optional(),
      email: z.string().trim().email().toLowerCase().optional(),
      phone: z.string().trim().min(5).max(30).optional(),
      kycStatus: z.nativeEnum(KycStatus).optional(),
      isFlagged: z.boolean().optional(),
      profile: profileFieldsSchema.optional(),
    })
    .merge(profileFieldsSchema),
};

export const createBeneficiarySchema = {
  params: customerIdParamSchema.params,
  body: z.object({
    name: z.string().trim().min(2, 'Beneficiary name is required').max(150),
    accountNumber: z
      .string()
      .trim()
      .min(4, 'Account number is required')
      .max(50),
    bankCode: z.string().trim().min(2, 'Bank code is required').max(30),
    relationship: z.string().trim().max(50).optional(),
    isVerified: z.boolean().optional(),
  }),
};

export const enrollReferenceFaceSchema = {
  params: customerIdParamSchema.params,
  body: z.object({
    imageDataUrl: z
      .string()
      .trim()
      .min(30, 'Reference face image data URL is required')
      .max(3_500_000, 'Image payload is too large'),
  }),
};

export const verifyCustomerIdentitySchema = {
  params: customerIdParamSchema.params,
  body: z.object({
    probeImage: z
      .string()
      .trim()
      .min(30, 'Verification image data URL is required')
      .max(3_500_000, 'Image payload is too large'),
    captureMode: z
      .enum(['LIVE_CAMERA', 'UPLOADED_PHOTO'])
      .default('UPLOADED_PHOTO'),
  }),
};

export type CreateCustomerInput = z.infer<typeof createCustomerSchema.body>;
export type ListCustomersQuery = z.infer<typeof listCustomersSchema.query>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema.body>;
export type CreateBeneficiaryInput = z.infer<
  typeof createBeneficiarySchema.body
>;
export type EnrollReferenceFaceInput = z.infer<
  typeof enrollReferenceFaceSchema.body
>;
export type VerifyCustomerIdentityInput = z.infer<
  typeof verifyCustomerIdentitySchema.body
>;
