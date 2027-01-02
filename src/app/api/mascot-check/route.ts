import { NextResponse } from "next/server";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  normalizeVisualProfile,
  parseModelJson,
} from "@/lib/gemini";
import type {
  MascotCheckResult,
  MascotQuestion,
  MissingAngle,
  StructuralMechanics,
} from "@/types/studio";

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
4) INSPECT STRUCTURAL MECHANICS CAREFULLY (CRITICAL FOR BOXES, LIDS, FLAPS & FOLDING ITEMS):
   - Extract "structureType" (e.g., "folding clamshell mailer", "tuck-top box", "open tray", "hinged lid", "ribbed water bottle").
   - Extract "openingMechanism" (e.g., "front tuck flaps", "top hinged lid", "sliding sleeve", "screw cap", or "unknown" if unclear!).
   - Extract "foldLinesVisible" (array of visible crease/hinge locations, OR "unknown").
   - Extract "uncertainties" (array listing ANY crucial mechanical detail that is unclear, hidden, glued/unfoldable, or ambiguous from the photo!).
5) Ask 3 conversational, engaging, human questions tailored specifically to THIS object (NOT a robotic form!):
   - If "openingMechanism" is "unknown" OR "uncertainties" is non-empty, make Question 1 (id: "mechanics") a crisp, friendly clarification about THAT exact missing mechanical detail! Examples:
     * "Quick check—does this box open from the top like a flap lid, or slide/fold open from the front?"
     * "Are the side flaps glued shut, or can you unfold it flat?"
     Provide 3–4 clear tappable quickReplies covering the realistic options.
   - Otherwise Question 1 (id: "where_use"): Warmly ask WHERE they want to use it or WHO it's for with 3–4 crisp quickReplies.
   - Question 2 (id: "vibe"): Playfully ask what ENERGY/STYLE they want with 3–4 crisp quickReplies (OR ask the second crucial mechanics question if glued vs unfoldable is uncertain!).
   - Question 3 (id: "rough_size"): Weave the quick dimension check naturally & warmly mentioning specifically where to eyeball it on THIS item, with 3–4 numeric cm quickReplies and placeholder.
6) ACTIVE MULTI-VIEW CAPTURE ("missingAngles"):
   - Return 0 to 3 MAX requested shots ONLY when genuinely needed to see hidden geometry/flaps/hinges (e.g., folding/hinged box, clamshell mailer, irregular container, multi-part object).
   - Return [] for simple symmetric items (standard PET water bottle, flat sheet, plain cylinder) OR if ${images.length} >= 3 photos were already uploaded.

Return STRICT JSON ONLY:
{
  "exactName": string,
  "material": string,
  "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "narrow_neck_glass_bottle" | "wide_jar" | "food_tray" | "tin_can" | "cloth" | "footwear_foam" | "other_item" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
  "accent_color": string,
  "dimensions_cm": string,
  "geometry_features": string,
  "structuralMechanics": {
    "structureType": string,
    "openingMechanism": string,
    "foldLinesVisible": string[] | "unknown",
    "uncertainties": string[]
  },
  "missingAngles": [
    {
      "id": string,
      "label": string,
      "reason": string,
      "promptHint": string
    }
  ],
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
      structuralMechanics?: {
        structureType?: string;
        openingMechanism?: string;
        foldLinesVisible?: string[] | string;
        uncertainties?: string[];
      };
      missingAngles?: Array<{
        id?: string;
        label?: string;
        reason?: string;
        promptHint?: string;
      }>;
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

    const rawMech = parsed.structuralMechanics;
    const structuralMechanics: StructuralMechanics | undefined = rawMech
      ? {
          structureType: rawMech.structureType?.trim() || exactName,
          openingMechanism: rawMech.openingMechanism?.trim() || "unknown",
          foldLinesVisible: Array.isArray(rawMech.foldLinesVisible)
            ? rawMech.foldLinesVisible
                .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                .map((s) => s.trim())
                .slice(0, 6)
            : rawMech.foldLinesVisible === "unknown"
              ? "unknown"
              : "unknown",
          uncertainties: Array.isArray(rawMech.uncertainties)
            ? rawMech.uncertainties
                .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                .map((s) => s.trim())
                .slice(0, 4)
            : [],
        }
      : undefined;

    const needsMechanicsClarification =
      Boolean(structuralMechanics) &&
      (structuralMechanics!.openingMechanism.toLowerCase() === "unknown" ||
        structuralMechanics!.uncertainties.length > 0);
    const hasMechanicsQuestion = questions.some(
      (q) =>
        q.id === "mechanics" ||
        /\b(open|flap|lid|hinge|fold|unfold|glued|slide|opening|تفتح|غطاء|جوانب|طي|ملصقة)\b/i.test(
          q.prompt
        )
    );
    if (needsMechanicsClarification && !hasMechanicsQuestion) {
      const topUncertainty = structuralMechanics?.uncertainties[0];
      const mechanicsQ: MascotQuestion =
        language === "ar"
          ? {
              id: "mechanics",
              prompt: topUncertainty
                ? `سؤال سريع عن الشكل: ${topUncertainty}`
                : "سؤال سريع — الصندوق بيفتح من فوق زي غطاء بلسان، ولا بيتفتح ويتفرد من الجنب؟",
              quickReplies: ["غطاء من فوق", "ألسنة من الأمام", "بيُفرد مسطح", "الجوانب ملصقة"],
              placeholder: "أو اشرح طريقة الفتح…",
            }
          : {
              id: "mechanics",
              prompt: topUncertainty
                ? `Quick check — ${topUncertainty}`
                : "Quick check — does this open from the top like a flap lid, or fold/slide open from the front?",
              quickReplies: [
                "Top hinged lid",
                "Front tuck flaps",
                "Unfolds completely flat",
                "Sides glued shut",
              ],
              placeholder: "Or describe how it opens…",
            };
      questions.unshift(mechanicsQ);
      if (questions.length > 3) questions.splice(3);
    }

    const missingAngles: MissingAngle[] =
      images.length >= 3
        ? []
        : (parsed.missingAngles ?? [])
            .filter(
              (a): a is { id?: string; label?: string; reason?: string; promptHint?: string } =>
                Boolean(a && typeof a.label === "string" && a.label.trim())
            )
            .slice(0, 3)
            .map((a, idx) => ({
              id:
                (a.id || a.label || `angle_${idx + 1}`)
                  .toLowerCase()
                  .replace(/[^a-z0-9_]+/g, "_")
                  .slice(0, 32) || `angle_${idx + 1}`,
              label: a.label!.trim(),
              reason:
                a.reason?.trim() ||
                (language === "ar"
                  ? "صورة سريعة من هذه الزاوية توضح التفاصيل المخفية بدقة."
                  : "One quick photo from this angle reveals hidden flaps & depth."),
              promptHint:
                a.promptHint?.trim() ||
                (language === "ar"
                  ? "صوّر هذه الزاوية بوضوح"
                  : "Frame this angle clearly in good light"),
            }));

    const result: MascotCheckResult = {
      exactName,
      material,
      visual_profile,
      accent_color: parsed.accent_color?.trim() || undefined,
      dimensions_cm: parsed.dimensions_cm?.trim() || undefined,
      geometry_features: parsed.geometry_features?.trim() || undefined,
      structuralMechanics,
      missingAngles,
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
