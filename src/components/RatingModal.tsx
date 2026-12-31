"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Star, X } from "lucide-react";
import { useState } from "react";
import { MascotAvatar, type ScrapiePose } from "@/components/MascotAvatar";
import type { AppLanguage } from "@/lib/i18n";
import { OverlayPortal, useRegisterOverlay } from "@/lib/modalContext";
import { SPRING_SHEET } from "@/lib/motion";

interface RatingModalProps {
  open: boolean;
  projectTitle: string;
  lang: AppLanguage;
  onSubmit: (rating: number, note: string) => void;
  onSkip: () => void;
}

const STAR_VALUES = [1, 2, 3, 4, 5];

export function RatingModal({
  open,
  projectTitle,
  lang,
  onSubmit,
  onSkip,
}: RatingModalProps) {
  const [rating, setRating] = useState(5);
  const [note, setNote] = useState("");
  useRegisterOverlay(open);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(rating, note.trim());
    setNote("");
  };

  return (
    <OverlayPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onSkip}
            className="fixed inset-0 z-[115] flex items-end justify-center bg-[#114B5F]/45 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:pb-0"
          >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 36, opacity: 0, scale: 0.98 }}
            transition={SPRING_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] rounded-[28px] border border-[#DCE6E4] bg-white p-5 shadow-[0_24px_60px_rgba(17,75,95,0.22)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MascotAvatar
                  pose={
                    (rating >= 5
                      ? "love"
                      : rating >= 4
                        ? "ok"
                        : rating === 3
                          ? "thinking"
                          : "sad") as ScrapiePose
                  }
                  size={60}
                  float={false}
                />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#119DA4]">
                    {lang === "ar" ? "تقييم المخطط" : "Quick Feedback"}
                  </p>
                  <h3 className="mt-0.5 font-serif text-lg font-semibold leading-snug text-[#114B5F]">
                    {rating <= 2
                      ? lang === "ar"
                        ? "أوه! إيه اللي ما عجبكش؟"
                        : "Oops! What felt off?"
                      : lang === "ar"
                        ? "كيف كان هذا المشروع؟"
                        : "How was this blueprint?"}
                  </h3>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[#4A6068]">
                    {projectTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Skip rating"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {/* 1–5 Star Selector + Quick 4.5 toggle */}
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F4F8F7] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5">
                  {STAR_VALUES.map((star) => {
                    const active = rating >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-0.5 transition-transform hover:scale-110 active:scale-95"
                      >
                        <Star
                          size={24}
                          className={
                            active
                              ? "fill-[#49974E] text-[#49974E]"
                              : "text-[#C5D5D2]"
                          }
                        />
                      </button>
                    );
                  })}
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#114B5F] shadow-sm">
                  {rating.toFixed(rating % 1 === 0 ? 0 : 1)} / 5
                </span>
              </div>

              {rating >= 4 && (
                <div className="flex items-center gap-1.5 rounded-xl bg-[#C9FFE2]/55 px-3 py-1.5 text-[11px] font-semibold text-[#114B5F]">
                  <CheckCircle2 size={13} className="shrink-0 text-[#49974E]" />
                  <span>
                    {lang === "ar"
                      ? "سيتم حفظ الرسومات المعتمدة للعرض الفوري مستقبلاً."
                      : "4–5★ auto-caches these visuals for instant future reuse."}
                  </span>
                </div>
              )}
              {rating <= 2 && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                  {lang === "ar"
                    ? "قولي إيه اللي كان ناقص علشان سكرابي يصلّحه المرة الجاية!"
                    : "Oops! Tell Scrapie what felt off so I can fix it next time."}
                </p>
              )}

              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  lang === "ar"
                    ? "ملاحظة اختيارية لتحسين الدقة مستقبلاً…"
                    : "Optional note: what worked well or needs refining?"
                }
                className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSkip}
                  className="flex-1 rounded-full border border-[#DCE6E4] bg-white py-2.5 text-xs font-bold text-[#4A6068]"
                >
                  {lang === "ar" ? "تخطي" : "Skip"}
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-full bg-[#114B5F] py-2.5 text-xs font-bold text-[#C9FFE2]"
                >
                  {lang === "ar" ? "إرسال التقييم" : "Submit Rating"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </OverlayPortal>
  );
}
