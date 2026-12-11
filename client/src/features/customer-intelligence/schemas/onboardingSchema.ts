import { z } from "zod";

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const onboardingFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full legal name must be at least 2 characters.")
    .max(120, "Full name is too long."),
  email: z
    .string()
    .trim()
    .email("Enter a valid customer email address.")
    .max(160, "Email address is too long."),
  phone: z
    .string()
    .trim()
    .regex(
      /^\+?[0-9\s\-()]{8,20}$/,
      "Enter a valid international or domestic phone number (8-20 digits).",
    ),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.")
    .refine((value) => {
      const dob = Date.parse(value);
      if (Number.isNaN(dob)) return false;
      const ageYears = (Date.now() - dob) / (365.25 * 24 * 60 * 60 * 1000);
      return ageYears >= 18 && ageYears <= 120;
    }, "Customer must be at least 18 years old."),
  country: z
    .string()
    .trim()
    .min(2, "Specify country of residence.")
    .max(80, "Country name is too long."),
  accountType: z.enum(["checking", "savings", "business_basic", "wealth"]),
  monthlyVolumeTier: z.enum([
    "under_5k",
    "5k_to_25k",
    "25k_to_100k",
    "over_100k",
  ]),
  documentType: z.enum(["passport", "national_id", "drivers_license"]),
  documentFileName: z
    .string()
    .trim()
    .min(1, "Upload an identity document to compute its verification digest."),
  documentMimeType: z
    .string()
    .refine(
      (mime) =>
        (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(mime),
      "Document must be JPEG, PNG, or PDF.",
    ),
  documentFileSizeBytes: z
    .number()
    .int()
    .positive("Identity document file cannot be empty.")
    .max(
      MAX_DOCUMENT_SIZE_BYTES,
      "Identity document must not exceed 5 MB.",
    ),
  documentDigestSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/i, "Document SHA-256 digest is invalid."),
  formDurationSeconds: z.number().nonnegative(),
});

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name is too long."),
  email: z
    .string()
    .trim()
    .email("Enter a valid customer email address."),
  phone: z
    .string()
    .trim()
    .regex(
      /^\+?[0-9\s\-()]{8,20}$/,
      "Enter a valid phone number (8-20 characters).",
    ),
  accountStatus: z.enum(["active", "under_review", "restricted", "suspended"]),
  verificationStatus: z.enum([
    "not_started",
    "pending_documents",
    "under_review",
    "verified",
    "flagged",
  ]),
});
