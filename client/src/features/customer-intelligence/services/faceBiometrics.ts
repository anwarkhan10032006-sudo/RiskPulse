import type {
  CameraPermissionState,
  FaceDetectionResult,
  LivenessChallengeType,
  LivenessCheckResult,
} from "@/features/customer-intelligence/types";

interface BrowserFaceDetectorInstance {
  detect: (
    image: HTMLVideoElement | HTMLCanvasElement,
  ) => Promise<
    Array<{
      boundingBox?: { x: number; y: number; width: number; height: number };
    }>
  >;
}

interface WindowWithFaceDetector extends Window {
  FaceDetector?: new (options?: {
    fastMode?: boolean;
    maxDetectedFaces?: number;
  }) => BrowserFaceDetectorInstance;
}

export function mapCameraErrorToState(error: unknown): {
  state: CameraPermissionState;
  message: string;
} {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return {
      state: "unsupported",
      message:
        "Camera access requires a secure context (HTTPS or localhost). Use Manual Verification Fallback below.",
    };
  }

  if (error instanceof DOMException) {
    if (
      error.name === "NotAllowedError" ||
      error.name === "PermissionDeniedError"
    ) {
      return {
        state: "denied",
        message:
          "Camera permission was denied. Enable camera access in browser settings or use Manual Verification Fallback.",
      };
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return {
        state: "no_camera",
        message:
          "No camera hardware was detected on this device. Use Manual Verification Fallback below.",
      };
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return {
        state: "error",
        message:
          "Camera is currently in use by another application or could not be opened.",
      };
    }
  }

  return {
    state: "error",
    message:
      error instanceof Error
        ? error.message
        : "Unable to access camera stream.",
  };
}

/**
 * Computes central ROI contrast and skin-chroma presence metrics on an in-memory frame.
 * Used only as a clearly labelled prototype fallback when native FaceDetector is absent.
 */
export function analyzeFramePresencePixels(
  imageData: ImageData,
): {
  presenceLikelihood: number;
  centerLumaMean: number;
  centerContrast: number;
  skinToneRatio: number;
} {
  const { width, height, data } = imageData;
  const startX = Math.floor(width * 0.25);
  const endX = Math.floor(width * 0.75);
  const startY = Math.floor(height * 0.15);
  const endY = Math.floor(height * 0.85);

  let count = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;
  let skinCount = 0;

  for (let y = startY; y < endY; y += 2) {
    for (let x = startX; x < endX; x += 2) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      lumaSum += luma;
      lumaSqSum += luma * luma;
      count += 1;

      // Broad YCbCr-inspired skin region heuristic
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && luma > 40) {
        skinCount += 1;
      }
    }
  }

  if (count === 0) {
    return {
      presenceLikelihood: 0,
      centerLumaMean: 0,
      centerContrast: 0,
      skinToneRatio: 0,
    };
  }

  const mean = lumaSum / count;
  const variance = Math.max(0, lumaSqSum / count - mean * mean);
  const stdDev = Math.sqrt(variance);
  const skinToneRatio = skinCount / count;

  // Requires non-dark, non-saturated frame with meaningful contrast & skin-chroma presence
  const contrastScore = Math.min(1, stdDev / 45);
  const skinScore = Math.min(1, skinToneRatio / 0.18);
  const lightingPenalty = mean < 25 || mean > 240 ? 0.3 : 1;
  const presenceLikelihood = Number(
    ((0.45 * contrastScore + 0.55 * skinScore) * lightingPenalty).toFixed(2),
  );

  return {
    presenceLikelihood,
    centerLumaMean: mean,
    centerContrast: stdDev,
    skinToneRatio,
  };
}

/**
 * Detects face presence in an active video element without performing identity recognition.
 */
export async function detectFacePresenceFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): Promise<{ result: FaceDetectionResult; snapshotDataUrl: string }> {
  const width = video.videoWidth || 640;
  const height = video.videoHeight || 480;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  ctx.drawImage(video, 0, 0, width, height);
  const snapshotDataUrl = canvas.toDataURL("image/jpeg", 0.85);
  const capturedAt = new Date().toISOString();

  const win = window as WindowWithFaceDetector;
  if (typeof win.FaceDetector === "function") {
    try {
      const detector = new win.FaceDetector({
        fastMode: true,
        maxDetectedFaces: 3,
      });
      const faces = await detector.detect(canvas);
      const firstBox = faces[0]?.boundingBox;
      return {
        snapshotDataUrl,
        result: {
          faceDetected: faces.length > 0,
          faceCount: faces.length,
          detectorEngine: "native_face_detector",
          presenceConfidence: faces.length > 0 ? 0.9 : 0.1,
          summary:
            faces.length > 0
              ? `Native browser FaceDetector located ${faces.length} face(s). Presence confirmed (identity not verified yet).`
              : "No face bounding box detected by browser FaceDetector.",
          boundingBox: firstBox
            ? {
                x: Math.round(firstBox.x),
                y: Math.round(firstBox.y),
                width: Math.round(firstBox.width),
                height: Math.round(firstBox.height),
              }
            : undefined,
          capturedAt,
        },
      };
    } catch {
      // Fall through to heuristic canvas presence check if browser FaceDetector fails at runtime
    }
  }

  // Prototype heuristic fallback when browser Shape Detection FaceDetector is unavailable
  const downCanvas = document.createElement("canvas");
  downCanvas.width = 160;
  downCanvas.height = 120;
  const dCtx = downCanvas.getContext("2d", { willReadFrequently: true });
  if (!dCtx) {
    throw new Error("Unable to allocate heuristic frame buffer.");
  }
  dCtx.drawImage(canvas, 0, 0, 160, 120);
  const imgData = dCtx.getImageData(0, 0, 160, 120);
  const metrics = analyzeFramePresencePixels(imgData);
  const detected = metrics.presenceLikelihood >= 0.45;

  return {
    snapshotDataUrl,
    result: {
      faceDetected: detected,
      faceCount: detected ? 1 : 0,
      detectorEngine: "heuristic_canvas_presence",
      presenceConfidence: metrics.presenceLikelihood,
      summary: detected
        ? `Prototype canvas heuristic detected subject presence (confidence ${(metrics.presenceLikelihood * 100).toFixed(0)}%). Presence does NOT prove identity.`
        : "Insufficient face-region presence or lighting detected. Adjust lighting or use Manual Verification Fallback.",
      capturedAt,
    },
  };
}

/**
 * Evaluates frame-to-frame continuity and motion variance across sampled grayscale frames
 * for prototype liveness and basic static-image presentation heuristics.
 */
export function evaluateLivenessFromFrameSamples(params: {
  challengeType: LivenessChallengeType;
  frames: Uint8ClampedArray[];
  presenceChecks: boolean[];
}): LivenessCheckResult {
  const { challengeType, frames, presenceChecks } = params;
  const evaluatedAt = new Date().toISOString();
  const limitationNote =
    "Prototype heuristic liveness & static-frame check only. Not certified deepfake or presentation-attack detection.";

  if (frames.length < 3) {
    return {
      status: "failed",
      challengeType,
      framesAnalyzed: frames.length,
      continuityScore: 0,
      motionScore: 0,
      presentationAttackHeuristic: "not_evaluated",
      isPrototypeHeuristic: true,
      failureReason: "Insufficient video frames captured during challenge.",
      limitationNote,
      evaluatedAt,
    };
  }

  const presentFrames = presenceChecks.filter(Boolean).length;
  const continuityScore = Number(
    (presentFrames / presenceChecks.length).toFixed(2),
  );

  const frameDeltas: number[] = [];
  for (let i = 1; i < frames.length; i += 1) {
    const prev = frames[i - 1];
    const curr = frames[i];
    const len = Math.min(prev.length, curr.length);
    let diffSum = 0;
    for (let j = 0; j < len; j += 1) {
      diffSum += Math.abs(curr[j] - prev[j]);
    }
    frameDeltas.push(len > 0 ? diffSum / len : 0);
  }

  const avgDelta =
    frameDeltas.reduce((acc, v) => acc + v, 0) / frameDeltas.length;
  const maxDelta = Math.max(...frameDeltas);
  const motionScore = Number(Math.min(1, avgDelta / 12).toFixed(2));

  if (continuityScore < 0.65) {
    return {
      status: "failed",
      challengeType,
      framesAnalyzed: frames.length,
      continuityScore,
      motionScore,
      presentationAttackHeuristic: "not_evaluated",
      isPrototypeHeuristic: true,
      failureReason:
        "Subject continuity lost during challenge. Keep face centered in frame and retry.",
      limitationNote,
      evaluatedAt,
    };
  }

  // Completely static photo or frozen video stream yields near-zero inter-frame delta
  if (avgDelta < 1.1 && maxDelta < 2.0) {
    return {
      status: "failed",
      challengeType,
      framesAnalyzed: frames.length,
      continuityScore,
      motionScore,
      presentationAttackHeuristic: "static_suspect",
      isPrototypeHeuristic: true,
      failureReason:
        "Static presentation suspected: insufficient natural frame-to-frame motion or challenge response observed.",
      limitationNote,
      evaluatedAt,
    };
  }

  // Challenge requires observable response beyond camera sensor noise
  const requiredMinDelta = challengeType === "continuity_hold" ? 1.2 : 2.2;
  if (maxDelta < requiredMinDelta) {
    return {
      status: "failed",
      challengeType,
      framesAnalyzed: frames.length,
      continuityScore,
      motionScore,
      presentationAttackHeuristic: "static_suspect",
      isPrototypeHeuristic: true,
      failureReason:
        challengeType === "head_movement"
          ? "Insufficient head-movement delta detected during challenge window."
          : "Insufficient blink/expression variation detected during challenge window.",
      limitationNote,
      evaluatedAt,
    };
  }

  return {
    status: "passed_heuristic",
    challengeType,
    framesAnalyzed: frames.length,
    continuityScore,
    motionScore,
    presentationAttackHeuristic: "pass_prototype",
    isPrototypeHeuristic: true,
    limitationNote,
    evaluatedAt,
  };
}

export async function runVideoLivenessChallenge(
  video: HTMLVideoElement,
  challengeType: LivenessChallengeType,
): Promise<LivenessCheckResult> {
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 96;
  sampleCanvas.height = 72;
  const ctx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable for liveness sampling.");
  }

  const frames: Uint8ClampedArray[] = [];
  const presenceChecks: boolean[] = [];

  for (let i = 0; i < 6; i += 1) {
    ctx.drawImage(video, 0, 0, 96, 72);
    const img = ctx.getImageData(0, 0, 96, 72);
    const lumaBuffer = new Uint8ClampedArray(96 * 72);
    for (let p = 0; p < lumaBuffer.length; p += 1) {
      const idx = p * 4;
      lumaBuffer[p] = Math.round(
        0.299 * img.data[idx] +
          0.587 * img.data[idx + 1] +
          0.114 * img.data[idx + 2],
      );
    }
    frames.push(lumaBuffer);
    const presence = analyzeFramePresencePixels(img);
    presenceChecks.push(presence.presenceLikelihood >= 0.35);

    if (i < 5) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }

  return evaluateLivenessFromFrameSamples({
    challengeType,
    frames,
    presenceChecks,
  });
}
