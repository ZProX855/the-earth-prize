"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  AlertTriangle,
  Award,
  BookmarkCheck,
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
import { BuildProofModal } from "@/components/BuildProofModal";
import { GeminiGradientLoader } from "@/components/GeminiGradientLoader";
import { RatingModal } from "@/components/RatingModal";
import { getLocalSketchUrl } from "@/lib/conceptAssetManifest";
import { formatHumanLabel } from "@/lib/formatters";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import {
  getLearnedRulesForMaterial,
  recordGoldenBuild,
  recordLearnedLesson,
} from "@/lib/qa/learningLoop";
import {
  BUILD_REWARD_POINTS,
  getBuildRewardKey,
  hasBuildBeenRewarded,
  type RewardsState,
} from "@/lib/rewards/rewardsService";
import {
  appendLocalFeedbackLog,
  buildStepCacheKey,
  cacheHighRatedProjectAssets,
  getHighRatedAssets,
} from "@/lib/savedLibrary";
import { shouldStepGenerateVisual } from "@/lib/skills/circularEngineeringSkill";
import {
  clearCachedStepImage,
  getCachedConceptVisual,
  getCachedStepImage,
  setCachedConceptVisual,
  setCachedStepImage,
} from "@/lib/studioSessionCache";
import { useAutoTranslateList } from "@/lib/translateClient";
import type { BlueprintPlan, BlueprintStepCard } from "@/types/studio";

interface BlueprintCarouselProps {
  sessionId?: string;
  blueprint: BlueprintPlan;
  userUploadedImage?: string;
  builtConfirmed: boolean;
  rewards?: RewardsState;
  onVerifyBuildSuccess?: (blueprint: BlueprintPlan) => { points: number; awarded: boolean };
  onOpenPrizes?: () => void;
  onBuiltThis: (enriched?: BlueprintPlan) => void;
  onBlueprintUpdated?: (updated: BlueprintPlan) => void;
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

const STEP_RETRY_BACKOFF_MS = [0, 1200, 2500] as const;

/**
 * Compresses large raw PNG/WebP base64 reference images down to lightweight ~768px JPEG data URLs
 * before chaining Step N-1 / targetFinalReference to /api/generate-step-image so serverless requests
 * never hit payload limits or slow Vertex upload timeouts.
 */
async function compressRefImageDataUrl(
  rawUrl: string | undefined,
  maxDim = 832,
  quality = 0.78
): Promise<string | undefined> {
  if (!rawUrl || !rawUrl.startsWith("data:image/")) return undefined;
  if (typeof document === "undefined") return rawUrl;
  return new Promise<string | undefined>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.fillStyle = "#FAFDFC";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = rawUrl;
  });
}

export function BlueprintCarousel({
  sessionId = "",
  blueprint,
  userUploadedImage,
  builtConfirmed,
  rewards,
  onVerifyBuildSuccess,
  onOpenPrizes,
  onBuiltThis,
  onBlueprintUpdated,
  onSubmitFeedback,
  onReset,
  t,
  lang,
  isSavedView = false,
}: BlueprintCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const bpSlug = blueprint.slug?.trim().toLowerCase() || "";

  const stepCacheKeyFor = useCallback(
    (step: BlueprintStepCard) =>
      buildStepCacheKey(
        bpSlug || blueprint.id,
        step.step_number,
        step.visual_prompt || step.instruction
      ),
    [bpSlug, blueprint.id]
  );

  // Cached per-step illustrations keyed uniquely by `${slug}__step-${num}__${hash}`
  // so Step N can NEVER reuse or inherit Step N-1's image URL!
  const [stepImages, setStepImages] = useState<Record<string, StepImageState>>(
    () => {
      const highRated = getHighRatedAssets(blueprint.slug);
      const conceptPreviewUrl =
        blueprint.sketchImage ||
        getLocalSketchUrl(blueprint.slug?.trim().toLowerCase() || blueprint.project_title) ||
        undefined;
      const totalStepCount = blueprint.steps.length;
      const init: Record<string, StepImageState> = {};
      for (const s of blueprint.steps) {
        const cacheKey = buildStepCacheKey(
          blueprint.slug?.trim().toLowerCase() || blueprint.id,
          s.step_number,
          s.visual_prompt || s.instruction
        );
        const isIntermediate =
          s.card_type !== "final" && s.step_number < totalStepCount;
        const rawStoredUrl =
          s.step_image_url ||
          getCachedStepImage(
            sessionId,
            blueprint.slug?.trim().toLowerCase() || blueprint.id,
            s.step_number,
            { conceptPreviewUrl, isIntermediate }
          ) ||
          highRated?.stepImages?.[cacheKey] ||
          highRated?.stepImages?.[String(s.step_number)];
        // Never allow an intermediate step slot to reuse conceptPreviewUrl
        const storedUrl =
          isIntermediate && conceptPreviewUrl && rawStoredUrl === conceptPreviewUrl
            ? undefined
            : rawStoredUrl;
        init[cacheKey] = {
          url: storedUrl,
          status: storedUrl ? "ready" : s.step_image_status ?? "idle",
          error: s.step_image_error,
        };
      }
      return init;
    }
  );
  const stepImagesRef = useRef<Record<string, StepImageState>>(stepImages);
  useEffect(() => {
    stepImagesRef.current = stepImages;
  }, [stepImages]);

  const chainStartedRef = useRef<Set<string>>(new Set());
  const [loadedSrcs, setLoadedSrcs] = useState<Set<string>>(() => new Set());

  // Finishing & Dual-Visual state (High-Rated Auto-Cache preloaded immediately)
  const [finishView, setFinishView] = useState<"sketch" | "realistic">("sketch");
  const [failedFinishImages, setFailedFinishImages] = useState<Set<string>>(
    () => new Set()
  );
  const [generatedPreviews, setGeneratedPreviews] = useState<{
    sketch?: string;
    realistic?: string;
  }>(() => {
    const highRated = getHighRatedAssets(blueprint.slug);
    const cleanSlug = blueprint.slug?.trim().toLowerCase() || blueprint.id;
    return {
      sketch:
        blueprint.sketchImage ||
        getCachedConceptVisual(sessionId, cleanSlug, "sketch") ||
        highRated?.sketchImage,
      realistic:
        (blueprint.realisticImage?.startsWith("data:")
          ? blueprint.realisticImage
          : undefined) ||
        getCachedConceptVisual(sessionId, cleanSlug, "realistic") ||
        (highRated?.realisticImage?.startsWith("data:")
          ? highRated.realisticImage
          : undefined),
    };
  });
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [editPrompt, setEditPrompt] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const requestedRealisticRef = useRef<Set<string>>(new Set());

  // In-app Saved notice + Optional Export menu + AI Build Proof modal
  const [savedLocallyNotice, setSavedLocallyNotice] = useState(Boolean(isSavedView));
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showProofModal, setShowProofModal] = useState(false);
  const buildRewardKey = getBuildRewardKey(blueprint);
  const isBuildRewarded = rewards
    ? hasBuildBeenRewarded(rewards, buildRewardKey)
    : false;

  // Feedback & Lightweight Rating Modal (4–5★ auto-cache)
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [hasRatedOrSkipped, setHasRatedOrSkipped] = useState(Boolean(blueprint.userRating));
  const [rating, setRating] = useState(blueprint.userRating ?? 5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [refineNote, setRefineNote] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(Boolean(blueprint.userRating));

  const totalSteps = blueprint.steps.length;
  const currentStep = blueprint.steps[activeIndex] ?? blueprint.steps[0];
  const currentStepKey = stepCacheKeyFor(currentStep);
  const currentStepImage = stepImages[currentStepKey] ?? {
    status: "idle" as const,
  };

  const { tr } = useAutoTranslateList(
    [
      blueprint.project_title,
      blueprint.purposeSummary,
      blueprint.safety_status.badge,
      blueprint.safety_status.warning,
      blueprint.difficulty,
      ...(blueprint.finishing_tips ?? []),
      ...blueprint.steps.flatMap((s) => [
        s.title,
        s.instruction,
        ...(s.piece_dimensions ?? []),
      ]),
    ],
    lang
  );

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
      const totalSteps = blueprint.steps.length;
      const isIntermediate = step.card_type !== "final" && num < totalSteps;
      const cacheKey = stepCacheKeyFor(step);
      const storageSlug = bpSlug || blueprint.id;
      const conceptPreviewUrl =
        generatedPreviews.sketch ||
        blueprint.sketchImage ||
        getCachedConceptVisual(sessionId, storageSlug, "sketch") ||
        getLocalSketchUrl(bpSlug || blueprint.project_title) ||
        undefined;

      setStepImages((prev) => ({
        ...prev,
        [cacheKey]: { ...prev[cacheKey], status: "generating", error: undefined },
      }));

      // Compress base64 references down to lightweight <=832px JPEGs to avoid payload bloat & timeouts
      const rawUserPhoto = userUploadedImage || blueprint.userUploadedImage;
      const [compressedPrev, compressedTarget, compressedUserPhoto] = await Promise.all([
        previousStepDataUrl
          ? compressRefImageDataUrl(previousStepDataUrl)
          : Promise.resolve(undefined),
        conceptPreviewUrl?.startsWith("data:")
          ? compressRefImageDataUrl(conceptPreviewUrl)
          : Promise.resolve(undefined),
        rawUserPhoto?.startsWith("data:")
          ? compressRefImageDataUrl(rawUserPhoto, 896, 0.78)
          : Promise.resolve(undefined),
      ]);

      let lastErrMsg = "Preview temporarily unavailable — tap Regenerate Step.";
      let sawAbort = false;

      for (let attempt = 1; attempt <= STEP_RETRY_BACKOFF_MS.length; attempt++) {
        if (!mountedRef.current) return undefined;
        const delayMs = STEP_RETRY_BACKOFF_MS[attempt - 1] ?? 2500;
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 56000);

        try {
          const res = await fetch("/api/generate-step-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              slug: bpSlug,
              step_number: num,
              total_steps: totalSteps,
              title: step.title,
              instruction: step.instruction,
              target_items: step.target_items,
              card_type: step.card_type,
              keep_cm: step.keep_cm,
              discard_cm: step.discard_cm,
              materialVisualSpec: blueprint.materialVisualSpec,
              geometrySpec: blueprint.geometrySpec,
              prompt: step.visual_prompt || step.instruction,
              previous_step_image: compressedPrev,
              targetFinalReference: compressedTarget,
              userUploadedImage: compressedUserPhoto,
              structuralMechanics: blueprint.structuralMechanics,
              learnedRules: getLearnedRulesForMaterial(
                blueprint.sourceMaterial || blueprint.items_detected?.[0]?.material || ""
              ),
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            imageUrl?: string;
            error?: string;
          };

          if (res.ok && data.imageUrl) {
            const resolvedUrl = data.imageUrl;
            // Strictly reject accidental reuse of the pre-made final preview on intermediate steps
            if (isIntermediate && conceptPreviewUrl && resolvedUrl === conceptPreviewUrl) {
              throw new Error("Step returned final preview instead of in-progress parts.");
            }
            setCachedStepImage(sessionId, storageSlug, num, resolvedUrl, {
              conceptPreviewUrl,
              isIntermediate,
            });
            if (mountedRef.current) {
              setStepImages((prev) => ({
                ...prev,
                [cacheKey]: { url: resolvedUrl, status: "ready", error: undefined },
              }));
            }
            onBlueprintUpdated?.({
              ...blueprint,
              steps: blueprint.steps.map((s) =>
                s.step_number === num
                  ? { ...s, step_image_url: resolvedUrl, step_image_status: "ready" }
                  : s
              ),
            });
            return resolvedUrl;
          }

          lastErrMsg =
            data.error || "Could not generate step illustration right now.";
          // Stop auto-retrying on non-transient client errors (400/401/403/404)
          if (
            res.status === 400 ||
            res.status === 401 ||
            res.status === 403 ||
            res.status === 404
          ) {
            break;
          }
        } catch (err) {
          sawAbort = err instanceof DOMException && err.name === "AbortError";
          lastErrMsg =
            err instanceof Error
              ? err.message
              : "Preview temporarily unavailable — tap Regenerate Step.";
        } finally {
          clearTimeout(timer);
        }
      }

      if (!mountedRef.current) return undefined;
      const hasSensitive =
        /gemini|nano|banana|billing|region|eligible|terms|policies|vertex|no image data/i.test(
          lastErrMsg
        );
      setStepImages((prev) => ({
        ...prev,
        [cacheKey]: {
          ...prev[cacheKey],
          status: "error",
          error: sawAbort
            ? "Step illustration timed out — tap Regenerate Step."
            : lastErrMsg && !hasSensitive
              ? lastErrMsg
              : "Preview temporarily unavailable — tap Regenerate Step.",
        },
      }));
      return undefined;
    },
    [
      bpSlug,
      sessionId,
      blueprint,
      userUploadedImage,
      generatedPreviews.sketch,
      onBlueprintUpdated,
      stepCacheKeyFor,
    ]
  );

  // SEQUENTIAL REFERENCE CHAINING (skipping trivial non-visual checklist steps):
  // Only steps with shouldStepGenerateVisual(step) === true trigger AI image generation,
  // staggered gently by 350ms to prevent burst 429s while chaining Step N-1 -> Step N.
  useEffect(() => {
    if (isSavedView || blueprint.stepImagesEnabled === false) return;
    if (chainStartedRef.current.has(blueprint.id)) return;
    chainStartedRef.current.add(blueprint.id);

    const runChain = async () => {
      const storageSlug = bpSlug || blueprint.id;
      const conceptPreviewUrl =
        blueprint.sketchImage ||
        getLocalSketchUrl(bpSlug || blueprint.project_title) ||
        undefined;
      const totalSteps = blueprint.steps.length;
      let prevImageUrl: string | undefined = undefined;
      let generatedCount = 0;

      for (const step of blueprint.steps) {
        if (!mountedRef.current) break;
        if (!shouldStepGenerateVisual(step)) {
          continue;
        }
        const isIntermediate =
          step.card_type !== "final" && step.step_number < totalSteps;
        const cacheKey = stepCacheKeyFor(step);
        const rawExisting =
          stepImagesRef.current[cacheKey]?.url ||
          step.step_image_url ||
          getCachedStepImage(sessionId, storageSlug, step.step_number, {
            conceptPreviewUrl,
            isIntermediate,
          });
        const existing =
          isIntermediate && conceptPreviewUrl && rawExisting === conceptPreviewUrl
            ? undefined
            : rawExisting;
        if (existing) {
          prevImageUrl = existing;
          continue;
        }
        if (generatedCount > 0) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
        const generated = await generateStepImageChained(step, prevImageUrl);
        generatedCount += 1;
        if (generated) {
          prevImageUrl = generated;
        }
      }
    };

    void runChain();
  }, [
    blueprint.id,
    bpSlug,
    sessionId,
    blueprint.stepImagesEnabled,
    blueprint.steps,
    blueprint.sketchImage,
    blueprint.project_title,
    isSavedView,
    generateStepImageChained,
    stepCacheKeyFor,
  ]);

  // STRICT ISOLATION: Always generate a live photorealistic render from THIS build's
  // exact Catalog Sketch + detailedVisualSpec (NEVER fall back to mock Marketplace/static photos!).
  const shouldLoadRealistic = finishView === "realistic";

  const generateRealisticPreview = useCallback(async () => {
    const storageSlug = bpSlug || blueprint.id;
    const lookupKey = bpSlug || blueprint.project_title.trim().toLowerCase();
    if (!lookupKey) return;

    await Promise.resolve();
    if (mountedRef.current) {
      setIsGeneratingPreview(true);
      setPreviewError(null);
    }

    const sketchCandidate =
      generatedPreviews.sketch ||
      blueprint.sketchImage ||
      getCachedConceptVisual(sessionId, storageSlug, "sketch") ||
      getLocalSketchUrl(bpSlug || blueprint.project_title) ||
      undefined;
    const sketchInput =
      sketchCandidate && sketchCandidate.startsWith("data:")
        ? [{ base64: sketchCandidate }]
        : undefined;

    const realisticController = new AbortController();
    const realisticTimer = setTimeout(() => realisticController.abort(), 55000);

    try {
      const res = await fetch("/api/generate-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: realisticController.signal,
        body: JSON.stringify({
          slug: bpSlug,
          mode: "realistic",
          width: 896,
          height: 672,
          bypassLocalCache: true,
          projectTitle: blueprint.project_title,
          description: blueprint.purposeSummary || blueprint.project_title,
          materialVisualSpec: blueprint.materialVisualSpec,
          detailedVisualSpec: blueprint.detailedVisualSpec,
          itemsDetected: blueprint.items_detected,
          userUploadedImage: userUploadedImage || blueprint.userUploadedImage || undefined,
          structuralMechanics: blueprint.structuralMechanics,
          learnedRules: getLearnedRulesForMaterial(
            blueprint.sourceMaterial || blueprint.items_detected?.[0]?.material || ""
          ),
          guidance: 5.0,
          ...(sketchInput ? { inputImages: sketchInput } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        imageUrl?: string;
        imageDataUrl?: string;
        error?: string;
      };
      const url = data.imageDataUrl || data.imageUrl;
      if (!res.ok || !url) {
        throw new Error(
          data.error || "Realistic preview unavailable — tap Retry"
        );
      }
      setCachedConceptVisual(sessionId, storageSlug, "realistic", url);
      if (mountedRef.current) {
        setGeneratedPreviews((prev) => ({ ...prev, realistic: url }));
      }
      onBlueprintUpdated?.({
        ...blueprint,
        realisticImage: url,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      const rawMsg = err instanceof Error ? err.message : "";
      const hasSensitive =
        /gemini|nano|banana|billing|region|eligible|terms|policies|vertex|no image data/i.test(
          rawMsg
        );
      setPreviewError(
        isAbort
          ? "Realistic preview unavailable — tap Retry"
          : rawMsg && !hasSensitive
            ? rawMsg
            : "Realistic preview unavailable — tap Retry"
      );
    } finally {
      clearTimeout(realisticTimer);
      if (mountedRef.current) {
        setIsGeneratingPreview(false);
      }
    }
  }, [
    bpSlug,
    sessionId,
    blueprint,
    userUploadedImage,
    generatedPreviews.sketch,
    onBlueprintUpdated,
  ]);

  useEffect(() => {
    if (!shouldLoadRealistic) return;
    const storageSlug = bpSlug || blueprint.id;
    const lookupKey = bpSlug || blueprint.project_title.trim().toLowerCase();
    if (!lookupKey) return;
    if (generatedPreviews.realistic) return;

    const sessionRealistic = getCachedConceptVisual(
      sessionId,
      storageSlug,
      "realistic"
    );
    if (sessionRealistic) {
      requestedRealisticRef.current.add(lookupKey);
      const rafId = window.requestAnimationFrame(() => {
        setGeneratedPreviews((prev) => ({ ...prev, realistic: sessionRealistic }));
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    if (requestedRealisticRef.current.has(lookupKey)) return;

    const cached = getHighRatedAssets(bpSlug);
    if (cached?.realisticImage && cached.realisticImage.startsWith("data:")) {
      requestedRealisticRef.current.add(lookupKey);
      const cachedUrl = cached.realisticImage;
      setCachedConceptVisual(sessionId, storageSlug, "realistic", cachedUrl);
      const rafId = window.requestAnimationFrame(() => {
        setGeneratedPreviews((prev) => ({ ...prev, realistic: cachedUrl }));
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    requestedRealisticRef.current.add(lookupKey);
    const rafId = window.requestAnimationFrame(() => {
      void generateRealisticPreview();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    shouldLoadRealistic,
    bpSlug,
    sessionId,
    blueprint.id,
    blueprint.project_title,
    generatedPreviews.realistic,
    generateRealisticPreview,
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
    const storageSlug = bpSlug || blueprint.id;
    const prevStatus = stepImages[stepCacheKeyFor(currentStep)]?.status;
    if (prevStatus === "ready") {
      recordLearnedLesson({
        material:
          blueprint.sourceMaterial ||
          blueprint.items_detected?.[0]?.material ||
          "general",
        issue: `User regenerated Step ${currentStep.step_number} (${currentStep.title})`,
        rule: `Ensure Step ${currentStep.step_number} (${currentStep.card_type}) matches exact piece proportions, tabs/slots, and silhouette for ${blueprint.sourceMaterial || "this material"}.`,
      });
    }
    clearCachedStepImage(sessionId, storageSlug, currentStep.step_number);
    let prevUrl: string | undefined;
    for (let i = activeIndex - 1; i >= 0; i--) {
      const candidate =
        stepImages[stepCacheKeyFor(blueprint.steps[i])]?.url ||
        blueprint.steps[i]?.step_image_url;
      if (candidate) {
        prevUrl = candidate;
        break;
      }
    }
    void generateStepImageChained(currentStep, prevUrl);
  };

  const buildEnrichedBlueprint = useCallback((): BlueprintPlan => {
    const resolvedSketch =
      generatedPreviews.sketch ||
      blueprint.sketchImage ||
      getLocalSketchUrl(bpSlug || blueprint.project_title) ||
      undefined;
    const resolvedRealistic =
      generatedPreviews.realistic ||
      (blueprint.realisticImage?.startsWith("data:")
        ? blueprint.realisticImage
        : undefined);
    return {
      ...blueprint,
      sketchImage: resolvedSketch,
      realisticImage: resolvedRealistic,
      previewImage:
        resolvedSketch || resolvedRealistic || blueprint.previewImage,
      steps: blueprint.steps.map((s) => {
        const ck = stepCacheKeyFor(s);
        return {
          ...s,
          step_image_url: stepImages[ck]?.url || s.step_image_url,
          step_image_status: stepImages[ck]?.status || s.step_image_status,
        };
      }),
    };
  }, [blueprint, bpSlug, generatedPreviews.realistic, generatedPreviews.sketch, stepCacheKeyFor, stepImages]);

  const persistRatingAndAutoCache = useCallback(
    (nextRating: number, note: string, tags?: string[]) => {
      const enriched = buildEnrichedBlueprint();
      const stepMap: Record<string, string> = {};
      for (const s of enriched.steps) {
        if (s.step_image_url) {
          stepMap[stepCacheKeyFor(s)] = s.step_image_url;
        }
      }

      if (nextRating >= 4) {
        cacheHighRatedProjectAssets({
          slug: bpSlug,
          rating: nextRating,
          sketchImage: enriched.sketchImage,
          realisticImage: enriched.realisticImage,
          stepImages: stepMap,
        });
      }

      const matName =
        blueprint.sourceMaterial ||
        blueprint.items_detected?.[0]?.material ||
        "general";
      if (nextRating >= 5) {
        recordGoldenBuild({
          slug: bpSlug,
          title: blueprint.project_title,
          material: matName,
          source: "5_star",
        });
      } else if (nextRating <= 2) {
        recordLearnedLesson({
          material: matName,
          issue:
            [...(tags ?? []), note.trim()].filter(Boolean).join(" • ") ||
            `Low rating (${nextRating}/5) on ${blueprint.project_title}`,
          note,
          tags,
        });
      }

      appendLocalFeedbackLog({
        slug: bpSlug || undefined,
        projectTitle: blueprint.project_title,
        rating: nextRating,
        note,
        tags,
      });

      onSubmitFeedback(nextRating, note, tags);
      setRating(nextRating);
      setFeedbackSent(true);
      setHasRatedOrSkipped(true);
    },
    [
      blueprint.items_detected,
      blueprint.project_title,
      blueprint.sourceMaterial,
      bpSlug,
      buildEnrichedBlueprint,
      onSubmitFeedback,
      stepCacheKeyFor,
    ]
  );

  // Save directly into persistent in-app `Saved` library — NO automatic raw .html download!
  const handleSaveToLibrary = () => {
    const enrichedBlueprint = buildEnrichedBlueprint();
    setSavedLocallyNotice(true);
    onBuiltThis(enrichedBlueprint);
    if (!isSavedView && !hasRatedOrSkipped) {
      setShowRatingModal(true);
    }
  };

  const handleRequestLeave = (leaveFn: () => void) => {
    if (!isSavedView && !hasRatedOrSkipped) {
      setPendingLeaveAction(() => leaveFn);
      setShowRatingModal(true);
      return;
    }
    leaveFn();
  };

  const toggleFeedbackTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    persistRatingAndAutoCache(rating, refineNote, selectedTags);
    setShowFeedbackBox(false);
    setSelectedTags([]);
    setRefineNote("");
  };

  const co2Kg = (blueprint.impact_metrics.co2_prevented_g / 1000).toFixed(2);
  const visualSteps = blueprint.steps.filter((s) => shouldStepGenerateVisual(s));
  const visualTotalCount = visualSteps.length;
  const readyCount = visualSteps.filter(
    (s) => stepImages[stepCacheKeyFor(s)]?.status === "ready"
  ).length;
  const currentStepNeedsVisual = shouldStepGenerateVisual(currentStep);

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
            <span>{tr(blueprint.safety_status.badge)}</span>
          </span>

          <div className="flex items-center gap-2 text-xs font-semibold text-[#4A6068]">
            <span className="rounded-full bg-[#F4F8F7] px-2.5 py-0.5 text-[11px] font-bold text-[#119DA4]">
              {tr(blueprint.difficulty)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={13} className="text-[#119DA4]" />
              {lang === "ar"
                ? `وقت البناء: ~${blueprint.estimated_time_min} د`
                : `Build: ~${blueprint.estimated_time_min} min`}
            </span>
          </div>
        </div>

        <h2 className="mt-3 font-serif text-[22px] font-semibold leading-snug text-[#114B5F]">
          {tr(blueprint.project_title)}
        </h2>
        {blueprint.purposeSummary && (
          <p className="mt-1.5 rounded-2xl bg-[#F4F8F7] px-3 py-2 text-xs leading-snug text-[#114B5F]">
            <span className="font-bold text-[#119DA4]">
              {lang === "ar" ? "الهدف: " : "Why build this: "}
            </span>
            {tr(blueprint.purposeSummary)}
          </p>
        )}
        <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
          {tr(blueprint.safety_status.warning)}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#49974E]/25 bg-[#F4F8F7] px-3 py-1.5 text-xs font-bold text-[#49974E]">
            <Leaf size={13} />
            <bdi dir="ltr">
              {blueprint.impact_metrics.waste_diverted_g}g • {co2Kg}kg CO₂
            </bdi>
          </span>
          <span className="rounded-full bg-[#C9FFE2]/60 px-3 py-1.5 text-[11px] font-bold text-[#114B5F]">
            <bdi dir="ltr">~{blueprint.impact_metrics.estimated_value_saved_egp} EGP</bdi>
          </span>
          <span className="rounded-full border border-[#DCE6E4] bg-white px-3 py-1.5 text-[11px] font-bold text-[#114B5F]">
            {readyCount}/{visualTotalCount}{" "}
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
        <div className="mb-3 flex items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#F4F8F7]">
            <motion.div
              animate={{
                width: `${Math.round(((activeIndex + 1) / Math.max(1, totalSteps)) * 100)}%`,
              }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="h-full rounded-full bg-gradient-to-r from-[#119DA4] to-[#49974E]"
            />
          </div>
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
              {/* Checklist-only Step Banner OR 4:3 Step Illustration */}
              {!currentStepNeedsVisual && !currentStepImage.url ? (
                <div className="flex items-start gap-3 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C9FFE2] text-[#49974E]">
                    <CheckCircle2 size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#114B5F]">
                      {lang === "ar"
                        ? "خطوة تجهيز سريعة (قائمة تحقق)"
                        : "Quick Prep Checklist"}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#4A6068]">
                      {lang === "ar"
                        ? "لا تحتاج هذه الخطوة إلى رسم توضيحي — راجع المواد والأدوات بالأسفل ثم انتقل للخطوة التالية."
                        : "No diagram needed for gathering or drying. Check your items below and swipe to start making."}
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  data-blueprint-frame="true"
                  className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC]"
                >
                  {currentStepImage.url ? (
                    <div className="relative h-full w-full">
                      {!loadedSrcs.has(currentStepImage.url) && (
                        <div className="absolute inset-0">
                          <GeminiGradientLoader />
                        </div>
                      )}
                      <img
                        src={currentStepImage.url}
                        alt={`Step ${currentStep.step_number}: ${currentStep.title}`}
                        onLoad={() => {
                          const url = currentStepImage.url;
                          if (!url) return;
                          setLoadedSrcs((prev) => {
                            if (prev.has(url)) return prev;
                            const next = new Set(prev);
                            next.add(url);
                            return next;
                          });
                        }}
                        className={`relative h-full w-full object-cover transition-opacity duration-500 ${
                          loadedSrcs.has(currentStepImage.url) ? "opacity-100" : "opacity-0"
                        }`}
                      />
                      <a
                        href={currentStepImage.url}
                        download={`${bpSlug || "blueprint"}-step-${currentStep.step_number}.png`}
                        aria-label="Download step illustration"
                        className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-white/95 text-[#114B5F] shadow-sm hover:scale-105"
                      >
                        <Download size={14} />
                      </a>
                    </div>
                  ) : currentStepImage.status === "error" ? (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-[#FAFDFC] px-5 text-center">
                      <AlertTriangle size={22} className="mb-2 text-amber-600" />
                      <button
                        type="button"
                        onClick={handleRegenerateCurrentStep}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
                      >
                        <RefreshCw size={12} />
                        <span>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</span>
                      </button>
                    </div>
                  ) : (
                    <GeminiGradientLoader />
                  )}
                </div>
              )}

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
                  {lang === "ar" ? `الخطوة ${currentStep.step_number}: ` : `Step ${currentStep.step_number}: `}
                  {tr(currentStep.title)}
                </h3>
              </div>

              {/* Exact cm Measurement Pills (per-piece dimensions first when present!) */}
              {((currentStep.piece_dimensions &&
                currentStep.piece_dimensions.length > 0) ||
                currentStep.total_cm ||
                currentStep.keep_cm ||
                currentStep.discard_cm ||
                currentStep.hole_cm ||
                currentStep.pebbles_cm ||
                currentStep.soil_cm) && (
                <div className="flex flex-wrap gap-1.5">
                  {(currentStep.piece_dimensions ?? []).map((dimLabel, idx) => (
                    <span
                      key={`${dimLabel}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#119DA4]/35 bg-[#C9FFE2]/65 px-2.5 py-1 text-[10px] font-bold text-[#114B5F]"
                    >
                      <Ruler size={11} className="text-[#119DA4]" />
                      <bdi dir="ltr">{dimLabel}</bdi>
                    </span>
                  ))}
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
                {tr(currentStep.instruction)}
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
                {currentStepNeedsVisual ? (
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
                ) : (
                  <span className="text-[11px] font-semibold text-[#4A6068]">
                    {lang === "ar" ? "خطوة تحضيرية" : "Prep step"}
                  </span>
                )}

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
                        <bdi dir="ltr">{blueprint.impact_metrics.waste_diverted_g}g</bdi>{" "}
                        {t.studio.concepts.wasteSaved}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#49974E]">
                      <bdi dir="ltr">-{co2Kg} kg CO₂</bdi>
                    </span>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleSaveToLibrary}
                    className={`flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold shadow-[0_10px_24px_rgba(73,151,78,0.28)] transition-colors ${
                      builtConfirmed || savedLocallyNotice
                        ? "bg-[#114B5F] text-[#C9FFE2]"
                        : "bg-[#49974E] text-white"
                    }`}
                  >
                    {builtConfirmed || savedLocallyNotice ? (
                      <BookmarkCheck size={16} />
                    ) : (
                      <Hammer size={16} />
                    )}
                    <span>
                      {isSavedView
                        ? lang === "ar"
                          ? "محفوظ في مكتبتك"
                          : "Saved in Your Library"
                        : builtConfirmed || savedLocallyNotice
                          ? lang === "ar"
                            ? "تم الحفظ في المحفوظات"
                            : "Saved to Library"
                          : lang === "ar"
                            ? "حفظ المخطط"
                            : "Save Blueprint"}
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
            const imgReady = stepImages[stepCacheKeyFor(s)]?.status === "ready";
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
              <span>{tr(tip)}</span>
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
            const matchedLocalSketch = getLocalSketchUrl(
              bpSlug || blueprint.project_title
            );
            const localSketchSrc =
              matchedLocalSketch && !failedFinishImages.has(matchedLocalSketch)
                ? matchedLocalSketch
                : blueprint.sketchImage?.startsWith("data:")
                  ? blueprint.sketchImage
                  : "";

            const activePreviewSrc =
              finishView === "realistic"
                ? generatedPreviews.realistic || ""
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
                const storageSlug = bpSlug || blueprint.id;
                setCachedConceptVisual(sessionId, storageSlug, finishView, url);
                setGeneratedPreviews((prev) => ({
                  ...prev,
                  [finishView]: url,
                }));
                onBlueprintUpdated?.({
                  ...blueprint,
                  ...(finishView === "realistic"
                    ? { realisticImage: url }
                    : { sketchImage: url }),
                });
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
                      {!loadedSrcs.has(activePreviewSrc) && (
                        <div className="absolute inset-0">
                          <GeminiGradientLoader />
                        </div>
                      )}
                      <img
                        src={activePreviewSrc}
                        alt={`${blueprint.project_title} ${finishView}`}
                        className={`relative h-full w-full object-cover transition-opacity duration-500 ${
                          loadedSrcs.has(activePreviewSrc) ? "opacity-100" : "opacity-0"
                        }`}
                        onLoad={() =>
                          setLoadedSrcs((prev) => {
                            if (prev.has(activePreviewSrc)) return prev;
                            const next = new Set(prev);
                            next.add(activePreviewSrc);
                            return next;
                          })
                        }
                        onError={() =>
                          setFailedFinishImages((prev) => {
                            const next = new Set(prev);
                            next.add(activePreviewSrc);
                            return next;
                          })
                        }
                      />
                    </div>
                  ) : isGeneratingPreview ? (
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC]">
                      <GeminiGradientLoader />
                      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6E4] bg-white/95 px-3 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm">
                          <Loader2 size={11} className="animate-spin text-[#119DA4]" />
                          <span>
                            {lang === "ar"
                              ? "جاري إنشاء المعاينة الواقعية..."
                              : "Generating realistic finish..."}
                          </span>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] px-5 text-center">
                      <Palette size={22} className="mb-2 text-[#119DA4]" />
                      <p className="font-serif text-sm font-semibold text-[#114B5F]">
                        {blueprint.project_title}
                      </p>
                      <p className="mt-1 text-[11px] text-[#4A6068]">
                        {previewError ||
                          (finishView === "realistic"
                            ? lang === "ar"
                              ? "المعاينة الواقعية غير متاحة — اضغط إعادة المحاولة"
                              : "Realistic preview unavailable — tap Retry"
                            : lang === "ar"
                              ? "اضغط إعادة المحاولة لتحميل الرسم"
                              : "Sketch preview unavailable — tap Retry")}
                      </p>
                      {finishView === "realistic" && (
                        <button
                          type="button"
                          onClick={() => void generateRealisticPreview()}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
                        >
                          <RefreshCw size={12} />
                          <span>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</span>
                        </button>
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

      {/* Save Blueprint, AI Proof Verification (+100 pts) & Rating (mobile-first stacked layout) */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
        <div className="space-y-2.5">
          {onVerifyBuildSuccess && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowProofModal(true)}
              className={`inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-3 text-sm font-bold shadow-[0_10px_24px_rgba(17,75,95,0.18)] transition-colors ${
                isBuildRewarded
                  ? "bg-[#C9FFE2] text-[#114B5F]"
                  : "bg-[#114B5F] text-[#C9FFE2]"
              }`}
            >
              {isBuildRewarded ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#49974E]" />
              ) : (
                <Award className="h-4 w-4 shrink-0 text-[#C9FFE2]" />
              )}
              <span>
                {isBuildRewarded
                  ? lang === "ar"
                    ? `تم التوثيق وربحت +${BUILD_REWARD_POINTS} نقطة`
                    : `Verified & Rewarded (+${BUILD_REWARD_POINTS} pts)`
                  : lang === "ar"
                    ? `لقد صنعت هذا! (+${BUILD_REWARD_POINTS} نقطة)`
                    : `I Built This! (+${BUILD_REWARD_POINTS} pts)`}
              </span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleSaveToLibrary}
            className={`inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-3 text-sm font-bold transition-colors ${
              builtConfirmed || savedLocallyNotice
                ? "bg-[#49974E] text-white"
                : "bg-[#C9FFE2] text-[#114B5F]"
            }`}
          >
            <BookmarkCheck className="h-4 w-4 shrink-0" />
            <span>
              {builtConfirmed || savedLocallyNotice
                ? lang === "ar"
                  ? "تم الحفظ"
                  : "Saved to Library"
                : lang === "ar"
                  ? "حفظ المخطط"
                  : "Save Blueprint"}
            </span>
          </motion.button>

          <div className="grid grid-cols-2 gap-2.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setShowFeedbackBox((v) => !v)}
              className={`inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border px-4 py-2.5 text-xs font-bold ${
                feedbackSent
                  ? "border-[#49974E]/30 bg-[#C9FFE2]/40 text-[#49974E]"
                  : "border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F]"
              }`}
            >
              <MessageSquarePlus className="h-4 w-4 shrink-0 text-[#119DA4]" />
              <span>{t.studio.blueprint.refineStep}</span>
            </motion.button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu((v) => !v)}
                aria-label="Export image options"
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#DCE6E4] bg-white px-4 py-2.5 text-xs font-bold text-[#114B5F]"
              >
                <Download className="h-4 w-4 shrink-0 text-[#119DA4]" />
                <span>{lang === "ar" ? "تصدير" : "Export"}</span>
              </button>
              <AnimatePresence>
                {showExportMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    className="absolute bottom-12 end-0 z-20 w-44 rounded-2xl border border-[#DCE6E4] bg-white p-1.5 shadow-[0_14px_34px_rgba(17,75,95,0.14)]"
                  >
                    {currentStepImage.url && (
                      <a
                        href={currentStepImage.url}
                        download={`${bpSlug || "blueprint"}-step-${currentStep.step_number}.png`}
                        onClick={() => setShowExportMenu(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold text-[#114B5F] hover:bg-[#F4F8F7]"
                      >
                        <Download size={12} className="shrink-0 text-[#119DA4]" />
                        <span>{lang === "ar" ? "تحميل صورة الخطوة" : "Step Image (PNG)"}</span>
                      </a>
                    )}
                    {(generatedPreviews.realistic || blueprint.realisticImage) && (
                      <a
                        href={generatedPreviews.realistic || blueprint.realisticImage}
                        download={`${bpSlug || "blueprint"}-realistic.png`}
                        onClick={() => setShowExportMenu(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold text-[#114B5F] hover:bg-[#F4F8F7]"
                      >
                        <Download size={12} className="shrink-0 text-[#49974E]" />
                        <span>{lang === "ar" ? "تحميل الصورة الواقعية" : "Realistic Image"}</span>
                      </a>
                    )}
                    {(generatedPreviews.sketch || blueprint.sketchImage) && (
                      <a
                        href={generatedPreviews.sketch || blueprint.sketchImage}
                        download={`${bpSlug || "blueprint"}-sketch.png`}
                        onClick={() => setShowExportMenu(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold text-[#114B5F] hover:bg-[#F4F8F7]"
                      >
                        <Download size={12} className="shrink-0 text-[#114B5F]" />
                        <span>{lang === "ar" ? "تحميل الرسم" : "Sketch Image"}</span>
                      </a>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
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
            onClick={() => handleRequestLeave(onReset)}
            className="mt-3 w-full text-center text-xs font-semibold text-[#119DA4]"
          >
            {t.studio.blueprint.scanAnother} →
          </button>
        )}
      </div>

      <RatingModal
        open={showRatingModal}
        projectTitle={blueprint.project_title}
        lang={lang}
        onSubmit={(submittedRating, note) => {
          persistRatingAndAutoCache(submittedRating, note);
          setShowRatingModal(false);
          if (pendingLeaveAction) {
            const fn = pendingLeaveAction;
            setPendingLeaveAction(null);
            fn();
          }
        }}
        onSkip={() => {
          setHasRatedOrSkipped(true);
          setShowRatingModal(false);
          if (pendingLeaveAction) {
            const fn = pendingLeaveAction;
            setPendingLeaveAction(null);
            fn();
          }
        }}
      />

      {onVerifyBuildSuccess && (
        <BuildProofModal
          open={showProofModal}
          blueprint={blueprint}
          currentPoints={rewards?.points ?? 0}
          alreadyRewarded={isBuildRewarded}
          onVerifiedSuccess={(bp) => onVerifyBuildSuccess(bp)}
          onOpenPrizes={onOpenPrizes}
          onClose={() => setShowProofModal(false)}
          lang={lang}
        />
      )}
    </motion.div>
  );
}
