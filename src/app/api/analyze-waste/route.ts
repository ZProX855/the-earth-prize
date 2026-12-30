import { NextResponse } from "next/server";
import { POST as generateBlueprintPost } from "@/app/api/generate-blueprint/route";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  normalizeSceneObjects,
  normalizeVisualProfile,
  parseModelJson,
} from "@/lib/gemini";
import {
  buildUsedOnlyMaterialSpec,
  getCatalogEntryBySlug,
  getPurposeSummaryForEntry,
  IDEA_CATALOG,
  selectTopCatalogCandidates,
} from "@/lib/ideaCatalog";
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

    const catalogSlugIndex = IDEA_CATALOG.map((e) => e.slug).join(", ");

    const langRule =
      language === "ar"
        ? "Write ALL user-facing text in clear Modern Standard Arabic. Keep object labels crisp Arabic (NO underscores)."
        : "Write ALL user-facing text in crisp, concise English. Use clean human labels like 'PET Bottle 1', 'Blue Cap', 'Bent Straw' (NEVER snake_case like plastic_cap_1).";

    const exclusionRule =
      excludeTitles.length > 0
        ? `\nSTRICT EXCLUSION LIST (NEVER repeat or select these slugs/titles): ${excludeTitles.slice(-30).join(" | ")}.`
        : "";

    const systemInstruction = `Lead Circular Design Engineer. ${langRule}
Inspect ALL provided photos carefully. Detect EVERY physical item type separately with EXACT quantity, physical profile, colors, and coin/card-calibrated cm dimensions (Egyptian Pound coin ≈ 2.5 cm diameter, standard card ≈ 8.5×5.4 cm).
NEVER merge distinct item types together (e.g., separate bottles, bent straws, loose bottle caps, open cardboard box).
MATERIAL PHYSICS RULE: You may ONLY use objects physically visible in the photo (strictly IGNORE any calibration coin, reference card, white card, or 8.5×5.4 cm ID/credit card as a build material — use them ONLY for cm scale calibration and do NOT include them in items_detected). Never instruct the user to put water, soil, or liquids inside paper/cardboard. Never hallucinate cylinders, bottles, caps, or straws that are not in the detected items list.
REAL-WORLD FUNCTION RULE: A smooth plastic drinking straw CANNOT wick water upward by capillary action—for planters, use a strip of cotton cloth, string, or paper towel as a wick, OR use a plastic straw strictly as a top-down gravity drip/aeration tube, perch, or frame rod. Every concept MUST have a real, practical everyday use (NEVER suggest decorative-only filler or closed capped bottles sitting inside boxes).
Every idea MUST include "purpose_summary": 1–2 short, practical sentences answering "Why build this?" (e.g., "Holds pens, markers, and scissors upright on your desk without tipping over.").
ALSO extract "material_visual_spec": one concise visual summary of exact raw-material shapes, ridges, bottle base shapes, cap colors, straw bends, and box texture from the photo (e.g. "ribbed clear 600ml PET water bottles with horizontal ridges, blue screw caps, 5-petaloid bottom base, colored bent plastic straws, brown corrugated open kraft cardboard box").
Goal bias: ${goal === "Auto" ? "diverse functional artistry" : goal}. Tool constraint: "${tools.join(", ")}".${exclusionRule}

Suggest 3 UNIQUE, physically feasible concept slugs from our verified catalog ONLY:
${catalogSlugIndex}

Return STRICT COMPACT JSON ONLY:
{
  "material_visual_spec": string,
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
      "slug": string,
      "title": string,
      "description": string,
      "purpose_summary": string
    }
  ]
}`;

    const userPromptText = `Tools: ${tools.join(", ")}. Goal: ${goal}. Language: ${language}. Inspect all ${images.length} photo(s) carefully, list exact quantities/colors/cm sizes, and pick 3 distinct verified catalog slugs.`;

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
      material_visual_spec?: string;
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
        slug?: string;
        title?: string;
        description?: string;
        purpose_summary?: string;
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

    // Exclude ALL scale-reference coins or cards from buildable materials, usedSummary, and leftoverSummary
    const filteredWasteItems = rawDetectedItems.filter(
      (i) =>
        !/calibration|reference\s*card|white\s*card|scale\s*card|8\.5\s*[×x]\s*5\.4|business\s*card|\bcoin\b|pound\s*coin|credit\s*card|بطاقة|عملة|مرجع/i.test(
          `${i.label} ${i.material} ${i.dimensions_cm}`
        )
    );
    const itemsDetected =
      filteredWasteItems.length > 0 ? filteredWasteItems : rawDetectedItems;

    const synthesizedSpec = itemsDetected
      .map((item) => {
        const qty = item.quantity ?? 1;
        const colorHint = item.cap_color
          ? ` with ${item.cap_color} cap`
          : item.accent_color
            ? ` (${item.accent_color})`
            : "";
        return `${qty}x ${item.label}${colorHint}`;
      })
      .join(", ");
    const materialVisualSpec =
      parsed.material_visual_spec?.trim() ||
      synthesizedSpec ||
      "recycled household packaging materials";

    // Score & verify ALL catalog ideas against real detected materials & quantities
    const topCompatible = selectTopCatalogCandidates(itemsDetected, {
      goal,
      excludeTitles,
      limit: 12,
    });
    const compatibleBySlug = new Map(
      topCompatible.map((candidate) => [candidate.entry.slug, candidate])
    );

    const excludeSet = new Set(excludeTitles.map((t) => t.toLowerCase()));
    const chosenCandidates = [] as typeof topCompatible;
    const usedSlugs = new Set<string>();
    const usedArchetypes = new Set<VisualArchetype>();
    const usedCategories = new Set<string>();
    const localizedTextBySlug = new Map<
      string,
      { title?: string; description?: string; purposeSummary?: string }
    >();

    // First honor valid, high-impact, physically compatible, distinct-category slugs returned by the AI
    for (const rawIdea of parsed.ideas ?? []) {
      const slug = rawIdea.slug?.trim().toLowerCase();
      if (!slug) continue;
      const verified = getCatalogEntryBySlug(slug);
      const scored = compatibleBySlug.get(slug);
      if (!verified || !scored) continue;
      // Reject nonsense descriptions (closed/capped bottles sitting inside boxes or decorative-only filler)
      if (
        /closed\s+capped|capped\s+bottle[s]?\s+(?:sitting|placed|inside)|decorative\s+only|no\s+purpose/i.test(
          `${rawIdea.description || ""} ${rawIdea.purpose_summary || ""}`
        )
      ) {
        continue;
      }
      const catKey = verified.category.toLowerCase();
      if (usedSlugs.has(slug) || excludeSet.has(slug)) continue;
      if (usedArchetypes.has(verified.archetype)) continue;
      if (usedCategories.has(catKey)) continue;

      localizedTextBySlug.set(slug, {
        title: rawIdea.title?.trim(),
        description: rawIdea.description?.trim(),
        purposeSummary: rawIdea.purpose_summary?.trim(),
      });
      chosenCandidates.push(scored);
      usedSlugs.add(slug);
      usedArchetypes.add(verified.archetype);
      usedCategories.add(catKey);
      if (chosenCandidates.length >= 3) break;
    }

    // Pass 2: fill remaining slots with highest-scoring distinct-category verified catalog candidates
    for (const candidate of topCompatible) {
      if (chosenCandidates.length >= 3) break;
      const catKey = candidate.entry.category.toLowerCase();
      if (usedSlugs.has(candidate.entry.slug)) continue;
      if (usedArchetypes.has(candidate.entry.archetype)) continue;
      if (usedCategories.has(catKey)) continue;
      chosenCandidates.push(candidate);
      usedSlugs.add(candidate.entry.slug);
      usedArchetypes.add(candidate.entry.archetype);
      usedCategories.add(catKey);
    }

    // Pass 3: fill remaining slots with highest-scoring distinct archetypes
    for (const candidate of topCompatible) {
      if (chosenCandidates.length >= 3) break;
      if (usedSlugs.has(candidate.entry.slug)) continue;
      if (usedArchetypes.has(candidate.entry.archetype)) continue;
      chosenCandidates.push(candidate);
      usedSlugs.add(candidate.entry.slug);
      usedArchetypes.add(candidate.entry.archetype);
    }

    // Pass 3 if fewer than 3 distinct archetypes are compatible for tiny single-material sets
    for (const candidate of topCompatible) {
      if (chosenCandidates.length >= 3) break;
      if (usedSlugs.has(candidate.entry.slug)) continue;
      chosenCandidates.push(candidate);
      usedSlugs.add(candidate.entry.slug);
    }

    const ideas = chosenCandidates.slice(0, 3).map((candidate, idx) => {
      const entry = candidate.entry;
      const aiCopy = localizedTextBySlug.get(entry.slug);
      const useLocalizedCopy = language === "ar" && Boolean(aiCopy?.title);
      const title = useLocalizedCopy ? aiCopy!.title! : entry.title;
      const description = useLocalizedCopy
        ? aiCopy?.description || entry.shortDescription
        : entry.shortDescription;
      const difficulty: "Easy" | "Medium" | "Hard" =
        entry.maxComplexity === "hard"
          ? "Hard"
          : entry.maxComplexity === "medium"
            ? "Medium"
            : "Easy";

      // STRICTLY USED-ONLY spec — NEVER pass leftoverMaterials or full photo inventory into image prompts!
      const usedOnlySpec = buildUsedOnlyMaterialSpec(
        candidate.usedMaterials,
        itemsDetected
      );

      return {
        id: `idea-${entry.slug}-${idx + 1}`,
        slug: entry.slug,
        seed_id: entry.slug,
        category: entry.category,
        title,
        description,
        purposeSummary: getPurposeSummaryForEntry(entry, aiCopy?.purposeSummary),
        visual_archetype: entry.archetype,
        difficulty,
        estimated_time_min: entry.estimatedMinutes,
        waste_diverted_g: entry.wasteDivertedG,
        co2_prevented_g: entry.co2PreventedG,
        visual_prompt: usedOnlySpec
          ? `Parts strictly used: ${usedOnlySpec}. ${entry.sketchPrompt}`
          : entry.sketchPrompt,
        fallback_image: entry.sketchImage,
        sketchImage: entry.sketchImage,
        realisticImage: entry.realisticImage,
        usedSummary: candidate.usedSummary,
        leftoverSummary: candidate.leftoverSummary,
        materialTags: Object.keys(entry.minMaterials),
        materialVisualSpec: usedOnlySpec || undefined,
        scene_objects: normalizeSceneObjects(undefined, itemsDetected),
      };
    });

    return NextResponse.json({
      fallback: false,
      material_visual_spec: materialVisualSpec,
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
