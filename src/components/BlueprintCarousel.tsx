"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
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
import { BlueprintCanvas } from "@/components/BlueprintCanvas";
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
  const [activeJumpIdx, setActiveJumpIdx] = useState(0);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Per-step Muapi Nano-Banana-3 illustration states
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
  const autoDispatchedRef = useRef<Set<string>>(new Set());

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

  // Save/Download confirmation
  const [savedLocallyNotice, setSavedLocallyNotice] = useState(false);

  // Feedback & Rating Memory state
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [refineNote, setRefineNote] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const totalSteps = blueprint.steps.length;

  const generateSingleStepImage = useCallback(
    async (step: BlueprintStepCard) => {
      const num = step.step_number;
      setStepImages((prev) => ({
        ...prev,
        [num]: { ...prev[num], status: "generating", error: undefined },
      }));

      try {
        const res = await fetch("/api/generate-step-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            step_number: num,
            title: step.title,
            instruction: step.instruction,
            card_type: step.card_type,
            keep_cm: step.keep_cm,
            discard_cm: step.discard_cm,
            prompt: step.visual_prompt || step.instruction,
            aspect_ratio: "4:3",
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
      } catch (err) {
        setStepImages((prev) => ({
          ...prev,
          [num]: {
            ...prev[num],
            status: "error",
            error:
              err instanceof Error
                ? err.message
                : "Could not generate step illustration.",
          },
        }));
      }
    },
    []
  );

  // Automatically dispatch Muapi Nano-Banana-3 step illustrations when MUAPI_KEY is configured
  useEffect(() => {
    if (isSavedView || !blueprint.muapiConfigured) return;
    if (autoDispatchedRef.current.has(blueprint.id)) return;
    autoDispatchedRef.current.add(blueprint.id);

    const queue = blueprint.steps.filter((s) => !s.step_image_url);
    if (queue.length === 0) return;

    const concurrency = 3;
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const current = queue[cursor++];
        if (!current) break;
        await generateSingleStepImage(current);
      }
    };

    void Promise.all(
      Array.from({ length: Math.min(concurrency, queue.length) }, () => worker())
    );
  }, [blueprint.id, blueprint.muapiConfigured, blueprint.steps, isSavedView, generateSingleStepImage]);

  // Automatically fetch missing Realistic Finish via Cloudflare Flux-2 when selected
  useEffect(() => {
    if (finishView !== "realistic") return;
    const bpSlug = blueprint.slug?.trim().toLowerCase() || "";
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

    fetch("/api/generate-visual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: bpSlug,
        mode: "realistic",
        projectTitle: blueprint.project_title,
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
          setPreviewError(
            err instanceof Error
              ? err.message
              : "Visual generation could not complete right now."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsGeneratingPreview(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    finishView,
    blueprint.slug,
    blueprint.project_title,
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

  const jumpToStep = (idx: number) => {
    setActiveJumpIdx(idx);
    const el = cardRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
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
      a.download = `${blueprint.slug || "circular-blueprint"}-manual.html`;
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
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

        {/* Estimated Impact Pill + Step Count */}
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
            {totalSteps} {lang === "ar" ? "خطوات" : "steps"}
          </span>
        </div>

        {/* Download / Save Blueprint CTA */}
        <div className="mt-4 flex gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleDownloadAndSave}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#49974E] py-3 text-xs font-bold text-white shadow-[0_8px_20px_rgba(73,151,78,0.24)]"
          >
            <Download size={15} />
            <span>
              {savedLocallyNotice || builtConfirmed
                ? lang === "ar"
                  ? "تم الحفظ وتحميل المخطط"
                  : "Saved — Download Again"
                : lang === "ar"
                  ? "حفظ وتحميل المخطط"
                  : "Download / Save Blueprint"}
            </span>
          </motion.button>
        </div>

        {/* Quick-Jump Step Pills */}
        <div className="no-scrollbar mt-3.5 flex items-center gap-1.5 overflow-x-auto border-t border-[#DCE6E4] pt-3">
          {blueprint.steps.map((s, idx) => {
            const imgState = stepImages[s.step_number];
            const isActive = idx === activeJumpIdx;
            const isReady = imgState?.status === "ready";
            return (
              <button
                key={`jump-${s.step_number}-${idx}`}
                type="button"
                onClick={() => jumpToStep(idx)}
                aria-label={`View step ${idx + 1}`}
                className={`flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-bold transition-all ${
                  isActive
                    ? "bg-[#119DA4] text-white shadow-sm"
                    : isReady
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

      {/* Vertical Step-by-Step Card Timeline */}
      <div className="relative space-y-4">
        {/* Continuous Vertical Timeline Track */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-6 start-[15px] top-6 w-[2px] bg-gradient-to-b from-[#119DA4]/50 via-[#49974E]/35 to-[#DCE6E4]"
        />

        {blueprint.steps.map((step, idx) => {
          const imgState = stepImages[step.step_number] ?? {
            status: "idle" as const,
          };
          const isGeneratingStep = imgState.status === "generating";
          const hasStepImage = Boolean(imgState.url);

          return (
            <motion.div
              key={`${blueprint.id}-step-${step.step_number}-${idx}`}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                delay: Math.min(idx * 0.04, 0.25),
                ease: EASE_EDITORIAL,
              }}
              className="relative flex gap-3"
            >
              {/* Timeline Milestone Dot */}
              <div className="relative z-10 flex w-8 shrink-0 flex-col items-center pt-4">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold shadow-sm transition-colors ${
                    hasStepImage
                      ? "bg-[#49974E] text-white"
                      : isGeneratingStep
                        ? "animate-pulse bg-[#119DA4] text-white"
                        : "border border-[#119DA4]/40 bg-white text-[#114B5F]"
                  }`}
                >
                  {step.step_number}
                </span>
              </div>

              {/* Step Card */}
              <div className="min-w-0 flex-1 space-y-3 rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_24px_rgb(17,75,95,0.06)]">
                {/* Step Title & Badge */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                      {cardBadgeLabel(step.card_type)}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                      Fig. {String(step.step_number).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="font-serif text-[17px] font-semibold leading-snug text-[#114B5F]">
                    Step {step.step_number}: {step.title}
                  </h3>
                </div>

                {/* 4:3 Editorial Line-Art Illustration (Muapi Nano-Banana-3 or BlueprintCanvas fallback) */}
                <div className="relative overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC]">
                  {hasStepImage ? (
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      <img
                        src={imgState.url}
                        alt={`Step ${step.step_number}: ${step.title}`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : isGeneratingStep ? (
                    <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center bg-[#FAFDFC] px-4 text-center">
                      <Loader2
                        size={24}
                        className="mb-2 animate-spin text-[#119DA4]"
                      />
                      <p className="text-xs font-bold text-[#114B5F]">
                        {lang === "ar"
                          ? `جاري رسم الخطوة ${step.step_number}…`
                          : `Illustrating Step ${step.step_number}…`}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#4A6068]">
                        {lang === "ar"
                          ? "رسم خطي هندسي بدقة ٤:٣"
                          : "Rendering 4:3 catalog line-art"}
                      </p>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#C9FFE2]/28 to-transparent"
                      />
                    </div>
                  ) : (
                    <BlueprintCanvas
                      mode={step.card_type}
                      visualArchetype={
                        step.visual_archetype || blueprint.visual_archetype
                      }
                      step={step}
                      sceneObjects={step.scene_objects}
                      itemsDetected={blueprint.items_detected}
                      title={blueprint.project_title}
                    />
                  )}
                </div>

                {/* Exact Measurement Pills */}
                {(step.total_cm ||
                  step.keep_cm ||
                  step.discard_cm ||
                  step.hole_cm ||
                  step.pebbles_cm ||
                  step.soil_cm) && (
                  <div className="flex flex-wrap gap-1.5">
                    {step.total_cm && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        <Ruler size={10} className="text-[#119DA4]" />
                        Total: {step.total_cm} cm
                      </span>
                    )}
                    {step.keep_cm && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        {step.card_type === "fill_water" ? (
                          <Droplets size={10} className="text-[#119DA4]" />
                        ) : (
                          <Scissors size={10} className="text-[#49974E]" />
                        )}
                        Keep: {step.keep_cm} cm
                      </span>
                    )}
                    {step.discard_cm && (
                      <span className="rounded-full border border-dashed border-[#4A6068]/40 bg-[#F4F8F7] px-2.5 py-0.5 text-[10px] font-semibold text-[#4A6068]">
                        Discard: {step.discard_cm} cm
                      </span>
                    )}
                    {step.hole_cm && (
                      <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        Hole Ø: {step.hole_cm} cm
                      </span>
                    )}
                    {step.pebbles_cm && (
                      <span className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        Pebbles: {step.pebbles_cm} cm
                      </span>
                    )}
                    {step.soil_cm && (
                      <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        Soil: {step.soil_cm} cm
                      </span>
                    )}
                  </div>
                )}

                {/* Simple Direct Instruction */}
                <p className="rounded-2xl bg-[#F4F8F7] p-3 text-xs leading-relaxed text-[#4A6068]">
                  {step.instruction}
                </p>

                {/* Inventory Items / Tools Checklist on Step 1 */}
                {step.card_type === "inventory" && (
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
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {blueprint.tools_required.map((tool) => (
                        <span
                          key={tool}
                          className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2]/60 px-2.5 py-0.5 text-[10px] font-semibold text-[#114B5F]"
                        >
                          <Wrench size={10} className="text-[#119DA4]" />
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {imgState.status === "error" && imgState.error && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-medium text-amber-900">
                    {imgState.error}
                  </p>
                )}

                {/* Per-Card Regenerate Step Action */}
                <div className="flex items-center justify-between gap-2 border-t border-[#DCE6E4]/80 pt-2.5">
                  <div className="flex flex-wrap gap-1">
                    {step.target_items.slice(0, 2).map((target) => (
                      <span
                        key={target}
                        className="rounded-full bg-[#114B5F] px-2 py-0.5 text-[9px] font-bold text-[#C9FFE2]"
                      >
                        {formatHumanLabel(target, lang)}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={isGeneratingStep}
                    onClick={() => void generateSingleStepImage(step)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-1 text-[10px] font-bold text-[#114B5F] transition-colors hover:border-[#119DA4] hover:bg-[#C9FFE2]/40 disabled:opacity-55"
                  >
                    <RefreshCw
                      size={11}
                      className={`text-[#119DA4] ${isGeneratingStep ? "animate-spin" : ""}`}
                    />
                    <span>
                      {isGeneratingStep
                        ? lang === "ar"
                          ? "جاري…"
                          : "Drawing…"
                        : lang === "ar"
                          ? "إعادة رسم الخطوة"
                          : "Regenerate Step"}
                    </span>
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Completion Summary Card */}
      <div className="space-y-3 rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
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
            builtConfirmed
              ? "bg-[#114B5F] text-[#C9FFE2]"
              : "bg-[#49974E] text-white"
          }`}
        >
          <Hammer size={16} />
          <span>
            {isSavedView
              ? t.studio.blueprint.verifiedInActivity
              : builtConfirmed
                ? t.studio.blueprint.builtConfirmed
                : t.studio.blueprint.iBuiltThis}
          </span>
        </motion.button>
      </div>

      {/* Finishing & Aesthetic Highlights Section */}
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

        {/* Dual-Visual Finishing Toggle: Local-First Catalog Sketch ↔ Auto Realistic Finish */}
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
            const bpSlug = blueprint.slug?.trim().toLowerCase() || "";
            const localSketchSrc =
              hasSketchAsset(bpSlug) &&
              !failedFinishImages.has(`/images/concepts/sketch/${bpSlug}.webp`)
                ? blueprint.sketchImage || `/images/concepts/sketch/${bpSlug}.webp`
                : "";
            const localRealisticSrc =
              hasRealisticAsset(bpSlug) &&
              !failedFinishImages.has(`/images/concepts/realistic/${bpSlug}.webp`)
                ? blueprint.realisticImage ||
                  `/images/concepts/realistic/${bpSlug}.webp`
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
                  ) : finishView === "realistic" ? (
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
                          "المعاينة الواقعية غير متوفرة حالياً"
                        ) : (
                          "Realistic finish unavailable right now"
                        )}
                      </p>
                      {isGeneratingPreview && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#C9FFE2]/28 to-transparent"
                        />
                      )}
                    </div>
                  ) : (
                    <BlueprintCanvas
                      mode="final"
                      visualArchetype={blueprint.visual_archetype}
                      itemsDetected={blueprint.items_detected}
                      title={blueprint.project_title}
                    />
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
