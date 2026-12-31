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
  normalizeMaterialCounts,
  selectTopCatalogCandidates,
} from "@/lib/ideaCatalog";
import {
  buildIdeaAnalysisSkillPrompt,
  buildLockedPartSpec,
  isLazyOrTrivialIdea,
} from "@/lib/skills/circularEngineeringSkill";
import {
  calibrateDetectedItemsFromCoin,
  isPhysicallyFeasibleForItems,
  type RawCalibrationPayload,
} from "@/lib/vision/calibration";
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
    if (!geminiKey) {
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

    const catalogSlugIndex = IDEA_CATALOG.filter(
      (e) =>
        !isLazyOrTrivialIdea({
          slug: e.slug,
          title: e.title,
          description: e.shortDescription,
        })
    )
      .map((e) => e.slug)
      .join(", ");

    const langRule =
      language === "ar"
        ? "Write ALL user-facing text in clear Modern Standard Arabic. Keep object labels crisp Arabic (NO underscores)."
        : "Write ALL user-facing text in crisp, concise English. Use clean human labels like 'PET Bottle 1', 'Blue Cap', 'Bent Straw' (NEVER snake_case like plastic_cap_1).";

    const skillBlock = buildIdeaAnalysisSkillPrompt({
      goal,
      tools,
      excludeTitles,
    });

    const systemInstruction = `Lead Circular Design Engineer. ${langRule}
Inspect ALL provided photos carefully:
1) Detect the reference coin or card FIRST: Egyptian 1 EGP coin = 25.0 mm (2.5 cm diameter), standard card = 8.5 x 5.4 cm.
2) Measure the coin diameter in pixels vs. the main object's pixel bounding box (w, h) to compute TRUE width_cm x height_cm (length) x depth_cm BEFORE suggesting any concept!
3) Describe the exact physical shape in "geometry_features" (e.g. "1 single open matte black rectangular food tray with rounded corners, flat waffle-textured bottom, NO built-in 4-grid compartments"). NEVER merge distinct item types.
${skillBlock}
Every idea MUST use Grade 6-8 everyday English and include "purpose_summary": 1 short, fresh practical benefit sentence answering "Why build this?" (NEVER repeat the description!).

Suggest 3 UNIQUE, physically feasible concept slugs from our verified catalog ONLY:
${catalogSlugIndex}

Return STRICT COMPACT JSON ONLY:
{
  "calibration": {
    "reference_type": "egp_1_coin" | "card" | "estimated",
    "coin_diameter_px": number,
    "card_width_px": number,
    "object_bbox_px": { "w": number, "h": number },
    "width_cm": number,
    "length_cm": number,
    "height_cm": number
  },
  "material_visual_spec": string,
  "items_detected": [
    {
      "id": string,
      "label": string,
      "quantity": number,
      "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "wide_jar" | "food_tray" | "tin_can" | "cloth" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
      "material": string,
      "geometry_features": string,
      "dimensions_cm": string,
      "width_cm": number,
      "height_cm": number,
      "depth_cm": number,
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
      systemInstruction,
      userText: userPromptText,
      images,
      parts,
      maxOutputTokens: 2400,
      temperature: 0.9,
    });

    interface RawIdeasResponse {
      calibration?: RawCalibrationPayload;
      material_visual_spec?: string;
      items_detected?: Array<{
        id?: string;
        label?: string;
        quantity?: number;
        visual_profile?: string;
        material?: string;
        geometry_features?: string;
        dimensions_cm?: string;
        width_cm?: number;
        height_cm?: number;
        depth_cm?: number;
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
        const d = Number(item.depth_cm);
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
          geometry_features: item.geometry_features?.trim() || undefined,
          dimensions_cm:
            item.dimensions_cm ||
            (Number.isFinite(w) && Number.isFinite(h)
              ? Number.isFinite(d) && d > 0
                ? `${w} × ${h} × ${d} cm`
                : `${w} × ${h} cm`
              : "Standard size"),
          width_cm: Number.isFinite(w) && w > 0 ? w : undefined,
          height_cm: Number.isFinite(h) && h > 0 ? h : undefined,
          depth_cm: Number.isFinite(d) && d > 0 ? d : undefined,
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
    const uncalibratedItems =
      filteredWasteItems.length > 0 ? filteredWasteItems : rawDetectedItems;
    const { items: itemsDetected, calibrated } = calibrateDetectedItemsFromCoin(
      uncalibratedItems,
      parsed.calibration
    );

    const synthesizedSpec = buildLockedPartSpec(
      itemsDetected,
      parsed.material_visual_spec
    );
    const materialVisualSpec =
      synthesizedSpec ||
      parsed.material_visual_spec?.trim() ||
      "standard 600ml clear PET bottle with horizontal ribs and screw cap";

    // Score & verify ALL catalog ideas against real detected materials & quantities
    // Enforces strict requiredMaterials ⊆ detectedMaterials (zero wrong-material ideas!)
    const detectedCounts = normalizeMaterialCounts(itemsDetected);
    const hasPetBottle = (detectedCounts.pet_bottle ?? 0) > 0;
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

    // Build balanced 3-concept mix: 1 concept using ONLY user's item(s) + 2 higher-value concepts
    // (multiple identical units or 1–2 common household extras), keeping distinct categories/archetypes.
    const soloBucket: typeof topCompatible = [];
    const extraBucket: typeof topCompatible = [];

    // Collect valid AI-selected candidates first
    for (const rawIdea of parsed.ideas ?? []) {
      const slug = rawIdea.slug?.trim().toLowerCase();
      if (!slug) continue;
      const verified = getCatalogEntryBySlug(slug);
      const scored = compatibleBySlug.get(slug);
      if (!verified || !scored) continue;
      if (
        !hasPetBottle &&
        /\b(pet\s*bottle|bottle)\b/i.test(
          `${rawIdea.title || ""} ${rawIdea.description || ""} ${slug}`
        )
      ) {
        continue;
      }
      if (
        isLazyOrTrivialIdea({
          slug,
          title: rawIdea.title,
          description: rawIdea.description,
          purposeSummary: rawIdea.purpose_summary,
        }) ||
        !isPhysicallyFeasibleForItems(
          `${slug} ${rawIdea.title || ""} ${rawIdea.description || ""}`,
          itemsDetected
        )
      ) {
        continue;
      }
      if (excludeSet.has(slug)) continue;

      localizedTextBySlug.set(slug, {
        title: rawIdea.title?.trim(),
        description: rawIdea.description?.trim(),
        purposeSummary: rawIdea.purpose_summary?.trim(),
      });
      if (scored.requiresExtra) {
        extraBucket.push(scored);
      } else {
        soloBucket.push(scored);
      }
    }

    // Append catalog-ranked compatible items as fallbacks
    for (const candidate of topCompatible) {
      if (candidate.requiresExtra) {
        if (!extraBucket.some((c) => c.entry.slug === candidate.entry.slug)) {
          extraBucket.push(candidate);
        }
      } else {
        if (!soloBucket.some((c) => c.entry.slug === candidate.entry.slug)) {
          soloBucket.push(candidate);
        }
      }
    }

    const pushUnique = (
      pool: typeof topCompatible,
      maxCount: number,
      requireUniqueCategory: boolean,
      requireUniqueArchetype: boolean
    ) => {
      for (const candidate of pool) {
        if (chosenCandidates.length >= maxCount) break;
        const slug = candidate.entry.slug;
        const catKey = candidate.entry.category.toLowerCase();
        if (usedSlugs.has(slug)) continue;
        if (requireUniqueArchetype && usedArchetypes.has(candidate.entry.archetype)) continue;
        if (requireUniqueCategory && usedCategories.has(catKey)) continue;
        chosenCandidates.push(candidate);
        usedSlugs.add(slug);
        usedArchetypes.add(candidate.entry.archetype);
        usedCategories.add(catKey);
      }
    };

    // Slot 1: top solo-item build (✓ Uses only your item)
    pushUnique(soloBucket, 1, true, true);
    if (chosenCandidates.length < 1) pushUnique(soloBucket, 1, false, false);

    // Slots 2–3: two creative multi-unit / extra-material builds
    pushUnique(extraBucket, 3, true, true);
    if (chosenCandidates.length < 3) pushUnique(extraBucket, 3, false, true);
    if (chosenCandidates.length < 3) pushUnique(extraBucket, 3, false, false);

    // Final safety fill if fewer than 2 extra-material concepts exist
    if (chosenCandidates.length < 3) pushUnique(topCompatible, 3, true, true);
    if (chosenCandidates.length < 3) pushUnique(topCompatible, 3, false, true);
    if (chosenCandidates.length < 3) pushUnique(topCompatible, 3, false, false);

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

      // Use entry.minMaterials so 2x multi-tray/bottle concepts render ALL parts accurately
      const usedOnlySpec =
        buildUsedOnlyMaterialSpec(entry.minMaterials, itemsDetected) ||
        buildLockedPartSpec(itemsDetected, materialVisualSpec);
      const sizeClause = calibrated?.summaryText
        ? ` (measured size ${calibrated.summaryText})`
        : "";
      const lockedVisualSpec = usedOnlySpec
        ? `${usedOnlySpec}${usedOnlySpec.includes("cm") ? "" : sizeClause}`
        : buildLockedPartSpec(itemsDetected, materialVisualSpec);

      // Clear plain-English extra requirement pill (+ Needs: ...) vs sole item badge
      const extraMaterialBadge = candidate.requiresExtra
        ? language === "ar"
          ? `+ يحتاج: ${candidate.extraNeededAr || candidate.extraNeededEn}`
          : `+ Needs: ${candidate.extraNeededEn}`
        : undefined;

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
        visual_prompt: lockedVisualSpec
          ? `Parts strictly used: ${lockedVisualSpec}. ${entry.sketchPrompt}`
          : entry.sketchPrompt,
        fallback_image: entry.sketchImage || "",
        sketchImage: entry.sketchImage,
        realisticImage: entry.realisticImage,
        usedSummary: candidate.usedSummary,
        leftoverSummary: candidate.leftoverSummary,
        extraMaterialBadge,
        usesOnlyDetected: !candidate.requiresExtra,
        materialTags: Object.keys(entry.minMaterials),
        materialVisualSpec: lockedVisualSpec || undefined,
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
