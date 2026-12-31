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
  if (!input || typeof input !== "string") return "";
  const commaIdx = input.indexOf(",");
  return commaIdx !== -1 ? input.slice(commaIdx + 1) : input;
}

export function parseModelJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(withoutFence) as T;
  } catch {
    // Extract first top-level JSON object if provider wrapped prose around it
    const firstBrace = withoutFence.indexOf("{");
    const lastBrace = withoutFence.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(withoutFence.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error("Vision model returned malformed JSON.");
  }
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
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { code?: number; message?: string };
        message?: string;
      };
      const code = parsed.error?.code;
      const innerMsg = parsed.error?.message || parsed.message;
      if (code === 429) {
        return "Vision service is temporarily busy. Please tap Retry in a moment.";
      }
      if (code === 503 || code === 504) {
        return "Vision service is temporarily unavailable. Please tap Retry shortly.";
      }
      if (innerMsg) {
        return innerMsg.split(".")[0].trim() + ".";
      }
    } catch {
      // Ignore JSON parse fallback
    }
  }

  if (/429|quota|rate limit|high demand|503|unavailable|overloaded/i.test(trimmed)) {
    return "Vision service is temporarily busy. Please tap Retry in a moment.";
  }
  if (/timed out|deadline|504|aborted/i.test(trimmed)) {
    return "The vision request took too long to respond. Please tap Retry.";
  }
  return "Vision analysis could not complete right now. Please tap Retry.";
}

async function callOpenRouterQwenVision(params: {
  openRouterKey: string;
  model: string;
  systemInstruction: string;
  userText: string;
  images: ImageInput[];
  maxOutputTokens: number;
  timeoutMs: number;
  temperature: number;
}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [
    { type: "text", text: params.userText },
    ...params.images.map((img) => ({
      type: "image_url" as const,
      image_url: {
        url: `data:${img.mimeType || "image/jpeg"};base64,${cleanBase64(img.base64)}`,
      },
    })),
  ];

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.openRouterKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://the-earth-prize-cyan.vercel.app",
        "X-Title": "Circular Blueprint Studio",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        messages: [
          {
            role: "system",
            content: `${params.systemInstruction}\n\nReturn ONLY a single valid JSON object matching the exact schema. No markdown fences or extra prose.`,
          },
          {
            role: "user",
            content: userContent,
          },
        ],
        max_tokens: params.maxOutputTokens,
        temperature: params.temperature,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`OpenRouter HTTP ${res.status}: ${errBody.slice(0, 140)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error(data.error?.message || "Empty OpenRouter response.");
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Silent multi-provider vision failover chain:
 * 1) Gemini Primary (`gemini-3.8-flash`)
 * 2) OpenRouter Free Vision Pool (`google/gemma-4-31b-it:free`, `google/gemma-4-26b-a4b-it:free`, `nvidia/nemotron-3.5-super-vl:free`) raced cleanly with a 7s cap
 * 3) Gemini Secondary Quota Pools (`gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemma-4-31b-it`)
 * Validates parsed JSON on every attempt so malformed JSON silently triggers the next provider.
 */
export async function generateStructuredJsonWithFailover(params: {
  geminiKey?: string;
  openRouterKey?: string;
  systemInstruction: string;
  userText: string;
  images: ImageInput[];
  parts: Part[];
  maxOutputTokens?: number;
  temperature?: number;
}): Promise<{ text: string }> {
  const maxTokens = params.maxOutputTokens ?? 3800;
  const temperature = params.temperature ?? 0.25;
  const failures: string[] = [];
  const deadline = Date.now() + 48000;

  const remainingMs = () => Math.max(0, deadline - Date.now());

  const callGeminiModel = async (model: string, capMs: number): Promise<string> => {
    const budget = Math.min(capMs, remainingMs());
    if (budget < 2500) {
      throw new Error(`${model} skipped (overall deadline reached)`);
    }
    const ai = new GoogleGenAI({
      apiKey: params.geminiKey!,
      httpOptions: { timeout: budget },
    });
    const isGeminiModel = model.startsWith("gemini-");
    const res = await withTimeout(
      ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: params.parts }],
        config: {
          systemInstruction: params.systemInstruction,
          ...(isGeminiModel ? { responseMimeType: "application/json" } : {}),
          maxOutputTokens: maxTokens,
          temperature,
        },
      }),
      budget,
      model
    );
    if (!res.text?.trim()) {
      throw new Error(`Empty ${model} response.`);
    }
    const parsed = parseModelJson<Record<string, unknown>>(res.text);
    return JSON.stringify(parsed);
  };

  // Provider 1: Gemini Primary (gemini-3.8-flash)
  if (params.geminiKey) {
    try {
      return { text: await callGeminiModel("gemini-3.8-flash", 15000) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failures.push(msg);
      console.warn(
        "[vision-failover] Primary Gemini failed, switching silently to OpenRouter:",
        msg.slice(0, 140)
      );
    }
  }

  // Provider 2: OpenRouter Qwen Vision Sequential Failover (72B -> 32B free tiers)
  if (params.openRouterKey && remainingMs() > 8000) {
    const qwenModels = [
      "qwen/qwen2.5-vl-72b-instruct:free",
      "qwen/qwen2.5-vl-32b-instruct:free",
    ];
    for (const model of qwenModels) {
      if (remainingMs() <= 5000) break;
      try {
        const rawText = await callOpenRouterQwenVision({
          openRouterKey: params.openRouterKey,
          model,
          systemInstruction: params.systemInstruction,
          userText: params.userText,
          images: params.images,
          maxOutputTokens: maxTokens,
          timeoutMs: Math.min(9000, remainingMs()),
          temperature,
        });
        const parsed = parseModelJson<Record<string, unknown>>(rawText);
        return { text: JSON.stringify(parsed) };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failures.push(msg);
        console.warn(`[vision-failover] OpenRouter ${model} failed:`, msg.slice(0, 120));
      }
    }
  }

  // Provider 3: Gemini Secondary Quota Pools (resilient against per-model 429/503 spikes)
  if (params.geminiKey) {
    const backupGeminiModels = [
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash-lite",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemma-4-31b-it",
      "gemma-4-26b-a4b-it",
      "gemini-3.1-flash-lite",
    ];
    for (let i = 0; i < backupGeminiModels.length; i++) {
      const model = backupGeminiModels[i];
      if (remainingMs() < 3000) break;
      if (i === backupGeminiModels.length - 1) {
        await new Promise((r) => setTimeout(r, 350));
      }
      try {
        return { text: await callGeminiModel(model, 12000) };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failures.push(msg);
        console.warn(`[vision-failover] ${model} failed:`, msg.slice(0, 140));
      }
    }
  }

  throw new Error(
    formatFriendlyApiMessage(
      failures[failures.length - 1] || "Vision service unavailable."
    )
  );
}

export const CARDBOARD_ARCHETYPES: VisualArchetype[] = [
  "cardboard_desk_tray",
  "cardboard_phone_stand",
  "cardboard_mail_pocket",
  "cardboard_magazine_holder",
  "cardboard_cable_box",
  "cardboard_acoustic_amplifier",
];

export const ALL_ARCHETYPES: VisualArchetype[] = [
  "desk_caddy",
  "self_watering_planter",
  "cap_mosaic",
  "cable_spool",
  "drawer_divider",
  "vertical_planter",
  "garden_spinner",
  "bird_feeder",
  "lamp_diffuser",
  "food_tray_organizer",
  "cloth_upcycle",
  ...CARDBOARD_ARCHETYPES,
];

const CARDBOARD_ARCHETYPE_SET = new Set<VisualArchetype>(CARDBOARD_ARCHETYPES);

const ARCHETYPE_SET = new Set<VisualArchetype>([
  ...ALL_ARCHETYPES,
  "kinetic_mobile",
]);

export function isCardboardOnlyInventory(items: DetectedWasteItem[] = []): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every((item) => {
    const blob = `${item.label || ""} ${item.material || ""} ${item.visual_profile || ""}`.toLowerCase();
    const isCardboard = /cardboard|kraft|corrugat|carton|paper|box|flat_sheet|open_folded_box|closed_box|كرتون|ورق|كرافت/.test(
      blob
    );
    const hasNonCardboard = /bottle|pet\b|plastic|jar|glass|cap\b|straw|metal|tin|aluminum|زجاج|بلاستيك|شفاط|غطاء/.test(
      blob
    );
    return isCardboard && !hasNonCardboard;
  });
}

export function inferCardboardArchetypeFromText(text: string): VisualArchetype {
  const s = text.toLowerCase();
  if (/acoustic|sound|speaker|amplifier|baffle|concert|horn|audio|voice|مكبر|صوت/.test(s)) {
    return "cardboard_acoustic_amplifier";
  }
  if (/magazine|file|folder|bookend|document|index| stepped|tiered|paper|مجلات|ملفات/.test(s)) {
    return "cardboard_magazine_holder";
  }
  if (/phone|tablet|laptop|stand|cradle|easel|riser|حامل/.test(s)) {
    return "cardboard_phone_stand";
  }
  if (/desk|drawer|tray|organizer|partition|stationery|pen|trivet|coaster|loom|منظم|مكتب|درج/.test(s)) {
    return "cardboard_desk_tray";
  }
  if (/mail|pocket|wall|envelope|portfolio|key|حافظة بريد|جيب/.test(s)) {
    return "cardboard_mail_pocket";
  }
  if (/cable|cord|charger|wire|bank|coin|stash|utility box|كابل|صندوق أسلاك|حصالة/.test(s)) {
    return "cardboard_cable_box";
  }
  return "cardboard_desk_tray";
}

const PROFILE_SET = new Set<VisualProfile>([
  "ribbed_pet_bottle",
  "smooth_bottle",
  "wide_jar",
  "food_tray",
  "tin_can",
  "cloth",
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
  requested?: string,
  itemsDetected: DetectedWasteItem[] = []
): VisualArchetype {
  if (isCardboardOnlyInventory(itemsDetected)) {
    if (requested && CARDBOARD_ARCHETYPE_SET.has(requested as VisualArchetype)) {
      return requested as VisualArchetype;
    }
    return inferCardboardArchetypeFromText(text);
  }
  const s = text.toLowerCase();
  if (
    itemsDetected.length > 0 &&
    itemsDetected.every((i) => i.visual_profile === "food_tray" || /tray|takeout|meal\s*prep|clamshell|طبق|صينية/i.test(`${i.label} ${i.material}`))
  ) {
    return "food_tray_organizer";
  }
  if (
    itemsDetected.length > 0 &&
    itemsDetected.every((i) => i.visual_profile === "cloth" || /cloth|fabric|textile|denim|cotton|قماش/i.test(`${i.label} ${i.material}`))
  ) {
    return "cloth_upcycle";
  }
  // Always route wind spinners, turbines, mobiles, and kinetic blades strictly to garden_spinner
  // even if upstream mistakenly labeled them vertical_planter.
  if (
    /spinner|turbine|wind\s*vane|whirligig|kinetic|mobile|rotor|windmill|aerodynamic|aero-dynamic|دوار|توربين|رياح/.test(
      s
    )
  ) {
    return requested === "kinetic_mobile" ? "kinetic_mobile" : "garden_spinner";
  }
  if (requested && ARCHETYPE_SET.has(requested as VisualArchetype)) {
    return requested as VisualArchetype;
  }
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
  if (/tray|food\s*tray|takeout|meal\s*prep|clamshell|\btub\b|طبق|صينية/.test(s)) {
    return "food_tray";
  }
  if (/cloth|fabric|textile|denim|shirt|tote|rag|cotton|linen|قماش/.test(s)) {
    return "cloth";
  }
  if (/tin\s*can|metal\s*can|aluminum\s*can|tin|aluminum|علبة\s*معدن/.test(s)) {
    return "tin_can";
  }
  if (/bent|elbow|flex/.test(s) && /straw/.test(s)) return "bent_straw";
  if (/straw|tube|شفاط/.test(s)) return "bent_straw";
  if (/cap|lid|غطاء/.test(s)) return "plastic_cap";
  if (/ring|collar|cuff/.test(s)) return "cut_ring";
  if (/sheet|flat|paper|cardstock|ورق/.test(s)) return "flat_sheet";
  if (/closed/.test(s) && /box|carton/.test(s)) return "closed_box";
  if (/box|cardboard|kraft|carton|كرتون|صندوق/.test(s)) return "open_folded_box";
  if (/jar|glass|برطمان|زجاج/.test(s)) return "wide_jar";
  if (/bottle|pet\b|water\s*bottle|soda|زجاجة/.test(s)) return "ribbed_pet_bottle";
  // NEVER fall back to ribbed_pet_bottle for non-bottle items (e.g. trays/containers/unknowns)
  if (/plastic|polymer|container|packaging/.test(s)) return "food_tray";
  return "flat_sheet";
}

const VALID_TYPES = new Set<SceneObjectType>([
  "bottle",
  "box",
  "tray",
  "tin_can",
  "cloth",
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
        : profile === "food_tray"
          ? "tray"
          : profile === "tin_can"
            ? "tin_can"
            : profile === "cloth"
              ? "cloth"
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
