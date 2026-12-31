"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { MascotAvatar } from "@/components/MascotAvatar";
import type { Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";

interface AiBlueprintLoaderProps {
  mode: "ideas" | "blueprint";
  t: Translations;
}

export function AiBlueprintLoader({ mode, t }: AiBlueprintLoaderProps) {
  const [stageIndex, setStageIndex] = useState(0);

  const messages =
    mode === "ideas"
      ? [
          t.studio.loader.analyzing,
          t.studio.loader.safety,
          t.studio.loader.concepts,
        ]
      : [t.studio.loader.analyzing, t.studio.loader.safety, t.studio.loader.manual];

  useEffect(() => {
    const t1 = setTimeout(() => setStageIndex(1), 950);
    const t2 = setTimeout(() => setStageIndex(2), 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [mode]);

  const progressPct = stageIndex === 0 ? 34 : stageIndex === 1 ? 68 : 92;
  const loaderPose =
    mode === "blueprint" || stageIndex >= 2 ? "engineer" : "thinking";

  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl border border-[#DCE6E4] bg-[#FFFFFF] px-6 py-9 text-center shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
      {/* Dynamic Scrapie Mascot Pose */}
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute inset-2 rounded-full bg-[#C9FFE2]/60 blur-xl"
        />
        <MascotAvatar pose={loaderPose} size={118} float priority />
      </div>

      {/* Natural-height flex stack — prevents heading/subtitle overlap at any screen width */}
      <div className="flex min-h-[4.25rem] w-full flex-col items-center justify-center gap-2">
        <AnimatePresence mode="wait">
          <motion.p
            key={messages[stageIndex]}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
            className="font-serif text-lg font-semibold leading-snug text-[#114B5F]"
          >
            {messages[stageIndex]}
          </motion.p>
        </AnimatePresence>

        <p className="max-w-[260px] text-xs font-medium leading-relaxed text-[#4A6068]">
          {t.studio.loader.subtitle}
        </p>
      </div>

      {/* Single sleek horizontal progress bar */}
      <div className="mt-2 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-[#F4F8F7]">
        <motion.div
          initial={{ width: "12%" }}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.75, ease: EASE_EDITORIAL }}
          className="h-full rounded-full bg-gradient-to-r from-[#119DA4] to-[#49974E]"
        />
      </div>
    </div>
  );
}
