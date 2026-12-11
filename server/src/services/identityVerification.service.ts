import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { KycStatus, Prisma } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';

export type VerificationCheckStatus =
  | 'VERIFIED'
  | 'FAILED'
  | 'REVIEW_REQUIRED'
  | 'NOT_AVAILABLE';

export type CaptureMode = 'LIVE_CAMERA' | 'UPLOADED_PHOTO';

export interface VerificationDetailsPayload {
  captureMode: CaptureMode | 'ENROLLMENT';
  failedChecks: string[];
  inconclusiveChecks: string[];
  lightingNotes: string | null;
  occlusionNotes: string | null;
  passiveCueNotes: string | null;
  disclaimer: string;
  modelUsed: string;
  evaluatedAt: string;
}

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB raw binary limit
const MIN_IMAGE_BYTES = 80;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 45_000;

const VERIFICATION_DISCLAIMER =
  'AI facial comparison and passive single-frame presentation cues are probabilistic investigative indicators—not active 3D challenge-response liveness and never standalone legal proof of identity.';

interface ParsedImageDataUrl {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
  dataUrl: string;
  byteSize: number;
}

function parseAndValidateImageDataUrl(
  rawInput: string,
  fieldLabel: string
): ParsedImageDataUrl {
  const trimmed = rawInput.trim();
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(
    trimmed
  );
  if (!match) {
    throw new ApiError(
      400,
      `${fieldLabel} must be a valid base64 data URI of type image/jpeg, image/png, or image/webp.`
    );
  }

  const mimeType = match[1].toLowerCase() as
    | 'image/jpeg'
    | 'image/png'
    | 'image/webp';
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new ApiError(
      400,
      `${fieldLabel} must use JPEG, PNG, or WebP format.`
    );
  }

  const base64Data = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Data, 'base64');

  if (buffer.byteLength < MIN_IMAGE_BYTES) {
    throw new ApiError(400, `${fieldLabel} appears empty or corrupt.`);
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new ApiError(
      400,
      `${fieldLabel} exceeds the 2 MB maximum file size limit.`
    );
  }

  return {
    mimeType,
    base64Data,
    dataUrl: `data:${mimeType};base64,${base64Data}`,
    byteSize: buffer.byteLength,
  };
}

function resolveGeminiClient(): { ai: GoogleGenAI; model: string } {
  if (process.env.NODE_ENV !== 'production') {
    dotenv.config({
      path: path.resolve(__dirname, '../../.env'),
      override: true,
    });
  }

  const apiKey =
    process.env.GEMINI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new ApiError(
      503,
      'Gemini AI service is not configured on the server (missing GEMINI_API_KEY).'
    );
  }

  const model =
    process.env.GEMINI_MODEL?.trim() ||
    env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_MODEL;

  return {
    ai: new GoogleGenAI({ apiKey }),
    model,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new ApiError(
          504,
          'Identity verification timed out waiting for Gemini AI. Please try again.'
        )
      );
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

function mapGeminiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (/429|quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return new ApiError(
      429,
      'Gemini API quota exceeded or rate-limited. Please wait a moment or check your API key quota.'
    );
  }
  if (/API_KEY_INVALID|invalid api key|PERMISSION_DENIED|401|403/i.test(rawMessage)) {
    return new ApiError(
      502,
      'Gemini API key was rejected by Google AI. Verify GEMINI_API_KEY on the server.'
    );
  }

  return new ApiError(
    502,
    'Unable to complete AI image verification at the moment. Please try again.'
  );
}

async function generateStructuredJson<T>(params: {
  ai: GoogleGenAI;
  model: string;
  parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  >;
  schema: Record<string, unknown>;
  systemInstruction: string;
}): Promise<{ data: T; modelUsed: string }> {
  const candidateModels = Array.from(
    new Set([
      params.model,
      DEFAULT_GEMINI_MODEL,
      'gemini-2.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-4-hydrogen',
    ])
  );

  const invoke = async (modelName: string) =>
    withTimeout(
      params.ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts: params.parts }],
        config: {
          systemInstruction: params.systemInstruction,
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: params.schema,
        },
      }),
      GEMINI_TIMEOUT_MS
    );

  let response;
  let activeModel = candidateModels[0];
  let lastError: unknown;
  for (let idx = 0; idx < candidateModels.length; idx += 1) {
    const candidate = candidateModels[idx];
    try {
      response = await invoke(candidate);
      activeModel = candidate;
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const canFallback =
        /not found|404|unsupported model|503|unavailable|overloaded|high demand|500|internal/i.test(
          msg
        );
      if (canFallback && idx + 1 < candidateModels.length) {
        continue;
      }
      throw mapGeminiError(err);
    }
  }

  if (!response) {
    throw mapGeminiError(lastError);
  }

  const rawText = response.text?.trim() ?? '';
  if (!rawText) {
    throw new ApiError(
      502,
      'Gemini AI returned an empty verification response. Please try again.'
    );
  }

  try {
    const parsed = JSON.parse(rawText) as T;
    return { data: parsed, modelUsed: activeModel };
  } catch {
    throw new ApiError(
      502,
      'Gemini AI returned an unreadable verification payload. Please try again.'
    );
  }
}

interface EnrollmentAiOutput {
  faceDetected: boolean;
  faceCount: number;
  isClearAndUnobstructed: boolean;
  lightingNotes: string;
  occlusionNotes: string;
  failureReasons: string[];
  summary: string;
}

interface VerifyIdentityAiOutput {
  probeFaceDetected: boolean;
  probeFaceCount: number;
  faceMatchStatus: 'VERIFIED' | 'REVIEW_REQUIRED' | 'FAILED';
  faceMatchScore: number;
  passiveLivenessAssessment:
    | 'LIKELY_LIVE'
    | 'SUSPICIOUS_PRESENTATION'
    | 'INCONCLUSIVE';
  presentationCues: string;
  lightingNotes: string;
  occlusionNotes: string;
  failedChecks: string[];
  inconclusiveChecks: string[];
  summary: string;
}

export async function enrollReferenceFace(
  customerId: string,
  imageDataUrl: string,
  actorUserId?: string,
  ipAddress?: string
) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true,
      externalId: true,
      fullName: true,
      referenceFaceImage: true,
      kycStatus: true,
    },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const parsedImage = parseAndValidateImageDataUrl(
    imageDataUrl,
    'Reference face image'
  );
  const { ai, model } = resolveGeminiClient();

  const { data: analysis, modelUsed } =
    await generateStructuredJson<EnrollmentAiOutput>({
      ai,
      model,
      systemInstruction:
        'You are a strict bank KYC image quality inspector. Assess whether the uploaded image contains exactly one clear, real, unobstructed human face suitable as a customer reference photo. Never assume a non-face illustration, blank image, multiple faces, or heavily obscured face is valid.',
      parts: [
        {
          text: 'Inspect this customer reference photo for face enrollment. Return JSON indicating whether a single clear unobstructed human face is detected, exact face count, lighting notes, occlusion notes, any failure reasons, and a 1-2 sentence plain-English summary.',
        },
        {
          inlineData: {
            mimeType: parsedImage.mimeType,
            data: parsedImage.base64Data,
          },
        },
      ],
      schema: {
        type: Type.OBJECT,
        properties: {
          faceDetected: { type: Type.BOOLEAN },
          faceCount: { type: Type.INTEGER },
          isClearAndUnobstructed: { type: Type.BOOLEAN },
          lightingNotes: { type: Type.STRING },
          occlusionNotes: { type: Type.STRING },
          failureReasons: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          summary: { type: Type.STRING },
        },
        required: [
          'faceDetected',
          'faceCount',
          'isClearAndUnobstructed',
          'lightingNotes',
          'occlusionNotes',
          'failureReasons',
          'summary',
        ],
      },
    });

  const isValidReference =
    analysis.faceDetected &&
    analysis.faceCount === 1 &&
    analysis.isClearAndUnobstructed;

  const now = new Date();
  const failedChecks: string[] = [];
  const inconclusiveChecks: string[] = [];

  if (!analysis.faceDetected || analysis.faceCount === 0) {
    failedChecks.push('No clear human face was detected in the uploaded reference image.');
  } else if (analysis.faceCount > 1) {
    failedChecks.push(
      `Multiple faces (${analysis.faceCount}) were detected; reference photos must contain a single person.`
    );
  }
  if (analysis.faceDetected && !analysis.isClearAndUnobstructed) {
    failedChecks.push(
      'Face in the reference image is obstructed, blurry, or poorly framed.'
    );
  }
  for (const reason of analysis.failureReasons ?? []) {
    const clean = reason.trim();
    if (clean && !failedChecks.includes(clean)) {
      failedChecks.push(clean);
    }
  }

  if (isValidReference) {
    inconclusiveChecks.push(
      'Reference face enrolled; run a live verification check to complete face matching and liveness assessment.'
    );
  }

  const detailsPayload: VerificationDetailsPayload = {
    captureMode: 'ENROLLMENT',
    failedChecks,
    inconclusiveChecks,
    lightingNotes: analysis.lightingNotes?.trim() || null,
    occlusionNotes: analysis.occlusionNotes?.trim() || null,
    passiveCueNotes: null,
    disclaimer: VERIFICATION_DISCLAIMER,
    modelUsed,
    evaluatedAt: now.toISOString(),
  };

  const updatedCustomer = await prisma.$transaction(async (tx) => {
    const updated = await tx.customer.update({
      where: { id: customerId },
      data: isValidReference
        ? {
            referenceFaceImage: parsedImage.dataUrl,
            faceDetectionStatus: 'VERIFIED',
            faceMatchStatus: 'NOT_AVAILABLE',
            faceMatchScore: null,
            livenessStatus: 'NOT_AVAILABLE',
            verificationSummary:
              analysis.summary?.trim() ||
              'Single clear face detected and enrolled as the customer reference photo.',
            verificationDetailsJson:
              detailsPayload as unknown as Prisma.InputJsonValue,
          }
        : {
            faceDetectionStatus: 'FAILED',
            verificationSummary:
              analysis.summary?.trim() ||
              'Reference photo did not pass face detection quality checks.',
            verificationDetailsJson:
              detailsPayload as unknown as Prisma.InputJsonValue,
          },
      include: {
        profile: true,
        devices: { orderBy: { lastSeenAt: 'desc' } },
        beneficiaries: { orderBy: { addedAt: 'desc' } },
        riskAssessments: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId ?? null,
        action: isValidReference
          ? 'REFERENCE_FACE_ENROLLED'
          : 'REFERENCE_FACE_REJECTED',
        entityType: 'Customer',
        entityId: customerId,
        details: {
          externalId: customer.externalId,
          faceDetected: analysis.faceDetected,
          faceCount: analysis.faceCount,
          isClearAndUnobstructed: analysis.isClearAndUnobstructed,
          mimeType: parsedImage.mimeType,
          byteSize: parsedImage.byteSize,
          modelUsed,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });

  return {
    enrolled: isValidReference,
    customer: {
      ...updatedCustomer,
      hasReferenceFace: Boolean(updatedCustomer.referenceFaceImage),
    },
    analysis: {
      faceDetected: analysis.faceDetected,
      faceCount: analysis.faceCount,
      isClearAndUnobstructed: analysis.isClearAndUnobstructed,
      faceDetectionStatus: updatedCustomer.faceDetectionStatus,
      summary: updatedCustomer.verificationSummary,
      details: detailsPayload,
    },
  };
}

export async function verifyCustomerIdentity(
  customerId: string,
  probeImageDataUrl: string,
  captureMode: CaptureMode,
  actorUserId?: string,
  ipAddress?: string
) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true,
      externalId: true,
      fullName: true,
      referenceFaceImage: true,
      kycStatus: true,
    },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  if (!customer.referenceFaceImage) {
    throw new ApiError(
      400,
      'No reference face photo is enrolled for this customer. Please enroll a reference face first.'
    );
  }

  const referenceParsed = parseAndValidateImageDataUrl(
    customer.referenceFaceImage,
    'Stored reference face image'
  );
  const probeParsed = parseAndValidateImageDataUrl(
    probeImageDataUrl,
    'Verification capture image'
  );

  const { ai, model } = resolveGeminiClient();

  const { data: analysis, modelUsed } =
    await generateStructuredJson<VerifyIdentityAiOutput>({
      ai,
      model,
      systemInstruction:
        'You are an evidence-focused bank KYC visual verification assistant. Compare Image 1 (stored customer reference face) against Image 2 (newly captured verification image). Be strictly honest and conservative: never exaggerate similarity or claim certainty. Assess (1) whether a clear single human face is present in Image 2, (2) visual facial consistency between Image 1 and Image 2 with a 0-100 probabilistic similarity indicator, and (3) passive presentation cues in Image 2 (screen glare, moire patterns, printed photo edges, flat cutout artifacts, or unnatural lighting).',
      parts: [
        {
          text: `Image 1 is the enrolled reference face for customer ${customer.fullName} (${customer.externalId}). Image 2 is the new verification capture (captureMode: ${captureMode}). Evaluate face detection in Image 2, facial feature consistency between Image 1 and Image 2, and passive presentation cues in Image 2. Return strict JSON.`,
        },
        {
          inlineData: {
            mimeType: referenceParsed.mimeType,
            data: referenceParsed.base64Data,
          },
        },
        {
          inlineData: {
            mimeType: probeParsed.mimeType,
            data: probeParsed.base64Data,
          },
        },
      ],
      schema: {
        type: Type.OBJECT,
        properties: {
          probeFaceDetected: { type: Type.BOOLEAN },
          probeFaceCount: { type: Type.INTEGER },
          faceMatchStatus: {
            type: Type.STRING,
            enum: ['VERIFIED', 'REVIEW_REQUIRED', 'FAILED'],
          },
          faceMatchScore: { type: Type.NUMBER },
          passiveLivenessAssessment: {
            type: Type.STRING,
            enum: ['LIKELY_LIVE', 'SUSPICIOUS_PRESENTATION', 'INCONCLUSIVE'],
          },
          presentationCues: { type: Type.STRING },
          lightingNotes: { type: Type.STRING },
          occlusionNotes: { type: Type.STRING },
          failedChecks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          inconclusiveChecks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          summary: { type: Type.STRING },
        },
        required: [
          'probeFaceDetected',
          'probeFaceCount',
          'faceMatchStatus',
          'faceMatchScore',
          'passiveLivenessAssessment',
          'presentationCues',
          'lightingNotes',
          'occlusionNotes',
          'failedChecks',
          'inconclusiveChecks',
          'summary',
        ],
      },
    });

  const now = new Date();
  const clampedScore = Math.max(
    0,
    Math.min(100, Math.round(Number(analysis.faceMatchScore) || 0))
  );

  const faceDetectionStatus: VerificationCheckStatus =
    analysis.probeFaceDetected && analysis.probeFaceCount === 1
      ? 'VERIFIED'
      : 'FAILED';

  let faceMatchStatus: VerificationCheckStatus;
  if (faceDetectionStatus === 'FAILED') {
    faceMatchStatus = 'FAILED';
  } else if (
    analysis.faceMatchStatus === 'VERIFIED' &&
    clampedScore >= 75
  ) {
    faceMatchStatus = 'VERIFIED';
  } else if (
    analysis.faceMatchStatus === 'FAILED' ||
    clampedScore < 45
  ) {
    faceMatchStatus = 'FAILED';
  } else {
    faceMatchStatus = 'REVIEW_REQUIRED';
  }

  let livenessStatus: VerificationCheckStatus;
  if (faceDetectionStatus === 'FAILED') {
    livenessStatus = 'FAILED';
  } else if (analysis.passiveLivenessAssessment === 'SUSPICIOUS_PRESENTATION') {
    livenessStatus = 'FAILED';
  } else if (captureMode === 'UPLOADED_PHOTO') {
    // Be transparent: a static uploaded photo cannot verify live presence
    livenessStatus = 'REVIEW_REQUIRED';
  } else if (analysis.passiveLivenessAssessment === 'LIKELY_LIVE') {
    livenessStatus = 'VERIFIED';
  } else {
    livenessStatus = 'REVIEW_REQUIRED';
  }

  const failedChecks = new Set<string>();
  const inconclusiveChecks = new Set<string>();

  for (const item of analysis.failedChecks ?? []) {
    const clean = item.trim();
    if (clean) failedChecks.add(clean);
  }
  for (const item of analysis.inconclusiveChecks ?? []) {
    const clean = item.trim();
    if (clean) inconclusiveChecks.add(clean);
  }

  if (!analysis.probeFaceDetected || analysis.probeFaceCount === 0) {
    failedChecks.add('No clear face detected in the verification capture.');
  } else if (analysis.probeFaceCount > 1) {
    failedChecks.add(
      `Multiple faces (${analysis.probeFaceCount}) detected in the verification capture.`
    );
  }

  if (faceMatchStatus === 'FAILED' && failedChecks.size === 0) {
    failedChecks.add(
      `Facial comparison score (${clampedScore}/100) indicates low visual consistency with the enrolled reference photo.`
    );
  } else if (faceMatchStatus === 'REVIEW_REQUIRED') {
    inconclusiveChecks.add(
      `Facial comparison score (${clampedScore}/100) requires manual investigator review.`
    );
  }

  if (livenessStatus === 'FAILED') {
    failedChecks.add(
      analysis.presentationCues?.trim() ||
        'Passive presentation check detected possible screen replay or printed-photo artifacts.'
    );
  } else if (captureMode === 'UPLOADED_PHOTO') {
    inconclusiveChecks.add(
      'Static photo upload evaluated for passive cues only; live camera capture or out-of-band confirmation is recommended for liveness.'
    );
  } else if (livenessStatus === 'REVIEW_REQUIRED') {
    inconclusiveChecks.add(
      'Passive liveness cues were inconclusive from this single frame; manual review recommended.'
    );
  }

  let nextKycStatus: KycStatus;
  if (
    faceDetectionStatus === 'FAILED' ||
    faceMatchStatus === 'FAILED' ||
    livenessStatus === 'FAILED'
  ) {
    nextKycStatus = KycStatus.REJECTED;
  } else if (
    faceDetectionStatus === 'VERIFIED' &&
    faceMatchStatus === 'VERIFIED' &&
    livenessStatus === 'VERIFIED'
  ) {
    nextKycStatus = KycStatus.VERIFIED;
  } else {
    nextKycStatus = KycStatus.FLAGGED;
  }

  const detailsPayload: VerificationDetailsPayload = {
    captureMode,
    failedChecks: Array.from(failedChecks),
    inconclusiveChecks: Array.from(inconclusiveChecks),
    lightingNotes: analysis.lightingNotes?.trim() || null,
    occlusionNotes: analysis.occlusionNotes?.trim() || null,
    passiveCueNotes: analysis.presentationCues?.trim() || null,
    disclaimer: VERIFICATION_DISCLAIMER,
    modelUsed,
    evaluatedAt: now.toISOString(),
  };

  const summary =
    analysis.summary?.trim() ||
    (nextKycStatus === KycStatus.VERIFIED
      ? `Single-frame visual comparison matched the enrolled reference photo (${clampedScore}/100) with no passive presentation anomalies.`
      : nextKycStatus === KycStatus.REJECTED
        ? `Identity check failed (${clampedScore}/100 similarity indicator). Review failed checks before allowing sensitive account actions.`
        : `Identity check requires manual review (${clampedScore}/100 similarity indicator; capture mode: ${captureMode === 'LIVE_CAMERA' ? 'live camera' : 'uploaded photo'}).`);

  const updatedCustomer = await prisma.$transaction(async (tx) => {
    const updated = await tx.customer.update({
      where: { id: customerId },
      data: {
        kycStatus: nextKycStatus,
        faceDetectionStatus,
        faceMatchStatus,
        faceMatchScore: faceDetectionStatus === 'VERIFIED' ? clampedScore : 0,
        livenessStatus,
        verificationSummary: summary,
        verificationDetailsJson:
          detailsPayload as unknown as Prisma.InputJsonValue,
        lastVerifiedAt: now,
      },
      include: {
        profile: true,
        devices: { orderBy: { lastSeenAt: 'desc' } },
        beneficiaries: { orderBy: { addedAt: 'desc' } },
        riskAssessments: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId ?? null,
        action: 'IDENTITY_VERIFIED',
        entityType: 'Customer',
        entityId: customerId,
        details: {
          externalId: customer.externalId,
          captureMode,
          kycStatus: nextKycStatus,
          faceDetectionStatus,
          faceMatchStatus,
          faceMatchScore: updated.faceMatchScore,
          livenessStatus,
          modelUsed,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });

  return {
    customer: {
      ...updatedCustomer,
      hasReferenceFace: Boolean(updatedCustomer.referenceFaceImage),
    },
    verification: {
      kycStatus: updatedCustomer.kycStatus,
      faceDetectionStatus,
      faceMatchStatus,
      faceMatchScore: updatedCustomer.faceMatchScore,
      livenessStatus,
      summary,
      details: detailsPayload,
      lastVerifiedAt: now.toISOString(),
    },
  };
}
