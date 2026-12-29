import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  inferArchetypeFromTitle,
  normalizeVisualProfile,
  parseModelJson,
} from "@/lib/gemini";
import type {
  DetectedWasteItem,
  StepCardType,
  VisualArchetype,
} from "@/types/studio";

export const maxDuration = 60;

interface GenerateBlueprintBody {
  images?: ImageInput[];
  imageBase64?: string;
  mimeType?: string;
  tools?: string[];
  goal?: string;
  language?: "en" | "ar";
  selectedIdea?: {
    id: string;
    title: string;
    description: string;
    visual_archetype?: VisualArchetype;
  };
  itemsDetected?: DetectedWasteItem[];
}

const VALID_STEP_TYPES = new Set<StepCardType>([
  "inventory",
  "measure_mark",
  "cut_prep",
  "trim_punch",
  "assembly",
  "glue_cure",
  "final",
]);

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
      .limit(2);

    if (!data || data.length === 0) return "";
    const lines = data.map(
      (r) =>
        `- "${r.project_title}" (${r.rating}/5)${r.note ? `: "${r.note}"` : ""}`
    );
    return `\nBenchmark builds:\n${lines.join("\n")}`;
  } catch {
    return "";
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateBlueprintBody;
    const language = body.language === "ar" ? "ar" : "en";
    const tools =
      Array.isArray(body.tools) && body.tools.length > 0
        ? body.tools
        : ["Scissors + Glue"];
    const goal = body.goal?.trim() || "Auto";

    const images: ImageInput[] =
      Array.isArray(body.images) && body.images.length > 0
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

    const feedbackContext = await Promise.race([
      fetchTopRatedFewShotContext(),
      new Promise<string>((resolve) => setTimeout(() => resolve(""), 650)),
    ]);

    const resolvedArchetype = inferArchetypeFromTitle(
      `${body.selectedIdea?.title || ""} ${body.selectedIdea?.description || ""}`,
      body.selectedIdea?.visual_archetype
    );

    const knownItemsSummary =
      Array.isArray(body.itemsDetected) && body.itemsDetected.length > 0
        ? `\nConfirmed photo inventory (match quantities, colors & profiles):\n${body.itemsDetected
            .map(
              (i) =>
                `- ${i.quantity ?? 1}x ${i.label} (${i.visual_profile || i.material}, ${i.dimensions_cm}${i.cap_color ? `, cap ${i.cap_color}` : ""}${i.accent_color ? `, color ${i.accent_color}` : ""})`
            )
            .join("\n")}`
        : "";

    const langRule =
      language === "ar"
        ? "ALL user-facing strings MUST be clear Modern Standard Arabic."
        : "ALL user-facing strings MUST be crisp, concise English.";

    const systemInstruction = `Lead Circular Fabrication Engineer. ${langRule}
Create an ENGINEERING-GRADE, ATOMIC MICRO-STEP MANUAL for: "${body.selectedIdea?.title || "Upcycling Build"}" (${body.selectedIdea?.description || goal}), archetype "${resolvedArchetype}".
Tools allowed: ${tools.join(", ")}.${knownItemsSummary}${feedbackContext}

DYNAMIC MICRO-STEP RULES (8 to 14 atomic single-action steps — NO generic 4-card limit!):
- Step 1 MUST be "inventory" listing exact quantities, visual_profile, colors, and calibrated cm sizes.
- Next steps MUST break the physical fabrication down into crisp single-action micro-steps:
  1) Explicit color & part selection (e.g., "Select 2 blue bent straws s1, s2").
  2) Exact measurement & marking steps ("measure_mark") with total_cm, keep_cm, base_width_cm.
  3) Cutting & Keep-vs-Discard steps ("cut_prep") with keep_cm, discard_cm, show_discard: true (e.g., cutting off the curved elbow bend of a 19 cm bent straw to keep a clean 4 cm straight section!).
  4) Edge trimming / smoothing / hole punching ("trim_punch").
  5) Physics-accurate joinery ("assembly"): e.g., for self_watering_planter, thread the straight straw wick THROUGH the inverted bottle neck & cap down into the bottom reservoir.
  6) Glue dot application / curing ("glue_cure") with specific contact locations.
  7) Final safety & quality check ("final").
- Keep each step JSON concise (instruction <= 26 words, action label <= 8 words) so response generates quickly.

Return STRICT JSON:
{
  "project_title": string,
  "visual_archetype": "${resolvedArchetype}",
  "difficulty": "Easy" | "Medium" | "Hard",
  "estimated_time_min": number,
  "safety_status": { "is_safe": boolean, "badge": string, "warning": string },
  "items_detected": [
    {
      "id": string,
      "label": string,
      "quantity": number,
      "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "wide_jar" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
      "material": string,
      "dimensions_cm": string,
      "width_cm": number,
      "height_cm": number,
      "cap_color": string,
      "accent_color": string,
      "estimated_weight_g": number
    }
  ],
  "impact_metrics": { "waste_diverted_g": number, "co2_prevented_g": number, "estimated_value_saved_egp": number },
  "tools_required": string[],
  "steps": [
    {
      "step_number": number,
      "card_type": "inventory" | "measure_mark" | "cut_prep" | "trim_punch" | "assembly" | "glue_cure" | "final",
      "title": string,
      "target_items": string[],
      "instruction": string,
      "cut_or_action_label": string,
      "total_cm": number,
      "keep_cm": number,
      "discard_cm": number,
      "base_width_cm": number,
      "show_discard": boolean
    }
  ],
  "finishing_tips": string[],
  "best_finish_prompt": string
}`;

    const parts = [
      {
        text: `Tools: ${tools.join(", ")}. Concept: ${body.selectedIdea?.title || "Auto"} (archetype: ${resolvedArchetype}). Language: ${language}. Generate 8 to 14 crisp single-action atomic micro-steps JSON with exact cm brackets.`,
      },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType || "image/jpeg",
          data: cleanBase64(img.base64),
        },
      })),
    ];

    const { text } = await generateStructuredJsonWithFailover({
      apiKey,
      systemInstruction,
      parts,
      maxOutputTokens: 3800,
    });

    interface RawBlueprintResponse {
      project_title?: string;
      visual_archetype?: string;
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
        quantity?: number;
        visual_profile?: string;
        material?: string;
        dimensions_cm?: string;
        width_cm?: number;
        height_cm?: number;
        cap_color?: string;
        accent_color?: string;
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
        card_type?: string;
        title?: string;
        target_items?: string[];
        instruction?: string;
        cut_or_action_label?: string;
        total_cm?: number;
        keep_cm?: number;
        discard_cm?: number;
        base_width_cm?: number;
        show_discard?: boolean;
      }>;
      finishing_tips?: string[];
      best_finish_prompt?: string;
    }

    const parsed = parseModelJson<RawBlueprintResponse>(text);
    const itemsDetected: DetectedWasteItem[] = (parsed.items_detected ?? []).map(
      (item, idx) => {
        const label = item.label || `Item ${idx + 1}`;
        const material = item.material || "Recycled Material";
        const w = Number(item.width_cm);
        const h = Number(item.height_cm);
        const qty = Number(item.quantity);
        return {
          id: item.id || `item-${idx + 1}`,
          label,
          quantity: Number.isFinite(qty) && qty >= 1 ? Math.round(qty) : 1,
          visual_profile: normalizeVisualProfile(
            item.visual_profile,
            label,
            material
          ),
          material,
          dimensions_cm:
            item.dimensions_cm ||
            (Number.isFinite(w) && Number.isFinite(h)
              ? `${w}×${h} cm`
              : "Standard size"),
          width_cm: Number.isFinite(w) && w > 0 ? w : undefined,
          height_cm: Number.isFinite(h) && h > 0 ? h : undefined,
          cap_color: item.cap_color || undefined,
          accent_color: item.accent_color || undefined,
          estimated_weight_g: item.estimated_weight_g ?? 220,
        };
      }
    );

    const projectArchetype = inferArchetypeFromTitle(
      parsed.project_title || body.selectedIdea?.title || "",
      parsed.visual_archetype || resolvedArchetype
    );

    const normalizedSteps = (parsed.steps ?? []).map((step, index) => {
      const cardType: StepCardType = VALID_STEP_TYPES.has(
        step.card_type as StepCardType
      )
        ? (step.card_type as StepCardType)
        : index === 0
          ? "inventory"
          : index === (parsed.steps?.length ?? 1) - 1
            ? "final"
            : "assembly";

      const totalCm = Number(step.total_cm);
      const keepCm = Number(step.keep_cm);
      const discardCm = Number(step.discard_cm);
      const baseW = Number(step.base_width_cm);

      return {
        step_number: step.step_number ?? index + 1,
        card_type: cardType,
        title: step.title || `Step ${index + 1}`,
        target_items: Array.isArray(step.target_items) ? step.target_items : [],
        instruction: step.instruction || "",
        cut_or_action_label:
          step.cut_or_action_label || step.title || `Step ${index + 1}`,
        total_cm: Number.isFinite(totalCm) && totalCm > 0 ? totalCm : undefined,
        keep_cm: Number.isFinite(keepCm) && keepCm > 0 ? keepCm : undefined,
        discard_cm:
          Number.isFinite(discardCm) && discardCm > 0 ? discardCm : undefined,
        base_width_cm: Number.isFinite(baseW) && baseW > 0 ? baseW : undefined,
        show_discard: Boolean(step.show_discard) || cardType === "cut_prep",
        visual_archetype: projectArchetype,
      };
    });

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
        visual_archetype: projectArchetype,
        difficulty: parsed.difficulty || "Easy",
        estimated_time_min: parsed.estimated_time_min ?? 20,
        safety_status: {
          is_safe: parsed.safety_status?.is_safe ?? true,
          badge: parsed.safety_status?.badge || "Safety Checked",
          warning:
            parsed.safety_status?.warning ||
            "Inspect cut edges before handling.",
        },
        items_detected:
          itemsDetected.length > 0
            ? itemsDetected
            : body.itemsDetected ?? [],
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
          `Minimalist studio photograph of ${projectTitle} wrapped in matte kraft paper and linen trim`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Blueprint generation failed.";
    console.error("[generate-blueprint] error:", message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
