import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  normalizeSceneObjects,
  parseModelJson,
} from "@/lib/gemini";
import type { DetectedWasteItem } from "@/types/studio";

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
    scene_objects?: unknown[];
  };
  itemsDetected?: DetectedWasteItem[];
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
      new Promise<string>((resolve) => setTimeout(() => resolve(""), 700)),
    ]);

    const langRule =
      language === "ar"
        ? "ALL user-facing strings MUST be clear Modern Standard Arabic."
        : "ALL user-facing strings MUST be crisp, concise English.";

    const systemInstruction = `Lead Circular Design Engineer. ${langRule}
Generate a concise 4-step assembly blueprint for: "${body.selectedIdea?.title || "Upcycling Build"}" (${body.selectedIdea?.description || goal}).
Tools allowed: ${tools.join(", ")}. Calibrate cm sizes from any visible coin/card or estimate realistic standard cm.${feedbackContext}
Return STRICT COMPACT JSON ONLY (short crisp instructions, max 22 words each, NO long prose):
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
      "cut_or_action_label": string,
      "scene_objects": [
        {
          "id": string,
          "type": "bottle" | "box" | "straw" | "cap" | "cut_ring",
          "label": string,
          "width_cm": number,
          "height_cm": number,
          "cut_height_cm": number,
          "x": number,
          "y": number,
          "rotation": number,
          "fill_color": string,
          "accent_wrap": "kraft" | "linen" | "teal_tape" | "botanical" | "mint" | "natural",
          "is_cut": boolean,
          "attached_to": string
        }
      ]
    }
  ],
  "finishing_tips": string[],
  "best_finish_prompt": string
}
Include exactly 4 steps in order: inventory, cut_prep, assembly, final. Coordinate system for scene_objects x,y is 1000x1000 (keep x in 200..800, y in 220..780). Include ALL detected parts (even straws/caps) in inventory, assembly, and final scene_objects. Include 3 crisp finishing_tips.`;

    const parts = [
      {
        text: `Tools: ${tools.join(", ")}. Concept: ${body.selectedIdea?.title || "Auto"}. Language: ${language}. Inspect ${images.length} photo(s) and output compact blueprint JSON.`,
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
      maxOutputTokens: 2400,
    });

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
        scene_objects?: unknown[];
      }>;
      finishing_tips?: string[];
      best_finish_prompt?: string;
    }

    const parsed = parseModelJson<RawBlueprintResponse>(text);
    const itemsDetected: DetectedWasteItem[] = (parsed.items_detected ?? []).map(
      (item, idx) => ({
        id: item.id || `item-${idx + 1}`,
        label: item.label || `Item ${idx + 1}`,
        material: item.material || "Recycled Material",
        dimensions_cm: item.dimensions_cm || "Standard size",
        estimated_weight_g: item.estimated_weight_g ?? 220,
      })
    );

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
      scene_objects: normalizeSceneObjects(
        step.scene_objects ?? body.selectedIdea?.scene_objects,
        itemsDetected
      ),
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
        items_detected: itemsDetected,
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
