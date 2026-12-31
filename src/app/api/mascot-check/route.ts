import { NextResponse } from "next/server";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  normalizeVisualProfile,
  parseModelJson,
} from "@/lib/gemini";
import type { MascotCheckResult, MascotQuestion } from "@/types/studio";

export const maxDuration = 45;

interface MascotCheckRequestBody {
  images?: ImageInput[];
  language?: "en" | "ar";
}

function buildFallbackCheck(language: "en" | "ar"): MascotCheckResult {
  if (language === "ar") {
    return {
      exactName: "عنصر معاد تدويره",
      material: "مادة غير محددة بعد",
      visual_profile: "other_item",
      hasCoinOrCard: false,
      reaction:
        "وصلتني الصورة! خليني أسألك بسرعة عن المقاسات الحقيقية علشان نصمم حاجة متقاسة بالملي.",
      questions: [
        {
          id: "length_cm",
          prompt: "الطول التقريبي كام سم؟ (من أبعد طرف لأبعد طرف)",
          quickReplies: ["15 cm", "22 cm", "26 cm", "30 cm"],
          placeholder: "مثال: 26 cm",
        },
        {
          id: "width_cm",
          prompt: "العرض التقريبي كام سم؟ (من أعرض جزء بالعرض)",
          quickReplies: ["8 cm", "10 cm", "15 cm", "20 cm"],
          placeholder: "مثال: 10 cm",
        },
        {
          id: "height_cm",
          prompt: "الارتفاع أو العمق كام سم؟ (من الأرض لأعلى حافة)",
          quickReplies: ["3 cm", "6 cm", "10 cm", "15 cm"],
          placeholder: "مثال: 6 cm",
        },
      ],
    };
  }

  return {
    exactName: "Recycled Item",
    material: "Household material",
    visual_profile: "other_item",
    hasCoinOrCard: false,
    reaction:
      "Got it! Respect for not tossing this — let me grab 3 quick measurements so the cuts actually fit.",
    questions: [
      {
        id: "length_cm",
        prompt: "Rough length in cm? (end to end, longest side)",
        quickReplies: ["15 cm", "22 cm", "26 cm", "30 cm"],
        placeholder: "e.g. 26 cm",
      },
      {
        id: "width_cm",
        prompt: "Rough width in cm? (across the widest part)",
        quickReplies: ["8 cm", "10 cm", "15 cm", "20 cm"],
        placeholder: "e.g. 10 cm",
      },
      {
        id: "height_cm",
        prompt: "Rough height/depth in cm? (from floor to top rim)",
        quickReplies: ["3 cm", "6 cm", "10 cm", "15 cm"],
        placeholder: "e.g. 6 cm",
      },
    ],
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as MascotCheckRequestBody;
    const language = body.language === "ar" ? "ar" : "en";
    const images = Array.isArray(body.images) ? body.images : [];

    if (images.length === 0) {
      return NextResponse.json({ error: "Missing uploaded photo(s)." }, { status: 400 });
    }

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      return NextResponse.json(buildFallbackCheck(language));
    }

    const langRule =
      language === "ar"
        ? "Write exactName, material, reaction, and all questions/quickReplies in warm, playful, everyday Arabic (Egyptian-friendly neutral style)."
        : "Write exactName, material, reaction, and all questions/quickReplies in warm, witty, everyday Grade 6-8 English.";

    const systemInstruction = `You are a charming, witty eco-bot companion inside an upcycling studio. ${langRule}
Inspect the user's photo(s) closely:
1) Identify the ACTUAL object honestly — e.g., "Blue Perforated EVA Foam Clog (Crocs-style)", "Clear 600ml PET Water Bottle", "Open Corrugated Kraft Box", "Black Thermoformed Takeout Tray", "Chipped Ceramic Mug".
   - NEVER call a shoe/clog/slipper/mug/toy a "PET bottle" or "cardboard box"!
2) Ignore any nearby coin (Egyptian 1 EGP = 25.0 mm) or bank card (8.5 x 5.4 cm) when naming the main item, just note "hasCoinOrCard": true/false.
3) Write "reaction": ONE short, playful, slightly humorous, eco-encouraging comic-bubble line reacting specifically to THIS object (max 22 words!).
   - Example for a slipper/clog: "Are you kidding me—a slipper? Okay, respect for not tossing it! I can actually turn this into something cool."
   - Example for a food tray: "Takeout tray saved from the bin! Thin plastic, big potential—let's make it earn a second life."
4) Ask EXACTLY 3 SHORT, crystal-clear DIMENSION questions tailored specifically to THIS object — explaining naturally WHERE to measure from:
   - Question 1 (id: "length_cm"): **Length** (e.g., for a Crocs/clog: "How long from the tip of the toe to the back of the heel?"; for a tray: "How long across the longest side?").
   - Question 2 (id: "width_cm"): **Width** (e.g., for a clog: "How wide across the widest part of the sole?"; for a bottle: "How wide across the bottom circle?").
   - Question 3 (id: "height_cm"): **Height / Depth** (e.g., for a clog: "How tall is the rim from floor to top edge?"; for a tray: "How deep from bottom floor to top rim?").
   - Give 3–4 realistic numeric cm quick-reply estimates (e.g. ["22 cm", "25 cm", "27 cm", "29 cm"]) AND a helpful "placeholder" (e.g. "e.g. 26 cm").

Return STRICT JSON ONLY:
{
  "exactName": string,
  "material": string,
  "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "wide_jar" | "food_tray" | "tin_can" | "cloth" | "footwear_foam" | "other_item" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
  "accent_color": string,
  "dimensions_cm": string,
  "geometry_features": string,
  "hasCoinOrCard": boolean,
  "reaction": string,
  "questions": [
    {
      "id": string,
      "prompt": string,
      "quickReplies": string[],
      "placeholder": string
    }
  ]
}`;

    const userText = `Identify the real item in these ${images.length} photo(s), give a short playful eco-bot reaction, and ask 2-3 smart quick questions.`;

    const parts = [
      { text: userText },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType || "image/jpeg",
          data: cleanBase64(img.base64),
        },
      })),
    ];

    const { text } = await generateStructuredJsonWithFailover({
      geminiKey,
      systemInstruction,
      userText,
      images,
      parts,
      maxOutputTokens: 750,
      temperature: 0.75,
    });

    interface RawMascotCheck {
      exactName?: string;
      material?: string;
      visual_profile?: string;
      accent_color?: string;
      dimensions_cm?: string;
      geometry_features?: string;
      hasCoinOrCard?: boolean;
      reaction?: string;
      questions?: Array<{
        id?: string;
        prompt?: string;
        quickReplies?: string[];
        placeholder?: string;
      }>;
    }

    const parsed = parseModelJson<RawMascotCheck>(text);
    const exactName = parsed.exactName?.trim() || "Recycled Item";
    const material = parsed.material?.trim() || "Household material";
    const visual_profile = normalizeVisualProfile(
      parsed.visual_profile,
      exactName,
      material
    );
    const questions: MascotQuestion[] = (parsed.questions ?? [])
      .filter((q) => q?.prompt?.trim())
      .slice(0, 3)
      .map((q, idx) => ({
        id: q.id?.trim() || `q-${idx + 1}`,
        prompt: q.prompt!.trim(),
        quickReplies: Array.isArray(q.quickReplies)
          ? q.quickReplies
              .map((r) => (typeof r === "string" ? r.trim() : ""))
              .filter(Boolean)
              .slice(0, 4)
          : [],
        placeholder: q.placeholder?.trim() || undefined,
      }));

    const result: MascotCheckResult = {
      exactName,
      material,
      visual_profile,
      accent_color: parsed.accent_color?.trim() || undefined,
      dimensions_cm: parsed.dimensions_cm?.trim() || undefined,
      geometry_features: parsed.geometry_features?.trim() || undefined,
      hasCoinOrCard: Boolean(parsed.hasCoinOrCard),
      reaction:
        parsed.reaction?.trim() ||
        buildFallbackCheck(language).reaction,
      questions:
        questions.length > 0
          ? questions
          : buildFallbackCheck(language).questions,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error(
      "[mascot-check] fallback triggered:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(buildFallbackCheck("en"));
  }
}
