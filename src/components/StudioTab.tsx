"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Cpu,
  Palette,
  Plus,
  RefreshCw,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { AiBlueprintLoader } from "@/components/AiBlueprintLoader";
import { BlueprintCarousel } from "@/components/BlueprintCarousel";
import { CameraCaptureModal } from "@/components/CameraCaptureModal";
import { ConceptCardsDeck } from "@/components/ConceptCardsDeck";
import { CustomFocusPanel } from "@/components/CustomFocusPanel";
import { EcoBotCompanion } from "@/components/EcoBotCompanion";
import { GalleryTab } from "@/components/GalleryTab";
import { InstallPwaButton } from "@/components/InstallPwaButton";
import { MascotAvatar } from "@/components/MascotAvatar";
import { SmartImage } from "@/components/SmartImage";
import {
  buildMockFallbackBlueprint,
  buildMockIdeas,
  GOAL_OPTIONS,
  SAMPLE_MATERIALS,
  TOOL_OPTIONS,
} from "@/data/mockData";
import {
  getNormalizedTagsCacheKey,
  getTagSizeSanityNote,
  normalizeFocusTags,
} from "@/lib/customFocusTags";
import type { AppLanguage, Translations } from "@/lib/i18n";
import {
  EASE_EDITORIAL,
  SPRING_UI,
  staggerContainer,
  staggerItem,
} from "@/lib/motion";
import {
  getGoldenExamplesForMaterial,
  getLearnedRulesForMaterial,
} from "@/lib/qa/learningLoop";
import type { RewardsState } from "@/lib/rewards/rewardsService";
import {
  clearSessionAssets,
  getCachedBlueprint,
  getCachedConceptsBatch,
  getCachedConceptVisual,
  setCachedBlueprint,
  setCachedConceptsBatch,
  setCachedConceptVisual,
} from "@/lib/studioSessionCache";
import type {
  BlueprintPlan,
  ConceptIdea,
  DetectedWasteItem,
  GoalOption,
  MascotCheckResult,
  MissingAngle,
  SampleItem,
  StructuralMechanics,
  StudioSubTab,
  ToolOption,
  UserVerifiedItemContext,
} from "@/types/studio";

interface StudioTabProps {
  displayName: string;
  avatarUrl?: string | null;
  savedBlueprints: BlueprintPlan[];
  rewards: RewardsState;
  onVerifyBuildSuccess: (plan: BlueprintPlan) => { points: number; awarded: boolean };
  onOpenPrizes: () => void;
  onSaveBlueprint: (plan: BlueprintPlan) => void;
  onSubmitFeedback: (
    projectTitle: string,
    rating: number,
    note: string,
    tags?: string[]
  ) => void;
  onShowToast: (msg: string) => void;
  onOpenProfile: () => void;
  t: Translations;
  lang: AppLanguage;
}

const SEEN_IDEAS_STORAGE_KEY = "circular_studio_seen_ideas_v1";

function loadSeenIdeaExclusions(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SEEN_IDEAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function saveSeenIdeaExclusions(nextItems: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      SEEN_IDEAS_STORAGE_KEY,
      JSON.stringify(nextItems.slice(-45))
    );
  } catch {
    // Ignore localStorage quota issues
  }
}

interface UploadedPhotoData {
  id: string;
  previewUrl: string;
  base64: string;
  mimeType: string;
}

async function urlToBase64(
  url: string
): Promise<{ base64: string; mimeType: string }> {
  const res = await fetch(url);
  const blob = await res.blob();
  const mimeType = blob.type || "image/jpeg";
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to encode sample image"));
    reader.readAsDataURL(blob);
  });
  return { base64, mimeType };
}

function cleanClientErrorMessage(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { message?: string };
        message?: string;
      };
      const msg = parsed.error?.message || parsed.message;
      if (msg) return msg.split(".")[0].trim() + ".";
    } catch {
      // Ignore parse failure and strip braces fallback
    }
    return fallback;
  }
  return trimmed;
}

function readFileAsDataUrl(file: File): Promise<UploadedPhotoData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            previewUrl: rawDataUrl,
            base64: rawDataUrl,
            mimeType: file.type || "image/jpeg",
          });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL("image/jpeg", 0.7);
        resolve({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          previewUrl: compressed,
          base64: compressed,
          mimeType: "image/jpeg",
        });
      };
      img.onerror = () => {
        resolve({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          previewUrl: rawDataUrl,
          base64: rawDataUrl,
          mimeType: file.type || "image/jpeg",
        });
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error("Failed to read uploaded file"));
    reader.readAsDataURL(file);
  });
}

export function StudioTab({
  displayName,
  avatarUrl,
  savedBlueprints,
  rewards,
  onVerifyBuildSuccess,
  onOpenPrizes,
  onSaveBlueprint,
  onSubmitFeedback,
  onShowToast,
  onOpenProfile,
  t,
  lang,
}: StudioTabProps) {
  const [subTab, setSubTab] = useState<StudioSubTab>("create");
  const [showAlerts, setShowAlerts] = useState(false);

  // Wizard stages:
  // 1: Multi-Photo Upload
  // 2: Tools & Goal (with Auto)
  // 3: Smart Analysis Loader (ideas or blueprint)
  // 4: 5 Concept Cards Deck
  // 5: Technical Blueprint Carousel
  const [stage, setStage] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [loaderMode, setLoaderMode] = useState<"ideas" | "blueprint">("ideas");

  const [selectedSample, setSelectedSample] = useState<SampleItem>(
    SAMPLE_MATERIALS[0]
  );
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhotoData[]>([]);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [showCameraModal, setShowCameraModal] = useState(false);

  const [toolLevel, setToolLevel] = useState<ToolOption>("Scissors + Glue");
  const [goal, setGoal] = useState<GoalOption>("Auto");

  // Stage 4: 3 Concepts state + Custom Focus / Tag Steering
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [tagBatchIndices, setTagBatchIndices] = useState<Record<string, number>>({});
  const [tagExclusions, setTagExclusions] = useState<Record<string, string[]>>({});
  const [sizeSanityNote, setSizeSanityNote] = useState<string | null>(null);
  const [conceptIdeas, setConceptIdeas] = useState<ConceptIdea[]>([]);
  const [shownIdeaTitles, setShownIdeaTitles] = useState<string[]>([]);
  const [conceptsBatchKey, setConceptsBatchKey] = useState(0);
  const [detectedItems, setDetectedItems] = useState<DetectedWasteItem[]>([]);
  const [detectedMechanics, setDetectedMechanics] =
    useState<StructuralMechanics | undefined>(undefined);
  const [missingAngles, setMissingAngles] = useState<MissingAngle[]>([]);
  const [capturedAngleIds, setCapturedAngleIds] = useState<string[]>([]);
  const [activeAngleCapture, setActiveAngleCapture] =
    useState<MissingAngle | null>(null);
  const [safetyBadge, setSafetyBadge] = useState("Safety Checked");
  const [chosenIdea, setChosenIdea] = useState<ConceptIdea | null>(null);

  // Stage 5: Active Technical Blueprint
  const [activeBlueprint, setActiveBlueprint] = useState<BlueprintPlan>(() =>
    buildMockFallbackBlueprint(
      SAMPLE_MATERIALS[0],
      "Scissors + Glue",
      "Auto",
      lang
    )
  );
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [builtConfirmed, setBuiltConfirmed] = useState(false);
  const [sessionId, setSessionId] = useState(
    () => `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );

  // Eco-Bot Companion checkpoint state (Step 2.5: only shown when clicking Explore 3 Ideas)
  const [mascotCheckResult, setMascotCheckResult] =
    useState<MascotCheckResult | null>(null);
  const [isMascotChecking, setIsMascotChecking] = useState(false);
  const [showMascotOverlay, setShowMascotOverlay] = useState(false);
  const [mascotCheckpointDone, setMascotCheckpointDone] = useState(false);
  const [verifiedItemContext, setVerifiedItemContext] =
    useState<UserVerifiedItemContext | null>(null);
  const [mascotPhotoSignature, setMascotPhotoSignature] = useState("");

  // Inspect saved blueprint from Activity
  const [viewingSaved, setViewingSaved] = useState<BlueprintPlan | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const ForwardArrow = lang === "ar" ? ArrowLeft : ArrowRight;
  const BackArrow = lang === "ar" ? ArrowRight : ArrowLeft;

  const initials = displayName
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "EY";

  const invalidateCurrentBatchCache = useCallback(() => {
    clearSessionAssets(sessionId);
    setSessionId(
      `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    );
    setTagBatchIndices({});
    setTagExclusions({});
    setSizeSanityNote(null);
    setConceptIdeas([]);
    setChosenIdea(null);
    setDetectedMechanics(undefined);
    setMissingAngles([]);
    setCapturedAngleIds([]);
    setActiveAngleCapture(null);
    setAnalysisError(null);
    setMascotCheckResult(null);
    setShowMascotOverlay(false);
    setMascotCheckpointDone(false);
    setVerifiedItemContext(null);
    setMascotPhotoSignature("");
  }, [sessionId]);

  const handleFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    try {
      const encoded = await Promise.all(files.map(readFileAsDataUrl));
      invalidateCurrentBatchCache();
      setUploadedPhotos((prev) => {
        const next = [...prev, ...encoded].slice(0, 6);
        setActivePhotoIdx(Math.max(0, next.length - 1));
        return next;
      });
      onShowToast(
        `${encoded.length} ${t.studio.step1.photosSelected}`
      );
    } catch {
      onShowToast("Could not read selected photo");
    } finally {
      e.target.value = "";
    }
  };

  const handleCameraCapture = useCallback(
    (dataUrl: string, mimeType: string) => {
      const captured: UploadedPhotoData = {
        id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        previewUrl: dataUrl,
        base64: dataUrl,
        mimeType: mimeType || "image/jpeg",
      };
      if (activeAngleCapture) {
        const angle = activeAngleCapture;
        setActiveAngleCapture(null);
        setUploadedPhotos((prev) => [...prev, captured].slice(0, 6));
        setCapturedAngleIds((prev) =>
          prev.includes(angle.id) ? prev : [...prev, angle.id]
        );
        onShowToast(
          lang === "ar"
            ? `تم التقاط زاوية: ${angle.label}`
            : `Captured angle: ${angle.label}`
        );
        return;
      }
      invalidateCurrentBatchCache();
      setUploadedPhotos((prev) => {
        const next = [...prev, captured].slice(0, 6);
        setActivePhotoIdx(Math.max(0, next.length - 1));
        return next;
      });
      onShowToast(
        lang === "ar" ? "تم التقاط الصورة بنجاح" : "Photo captured cleanly"
      );
    },
    [activeAngleCapture, invalidateCurrentBatchCache, onShowToast, lang]
  );

  const handleUploadAngleFile = useCallback(
    async (angle: MissingAngle, file: File) => {
      try {
        const encoded = await readFileAsDataUrl(file);
        setUploadedPhotos((prev) => [...prev, encoded].slice(0, 6));
        setCapturedAngleIds((prev) =>
          prev.includes(angle.id) ? prev : [...prev, angle.id]
        );
        onShowToast(
          lang === "ar"
            ? `تم رفع زاوية: ${angle.label}`
            : `Added angle: ${angle.label}`
        );
      } catch {
        onShowToast(
          lang === "ar" ? "تعذر قراءة الصورة" : "Could not read selected photo"
        );
      }
    },
    [onShowToast, lang]
  );

  const handleRemovePhoto = (id: string) => {
    invalidateCurrentBatchCache();
    setUploadedPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      setActivePhotoIdx((idx) => Math.min(idx, Math.max(0, next.length - 1)));
      return next;
    });
  };

  const getPayloadImages = useCallback(async () => {
    if (uploadedPhotos.length > 0) {
      return uploadedPhotos.map((p) => ({
        base64: p.base64,
        mimeType: p.mimeType,
      }));
    }
    const sampleImg = await urlToBase64(selectedSample.image);
    return [sampleImg];
  }, [uploadedPhotos, selectedSample]);

  const persistNewExclusions = useCallback(
    (ideas: ConceptIdea[]) => {
      const additions = ideas.flatMap((i) =>
        [i.title, i.seed_id].filter((v): v is string => Boolean(v && v.trim()))
      );
      const merged = Array.from(
        new Set([...loadSeenIdeaExclusions(), ...shownIdeaTitles, ...additions])
      ).slice(-45);
      saveSeenIdeaExclusions(merged);
      setShownIdeaTitles(merged);
    },
    [shownIdeaTitles]
  );

  const fetchIdeasBatch = useCallback(
    async (
      excludeList: string[],
      options?: {
        tagsOverride?: string[];
        batchIndexOverride?: number;
        forceRefresh?: boolean;
        verifiedOverride?: UserVerifiedItemContext | null;
      }
    ) => {
      const targetTags = normalizeFocusTags(
        options?.tagsOverride ?? customTags
      );
      const activeVerified =
        options?.verifiedOverride !== undefined
          ? options.verifiedOverride
          : verifiedItemContext;
      const cacheKey = getNormalizedTagsCacheKey(targetTags);
      const targetBatchIndex =
        options?.batchIndexOverride ?? tagBatchIndices[cacheKey] ?? 0;

      // Return cached batch instantaneously when switching back to a previously visited tag!
      if (!options?.forceRefresh) {
        const cached = getCachedConceptsBatch(
          sessionId,
          cacheKey,
          targetBatchIndex
        );
        if (cached && cached.ideas.length > 0) {
          setCustomTags(targetTags);
          setDraftTags(targetTags);
          setDetectedItems(cached.itemsDetected);
          setSafetyBadge(cached.safetyBadge);
          setSizeSanityNote(
            cached.sizeSanityNote ??
              getTagSizeSanityNote(targetTags, cached.itemsDetected, lang)
          );
          setConceptIdeas(cached.ideas);
          setConceptsBatchKey((k) => k + 1);
          setAnalysisError(null);
          setStage(4);
          return;
        }
      }

      setCustomTags(targetTags);
      setDraftTags(targetTags);
      setTagBatchIndices((prev) => ({ ...prev, [cacheKey]: targetBatchIndex }));
      setLoaderMode("ideas");
      setStage(3);
      setAnalysisError(null);

      const perTagSeen = tagExclusions[cacheKey] ?? [];
      const baseExclusions =
        targetTags.length > 0
          ? [...perTagSeen, ...excludeList]
          : [...loadSeenIdeaExclusions(), ...excludeList];
      const mergedExclusions = Array.from(new Set(baseExclusions)).slice(-45);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 55000);

      try {
        const images = await getPayloadImages();
        const materialHint =
          activeVerified?.material ||
          detectedItems[0]?.material ||
          selectedSample.material;
        const learnedRules = getLearnedRulesForMaterial(materialHint);
        const goldenExamples = getGoldenExamplesForMaterial(materialHint);
        const response = await fetch("/api/analyze-waste", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            mode: "ideas",
            images,
            tools: [toolLevel],
            goal,
            language: lang,
            customTags: targetTags,
            excludeTitles: mergedExclusions,
            excludeIdeas: mergedExclusions,
            detectedItemName: activeVerified?.exactName,
            detectedItemMaterial: activeVerified?.material,
            verifiedMechanics: activeVerified?.structuralMechanics,
            verifiedSpecs: activeVerified?.verifiedSpecs,
            userItemNotes: activeVerified?.userItemNotes,
            learnedRules,
            goldenExamples,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            data.error || `Vision analysis failed (HTTP ${response.status}).`
          );
        }

        if (data.fallback) {
          const mock = buildMockIdeas(selectedSample, goal, lang, mergedExclusions);
          const nextNote = getTagSizeSanityNote(
            targetTags,
            mock.items_detected,
            lang
          );
          setDetectedItems(mock.items_detected);
          setSafetyBadge(mock.safety_status.badge);
          setSizeSanityNote(nextNote);
          setConceptIdeas(mock.ideas);
          persistNewExclusions(mock.ideas);
          setTagExclusions((prev) => ({
            ...prev,
            [cacheKey]: Array.from(
              new Set([
                ...(prev[cacheKey] ?? []),
                ...mock.ideas.flatMap((i) => [i.title, i.slug || ""]).filter(Boolean),
              ])
            ).slice(-45),
          }));
          setCachedConceptsBatch(sessionId, cacheKey, targetBatchIndex, {
            ideas: mock.ideas,
            itemsDetected: mock.items_detected,
            safetyBadge: mock.safety_status.badge,
            activeTags: targetTags,
            batchIndex: targetBatchIndex,
            sizeSanityNote: nextNote,
          });
          setConceptsBatchKey((k) => k + 1);
          setStage(4);
          return;
        }

        const nextIdeas: ConceptIdea[] = data.ideas ?? [];
        const nextDetected: DetectedWasteItem[] = data.items_detected ?? [];
        const nextMechanics: StructuralMechanics | undefined =
          data.structuralMechanics || activeVerified?.structuralMechanics;
        const nextMissingAngles: MissingAngle[] = Array.isArray(data.missingAngles)
          ? data.missingAngles
          : [];
        const nextSafety = data.safety_status?.badge || "Safety Checked";
        const nextNote: string | null =
          typeof data.sizeSanityNote === "string"
            ? data.sizeSanityNote
            : getTagSizeSanityNote(targetTags, nextDetected, lang);
        setDetectedItems(nextDetected);
        setDetectedMechanics(nextMechanics);
        setMissingAngles(nextMissingAngles);
        setSafetyBadge(nextSafety);
        setSizeSanityNote(nextNote);
        setConceptIdeas(nextIdeas);
        if (targetTags.length === 0) {
          persistNewExclusions(nextIdeas);
        }
        setTagExclusions((prev) => ({
          ...prev,
          [cacheKey]: Array.from(
            new Set([
              ...(prev[cacheKey] ?? []),
              ...nextIdeas.flatMap((i) => [i.title, i.slug || ""]).filter(Boolean),
            ])
          ).slice(-45),
        }));
        setCachedConceptsBatch(sessionId, cacheKey, targetBatchIndex, {
          ideas: nextIdeas,
          itemsDetected: nextDetected,
          safetyBadge: nextSafety,
          activeTags: targetTags,
          batchIndex: targetBatchIndex,
          materialVisualSpec: data.material_visual_spec,
          sizeSanityNote: nextNote,
        });
        setConceptsBatchKey((k) => k + 1);
        setStage(4);
      } catch (err) {
        console.error("[StudioTab] fetchIdeasBatch error:", err);
        const isTimeout = err instanceof DOMException && err.name === "AbortError";
        const msg = isTimeout
          ? t.studio.loader.timeoutError
          : err instanceof Error
            ? cleanClientErrorMessage(
                err.message,
                "Could not analyze photo(s). Please tap Retry."
              )
            : "Could not analyze photo(s). Please retry.";
        setAnalysisError(msg);
        onShowToast(msg);
      } finally {
        clearTimeout(timeoutId);
      }
    },
    [
      customTags,
      verifiedItemContext,
      detectedItems,
      tagBatchIndices,
      tagExclusions,
      sessionId,
      getPayloadImages,
      persistNewExclusions,
      toolLevel,
      goal,
      lang,
      selectedSample,
      onShowToast,
      t.studio.loader.timeoutError,
    ]
  );

  const runMascotCheckpoint = useCallback(async () => {
    const signature =
      uploadedPhotos.length > 0
        ? uploadedPhotos.map((p) => p.id).join("|")
        : `sample:${selectedSample.id}`;
    if (signature === mascotPhotoSignature && mascotCheckResult) {
      return;
    }

    setMascotPhotoSignature(signature);
    setIsMascotChecking(true);
    setMascotCheckpointDone(false);

    try {
      const images = await getPayloadImages();
      const res = await fetch("/api/mascot-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images, language: lang }),
      });
      const data = (await res.json().catch(() => null)) as MascotCheckResult | null;
      if (data && data.exactName) {
        setMascotCheckResult(data);
      }
    } catch {
      // Soft fallback handled silently — user can still proceed
      setMascotCheckResult({
        exactName: selectedSample.name,
        material: selectedSample.material,
        visual_profile: "other_item",
        hasCoinOrCard: false,
        reaction:
          lang === "ar"
            ? "يا سلام إنك ما رميتوش! تحب تديني لمحة سريعة قبل ما نخترع له حياة جديدة؟"
            : "Nice save from the bin! Want to tell me the vibe so I pitch ideas you’ll actually love?",
        questions: [
          {
            id: "where_use",
            prompt:
              lang === "ar"
                ? "ناوي تحطه فين لما يخلص؟"
                : "Where do you want this to live when it’s done?",
            quickReplies:
              lang === "ar"
                ? ["على المكتب", "الأوضة", "المطبخ", "البلكونة"]
                : ["My desk", "Bedroom", "Kitchen", "Balcony / garden"],
            placeholder: lang === "ar" ? "أو اكتب مكان تاني…" : "Or type a spot…",
          },
          {
            id: "vibe",
            prompt:
              lang === "ar"
                ? "تحب الفكرة تكون عملية ولا ذكية ومختلفة؟"
                : "What vibe are we going for today?",
            quickReplies:
              lang === "ar"
                ? ["عملية ومنظمة", "ذكية ومبتكرة", "ديكور هادي"]
                : ["Super practical", "Clever & fun", "Clean decor"],
            placeholder: lang === "ar" ? "اكتب الجو اللي في بالك…" : "Tell me your style…",
          },
          {
            id: "rough_size",
            prompt:
              lang === "ar"
                ? "تخمين سريع للمقاس علشان تظبط — تقريباً طوله وعرضه كام؟"
                : "Quick sanity check — roughly how big is it? No ruler needed!",
            quickReplies:
              lang === "ar"
                ? ["صغير (~10×10 سم)", "وسط (~20×12 سم)", "كبير (~28×18 سم)"]
                : ["Small (~10×10 cm)", "Medium (~20×12 cm)", "Large (~28×18 cm)"],
            placeholder: lang === "ar" ? "مثال: 26 × 10 سم" : "e.g. 26 × 10 cm",
          },
        ],
      });
    } finally {
      setIsMascotChecking(false);
    }
  }, [
    uploadedPhotos,
    selectedSample,
    mascotPhotoSignature,
    mascotCheckResult,
    getPayloadImages,
    lang,
  ]);

  const handleContinueFromStep1 = useCallback(() => {
    setShowMascotOverlay(false);
    setStage(2);
  }, []);

  const handleMascotComplete = useCallback(
    (context: UserVerifiedItemContext, triggerIdeas: boolean) => {
      setShowMascotOverlay(false);
      setVerifiedItemContext(context);
      setMascotCheckpointDone(true);
      if (triggerIdeas) {
        const clean = normalizeFocusTags(draftTags);
        const cacheKey = getNormalizedTagsCacheKey(clean);
        const batchIdx = tagBatchIndices[cacheKey] ?? 0;
        const perTagSeen = tagExclusions[cacheKey] ?? [];
        void fetchIdeasBatch(clean.length > 0 ? perTagSeen : shownIdeaTitles, {
          tagsOverride: clean,
          batchIndexOverride: batchIdx,
          verifiedOverride: context,
        });
      }
    },
    [draftTags, tagBatchIndices, tagExclusions, fetchIdeasBatch, shownIdeaTitles]
  );

  const handleExploreIdeas = useCallback(() => {
    if (!mascotCheckpointDone) {
      setShowMascotOverlay(true);
      void runMascotCheckpoint();
      return;
    }
    const clean = normalizeFocusTags(draftTags);
    const cacheKey = getNormalizedTagsCacheKey(clean);
    const batchIdx = tagBatchIndices[cacheKey] ?? 0;
    const perTagSeen = tagExclusions[cacheKey] ?? [];
    void fetchIdeasBatch(clean.length > 0 ? perTagSeen : shownIdeaTitles, {
      tagsOverride: clean,
      batchIndexOverride: batchIdx,
    });
  }, [
    mascotCheckpointDone,
    runMascotCheckpoint,
    draftTags,
    tagBatchIndices,
    tagExclusions,
    fetchIdeasBatch,
    shownIdeaTitles,
  ]);

  const handleApplyFocusTags = useCallback(
    (nextTags: string[]) => {
      const clean = normalizeFocusTags(nextTags);
      const cacheKey = getNormalizedTagsCacheKey(clean);
      const batchIdx = tagBatchIndices[cacheKey] ?? 0;
      const perTagSeen = tagExclusions[cacheKey] ?? [];
      void fetchIdeasBatch(perTagSeen, {
        tagsOverride: clean,
        batchIndexOverride: batchIdx,
      });
    },
    [tagBatchIndices, tagExclusions, fetchIdeasBatch]
  );

  const handleBackToAutoIdeas = useCallback(() => {
    setDraftTags([]);
    if (customTags.length === 0) return;
    const autoKey = getNormalizedTagsCacheKey([]);
    const autoBatch = tagBatchIndices[autoKey] ?? 0;
    void fetchIdeasBatch(shownIdeaTitles, {
      tagsOverride: [],
      batchIndexOverride: autoBatch,
    });
  }, [customTags.length, tagBatchIndices, fetchIdeasBatch, shownIdeaTitles]);

  const handleShowDifferentIdeas = useCallback(() => {
    const cacheKey = getNormalizedTagsCacheKey(customTags);
    const nextBatchIndex = (tagBatchIndices[cacheKey] ?? 0) + 1;
    const existingExclusions = Array.from(
      new Set([
        ...(tagExclusions[cacheKey] ?? []),
        ...conceptIdeas.flatMap((i) => [i.title, i.slug || ""]).filter(Boolean),
        ...(customTags.length === 0 ? shownIdeaTitles : []),
      ])
    );
    void fetchIdeasBatch(existingExclusions, {
      tagsOverride: customTags,
      batchIndexOverride: nextBatchIndex,
      forceRefresh: true,
    });
  }, [
    customTags,
    tagBatchIndices,
    tagExclusions,
    conceptIdeas,
    shownIdeaTitles,
    fetchIdeasBatch,
  ]);

  const handleGenerateBlueprintForIdea = useCallback(
    async (idea: ConceptIdea) => {
      setChosenIdea(idea);

      // Zero re-generation: return cached blueprint & visuals immediately when revisiting a concept
      const inMemoryMatch =
        activeBlueprint.isLiveAi &&
        activeBlueprint.slug &&
        activeBlueprint.slug === idea.slug &&
        activeBlueprint.toolLevel === toolLevel &&
        activeBlueprint.goal === goal
          ? activeBlueprint
          : undefined;
      const sessionCached =
        inMemoryMatch ||
        getCachedBlueprint(sessionId, idea.slug, toolLevel, goal);
      if (sessionCached) {
        const refreshedPlan: BlueprintPlan = {
          ...sessionCached,
          sketchImage:
            idea.sketchImage ||
            getCachedConceptVisual(sessionId, idea.slug, "sketch") ||
            sessionCached.sketchImage,
          realisticImage:
            idea.realisticImage ||
            getCachedConceptVisual(sessionId, idea.slug, "realistic") ||
            sessionCached.realisticImage,
        };
        setActiveBlueprint(refreshedPlan);
        setAnalysisError(null);
        setStage(5);
        return;
      }

      setLoaderMode("blueprint");
      setStage(3);
      setAnalysisError(null);
      setBuiltConfirmed(false);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 55000);

      try {
        const images = await getPayloadImages();
        const materialHint =
          detectedItems[0]?.material ||
          verifiedItemContext?.material ||
          selectedSample.material;
        const learnedRules = getLearnedRulesForMaterial(materialHint);
        const goldenExamples = getGoldenExamplesForMaterial(materialHint);
        const response = await fetch("/api/generate-blueprint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            images,
            tools: [toolLevel],
            goal,
            language: lang,
            selectedIdea: idea,
            itemsDetected: detectedItems,
            structuralMechanics:
              verifiedItemContext?.structuralMechanics ||
              idea.structuralMechanics ||
              detectedMechanics,
            learnedRules,
            goldenExamples,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            data.error || `Blueprint generation failed (HTTP ${response.status}).`
          );
        }

        if (data.fallback) {
          const mockPlan = buildMockFallbackBlueprint(
            selectedSample,
            toolLevel,
            goal,
            lang,
            idea
          );
          if (uploadedPhotos[0]) {
            mockPlan.previewImage = uploadedPhotos[0].previewUrl;
          }
          setActiveBlueprint(mockPlan);
          setStage(5);
          return;
        }

        const aiData = data.blueprint;
        const generatedPlan: BlueprintPlan = {
          id: `bp-ai-${Date.now()}`,
          slug: aiData.slug || idea.slug,
          sketchImage:
            aiData.sketchImage ||
            idea.sketchImage ||
            getCachedConceptVisual(sessionId, idea.slug, "sketch"),
          realisticImage:
            aiData.realisticImage ||
            idea.realisticImage ||
            getCachedConceptVisual(sessionId, idea.slug, "realistic"),
          project_title: aiData.project_title,
          purposeSummary: aiData.purposeSummary || idea.purposeSummary,
          visual_archetype: aiData.visual_archetype || idea.visual_archetype,
          difficulty: aiData.difficulty,
          estimated_time_min: aiData.estimated_time_min,
          safety_status: aiData.safety_status,
          items_detected: aiData.items_detected,
          impact_metrics: {
            ...aiData.impact_metrics,
            waste_diverted_g:
              idea.estimatedWasteGrams ??
              idea.waste_diverted_g ??
              aiData.impact_metrics?.waste_diverted_g ??
              100,
            co2_prevented_g:
              idea.co2_prevented_g ??
              aiData.impact_metrics?.co2_prevented_g ??
              Math.round((idea.estimatedWasteGrams ?? idea.waste_diverted_g ?? 100) * 2.4),
          },
          tools_required: aiData.tools_required,
          steps: aiData.steps,
          finishing_tips: aiData.finishing_tips,
          best_finish_prompt: aiData.best_finish_prompt,
          materialVisualSpec:
            aiData.materialVisualSpec || idea.materialVisualSpec,
          detailedVisualSpec:
            aiData.detailedVisualSpec || idea.detailedVisualSpec,
          geometrySpec: aiData.geometrySpec,
          structuralMechanics:
            aiData.structuralMechanics ||
            verifiedItemContext?.structuralMechanics ||
            detectedMechanics,
          userUploadedImage: uploadedPhotos[0]?.base64 || undefined,
          stepImagesEnabled: Boolean(aiData.stepImagesEnabled ?? true),
          sourceMaterial:
            aiData.items_detected?.[0]?.material || selectedSample.material,
          toolLevel,
          goal,
          previewImage: uploadedPhotos[0]
            ? uploadedPhotos[0].previewUrl
            : idea.fallback_image || selectedSample.image,
          createdAt: lang === "ar" ? "الآن" : "Just now",
          isLiveAi: true,
        };

        setCachedBlueprint(sessionId, idea.slug, toolLevel, goal, generatedPlan);
        setActiveBlueprint(generatedPlan);
        setStage(5);
      } catch (err) {
        console.error("[StudioTab] generateBlueprint error:", err);
        const isTimeout = err instanceof DOMException && err.name === "AbortError";
        const msg = isTimeout
          ? t.studio.loader.timeoutError
          : err instanceof Error
            ? cleanClientErrorMessage(
                err.message,
                "Could not build technical manual. Please tap Retry."
              )
            : "Could not build technical manual. Please retry.";
        setAnalysisError(msg);
        onShowToast(msg);
      } finally {
        clearTimeout(timeoutId);
      }
    },
    [
      getPayloadImages,
      activeBlueprint,
      sessionId,
      toolLevel,
      goal,
      lang,
      selectedSample,
      uploadedPhotos,
      detectedItems,
      detectedMechanics,
      verifiedItemContext,
      onShowToast,
      t.studio.loader.timeoutError,
    ]
  );

  const handleResetWizard = () => {
    clearSessionAssets(sessionId);
    setSessionId(
      `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    );
    setStage(1);
    setUploadedPhotos([]);
    setActivePhotoIdx(0);
    setCustomTags([]);
    setDraftTags([]);
    setTagBatchIndices({});
    setTagExclusions({});
    setSizeSanityNote(null);
    setConceptIdeas([]);
    setChosenIdea(null);
    setDetectedMechanics(undefined);
    setMissingAngles([]);
    setCapturedAngleIds([]);
    setActiveAngleCapture(null);
    setAnalysisError(null);
    setBuiltConfirmed(false);
    setMascotCheckResult(null);
    setShowMascotOverlay(false);
    setMascotCheckpointDone(false);
    setVerifiedItemContext(null);
    setMascotPhotoSignature("");
  };

  // Visual progress step 1..4 mapping: stage 1->1, stage 2->2, stage 3&4->3, stage 5->4
  const progressStep =
    stage === 1 ? 1 : stage === 2 ? 2 : stage === 3 || stage === 4 ? 3 : 4;

  const activePhoto = uploadedPhotos[activePhotoIdx];
  const currentPreviewSrc = activePhoto
    ? activePhoto.previewUrl
    : selectedSample.image;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="px-5 pb-8 pt-6"
    >
      {/* Top Studio Header */}
      <motion.header
        variants={staggerItem}
        className="relative flex items-start justify-between"
      >
        <div>
          <p className="text-[13px] font-medium text-[#4A6068]">
            {t.studio.welcomeBack} {displayName}
          </p>
          <h1 className="mt-0.5 font-serif text-[26px] font-semibold leading-tight tracking-tight text-[#114B5F]">
            {t.studio.heroTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <InstallPwaButton
            lang={lang}
            onShowToast={onShowToast}
            iconOnly
            installedFallback={
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setSubTab("activity");
                  setViewingSaved(null);
                }}
                aria-label="Open Saved Library"
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_6px_20px_rgba(17,75,95,0.06)] transition-colors ${
                  subTab === "activity"
                    ? "border-[#119DA4]/40 bg-[#C9FFE2] text-[#114B5F]"
                    : "border-[#DCE6E4] bg-white text-[#114B5F]"
                }`}
              >
                <Bookmark size={17} strokeWidth={1.75} />
              </motion.button>
            }
          />

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setShowAlerts((v) => !v)}
            aria-label="Notifications"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6E4] bg-white text-[#114B5F] shadow-[0_6px_20px_rgba(17,75,95,0.06)]"
          >
            <Bell size={18} strokeWidth={1.6} />
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#49974E]" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenProfile}
            aria-label="Open Profile"
            className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#114B5F] text-xs font-bold text-[#C9FFE2] shadow-[0_6px_20px_rgba(17,75,95,0.14)]"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </motion.button>
        </div>

        <AnimatePresence>
          {showAlerts && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={SPRING_UI}
              className="absolute end-0 top-14 z-30 w-72 rounded-2xl border border-[#DCE6E4] bg-white p-3.5 shadow-[0_16px_40px_rgba(17,75,95,0.14)]"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-[#114B5F]">
                  {lang === "ar" ? "تحديثات الاستوديو" : "Studio Updates"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAlerts(false)}
                  className="text-[11px] font-semibold text-[#119DA4]"
                >
                  {t.studio.blueprint.cancel}
                </button>
              </div>
              <div className="space-y-2 text-xs">
                <div className="rounded-xl bg-[#F4F8F7] p-2.5">
                  <p className="font-semibold text-[#114B5F]">
                    {lang === "ar"
                      ? "نقطة تسليم المعادي مفتوحة اليوم"
                      : "Maadi drop-off open today"}
                  </p>
                  <p className="mt-0.5 text-[#4A6068]">
                    {lang === "ar"
                      ? "تستقبل NileWeave الدنيم النظيف حتى ٧ مساءً."
                      : "NileWeave is accepting clean denim until 7 PM."}
                  </p>
                </div>
                <div className="rounded-xl bg-[#C9FFE2]/45 p-2.5">
                  <p className="font-semibold text-[#114B5F]">
                    {lang === "ar"
                      ? "دعم الصور المتعددة جاهز"
                      : "Multi-angle vision active"}
                  </p>
                  <p className="mt-0.5 text-[#4A6068]">
                    {lang === "ar"
                      ? "ارفع عدة صور للحصول على ٣ أفكار مخصصة."
                      : "Upload multiple photos to unlock 3 tailored concepts."}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>

      {/* Pill Toggle Switcher */}
      <motion.div
        variants={staggerItem}
        className="mt-5 grid grid-cols-3 rounded-full border border-[#DCE6E4] bg-[#FFFFFF] p-1 shadow-[0_4px_16px_rgba(17,75,95,0.04)]"
      >
        {(
          [
            { key: "create", label: t.studio.tabs.create },
            { key: "gallery", label: t.studio.tabs.gallery },
            { key: "statistics", label: t.studio.tabs.statistics },
          ] as { key: StudioSubTab; label: string }[]
        ).map((tab) => {
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setSubTab(tab.key);
                setViewingSaved(null);
              }}
              className={`relative rounded-full py-2 text-xs font-semibold transition-colors ${
                active ? "text-[#114B5F]" : "text-[#4A6068]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="studio-subtab-pill"
                  transition={SPRING_UI}
                  className="absolute inset-0 rounded-full bg-[#C9FFE2]"
                />
              )}
              <span className="relative z-10 inline-flex items-center justify-center gap-1">
                {tab.key === "activity" && <Bookmark size={12} strokeWidth={2} />}
                <span>{tab.label}</span>
              </span>
            </button>
          );
        })}
      </motion.div>

      <AnimatePresence mode="wait">
        {subTab === "create" && (
          <motion.div
            key="studio-create"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
            className="mt-5"
          >
            {/* Dotted Horizontal Progress Indicator: 1 •••• 2 •••• 3 •••• 4 */}
            <div className="mb-5 rounded-2xl border border-[#DCE6E4] bg-white px-4 py-3 shadow-[0_8px_30px_rgb(17,75,95,0.05)]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A6068]">
                  {stage === 1 && t.studio.steps.step1}
                  {stage === 2 && t.studio.steps.step2}
                  {stage === 3 &&
                    (loaderMode === "ideas"
                      ? t.studio.steps.step3Concepts
                      : t.studio.steps.step3Blueprint)}
                  {stage === 4 && t.studio.steps.step4Concepts}
                  {stage === 5 && t.studio.steps.step5Blueprint}
                </span>
                {stage > 1 && (stage !== 3 || analysisError) && (
                  <button
                    type="button"
                    onClick={handleResetWizard}
                    className="text-[11px] font-semibold text-[#119DA4]"
                  >
                    {lang === "ar" ? "البدء من جديد" : "New Scan"}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between">
                {[1, 2, 3, 4].map((num, index) => {
                  const isCompleted = progressStep > num;
                  const isCurrent = progressStep === num;
                  const hasBlueprintsReady =
                    Boolean(activeBlueprint.isLiveAi) || Boolean(chosenIdea);
                  const canJump =
                    (stage !== 3 || Boolean(analysisError)) &&
                    (num === 1 ||
                      (num === 2 &&
                        (progressStep >= 2 ||
                          conceptIdeas.length > 0 ||
                          hasBlueprintsReady)) ||
                      (num === 3 && conceptIdeas.length > 0) ||
                      (num === 4 && hasBlueprintsReady));
                  return (
                    <div
                      key={num}
                      className={`flex items-center ${
                        index < 3 ? "flex-1" : ""
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!canJump}
                        onClick={() => {
                          setAnalysisError(null);
                          if (num === 1) setStage(1);
                          if (num === 2) setStage(2);
                          if (num === 3 && conceptIdeas.length > 0) setStage(4);
                          if (num === 4 && hasBlueprintsReady) setStage(5);
                        }}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all disabled:opacity-45 ${
                          isCompleted
                            ? "bg-[#49974E] text-white"
                            : isCurrent
                              ? "bg-[#119DA4] text-white ring-4 ring-[#C9FFE2]"
                              : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068]"
                        }`}
                      >
                        {isCompleted ? (
                          <Check size={14} strokeWidth={2.5} />
                        ) : (
                          num
                        )}
                      </button>

                      {index < 3 && (
                        <div className="mx-1.5 flex flex-1 items-center justify-between px-0.5">
                          {[0, 1, 2, 3, 4].map((dot) => (
                            <span
                              key={dot}
                              className={`h-1 w-1 rounded-full transition-colors ${
                                progressStep > num
                                  ? "bg-[#49974E]"
                                  : progressStep === num
                                    ? "bg-[#119DA4]/50"
                                    : "bg-[#DCE6E4]"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* STAGE 1: Multi-Photo Upload (100% Clean & Unobstructed) */}
            {stage === 1 && (
              <motion.div
                key="wizard-step-1"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                className="space-y-3.5"
              >
                <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
                  {/* 100% Clean Photo Preview Frame (Zero overlaid badges/text) */}
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7]">
                    <SmartImage
                      key={currentPreviewSrc}
                      src={currentPreviewSrc}
                      alt={
                        activePhoto
                          ? "Uploaded waste photo"
                          : lang === "ar"
                            ? selectedSample.nameAr
                            : selectedSample.name
                      }
                      priority
                    />
                  </div>

                  {/* Multi-Photo Thumbnail Strip + Add/Remove Controls */}
                  <div className="mt-3">
                    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                      {uploadedPhotos.map((photo, idx) => {
                        const isActive = idx === activePhotoIdx;
                        return (
                          <div
                            key={photo.id}
                            className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                              isActive
                                ? "border-[#119DA4]"
                                : "border-[#DCE6E4]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setActivePhotoIdx(idx)}
                              className="h-full w-full"
                            >
                              <img
                                src={photo.previewUrl}
                                alt={`Photo ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(photo.id)}
                              aria-label="Remove photo"
                              className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#114B5F]/90 text-white"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        );
                      })}

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleFilesUpload}
                        className="hidden"
                      />
                      {uploadedPhotos.length > 0 && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => fileInputRef.current?.click()}
                          className="flex h-14 shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-[#119DA4]/60 bg-[#F4F8F7] px-3 text-xs font-bold text-[#119DA4] transition-colors hover:bg-[#C9FFE2]/45"
                        >
                          <Plus size={14} />
                          <span>{t.studio.step1.addPhoto}</span>
                        </motion.button>
                      )}
                    </div>

                    {/* Clean side-by-side Use Camera + Upload Photo controls */}
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setShowCameraModal(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#114B5F] px-3 py-2.5 text-xs font-bold text-[#C9FFE2] shadow-[0_6px_16px_rgba(17,75,95,0.16)]"
                      >
                        <Camera size={14} className="shrink-0" />
                        <span className="whitespace-nowrap">
                          {t.studio.step1.useCamera}
                        </span>
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-2.5 text-xs font-bold text-[#114B5F] transition-colors hover:border-[#119DA4]/50 hover:bg-[#C9FFE2]/35"
                      >
                        <Upload size={14} className="shrink-0 text-[#119DA4]" />
                        <span className="whitespace-nowrap">
                          {t.studio.step1.uploadHint}
                        </span>
                      </motion.button>
                    </div>
                  </div>

                  {/* Slim single-line calibration tip below image */}
                  <div className="mt-2.5 flex items-center gap-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-1.5 text-[11px] font-medium text-[#4A6068]">
                    <Camera size={13} className="shrink-0 text-[#49974E]" />
                    <span className="truncate">{t.studio.step1.scaleNote}</span>
                  </div>

                  {/* Instant Test Samples */}
                  <div className="mt-4 border-t border-[#DCE6E4] pt-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                        {t.studio.step1.samplesTitle}
                      </span>
                      <span className="text-[11px] font-medium text-[#119DA4]">
                        {uploadedPhotos.length > 0
                          ? `${uploadedPhotos.length} ${t.studio.step1.photosSelected}`
                          : selectedSample.material}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {SAMPLE_MATERIALS.map((item) => {
                        const isSelected =
                          selectedSample.id === item.id &&
                          uploadedPhotos.length === 0;
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => {
                              invalidateCurrentBatchCache();
                              setSelectedSample(item);
                              setUploadedPhotos([]);
                              setActivePhotoIdx(0);
                            }}
                            className={`overflow-hidden rounded-2xl border p-1.5 text-center transition-all ${
                              isSelected
                                ? "border-[#119DA4] bg-[#C9FFE2]/45 ring-1 ring-[#119DA4]"
                                : "border-[#DCE6E4] bg-[#F4F8F7]/60 hover:border-[#119DA4]/50"
                            }`}
                          >
                            <div className="aspect-square w-full overflow-hidden rounded-xl bg-white">
                              <SmartImage
                                key={item.image}
                                src={item.image}
                                alt={item.name}
                                priority
                              />
                            </div>
                            <p className="mt-1.5 text-[11px] font-bold leading-tight text-[#114B5F]">
                              {lang === "ar" ? item.nameAr : item.name}
                            </p>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_UI}
                  onClick={handleContinueFromStep1}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#49974E] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(73,151,78,0.28)]"
                >
                  <span>{t.studio.step1.continueBtn}</span>
                  <ForwardArrow size={17} />
                </motion.button>
              </motion.div>
            )}

            {/* STAGE 2: Tools & Build Goal (with Auto) */}
            {stage === 2 && (
              <motion.div
                key="wizard-step-2"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                className="space-y-4"
              >
                <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
                  {/* Selected Photos Strip */}
                  <div className="mb-5 flex items-center gap-3 rounded-2xl bg-[#F4F8F7] p-2.5">
                    <img
                      src={currentPreviewSrc}
                      alt="Selected material"
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#114B5F]">
                        {uploadedPhotos.length > 0
                          ? `${uploadedPhotos.length} ${t.studio.step1.photosSelected}`
                          : lang === "ar"
                            ? selectedSample.nameAr
                            : selectedSample.name}
                      </p>
                      <p className="text-[11px] text-[#4A6068]">
                        {selectedSample.material}
                      </p>
                    </div>
                  </div>

                  {/* Tool Selector */}
                  <div>
                    <div className="mb-2.5 flex items-center gap-2">
                      <Wrench size={15} className="text-[#119DA4]" />
                      <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#114B5F]">
                        {t.studio.step2.toolsTitle}
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {TOOL_OPTIONS.map((option) => {
                        const active = toolLevel === option;
                        const label =
                          lang === "ar"
                            ? option === "Scissors Only"
                              ? "مقص فقط"
                              : option === "Scissors + Glue"
                                ? "مقص + غراء"
                                : "أدوات متقدمة"
                            : option;
                        return (
                          <motion.button
                            key={option}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => setToolLevel(option)}
                            className={`rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                              active
                                ? "bg-[#C9FFE2] text-[#114B5F] ring-1 ring-[#119DA4]"
                                : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068] hover:border-[#119DA4]/40"
                            }`}
                          >
                            {label}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Build Goal Selector (includes Auto) */}
                  <div className="mt-6">
                    <div className="mb-2.5 flex items-center gap-2">
                      <Palette size={15} className="text-[#119DA4]" />
                      <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#114B5F]">
                        {t.studio.step2.goalTitle}
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {GOAL_OPTIONS.map((option) => {
                        const active = goal === option;
                        const label =
                          lang === "ar"
                            ? option === "Auto"
                              ? "تلقائي (الأذكى)"
                              : option === "Home Organizer"
                                ? "منظم منزلي"
                                : option === "Quick Fix"
                                  ? "حل سريع"
                                  : "ديكور"
                            : option;
                        return (
                          <motion.button
                            key={option}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => setGoal(option)}
                            className={`rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                              active
                                ? "bg-[#C9FFE2] text-[#114B5F] ring-1 ring-[#119DA4]"
                                : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068] hover:border-[#119DA4]/40"
                            }`}
                          >
                            {label}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                  {/* Custom Focus / Tag Steering inside Step 2 */}
                  <div className="mt-6 border-t border-[#DCE6E4] pt-5">
                    <CustomFocusPanel
                      activeTags={draftTags}
                      onChangeTags={setDraftTags}
                      sizeSanityNote={sizeSanityNote}
                      layoutIdPrefix="step2-focus"
                      t={t}
                      lang={lang}
                    />
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setStage(1)}
                    className="flex items-center justify-center gap-1 rounded-full border border-[#DCE6E4] bg-white px-5 py-3.5 text-sm font-semibold text-[#114B5F]"
                  >
                    <BackArrow size={16} />
                    <span>{t.studio.step2.backBtn}</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_UI}
                    onClick={handleExploreIdeas}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#49974E] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(73,151,78,0.28)]"
                  >
                    <Cpu size={17} />
                    <span>{t.studio.step2.exploreIdeasBtn}</span>
                    <ForwardArrow size={16} />
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* STAGE 3: Minimalist Loading / Retry */}
            {stage === 3 && (
              <motion.div
                key="wizard-step-3"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
              >
                {analysisError ? (
                  <div className="rounded-3xl border border-[#DCE6E4] bg-white p-6 text-center shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
                    <div className="mx-auto flex justify-center">
                      <MascotAvatar pose="sad" size={100} float={false} />
                    </div>
                    <h3 className="mt-2 font-serif text-xl font-semibold text-[#114B5F]">
                      {lang === "ar"
                        ? "تعذر إكمال التحليل"
                        : "Vision Analysis Interrupted"}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                      {analysisError}
                    </p>
                    <div className="mt-5 flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAnalysisError(null);
                          setStage(1);
                        }}
                        className="flex-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] py-3 text-xs font-bold text-[#114B5F]"
                      >
                        {t.studio.step2.backBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          loaderMode === "blueprint" && chosenIdea
                            ? handleGenerateBlueprintForIdea(chosenIdea)
                            : handleExploreIdeas()
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#119DA4] py-3 text-xs font-bold text-white"
                      >
                        <RefreshCw size={13} />
                        <span>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <AiBlueprintLoader mode={loaderMode} t={t} />
                )}
              </motion.div>
            )}

            {/* STAGE 4: 3 Realistic Concept Cards */}
            {stage === 4 && (
              <ConceptCardsDeck
                key={`concepts-batch-${sessionId}-${getNormalizedTagsCacheKey(customTags)}-${conceptsBatchKey}`}
                sessionId={sessionId}
                ideas={conceptIdeas}
                itemsDetected={detectedItems}
                userUploadedImage={uploadedPhotos[0]?.base64 || undefined}
                structuralMechanics={
                  verifiedItemContext?.structuralMechanics || detectedMechanics
                }
                missingAngles={missingAngles}
                capturedAngleIds={capturedAngleIds}
                onCaptureAngle={(angle) => {
                  setActiveAngleCapture(angle);
                  setShowCameraModal(true);
                }}
                onUploadAngleFile={handleUploadAngleFile}
                onReanalyzeWithAngles={() => {
                  setMissingAngles([]);
                  setCapturedAngleIds([]);
                  void fetchIdeasBatch([], { forceRefresh: true });
                }}
                onDismissMissingAngles={() => setMissingAngles([])}
                safetyBadge={safetyBadge}
                customTags={customTags}
                draftTags={draftTags}
                sizeSanityNote={sizeSanityNote}
                onChangeDraftTags={setDraftTags}
                onApplyFocusTags={handleApplyFocusTags}
                onBackToAuto={handleBackToAutoIdeas}
                onSelectIdea={handleGenerateBlueprintForIdea}
                onSketchGenerated={(slug, dataUrl) => {
                  setCachedConceptVisual(sessionId, slug, "sketch", dataUrl);
                  setConceptIdeas((prev) =>
                    prev.map((item) =>
                      item.slug?.toLowerCase() === slug.toLowerCase()
                        ? { ...item, sketchImage: dataUrl }
                        : item
                    )
                  );
                }}
                onRefreshIdeas={handleShowDifferentIdeas}
                onBack={() => setStage(2)}
                t={t}
                lang={lang}
              />
            )}

            {/* STAGE 5: Technical Blueprint Carousel + Best-Looking Finish */}
            {stage === 5 && (
              <BlueprintCarousel
                key={activeBlueprint.id}
                sessionId={sessionId}
                blueprint={activeBlueprint}
                userUploadedImage={
                  uploadedPhotos[0]?.base64 || activeBlueprint.userUploadedImage
                }
                builtConfirmed={builtConfirmed}
                rewards={rewards}
                onVerifyBuildSuccess={onVerifyBuildSuccess}
                onOpenPrizes={onOpenPrizes}
                onBlueprintUpdated={(updated) => {
                  setActiveBlueprint(updated);
                  setCachedBlueprint(
                    sessionId,
                    updated.slug,
                    updated.toolLevel,
                    updated.goal,
                    updated
                  );
                }}
                onBuiltThis={(enriched) => {
                  const planToSave = enriched || activeBlueprint;
                  setActiveBlueprint(planToSave);
                  setCachedBlueprint(
                    sessionId,
                    planToSave.slug,
                    planToSave.toolLevel,
                    planToSave.goal,
                    planToSave
                  );
                  setBuiltConfirmed(true);
                  onSaveBlueprint(planToSave);
                  onShowToast(
                    lang === "ar"
                      ? "تم حفظ المخطط بجميع الصور في مكتبتك"
                      : "Saved with all images to your library!"
                  );
                }}
                onSubmitFeedback={(rating, note, tags) => {
                  onSubmitFeedback(
                    activeBlueprint.project_title,
                    rating,
                    note,
                    tags
                  );
                }}
                onReset={handleResetWizard}
                t={t}
                lang={lang}
              />
            )}
          </motion.div>
        )}

        {/* GALLERY VIEW (Pinterest-style Masonry Community Feed) */}
        {subTab === "gallery" && (
          <motion.div
            key="studio-gallery"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
            className="mt-5"
          >
            <GalleryTab
              displayName={displayName}
              onShowToast={onShowToast}
              lang={lang}
            />
          </motion.div>
        )}

        {/* ACTIVITY VIEW (Saved Library — opened strictly via top-right Bookmark icon) */}
        {subTab === "activity" && (
          <motion.div
            key="studio-activity"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
            className="mt-5 space-y-4"
          >
            {viewingSaved ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setViewingSaved(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6E4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#114B5F]"
                >
                  <BackArrow size={14} />
                  <span>{t.studio.activity.backToActivity}</span>
                </button>
                <BlueprintCarousel
                  key={viewingSaved.id}
                  blueprint={viewingSaved}
                  builtConfirmed
                  rewards={rewards}
                  onVerifyBuildSuccess={onVerifyBuildSuccess}
                  onOpenPrizes={onOpenPrizes}
                  onBuiltThis={() =>
                    onShowToast(t.studio.blueprint.verifiedInActivity)
                  }
                  onSubmitFeedback={(rating, note, tags) =>
                    onSubmitFeedback(
                      viewingSaved.project_title,
                      rating,
                      note,
                      tags
                    )
                  }
                  onReset={() => {
                    setViewingSaved(null);
                    setSubTab("create");
                    handleResetWizard();
                  }}
                  t={t}
                  lang={lang}
                  isSavedView
                />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                    {t.studio.activity.heading} ({savedBlueprints.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab("create");
                      handleResetWizard();
                    }}
                    className="text-xs font-semibold text-[#119DA4]"
                  >
                    {t.studio.activity.newBlueprint}
                  </button>
                </div>

                <div className="space-y-3">
                  {savedBlueprints.map((bp) => (
                    <motion.button
                      key={bp.id}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setViewingSaved(bp)}
                      className="flex w-full items-center gap-3.5 rounded-2xl border border-[#DCE6E4] bg-white p-3 text-start shadow-[0_8px_30px_rgb(17,75,95,0.06)] transition-colors hover:border-[#119DA4]/50"
                    >
                      <SmartImage
                        key={bp.previewImage}
                        src={bp.previewImage}
                        alt={bp.project_title}
                        containerClassName="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F4F8F7]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-[#C9FFE2] px-2 py-0.5 text-[10px] font-bold text-[#114B5F]">
                            {bp.goal}
                          </span>
                          <span className="text-[10px] font-medium text-[#4A6068]">
                            • {bp.createdAt}
                          </span>
                        </div>
                        <h3 className="mt-1 truncate text-sm font-bold text-[#114B5F]">
                          {bp.project_title}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-[#4A6068]">
                          {bp.impact_metrics.waste_diverted_g}g •{" "}
                          {(bp.impact_metrics.co2_prevented_g / 1000).toFixed(2)}
                          kg CO₂ • {bp.estimated_time_min} min
                        </p>
                      </div>
                      <ChevronRight
                        size={18}
                        className="shrink-0 text-[#4A6068] rtl:rotate-180"
                      />
                    </motion.button>
                  ))}
                </div>
              </>
            )}
          </motion.div>
        )}

        {/* STATISTICS VIEW */}
        {subTab === "statistics" && (
          <motion.div
            key="studio-statistics"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
            className="mt-5 space-y-4"
          >
            <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                    {t.studio.stats.weeklyMass}
                  </p>
                  <p className="mt-0.5 font-serif text-2xl font-semibold text-[#114B5F]">
                    2.48 kg
                  </p>
                </div>
                <span className="rounded-full bg-[#C9FFE2] px-3 py-1 text-xs font-bold text-[#49974E]">
                  +18%
                </span>
              </div>

              <div className="mt-6 grid grid-cols-7 items-end gap-2 pt-2">
                {[
                  { day: "Sat", pct: 40 },
                  { day: "Sun", pct: 68 },
                  { day: "Mon", pct: 52 },
                  { day: "Tue", pct: 86 },
                  { day: "Wed", pct: 64 },
                  { day: "Thu", pct: 95 },
                  { day: "Fri", pct: 74 },
                ].map((bar, i) => (
                  <div
                    key={bar.day}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <div className="flex h-28 w-full items-end rounded-full bg-[#F4F8F7] p-1">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${bar.pct}%` }}
                        transition={{
                          duration: 0.65,
                          delay: i * 0.05,
                          ease: EASE_EDITORIAL,
                        }}
                        className={`w-full rounded-full ${
                          i === 5 ? "bg-[#49974E]" : "bg-[#119DA4]"
                        }`}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-[#4A6068]">
                      {bar.day}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                {t.studio.stats.materialMix}
              </h3>
              <div className="mt-4 space-y-3">
                {[
                  { label: "PET #1 Plastics", pct: 46, color: "bg-[#119DA4]" },
                  {
                    label: "Corrugated Kraft",
                    pct: 32,
                    color: "bg-[#49974E]",
                  },
                  {
                    label: "Soda-Lime Glass",
                    pct: 22,
                    color: "bg-[#114B5F]",
                  },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="mb-1 flex justify-between text-xs font-semibold text-[#114B5F]">
                      <span>{m.label}</span>
                      <span>{m.pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4F8F7]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${m.pct}%` }}
                        transition={{ duration: 0.7, ease: EASE_EDITORIAL }}
                        className={`h-full rounded-full ${m.color}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <EcoBotCompanion
        visible={stage === 2 && showMascotOverlay && !showCameraModal}
        isLoading={isMascotChecking}
        checkResult={mascotCheckResult}
        checkpointComplete={mascotCheckpointDone}
        onComplete={handleMascotComplete}
        onReopen={() => {
          setMascotCheckpointDone(false);
          setShowMascotOverlay(true);
        }}
        lang={lang}
      />

      <CameraCaptureModal
        open={showCameraModal}
        title={
          activeAngleCapture
            ? lang === "ar"
              ? `التقط: ${activeAngleCapture.label}`
              : `Capture: ${activeAngleCapture.label}`
            : lang === "ar"
              ? "التقط صورة المواد"
              : "Capture Your Item"
        }
        framingHint={
          activeAngleCapture
            ? activeAngleCapture.promptHint
            : lang === "ar"
              ? "ضع العنصر بجانب عملة أو بطاقة في المنتصف"
              : "Center your item (coin/card optional for cm scale)"
        }
        onCapture={handleCameraCapture}
        onFallbackUpload={() => fileInputRef.current?.click()}
        onClose={() => {
          setShowCameraModal(false);
          setActiveAngleCapture(null);
        }}
        lang={lang}
      />
    </motion.div>
  );
}
