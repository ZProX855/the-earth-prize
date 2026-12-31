"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Gift,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CameraCaptureModal } from "@/components/CameraCaptureModal";
import type { AppLanguage } from "@/lib/i18n";
import { SPRING_SHEET } from "@/lib/motion";
import {
  BUILD_REWARD_POINTS,
  PRIZE_UNLOCK_POINTS,
} from "@/lib/rewards/rewardsService";
import type { BlueprintPlan } from "@/types/studio";

interface VerifyResult {
  verified: boolean;
  isLikelyAiOrScreen: boolean;
  confidence: number;
  reason: string;
  feedback: string;
}

interface BuildProofModalProps {
  open: boolean;
  blueprint: BlueprintPlan;
  currentPoints: number;
  alreadyRewarded: boolean;
  onVerifiedSuccess: (blueprint: BlueprintPlan) => { points: number; awarded: boolean };
  onOpenPrizes?: () => void;
  onClose: () => void;
  lang: AppLanguage;
}

function compressProofFile(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result);
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl: raw, mimeType: file.type || "image/jpeg" });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve({
          dataUrl: canvas.toDataURL("image/jpeg", 0.8),
          mimeType: "image/jpeg",
        });
      };
      img.onerror = () => resolve({ dataUrl: raw, mimeType: file.type || "image/jpeg" });
      img.src = raw;
    };
    reader.onerror = () => reject(new Error("Could not read selected image."));
    reader.readAsDataURL(file);
  });
}

export function BuildProofModal({
  open,
  blueprint,
  currentPoints,
  alreadyRewarded,
  onVerifiedSuccess,
  onOpenPrizes,
  onClose,
  lang,
}: BuildProofModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofMime, setProofMime] = useState("image/jpeg");
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [awardedPointsTotal, setAwardedPointsTotal] = useState<number | null>(null);

  const resetLocalState = () => {
    setProofUrl(null);
    setResult(null);
    setErrorMsg(null);
    setIsVerifying(false);
  };

  const handleClose = () => {
    resetLocalState();
    setShowCamera(false);
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressProofFile(file);
      setProofUrl(compressed.dataUrl);
      setProofMime(compressed.mimeType);
      setResult(null);
      setErrorMsg(null);
    } catch {
      setErrorMsg(
        lang === "ar"
          ? "تعذر قراءة الصورة. جرّب صورة أخرى."
          : "Could not read that photo. Please try another one."
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleSubmitProof = async () => {
    if (!proofUrl) return;
    setIsVerifying(true);
    setErrorMsg(null);
    setResult(null);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);

    try {
      const res = await fetch("/api/verify-build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          proofImageBase64: proofUrl,
          mimeType: proofMime,
          conceptTitle: blueprint.project_title,
          conceptDescription:
            blueprint.purposeSummary ||
            blueprint.steps.map((s) => s.title).join(", "),
          conceptSlug: blueprint.slug,
          targetFinalReference: blueprint.sketchImage || blueprint.previewImage,
          detectedMaterials: blueprint.items_detected.map((i) => i.label),
          language: lang,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<VerifyResult> & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(
          data.error ||
            (lang === "ar"
              ? "تعذر التحقق حالياً. يرجى إعادة المحاولة."
              : "Verification is temporarily unavailable. Please retry.")
        );
      }
      const parsed: VerifyResult = {
        verified: Boolean(data.verified),
        isLikelyAiOrScreen: Boolean(data.isLikelyAiOrScreen),
        confidence: typeof data.confidence === "number" ? data.confidence : 0,
        reason: data.reason || "",
        feedback: data.feedback || "",
      };
      setResult(parsed);

      if (parsed.verified && !parsed.isLikelyAiOrScreen) {
        const rewardRes = onVerifiedSuccess(blueprint);
        setAwardedPointsTotal(rewardRes.points);
      }
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "AbortError";
      setErrorMsg(
        isTimeout
          ? lang === "ar"
            ? "استغرق التحقق وقتاً طويلاً. يرجى المحاولة مجدداً."
            : "Verification timed out. Please tap Verify again."
          : err instanceof Error
            ? err.message
            : lang === "ar"
              ? "حدث خطأ غير متوقع."
              : "Could not verify photo. Please retry."
      );
    } finally {
      clearTimeout(timer);
      setIsVerifying(false);
    }
  };

  const totalAfterAward = awardedPointsTotal ?? currentPoints;
  const pctTowardPrize = Math.min(
    100,
    Math.round((totalAfterAward / PRIZE_UNLOCK_POINTS) * 100)
  );
  const remainingPts = Math.max(0, PRIZE_UNLOCK_POINTS - totalAfterAward);

  const modalBody = (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] flex items-end justify-center bg-[#114B5F]/55 backdrop-blur-md sm:items-center sm:p-4"
            onClick={handleClose}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="no-scrollbar max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[32px] bg-white p-5 shadow-2xl sm:rounded-[32px]"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                    <Award size={11} className="text-[#49974E]" />
                    <span>
                      {alreadyRewarded
                        ? lang === "ar"
                          ? "مكتمل ومكافأ"
                          : "Completed & Rewarded"
                        : `+${BUILD_REWARD_POINTS} ${lang === "ar" ? "نقطة" : "pts"}`}
                    </span>
                  </span>
                  <h3 className="mt-1.5 font-serif text-xl font-semibold leading-snug text-[#114B5F]">
                    {lang === "ar" ? "أثبت إنجازك" : "Verify Your Build"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#4A6068]">
                    {lang === "ar"
                      ? `التقط صورة حقيقية لـ "${blueprint.project_title}" للحصول على +${BUILD_REWARD_POINTS} نقطة.`
                      : `Take a real photo of your finished "${blueprint.project_title}" to earn +${BUILD_REWARD_POINTS} pts.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close proof modal"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Hidden file picker */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Success State */}
              {result?.verified && !result.isLikelyAiOrScreen ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-3xl border border-[#49974E]/30 bg-[#C9FFE2]/45 p-5 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#49974E] text-white shadow-[0_8px_20px_rgba(73,151,78,0.3)]">
                      <CheckCircle2 size={24} />
                    </div>
                    <h4 className="mt-3 font-serif text-xl font-semibold text-[#114B5F]">
                      {alreadyRewarded && awardedPointsTotal === null
                        ? lang === "ar"
                          ? "تم التحقق مسبقاً"
                          : "Build Verified!"
                        : lang === "ar"
                          ? `أحسنت! ربحت +${BUILD_REWARD_POINTS} نقطة`
                          : `Verified! +${BUILD_REWARD_POINTS} pts Earned`}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#4A6068]">
                      {result.feedback ||
                        result.reason ||
                        (lang === "ar"
                          ? "عمل رائع! تمت إضافة النقاط إلى رصيدك."
                          : "Awesome real-world build! Points are now in your Rewards balance.")}
                    </p>

                    <div className="mt-4 rounded-2xl bg-white p-3 text-start">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[#114B5F]">
                        <span>
                          {totalAfterAward.toLocaleString()} /{" "}
                          {PRIZE_UNLOCK_POINTS.toLocaleString()} pts
                        </span>
                        <span className="text-[#49974E]">{pctTowardPrize}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F4F8F7]">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pctTowardPrize}%` }}
                          transition={{ duration: 0.7 }}
                          className="h-full rounded-full bg-gradient-to-r from-[#119DA4] to-[#49974E]"
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] font-medium text-[#4A6068]">
                        {remainingPts === 0
                          ? lang === "ar"
                            ? "الجوائز مفتوحة الآن! يمكنك استبدال مكافأتك."
                            : "Prizes unlocked! Tap below to claim a reward."
                          : lang === "ar"
                            ? `متبقي ${remainingPts.toLocaleString()} نقطة لفتح الجوائز.`
                            : `${remainingPts.toLocaleString()} more pts to unlock Prizes.`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="rounded-full border border-[#DCE6E4] bg-[#F4F8F7] py-3 text-xs font-bold text-[#114B5F]"
                    >
                      {lang === "ar" ? "تم" : "Done"}
                    </button>
                    {onOpenPrizes && (
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          onOpenPrizes();
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#114B5F] py-3 text-xs font-bold text-[#C9FFE2]"
                      >
                        <Gift size={14} />
                        <span>{lang === "ar" ? "عرض الجوائز" : "View Prizes"}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {/* Proof Preview Frame or Empty Picker */}
                  {proofUrl ? (
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7]">
                      <img
                        src={proofUrl}
                        alt="Finished build proof"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={resetLocalState}
                        className="absolute bottom-2.5 end-2.5 inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#114B5F] shadow-sm"
                      >
                        <RotateCcw size={12} />
                        <span>{lang === "ar" ? "تغيير الصورة" : "Retake"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#119DA4]/50 bg-[#F4F8F7] p-5 text-center">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#114B5F]">
                        <ShieldCheck size={20} />
                      </div>
                      <p className="mt-2.5 text-xs font-semibold text-[#114B5F]">
                        {lang === "ar"
                          ? "صورة حقيقية بالهاتف فقط — بدون صور ذكاء اصطناعي أو شاشة"
                          : "Real photo only — no AI images or screenshots"}
                      </p>
                      <p className="mt-1 text-[11px] text-[#4A6068]">
                        {lang === "ar"
                          ? "الأخطاء البسيطة واللمسات الإبداعية مقبولة تماماً!"
                          : "DIY imperfections and creative tweaks are totally welcome."}
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setShowCamera(true)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#114B5F] px-3 py-2.5 text-xs font-bold text-[#C9FFE2]"
                        >
                          <Camera size={14} className="shrink-0" />
                          <span className="whitespace-nowrap">
                            {lang === "ar" ? "استخدم الكاميرا" : "Use Camera"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DCE6E4] bg-white px-3 py-2.5 text-xs font-bold text-[#114B5F]"
                        >
                          <Upload size={14} className="shrink-0 text-[#119DA4]" />
                          <span className="whitespace-nowrap">
                            {lang === "ar" ? "رفع صورة" : "Upload Photo"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Rejection Feedback Card */}
                  {result && (!result.verified || result.isLikelyAiOrScreen) && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950">
                      <div className="flex items-start gap-2">
                        <AlertTriangle
                          size={16}
                          className="mt-0.5 shrink-0 text-amber-700"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold">
                            {result.isLikelyAiOrScreen
                              ? lang === "ar"
                                ? "يبدو أن الصورة مولّدة أو مصوّرة من شاشة"
                                : "Looks like an AI image or screen photo"
                              : lang === "ar"
                                ? "الصورة لا تطابق الفكرة المطلوبة"
                                : "Build didn’t match this project"}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-amber-900">
                            {result.feedback ||
                              result.reason ||
                              (lang === "ar"
                                ? "يرجى التقاط صورة حقيقية أوضح لقطعتك المكتملة."
                                : "Please retake a clear real-world photo of your finished build.")}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-800">
                      {errorMsg}
                    </p>
                  )}

                  {/* Actions */}
                  {proofUrl && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowCamera(true)}
                        disabled={isVerifying}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] py-3 text-xs font-bold text-[#114B5F] disabled:opacity-50"
                      >
                        <Camera size={14} />
                        <span>{lang === "ar" ? "إعادة التصوير" : "Retake Photo"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSubmitProof()}
                        disabled={isVerifying}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#49974E] py-3 text-xs font-bold text-white shadow-[0_8px_20px_rgba(73,151,78,0.28)] disabled:opacity-60"
                      >
                        {isVerifying ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>{lang === "ar" ? "جاري الفحص…" : "Verifying…"}</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck size={14} />
                            <span>
                              {lang === "ar" ? "تحقق واربح" : "Verify Build"}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <CameraCaptureModal
        open={showCamera}
        title={lang === "ar" ? "تصوير القطعة المكتملة" : "Capture Finished Build"}
        framingHint={
          lang === "ar"
            ? "ضع القطعة المكتملة في منتصف الإطار بإضاءة جيدة"
            : "Center your finished build in good light"
        }
        onCapture={(dataUrl, mime) => {
          setProofUrl(dataUrl);
          setProofMime(mime);
          setResult(null);
          setErrorMsg(null);
        }}
        onFallbackUpload={() => fileInputRef.current?.click()}
        onClose={() => setShowCamera(false)}
        lang={lang}
      />
    </>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modalBody, document.body);
}
