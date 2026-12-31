import type { BlueprintPlan } from "@/types/studio";

export const SAVED_BLUEPRINTS_STORAGE_KEY = "circular_saved_blueprints_v2";
const LEGACY_SAVED_KEY = "circular_saved_blueprints_v1";
export const HIGH_RATED_CACHE_KEY = "circular_high_rated_cache_v1";
export const FEEDBACK_LOG_KEY = "circular_feedback_log_v1";

/**
 * Deterministic 32-bit FNV-1a hex hash so each step prompt gets a strictly
 * unique cache key (`${slug}__step-${num}__${hash}`) and never collides with Step N-1.
 */
export function hashStepPrompt(prompt: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < prompt.length; i++) {
    h ^= prompt.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function buildStepCacheKey(
  conceptSlug: string | undefined,
  stepNumber: number,
  stepPrompt: string
): string {
  const cleanSlug = (conceptSlug || "blueprint").trim().toLowerCase() || "blueprint";
  return `${cleanSlug}__step-${stepNumber}__${hashStepPrompt(stepPrompt || String(stepNumber))}`;
}

export interface HighRatedAssetEntry {
  slug: string;
  rating: number;
  sketchImage?: string;
  realisticImage?: string;
  stepImages?: Record<string, string>;
  updatedAt: string;
}

export interface LocalFeedbackEntry {
  slug?: string;
  projectTitle: string;
  rating: number;
  note: string;
  tags?: string[];
  createdAt: string;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedBlueprints(): BlueprintPlan[] {
  const v2 = safeReadJson<BlueprintPlan[]>(SAVED_BLUEPRINTS_STORAGE_KEY, []);
  if (Array.isArray(v2) && v2.length > 0) return v2;
  const legacy = safeReadJson<BlueprintPlan[]>(LEGACY_SAVED_KEY, []);
  return Array.isArray(legacy) ? legacy : [];
}

/**
 * Persists the complete blueprint (slug, title, purposeSummary, materials,
 * sketchImage, realisticImage, all generated step images, steps text, measurements)
 * inside localStorage so reopening any saved card requires ZERO API calls.
 */
export function saveBlueprintLocally(plan: BlueprintPlan): { ok: boolean; savedList: BlueprintPlan[] } {
  const stamped: BlueprintPlan = {
    ...plan,
    savedAt: new Date().toISOString(),
  };
  const existing = loadSavedBlueprints().filter((b) => b.id !== stamped.id);
  const next = [stamped, ...existing].slice(0, 20);

  if (safeWriteJson(SAVED_BLUEPRINTS_STORAGE_KEY, next)) {
    return { ok: true, savedList: next };
  }

  const compactList = next.slice(0, 8);
  if (safeWriteJson(SAVED_BLUEPRINTS_STORAGE_KEY, compactList)) {
    return { ok: true, savedList: compactList };
  }

  const trimmed = next.slice(0, 12).map((bp, idx) => {
    if (idx === 0) return bp;
    return {
      ...bp,
      sketchImage: bp.sketchImage?.startsWith("data:") ? undefined : bp.sketchImage,
      realisticImage: bp.realisticImage?.startsWith("data:") ? undefined : bp.realisticImage,
      steps: bp.steps.map((s) => ({
        ...s,
        step_image_url: s.step_image_url?.startsWith("data:") ? undefined : s.step_image_url,
      })),
    };
  });
  return {
    ok: safeWriteJson(SAVED_BLUEPRINTS_STORAGE_KEY, trimmed),
    savedList: next,
  };
}

export function deleteSavedBlueprint(id: string): BlueprintPlan[] {
  const next = loadSavedBlueprints().filter((b) => b.id !== id);
  safeWriteJson(SAVED_BLUEPRINTS_STORAGE_KEY, next);
  return next;
}

export function updateSavedBlueprintRating(id: string, rating: number): BlueprintPlan[] {
  const next = loadSavedBlueprints().map((b) =>
    b.id === id ? { ...b, userRating: rating } : b
  );
  safeWriteJson(SAVED_BLUEPRINTS_STORAGE_KEY, next);
  return next;
}

export function loadHighRatedCache(): Record<string, HighRatedAssetEntry> {
  const parsed = safeReadJson<Record<string, HighRatedAssetEntry>>(HIGH_RATED_CACHE_KEY, {});
  return parsed && typeof parsed === "object" ? parsed : {};
}

export function getHighRatedAssets(slug?: string): HighRatedAssetEntry | null {
  const clean = slug?.trim().toLowerCase();
  if (!clean) return null;
  const cache = loadHighRatedCache();
  return cache[clean] ?? null;
}

/**
 * Auto-caches verified artwork when a user rates a project 4★ or 5★,
 * keyed strictly by unique step cache keys (`${slug}__step-${num}__${hash}`).
 */
export function cacheHighRatedProjectAssets(params: {
  slug?: string;
  rating: number;
  sketchImage?: string;
  realisticImage?: string;
  stepImages?: Record<string, string>;
}): boolean {
  const cleanSlug = params.slug?.trim().toLowerCase();
  if (!cleanSlug || params.rating < 4) return false;

  const cache = loadHighRatedCache();
  const prev = cache[cleanSlug];
  const mergedSteps: Record<string, string> = {
    ...(prev?.stepImages ?? {}),
    ...(params.stepImages ?? {}),
  };

  const entry: HighRatedAssetEntry = {
    slug: cleanSlug,
    rating: Math.max(prev?.rating ?? 0, params.rating),
    sketchImage: params.sketchImage || prev?.sketchImage,
    realisticImage: params.realisticImage || prev?.realisticImage,
    stepImages: Object.keys(mergedSteps).length > 0 ? mergedSteps : undefined,
    updatedAt: new Date().toISOString(),
  };

  const nextCache: Record<string, HighRatedAssetEntry> = {
    ...cache,
    [cleanSlug]: entry,
  };

  if (safeWriteJson(HIGH_RATED_CACHE_KEY, nextCache)) {
    return true;
  }

  const sorted = Object.values(nextCache).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  const pruned = Object.fromEntries(sorted.slice(0, 6).map((e) => [e.slug, e]));
  if (safeWriteJson(HIGH_RATED_CACHE_KEY, pruned)) {
    return true;
  }

  const lite: Record<string, HighRatedAssetEntry> = {
    [cleanSlug]: {
      slug: cleanSlug,
      rating: entry.rating,
      sketchImage: entry.sketchImage,
      realisticImage: entry.realisticImage,
      updatedAt: entry.updatedAt,
    },
  };
  return safeWriteJson(HIGH_RATED_CACHE_KEY, lite);
}

export function appendLocalFeedbackLog(entry: Omit<LocalFeedbackEntry, "createdAt">): void {
  const list = safeReadJson<LocalFeedbackEntry[]>(FEEDBACK_LOG_KEY, []);
  const next: LocalFeedbackEntry[] = [
    { ...entry, createdAt: new Date().toISOString() },
    ...(Array.isArray(list) ? list : []),
  ].slice(0, 50);
  safeWriteJson(FEEDBACK_LOG_KEY, next);
}
