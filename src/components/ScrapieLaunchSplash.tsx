"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { MascotAvatar } from "@/components/MascotAvatar";
import { BRAND_NAME, BRAND_NAME_AR } from "@/lib/brandConfig";
import type { AppLanguage } from "@/lib/i18n";

interface ScrapieLaunchSplashProps {
  lang: AppLanguage;
  onFinish?: () => void;
}

const WIPE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function ScrapieLaunchSplash({
  lang,
  onFinish,
}: ScrapieLaunchSplashProps) {
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const holdMs = prefersReducedMotion ? 750 : 1750;
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, holdMs);

    return () => {
      window.clearTimeout(hideTimer);
    };
  }, [prefersReducedMotion]);

  if (!mounted) return null;

  const brandName = lang === "ar" ? BRAND_NAME_AR : BRAND_NAME;

  return (
    <AnimatePresence
      onExitComplete={() => {
        setMounted(false);
        onFinish?.();
      }}
    >
      {visible && (
        <motion.div
          key="scrapie-launch-splash"
          aria-label="Scrapie loading intro"
          initial={{ y: "0%", opacity: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0.25 } }
              : {
                  y: "-100%",
                  scale: 1.02,
                  transition: { duration: 0.6, ease: WIPE_EASE },
                }
          }
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#0E4658] via-[#116472] to-[#1A8A88] px-6 text-white dark:from-[#081318] dark:via-[#0E3442] dark:to-[#116472]"
        >
          {/* Ambient soft mint halo */}
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : { scale: [1, 1.12, 1], opacity: [0.22, 0.34, 0.22] }
            }
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute h-72 w-72 rounded-full bg-[#C9FFE2] blur-3xl"
          />

          {/* Centered Mascot + Wordmark + Minimal Loading Bar */}
          <div className="relative z-10 flex flex-col items-center gap-4 text-center">
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.7, y: 18 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 240, damping: 18 }}
              className="relative"
            >
              <MascotAvatar
                pose="happy"
                size={188}
                float={!prefersReducedMotion}
                priority
              />
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.14, ease: WIPE_EASE }}
              className="space-y-1"
            >
              <h1 className="font-serif text-4xl font-bold tracking-tight text-white">
                {brandName}
              </h1>
              <p className="text-xs font-medium tracking-wide text-[#C9FFE2]/85">
                {lang === "ar"
                  ? "حوّل المخلفات إلى تصاميم ذكية"
                  : "Upcycling made playful & precise"}
              </p>
            </motion.div>

            {/* Minimal glowing loading progress bar */}
            <div className="mt-3 h-1.5 w-36 overflow-hidden rounded-full bg-white/20">
              <motion.div
                initial={{ width: "8%" }}
                animate={{ width: "100%" }}
                transition={{
                  duration: prefersReducedMotion ? 0.6 : 1.55,
                  ease: WIPE_EASE,
                }}
                className="h-full rounded-full bg-gradient-to-r from-[#C9FFE2] via-[#7ED98A] to-[#FFFFFF]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
