"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Leaf,
  Palette,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { hasSketchAsset } from "@/lib/conceptAssetManifest";
import { formatHumanLabel } from "@/lib/formatters";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import type { ConceptIdea, DetectedWasteItem } from "@/types/studio";

interface ConceptCardsDeckProps {
  ideas: ConceptIdea[];
  itemsDetected: DetectedWasteItem[];
  safetyBadge: string;
  onSelectIdea: (idea: ConceptIdea) => void;
  onSketchGenerated?: (slug: string, dataUrl: string) => void;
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
  onSketchGenerated,
  onRefreshIdeas,
  isRefreshing = false,
  onBack,
  t,
  lang,
}: ConceptCardsDeckProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [failedSketchSlugs, setFailedSketchSlugs] = useState<Set<string>>(
    () => new Set()
  );
  const [generatedSketches, setGeneratedSketches] = useState<
    Record<string, string>
  >({});
  const [pendingSlugs, setPendingSlugs] = useState<Set<string>>(
    () => new Set()
  );
  const [genErrors, setGenErrors] = useState<Record<string, string>>({});
  const requestedSlugsRef = useRef<Set<string>>(new Set());
  const onSketchGeneratedRef = useRef(onSketchGenerated);
  const itemsDetectedRef = useRef(itemsDetected);

  useEffect(() => {
    onSketchGeneratedRef.current = onSketchGenerated;
  }, [onSketchGenerated]);

  useEffect(() => {
    itemsDetectedRef.current = itemsDetected;
  }, [itemsDetected]);

  const currentIdea = ideas[activeIndex] ?? ideas[0];
  const ArrowIcon = lang === "ar" ? ArrowLeft : ArrowRight;

  const generateSketchForIdea = useCallback(async (idea: ConceptIdea) => {
    const slug = idea.slug?.trim().toLowerCase() || "";
    if (!slug) return;

    setPendingSlugs((prev) => {
      const next = new Set(prev);
      next.add(slug);
      return next;
    });
    setGenErrors((prev) => {
      if (!prev[slug]) return prev;
      const copy = { ...prev };
      delete copy[slug];
      return copy;
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    try {
      const res = await fetch("/api/generate-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          slug,
          mode: "sketch",
          projectTitle: idea.title,
          materialVisualSpec: idea.materialVisualSpec,
          itemsDetected: itemsDetectedRef.current,
          guidance: 5.0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        imageUrl?: string;
        imageDataUrl?: string;
        error?: string;
      };
      const url = data.imageDataUrl || data.imageUrl;
      if (!res.ok || !url) {
        throw new Error(data.error || "Could not generate sketch.");
      }
      setGeneratedSketches((prev) => ({ ...prev, [slug]: url }));
      onSketchGeneratedRef.current?.(slug, url);
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      setGenErrors((prev) => ({
        ...prev,
        [slug]: isAbort
          ? "Preview timed out (20s). Tap Retry Sketch."
          : err instanceof Error
            ? err.message
            : "Could not generate sketch right now.",
      }));
    } finally {
      clearTimeout(timer);
      setPendingSlugs((prev) => {
        const next = new Set(prev);
        next.delete(slug);
        return next;
      });
    }
  }, []);

  const batchSignature = ideas.map((i) => i.slug || i.id).join("|");
  const ideasSnapshotRef = useRef(ideas);

  useEffect(() => {
    ideasSnapshotRef.current = ideas;
  }, [ideas]);

  // Preload local sketches AND fire capped parallel requests (concurrency=2) ONLY once per concept batch
  useEffect(() => {
    if (typeof window === "undefined") return;
    const batchIdeas = ideasSnapshotRef.current;

    const toGenerate: ConceptIdea[] = [];
    for (const idea of batchIdeas) {
      const slug = idea.slug?.trim().toLowerCase() || "";
      if (!slug) continue;
      if (hasSketchAsset(slug) && idea.sketchImage) {
        const preload = new window.Image();
        preload.src = idea.sketchImage;
        continue;
      }
      if (!requestedSlugsRef.current.has(slug)) {
        requestedSlugsRef.current.add(slug);
        toGenerate.push(idea);
      }
    }

    if (toGenerate.length === 0) return;

    const concurrency = 2;
    let cursor = 0;
    const runWorker = async () => {
      while (cursor < toGenerate.length) {
        const nextIdea = toGenerate[cursor++];
        if (!nextIdea) break;
        await generateSketchForIdea(nextIdea);
      }
    };

    void Promise.all(
      Array.from({ length: Math.min(concurrency, toGenerate.length) }, () =>
        runWorker()
      )
    );
  }, [batchSignature, generateSketchForIdea]);

  if (!currentIdea) return null;

  const slugKey = currentIdea.slug?.trim().toLowerCase() || "";
  const generatedSketchUrl = slugKey ? generatedSketches[slugKey] : undefined;
  const hasLocalSketch =
    Boolean(slugKey) &&
    hasSketchAsset(slugKey) &&
    !failedSketchSlugs.has(slugKey) &&
    Boolean(currentIdea.sketchImage);
  const activeSketchSrc = hasLocalSketch
    ? currentIdea.sketchImage
    : generatedSketchUrl;
  const canRenderSketch = Boolean(activeSketchSrc);
  const isGeneratingCurrent = Boolean(slugKey && pendingSlugs.has(slugKey));
  const currentError = slugKey ? genErrors[slugKey] : undefined;

  const formatMaterialTag = (tag: string) =>
    tag
      .replace(/_/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

  const materialTags =
    currentIdea.materialTags && currentIdea.materialTags.length > 0
      ? currentIdea.materialTags
      : itemsDetected.slice(0, 3).map((item) => item.material);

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
              {/* Dual-Visual Step 3: Local Catalog Sketch .webp (zero API) or On-Demand Drafting Card */}
              <div
                data-concept-preview="true"
                className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] shadow-[0_8px_24px_rgba(17,75,95,0.06)]"
              >
                {canRenderSketch && activeSketchSrc ? (
                  <>
                    <img
                      key={activeSketchSrc}
                      src={activeSketchSrc}
                      alt={currentIdea.title}
                      loading="eager"
                      decoding="async"
                      onError={() => {
                        if (!slugKey || !hasLocalSketch) return;
                        setFailedSketchSlugs((prev) => {
                          const next = new Set(prev);
                          next.add(slugKey);
                          return next;
                        });
                      }}
                      className="h-full w-full rounded-2xl object-cover"
                    />
                    <a
                      href={activeSketchSrc}
                      download={`${slugKey || "concept"}-sketch.${activeSketchSrc.startsWith("data:image/png") ? "png" : "webp"}`}
                      aria-label="Download sketch preview"
                      className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-white/95 text-[#114B5F] shadow-sm transition-transform hover:scale-105"
                    >
                      <Download size={14} />
                    </a>
                  </>
                ) : (
                  <div
                    data-architectural-fallback="true"
                    className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl bg-[#FAFDFC] p-4"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, rgba(17,75,95,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,75,95,0.05) 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  >
                    {/* Minimal corner drafting brackets */}
                    <span className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 border-l-2 border-t-2 border-[#119DA4]/40" />
                    <span className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 border-r-2 border-t-2 border-[#119DA4]/40" />
                    <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b-2 border-l-2 border-[#119DA4]/40" />
                    <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 border-b-2 border-r-2 border-[#119DA4]/40" />

                    <div className="pt-7">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2]/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#114B5F]">
                        <Compass size={11} className="text-[#119DA4]" />
                        {currentIdea.category || "Concept Blueprint"}
                      </span>
                      <p className="mt-2.5 font-serif text-xl font-semibold leading-snug text-[#114B5F]">
                        {currentIdea.title}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {materialTags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-[#DCE6E4] bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F]"
                          >
                            {formatMaterialTag(tag)}
                          </span>
                        ))}
                      </div>
                      {isGeneratingCurrent ? (
                        <span
                          data-drafting-shimmer="true"
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2]/85 px-3 py-1 text-[10px] font-bold text-[#114B5F]"
                        >
                          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#119DA4]" />
                          {lang === "ar" ? "جاري إعداد الرسم…" : "Drafting illustration…"}
                        </span>
                      ) : currentError && slugKey ? (
                        <button
                          type="button"
                          onClick={() => void generateSketchForIdea(currentIdea)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#114B5F] px-3 py-1.5 text-[10px] font-bold text-[#C9FFE2] shadow-sm transition-transform hover:scale-105"
                        >
                          <RefreshCw size={11} />
                          <span>{lang === "ar" ? "إعادة الرسم" : "Retry Sketch"}</span>
                        </button>
                      ) : null}
                    </div>

                    {isGeneratingCurrent && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#C9FFE2]/28 to-transparent"
                      />
                    )}
                  </div>
                )}

                <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm border border-[#DCE6E4]">
                  {currentIdea.difficulty}
                </span>
                <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm border border-[#DCE6E4]">
                  <Clock size={11} className="text-[#119DA4]" />
                  {currentIdea.estimated_time_min} min
                </span>
              </div>

              {currentError && !canRenderSketch && !isGeneratingCurrent && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                  {currentError}
                </p>
              )}

              <div>
                <h3 className="font-serif text-xl font-semibold leading-snug text-[#114B5F]">
                  {currentIdea.title}
                </h3>
                {/* Clean unwrapped description up to 3 lines — never truncated mid-word */}
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                  {currentIdea.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2]/65 px-3 py-1 text-xs font-bold text-[#49974E]">
                  <Leaf size={13} />
                  <span className="text-[#114B5F]">
                    {currentIdea.waste_diverted_g}g {t.studio.concepts.wasteSaved}
                  </span>
                </div>
                {currentIdea.usedSummary && (
                  <span className="rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                    {lang === "ar" ? "المستخدم:" : "Used:"} {currentIdea.usedSummary}
                  </span>
                )}
                {currentIdea.leftoverSummary &&
                  currentIdea.leftoverSummary !== "None" && (
                    <span className="rounded-full border border-dashed border-[#119DA4]/40 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#4A6068]">
                      {lang === "ar" ? "المتبقي:" : "Left over:"}{" "}
                      {currentIdea.leftoverSummary}
                    </span>
                  )}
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
