"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { MascotAvatar } from "@/components/MascotAvatar";
import { BRAND_NAME, BRAND_NAME_AR } from "@/lib/brandConfig";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL, SPRING_UI } from "@/lib/motion";

interface OnboardingScreenProps {
  onEnter: () => void;
  t: Translations;
  lang: AppLanguage;
}

export function OnboardingScreen({ onEnter, t, lang }: OnboardingScreenProps) {
  const ArrowIcon = lang === "ar" ? ArrowLeft : ArrowRight;
  const brandTitle = lang === "ar" ? BRAND_NAME_AR : BRAND_NAME;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.42, ease: EASE_EDITORIAL }}
      className="relative flex min-h-[100dvh] flex-col justify-between overflow-hidden bg-gradient-to-b from-[#0E4658] via-[#116472] to-[#1A8A88] px-7 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-12 text-white sm:min-h-[820px]"
    >
      {/* Atmospheric eco-mint / teal glowing aura */}
      <motion.div
        animate={{ scale: [1, 1.09, 1], opacity: [0.22, 0.34, 0.22] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-1/2 top-[28%] h-72 w-72 -translate-x-1/2 rounded-full bg-[#C9FFE2] blur-3xl"
      />
      <motion.div
        animate={{ scale: [1, 1.07, 1], opacity: [0.16, 0.26, 0.16] }}
        transition={{
          duration: 9,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 1.2,
        }}
        className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-[#49974E] blur-3xl"
      />

      {/* Top Brand Pill */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
        className="relative z-10 flex items-center justify-between"
      >
        <div className="flex items-center gap-2.5">
          <img
            src="/icons/icon-192x192.png"
            alt={brandTitle}
            className="h-9 w-9 rounded-2xl border border-white/25 object-cover shadow-md"
          />
          <span className="font-serif text-lg font-bold tracking-tight text-white">
            {brandTitle}
          </span>
        </div>
        <span className="rounded-full border border-[#C9FFE2]/25 bg-white/10 px-3 py-1 text-[11px] font-medium text-[#C9FFE2] backdrop-blur-sm">
          {t.regionTag}
        </span>
      </motion.div>

      {/* Center Hero Mascot Pop-in + Floating Idle */}
      <div className="relative z-10 my-auto flex flex-col items-center justify-center py-8 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.72, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 18, delay: 0.08 }}
          className="relative flex items-center justify-center"
        >
          <span
            aria-hidden="true"
            className="absolute inset-4 rounded-full bg-[#C9FFE2]/30 blur-2xl"
          />
          <MascotAvatar pose="happy" size={220} float priority />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.22, ease: EASE_EDITORIAL }}
          className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#C9FFE2]/30 bg-white/12 px-4 py-1 text-[11px] font-bold tracking-wide text-[#C9FFE2] backdrop-blur-sm"
        >
          <span className="h-2 w-2 rounded-full bg-[#7ED98A]" />
          <span>
            {lang === "ar" ? "مساعدك الذكي لإعادة التدوير" : "Your Upcycling Buddy"}
          </span>
        </motion.div>
      </div>

      {/* Bottom Copy + Primary CTA */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.26, ease: EASE_EDITORIAL }}
        className="relative z-10 space-y-5"
      >
        <div className="space-y-2.5 text-center sm:text-start">
          <h1 className="font-serif text-[32px] font-semibold leading-[1.14] tracking-tight text-white">
            {t.onboardingHeadline}
          </h1>
          <p className="text-[13.5px] leading-relaxed text-[#C9FFE2]/90">
            {t.onboardingSubtitle}
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_UI}
          onClick={onEnter}
          className="group flex w-full items-center justify-center gap-2.5 rounded-full bg-[#49974E] px-6 py-4 text-[15px] font-bold text-white shadow-[0_14px_34px_rgba(0,0,0,0.26)] transition-colors hover:bg-[#3f8543]"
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
