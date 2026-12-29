import { NextResponse } from "next/server";
import { POST as generateBlueprintPost } from "@/app/api/generate-blueprint/route";
import { resolveConceptVisualUrl } from "@/lib/conceptVisuals";
import {
  ALL_ARCHETYPES,
  CARDBOARD_ARCHETYPES,
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  inferArchetypeFromTitle,
  inferCardboardArchetypeFromText,
  isCardboardOnlyInventory,
  normalizeSceneObjects,
  normalizeVisualProfile,
  parseModelJson,
} from "@/lib/gemini";
import {
  CARDBOARD_ONLY_SEEDS,
  ENRICHED_IDEA_SEEDS,
  sampleCardboardOnlySeeds,
  sampleDistinctSeeds,
} from "@/lib/ideaSeeds";
import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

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
    visual_archetype?: VisualArchetype;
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

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!geminiKey && !openRouterKey) {
      return NextResponse.json(
        { fallback: true, message: "Vision API keys not configured." },
        { status: 200 }
      );
    }

    const excludeTitles = Array.isArray(body.excludeTitles)
      ? body.excludeTitles
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
      : [];

    const sampledSeeds = sampleDistinctSeeds(excludeTitles, 3);
    const cardboardSeeds = sampleCardboardOnlySeeds(excludeTitles, 3);

    const bottlePoolBlock = sampledSeeds
      .map(
        (seed, idx) =>
          `Multi-Material Slot ${idx + 1} -> Category: "${seed.category}" | Inspiration ("${seed.title}", direction: ${seed.promptHint}) | visual_archetype: "${seed.archetype}"`
      )
      .join("\n");

    const cardboardPoolBlock = cardboardSeeds
      .map(
        (seed, idx) =>
          `Cardboard-Only Slot ${idx + 1} -> Category: "${seed.category}" | Inspiration ("${seed.title}", direction: ${seed.promptHint}) | visual_archetype: "${seed.archetype}"`
      )
      .join("\n");

    const langRule =
      language === "ar"
        ? "Write ALL user-facing text in clear Modern Standard Arabic. Keep object labels crisp Arabic (NO underscores)."
        : "Write ALL user-facing text in crisp, concise English. Use clean human labels like 'PET Bottle 1', 'Blue Cap', 'Bent Straw' (NEVER snake_case like plastic_cap_1).";

    const exclusionRule =
      excludeTitles.length > 0
        ? `\nSTRICT EXCLUSION LIST (NEVER repeat or closely paraphrase these): ${excludeTitles.slice(-24).join(" | ")}.`
        : "";

    const systemInstruction = `Lead Circular Design Engineer. ${langRule}
Inspect ALL provided photos carefully. Detect EVERY physical item type separately with EXACT quantity, physical profile, colors, and coin/card-calibrated cm dimensions (Egyptian Pound coin ≈ 2.5 cm diameter, standard card ≈ 8.5×5.4 cm).
NEVER merge distinct item types together (e.g., separate bottles, bent straws, loose bottle caps, open cardboard box).
MATERIAL PHYSICS RULE: You may ONLY use objects physically visible in the photo (ignore the calibration coin as a build material — it is strictly for cm scale). Never instruct the user to put water, soil, or liquids inside paper/cardboard. Never hallucinate cylinders, bottles, caps, or straws that are not in the detected items list.
INVENT EXACTLY 3 fresh, stylish, genuinely useful non-cliché designs using ONLY the detected photo items and tool constraint "${tools.join(", ")}" (User Goal bias: ${goal === "Auto" ? "diverse functional artistry" : goal}).${exclusionRule}

CHOOSE SEED POOL STRICTLY BASED ON DETECTED MATERIALS:
- IF THE PHOTO CONTAINS ONLY CARDBOARD / PAPER / KRAFT BOX BLANKS (ZERO bottles, ZERO caps, ZERO straws):
  Pick ONLY from CARDBOARD-ONLY POOL below (folded dry paper/cardboard craft — zero cylinders, zero water, zero planters) and use ONLY cardboard archetypes ("cardboard_desk_tray", "cardboard_phone_stand", "cardboard_mail_pocket", "cardboard_magazine_holder", "cardboard_cable_box", "cardboard_acoustic_amplifier"):
${cardboardPoolBlock}
- OTHERWISE (photo has bottles, jars, caps, straws, or mixed waste):
  Adapt creatively from MULTI-MATERIAL POOL below using 3 DIFFERENT archetypes:
${bottlePoolBlock}

CRITICAL ARCHETYPE RULE: Each of the 3 concepts MUST use a DIFFERENT visual_archetype from: "desk_caddy", "self_watering_planter", "cap_mosaic", "cable_spool", "drawer_divider", "vertical_planter", "garden_spinner", "kinetic_mobile", "bird_feeder", "lamp_diffuser", "cardboard_desk_tray", "cardboard_phone_stand", "cardboard_mail_pocket", "cardboard_magazine_holder", "cardboard_cable_box", "cardboard_acoustic_amplifier".
Return STRICT COMPACT JSON ONLY:
{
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
  "safety_status": { "is_safe": boolean, "badge": string, "warning": string },
  "ideas": [
    {
      "id": string,
      "seed_id": string,
      "category": string,
      "title": string,
      "description": string,
      "visual_archetype": "desk_caddy" | "self_watering_planter" | "cap_mosaic" | "cable_spool" | "drawer_divider" | "vertical_planter" | "garden_spinner" | "kinetic_mobile" | "bird_feeder" | "lamp_diffuser" | "cardboard_desk_tray" | "cardboard_phone_stand" | "cardboard_mail_pocket" | "cardboard_magazine_holder" | "cardboard_cable_box" | "cardboard_acoustic_amplifier",
      "difficulty": "Easy" | "Medium" | "Hard",
      "estimated_time_min": number,
      "waste_diverted_g": number,
      "co2_prevented_g": number
    }
  ]
}`;

    const userPromptText = `Tools: ${tools.join(", ")}. Goal: ${goal}. Language: ${language}. Inspect all ${images.length} photo(s) carefully and generate 3 distinct concepts aligned with Concept Slots 1, 2, and 3 (using seed_id from each slot).`;

    const parts = [
      { text: userPromptText },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType || "image/jpeg",
          data: cleanBase64(img.base64),
        },
      })),
    ];

    const { text } = await generateStructuredJsonWithFailover({
      geminiKey,
      openRouterKey,
      systemInstruction,
      userText: userPromptText,
      images,
      parts,
      maxOutputTokens: 2400,
      temperature: 0.9,
    });

    interface RawIdeasResponse {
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
      safety_status?: {
        is_safe?: boolean;
        badge?: string;
        warning?: string;
      };
      ideas?: Array<{
        id?: string;
        seed_id?: string;
        category?: string;
        title?: string;
        description?: string;
        visual_archetype?: string;
        difficulty?: "Easy" | "Medium" | "Hard";
        estimated_time_min?: number;
        waste_diverted_g?: number;
        co2_prevented_g?: number;
      }>;
    }

    const parsed = parseModelJson<RawIdeasResponse>(text);
    const rawDetectedItems: DetectedWasteItem[] = (parsed.items_detected ?? []).map(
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

    // Exclude scale-reference coin or card from build materials
    const filteredWasteItems = rawDetectedItems.filter(
      (i) =>
        !/calibration|\bcoin\b|pound\s*coin|credit\s*card|بطاقة|عملة/i.test(
          `${i.label} ${i.material}`
        )
    );
    const itemsDetected =
      filteredWasteItems.length > 0 ? filteredWasteItems : rawDetectedItems;

    // Strictly guarantee physics compatibility + 3 UNIQUE titles + 3 UNIQUE visual_archetype values
    const cardboardOnly = isCardboardOnlyInventory(itemsDetected);
    const impossibleForCardboard =
      /\b(water|liquid|hydro|planter|soil|basin|reservoir|cylinder|bottle|cap|straw|wick|sprinkler|vase|feeder|spinner|lantern|lamp)\b|مائي|ماء|تربة|أسطوانة|زجاجة|شفاط|مصباح/i;

    const usedTitles = new Set<string>();
    const usedArchetypes = new Set<VisualArchetype>();
    const fullSeedBank = cardboardOnly ? CARDBOARD_ONLY_SEEDS : ENRICHED_IDEA_SEEDS;
    const activeSeedPool = [
      ...(cardboardOnly ? cardboardSeeds : sampledSeeds),
      ...fullSeedBank,
    ];
    const allowedFallbackArchetypes = cardboardOnly
      ? CARDBOARD_ARCHETYPES
      : ALL_ARCHETYPES.filter((a) => !CARDBOARD_ARCHETYPES.includes(a));

    const ideas = (parsed.ideas ?? []).slice(0, 3).map((idea, idx) => {
      const pickUnusedSeed = () =>
        activeSeedPool.find(
          (s) =>
            !usedTitles.has(s.title.trim().toLowerCase()) &&
            !usedArchetypes.has(s.archetype)
        ) ??
        activeSeedPool.find((s) => !usedTitles.has(s.title.trim().toLowerCase())) ??
        activeSeedPool[idx % activeSeedPool.length];

      let chosenSeed = pickUnusedSeed();
      let title = (idea.title || "").trim();
      let description = (idea.description || "").trim();

      const needsReplacement =
        !title ||
        usedTitles.has(title.toLowerCase()) ||
        (cardboardOnly && impossibleForCardboard.test(`${title} ${description}`));

      if (needsReplacement) {
        chosenSeed = pickUnusedSeed();
        title = chosenSeed.title;
        description = chosenSeed.promptHint;
      }

      let archetype = cardboardOnly
        ? inferCardboardArchetypeFromText(`${title} ${description}`)
        : inferArchetypeFromTitle(`${title} ${description}`, idea.visual_archetype, itemsDetected);

      if (usedArchetypes.has(archetype)) {
        const nextUnused = allowedFallbackArchetypes.find((a) => !usedArchetypes.has(a));
        if (nextUnused) archetype = nextUnused;
      }

      usedTitles.add(title.trim().toLowerCase());
      usedArchetypes.add(archetype);

      return {
        id: idea.id || `idea-${idx + 1}`,
        seed_id: idea.seed_id || chosenSeed.id,
        category: idea.category || chosenSeed.category,
        title,
        description: description || chosenSeed.promptHint,
        visual_archetype: archetype,
        difficulty: idea.difficulty || "Easy",
        estimated_time_min: idea.estimated_time_min ?? 15,
        waste_diverted_g: idea.waste_diverted_g ?? 420,
        co2_prevented_g: idea.co2_prevented_g ?? 1100,
        visual_prompt: title,
        fallback_image: resolveConceptVisualUrl(
          archetype,
          itemsDetected,
          undefined,
          title,
          idx
        ),
        scene_objects: normalizeSceneObjects(undefined, itemsDetected),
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
