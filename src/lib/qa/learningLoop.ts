/**
 * Lightweight Self-Improving Quality Loop (client-persisted localStorage layer).
 *
 * Stores compact structured lessons whenever a user rates a blueprint low (1-2★)
 * or regenerates a step with feedback, and flags 5★ / AI-verified builds as
 * golden example references. Behind this clean service interface so it can be
 * swapped directly for Supabase DB persistence later with zero UI refactor.
 */

export const LEARNING_LOOP_STORAGE_KEY = "scrapie_learning_loop_v1";
const MAX_LESSONS = 60;
const MAX_GOLDEN_BUILDS = 40;

export interface LearnedLesson {
  id: string;
  material: string;
  issue: string;
  rule: string;
  timestamp: number;
}

export interface GoldenBuildEntry {
  id: string;
  slug: string;
  title: string;
  material: string;
  source: "5_star" | "verified_build";
  timestamp: number;
}

export interface LearningLoopState {
  lessons: LearnedLesson[];
  goldenBuilds: GoldenBuildEntry[];
}

function defaultState(): LearningLoopState {
  return { lessons: [], goldenBuilds: [] };
}

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function normalizeToken(value?: string): string {
  return (value || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function materialsMatch(stored: string, query: string): boolean {
  const a = normalizeToken(stored);
  const b = normalizeToken(query);
  if (!a || !b) return false;
  if (a === "general" || b === "general") return true;
  if (a.includes(b) || b.includes(a)) return true;

  const families: RegExp[] = [
    /\b(cardboard|kraft|corrugat|carton|box|كرتون|كرافت)\b/,
    /\b(pet|plastic bottle|water bottle|ribbed bottle|بلاستيك|زجاجة)\b/,
    /\b(glass|bottle|jar|زجاج|برطمان)\b/,
    /\b(food tray|tray|takeout|طبق|صينية)\b/,
    /\b(tin|can|metal|aluminum|علبة)\b/,
    /\b(cloth|fabric|denim|cotton|linen|قماش)\b/,
    /\b(shoe|clog|crocs|eva|foam|footwear|حذاء|كروكس)\b/,
  ];
  return families.some((re) => re.test(a) && re.test(b));
}

function sanitizeText(raw: string, maxLen: number): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

export function loadLearningLoopState(): LearningLoopState {
  if (!canUseStorage()) return defaultState();
  try {
    const raw = window.localStorage.getItem(LEARNING_LOOP_STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<LearningLoopState>;
    const lessons = Array.isArray(parsed.lessons)
      ? parsed.lessons.filter(
          (l): l is LearnedLesson =>
            Boolean(l && typeof l.rule === "string" && l.rule.trim())
        )
      : [];
    const goldenBuilds = Array.isArray(parsed.goldenBuilds)
      ? parsed.goldenBuilds.filter(
          (g): g is GoldenBuildEntry =>
            Boolean(g && typeof g.title === "string" && g.title.trim())
        )
      : [];
    return { lessons, goldenBuilds };
  } catch {
    return defaultState();
  }
}

function persistLearningLoopState(state: LearningLoopState): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(LEARNING_LOOP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore localStorage quota issues cleanly
  }
}

export function deriveRuleFromFeedback(params: {
  material: string;
  issue: string;
  note?: string;
  tags?: string[];
}): string {
  const combined = `${params.issue} ${(params.tags || []).join(" ")} ${params.note || ""}`.toLowerCase();
  const mat = sanitizeText(params.material || "this material", 40);

  if (/\b(jar|wide[\s-]*mouth|morph|shape|silhouette|wrong shape|شكل)\b/.test(combined)) {
    return `Strictly preserve the exact original silhouette of ${mat}; NEVER morph a narrow-neck bottle into a wide-mouth jar or invent unprovided shapes.`;
  }
  if (/\b(dimension|measure|size|cm|scale|height|مقاس|قياس)\b/.test(combined)) {
    return `Provide exact realistic per-piece cm dimensions matching ${mat} (ensure paired pieces share equal sizes).`;
  }
  if (/\b(tab|slot|notch|joint|mismatch|align|فتحة|تعشيق)\b/.test(combined)) {
    return `Keep every interlocking tab, slot, and notch shape identical across cut, assembly, and final preview steps for ${mat}.`;
  }
  if (/\b(extra|missing|unlisted|need|part|قطعة|ناقص)\b/.test(combined)) {
    return `Explicitly list every non-input item shown in the preview inside + Needs and avoid skipping any step detail for ${mat}.`;
  }
  if (/\b(text|label|number|arrow|blur|ugly|quality|وضوح)\b/.test(combined)) {
    return `Render crisp zero-text editorial line-art for ${mat} with clean proportions and no stray blocks or clutter.`;
  }

  const cleanIssue = sanitizeText(params.note || params.issue || "quality issue", 110);
  return `Avoid repeating this issue for ${mat}: ${cleanIssue}.`;
}

export function recordLearnedLesson(params: {
  material: string;
  issue: string;
  rule?: string;
  note?: string;
  tags?: string[];
}): LearnedLesson | null {
  const material = sanitizeText(params.material || "general", 50);
  const issue = sanitizeText(params.issue || "User reported issue", 120);
  const rule = sanitizeText(
    params.rule ||
      deriveRuleFromFeedback({
        material,
        issue,
        note: params.note,
        tags: params.tags,
      }),
    180
  );
  if (!rule) return null;

  const state = loadLearningLoopState();
  const normalizedRule = normalizeToken(rule);
  const deduped = state.lessons.filter(
    (entry) => normalizeToken(entry.rule) !== normalizedRule
  );

  const entry: LearnedLesson = {
    id: `lesson-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    material,
    issue,
    rule,
    timestamp: Date.now(),
  };

  persistLearningLoopState({
    ...state,
    lessons: [entry, ...deduped].slice(0, MAX_LESSONS),
  });
  return entry;
}

export function recordGoldenBuild(params: {
  slug?: string;
  title: string;
  material: string;
  source: "5_star" | "verified_build";
}): GoldenBuildEntry | null {
  const title = sanitizeText(params.title, 80);
  const material = sanitizeText(params.material || "general", 50);
  const slug = sanitizeText(params.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), 60);
  if (!title) return null;

  const state = loadLearningLoopState();
  const key = normalizeToken(slug || title);
  const deduped = state.goldenBuilds.filter(
    (g) => normalizeToken(g.slug || g.title) !== key
  );

  const entry: GoldenBuildEntry = {
    id: `gold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    slug,
    title,
    material,
    source: params.source,
    timestamp: Date.now(),
  };

  persistLearningLoopState({
    ...state,
    goldenBuilds: [entry, ...deduped].slice(0, MAX_GOLDEN_BUILDS),
  });
  return entry;
}

export function getLearnedRulesForMaterial(
  material: string,
  limit = 4
): string[] {
  const state = loadLearningLoopState();
  const matched = state.lessons.filter((l) => materialsMatch(l.material, material));
  const fallback =
    matched.length > 0
      ? matched
      : state.lessons.slice(0, Math.min(2, limit));

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of fallback) {
    const key = normalizeToken(item.rule);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item.rule);
    if (unique.length >= limit) break;
  }
  return unique;
}

export function getGoldenExamplesForMaterial(
  material: string,
  limit = 3
): string[] {
  const state = loadLearningLoopState();
  const matched = state.goldenBuilds.filter((g) =>
    materialsMatch(g.material, material)
  );
  const list = matched.length > 0 ? matched : state.goldenBuilds;
  return list
    .slice(0, limit)
    .map((g) => `${g.title} (${g.source === "verified_build" ? "verified real build" : "5-star rated"})`);
}

/**
 * Formats client-supplied or locally loaded learned rules + golden references
 * into a compact prompt constraint block safe for server API injection.
 */
export function formatLearningPromptBlock(
  material: string,
  clientRules?: string[],
  clientGolden?: string[]
): string {
  const cleanRules = (
    Array.isArray(clientRules) && clientRules.length > 0
      ? clientRules
      : getLearnedRulesForMaterial(material)
  )
    .filter((r): r is string => typeof r === "string" && r.trim().length > 0)
    .map((r) => sanitizeText(r, 180))
    .slice(0, 6);

  const cleanGolden = (
    Array.isArray(clientGolden) && clientGolden.length > 0
      ? clientGolden
      : getGoldenExamplesForMaterial(material)
  )
    .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
    .map((g) => sanitizeText(g, 100))
    .slice(0, 4);

  if (cleanRules.length === 0 && cleanGolden.length === 0) return "";

  const lines: string[] = [];
  if (cleanRules.length > 0) {
    lines.push(
      `LEARNED QUALITY GUARDRAILS (USER FEEDBACK — STRICTLY OBEY):\n${cleanRules
        .map((r, i) => `- ${i + 1}. ${r}`)
        .join("\n")}`
    );
  }
  if (cleanGolden.length > 0) {
    lines.push(
      `GOLDEN BENCHMARK BUILDS FOR SIMILAR MATERIAL:\n${cleanGolden
        .map((g) => `- ${g}`)
        .join("\n")}`
    );
  }
  return `\n${lines.join("\n")}`;
}
