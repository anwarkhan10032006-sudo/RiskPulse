import { z } from 'zod';

const FORBIDDEN_KEY_PATTERN = /(password|keystroke|typedtext|pin|cvv)/i;

function findForbiddenKeys(value: unknown, path = ''): string[] {
  if (value === null || value === undefined || typeof value !== 'object') {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, idx) =>
      findForbiddenKeys(item, `${path}[${idx}]`)
    );
  }

  const violations: string[] = [];
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const currentPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_KEY_PATTERN.test(key)) {
      violations.push(currentPath);
    }
    violations.push(...findForbiddenKeys(val, currentPath));
  }
  return violations;
}

const safeMetadataSchema = z
  .record(z.unknown())
  .superRefine((val, ctx) => {
    const violations = findForbiddenKeys(val, 'metadata');
    if (violations.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Forbidden sensitive keys detected: ${violations.join(', ')}. Never submit passwords, raw keystrokes, typedText, PINs, or CVVs.`,
      });
    }
  })
  .optional();

const singleBehaviourEventSchema = z
  .object({
    customerId: z.string().trim().min(1, 'customerId is required'),
    sessionId: z.string().trim().min(1).optional(),
    deviceId: z.string().trim().min(1).optional(),
    eventType: z.string().trim().min(1, 'eventType is required').max(100),
    actionCategory: z
      .string()
      .trim()
      .min(1, 'actionCategory is required')
      .max(100),
    durationMs: z.coerce.number().int().min(0).max(3_600_000).optional(),
    metadata: safeMetadataSchema,
    timestamp: z.coerce.date().optional(),
  })
  .strict('Unexpected field in behaviour event payload');

export const ingestBehaviourEventsSchema = {
  body: z
    .unknown()
    .superRefine((val, ctx) => {
      const violations = findForbiddenKeys(val);
      if (violations.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Forbidden sensitive keys detected: ${violations.join(', ')}. Never submit passwords, raw keystrokes, typedText, PINs, or CVVs.`,
        });
      }
    })
    .pipe(
      z.union([
        singleBehaviourEventSchema,
        z.array(singleBehaviourEventSchema).min(1).max(200),
        z.object({
          events: z.array(singleBehaviourEventSchema).min(1).max(200),
        }),
      ])
    ),
};

export const behaviourCustomerParamSchema = {
  params: z.object({
    customerId: z.string().trim().min(1, 'customerId is required'),
  }),
};

export const getBehaviourEventsSchema = {
  params: behaviourCustomerParamSchema.params,
  query: z.object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
  }),
};

export type SingleBehaviourEventInput = z.infer<
  typeof singleBehaviourEventSchema
>;
export type IngestBehaviourEventsInput = z.infer<
  typeof ingestBehaviourEventsSchema.body
>;
