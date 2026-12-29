"use client";

import { AnimatePresence, motion } from "framer-motion";
import { DraftingCompass } from "lucide-react";
import { useEffect, useState } from "react";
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
      ? [t.studio.loader.analyzing, t.studio.loader.safety, t.studio.loader.concepts]
      : [t.studio.loader.analyzing, t.studio.loader.safety, t.studio.loader.manual];

  useEffect(() => {
    const t1 = setTimeout(() => setStageIndex(1), 1000);
    const t2 = setTimeout(() => setStageIndex(2), 2100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [mode]);

  const progressPct = stageIndex === 0 ? 34 : stageIndex === 1 ? 68 : 92;

  return (
    <div className="flex flex-col items-center rounded-3xl border border-[#DCE6E4] bg-[#FFFFFF] px-7 py-12 text-center shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
      {/* Single smooth pulsing rounded icon mark (no star/sparkle icons) */}
      <motion.div
        animate={{ scale: [1, 1.06, 1], opacity: [0.92, 1, 0.92] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#114B5F]"
      >
        <DraftingCompass size={26} strokeWidth={1.75} />
      </motion.div>

      <div className="mt-6 h-7">
        <AnimatePresence mode="wait">
          <motion.p
            key={messages[stageIndex]}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
            className="font-serif text-xl font-semibold text-[#114B5F]"
          >
            {messages[stageIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      <p className="mt-1 text-xs font-medium text-[#4A6068]">
        {t.studio.loader.subtitle}
      </p>

      {/* Single sleek horizontal progress bar */}
      <div className="mt-7 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-[#F4F8F7]">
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
