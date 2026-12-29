import { GoogleGenAI, type Part } from "@google/genai";
import type {
  DetectedWasteItem,
  SceneAccentWrap,
  SceneObject,
  SceneObjectType,
  VisualArchetype,
  VisualProfile,
} from "@/types/studio";

export interface ImageInput {
  base64: string;
  mimeType: string;
}

export function cleanBase64(input: string): string {
  const commaIdx = input.indexOf(",");
  return commaIdx !== -1 ? input.slice(commaIdx + 1) : input;
}

export function parseModelJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(withoutFence) as T;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function formatFriendlyApiMessage(raw: string): string {
  const trimmed = raw.trim();
  // Parse embedded Gemini JSON error strings cleanly so raw JSON never leaks to UI
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
        message?: string;
      };
      const code = parsed.error?.code;
      const innerMsg = parsed.error?.message || parsed.message;
      if (code === 429) {
        return "Daily vision request limit reached. Please try again shortly.";
      }
      if (code === 503 || code === 504) {
        return "The vision service is temporarily busy. Please tap Retry in a few seconds.";
      }
      if (innerMsg) {
        return innerMsg.split(".")[0].trim() + ".";
      }
    } catch {
      // Not valid JSON; continue to pattern checks
    }
  }

  if (/429|quota|rate limit/i.test(trimmed)) {
    return "Daily vision request limit reached. Please try again shortly.";
  }
  if (/503|high demand|unavailable|overloaded/i.test(trimmed)) {
    return "The vision service is temporarily busy. Please tap Retry in a few seconds.";
  }
  if (/timed out|deadline|504|aborted/i.test(trimmed)) {
    return "The vision request took too long to respond. Please tap Retry.";
  }
  return trimmed.replace(/^gemini-[\w.-]+:\s*/i, "");
}

function extractReadableError(err: unknown): string {
  if (err instanceof Error) {
    if (
      err.name === "AggregateError" &&
      "errors" in err &&
      Array.isArray((err as AggregateError).errors)
    ) {
      const inner = (err as AggregateError).errors[0];
      if (inner instanceof Error) return formatFriendlyApiMessage(inner.message);
    }
    return formatFriendlyApiMessage(err.message);
  }
  return formatFriendlyApiMessage(String(err || "Vision analysis could not complete."));
}

/**
 * Generates structured JSON using gemini-3.8-flash as the sole primary model
 * (no gemini-4-hydrogen), with fast-lite backup only if 3.8-flash fails.
 */
export async function generateStructuredJsonWithFailover(params: {
  apiKey: string;
  systemInstruction: string;
  parts: Part[];
  maxOutputTokens?: number;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { timeout: 18000 },
  });

  const callModel = async (
    model: string,
    capMs: number
  ): Promise<{ text: string; modelUsed: string }> => {
    const res = await withTimeout(
      ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: params.parts }],
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          maxOutputTokens: params.maxOutputTokens ?? 3800,
        },
      }),
      capMs,
      model
    );
    if (!res.text?.trim()) {
      throw new Error(`${model} returned an empty response.`);
    }
    return { text: res.text, modelUsed: model };
  };

  const sequence: Array<{ model: string; capMs: number }> = [
    { model: "gemini-3.8-flash", capMs: 18000 },
    { model: "gemini-3.5-flash-lite", capMs: 12000 },
  ];

  const errors: string[] = [];
  for (const candidate of sequence) {
    try {
      return await callModel(candidate.model, candidate.capMs);
    } catch (err) {
      const readable = extractReadableError(err);
      errors.push(readable);
      console.warn(`[gemini] ${candidate.model} failed ->`, readable);
    }
  }

  throw new Error(errors[0] || "Vision service is temporarily unavailable. Please retry.");
}

export const ALL_ARCHETYPES: VisualArchetype[] = [
  "desk_caddy",
  "self_watering_planter",
  "cap_mosaic",
  "cable_spool",
  "drawer_divider",
  "vertical_planter",
  "bird_feeder",
  "lamp_diffuser",
];

const ARCHETYPE_SET = new Set<VisualArchetype>(ALL_ARCHETYPES);

const PROFILE_SET = new Set<VisualProfile>([
  "ribbed_pet_bottle",
  "smooth_bottle",
  "wide_jar",
  "open_folded_box",
  "flat_sheet",
  "closed_box",
  "bent_straw",
  "straight_straw",
  "plastic_cap",
  "cut_ring",
]);

export function inferArchetypeFromTitle(
  text: string,
  requested?: string
): VisualArchetype {
  if (requested && ARCHETYPE_SET.has(requested as VisualArchetype)) {
    return requested as VisualArchetype;
  }
  const s = text.toLowerCase();
  if (/mosaic|pixel|art|tile|coaster|checker|pattern|فسيفساء|لوحة/.test(s)) {
    return "cap_mosaic";
  }
  if (/spool|cable|cord|winder|earphone|بكرة|كابل|أسلاك/.test(s)) {
    return "cable_spool";
  }
  if (/divider|drawer|compartment|grid|partition|مقسم|درج/.test(s)) {
    return "drawer_divider";
  }
  if (/vertical|wall planter|hanging herb|tiered pod|جداري/.test(s)) {
    return "vertical_planter";
  }
  if (/water|wick|hydro|greenhouse|herb|planter|plant|sprout|ري|نبات|أصيص/.test(s)) {
    return "self_watering_planter";
  }
  if (/bird|feeder|perch|seed|طيور|علف/.test(s)) {
    return "bird_feeder";
  }
  if (/lamp|light|lantern|diffuser|glow|مصباح|فانوس/.test(s)) {
    return "lamp_diffuser";
  }
  return "desk_caddy";
}

export function normalizeVisualProfile(
  raw: unknown,
  label: string,
  material: string
): VisualProfile {
  if (typeof raw === "string" && PROFILE_SET.has(raw as VisualProfile)) {
    return raw as VisualProfile;
  }
  const s = `${label} ${material}`.toLowerCase();
  if (/bent|elbow|flex/.test(s) && /straw/.test(s)) return "bent_straw";
  if (/straw|tube|شفاط/.test(s)) return "bent_straw";
  if (/cap|lid|غطاء/.test(s)) return "plastic_cap";
  if (/ring|collar|cuff/.test(s)) return "cut_ring";
  if (/sheet|flat/.test(s)) return "flat_sheet";
  if (/closed/.test(s) && /box|carton/.test(s)) return "closed_box";
  if (/box|cardboard|kraft|carton|كرتون|صندوق/.test(s)) return "open_folded_box";
  if (/jar/.test(s)) return "wide_jar";
  if (/ribbed|pet|water bottle|soda/.test(s)) return "ribbed_pet_bottle";
  return "ribbed_pet_bottle";
}

const VALID_TYPES = new Set<SceneObjectType>([
  "bottle",
  "box",
  "straw",
  "cap",
  "cut_ring",
]);

const VALID_WRAPS = new Set<SceneAccentWrap>([
  "kraft",
  "linen",
  "teal_tape",
  "botanical",
  "mint",
  "natural",
]);

export function normalizeSceneObjects(
  raw: unknown,
  fallbackItems: DetectedWasteItem[] = []
): SceneObject[] {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.slice(0, 12).map((obj, idx) => {
      const o = (obj ?? {}) as Record<string, unknown>;
      const label = typeof o.label === "string" && o.label ? o.label : `Part ${idx + 1}`;
      const type = VALID_TYPES.has(o.type as SceneObjectType)
        ? (o.type as SceneObjectType)
        : "bottle";
      const wrap = VALID_WRAPS.has(o.accent_wrap as SceneAccentWrap)
        ? (o.accent_wrap as SceneAccentWrap)
        : "kraft";
      const w = Number(o.width_cm);
      const h = Number(o.height_cm);
      const cutH = Number(o.cut_height_cm);
      const qty = Number(o.quantity);
      const x = Number(o.x);
      const y = Number(o.y);
      const rot = Number(o.rotation);

      return {
        id: typeof o.id === "string" && o.id ? o.id : `obj-${idx + 1}`,
        type,
        visual_profile: normalizeVisualProfile(o.visual_profile, label, type),
        label,
        quantity: Number.isFinite(qty) && qty >= 1 ? Math.round(qty) : 1,
        width_cm: Number.isFinite(w) && w > 0.3 ? Math.min(w, 60) : type === "straw" ? 0.6 : 6.5,
        height_cm: Number.isFinite(h) && h > 0.3 ? Math.min(h, 60) : type === "cap" ? 1.5 : 20,
        cut_height_cm: Number.isFinite(cutH) && cutH > 0 ? cutH : undefined,
        x: Number.isFinite(x) ? Math.max(120, Math.min(880, x)) : 500 + (idx - 1) * 140,
        y: Number.isFinite(y) ? Math.max(140, Math.min(860, y)) : 520,
        rotation: Number.isFinite(rot) ? rot : 0,
        fill_color: typeof o.fill_color === "string" && o.fill_color ? o.fill_color : "#E9F3F1",
        accent_color: typeof o.accent_color === "string" ? o.accent_color : undefined,
        cap_color: typeof o.cap_color === "string" ? o.cap_color : undefined,
        accent_wrap: wrap,
        is_cut: Boolean(o.is_cut),
        attached_to: typeof o.attached_to === "string" ? o.attached_to : undefined,
      };
    });
  }

  return fallbackItems.slice(0, 8).map((item, idx) => {
    const profile = normalizeVisualProfile(
      item.visual_profile,
      item.label,
      item.material
    );
    const type: SceneObjectType =
      profile === "plastic_cap"
        ? "cap"
        : profile === "bent_straw" || profile === "straight_straw"
          ? "straw"
          : profile === "open_folded_box" ||
              profile === "flat_sheet" ||
              profile === "closed_box"
            ? "box"
            : profile === "cut_ring"
              ? "cut_ring"
              : "bottle";

    return {
      id: item.id || `obj-${idx + 1}`,
      type,
      visual_profile: profile,
      label: item.label,
      quantity: item.quantity ?? 1,
      width_cm: item.width_cm ?? (type === "straw" ? 0.6 : type === "cap" ? 3 : 6.5),
      height_cm: item.height_cm ?? (type === "straw" ? 19 : type === "cap" ? 1.5 : 20),
      x: 280 + idx * 160,
      y: 520,
      rotation: 0,
      fill_color: type === "box" ? "#DFC8A6" : "#E5F3F0",
      accent_color: item.accent_color,
      cap_color: item.cap_color,
      accent_wrap: idx % 2 === 0 ? "kraft" : "teal_tape",
    };
  });
}
