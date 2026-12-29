import { NextResponse } from "next/server";
import { POST as generateBlueprintPost } from "@/app/api/generate-blueprint/route";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  normalizeSceneObjects,
  parseModelJson,
} from "@/lib/gemini";
import type { DetectedWasteItem } from "@/types/studio";

export const maxDuration = 60;

interface AnalyzeRequestBody {
  images?: ImageInput[];
  imageBase64?: string;
  mimeType?: string;
  tools?: string[];
  goal?: string;
  language?: "en" | "ar";
  mode?: "ideas" | "blueprint";
  selectedIdea?: {
    id: string;
    title: string;
    description: string;
  };
  excludeTitles?: string[];
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const body = JSON.parse(rawBody) as AnalyzeRequestBody;

    if (body.mode === "blueprint") {
      return generateBlueprintPost(
        new Request(req.url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: rawBody,
        })
      );
    }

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

    const excludeTitles = Array.isArray(body.excludeTitles)
      ? body.excludeTitles
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
      : [];

    const langRule =
      language === "ar"
        ? "Write ALL user-facing text in clear Modern Standard Arabic. Keep object labels crisp and short."
        : "Write ALL user-facing text in crisp, concise English.";

    const exclusionRule =
      excludeTitles.length > 0
        ? `\nEXCLUDE these titles (invent 3 completely NEW concepts): ${excludeTitles.join(" | ")}.`
        : "";

    const systemInstruction = `Lead Circular Design Engineer. ${langRule}
Inspect all photo(s). Detect EVERY visible material item (including small straws, caps) and calibrate cm dimensions using any visible coin/card or standard realistic cm.
Propose EXACTLY 3 distinct, practical upcycling concepts using ONLY: ${tools.join(", ")} (Goal: ${goal === "Auto" ? "best functional & aesthetic fit" : goal}).${exclusionRule}
Keep each description crisp (1-2 short sentences, ~18 words).
Return STRICT COMPACT JSON ONLY (ideas length MUST be 3, each with its distinct arranged assembly scene_objects on a 1000x1000 canvas):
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
          "is_cut": boolean
        }
      ]
    }
  ]
}
Keep scene_objects x,y within 220..780 and vary the arrangement, rotation, cut heights, and accent_wrap across the 3 concepts so each looks visually distinct.`;

    const parts = [
      {
        text: `Tools: ${tools.join(", ")}. Goal: ${goal}. Language: ${language}. Return 3 distinct styled upcycling concepts JSON.`,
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
      maxOutputTokens: 2048,
    });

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
        scene_objects?: unknown[];
      }>;
    }

    const parsed = parseModelJson<RawIdeasResponse>(text);
    const itemsDetected: DetectedWasteItem[] = (parsed.items_detected ?? []).map(
      (item, idx) => ({
        id: item.id || `item-${idx + 1}`,
        label: item.label || `Item ${idx + 1}`,
        material: item.material || "Recycled Material",
        dimensions_cm: item.dimensions_cm || "Standard size",
        estimated_weight_g: item.estimated_weight_g ?? 220,
      })
    );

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
        visual_prompt: title,
        fallback_image: "/images/market-denim-organizer.jpg",
        scene_objects: normalizeSceneObjects(idea.scene_objects, itemsDetected),
      };
    });

    return NextResponse.json({
      fallback: false,
      items_detected: itemsDetected,
      safety_status: {
        is_safe: parsed.safety_status?.is_safe ?? true,
        badge: parsed.safety_status?.badge || "Safety Checked",
        warning:
          parsed.safety_status?.warning ||
          "Smooth cut rims and keep away from food or heat.",
      },
      ideas,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to analyze waste photos.";
    console.error("[analyze-waste] error:", message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
