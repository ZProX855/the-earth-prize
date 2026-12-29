"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, DraftingCompass, Layers, Recycle } from "lucide-react";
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
      className="relative flex min-h-[100dvh] sm:min-h-[820px] flex-col justify-between overflow-hidden bg-[#114B5F] px-7 pb-10 pt-12 text-white"
    >
      {/* Ambient slow-breathing organic aurora mesh */}
      <motion.div
        animate={{
          scale: [1, 1.08, 1],
          opacity: [0.14, 0.2, 0.14],
        }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -right-24 -top-20 h-80 w-80 rounded-full bg-[#119DA4] blur-3xl"
      />
      <motion.div
        animate={{
          scale: [1, 1.1, 1],
          opacity: [0.1, 0.16, 0.1],
        }}
        transition={{
          duration: 10,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 1.5,
        }}
        className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-[#C9FFE2] blur-3xl"
      />
      <motion.div
        animate={{
          scale: [1, 1.06, 1],
          opacity: [0.12, 0.18, 0.12],
        }}
        transition={{
          duration: 9,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 0.8,
        }}
        className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-[#49974E] blur-3xl"
      />

      {/* Top Brand Mark */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
        className="relative z-10 flex items-center justify-between"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#C9FFE2]/30 bg-[#119DA4]/25 backdrop-blur-sm">
            <Recycle size={18} strokeWidth={1.7} className="text-[#C9FFE2]" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C9FFE2]">
            {t.appName}
          </span>
        </div>
        <span className="rounded-full border border-[#C9FFE2]/25 bg-white/10 px-3 py-1 text-[11px] font-medium text-[#C9FFE2] backdrop-blur-sm">
          {t.regionTag}
        </span>
      </motion.div>

      {/* Center Minimalist Architectural & Botanical Layered Composition */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.1, ease: EASE_EDITORIAL }}
        className="relative z-10 my-6 flex flex-col items-center"
      >
        <div className="relative h-64 w-full max-w-[320px]">
          <svg
            viewBox="0 0 320 250"
            className="h-full w-full overflow-visible"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M36 226C36 168 78 122 134 122C134 180 92 226 36 226Z"
              fill="#119DA4"
              fillOpacity="0.22"
            />
            <path
              d="M284 226C284 156 236 104 176 104C176 174 224 226 284 226Z"
              fill="#49974E"
              fillOpacity="0.28"
            />
            <path
              d="M160 228C160 154 202 88 256 64C256 138 214 204 160 228Z"
              fill="#C9FFE2"
              fillOpacity="0.12"
            />
            <motion.circle
              cx="160"
              cy="118"
              r="78"
              stroke="#C9FFE2"
              strokeOpacity="0.28"
              strokeWidth="1.2"
              strokeDasharray="6 6"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.4, ease: EASE_EDITORIAL }}
            />
            <motion.circle
              cx="160"
              cy="118"
              r="54"
              stroke="#119DA4"
              strokeOpacity="0.65"
              strokeWidth="1.2"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, delay: 0.15, ease: EASE_EDITORIAL }}
            />
            <motion.path
              d="M160 72L202 96V144L160 168L118 144V96L160 72Z"
              stroke="#C9FFE2"
              strokeWidth="1.35"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.1, delay: 0.25, ease: EASE_EDITORIAL }}
            />
            <motion.path
              d="M160 72V120M160 120L202 96M160 120L118 96M160 120V168"
              stroke="#C9FFE2"
              strokeOpacity="0.7"
              strokeWidth="1.15"
              strokeDasharray="3 3"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1, delay: 0.4, ease: EASE_EDITORIAL }}
            />
          </svg>

          {/* Glassmorphic floating depth card 1 */}
          <motion.div
            initial={{ opacity: 0, x: -14, y: 8 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.6, delay: 0.35, ease: EASE_EDITORIAL }}
            className="absolute left-0 top-3 flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-md"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#C9FFE2] text-[#114B5F]">
              <DraftingCompass size={14} strokeWidth={1.8} />
            </div>
            <div>
              <p className="text-[10px] font-medium text-[#C9FFE2]/80">
                {lang === "ar" ? "مخطط هندسي" : "Technical Blueprint"}
              </p>
              <p className="text-[11px] font-semibold text-white">
                {lang === "ar" ? "٤٥٠ جم ← منظم مكتب" : "450g PET → Caddy"}
              </p>
            </div>
          </motion.div>

          {/* Glassmorphic floating depth card 2 */}
          <motion.div
            initial={{ opacity: 0, x: 14, y: -8 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.6, delay: 0.48, ease: EASE_EDITORIAL }}
            className="absolute bottom-2 right-0 flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-md"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#49974E] text-white">
              <Layers size={14} strokeWidth={1.8} />
            </div>
            <div>
              <p className="text-[10px] font-medium text-[#C9FFE2]/80">
                {lang === "ar" ? "صنّاع محليون" : "Local Makers"}
              </p>
              <p className="text-[11px] font-semibold text-white">
                {lang === "ar" ? "القاهرة • الإسكندرية" : "Cairo • Alex • Amman"}
              </p>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Bottom Editorial Copy + CTA */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.25, ease: EASE_EDITORIAL }}
        className="relative z-10 space-y-6"
      >
        <div className="space-y-3">
          <h1 className="font-serif text-[32px] font-semibold leading-[1.15] tracking-tight text-white">
            {t.onboardingHeadline}
          </h1>
          <p className="text-[15px] leading-relaxed text-[#C9FFE2]/85">
            {t.onboardingSubtitle}
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_UI}
          onClick={onEnter}
          className="group flex w-full items-center justify-center gap-2.5 rounded-full bg-[#C9FFE2] px-6 py-4 text-[15px] font-bold text-[#114B5F] shadow-[0_12px_30px_rgba(0,0,0,0.2)] transition-colors hover:bg-white"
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
