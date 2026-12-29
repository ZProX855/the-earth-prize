import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const maxDuration = 30;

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

interface ImageInput {
  base64: string;
  mimeType: string;
}

interface SelectedIdeaInput {
  id: string;
  title: string;
  description: string;
  visual_prompt?: string;
}

interface AnalyzeRequestBody {
  images?: ImageInput[];
  imageBase64?: string;
  mimeType?: string;
  tools?: string[];
  goal?: string;
  language?: "en" | "ar";
  mode?: "ideas" | "blueprint";
  selectedIdea?: SelectedIdeaInput;
  excludeTitles?: string[];
}

function cleanBase64(input: string): string {
  const commaIdx = input.indexOf(",");
  return commaIdx !== -1 ? input.slice(commaIdx + 1) : input;
}

function parseModelJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(withoutFence) as T;
}

async function fetchTopRatedFewShotContext(): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return "";

  try {
    const sb = createClient(url, key);
    const { data } = await sb
      .from("blueprint_feedback")
      .select("project_title, rating, note")
      .gte("rating", 4)
      .order("created_at", { ascending: false })
      .limit(3);

    if (!data || data.length === 0) return "";
    const lines = data.map(
      (r) =>
        `- "${r.project_title}" (rated ${r.rating}/5)${
          r.note ? `: user tip "${r.note}"` : ""
        }`
    );
    return `\nQuality benchmarks from top-rated user builds:\n${lines.join("\n")}`;
  } catch {
    return "";
  }
}

function pickFallbackPreview(text: string): string {
  const t = text.toLowerCase();
  if (/lamp|lantern|glass|light|vase|diffuser|reed/.test(t)) {
    return "/images/market-glass-lamp.jpg";
  }
  if (/stand|laptop|tablet|box|kraft|cardboard|tray/.test(t)) {
    return "/images/market-kraft-stand.jpg";
  }
  if (/tote|bag|denim|pocket|cloth/.test(t)) {
    return "/images/market-denim-tote.jpg";
  }
  if (/basket|woven|planter|herb|pot/.test(t)) {
    return "/images/market-woven-baskets.jpg";
  }
  return "/images/market-denim-organizer.jpg";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as AnalyzeRequestBody;
    const mode = body.mode === "blueprint" ? "blueprint" : "ideas";
    const language = body.language === "ar" ? "ar" : "en";
    const tools =
      Array.isArray(body.tools) && body.tools.length > 0
        ? body.tools
        : ["Scissors + Glue"];
    const goal = body.goal?.trim() || "Auto";

    const images: ImageInput[] = Array.isArray(body.images) && body.images.length > 0
      ? body.images
      : body.imageBase64
        ? [{ base64: body.imageBase64, mimeType: body.mimeType || "image/jpeg" }]
        : [];

    if (images.length === 0) {
      return NextResponse.json(
        { error: "Missing uploaded photo(s)." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { fallback: true, message: "Vision API key not configured." },
        { status: 200 }
      );
    }

    const excludeTitles = Array.isArray(body.excludeTitles)
      ? body.excludeTitles
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
      : [];

    const feedbackContext =
      mode === "blueprint"
        ? await Promise.race([
            fetchTopRatedFewShotContext(),
            new Promise<string>((resolve) => setTimeout(() => resolve(""), 800)),
          ])
        : "";

    const langInstruction =
      language === "ar"
        ? "Write ALL user-facing strings (project_title, title, description, badge, warning, instruction, cut_or_action_label, tools_required, finishing_tips) in natural, clear Modern Standard Arabic. Keep item labels short and clear (e.g., 'Bottle 1', 'Box 1', 'Straws')."
        : "Write ALL user-facing strings in crisp, natural English.";

    const exclusionRule =
      excludeTitles.length > 0
        ? `\nCRITICAL EXCLUSION LIST — Do NOT repeat, rephrase, or produce close variations of these previously shown concepts: ${excludeTitles.join(" | ")}. Invent 3 completely NEW, fresh, distinct project concepts.`
        : "";

    const calibrationInstruction = `Analyze ALL provided photos together as one inventory of waste materials. Label EVERY distinct item clearly and consistently (e.g., 'Bottle 1', 'Bottle 2', 'Cardboard Box 1', 'Plastic Straws', 'Bottle Caps'). Look carefully for ANY coin (flat or upright, from any perspective angle) or standard card (~8.5x5.4 cm) to calibrate exact real-world cm dimensions; if none is visible, estimate realistic standard dimensions. Include EVERY visible small item (straws, caps, scraps) in items_detected—never omit small parts. Check material safety strictly (warn against food/heat use for unsafe plastics or chemical containers).${feedbackContext}`;

    const systemInstruction =
      mode === "ideas"
        ? `You are the Lead Circular Design Engineer for Circular Blueprint Studio.
${calibrationInstruction}
${langInstruction}
Using ONLY the user's selected tools (${tools.join(", ")}) and target goal (${goal === "Auto" ? "choose the smartest highest-value practical & aesthetic uses" : goal}), design EXACTLY 3 DISTINCT, realistic, sturdy upcycling concepts.${exclusionRule}
Return STRICT JSON matching this exact schema (ideas array MUST have length 3):
{
  "items_detected": [{ "id": string, "label": string, "material": string, "dimensions_cm": string, "estimated_weight_g": number }],
  "safety_status": { "is_safe": boolean, "badge": string, "warning": string },
  "ideas": [
    {
      "id": string,
      "title": string,
      "description": string,
      "difficulty": "Easy" | "Medium" | "Hard",
      "estimated_time_min": number,
      "waste_diverted_g": number,
      "co2_prevented_g": number,
      "visual_prompt": string
    }
  ]
}
CRITICAL for visual_prompt (always in English for image rendering): Describe a studio-grade photorealistic product shot of the FINISHED, PROFESSIONALLY STYLED & DECORATED project (e.g. neatly trimmed and wrapped in matte kraft paper, woven jute twine, painted mineral finish, or minimalist linen tape—NEVER looking like raw trash) sitting on a cool off-white pedestal under natural daylight.`
        : `You are the Lead Circular Design Engineer for Circular Blueprint Studio.
${calibrationInstruction}
${langInstruction}
Create the complete 4-step Technical Assembly Blueprint specifically for this chosen project concept: "${body.selectedIdea?.title || "Upcycling Organizer"}" (${body.selectedIdea?.description || ""}).
Use ONLY the user's selected tools (${tools.join(", ")}).
Every item listed in items_detected (including small items like straws, caps, paper scraps) MUST be explicitly referenced in steps.target_items and instructions showing exactly where to glue or attach them.
Return STRICT JSON matching this exact schema:
{
  "project_title": string,
  "difficulty": "Easy" | "Medium" | "Hard",
  "estimated_time_min": number,
  "safety_status": { "is_safe": boolean, "badge": string, "warning": string },
  "items_detected": [{ "id": string, "label": string, "material": string, "dimensions_cm": string, "estimated_weight_g": number }],
  "impact_metrics": { "waste_diverted_g": number, "co2_prevented_g": number, "estimated_value_saved_egp": number },
  "tools_required": string[],
  "steps": [
    {
      "step_number": number,
      "card_type": "inventory" | "cut_prep" | "assembly" | "final",
      "title": string,
      "target_items": string[],
      "instruction": string,
      "cut_or_action_label": string
    }
  ],
  "finishing_tips": string[],
  "best_finish_prompt": string
}
Include exactly 4 steps in order: step 1 ("inventory"), step 2 ("cut_prep"), step 3 ("assembly"), and step 4 ("final"). Include 3-4 concise finishing_tips explaining how to elevate the functional DIY build into a sleek premium piece (e.g., sanding cut rims, wrapping with matte kraft paper or minimalist tape, uniform finish coat). Never mention "IKEA" or "Gemini" in any string.`;

    const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 10000 } });
    const parts = [
      {
        text:
          mode === "ideas"
            ? `Available tools: ${tools.join(", ")}. Goal: ${goal}. Language: ${language}. Inspect all ${images.length} photo(s) and return 3 distinct styled upcycling concepts JSON.${
                excludeTitles.length > 0
                  ? ` Avoid repeating: ${excludeTitles.join(", ")}.`
                  : ""
              }`
            : `Available tools: ${tools.join(", ")}. Chosen concept: ${body.selectedIdea?.title}. Language: ${language}. Generate the full 4-step Technical Blueprint JSON with finishing_tips.`,
      },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType || "image/jpeg",
          data: cleanBase64(img.base64),
        },
      })),
    ];

    const candidateModels = [
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite",
    ];
    let responseText = "";
    let lastError: unknown = null;

    for (const model of candidateModels) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: {
              systemInstruction,
              responseMimeType: "application/json",
            },
          }),
          10000,
          model
        );
        if (response.text) {
          responseText = response.text;
          break;
        }
      } catch (err) {
        lastError = err;
        console.error(`[analyze-waste] model ${model} failed:`, err);
      }
    }

    if (!responseText) {
      const errorMessage =
        lastError instanceof Error
          ? lastError.message
          : "Smart vision analysis failed.";
      return NextResponse.json({ error: errorMessage }, { status: 502 });
    }

    if (mode === "ideas") {
      interface RawIdeasResponse {
        items_detected?: Array<{
          id?: string;
          label?: string;
          material?: string;
          dimensions_cm?: string;
          estimated_weight_g?: number;
        }>;
        safety_status?: {
          is_safe?: boolean;
          badge?: string;
          warning?: string;
        };
        ideas?: Array<{
          id?: string;
          title?: string;
          description?: string;
          difficulty?: "Easy" | "Medium" | "Hard";
          estimated_time_min?: number;
          waste_diverted_g?: number;
          co2_prevented_g?: number;
          visual_prompt?: string;
        }>;
      }

      const parsed = parseModelJson<RawIdeasResponse>(responseText);
      const ideas = (parsed.ideas ?? []).slice(0, 3).map((idea, idx) => {
        const title = idea.title || `Upcycling Concept ${idx + 1}`;
        return {
          id: idea.id || `idea-${idx + 1}`,
          title,
          description: idea.description || "",
          difficulty: idea.difficulty || "Easy",
          estimated_time_min: idea.estimated_time_min ?? 15,
          waste_diverted_g: idea.waste_diverted_g ?? 420,
          co2_prevented_g: idea.co2_prevented_g ?? 1100,
          visual_prompt:
            idea.visual_prompt ||
            `Luxury minimalist studio product photo of ${title} crafted from upcycled materials wrapped in matte kraft paper and linen trim on a cool off-white pedestal`,
          fallback_image: pickFallbackPreview(title),
        };
      });

      return NextResponse.json({
        fallback: false,
        items_detected: (parsed.items_detected ?? []).map((item, idx) => ({
          id: item.id || `item-${idx + 1}`,
          label: item.label || `Item ${idx + 1}`,
          material: item.material || "Recycled Material",
          dimensions_cm: item.dimensions_cm || "Standard size",
          estimated_weight_g: item.estimated_weight_g ?? 220,
        })),
        safety_status: {
          is_safe: parsed.safety_status?.is_safe ?? true,
          badge: parsed.safety_status?.badge || "Safety Checked",
          warning:
            parsed.safety_status?.warning ||
            "Smooth cut rims and keep away from food or heat.",
        },
        ideas,
      });
    }

    // Blueprint Mode
    interface RawBlueprintResponse {
      project_title?: string;
      difficulty?: "Easy" | "Medium" | "Hard";
      estimated_time_min?: number;
      safety_status?: {
        is_safe?: boolean;
        badge?: string;
        warning?: string;
      };
      items_detected?: Array<{
        id?: string;
        label?: string;
        material?: string;
        dimensions_cm?: string;
        estimated_weight_g?: number;
      }>;
      impact_metrics?: {
        waste_diverted_g?: number;
        co2_prevented_g?: number;
        estimated_value_saved_egp?: number;
      };
      tools_required?: string[];
      steps?: Array<{
        step_number?: number;
        card_type?: "inventory" | "cut_prep" | "assembly" | "final";
        title?: string;
        target_items?: string[];
        instruction?: string;
        cut_or_action_label?: string;
      }>;
      finishing_tips?: string[];
      best_finish_prompt?: string;
    }

    const parsed = parseModelJson<RawBlueprintResponse>(responseText);
    const defaultTypes: Array<"inventory" | "cut_prep" | "assembly" | "final"> =
      ["inventory", "cut_prep", "assembly", "final"];

    const normalizedSteps = (parsed.steps ?? []).map((step, index) => ({
      step_number: step.step_number ?? index + 1,
      card_type: step.card_type ?? defaultTypes[Math.min(index, 3)],
      title: step.title || `Step ${index + 1}`,
      target_items: Array.isArray(step.target_items) ? step.target_items : [],
      instruction: step.instruction || "",
      cut_or_action_label:
        step.cut_or_action_label || step.title || `Step ${index + 1}`,
    }));

    if (normalizedSteps.length === 0) {
      return NextResponse.json(
        { error: "Blueprint generation returned empty steps." },
        { status: 502 }
      );
    }

    const projectTitle =
      parsed.project_title ||
      body.selectedIdea?.title ||
      "Custom Upcycling Blueprint";

    return NextResponse.json({
      fallback: false,
      blueprint: {
        project_title: projectTitle,
        difficulty: parsed.difficulty || "Easy",
        estimated_time_min: parsed.estimated_time_min ?? 15,
        safety_status: {
          is_safe: parsed.safety_status?.is_safe ?? true,
          badge: parsed.safety_status?.badge || "Safety Checked",
          warning:
            parsed.safety_status?.warning ||
            "Inspect cut edges before handling.",
        },
        items_detected: (parsed.items_detected ?? []).map((item, idx) => ({
          id: item.id || `item-${idx + 1}`,
          label: item.label || `Item ${idx + 1}`,
          material: item.material || "Recycled Material",
          dimensions_cm: item.dimensions_cm || "Standard size",
          estimated_weight_g: item.estimated_weight_g ?? 220,
        })),
        impact_metrics: {
          waste_diverted_g: parsed.impact_metrics?.waste_diverted_g ?? 380,
          co2_prevented_g: parsed.impact_metrics?.co2_prevented_g ?? 980,
          estimated_value_saved_egp:
            parsed.impact_metrics?.estimated_value_saved_egp ?? 180,
        },
        tools_required: Array.isArray(parsed.tools_required)
          ? parsed.tools_required
          : tools,
        steps: normalizedSteps,
        finishing_tips:
          Array.isArray(parsed.finishing_tips) &&
          parsed.finishing_tips.length > 0
            ? parsed.finishing_tips
            : [
                "Lightly sand or tape cut rims for a refined tactile edge.",
                "Wrap structural panels with matte kraft paper or linen cloth.",
                "Apply a uniform matte finish accent for a cohesive studio aesthetic.",
              ],
        best_finish_prompt:
          parsed.best_finish_prompt ||
          body.selectedIdea?.visual_prompt ||
          `Luxury minimalist studio photograph of ${projectTitle} wrapped in matte kraft paper and teal linen trim on a cool off-white pedestal`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to analyze waste photos.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
