"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Recycle } from "lucide-react";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL, SPRING_UI } from "@/lib/motion";

interface OnboardingScreenProps {
  onEnter: () => void;
  t: Translations;
  lang: AppLanguage;
}

export function OnboardingScreen({ onEnter, t, lang }: OnboardingScreenProps) {
  const ArrowIcon = lang === "ar" ? ArrowLeft : ArrowRight;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
      className="relative flex min-h-[100dvh] sm:min-h-[820px] flex-col justify-between overflow-hidden bg-[#114B5F] px-7 pb-11 pt-12 text-white"
    >
      {/* Subtle breathing ambient gradient accents */}
      <motion.div
        animate={{
          scale: [1, 1.08, 1],
          opacity: [0.14, 0.22, 0.14],
        }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#119DA4] blur-3xl"
      />
      <motion.div
        animate={{
          scale: [1, 1.06, 1],
          opacity: [0.12, 0.18, 0.12],
        }}
        transition={{
          duration: 10,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 1.2,
        }}
        className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-[#49974E] blur-3xl"
      />

      {/* Top Minimal Brand Pill */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
        className="relative z-10 flex items-center justify-between"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#C9FFE2]/25 bg-white/10 backdrop-blur-sm">
            <Recycle size={17} strokeWidth={1.6} className="text-[#C9FFE2]" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9FFE2]">
            {t.appName}
          </span>
        </div>
        <span className="rounded-full border border-[#C9FFE2]/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-[#C9FFE2]/90 backdrop-blur-sm">
          {t.regionTag}
        </span>
      </motion.div>

      {/* Center Ultra-Minimal Architectural Geometric Emblem */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.65, delay: 0.1, ease: EASE_EDITORIAL }}
        className="relative z-10 my-auto flex flex-col items-center justify-center py-10"
      >
        <div className="relative flex h-44 w-44 items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="h-full w-full overflow-visible"
            fill="none"
            aria-hidden="true"
          >
            <motion.circle
              cx="90"
              cy="90"
              r="76"
              stroke="#C9FFE2"
              strokeOpacity="0.22"
              strokeWidth="1.2"
              strokeDasharray="4 6"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, ease: EASE_EDITORIAL }}
            />
            <motion.circle
              cx="90"
              cy="90"
              r="56"
              stroke="#119DA4"
              strokeOpacity="0.7"
              strokeWidth="1.25"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.0, delay: 0.1, ease: EASE_EDITORIAL }}
            />
            <motion.path
              d="M90 48L126 69V111L90 132L54 111V69L90 48Z"
              stroke="#C9FFE2"
              strokeWidth="1.35"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.0, delay: 0.2, ease: EASE_EDITORIAL }}
            />
            <motion.path
              d="M90 48V90M90 90L126 69M90 90L54 69M90 90V132"
              stroke="#C9FFE2"
              strokeOpacity="0.55"
              strokeWidth="1.15"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, delay: 0.35, ease: EASE_EDITORIAL }}
            />
            <circle cx="90" cy="90" r="4" fill="#49974E" />
          </svg>
        </div>
      </motion.div>

      {/* Bottom Editorial Copy + CTA */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.2, ease: EASE_EDITORIAL }}
        className="relative z-10 space-y-6"
      >
        <div className="space-y-3">
          <h1 className="font-serif text-[34px] font-semibold leading-[1.12] tracking-tight text-white">
            {t.onboardingHeadline}
          </h1>
          <p className="line-clamp-2 text-[14px] leading-relaxed text-[#C9FFE2]/85">
            {t.onboardingSubtitle}
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_UI}
          onClick={onEnter}
          className="group flex w-full items-center justify-center gap-2.5 rounded-full bg-[#49974E] px-6 py-4 text-[15px] font-bold text-white shadow-[0_12px_30px_rgba(0,0,0,0.22)] transition-colors hover:bg-[#3f8543]"
        >
          <span>{t.enterStudio}</span>
          <ArrowIcon
            size={18}
            strokeWidth={2.2}
            className="transition-transform group-hover:translate-x-0.5"
          />
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
