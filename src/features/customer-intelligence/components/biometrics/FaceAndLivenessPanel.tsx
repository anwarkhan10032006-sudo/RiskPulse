"use client";

import * as React from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  Upload,
  UserCheck,
  XCircle,
} from "lucide-react";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  detectFacePresenceFromVideo,
  mapCameraErrorToState,
  runVideoLivenessChallenge,
} from "@/features/customer-intelligence/services/faceBiometrics";
import type {
  BiometricVerificationSummary,
  CameraPermissionState,
  FaceDetectionResult,
  LivenessChallengeType,
  LivenessCheckResult,
  ReferenceComparisonResult,
} from "@/features/customer-intelligence/types";

interface FaceAndLivenessPanelProps {
  customerName: string;
  summary: BiometricVerificationSummary;
  onBiometricUpdated: (next: BiometricVerificationSummary) => void;
}

const CHALLENGE_INSTRUCTIONS: Record<LivenessChallengeType, string> = {
  head_movement:
    "Slowly turn your head left and back to center during the 2-second capture.",
  blink_or_expression:
    "Blink naturally twice and smile slightly during the 2-second capture.",
  continuity_hold:
    "Keep your face centered and steady while looking at the camera.",
};

export function FaceAndLivenessPanel({
  customerName,
  summary,
  onBiometricUpdated,
}: FaceAndLivenessPanelProps) {
  const [consentChecked, setConsentChecked] = React.useState(
    summary.consentGranted,
  );
  const [permissionState, setPermissionState] =
    React.useState<CameraPermissionState>("idle");
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [streamActive, setStreamActive] = React.useState(false);

  const [capturedSnapshotUrl, setCapturedSnapshotUrl] = React.useState<
    string | null
  >(null);
  const [referenceImageUrl, setReferenceImageUrl] = React.useState<
    string | null
  >(null);
  const [detectionResult, setDetectionResult] =
    React.useState<FaceDetectionResult | null>(null);
  const [referenceComparison, setReferenceComparison] =
    React.useState<ReferenceComparisonResult | null>(null);

  const [challengeType, setChallengeType] =
    React.useState<LivenessChallengeType>("head_movement");
  const [runningLiveness, setRunningLiveness] = React.useState(false);
  const [livenessResult, setLivenessResult] =
    React.useState<LivenessCheckResult | null>(null);

  const [manualReviewer, setManualReviewer] = React.useState(
    "Compliance Analyst",
  );
  const [manualNotes, setManualNotes] = React.useState("");

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
  }, []);

  React.useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleStartCamera = async () => {
    if (!consentChecked) {
      setCameraError(
        "Customer biometric consent is required before accessing the camera.",
      );
      return;
    }

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      const mapped = mapCameraErrorToState(
        new Error("MediaDevices camera API unavailable in this browser/context."),
      );
      setPermissionState(mapped.state);
      setCameraError(mapped.message);
      return;
    }

    setCameraError(null);
    setPermissionState("requesting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPermissionState("granted");
      setStreamActive(true);
      onBiometricUpdated({
        ...summary,
        consentGranted: true,
        consentGrantedAt: summary.consentGrantedAt ?? new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapCameraErrorToState(err);
      setPermissionState(mapped.state);
      setCameraError(mapped.message);
      stopCamera();
    }
  };

  const handleCaptureAndDetect = async () => {
    if (!videoRef.current || !canvasRef.current || !streamActive) return;

    const { result, snapshotDataUrl } = await detectFacePresenceFromVideo(
      videoRef.current,
      canvasRef.current,
    );
    setCapturedSnapshotUrl(snapshotDataUrl);
    setDetectionResult(result);

    onBiometricUpdated({
      ...summary,
      consentGranted: true,
      faceDetectionStatus: result.faceDetected ? "face_detected_only" : "failed",
      detectorEngineLabel: result.detectorEngine,
      failureReason: result.faceDetected ? undefined : result.summary,
    });
  };

  const handleReferenceUpload = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setReferenceImageUrl(reader.result);
        setReferenceComparison({
          status: "blocked_no_model",
          modelAvailable: false,
          confidence: null,
          explanation:
            "Reference image loaded in client memory only. Automated biometric identity matching is blocked because no evaluated face-recognition embedding model or backend biometric matcher is integrated yet. Use Manual Verification Fallback below.",
          evaluatedAt: new Date().toISOString(),
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunLiveness = async () => {
    if (!videoRef.current || !streamActive) return;
    setRunningLiveness(true);
    try {
      const res = await runVideoLivenessChallenge(videoRef.current, challengeType);
      setLivenessResult(res);
      onBiometricUpdated({
        ...summary,
        consentGranted: true,
        livenessStatus: res.status,
        presentationAttackNote: res.limitationNote,
        failureReason: res.failureReason,
      });
    } finally {
      setRunningLiveness(false);
    }
  };

  const handleManualFallbackDecision = (approved: boolean) => {
    const evaluatedAt = new Date().toISOString();
    const notes =
      manualNotes.trim() ||
      (approved
        ? "Manual side-by-side reviewer confirmation recorded."
        : "Manual reviewer flagged mismatch or insufficient visual evidence.");

    setReferenceComparison({
      status: approved ? "manual_approved" : "manual_rejected",
      modelAvailable: false,
      confidence: null,
      reviewerName: manualReviewer.trim() || "Compliance Analyst",
      reviewerNotes: notes,
      explanation: approved
        ? "Manual verification approved by operator (no automated biometric model claimed)."
        : "Manual verification rejected by operator.",
      evaluatedAt,
    });

    onBiometricUpdated({
      ...summary,
      consentGranted: consentChecked,
      faceMatchStatus: approved ? "manual_fallback" : "failed",
      matchConfidence: null,
      manualFallbackNotes: notes,
      failureReason: approved ? undefined : notes,
    });
  };

  return (
    <div className="space-y-6">
      {/* Consent & Live Camera Capture */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScanFace className="h-4 w-4 text-rp-primary" />
              <span>Consent-Based Face Detection &amp; Liveness</span>
            </CardTitle>
            <CardDescription>
              In-memory camera processing for {customerName}. Raw captures are never persisted by default.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">Prototype Heuristic Liveness</Badge>
            <SyntheticDataBadge label="No Raw Image Storage" />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 p-3 text-xs text-rp-text-secondary">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-rp-primary"
            />
            <span>
              <strong className="text-rp-text">
                Explicit Customer Biometric Consent:
              </strong>{" "}
              I confirm customer consent to activate the local camera for face
              presence and prototype liveness checks. Face presence detection does
              not constitute identity recognition.
            </span>
          </label>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Live Video Feed */}
            <div className="space-y-3">
              <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-rp-border bg-rp-sidebar">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${
                    streamActive ? "block" : "hidden"
                  }`}
                />
                {!streamActive ? (
                  <div className="flex flex-col items-center p-6 text-center text-xs text-rp-text-secondary">
                    <CameraOff className="mb-2 h-8 w-8 text-rp-text-muted" />
                    <p className="font-medium text-rp-text">Camera Inactive</p>
                    <p className="mt-1 max-w-xs">
                      Grant consent and click Start Camera, or use Manual
                      Verification Fallback if camera access is unavailable.
                    </p>
                  </div>
                ) : null}
              </div>

              <canvas ref={canvasRef} className="hidden" />

              <div className="flex flex-wrap gap-2">
                {!streamActive ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleStartCamera()}
                    disabled={!consentChecked || permissionState === "requesting"}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>
                      {permissionState === "requesting"
                        ? "Requesting Permission..."
                        : "Start Camera"}
                    </span>
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleCaptureAndDetect()}
                    >
                      <ScanFace className="h-3.5 w-3.5" />
                      <span>Capture &amp; Detect Face Presence</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={stopCamera}
                    >
                      <CameraOff className="h-3.5 w-3.5" />
                      <span>Stop Camera</span>
                    </Button>
                  </>
                )}
              </div>

              {cameraError ? (
                <div className="flex items-start gap-2 rounded-lg border border-rp-warning/40 bg-rp-warning/10 p-3 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rp-warning" />
                  <span>{cameraError}</span>
                </div>
              ) : null}
            </div>

            {/* Liveness Challenge & Captured Frame */}
            <div className="space-y-3">
              <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3 text-xs">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-rp-text">
                    Interactive Liveness Challenge
                  </span>
                  <Badge variant="warning">Prototype / Heuristic</Badge>
                </div>

                <label
                  htmlFor="liveness-challenge-select"
                  className="mb-1 block text-rp-text-secondary"
                >
                  Challenge Prompt
                </label>
                <select
                  id="liveness-challenge-select"
                  value={challengeType}
                  onChange={(e) =>
                    setChallengeType(e.target.value as LivenessChallengeType)
                  }
                  className="mb-2 h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
                >
                  <option value="head_movement">Head Movement Challenge</option>
                  <option value="blink_or_expression">
                    Blink / Expression Challenge
                  </option>
                  <option value="continuity_hold">
                    Face Continuity Hold
                  </option>
                </select>
                <p className="mb-3 text-rp-text-secondary">
                  {CHALLENGE_INSTRUCTIONS[challengeType]}
                </p>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleRunLiveness()}
                  disabled={!streamActive || runningLiveness}
                >
                  {runningLiveness ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : livenessResult ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {runningLiveness
                      ? "Sampling 6 Video Frames..."
                      : livenessResult
                        ? "Retry Liveness Challenge"
                        : "Run Liveness Challenge"}
                  </span>
                </Button>
              </div>

              {detectionResult ? (
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    detectionResult.faceDetected
                      ? "border-rp-info/40 bg-rp-info/10"
                      : "border-rp-warning/40 bg-rp-warning/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-rp-text">
                      Face Presence Result
                    </span>
                    <Badge
                      variant={detectionResult.faceDetected ? "info" : "warning"}
                    >
                      {detectionResult.detectorEngine === "native_face_detector"
                        ? "Native FaceDetector"
                        : "Heuristic Canvas Presence"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-rp-text-secondary">
                    {detectionResult.summary}
                  </p>
                </div>
              ) : null}

              {livenessResult ? (
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    livenessResult.status === "passed_heuristic"
                      ? "border-rp-success/40 bg-rp-success/10"
                      : "border-rp-critical/40 bg-rp-critical/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-rp-text">
                      {livenessResult.status === "passed_heuristic" ? (
                        <CheckCircle2 className="h-4 w-4 text-rp-success" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rp-critical" />
                      )}
                      <span>
                        {livenessResult.status === "passed_heuristic"
                          ? "Heuristic Liveness Passed"
                          : "Liveness Verification Failed"}
                      </span>
                    </span>
                    <Badge
                      variant={
                        livenessResult.status === "passed_heuristic"
                          ? "success"
                          : "critical"
                      }
                    >
                      Continuity {(livenessResult.continuityScore * 100).toFixed(0)}%
                    </Badge>
                  </div>
                  {livenessResult.failureReason ? (
                    <p className="mt-1.5 font-medium text-red-200">
                      {livenessResult.failureReason}
                    </p>
                  ) : null}
                  <p className="mt-1.5 text-rp-text-muted">
                    {livenessResult.limitationNote}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reference Comparison & Manual Verification Fallback */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCheck className="h-4 w-4 text-rp-primary" />
            <span>Reference Image Comparison &amp; Manual Verification Fallback</span>
          </CardTitle>
          <CardDescription>
            Automated identity matching requires an evaluated biometric model or Person 2 verification service. Manual fallback is always available.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
              <p className="mb-2 text-xs font-medium text-rp-text">
                Live In-Memory Capture
              </p>
              {capturedSnapshotUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={capturedSnapshotUrl}
                  alt="Live face capture preview"
                  className="aspect-video w-full rounded-lg border border-rp-border object-cover"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-rp-border text-xs text-rp-text-muted">
                  No live snapshot captured yet
                </div>
              )}
            </div>

            <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-rp-text">
                  Authorised Reference Image (Client Memory)
                </p>
                <label
                  htmlFor="biometric-ref-upload"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rp-border bg-rp-card px-2.5 py-1 text-xs text-rp-text hover:bg-rp-card-elevated"
                >
                  <Upload className="h-3 w-3 text-rp-primary" />
                  <span>Load Reference</span>
                </label>
                <input
                  id="biometric-ref-upload"
                  type="file"
                  accept="image/jpeg,image/png"
                  className="sr-only"
                  onChange={handleReferenceUpload}
                />
              </div>
              {referenceImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={referenceImageUrl}
                  alt="Authorised reference preview"
                  className="aspect-video w-full rounded-lg border border-rp-border object-cover"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-rp-border text-xs text-rp-text-muted">
                  Upload ID/reference portrait for manual comparison
                </div>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-rp-warning/40 bg-rp-warning/10 p-3 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rp-warning" />
              <div>
                <p className="font-semibold">
                  Automated Face Recognition Model Not Integrated (Honest Blocker)
                </p>
                <p className="mt-1 text-rp-text-secondary">
                  {referenceComparison?.explanation ??
                    "RiskPulse does not currently include an evaluated face-embedding model (e.g. ArcFace/FaceNet) or Person 2 biometric matching endpoint. Identity comparison cannot be claimed as verified automatically—use the Manual Verification Fallback below."}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 rounded-lg border border-rp-border bg-rp-sidebar/60 p-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-reviewer-name"
                className="mb-1 block text-xs text-rp-text-secondary"
              >
                Manual Reviewer Name / Role
              </label>
              <Input
                id="manual-reviewer-name"
                value={manualReviewer}
                onChange={(e) => setManualReviewer(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="manual-reviewer-notes"
                className="mb-1 block text-xs text-rp-text-secondary"
              >
                Manual Verification Notes
              </label>
              <Input
                id="manual-reviewer-notes"
                placeholder="Document visual comparison or fallback reason"
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleManualFallbackDecision(true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Record Manual Verification Pass</span>
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => handleManualFallbackDecision(false)}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Record Manual Verification Failure</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
