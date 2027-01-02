"use client";

import { motion } from "framer-motion";
import { Camera, CheckCircle2, RefreshCw, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import type { AppLanguage } from "@/lib/i18n";
import { useAutoTranslateList } from "@/lib/translateClient";
import type { MissingAngle } from "@/types/studio";

interface MissingAnglesCardProps {
  angles: MissingAngle[];
  capturedAngleIds: string[];
  isReanalyzing?: boolean;
  onCaptureAngle: (angle: MissingAngle) => void;
  onUploadAngleFile: (angle: MissingAngle, file: File) => void;
  onReanalyze?: () => void;
  onDismiss: () => void;
  lang: AppLanguage;
}

export function MissingAnglesCard({
  angles,
  capturedAngleIds,
  isReanalyzing = false,
  onCaptureAngle,
  onUploadAngleFile,
  onReanalyze,
  onDismiss,
  lang,
}: MissingAnglesCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingUploadAngle, setPendingUploadAngle] =
    useState<MissingAngle | null>(null);

  const { tr } = useAutoTranslateList(
    angles.flatMap((a) => [a.label, a.reason, a.promptHint]),
    lang
  );

  if (angles.length === 0) return null;

  const capturedCount = angles.filter((a) =>
    capturedAngleIds.includes(a.id)
  ).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl border border-[#119DA4]/35 bg-white p-4 shadow-[0_8px_28px_rgba(17,75,95,0.08)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#119DA4]">
            {lang === "ar" ? "تحسين الدقة من زوايا إضافية" : "Active Multi-View Capture"}
          </p>
          <h3 className="mt-0.5 font-serif text-base font-semibold leading-snug text-[#114B5F]">
            {lang === "ar"
              ? "زوايا سريعة لفهم التفاصيل المخفية"
              : "Quick angles for better accuracy"}
          </h3>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss requested angles"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
        >
          <X size={14} />
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && pendingUploadAngle) {
            onUploadAngleFile(pendingUploadAngle, file);
          }
          setPendingUploadAngle(null);
          e.target.value = "";
        }}
      />

      <div className="mt-3 space-y-2.5">
        {angles.map((angle) => {
          const done = capturedAngleIds.includes(angle.id);
          return (
            <div
              key={angle.id}
              className={`rounded-2xl border p-3 transition-colors ${
                done
                  ? "border-[#49974E]/40 bg-[#C9FFE2]/45"
                  : "border-[#DCE6E4] bg-[#F4F8F7]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {done && (
                      <CheckCircle2 size={14} className="shrink-0 text-[#49974E]" />
                    )}
                    <span className="text-xs font-bold text-[#114B5F]">
                      {tr(angle.label)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#4A6068]">
                    {tr(angle.reason)}
                  </p>
                </div>

                {!done && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCaptureAngle(angle)}
                      aria-label={`Capture ${angle.label}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#114B5F] px-2.5 py-1.5 text-[10px] font-bold text-[#C9FFE2]"
                    >
                      <Camera size={12} />
                      <span>{lang === "ar" ? "كاميرا" : "Snap"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingUploadAngle(angle);
                        fileInputRef.current?.click();
                      }}
                      aria-label={`Upload ${angle.label}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE6E4] bg-white text-[#114B5F]"
                    >
                      <Upload size={12} className="text-[#119DA4]" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="text-[11px] font-semibold text-[#4A6068]"
        >
          {lang === "ar" ? "تخطي والمتابعة" : "Skip — continue anyway"}
        </button>

        {capturedCount > 0 && onReanalyze && (
          <button
            type="button"
            disabled={isReanalyzing}
            onClick={onReanalyze}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#49974E] px-3.5 py-2 text-[11px] font-bold text-white disabled:opacity-60"
          >
            <RefreshCw size={12} className={isReanalyzing ? "animate-spin" : ""} />
            <span>
              {lang === "ar"
                ? `إعادة التحليل (${capturedCount})`
                : `Re-analyze (${capturedCount})`}
            </span>
          </button>
        )}
      </div>
    </motion.div>
  );
}
