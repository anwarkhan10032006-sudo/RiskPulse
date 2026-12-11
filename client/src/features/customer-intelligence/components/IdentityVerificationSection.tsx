"use client";

import * as React from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "@/features/auth";
import {
  enrollCustomerReferenceFace,
  verifyCustomerIdentityRemote,
} from "../services/customerIntelApi";
import type {
  CustomerIntelligenceBundle,
  CustomerVerificationDetails,
  VerificationBadgeStatus,
} from "../types";

interface IdentityVerificationSectionProps {
  bundle: CustomerIntelligenceBundle;
  onVerificationUpdated?: () => void;
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function mapBackendCheckToBadge(
  raw?: string | null,
): VerificationBadgeStatus {
  const upper = (raw ?? "").toUpperCase();
  if (upper === "VERIFIED") return "Verified";
  if (upper === "FAILED" || upper === "REJECTED") return "Failed";
  if (upper === "REVIEW_REQUIRED" || upper === "FLAGGED")
    return "Review required";
  if (upper === "PENDING") return "Pending";
  return "Not available";
}

function statusBadgeClasses(status: VerificationBadgeStatus): string {
  switch (status) {
    case "Verified":
      return "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "Failed":
      return "border-rose-300/70 bg-rose-500/12 text-rose-700 dark:text-rose-300";
    case "Review required":
      return "border-amber-300/70 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    case "Pending":
      return "border-sky-300/70 bg-sky-500/12 text-sky-700 dark:text-sky-300";
    default:
      return "border-stone-300/60 bg-stone-500/10 text-stone-600 dark:text-stone-300";
  }
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCaptureMode(mode?: string | null): string {
  if (mode === "LIVE_CAMERA") return "Live camera snapshot";
  if (mode === "UPLOADED_PHOTO") return "Uploaded verification photo";
  if (mode === "ENROLLMENT") return "Reference face enrollment";
  return "Not recorded";
}

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      reject(new Error("Please choose a JPEG, PNG, or WebP image file."));
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      reject(new Error("Image file exceeds the 2 MB maximum size limit."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to read selected image file."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

export function IdentityVerificationSection({
  bundle,
  onVerificationUpdated,
}: IdentityVerificationSectionProps) {
  const { user } = useAuth();
  const canVerify = user.role === "Admin" || user.role === "Investigator";

  const { customer } = bundle;
  const details: CustomerVerificationDetails | null =
    customer.verificationDetailsJson &&
    typeof customer.verificationDetailsJson === "object"
      ? customer.verificationDetailsJson
      : null;

  const hasReferenceFace = Boolean(
    customer.referenceFaceImage || customer.hasReferenceFace,
  );

  const [detailsOpen, setDetailsOpen] = React.useState(false);

  // Reference face enrollment modal state
  const [enrollModalOpen, setEnrollModalOpen] = React.useState(false);
  const [enrollPreview, setEnrollPreview] = React.useState<string | null>(null);
  const [enrollBusy, setEnrollBusy] = React.useState(false);
  const [enrollError, setEnrollError] = React.useState<string | null>(null);

  // Run verification check modal state (camera NEVER starts automatically)
  const [verifyModalOpen, setVerifyModalOpen] = React.useState(false);
  const [verifySourceTab, setVerifySourceTab] = React.useState<
    "upload" | "camera"
  >("upload");
  const [probePreview, setProbePreview] = React.useState<string | null>(null);
  const [probeCaptureMode, setProbeCaptureMode] = React.useState<
    "UPLOADED_PHOTO" | "LIVE_CAMERA"
  >("UPLOADED_PHOTO");
  const [verifyBusy, setVerifyBusy] = React.useState(false);
  const [verifyError, setVerifyError] = React.useState<string | null>(null);

  // Explicit on-demand webcam state (only started on user button click)
  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

  // Page-level feedback banner
  const [banner, setBanner] = React.useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // Ensure webcam stream is always released on unmount
  React.useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCameraOnDemand = async () => {
    setCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Live camera capture is not supported in this browser. Use Upload Verification Photo instead.",
      );
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Camera permission was denied or no webcam was found. You can upload a verification photo instead.",
      );
      stopCamera();
    }
  };

  const captureSnapshotFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("Camera feed is still initializing. Please try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(video.videoWidth, 640);
    canvas.height = Math.round(
      (video.videoHeight / video.videoWidth) * canvas.width,
    );
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCameraError("Unable to capture frame from camera.");
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setProbePreview(dataUrl);
    setProbeCaptureMode("LIVE_CAMERA");
    stopCamera();
  };

  const handleCloseVerifyModal = () => {
    stopCamera();
    setVerifyModalOpen(false);
    setVerifyError(null);
    setCameraError(null);
    setProbePreview(null);
  };

  const handleEnrollFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setEnrollError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setEnrollPreview(dataUrl);
    } catch (err) {
      setEnrollError(
        err instanceof Error ? err.message : "Invalid image file.",
      );
    }
  };

  const handleProbeFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setVerifyError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setProbePreview(dataUrl);
      setProbeCaptureMode("UPLOADED_PHOTO");
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : "Invalid image file.",
      );
    }
  };

  const handleSubmitEnrollment = async () => {
    if (!enrollPreview) {
      setEnrollError("Please select a reference face photo first.");
      return;
    }
    setEnrollBusy(true);
    setEnrollError(null);
    try {
      const res = await enrollCustomerReferenceFace(customer.id, enrollPreview);
      if (res.enrolled) {
        setBanner({
          kind: "success",
          message:
            res.analysis.summary ||
            "Reference face photo passed detection and was saved to the customer profile.",
        });
        setEnrollModalOpen(false);
        setEnrollPreview(null);
      } else {
        setEnrollError(
          res.analysis.details.failedChecks?.[0] ||
            res.analysis.summary ||
            "No single clear unobstructed human face was detected in this photo.",
        );
      }
      onVerificationUpdated?.();
    } catch (err) {
      setEnrollError(
        err instanceof Error
          ? err.message
          : "Unable to enroll reference face photo.",
      );
    } finally {
      setEnrollBusy(false);
    }
  };

  const handleSubmitVerification = async () => {
    if (!probePreview) {
      setVerifyError(
        "Please upload a verification photo or capture a live camera snapshot first.",
      );
      return;
    }
    setVerifyBusy(true);
    setVerifyError(null);
    try {
      const res = await verifyCustomerIdentityRemote(
        customer.id,
        probePreview,
        probeCaptureMode,
      );
      setBanner({
        kind: res.verification.kycStatus === "REJECTED" ? "error" : "success",
        message: res.verification.summary,
      });
      handleCloseVerifyModal();
      onVerificationUpdated?.();
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : "Unable to complete identity verification check.",
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  const kycBadge = mapBackendCheckToBadge(customer.kycStatus);
  const faceDetectBadge = mapBackendCheckToBadge(customer.faceDetectionStatus);
  const faceMatchBadge = mapBackendCheckToBadge(customer.faceMatchStatus);
  const livenessBadge = mapBackendCheckToBadge(customer.livenessStatus);

  const failedChecksSet = new Set<string>();
  const inconclusiveChecksSet = new Set<string>();

  for (const item of details?.failedChecks ?? []) {
    if (typeof item === "string" && item.trim()) failedChecksSet.add(item.trim());
  }
  for (const item of details?.inconclusiveChecks ?? []) {
    if (typeof item === "string" && item.trim())
      inconclusiveChecksSet.add(item.trim());
  }

  if (customer.kycStatus.toUpperCase() === "REJECTED" && failedChecksSet.size === 0) {
    failedChecksSet.add("Identity verification failed and requires escalation.");
  }
  if (
    customer.kycStatus.toUpperCase() === "FLAGGED" &&
    inconclusiveChecksSet.size === 0
  ) {
    inconclusiveChecksSet.add("Identity record flagged for manual investigator review.");
  }
  if (
    customer.kycStatus.toUpperCase() === "PENDING" &&
    inconclusiveChecksSet.size === 0
  ) {
    inconclusiveChecksSet.add("Identity verification is pending completion.");
  }
  if (!hasReferenceFace) {
    inconclusiveChecksSet.add("No customer reference face photo enrolled yet.");
  }

  const unverifiedBeneficiaries = (customer.beneficiaries ?? []).filter(
    (b) => !b.isVerified,
  );
  if (unverifiedBeneficiaries.length > 0) {
    inconclusiveChecksSet.add(
      `${unverifiedBeneficiaries.length} linked beneficiary account(s) not yet verified`,
    );
  }

  const failedChecks = Array.from(failedChecksSet);
  const inconclusiveChecks = Array.from(inconclusiveChecksSet);

  const verificationRows: Array<{
    label: string;
    status: VerificationBadgeStatus;
    note: string;
    scorePill?: string | null;
  }> = [
    {
      label: "Identity verification status",
      status: kycBadge,
      note:
        customer.verificationSummary?.trim() ||
        `Recorded account KYC status: ${customer.kycStatus}`,
    },
    {
      label: "Face detection result",
      status: faceDetectBadge,
      note:
        faceDetectBadge === "Verified"
          ? hasReferenceFace
            ? "Single clear human face detected and linked to this customer's reference record."
            : "Single clear human face detected in the latest capture."
          : faceDetectBadge === "Failed"
            ? "Face detection did not locate a single clear unobstructed face."
            : "No reference face photo enrolled yet.",
    },
    {
      label: "Face matching result",
      status: faceMatchBadge,
      scorePill:
        typeof customer.faceMatchScore === "number"
          ? `Match indicator ${Math.round(customer.faceMatchScore)}/100`
          : null,
      note:
        faceMatchBadge === "Verified"
          ? "Visual facial features align with the stored reference photo (probabilistic indicator)."
          : faceMatchBadge === "Review required"
            ? "Facial similarity score fell in the review range; manual investigator confirmation recommended."
            : faceMatchBadge === "Failed"
              ? "Low visual consistency with the customer's enrolled reference photo."
              : hasReferenceFace
                ? "Reference face is enrolled; run a verification check to compare a new capture."
                : "Enroll a reference face photo before running face comparison.",
    },
    {
      label: "Liveness verification result",
      status: livenessBadge,
      note:
        livenessBadge === "Verified"
          ? "Single-frame live camera capture passed passive presentation cues (not active 3D challenge-response)."
          : livenessBadge === "Review required"
            ? details?.captureMode === "UPLOADED_PHOTO"
              ? "Static uploaded photo assessed for passive cues only; live camera capture recommended."
              : "Passive presentation cues were inconclusive; manual review recommended."
            : livenessBadge === "Failed"
              ? "Passive presentation check flagged possible screen-replay or printed-photo artifacts."
              : "Not yet evaluated. Camera is only accessed when you explicitly run a live check.",
    },
  ];

  return (
    <div className="space-y-5">
      {banner ? (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
            banner.kind === "error"
              ? "border-rose-400/50 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-emerald-400/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.kind === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--ci-card)",
          borderColor: "var(--ci-border)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Identity &amp; Verification Checks
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Live verification outcomes linked to {customer.fullName}&apos;s
              stored reference face record.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canVerify ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollError(null);
                    setEnrollPreview(null);
                    setEnrollModalOpen(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                    color: "var(--ci-text)",
                  }}
                >
                  <Upload className="h-3.5 w-3.5" style={{ color: "var(--ci-accent)" }} />
                  <span>
                    {hasReferenceFace
                      ? "Update Reference Face"
                      : "Upload Reference Face"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!hasReferenceFace}
                  title={
                    hasReferenceFace
                      ? "Compare a live camera snapshot or uploaded photo against the stored reference face"
                      : "Upload a customer reference face photo first"
                  }
                  onClick={() => {
                    setVerifyError(null);
                    setCameraError(null);
                    setProbePreview(null);
                    setVerifySourceTab("upload");
                    setVerifyModalOpen(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "var(--ci-accent)" }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Run Verification Check</span>
                </button>
              </>
            ) : (
              <span
                className="text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Last verified: {formatTimestamp(customer.lastVerifiedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 divide-y" style={{ borderColor: "var(--ci-border)" }}>
          {verificationRows.map((row) => (
            <div
              key={row.label}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              style={{ borderColor: "var(--ci-border)" }}
            >
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm font-medium"
                  style={{ color: "var(--ci-text)" }}
                >
                  {row.label}
                </p>
                <p
                  className="mt-0.5 text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {row.note}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {row.scorePill ? (
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums"
                    style={{
                      backgroundColor: "var(--ci-bg)",
                      borderColor: "var(--ci-border)",
                      color: "var(--ci-text-secondary)",
                    }}
                  >
                    {row.scorePill}
                  </span>
                ) : null}
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClasses(row.status)}`}
                >
                  {row.status}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div
            className="rounded-lg border p-3.5"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <p
              className="text-xs font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Failed checks ({failedChecks.length})
            </p>
            {failedChecks.length === 0 ? (
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                None recorded.
              </p>
            ) : (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-rose-600 dark:text-rose-400">
                {failedChecks.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>

          <div
            className="rounded-lg border p-3.5"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <p
              className="text-xs font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Inconclusive or pending checks ({inconclusiveChecks.length})
            </p>
            {inconclusiveChecks.length === 0 ? (
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                None recorded.
              </p>
            ) : (
              <ul
                className="mt-1.5 list-disc space-y-1 pl-4 text-xs"
                style={{ color: "var(--ci-accent)" }}
              >
                {inconclusiveChecks.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div
          className="mt-5 border-t pt-4"
          style={{ borderColor: "var(--ci-border)" }}
        >
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
            style={{ color: "var(--ci-accent)" }}
          >
            {detailsOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            <span>View verification details</span>
          </button>

          {detailsOpen ? (
            <div
              className="mt-3 space-y-4 rounded-lg border p-4 text-xs"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
              }}
            >
              <div className="flex flex-wrap items-start gap-4">
                <div
                  className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  {customer.referenceFaceImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={customer.referenceFaceImage}
                      alt={`Enrolled reference face for ${customer.fullName}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon
                      className="h-6 w-6"
                      style={{ color: "var(--ci-text-secondary)" }}
                    />
                  )}
                </div>

                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Reference Face Record
                    </p>
                    <p
                      className="mt-0.5 font-medium"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {hasReferenceFace ? "Enrolled in profile" : "Not enrolled"}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Last Verification Timestamp
                    </p>
                    <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                      {formatTimestamp(
                        customer.lastVerifiedAt ?? details?.evaluatedAt,
                      )}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Capture Method
                    </p>
                    <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                      {formatCaptureMode(details?.captureMode)}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Match Similarity Indicator
                    </p>
                    <p
                      className="mt-0.5 font-medium tabular-nums"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {typeof customer.faceMatchScore === "number"
                        ? `${Math.round(customer.faceMatchScore)} / 100`
                        : "Not yet scored"}
                    </p>
                  </div>
                </div>
              </div>

              {(details?.lightingNotes ||
                details?.occlusionNotes ||
                details?.passiveCueNotes) ? (
                <div
                  className="grid gap-3 border-t pt-3 sm:grid-cols-3"
                  style={{ borderColor: "var(--ci-border)" }}
                >
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Lighting Notes
                    </p>
                    <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                      {details?.lightingNotes || "Not recorded"}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Occlusion / Framing
                    </p>
                    <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                      {details?.occlusionNotes || "Not recorded"}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Presentation Cues
                    </p>
                    <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                      {details?.passiveCueNotes || "Not evaluated"}
                    </p>
                  </div>
                </div>
              ) : null}

              <div
                className="grid gap-3 border-t pt-3 sm:grid-cols-2"
                style={{ borderColor: "var(--ci-border)" }}
              >
                <div>
                  <p style={{ color: "var(--ci-text-secondary)" }}>
                    Internal Record ID
                  </p>
                  <p
                    className="mt-0.5 font-mono"
                    style={{ color: "var(--ci-text)" }}
                  >
                    {customer.id}
                  </p>
                </div>
                <div>
                  <p style={{ color: "var(--ci-text-secondary)" }}>
                    Contact Phone
                  </p>
                  <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                    {customer.phone || "Not recorded"}
                  </p>
                </div>
                <div>
                  <p style={{ color: "var(--ci-text-secondary)" }}>Address</p>
                  <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                    {[
                      customer.profile?.address,
                      customer.profile?.city,
                      customer.profile?.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Not recorded"}
                  </p>
                </div>
                <div>
                  <p style={{ color: "var(--ci-text-secondary)" }}>
                    Last Profile Modification
                  </p>
                  <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                    {formatTimestamp(customer.profile?.lastProfileChangeAt)}
                  </p>
                </div>
              </div>

              <p
                className="border-t pt-3 text-[11px] leading-relaxed"
                style={{
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text-secondary)",
                }}
              >
                {details?.disclaimer ||
                  "AI facial comparison and passive presentation cues are probabilistic indicators—not active 3D challenge-response liveness and never standalone legal proof of identity."}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Modal 1: Enroll / Update Reference Face Photo */}
      {enrollModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enroll reference face photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            className="w-full max-w-md rounded-xl border p-5 shadow-lg"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4
                  className="text-sm font-semibold"
                  style={{ color: "var(--ci-text)" }}
                >
                  {hasReferenceFace
                    ? "Update Reference Face Photo"
                    : "Upload Reference Face Photo"}
                </h4>
                <p
                  className="mt-0.5 text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  Select a clear, single-face JPEG, PNG, or WebP image (max 2 MB)
                  for {customer.fullName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnrollModalOpen(false)}
                className="rounded-lg p-1 hover:opacity-75 cursor-pointer"
                style={{ color: "var(--ci-text-secondary)" }}
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {enrollError ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-400/50 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{enrollError}</span>
              </div>
            ) : null}

            <div className="mt-4 space-y-3">
              <label
                className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <Upload
                  className="h-5 w-5"
                  style={{ color: "var(--ci-accent)" }}
                />
                <span
                  className="mt-2 text-xs font-semibold"
                  style={{ color: "var(--ci-text)" }}
                >
                  Choose image file
                </span>
                <span
                  className="mt-0.5 text-[11px]"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  JPEG, PNG, or WebP up to 2 MB
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleEnrollFileChange(e)}
                />
              </label>

              {enrollPreview ? (
                <div className="flex items-center gap-3 rounded-lg border p-2.5" style={{ borderColor: "var(--ci-border)", backgroundColor: "var(--ci-bg)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={enrollPreview}
                    alt="Selected reference preview"
                    className="h-16 w-16 rounded-lg object-cover"
                  />
                  <div className="text-xs">
                    <p className="font-medium" style={{ color: "var(--ci-text)" }}>
                      Photo ready for quality check
                    </p>
                    <p style={{ color: "var(--ci-text-secondary)" }}>
                      Server AI will verify that a single clear face is present before saving.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={enrollBusy}
                onClick={() => setEnrollModalOpen(false)}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!enrollPreview || enrollBusy}
                onClick={() => void handleSubmitEnrollment()}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: "var(--ci-accent)" }}
              >
                {enrollBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span>
                  {enrollBusy ? "Checking photo..." : "Save Reference Face"}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal 2: Run Verification Check (Upload Photo or Explicit Live Camera) */}
      {verifyModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Run identity verification check"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            className="w-full max-w-lg rounded-xl border p-5 shadow-lg"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4
                  className="text-sm font-semibold"
                  style={{ color: "var(--ci-text)" }}
                >
                  Run Identity Verification Check
                </h4>
                <p
                  className="mt-0.5 text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  Compare a new capture against {customer.fullName}&apos;s
                  enrolled reference face.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseVerifyModal}
                className="rounded-lg p-1 hover:opacity-75 cursor-pointer"
                style={{ color: "var(--ci-text-secondary)" }}
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Capture source selector */}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setVerifySourceTab("upload");
                  setCameraError(null);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={
                  verifySourceTab === "upload"
                    ? {
                        backgroundColor: "var(--ci-accent)",
                        borderColor: "var(--ci-accent)",
                        color: "#FFFFFF",
                      }
                    : {
                        backgroundColor: "var(--ci-bg)",
                        borderColor: "var(--ci-border)",
                        color: "var(--ci-text)",
                      }
                }
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Verification Photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerifySourceTab("camera");
                  setVerifyError(null);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={
                  verifySourceTab === "camera"
                    ? {
                        backgroundColor: "var(--ci-accent)",
                        borderColor: "var(--ci-accent)",
                        color: "#FFFFFF",
                      }
                    : {
                        backgroundColor: "var(--ci-bg)",
                        borderColor: "var(--ci-border)",
                        color: "var(--ci-text)",
                      }
                }
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Live Camera Snapshot</span>
              </button>
            </div>

            {verifyError ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-400/50 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            ) : null}

            {cameraError ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{cameraError}</span>
              </div>
            ) : null}

            <div className="mt-4">
              {verifySourceTab === "upload" ? (
                <label
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <Upload
                    className="h-5 w-5"
                    style={{ color: "var(--ci-accent)" }}
                  />
                  <span
                    className="mt-2 text-xs font-semibold"
                    style={{ color: "var(--ci-text)" }}
                  >
                    Upload verification photo
                  </span>
                  <span
                    className="mt-0.5 text-[11px]"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    JPEG, PNG, or WebP up to 2 MB (liveness marked Review required for static files)
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleProbeFileChange(e)}
                  />
                </label>
              ) : (
                <div
                  className="space-y-3 rounded-lg border p-3.5 text-center"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  {cameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="mx-auto max-h-56 w-full rounded-lg bg-black object-cover"
                      />
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={captureSnapshotFromCamera}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: "var(--ci-accent)" }}
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>Capture Snapshot</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          style={{
                            backgroundColor: "var(--ci-card)",
                            borderColor: "var(--ci-border)",
                            color: "var(--ci-text)",
                          }}
                        >
                          Stop Camera
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="py-4">
                      <Camera
                        className="mx-auto h-6 w-6"
                        style={{ color: "var(--ci-accent)" }}
                      />
                      <p
                        className="mt-2 text-xs"
                        style={{ color: "var(--ci-text-secondary)" }}
                      >
                        Camera access is off until you explicitly click below.
                      </p>
                      <button
                        type="button"
                        onClick={() => void startCameraOnDemand()}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: "var(--ci-accent)" }}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Start Camera</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {probePreview ? (
                <div
                  className="mt-3 flex items-center justify-between gap-3 rounded-lg border p-2.5"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={probePreview}
                      alt="Verification capture preview"
                      className="h-14 w-14 rounded-lg object-cover"
                    />
                    <div className="text-xs">
                      <p
                        className="font-semibold"
                        style={{ color: "var(--ci-text)" }}
                      >
                        Capture ready
                      </p>
                      <p style={{ color: "var(--ci-text-secondary)" }}>
                        Mode:{" "}
                        {probeCaptureMode === "LIVE_CAMERA"
                          ? "Live camera snapshot"
                          : "Uploaded photo"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProbePreview(null)}
                    className="text-[11px] font-semibold underline cursor-pointer"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    Clear
                  </button>
                </div>
              ) : null}

              <p
                className="mt-3 text-[11px] leading-relaxed"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Single-frame AI comparison evaluates facial consistency and
                passive presentation cues (not active 3D challenge-response
                liveness). Results are probabilistic investigative indicators.
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleCloseVerifyModal}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!probePreview || verifyBusy}
                onClick={() => void handleSubmitVerification()}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: "var(--ci-accent)" }}
              >
                {verifyBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>
                  {verifyBusy ? "Running verification..." : "Run Check"}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
