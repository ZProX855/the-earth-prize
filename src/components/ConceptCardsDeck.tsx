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
import { Blood3DPreview } from "@/components/Blood3DPreview";
import { GeminiGradientLoader } from "@/components/GeminiGradientLoader";
import {
  getLocalRealisticUrl,
  getLocalSketchUrl,
} from "@/lib/conceptAssetManifest";
import { formatHumanLabel } from "@/lib/formatters";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import { getHighRatedAssets } from "@/lib/savedLibrary";
import type { ConceptIdea, DetectedWasteItem } from "@/types/studio";

interface ConceptCardsDeckProps {
  ideas: ConceptIdea[];
  itemsDetected: DetectedWasteItem[];
  safetyBadge: string;
  onSelectIdea: (idea: ConceptIdea) => void;
  onSketchGenerated?: (slug: string, dataUrl: string) => void;
  onRealisticGenerated?: (slug: string, dataUrl: string) => void;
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
  onRealisticGenerated,
  onRefreshIdeas,
  isRefreshing = false,
  onBack,
  t,
  lang,
}: ConceptCardsDeckProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [renderViewMode, setRenderViewMode] = useState<"2d" | "3d">("2d");
  const [failedSketchSlugs, setFailedSketchSlugs] = useState<Set<string>>(
    () => new Set()
  );
  const [generatedSketches, setGeneratedSketches] = useState<
    Record<string, string>
  >({});
  const [generatedRealistics, setGeneratedRealistics] = useState<
    Record<string, string>
  >({});
  const [pendingSlugs, setPendingSlugs] = useState<Set<string>>(
    () => new Set()
  );
  const [genErrors, setGenErrors] = useState<Record<string, string>>({});
  const [loadedSrcs, setLoadedSrcs] = useState<Set<string>>(() => new Set());
  const requestedSlugsRef = useRef<Set<string>>(new Set());
  const requestedRealisticSlugsRef = useRef<Set<string>>(new Set());
  const onSketchGeneratedRef = useRef(onSketchGenerated);
  const onRealisticGeneratedRef = useRef(onRealisticGenerated);
  const itemsDetectedRef = useRef(itemsDetected);

  useEffect(() => {
    onSketchGeneratedRef.current = onSketchGenerated;
  }, [onSketchGenerated]);

  useEffect(() => {
    onRealisticGeneratedRef.current = onRealisticGenerated;
  }, [onRealisticGenerated]);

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
    const timer = setTimeout(() => controller.abort(), 42000);

    try {
      const res = await fetch("/api/generate-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          slug,
          mode: "sketch",
          projectTitle: idea.title,
          description: idea.description,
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
        throw new Error(data.error || "Preview temporarily unavailable — tap Retry.");
      }
      setGeneratedSketches((prev) => ({ ...prev, [slug]: url }));
      onSketchGeneratedRef.current?.(slug, url);
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      const rawMsg = err instanceof Error ? err.message : "";
      const hasSensitive =
        /gemini|nano|banana|billing|region|eligible|terms|policies|vertex|no image data/i.test(
          rawMsg
        );
      setGenErrors((prev) => ({
        ...prev,
        [slug]: isAbort
          ? "Preview took too long — tap Retry."
          : rawMsg && !hasSensitive
            ? rawMsg
            : "Preview temporarily unavailable — tap Retry.",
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
      const localUrl = getLocalSketchUrl(slug || idea.title);
      if (localUrl) {
        const preload = new window.Image();
        preload.src = localUrl;
        continue;
      }
      if (!slug) continue;
      // High-rated auto-cache check (4–5★): serve verified artwork instantaneously with ZERO API calls!
      const cached = getHighRatedAssets(slug);
      if (cached?.sketchImage) {
        requestedSlugsRef.current.add(slug);
        setGeneratedSketches((prev) => ({ ...prev, [slug]: cached.sketchImage! }));
        onSketchGeneratedRef.current?.(slug, cached.sketchImage);
        continue;
      }
      if (!requestedSlugsRef.current.has(slug)) {
        requestedSlugsRef.current.add(slug);
        toGenerate.push(idea);
      }
    }

    if (toGenerate.length === 0) return;

    // Serialize Vertex concept sketch generation (1 at a time with 450ms stagger)
    // to prevent simultaneous regional bursts from triggering 429s or dropped candidates.
    const runSequential = async () => {
      for (let idx = 0; idx < toGenerate.length; idx++) {
        const nextIdea = toGenerate[idx];
        if (!nextIdea) continue;
        if (idx > 0) {
          await new Promise((resolve) => setTimeout(resolve, 450));
        }
        await generateSketchForIdea(nextIdea);
      }
    };

    void runSequential();
  }, [batchSignature, generateSketchForIdea]);

  // Auto pre-warm Realistic Finish for the currently viewed concept ONLY after
  // active concept sketches finish settling so requests never collide concurrently.
  useEffect(() => {
    if (!currentIdea) return;
    if (pendingSlugs.size > 0) return;
    const slug = currentIdea.slug?.trim().toLowerCase() || "";
    if (!slug) return;
    if (getLocalRealisticUrl(slug || currentIdea.title)) return;
    if (currentIdea.realisticImage || generatedRealistics[slug]) return;

    const cached = getHighRatedAssets(slug);
    if (cached?.realisticImage) {
      requestedRealisticSlugsRef.current.add(slug);
      const cachedUrl = cached.realisticImage;
      const rafId = window.requestAnimationFrame(() => {
        setGeneratedRealistics((prev) => ({ ...prev, [slug]: cachedUrl }));
        onRealisticGeneratedRef.current?.(slug, cachedUrl);
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    const activeSketchForSlug =
      getLocalSketchUrl(slug || currentIdea.title) ||
      generatedSketches[slug] ||
      currentIdea.sketchImage;

    // Wait until sketch is ready if one is currently generating so image-to-image locks geometry cleanly
    if (!activeSketchForSlug || pendingSlugs.has(slug)) return;
    if (requestedRealisticSlugsRef.current.has(slug)) return;
    requestedRealisticSlugsRef.current.add(slug);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 38000);

    const sketchInput = activeSketchForSlug.startsWith("data:")
      ? [{ base64: activeSketchForSlug }]
      : undefined;

    fetch("/api/generate-visual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        slug,
        mode: "realistic",
        width: 896,
        height: 672,
        projectTitle: currentIdea.title,
        materialVisualSpec: currentIdea.materialVisualSpec,
        itemsDetected: itemsDetectedRef.current,
        guidance: 5.0,
        ...(sketchInput ? { inputImages: sketchInput } : {}),
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          imageUrl?: string;
          imageDataUrl?: string;
        };
        const url = data.imageDataUrl || data.imageUrl;
        if (res.ok && url) {
          setGeneratedRealistics((prev) => ({ ...prev, [slug]: url }));
          onRealisticGeneratedRef.current?.(slug, url);
        }
      })
      .catch(() => {
        // Silent pre-warm fallback — BlueprintCarousel can retry cleanly if needed
      })
      .finally(() => {
        clearTimeout(timer);
      });

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [currentIdea, generatedRealistics, generatedSketches, pendingSlugs]);

  if (!currentIdea) return null;

  const slugKey = currentIdea.slug?.trim().toLowerCase() || "";
  const matchedLocalSketch = getLocalSketchUrl(slugKey || currentIdea.title);
  const generatedSketchUrl = slugKey ? generatedSketches[slugKey] : undefined;
  const hasLocalSketch =
    Boolean(matchedLocalSketch) && !failedSketchSlugs.has(slugKey || currentIdea.title);
  const activeSketchSrc = hasLocalSketch
    ? matchedLocalSketch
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2] px-3 py-1 text-[11px] font-bold text-[#114B5F]">
            <Palette size={12} className="text-[#49974E]" />
            <span>
              {activeIndex + 1} / {ideas.length}
            </span>
          </span>

          {/* Clean 2D Sketch | 3D (Blood) Toggle */}
          <div className="inline-flex items-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-0.5 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setRenderViewMode("2d")}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                renderViewMode === "2d"
                  ? "bg-white text-[#114B5F] shadow-sm"
                  : "text-[#4A6068]"
              }`}
            >
              {lang === "ar" ? "رسم 2D" : "2D Sketch"}
            </button>
            <button
              type="button"
              onClick={() => setRenderViewMode("3d")}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                renderViewMode === "3d"
                  ? "bg-[#114B5F] text-[#C9FFE2] shadow-sm"
                  : "text-[#4A6068]"
              }`}
            >
              3D (Blood)
            </button>
          </div>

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
              drag={renderViewMode === "3d" ? false : "x"}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleDragEnd}
              className={
                renderViewMode === "3d"
                  ? "space-y-3.5"
                  : "cursor-grab space-y-3.5 active:cursor-grabbing"
              }
            >
              {/* Dual-Visual Step 3: Local Catalog Sketch .webp, Vertex/CF, or Experimental Blood 3D */}
              <div
                data-concept-preview="true"
                className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] shadow-[0_8px_24px_rgba(17,75,95,0.06)]"
              >
                {renderViewMode === "3d" ? (
                  <Blood3DPreview
                    title={currentIdea.title}
                    visualArchetype={currentIdea.visual_archetype}
                    usedMaterials={
                      currentIdea.usedSummary
                        ? currentIdea.usedSummary.split(",").map((s) => s.trim())
                        : currentIdea.materialTags
                    }
                    materialVisualSpec={currentIdea.materialVisualSpec}
                    geometryInstruction={currentIdea.description}
                    referenceSketchImage={activeSketchSrc || currentIdea.sketchImage}
                  />
                ) : canRenderSketch && activeSketchSrc ? (
                  <div className="relative h-full w-full">
                    {!loadedSrcs.has(activeSketchSrc) && (
                      <div className="absolute inset-0">
                        <GeminiGradientLoader />
                      </div>
                    )}
                    <img
                      src={activeSketchSrc}
                      alt={currentIdea.title}
                      loading="eager"
                      decoding="async"
                      onLoad={() =>
                        setLoadedSrcs((prev) => {
                          if (prev.has(activeSketchSrc)) return prev;
                          const next = new Set(prev);
                          next.add(activeSketchSrc);
                          return next;
                        })
                      }
                      onError={() => {
                        if (!slugKey || !hasLocalSketch) return;
                        setFailedSketchSlugs((prev) => {
                          const next = new Set(prev);
                          next.add(slugKey);
                          return next;
                        });
                      }}
                      className={`relative h-full w-full rounded-2xl object-cover transition-opacity duration-500 ${
                        loadedSrcs.has(activeSketchSrc) ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    <a
                      href={activeSketchSrc}
                      download={`${slugKey || "concept"}-sketch.${activeSketchSrc.startsWith("data:image/png") ? "png" : "webp"}`}
                      aria-label="Download sketch preview"
                      className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-white/95 text-[#114B5F] shadow-sm transition-transform hover:scale-105"
                    >
                      <Download size={14} />
                    </a>
                  </div>
                ) : currentError && !isGeneratingCurrent ? (
                  <div
                    data-architectural-fallback="true"
                    className="relative flex h-full w-full flex-col items-center justify-center rounded-2xl bg-[#FAFDFC] px-5 text-center"
                  >
                    <Compass size={22} className="mb-2 text-[#119DA4]" />
                    <p className="font-serif text-base font-semibold leading-snug text-[#114B5F]">
                      {currentIdea.title}
                    </p>
                    <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                      {materialTags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]"
                        >
                          {formatMaterialTag(tag)}
                        </span>
                      ))}
                    </div>
                    {slugKey && (
                      <button
                        type="button"
                        onClick={() => void generateSketchForIdea(currentIdea)}
                        className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2] shadow-sm transition-transform hover:scale-105"
                      >
                        <RefreshCw size={12} />
                        <span>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <GeminiGradientLoader />
                )}
              </div>

              {/* Clean non-overlapping Difficulty & Build-Time Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                  {currentIdea.difficulty}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                  <Clock size={11} className="text-[#119DA4]" />
                  {lang === "ar"
                    ? `وقت البناء: ~${currentIdea.estimated_time_min} د`
                    : `Build: ~${currentIdea.estimated_time_min} min`}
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
                {/* Clean unwrapped description — never truncated mid-word */}
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                  {currentIdea.description}
                </p>
                {currentIdea.purposeSummary && (
                  <div className="mt-2.5 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#119DA4]">
                      {lang === "ar" ? "لماذا تصنع هذا؟" : "Why build this?"}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#114B5F]">
                      {currentIdea.purposeSummary}
                    </p>
                  </div>
                )}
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
                {currentIdea.extraMaterialBadge && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900">
                    {currentIdea.extraMaterialBadge}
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
