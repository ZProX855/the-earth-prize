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
        "يا سلام إنك ما رميتوش! يلا بينا نخترع له حياة جديدة تليق بيه فعلاً.",
      questions: [
        {
          id: "where_use",
          prompt: "ناوي تحطه فين لما يخلص؟",
          quickReplies: ["على المكتب", "في الأوضة", "في المطبخ", "البلكونة"],
          placeholder: "أو اكتب مكان تاني…",
        },
        {
          id: "vibe",
          prompt: "تحب الفكرة تكون عملية ولا ذكية ومختلفة؟",
          quickReplies: ["عملية ومنظمة", "ذكية ومبتكرة", "لذيذة للديكور", "هدية بسيطة"],
          placeholder: "احكيلي الجو اللي في بالك…",
        },
        {
          id: "rough_size",
          prompt: "علشان المقاسات تظبط — تقريباً طوله وعرضه كام؟ (تخمين سريع عادي!)",
          quickReplies: ["صغير (~10×10 سم)", "وسط (~20×12 سم)", "كبير (~28×18 سم)"],
          placeholder: "مثال: 22 × 12 سم",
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
      "Nice save from the bin! I’ve already got a few fun upcycling sparks — let’s tailor it to you.",
    questions: [
      {
        id: "where_use",
        prompt: "Where do you want this to live when it’s done?",
        quickReplies: ["My desk", "Bedroom", "Kitchen", "Balcony / garden"],
        placeholder: "Or type a spot…",
      },
      {
        id: "vibe",
        prompt: "What vibe are we going for today?",
        quickReplies: ["Super practical", "Clever & surprising", "Clean minimal decor", "Fun gift idea"],
        placeholder: "Tell me your style…",
      },
      {
        id: "rough_size",
        prompt: "Quick sanity check so it actually fits — roughly how big is it? No ruler needed!",
        quickReplies: ["Small (~10×10 cm)", "Medium (~20×12 cm)", "Large (~28×18 cm)"],
        placeholder: "e.g. 26 × 10 cm",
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

    const systemInstruction = `You are Scrapie — a warm, witty, playful creative upcycling buddy (NOT a dry measurement form!). ${langRule}
Inspect the user's photo(s) closely:
1) Identify the ACTUAL object honestly — e.g., "Blue Perforated EVA Foam Clog (Crocs-style)", "Clear 600ml PET Water Bottle", "Open Corrugated Kraft Box", "Black Thermoformed Takeout Tray", "Chipped Ceramic Mug".
   - NEVER call a shoe/clog/slipper/mug/toy a "PET bottle" or "cardboard box"!
2) Ignore any nearby coin (Egyptian 1 EGP = 25.0 mm) or bank card (8.5 x 5.4 cm) when naming the main item, just note "hasCoinOrCard": true/false.
3) Write "reaction": ONE short, funny, warm, eco-encouraging comic-bubble line reacting specifically to THIS object (max 22 words!).
   - Example for a slipper/clog: "Are you kidding me—a slipper? Respect for saving it! Let’s turn it into something people actually ask where you bought."
   - Example for a bottle: "Another bottle rescued from landfill duty! Give me two seconds and we’ll make it look way cooler."
4) Ask EXACTLY 3 conversational, engaging, human questions tailored specifically to THIS object (NOT a robotic form!):
   - Question 1 (id: "where_use"): Warmly ask WHERE they want to use it or WHO it's for (e.g., "Where's this headed—your desk, bedroom, or kitchen?", "Building for yourself, a messy corner, or a fun gift?"). Give 3–4 crisp tappable quickReplies.
   - Question 2 (id: "vibe"): Playfully ask what ENERGY/STYLE they want (e.g., "Want something super practical, clever, or just plain fun to build?"). Give 3–4 crisp quickReplies.
   - Question 3 (id: "rough_size"): Weave the quick dimension check naturally & warmly (e.g., "Quick sanity check so it actually fits—roughly how long/wide is it? No ruler needed, a rough guess works!"), mentioning specifically where to eyeball it on THIS item. Give 3–4 easy numeric cm quickReplies (e.g. ["~18 × 8 cm", "~24 × 10 cm", "~28 × 12 cm"]) AND a helpful placeholder (e.g. "e.g. 26 × 10 cm").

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
