import type { BlueprintPlan, ConceptIdea, DetectedWasteItem } from "@/types/studio";

export interface CachedConceptsBatchPayload {
  ideas: ConceptIdea[];
  itemsDetected: DetectedWasteItem[];
  safetyBadge: string;
  activeTags: string[];
  batchIndex: number;
  materialVisualSpec?: string;
  sizeSanityNote?: string | null;
}

const SESSION_CACHE_PREFIX = "circular_studio_session_v1:";

const memoryVisualCache = new Map<string, string>();
const memoryStepCache = new Map<string, string>();
const memoryStepOwner = new Map<string, string>();
const memoryBlueprintCache = new Map<string, BlueprintPlan>();
const memoryConceptsCache = new Map<string, CachedConceptsBatchPayload>();

function safeSessionGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, val: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_CACHE_PREFIX + key, val);
  } catch {
    // Session storage quota is ~5MB; memory map still retains all assets seamlessly.
  }
}

function safeSessionRemove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_CACHE_PREFIX + key);
  } catch {
    // Ignore storage removal errors
  }
}

function visualKey(
  sessionId: string,
  slug: string,
  mode: "sketch" | "realistic"
): string {
  return `vis::${sessionId}::${slug.trim().toLowerCase()}::${mode}`;
}

function stepKey(_sessionId: string, slug: string, stepNumber: number): string {
  const cleanSlug = slug.trim().toLowerCase() || "blueprint";
  return `blueprint:${cleanSlug}:step:${stepNumber}`;
}

function blueprintKey(
  sessionId: string,
  slug: string,
  toolLevel: string,
  goal: string
): string {
  return `bp::${sessionId}::${slug.trim().toLowerCase()}::${toolLevel}::${goal}`;
}

export function getCachedConceptVisual(
  sessionId: string,
  slug: string | undefined,
  mode: "sketch" | "realistic"
): string | undefined {
  if (!sessionId || !slug) return undefined;
  const k = visualKey(sessionId, slug, mode);
  const mem = memoryVisualCache.get(k);
  if (mem) return mem;
  const stored = safeSessionGet(k);
  if (stored) {
    memoryVisualCache.set(k, stored);
    return stored;
  }
  return undefined;
}

export function setCachedConceptVisual(
  sessionId: string,
  slug: string | undefined,
  mode: "sketch" | "realistic",
  url: string
): void {
  if (!sessionId || !slug || !url) return;
  const k = visualKey(sessionId, slug, mode);
  memoryVisualCache.set(k, url);
  safeSessionSet(k, url);
}

export function getCachedStepImage(
  sessionId: string,
  slug: string | undefined,
  stepNumber: number,
  options?: { conceptPreviewUrl?: string; isIntermediate?: boolean }
): string | undefined {
  if (!slug) return undefined;
  const k = stepKey(sessionId, slug, stepNumber);
  const owner = memoryStepOwner.get(k);
  if (sessionId && owner && owner !== sessionId) return undefined;
  const raw = memoryStepCache.get(k) || safeSessionGet(k) || undefined;
  if (!raw) return undefined;
  // Ignore any stale cached entry where an intermediate step accidentally equals conceptPreviewUrl
  if (
    options?.isIntermediate &&
    options.conceptPreviewUrl &&
    raw === options.conceptPreviewUrl
  ) {
    memoryStepCache.delete(k);
    safeSessionRemove(k);
    return undefined;
  }
  memoryStepCache.set(k, raw);
  return raw;
}

export function setCachedStepImage(
  sessionId: string,
  slug: string | undefined,
  stepNumber: number,
  url: string,
  options?: { conceptPreviewUrl?: string; isIntermediate?: boolean }
): void {
  if (!slug || !url) return;
  if (
    options?.isIntermediate &&
    options.conceptPreviewUrl &&
    url === options.conceptPreviewUrl
  ) {
    return;
  }
  const k = stepKey(sessionId, slug, stepNumber);
  memoryStepCache.set(k, url);
  if (sessionId) memoryStepOwner.set(k, sessionId);
  safeSessionSet(k, url);
}

export function clearCachedStepImage(
  sessionId: string,
  slug: string | undefined,
  stepNumber: number
): void {
  if (!slug) return;
  const k = stepKey(sessionId, slug, stepNumber);
  memoryStepCache.delete(k);
  memoryStepOwner.delete(k);
  safeSessionRemove(k);
}

export function getCachedBlueprint(
  sessionId: string,
  slug: string | undefined,
  toolLevel: string,
  goal: string
): BlueprintPlan | undefined {
  if (!sessionId || !slug) return undefined;
  const k = blueprintKey(sessionId, slug, toolLevel, goal);
  const mem = memoryBlueprintCache.get(k);
  if (mem) return mem;
  const raw = safeSessionGet(k);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as BlueprintPlan;
    memoryBlueprintCache.set(k, parsed);
    return parsed;
  } catch {
    return undefined;
  }
}

export function setCachedBlueprint(
  sessionId: string,
  slug: string | undefined,
  toolLevel: string,
  goal: string,
  plan: BlueprintPlan
): void {
  if (!sessionId || !slug) return;
  const k = blueprintKey(sessionId, slug, toolLevel, goal);
  memoryBlueprintCache.set(k, plan);
  // Persist lightweight metadata + URLs safely without exploding sessionStorage quota
  try {
    safeSessionSet(k, JSON.stringify(plan));
  } catch {
    // Already caught inside safeSessionSet
  }
}

function conceptsKey(
  sessionId: string,
  normalizedTagsKey: string,
  batchIndex: number
): string {
  return `ideas::${sessionId}::${normalizedTagsKey || "auto"}::${batchIndex}`;
}

export function getCachedConceptsBatch(
  sessionId: string,
  normalizedTagsKey: string,
  batchIndex: number
): CachedConceptsBatchPayload | undefined {
  if (!sessionId) return undefined;
  const k = conceptsKey(sessionId, normalizedTagsKey, batchIndex);
  const mem = memoryConceptsCache.get(k);
  if (mem) return mem;
  const raw = safeSessionGet(k);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as CachedConceptsBatchPayload;
    memoryConceptsCache.set(k, parsed);
    return parsed;
  } catch {
    return undefined;
  }
}

export function setCachedConceptsBatch(
  sessionId: string,
  normalizedTagsKey: string,
  batchIndex: number,
  payload: CachedConceptsBatchPayload
): void {
  if (!sessionId) return;
  const k = conceptsKey(sessionId, normalizedTagsKey, batchIndex);
  memoryConceptsCache.set(k, payload);
  try {
    safeSessionSet(k, JSON.stringify(payload));
  } catch {
    // Already caught inside safeSessionSet
  }
}

export function clearSessionAssets(sessionId: string): void {
  if (!sessionId) return;
  for (const key of Array.from(memoryVisualCache.keys())) {
    if (key.includes(`::${sessionId}::`)) memoryVisualCache.delete(key);
  }
  for (const [key, owner] of Array.from(memoryStepOwner.entries())) {
    if (owner === sessionId) {
      memoryStepCache.delete(key);
      memoryStepOwner.delete(key);
      safeSessionRemove(key);
    }
  }
  for (const key of Array.from(memoryBlueprintCache.keys())) {
    if (key.includes(`::${sessionId}::`)) memoryBlueprintCache.delete(key);
  }
  for (const key of Array.from(memoryConceptsCache.keys())) {
    if (key.includes(`::${sessionId}::`)) memoryConceptsCache.delete(key);
  }
  if (typeof window !== "undefined") {
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith(SESSION_CACHE_PREFIX) && key.includes(`::${sessionId}::`)) {
          window.sessionStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore sessionStorage iteration errors
    }
  }
}
