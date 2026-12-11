import { z } from 'zod';

export const registerDeviceSchema = {
  body: z
    .object({
      customerId: z.string().trim().min(1, 'customerId is required'),
      fingerprintHash: z
        .string()
        .trim()
        .min(8, 'fingerprintHash must be at least 8 characters')
        .max(256),
      deviceName: z.string().trim().max(150).optional(),
      os: z.string().trim().max(100).optional(),
      browser: z.string().trim().max(100).optional(),
      isTrusted: z.boolean().optional(),
      publicKey: z
        .string()
        .trim()
        .refine(
          (val) => !/PRIVATE KEY/i.test(val),
          'Private keys are strictly forbidden; provide a PEM-encoded public key only'
        )
        .refine(
          (val) =>
            val.includes('-----BEGIN PUBLIC KEY-----') ||
            val.includes('-----BEGIN RSA PUBLIC KEY-----') ||
            val.includes('-----BEGIN EC PUBLIC KEY-----'),
          'publicKey must be a valid PEM-encoded public key'
        )
        .optional(),
      algorithm: z.string().trim().min(2).max(50).default('ECDSA-P256'),
    })
    .strict('Unexpected field in payload (private keys are never accepted)'),
};

export const verifyDeviceSchema = {
  body: z.object({
    deviceId: z.string().trim().min(1, 'deviceId is required'),
    challenge: z.string().min(1, 'challenge is required').max(4096),
    signatureBase64: z
      .string()
      .trim()
      .min(1, 'signatureBase64 is required')
      .max(4096),
  }),
};

export const customerDevicesParamSchema = {
  params: z.object({
    customerId: z.string().trim().min(1, 'customerId is required'),
  }),
};

export const deviceActivityParamSchema = {
  params: z.object({
    deviceId: z.string().trim().min(1, 'deviceId is required'),
  }),
};

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema.body>;
export type VerifyDeviceInput = z.infer<typeof verifyDeviceSchema.body>;
