"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Leaf,
  Palette,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { SmartImage } from "@/components/SmartImage";
import {
  getConceptMaterialFamilyFallback,
  resolveConceptVisualUrl,
} from "@/lib/conceptVisuals";
import { formatHumanLabel } from "@/lib/formatters";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import type { ConceptIdea, DetectedWasteItem } from "@/types/studio";

interface ConceptCardsDeckProps {
  ideas: ConceptIdea[];
  itemsDetected: DetectedWasteItem[];
  safetyBadge: string;
  onSelectIdea: (idea: ConceptIdea) => void;
  onRefreshIdeas: () => void;
  isRefreshing?: boolean;
  onBack: () => void;
  t: Translations;
  lang: AppLanguage;
}

export function ConceptCardsDeck({
  ideas,
  itemsDetected,
  safetyBadge,
  onSelectIdea,
  onRefreshIdeas,
  isRefreshing = false,
  onBack,
  t,
  lang,
}: ConceptCardsDeckProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);

  const currentIdea = ideas[activeIndex] ?? ideas[0];
  const ArrowIcon = lang === "ar" ? ArrowLeft : ArrowRight;

  // Preload all 3 concept studio previews for instant zero-lag swiping
  useEffect(() => {
    if (typeof window === "undefined") return;
    ideas.forEach((idea, idx) => {
      const url = resolveConceptVisualUrl(
        idea.visual_archetype,
        itemsDetected,
        idea.fallback_image,
        idea.title,
        idx
      );
      const preload = new window.Image();
      preload.src = url;
    });
  }, [ideas, itemsDetected]);

  if (!currentIdea) return null;

  const previewUrl = resolveConceptVisualUrl(
    currentIdea.visual_archetype,
    itemsDetected,
    currentIdea.fallback_image,
    currentIdea.title,
    activeIndex
  );
  const materialFallback = getConceptMaterialFamilyFallback(
    currentIdea.visual_archetype,
    itemsDetected
  );

  const goTo = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= ideas.length) return;
    setDirection(nextIdx > activeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -50 && activeIndex < ideas.length - 1) {
      goTo(activeIndex + 1);
    } else if (info.offset.x > 50 && activeIndex > 0) {
      goTo(activeIndex - 1);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
      className="space-y-4"
    >
      {/* Header Summary */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#114B5F]">
              {t.studio.concepts.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[#4A6068]">
              {t.studio.concepts.subheading}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
            {safetyBadge}
          </span>
        </div>

        {/* Detected Items Pill Wrap (Zero horizontal truncation!) */}
        {itemsDetected.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {itemsDetected.map((item) => (
              <span
                key={item.id}
                className="rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-bold leading-snug text-[#114B5F]"
              >
                {(item.quantity ?? 1) > 1 ? `${item.quantity}× ` : "1× "}
                {formatHumanLabel(item.label, lang)} • {item.dimensions_cm}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Swipeable 3-Idea Concept Card Deck */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2] px-3 py-1 text-[11px] font-bold text-[#114B5F]">
            <Palette size={12} className="text-[#49974E]" />
            <span>
              {activeIndex + 1} / {ideas.length}
            </span>
          </span>

          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={activeIndex === 0}
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous concept"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F] disabled:opacity-35"
            >
              <ChevronLeft size={16} />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={activeIndex === ideas.length - 1}
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next concept"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F] disabled:opacity-35"
            >
              <ChevronRight size={16} />
            </motion.button>
          </div>
        </div>

        <div className="overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={currentIdea.id}
              custom={direction}
              initial={{ opacity: 0, x: direction > 0 ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction > 0 ? -24 : 24 }}
              transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleDragEnd}
              className="cursor-grab space-y-3.5 active:cursor-grabbing"
            >
              {/* Luxury Studio-Lit Product Preview */}
              <div
                data-concept-preview="true"
                className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4]/80 bg-[#F4F8F7] shadow-[0_8px_24px_rgba(17,75,95,0.08)]"
              >
                <SmartImage
                  key={previewUrl}
                  src={previewUrl}
                  fallbackSrc={materialFallback}
                  alt={currentIdea.title}
                  priority
                  className="h-full w-full rounded-2xl object-cover"
                  containerClassName="relative h-full w-full overflow-hidden rounded-2xl bg-[#F4F8F7]"
                />

                <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm border border-[#DCE6E4]">
                  {currentIdea.difficulty}
                </span>
                <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm border border-[#DCE6E4]">
                  <Clock size={11} className="text-[#119DA4]" />
                  {currentIdea.estimated_time_min} min
                </span>
              </div>

              <div>
                <h3 className="font-serif text-xl font-semibold leading-snug text-[#114B5F]">
                  {currentIdea.title}
                </h3>
                {/* Clean unwrapped description up to 3 lines — never truncated mid-word */}
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                  {currentIdea.description}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2]/65 px-3 py-1 text-xs font-bold text-[#49974E]">
                <Leaf size={13} />
                <span className="text-[#114B5F]">
                  {currentIdea.waste_diverted_g}g {t.studio.concepts.wasteSaved}
                </span>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onSelectIdea(currentIdea)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#49974E] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(73,151,78,0.28)]"
              >
                <span>{t.studio.concepts.generateBlueprint}</span>
                <ArrowIcon size={17} />
              </motion.button>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Dot Pagination */}
        <div className="mt-4 flex items-center justify-between border-t border-[#DCE6E4] pt-3">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold text-[#119DA4]"
          >
            ← {t.studio.concepts.backToConstraints}
          </button>

          <div className="flex items-center gap-1.5">
            {ideas.map((idea, idx) => (
              <button
                key={idea.id}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`Concept ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === activeIndex
                    ? "w-6 bg-[#119DA4]"
                    : "w-2 bg-[#DCE6E4] hover:bg-[#119DA4]/40"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Prominent Secondary CTA: Else — Show 3 Different Ideas */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        disabled={isRefreshing}
        onClick={onRefreshIdeas}
        className="flex w-full items-center justify-center gap-2 rounded-full border border-[#DCE6E4] bg-white px-5 py-3.5 text-xs font-bold text-[#114B5F] shadow-[0_6px_20px_rgba(17,75,95,0.06)] transition-colors hover:border-[#119DA4]/60 hover:bg-[#C9FFE2]/30 disabled:opacity-60"
      >
        <RefreshCw
          size={14}
          className={`text-[#119DA4] ${isRefreshing ? "animate-spin" : ""}`}
        />
        <span>{t.studio.concepts.elseDifferentIdeas}</span>
      </motion.button>
    </motion.div>
  );
}
