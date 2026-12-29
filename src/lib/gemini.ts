import { GoogleGenAI, type Part } from "@google/genai";
import type {
  DetectedWasteItem,
  SceneAccentWrap,
  SceneObject,
  SceneObjectType,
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

/**
 * Generates structured JSON quickly with fast failover:
 * 1) Try gemini-3.8-flash with a strict 5.5s fast-fail race.
 * 2) If overloaded/slow, race gemini-3.5-flash-lite & gemini-3.1-flash-lite in parallel.
 * 3) Final fallback to gemini-4-hydrogen.
 */
export async function generateStructuredJsonWithFailover(params: {
  apiKey: string;
  systemInstruction: string;
  parts: Part[];
  maxOutputTokens?: number;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { timeout: 12000 },
  });

  const callModel = async (model: string, capMs: number): Promise<{ text: string; modelUsed: string }> => {
    const res = await withTimeout(
      ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: params.parts }],
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          maxOutputTokens: params.maxOutputTokens ?? 2200,
        },
      }),
      capMs,
      model
    );
    if (!res.text?.trim()) {
      throw new Error(`${model} returned empty JSON`);
    }
    return { text: res.text, modelUsed: model };
  };

  let lastErr: unknown = null;

  // Race primary flash + fast flash-lite simultaneously so a 503/slow spike never adds 5s delay
  try {
    return await Promise.any([
      callModel("gemini-3.8-flash", 9000),
      callModel("gemini-3.5-flash-lite", 9000),
    ]);
  } catch (err) {
    lastErr = err;
    console.warn("[gemini] primary race failed:", err instanceof Error ? err.message : err);
  }

  try {
    return await Promise.any([
      callModel("gemini-3.1-flash-lite", 10000),
      callModel("gemini-4-hydrogen", 12000),
    ]);
  } catch (err) {
    lastErr = err;
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("All vision models failed to respond in time.");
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
    return raw.slice(0, 8).map((obj, idx) => {
      const o = (obj ?? {}) as Record<string, unknown>;
      const type = VALID_TYPES.has(o.type as SceneObjectType)
        ? (o.type as SceneObjectType)
        : "bottle";
      const wrap = VALID_WRAPS.has(o.accent_wrap as SceneAccentWrap)
        ? (o.accent_wrap as SceneAccentWrap)
        : "kraft";
      const w = Number(o.width_cm);
      const h = Number(o.height_cm);
      const cutH = Number(o.cut_height_cm);
      const x = Number(o.x);
      const y = Number(o.y);
      const rot = Number(o.rotation);

      return {
        id: typeof o.id === "string" && o.id ? o.id : `obj-${idx + 1}`,
        type,
        label: typeof o.label === "string" && o.label ? o.label : `Part ${idx + 1}`,
        width_cm: Number.isFinite(w) && w > 0.3 ? Math.min(w, 60) : type === "straw" ? 0.7 : 8.5,
        height_cm: Number.isFinite(h) && h > 0.3 ? Math.min(h, 60) : type === "cap" ? 1.8 : 24,
        cut_height_cm: Number.isFinite(cutH) && cutH > 0 ? cutH : undefined,
        x: Number.isFinite(x) ? Math.max(120, Math.min(880, x)) : 500 + (idx - 1) * 140,
        y: Number.isFinite(y) ? Math.max(140, Math.min(860, y)) : 520,
        rotation: Number.isFinite(rot) ? rot : 0,
        fill_color: typeof o.fill_color === "string" && o.fill_color ? o.fill_color : "#E9F3F1",
        accent_wrap: wrap,
        is_cut: Boolean(o.is_cut),
        attached_to: typeof o.attached_to === "string" ? o.attached_to : undefined,
      };
    });
  }

  // Deterministic proportional fallback derived from detected items
  return fallbackItems.slice(0, 6).map((item, idx) => {
    const lower = `${item.label} ${item.material}`.toLowerCase();
    const type: SceneObjectType = /cap|lid/.test(lower)
      ? "cap"
      : /straw|tube|roll/.test(lower)
        ? "straw"
        : /box|cardboard|kraft/.test(lower)
          ? "box"
          : "bottle";
    return {
      id: item.id || `obj-${idx + 1}`,
      type,
      label: item.label,
      width_cm: type === "straw" ? 0.7 : type === "cap" ? 3.2 : type === "box" ? 22 : 8.5,
      height_cm: type === "straw" ? 20 : type === "cap" ? 1.6 : type === "box" ? 12 : 26,
      x: 320 + idx * 180,
      y: 540,
      rotation: 0,
      fill_color: type === "box" ? "#DFC8A6" : "#E5F3F0",
      accent_wrap: idx % 2 === 0 ? "kraft" : "teal_tape",
    };
  });
}
