"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Droplets,
  Hammer,
  ImagePlus,
  Leaf,
  Loader2,
  MessageSquarePlus,
  Palette,
  RefreshCw,
  Ruler,
  Scissors,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  hasRealisticAsset,
  hasSketchAsset,
} from "@/lib/conceptAssetManifest";
import { formatHumanLabel } from "@/lib/formatters";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import type { BlueprintPlan, BlueprintStepCard } from "@/types/studio";

interface BlueprintCarouselProps {
  blueprint: BlueprintPlan;
  builtConfirmed: boolean;
  onBuiltThis: () => void;
  onSubmitFeedback: (rating: number, note: string, tags?: string[]) => void;
  onReset: () => void;
  t: Translations;
  lang: AppLanguage;
  isSavedView?: boolean;
}

interface StepImageState {
  url?: string;
  status: "idle" | "generating" | "ready" | "error";
  error?: string;
}

const LOCAL_BLUEPRINTS_KEY = "circular_saved_blueprints_v1";

function buildPrintableBlueprintHtml(
  blueprint: BlueprintPlan,
  stepImages: Record<number, StepImageState>
): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const stepsHtml = blueprint.steps
    .map((step) => {
      const imgUrl = stepImages[step.step_number]?.url || step.step_image_url;
      const pills = [
        step.total_cm ? `Total: ${step.total_cm} cm` : "",
        step.keep_cm ? `Keep: ${step.keep_cm} cm` : "",
        step.discard_cm ? `Discard: ${step.discard_cm} cm` : "",
        step.hole_cm ? `Hole Ø: ${step.hole_cm} cm` : "",
      ]
        .filter(Boolean)
        .map(
          (p) =>
            `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#C9FFE2;color:#114B5F;font-size:12px;font-weight:700;margin-right:6px;">${esc(p)}</span>`
        )
        .join("");

      return `
        <section style="background:#FFFFFF;border:1px solid #DCE6E4;border-radius:18px;padding:18px;margin-bottom:16px;break-inside:avoid;">
          <h3 style="margin:0 0 8px;color:#114B5F;font-size:18px;">Step ${step.step_number}: ${esc(step.title)}</h3>
          ${pills ? `<div style="margin-bottom:10px;">${pills}</div>` : ""}
          ${imgUrl ? `<img src="${esc(imgUrl)}" alt="Step ${step.step_number}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:14px;border:1px solid #DCE6E4;margin-bottom:10px;" />` : ""}
          <p style="margin:0;color:#4A6068;font-size:14px;line-height:1.55;">${esc(step.instruction)}</p>
        </section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(blueprint.project_title)} — Circular Blueprint</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#F4F8F7;color:#114B5F;max-width:760px;margin:0 auto;padding:24px;">
  <header style="background:#114B5F;color:#FFFFFF;border-radius:20px;padding:22px;margin-bottom:20px;">
    <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#C9FFE2;">Circular Blueprint Studio</p>
    <h1 style="margin:0 0 8px;font-size:26px;">${esc(blueprint.project_title)}</h1>
    <p style="margin:0;font-size:13px;color:#E6F5F0;">${blueprint.difficulty} • ${blueprint.estimated_time_min} min • Saves ${blueprint.impact_metrics.waste_diverted_g}g waste</p>
  </header>
  ${stepsHtml}
</body>
</html>`;
}

export function BlueprintCarousel({
  blueprint,
  builtConfirmed,
  onBuiltThis,
  onSubmitFeedback,
  onReset,
  t,
  lang,
  isSavedView = false,
}: BlueprintCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Cached per-step Vertex AI editorial line-art illustrations (Reference Chained)
  const [stepImages, setStepImages] = useState<Record<number, StepImageState>>(
    () => {
      const init: Record<number, StepImageState> = {};
      for (const s of blueprint.steps) {
        init[s.step_number] = {
          url: s.step_image_url,
          status: s.step_image_url ? "ready" : s.step_image_status ?? "idle",
          error: s.step_image_error,
        };
      }
      return init;
    }
  );
  const stepImagesRef = useRef<Record<number, StepImageState>>(stepImages);
  useEffect(() => {
    stepImagesRef.current = stepImages;
  }, [stepImages]);

  const chainStartedRef = useRef<Set<string>>(new Set());

  // Finishing & Dual-Visual state
  const [finishView, setFinishView] = useState<"sketch" | "realistic">("sketch");
  const [failedFinishImages, setFailedFinishImages] = useState<Set<string>>(
    () => new Set()
  );
  const [generatedPreviews, setGeneratedPreviews] = useState<{
    sketch?: string;
    realistic?: string;
  }>({});
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [editPrompt, setEditPrompt] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const requestedRealisticRef = useRef<Set<string>>(new Set());

  // Save/Download notice
  const [savedLocallyNotice, setSavedLocallyNotice] = useState(false);

  // Feedback & Rating Memory state
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [refineNote, setRefineNote] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const totalSteps = blueprint.steps.length;
  const currentStep = blueprint.steps[activeIndex] ?? blueprint.steps[0];
  const currentStepImage = stepImages[currentStep.step_number] ?? {
    status: "idle" as const,
  };
  const bpSlug = blueprint.slug?.trim().toLowerCase() || "";

  useEffect(() => {
    const pill = pillRefs.current[activeIndex];
    if (pill) {
      pill.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeIndex]);

  const generateStepImageChained = useCallback(
    async (
      step: BlueprintStepCard,
      previousStepDataUrl?: string
    ): Promise<string | undefined> => {
      const num = step.step_number;
      setStepImages((prev) => ({
        ...prev,
        [num]: { ...prev[num], status: "generating", error: undefined },
      }));

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);

      try {
        const targetSketch =
          blueprint.sketchImage && blueprint.sketchImage.startsWith("data:")
            ? blueprint.sketchImage
            : undefined;

        const res = await fetch("/api/generate-step-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            slug: bpSlug,
            step_number: num,
            total_steps: blueprint.steps.length,
            title: step.title,
            instruction: step.instruction,
            target_items: step.target_items,
            card_type: step.card_type,
            keep_cm: step.keep_cm,
            discard_cm: step.discard_cm,
            materialVisualSpec: blueprint.materialVisualSpec,
            prompt: step.visual_prompt || step.instruction,
            previous_step_image:
              previousStepDataUrl && previousStepDataUrl.startsWith("data:")
                ? previousStepDataUrl
                : undefined,
            target_sketch_image: targetSketch,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          imageUrl?: string;
          error?: string;
        };
        if (!res.ok || !data.imageUrl) {
          throw new Error(
            data.error || "Could not generate step illustration right now."
          );
        }
        setStepImages((prev) => ({
          ...prev,
          [num]: { url: data.imageUrl, status: "ready", error: undefined },
        }));
        return data.imageUrl;
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === "AbortError";
        setStepImages((prev) => ({
          ...prev,
          [num]: {
            ...prev[num],
            status: "error",
            error: isAbort
              ? "Step illustration timed out (25s). Tap Regenerate Step."
              : err instanceof Error
                ? err.message
                : "Could not generate step illustration.",
          },
        }));
        return undefined;
      } finally {
        clearTimeout(timer);
      }
    },
    [bpSlug, blueprint.sketchImage, blueprint.materialVisualSpec, blueprint.steps.length]
  );

  // SEQUENTIAL REFERENCE CHAINING:
  // Step 1 references final `sketchImage` -> Step N references Step N-1 + final `sketchImage`
  useEffect(() => {
    if (isSavedView || blueprint.stepImagesEnabled === false) return;
    if (chainStartedRef.current.has(blueprint.id)) return;
    chainStartedRef.current.add(blueprint.id);

    let cancelled = false;
    const runChain = async () => {
      let prevImageUrl: string | undefined = undefined;
      for (const step of blueprint.steps) {
        if (cancelled) break;
        const existing = stepImagesRef.current[step.step_number]?.url || step.step_image_url;
        if (existing) {
          prevImageUrl = existing;
          continue;
        }
        const generated = await generateStepImageChained(step, prevImageUrl);
        if (generated) {
          prevImageUrl = generated;
        }
      }
    };

    void runChain();
    return () => {
      cancelled = true;
    };
  }, [blueprint.id, blueprint.stepImagesEnabled, blueprint.steps, isSavedView, generateStepImageChained]);

  // Automatically fetch missing Realistic Finish via Vertex AI using THAT exact concept's sketch
  useEffect(() => {
    if (finishView !== "realistic") return;
    if (!bpSlug) return;
    if (hasRealisticAsset(bpSlug) || generatedPreviews.realistic) return;
    if (requestedRealisticRef.current.has(bpSlug)) return;

    requestedRealisticRef.current.add(bpSlug);
    let cancelled = false;
    setIsGeneratingPreview(true);
    setPreviewError(null);

    const sketchInput =
      generatedPreviews.sketch && generatedPreviews.sketch.startsWith("data:")
        ? [{ base64: generatedPreviews.sketch }]
        : blueprint.sketchImage && blueprint.sketchImage.startsWith("data:")
          ? [{ base64: blueprint.sketchImage }]
          : undefined;

    const realisticController = new AbortController();
    const realisticTimer = setTimeout(() => realisticController.abort(), 25000);

    fetch("/api/generate-visual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: realisticController.signal,
      body: JSON.stringify({
        slug: bpSlug,
        mode: "realistic",
        projectTitle: blueprint.project_title,
        materialVisualSpec: blueprint.materialVisualSpec,
        itemsDetected: blueprint.items_detected,
        guidance: 5.0,
        ...(sketchInput ? { inputImages: sketchInput } : {}),
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          imageUrl?: string;
          imageDataUrl?: string;
          error?: string;
        };
        const url = data.imageDataUrl || data.imageUrl;
        if (!res.ok || !url) {
          throw new Error(
            data.error || "Visual generation could not complete right now."
          );
        }
        if (!cancelled) {
          setGeneratedPreviews((prev) => ({ ...prev, realistic: url }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const isAbort = err instanceof DOMException && err.name === "AbortError";
          setPreviewError(
            isAbort
              ? "Realistic preview timed out (25s)."
              : err instanceof Error
                ? err.message
                : "Visual generation could not complete right now."
          );
        }
      })
      .finally(() => {
        clearTimeout(realisticTimer);
        if (!cancelled) {
          setIsGeneratingPreview(false);
        }
      });

    return () => {
      cancelled = true;
      realisticController.abort();
      clearTimeout(realisticTimer);
    };
  }, [
    finishView,
    bpSlug,
    blueprint.project_title,
    blueprint.materialVisualSpec,
    blueprint.items_detected,
    blueprint.sketchImage,
    generatedPreviews.realistic,
    generatedPreviews.sketch,
  ]);

  const cardBadgeLabel = (cardType: BlueprintStepCard["card_type"]) => {
    switch (cardType) {
      case "inventory":
        return t.studio.blueprint.cardInventory;
      case "measure_mark":
        return t.studio.blueprint.cardMeasureMark;
      case "cut_prep":
        return t.studio.blueprint.cardCutPrep;
      case "punch_hole":
        return t.studio.blueprint.cardPunchHole;
      case "trim_straw":
        return t.studio.blueprint.cardTrimStraw;
      case "trim_punch":
        return t.studio.blueprint.cardTrimPunch;
      case "thread_straw":
        return t.studio.blueprint.cardThreadStraw;
      case "assembly":
        return t.studio.blueprint.cardAssembly;
      case "glue_cure":
        return t.studio.blueprint.cardGlueCure;
      case "fill_water":
        return t.studio.blueprint.cardFillWater;
      case "fill_soil":
        return t.studio.blueprint.cardFillSoil;
      case "final":
      default:
        return formatHumanLabel(cardType, lang) || t.studio.blueprint.cardFinal;
    }
  };

  const goTo = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= totalSteps) return;
    setDirection(nextIdx > activeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -50 && activeIndex < totalSteps - 1) {
      goTo(activeIndex + 1);
    } else if (info.offset.x > 50 && activeIndex > 0) {
      goTo(activeIndex - 1);
    }
  };

  const handleRegenerateCurrentStep = () => {
    const prevStep = activeIndex > 0 ? blueprint.steps[activeIndex - 1] : undefined;
    const prevUrl = prevStep ? stepImages[prevStep.step_number]?.url : undefined;
    void generateStepImageChained(currentStep, prevUrl);
  };

  const handleDownloadAndSave = () => {
    const enrichedBlueprint: BlueprintPlan = {
      ...blueprint,
      steps: blueprint.steps.map((s) => ({
        ...s,
        step_image_url: stepImages[s.step_number]?.url || s.step_image_url,
        step_image_status:
          stepImages[s.step_number]?.status || s.step_image_status,
      })),
    };

    try {
      const existingRaw = localStorage.getItem(LOCAL_BLUEPRINTS_KEY);
      const existing = existingRaw
        ? (JSON.parse(existingRaw) as BlueprintPlan[])
        : [];
      const next = [
        enrichedBlueprint,
        ...existing.filter((b) => b.id !== enrichedBlueprint.id),
      ].slice(0, 20);
      localStorage.setItem(LOCAL_BLUEPRINTS_KEY, JSON.stringify(next));
      setSavedLocallyNotice(true);
    } catch {
      // Ignore storage quota errors
    }

    onBuiltThis();

    try {
      const html = buildPrintableBlueprintHtml(enrichedBlueprint, stepImages);
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bpSlug || "circular-blueprint"}-manual.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      // Non-fatal
    }
  };

  const toggleFeedbackTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitFeedback(rating, refineNote, selectedTags);
    setFeedbackSent(true);
    setShowFeedbackBox(false);
    setSelectedTags([]);
    setRefineNote("");
  };

  const co2Kg = (blueprint.impact_metrics.co2_prevented_g / 1000).toFixed(2);
  const readyCount = blueprint.steps.filter(
    (s) => stepImages[s.step_number]?.status === "ready"
  ).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
      className="space-y-4"
    >
      {/* Header Summary Card */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              blueprint.safety_status.is_safe
                ? "bg-[#C9FFE2] text-[#114B5F]"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {blueprint.safety_status.is_safe ? (
              <ShieldCheck size={14} strokeWidth={2.2} className="text-[#49974E]" />
            ) : (
              <AlertTriangle size={14} strokeWidth={2.2} className="text-amber-700" />
            )}
            <span>{blueprint.safety_status.badge}</span>
          </span>

          <div className="flex items-center gap-2 text-xs font-semibold text-[#4A6068]">
            <span className="rounded-full bg-[#F4F8F7] px-2.5 py-0.5 text-[11px] font-bold text-[#119DA4]">
              {blueprint.difficulty}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={13} className="text-[#119DA4]" />
              {blueprint.estimated_time_min} min
            </span>
          </div>
        </div>

        <h2 className="mt-3 font-serif text-[22px] font-semibold leading-snug text-[#114B5F]">
          {blueprint.project_title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#4A6068]">
          {blueprint.safety_status.warning}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#49974E]/25 bg-[#F4F8F7] px-3 py-1.5 text-xs font-bold text-[#49974E]">
            <Leaf size={13} />
            <span>
              {blueprint.impact_metrics.waste_diverted_g}g • {co2Kg}kg CO₂
            </span>
          </span>
          <span className="rounded-full bg-[#C9FFE2]/60 px-3 py-1.5 text-[11px] font-bold text-[#114B5F]">
            ~{blueprint.impact_metrics.estimated_value_saved_egp} EGP
          </span>
          <span className="rounded-full border border-[#DCE6E4] bg-white px-3 py-1.5 text-[11px] font-bold text-[#114B5F]">
            {readyCount}/{totalSteps}{" "}
            {lang === "ar" ? "صور جاهزة" : "illustrations"}
          </span>
        </div>
      </div>

      {/* Sleek Single-Card Blueprint Carousel (NO vertical SVG timeline) */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
        {/* Carousel Navigation Header */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#C9FFE2] px-3 py-1 text-[11px] font-bold text-[#114B5F]">
            {cardBadgeLabel(currentStep.card_type)}
          </span>

          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={activeIndex === 0}
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous step"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F] disabled:opacity-35"
            >
              <ChevronLeft size={16} />
            </motion.button>
            <span className="min-w-[66px] text-center text-xs font-bold text-[#114B5F]">
              Step {activeIndex + 1} / {totalSteps}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={activeIndex === totalSteps - 1}
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next step"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F] disabled:opacity-35"
            >
              <ChevronRight size={16} />
            </motion.button>
          </div>
        </div>

        {/* Smooth Progress Bar */}
        <div className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F4F8F7]">
          <motion.div
            animate={{
              width: `${Math.round(((activeIndex + 1) / Math.max(1, totalSteps)) * 100)}%`,
            }}
            transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
            className="h-full rounded-full bg-gradient-to-r from-[#119DA4] to-[#49974E]"
          />
        </div>

        {/* Active Step Card */}
        <div className="overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={`${blueprint.id}-step-${currentStep.step_number}-${activeIndex}`}
              custom={direction}
              initial={{ opacity: 0, x: direction > 0 ? 22 : -22 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction > 0 ? -22 : 22 }}
              transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleDragEnd}
              className="cursor-grab space-y-3.5 active:cursor-grabbing"
            >
              {/* Real Generated 4:3 Editorial Line-Art Illustration (Zero inline SVG fallback) */}
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC]">
                {currentStepImage.url ? (
                  <>
                    <img
                      src={currentStepImage.url}
                      alt={`Step ${currentStep.step_number}: ${currentStep.title}`}
                      className="h-full w-full object-cover"
                    />
                    <a
                      href={currentStepImage.url}
                      download={`${bpSlug || "blueprint"}-step-${currentStep.step_number}.png`}
                      aria-label="Download step illustration"
                      className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-white/95 text-[#114B5F] shadow-sm hover:scale-105"
                    >
                      <Download size={14} />
                    </a>
                  </>
                ) : (
                  <div
                    className="relative flex h-full w-full flex-col items-center justify-center px-5 text-center"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, rgba(17,75,95,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,75,95,0.05) 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  >
                    {currentStepImage.status === "error" ? (
                      <>
                        <AlertTriangle size={24} className="mb-2 text-amber-600" />
                        <p className="text-xs font-bold text-[#114B5F]">
                          {lang === "ar"
                            ? "تعذر رسم هذه الخطوة"
                            : "Illustration temporarily unavailable"}
                        </p>
                        {currentStepImage.error && (
                          <p className="mt-1 max-w-[260px] text-[10px] text-[#4A6068]">
                            {currentStepImage.error}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={handleRegenerateCurrentStep}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
                        >
                          <RefreshCw size={12} />
                          <span>{lang === "ar" ? "إعادة المحاولة" : "Retry Step"}</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <Loader2
                          size={26}
                          className="mb-2.5 animate-spin text-[#119DA4]"
                        />
                        <p className="text-xs font-bold text-[#114B5F]">
                          {currentStepImage.status === "generating"
                            ? lang === "ar"
                              ? `جاري رسم الخطوة ${currentStep.step_number}…`
                              : `Illustrating Step ${currentStep.step_number}…`
                            : lang === "ar"
                              ? `الخطوة ${currentStep.step_number} في الانتظار…`
                              : `Queued Step ${currentStep.step_number}…`}
                        </p>
                        <p className="mt-1 max-w-[240px] text-[10px] text-[#4A6068]">
                          {currentStep.step_number === 1
                            ? lang === "ar"
                              ? "مطابقة الخامات الأصلية وأسلوب الكتالوج"
                              : "Matching starting materials to target sketch"
                            : lang === "ar"
                              ? `البناء تدريجياً من الخطوة ${currentStep.step_number - 1}`
                              : `Chaining geometry directly from Step ${currentStep.step_number - 1}`}
                        </p>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#C9FFE2]/28 to-transparent"
                        />
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Title + Materials */}
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {currentStep.target_items.map((target) => (
                    <span
                      key={target}
                      className="rounded-full bg-[#114B5F] px-2.5 py-0.5 text-[10px] font-bold text-[#C9FFE2]"
                    >
                      {formatHumanLabel(target, lang)}
                    </span>
                  ))}
                </div>
                <h3 className="mt-2 font-serif text-lg font-semibold leading-snug text-[#114B5F]">
                  Step {currentStep.step_number}: {currentStep.title}
                </h3>
              </div>

              {/* Exact cm Measurement Pills */}
              {(currentStep.total_cm ||
                currentStep.keep_cm ||
                currentStep.discard_cm ||
                currentStep.hole_cm ||
                currentStep.pebbles_cm ||
                currentStep.soil_cm) && (
                <div className="flex flex-wrap gap-1.5">
                  {currentStep.total_cm && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                      <Ruler size={11} className="text-[#119DA4]" />
                      Total: {currentStep.total_cm} cm
                    </span>
                  )}
                  {currentStep.keep_cm && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                      {currentStep.card_type === "fill_water" ? (
                        <Droplets size={11} className="text-[#119DA4]" />
                      ) : (
                        <Scissors size={11} className="text-[#49974E]" />
                      )}
                      Keep: {currentStep.keep_cm} cm
                    </span>
                  )}
                  {currentStep.discard_cm && (
                    <span className="rounded-full border border-dashed border-[#4A6068]/40 bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-semibold text-[#4A6068]">
                      Discard: {currentStep.discard_cm} cm
                    </span>
                  )}
                  {currentStep.hole_cm && (
                    <span className="rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                      Hole Ø: {currentStep.hole_cm} cm
                    </span>
                  )}
                  {currentStep.pebbles_cm && (
                    <span className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                      Pebbles: {currentStep.pebbles_cm} cm
                    </span>
                  )}
                  {currentStep.soil_cm && (
                    <span className="rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                      Soil: {currentStep.soil_cm} cm
                    </span>
                  )}
                </div>
              )}

              {/* Short Clear Instruction */}
              <p className="rounded-2xl bg-[#F4F8F7] p-3.5 text-xs leading-relaxed text-[#4A6068]">
                {currentStep.instruction}
              </p>

              {/* Materials & Tools Snapshot on Step 1 */}
              {currentStep.card_type === "inventory" && (
                <div className="space-y-2 rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {blueprint.items_detected.map((item) => (
                      <span
                        key={item.id}
                        className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[10px] font-bold text-[#114B5F]"
                      >
                        {(item.quantity ?? 1) > 1 ? `${item.quantity}× ` : "1× "}
                        {formatHumanLabel(item.label, lang)} • {item.dimensions_cm}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {blueprint.tools_required.map((tool) => (
                      <span
                        key={tool}
                        className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2]/65 px-2.5 py-0.5 text-[10px] font-semibold text-[#114B5F]"
                      >
                        <Wrench size={10} className="text-[#119DA4]" />
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Regenerate Active Step + Next/Prev Hint */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={currentStepImage.status === "generating"}
                  onClick={handleRegenerateCurrentStep}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-1.5 text-[11px] font-bold text-[#114B5F] transition-colors hover:border-[#119DA4] hover:bg-[#C9FFE2]/40 disabled:opacity-55"
                >
                  <RefreshCw
                    size={12}
                    className={`text-[#119DA4] ${currentStepImage.status === "generating" ? "animate-spin" : ""}`}
                  />
                  <span>
                    {currentStepImage.status === "generating"
                      ? lang === "ar"
                        ? "جاري…"
                        : "Drawing…"
                      : lang === "ar"
                        ? "إعادة رسم الخطوة"
                        : "Regenerate Step"}
                  </span>
                </button>

                {activeIndex < totalSteps - 1 && (
                  <button
                    type="button"
                    onClick={() => goTo(activeIndex + 1)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
                  >
                    <span>{lang === "ar" ? "التالي" : "Next Step"}</span>
                    <ChevronRight size={13} />
                  </button>
                )}
              </div>

              {/* Final Step CTA */}
              {(currentStep.card_type === "final" ||
                activeIndex === totalSteps - 1) && (
                <div className="space-y-3 border-t border-[#DCE6E4] pt-3">
                  <div className="flex items-center justify-between rounded-2xl bg-[#C9FFE2]/65 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Award size={16} className="text-[#49974E]" />
                      <span className="text-xs font-bold text-[#114B5F]">
                        {blueprint.impact_metrics.waste_diverted_g}g{" "}
                        {t.studio.concepts.wasteSaved}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#49974E]">
                      -{co2Kg}kg CO₂
                    </span>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleDownloadAndSave}
                    className={`flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold shadow-[0_10px_24px_rgba(73,151,78,0.28)] transition-colors ${
                      builtConfirmed || savedLocallyNotice
                        ? "bg-[#114B5F] text-[#C9FFE2]"
                        : "bg-[#49974E] text-white"
                    }`}
                  >
                    <Hammer size={16} />
                    <span>
                      {isSavedView
                        ? t.studio.blueprint.verifiedInActivity
                        : builtConfirmed || savedLocallyNotice
                          ? lang === "ar"
                            ? "تم الحفظ والتحميل"
                            : "Saved — Download Manual"
                          : lang === "ar"
                            ? "حفظ وتحميل المخطط"
                            : "Download / Save Blueprint"}
                    </span>
                  </motion.button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Scrollable Numbered Step Pills (1 2 3 4...) */}
        <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto border-t border-[#DCE6E4] pt-3">
          {blueprint.steps.map((s, idx) => {
            const isCurrent = idx === activeIndex;
            const imgReady = stepImages[s.step_number]?.status === "ready";
            return (
              <button
                key={`${s.step_number}-${idx}`}
                ref={(el) => {
                  pillRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`View step ${idx + 1}`}
                className={`flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-bold transition-all ${
                  isCurrent
                    ? "bg-[#119DA4] text-white shadow-sm"
                    : imgReady
                      ? "bg-[#C9FFE2] text-[#114B5F]"
                      : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068]"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Finishing & Aesthetic Highlights (Catalog Sketch ↔ Realistic Finish) */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#114B5F]">
            <Palette size={18} strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#114B5F]">
              {t.studio.blueprint.finishingTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[#4A6068]">
              {t.studio.blueprint.finishingSubtitle}
            </p>
          </div>
        </div>

        <ul className="mt-3.5 space-y-2">
          {(blueprint.finishing_tips ?? []).map((tip, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-2xl bg-[#F4F8F7] px-3 py-2.5 text-xs leading-relaxed text-[#114B5F]"
            >
              <CheckCircle2
                size={14}
                className="mt-0.5 shrink-0 text-[#49974E]"
              />
              <span>{tip}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-1">
            <button
              type="button"
              onClick={() => {
                setFinishView("sketch");
                setPreviewError(null);
              }}
              className={`flex-1 rounded-full py-1.5 text-[11px] font-bold transition-colors ${
                finishView === "sketch"
                  ? "bg-white text-[#114B5F] shadow-sm"
                  : "text-[#4A6068]"
              }`}
            >
              {lang === "ar" ? "رسم الكتالوج" : "Catalog Sketch"}
            </button>
            <button
              type="button"
              onClick={() => {
                setFinishView("realistic");
                setPreviewError(null);
              }}
              className={`flex-1 rounded-full py-1.5 text-[11px] font-bold transition-colors ${
                finishView === "realistic"
                  ? "bg-[#C9FFE2] text-[#114B5F] shadow-sm"
                  : "text-[#4A6068]"
              }`}
            >
              {lang === "ar" ? "الشكل الواقعي" : "Realistic Finish"}
            </button>
          </div>

          {(() => {
            const localSketchSrc =
              hasSketchAsset(bpSlug) &&
              !failedFinishImages.has(`/images/concepts/sketch/${bpSlug}.webp`)
                ? `/images/concepts/sketch/${bpSlug}.webp`
                : blueprint.sketchImage?.startsWith("data:")
                  ? blueprint.sketchImage
                  : "";
            const localRealisticSrc =
              hasRealisticAsset(bpSlug) &&
              !failedFinishImages.has(`/images/concepts/realistic/${bpSlug}.webp`)
                ? `/images/concepts/realistic/${bpSlug}.webp`
                : "";

            const activePreviewSrc =
              finishView === "realistic"
                ? generatedPreviews.realistic || localRealisticSrc
                : generatedPreviews.sketch || localSketchSrc;

            const downloadExt = activePreviewSrc.startsWith("data:image/png")
              ? "png"
              : activePreviewSrc.startsWith("data:image/jpeg")
                ? "jpg"
                : "webp";
            const downloadFilename = `${bpSlug || "blueprint"}-${finishView}.${downloadExt}`;

            const handleEditVisual = async (e: React.FormEvent) => {
              e.preventDefault();
              if (!editPrompt.trim() || isGeneratingPreview) return;
              setIsGeneratingPreview(true);
              setPreviewError(null);
              try {
                const form = new FormData();
                form.append("slug", bpSlug);
                form.append("mode", finishView);
                form.append("prompt", editPrompt.trim());

                if (editFile) {
                  form.append("input_image_0", editFile);
                } else if (activePreviewSrc) {
                  const blobRes = await fetch(activePreviewSrc);
                  const blob = await blobRes.blob();
                  form.append(
                    "input_image_0",
                    blob,
                    `${bpSlug || "preview"}.${downloadExt}`
                  );
                }

                const res = await fetch("/api/generate-visual", {
                  method: "POST",
                  body: form,
                });
                const data = (await res.json().catch(() => ({}))) as {
                  imageUrl?: string;
                  imageDataUrl?: string;
                  error?: string;
                };
                const url = data.imageDataUrl || data.imageUrl;
                if (!res.ok || !url) {
                  throw new Error(
                    data.error || "Visual edit could not complete."
                  );
                }
                setGeneratedPreviews((prev) => ({
                  ...prev,
                  [finishView]: url,
                }));
                setEditPrompt("");
                setEditFile(null);
                setShowEditPanel(false);
              } catch (err) {
                setPreviewError(
                  err instanceof Error
                    ? err.message
                    : "Visual edit could not complete."
                );
              } finally {
                setIsGeneratingPreview(false);
              }
            };

            return (
              <>
                <div className="space-y-2 rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#114B5F]">
                      {finishView === "realistic"
                        ? lang === "ar"
                          ? "معاينة واقعية للتشطيب"
                          : "Realistic Finish Preview"
                        : t.studio.blueprint.bestFinishTitle}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {activePreviewSrc && (
                        <a
                          href={activePreviewSrc}
                          download={downloadFilename}
                          aria-label="Download finish visual"
                          className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F] hover:border-[#119DA4]"
                        >
                          <Download size={11} className="text-[#119DA4]" />
                          <span>{lang === "ar" ? "تحميل" : "Save"}</span>
                        </a>
                      )}
                      <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        {blueprint.difficulty}
                      </span>
                    </div>
                  </div>

                  {activePreviewSrc ? (
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-white">
                      <img
                        src={activePreviewSrc}
                        alt={`${blueprint.project_title} ${finishView}`}
                        className="h-full w-full object-cover"
                        onError={() =>
                          setFailedFinishImages((prev) => {
                            const next = new Set(prev);
                            next.add(activePreviewSrc);
                            return next;
                          })
                        }
                      />
                    </div>
                  ) : (
                    <div
                      className="relative flex aspect-[4/3] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] px-5 text-center"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, rgba(17,75,95,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,75,95,0.04) 1px, transparent 1px)",
                        backgroundSize: "24px 24px",
                      }}
                    >
                      <Palette size={22} className="mb-2 text-[#119DA4]" />
                      <p className="font-serif text-sm font-semibold text-[#114B5F]">
                        {blueprint.project_title}
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2]/80 px-3 py-1 text-[11px] font-bold text-[#114B5F]">
                        {isGeneratingPreview ? (
                          <>
                            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#119DA4]" />
                            {lang === "ar"
                              ? "جاري تجهيز الشكل الواقعي…"
                              : "Rendering realistic finish…"}
                          </>
                        ) : lang === "ar" ? (
                          "المعاينة قيد التجهيز"
                        ) : (
                          "Select Realistic Finish to preview"
                        )}
                      </p>
                      {isGeneratingPreview && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#C9FFE2]/28 to-transparent"
                        />
                      )}
                    </div>
                  )}
                </div>

                {previewError && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                    {previewError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFinishView((v) =>
                        v === "realistic" ? "sketch" : "realistic"
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[#119DA4]/40 bg-white py-2.5 text-xs font-bold text-[#114B5F] transition-colors hover:bg-[#C9FFE2]/40"
                  >
                    <Palette size={14} className="text-[#119DA4]" />
                    <span>
                      {finishView === "realistic"
                        ? lang === "ar"
                          ? "عرض رسم الكتالوج"
                          : "Show Catalog Sketch"
                        : t.studio.blueprint.bestFinishBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEditPanel((v) => !v)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5 text-xs font-bold text-[#114B5F]"
                  >
                    <ImagePlus size={14} className="text-[#119DA4]" />
                    <span>{lang === "ar" ? "تعديل" : "Edit"}</span>
                  </button>
                </div>

                <AnimatePresence>
                  {showEditPanel && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      onSubmit={handleEditVisual}
                      className="overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3"
                    >
                      <p className="mb-1.5 text-[11px] font-bold text-[#114B5F]">
                        {lang === "ar"
                          ? "تعديل الصورة بوصف نصي"
                          : "Edit Visual with Prompt"}
                      </p>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          setEditFile(e.target.files?.[0] ?? null)
                        }
                        className="mb-2 block w-full text-[11px] text-[#4A6068] file:mr-2 file:rounded-full file:border-0 file:bg-white file:px-3 file:py-1 file:text-[10px] file:font-bold file:text-[#114B5F]"
                      />
                      <textarea
                        rows={2}
                        value={editPrompt}
                        onChange={(e) => setEditPrompt(e.target.value)}
                        placeholder={
                          lang === "ar"
                            ? "مثال: غلف السطح بورق كرافت غير لامع وحافة خضراء هادئة"
                            : "e.g. Wrap base in matte sage linen tape with warm daylight"
                        }
                        className="w-full rounded-xl border border-[#DCE6E4] bg-white p-2.5 text-xs text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                      />
                      <div className="mt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowEditPanel(false)}
                          className="rounded-full px-3 py-1 text-xs font-semibold text-[#4A6068]"
                        >
                          {t.studio.blueprint.cancel}
                        </button>
                        <button
                          type="submit"
                          disabled={isGeneratingPreview || !editPrompt.trim()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-xs font-bold text-[#C9FFE2] disabled:opacity-50"
                        >
                          {isGeneratingPreview && (
                            <Loader2 size={12} className="animate-spin" />
                          )}
                          <span>
                            {lang === "ar" ? "تطبيق التعديل" : "Apply Edit"}
                          </span>
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </>
            );
          })()}
        </div>
      </div>

      {/* Save Blueprint & AI Rating / Refinement Memory */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
        <div className="flex gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={handleDownloadAndSave}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold transition-colors ${
              builtConfirmed || savedLocallyNotice
                ? "bg-[#49974E] text-white"
                : "bg-[#C9FFE2] text-[#114B5F]"
            }`}
          >
            <CheckCircle2 size={14} />
            <span>
              {builtConfirmed || savedLocallyNotice
                ? t.studio.blueprint.savedToActivity
                : t.studio.blueprint.saveBlueprint}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowFeedbackBox((v) => !v)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border py-2.5 text-xs font-bold ${
              feedbackSent
                ? "border-[#49974E]/30 bg-[#C9FFE2]/40 text-[#49974E]"
                : "border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F]"
            }`}
          >
            <MessageSquarePlus size={14} className="text-[#119DA4]" />
            <span>{t.studio.blueprint.refineStep}</span>
          </motion.button>
        </div>

        <AnimatePresence>
          {showFeedbackBox && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleFeedbackSubmit}
              className="mt-3 overflow-hidden"
            >
              <p className="mb-2 text-[11px] font-semibold text-[#4A6068]">
                {t.studio.blueprint.rateBlueprint}
              </p>
              <div className="mb-2.5 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-0.5"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      size={20}
                      className={
                        star <= rating
                          ? "fill-[#49974E] text-[#49974E]"
                          : "text-[#DCE6E4]"
                      }
                    />
                  </button>
                ))}
              </div>
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {t.studio.blueprint.feedbackTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleFeedbackTag(tag)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? "bg-[#C9FFE2] text-[#114B5F] ring-1 ring-[#119DA4]"
                          : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068]"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <textarea
                rows={2}
                value={refineNote}
                onChange={(e) => setRefineNote(e.target.value)}
                placeholder={t.studio.blueprint.refinePlaceholder}
                className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
              />
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFeedbackBox(false)}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#4A6068]"
                >
                  {t.studio.blueprint.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#114B5F] px-4 py-1.5 text-xs font-bold text-white"
                >
                  {t.studio.blueprint.submitFeedback}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {!isSavedView && (
          <button
            type="button"
            onClick={onReset}
            className="mt-3 w-full text-center text-xs font-semibold text-[#119DA4]"
          >
            {t.studio.blueprint.scanAnother} →
          </button>
        )}
      </div>
    </motion.div>
  );
}
