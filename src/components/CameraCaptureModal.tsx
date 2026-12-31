"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AppLanguage } from "@/lib/i18n";
import { useRegisterOverlay } from "@/lib/modalContext";
import { SPRING_SHEET } from "@/lib/motion";

interface CameraCaptureModalProps {
  open: boolean;
  title?: string;
  framingHint?: string;
  onCapture: (dataUrl: string, mimeType: string) => void;
  onFallbackUpload?: () => void;
  onClose: () => void;
  lang: AppLanguage;
}

export function CameraCaptureModal({
  open,
  title,
  framingHint,
  onCapture,
  onFallbackUpload,
  onClose,
  lang,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const isClient = typeof document !== "undefined";
  useRegisterOverlay(open);

  const stopTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user", cancelledRef: { current: boolean }) => {
      stopTracks();
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelledRef.current) {
          setIsStarting(false);
          setErrorMsg(
            lang === "ar"
              ? "الكاميرا غير مدعومة في هذا المتصفح. يمكنك رفع صورة بدلاً من ذلك."
              : "Camera access is not supported in this browser. Please use Upload Photo instead."
          );
        }
        return;
      }

      if (!cancelledRef.current) {
        setErrorMsg(null);
        setIsStarting(true);
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (cancelledRef.current) {
          for (const track of stream.getTracks()) {
            try {
              track.stop();
            } catch {
              // Ignore stop errors
            }
          }
          return;
        }
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (!cancelledRef.current) {
            const videoInputs = devices.filter((d) => d.kind === "videoinput");
            setHasMultipleCameras(videoInputs.length > 1);
          }
        }
      } catch (err) {
        if (cancelledRef.current) return;
        const isDenied =
          err instanceof DOMException &&
          (err.name === "NotAllowedError" ||
            err.name === "PermissionDeniedError");
        setErrorMsg(
          isDenied
            ? lang === "ar"
              ? "تم رفض إذن الكاميرا. اسمح بالوصول من إعدادات المتصفح أو اختر رفع صورة."
              : "Camera permission was denied. Allow camera access in your browser settings or use Upload Photo."
            : lang === "ar"
              ? "تعذر تشغيل الكاميرا الآن. يمكنك رفع صورة مباشرة."
              : "Could not start the camera right now. You can use Upload Photo instead."
        );
      } finally {
        if (!cancelledRef.current) {
          setIsStarting(false);
        }
      }
    },
    [stopTracks, lang]
  );

  useEffect(() => {
    if (!open || capturedUrl) {
      stopTracks();
      return;
    }

    const cancelledRef = { current: false };
    const timer = window.setTimeout(() => {
      if (!cancelledRef.current) {
        void startCamera(facingMode, cancelledRef);
      }
    }, 0);

    return () => {
      cancelledRef.current = true;
      window.clearTimeout(timer);
      stopTracks();
    };
  }, [open, facingMode, capturedUrl, startCamera, stopTracks]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const targetW = Math.max(1, Math.round(video.videoWidth * scale));
    const targetH = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    stopTracks();
    setCapturedUrl(dataUrl);
  };

  const handleRetake = () => {
    setCapturedUrl(null);
  };

  const handleUsePhoto = () => {
    if (!capturedUrl) return;
    const url = capturedUrl;
    stopTracks();
    setCapturedUrl(null);
    setErrorMsg(null);
    onCapture(url, "image/jpeg");
    onClose();
  };

  const handleClose = () => {
    stopTracks();
    setCapturedUrl(null);
    setErrorMsg(null);
    onClose();
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0B2A36]/85 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ y: 32, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 32, opacity: 0, scale: 0.98 }}
            transition={SPRING_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="no-scrollbar max-h-[94dvh] w-full max-w-[430px] overflow-y-auto rounded-[28px] bg-[#0F2C38] text-white shadow-2xl sm:rounded-[32px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pb-3 pt-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#C9FFE2]/80">
                  {lang === "ar" ? "الكاميرا المباشرة" : "Live Camera"}
                </p>
                <h3 className="truncate font-serif text-lg font-semibold text-white">
                  {title ||
                    (lang === "ar" ? "التقاط صورة واضحة" : "Capture a Clear Photo")}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {!capturedUrl && hasMultipleCameras && !errorMsg && (
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    aria-label="Flip camera"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                  >
                    <SwitchCamera size={17} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close camera"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Viewfinder */}
            <div className="relative mx-4 aspect-[4/3] overflow-hidden rounded-2xl bg-black">
              {capturedUrl ? (
                <img
                  src={capturedUrl}
                  alt="Captured preview"
                  className="h-full w-full object-cover"
                />
              ) : errorMsg ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <Camera size={28} className="mb-3 text-[#C9FFE2]/80" />
                  <p className="text-xs leading-relaxed text-white/90">
                    {errorMsg}
                  </p>
                  {onFallbackUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onFallbackUpload();
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2] px-4 py-2 text-xs font-bold text-[#114B5F]"
                    >
                      <Upload size={13} />
                      <span>
                        {lang === "ar" ? "رفع صورة بدلاً" : "Upload Photo"}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${
                      facingMode === "user" ? "scale-x-[-1]" : ""
                    }`}
                  />
                  {/* Subtle Framing Guide */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-5 rounded-2xl border border-dashed border-[#C9FFE2]/75"
                  >
                    <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-xl border-l-2 border-t-2 border-[#C9FFE2]" />
                    <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-xl border-r-2 border-t-2 border-[#C9FFE2]" />
                    <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-[#C9FFE2]" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-xl border-b-2 border-r-2 border-[#C9FFE2]" />
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                    <span className="rounded-full bg-black/55 px-3 py-1 text-[11px] font-semibold text-[#C9FFE2] backdrop-blur-sm">
                      {framingHint ||
                        (lang === "ar"
                          ? "ضع العنصر في المنتصف"
                          : "Center your item")}
                    </span>
                  </div>
                  {isStarting && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                      <RefreshCw size={22} className="animate-spin text-[#C9FFE2]" />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Action Bar */}
            <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
              {capturedUrl ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 py-3 text-xs font-bold text-white"
                  >
                    <RotateCcw size={14} />
                    <span>{lang === "ar" ? "إعادة الالتقاط" : "Retake"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUsePhoto}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#49974E] py-3 text-xs font-bold text-white shadow-[0_10px_24px_rgba(73,151,78,0.35)]"
                  >
                    <Check size={15} />
                    <span>{lang === "ar" ? "استخدام الصورة" : "Use Photo"}</span>
                  </button>
                </div>
              ) : errorMsg ? (
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full rounded-full border border-white/25 bg-white/10 py-3 text-xs font-bold text-white"
                >
                  {lang === "ar" ? "إغلاق" : "Close"}
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white"
                  >
                    {lang === "ar" ? "إلغاء" : "Cancel"}
                  </button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    disabled={isStarting}
                    onClick={handleCaptureFrame}
                    aria-label="Capture photo"
                    className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#C9FFE2] bg-white shadow-[0_8px_28px_rgba(201,255,226,0.35)] disabled:opacity-50"
                  >
                    <span className="h-11 w-11 rounded-full bg-[#49974E]" />
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onFallbackUpload) {
                        handleClose();
                        onFallbackUpload();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white"
                  >
                    <Upload size={13} />
                    <span>{lang === "ar" ? "رفع" : "Upload"}</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!isClient) return null;
  return createPortal(modalContent, document.body);
}
