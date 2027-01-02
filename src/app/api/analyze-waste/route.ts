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
  expandSemanticKeywords,
  getTagSizeSanityNote,
  normalizeFocusTags,
  sanitizeFocusTag,
  scoreIdeaAgainstFocusTags,
} from "@/lib/customFocusTags";
import {
  buildUsedOnlyMaterialSpec,
  getCatalogEntryBySlug,
  getPurposeSummaryForEntry,
  IDEA_CATALOG,
  isNarrowNeckGlassBottle,
  normalizeMaterialCounts,
  selectTopCatalogCandidates,
} from "@/lib/ideaCatalog";
import { buildQualityGateAndPatternsPrompt } from "@/lib/ideaPatterns";
import { formatLearningPromptBlock } from "@/lib/qa/learningLoop";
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
import type {
  ConceptIdea,
  DetectedWasteItem,
  MissingAngle,
  StructuralMechanics,
  VisualArchetype,
} from "@/types/studio";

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
  excludeIdeas?: string[];
  customTags?: string[];
  focusQuery?: string;
  userItemNotes?: string;
  verifiedSpecs?: string;
  detectedItemName?: string;
  detectedItemMaterial?: string;
  verifiedMechanics?: StructuralMechanics;
  learnedRules?: string[];
  goldenExamples?: string[];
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

    const rawExcludeList = [
      ...(Array.isArray(body.excludeTitles) ? body.excludeTitles : []),
      ...(Array.isArray(body.excludeIdeas) ? body.excludeIdeas : []),
    ];
    const excludeTitles = Array.from(
      new Set(
        rawExcludeList
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
      )
    );

    const rawFocusInputs = [
      ...(Array.isArray(body.customTags) ? body.customTags : []),
      ...(typeof body.focusQuery === "string" && body.focusQuery.trim()
        ? [body.focusQuery]
        : []),
    ];
    const customTags = normalizeFocusTags(rawFocusInputs);
    const expandedKeywords = expandSemanticKeywords(customTags);
    const userItemNotes = body.userItemNotes?.trim() || "";
    const verifiedSpecs = body.verifiedSpecs?.trim() || "";
    const detectedItemName = body.detectedItemName?.trim() || "";
    const detectedItemMaterial = body.detectedItemMaterial?.trim() || "";
    const verifiedItemBlock =
      detectedItemName || verifiedSpecs || userItemNotes || body.verifiedMechanics
        ? `\nUSER-VERIFIED ITEM CHECKPOINT (HIGHEST PRIORITY — TRUST THIS EXACT IDENTITY):
- Confirmed Object: ${detectedItemName || "Use visual inspection"}
- Confirmed Material: ${detectedItemMaterial || "Use visual inspection"}
${body.verifiedMechanics ? `- Confirmed Structure Type: ${body.verifiedMechanics.structureType}\n- Confirmed Opening Mechanism: ${body.verifiedMechanics.openingMechanism}\n` : ""}${verifiedSpecs ? `- Verified Specs: ${verifiedSpecs}\n` : ""}${userItemNotes ? `- User Answers / Notes: ${userItemNotes}\n` : ""}- NEVER replace this object with a PET Bottle, Cardboard Box, or Food Tray! STRICTLY obey the confirmed openingMechanism & structureType!`
        : "";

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
      customTags,
    });
    const qualityPatternsBlock = buildQualityGateAndPatternsPrompt({
      material: detectedItemMaterial,
      label: detectedItemName,
    });
    const learningBlock = formatLearningPromptBlock(
      detectedItemMaterial || "general",
      body.learnedRules,
      body.goldenExamples
    );

    const selectionRuleBlock =
      customTags.length > 0
        ? `STRICT USER FOCUS TAG(S): ${customTags.map((t) => `"${t}"`).join(", ")} (related terms: ${expandedKeywords.slice(0, 12).join(", ")}).
CRITICAL STRICT INTENT RULE:
- ALL 3 ideas MUST genuinely be ${customTags.join(" / ")} builds!
- NEVER substitute unrelated items (for example, if the user asked for "Laptop Stand", DO NOT return a Tablet Easel, Monitor Shelf, or Wall Shelf!).
- Reuse a catalog slug ONLY if that slug strictly IS a ${customTags[0]} AND matches the ACTUAL uploaded object material (${catalogSlugIndex}).
- For every remaining slot (up to 3 total), INVENT fresh, distinct, structurally clever ${customTags[0]} designs prefixed with "custom-" using the exact uploaded object.
- If the scanned item is smaller than needed for a real ${customTags[0]}, set "extra_needed" clearly (e.g. "extra cardboard sheet").`
        : `MATERIAL-ACCURATE SELECTION RULE:
- FIRST inspect the ACTUAL object in the photo (e.g. bottle, cardboard box, food tray, EVA foam Crocs/clog/shoe, mug, tin can, glass jar, cloth).
- If the actual object strictly belongs to our pre-made catalog (cardboard box, clear PET bottle, plastic caps, straws, tin can, glass jar, black food tray, cloth), pick 3 matching catalog slugs: ${catalogSlugIndex}.
- CRITICAL: If the actual object does NOT belong to those catalog materials (for example: a Crocs/EVA clog, slipper, shoe, sneaker, ceramic mug, wooden scrap, foam block, toy, etc.), NEVER pick ANY PET bottle / cardboard / tray catalog slug! Instead, INVENT 3 fresh, genuinely creative, physically realistic ideas specifically for that ACTUAL object, prefixed with "custom-" (e.g. for a perforated blue EVA clog: "custom-hanging-garden-clog-planter", "custom-desk-cable-pen-clog", "custom-sponge-drain-caddy").`;

    const systemInstruction = `Lead Circular Design Engineer. ${langRule}
Inspect ALL provided photos carefully:
1) Detect the reference coin or card FIRST: Egyptian 1 EGP coin = 25.0 mm (2.5 cm diameter), standard card = 8.5 x 5.4 cm.
2) Measure the coin diameter in pixels vs. the main object's pixel bounding box (w, h) to compute TRUE width_cm x height_cm (length) x depth_cm BEFORE suggesting any concept!
3) Describe the exact physical shape in "geometry_features" (e.g. "1 single blue perforated molded EVA foam clog/slipper with vent holes and heel strap, NO water bottle, NO cardboard box"). NEVER merge distinct item types or invent water bottles.${verifiedItemBlock}
${skillBlock}
${qualityPatternsBlock}${learningBlock}
Every idea MUST use Grade 6-8 everyday English, include "purpose_summary" (1 fresh practical benefit sentence answering "Why build this?"), AND include "detailed_visual_spec" (novel-level X/Y/Z industrial design CAD brief with exact cuts, removals, assembly, prop placement, and finish).

ACTIVE MULTI-VIEW CAPTURE ("missingAngles"):
- Evaluate whether the provided ${images.length} photo(s) are enough to understand the object's true 3D shape, hinges, flaps, and internal cavity.
- Return 0 to 3 MAX high-value requested shots in "missingAngles" ONLY when genuinely needed (e.g., folding/hinged cardboard box, clamshell mailer, irregular container, multi-part object, hidden back/side flaps).
- Return [] (empty array) for simple symmetric items (like a standard clear PET water bottle, flat open sheet, or plain cylinder) OR whenever ${images.length} >= 3 photos already cover multiple angles.
- Keep each requested shot crisp, friendly, and immediately actionable (e.g. id: "open_view", label: "Open View", reason: "I can't tell how the lid folds open inside—snap one photo with it open!", promptHint: "Open the lid/flaps fully and shoot from above").

${selectionRuleBlock}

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
  "items_detected": [
    {
      "id": string,
      "label": string,
      "quantity": number,
      "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "narrow_neck_glass_bottle" | "wide_jar" | "food_tray" | "tin_can" | "cloth" | "footwear_foam" | "other_item" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
      "exact_name": string,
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
      "purpose_summary": string,
      "detailed_visual_spec": string,
      "extra_needed": string,
      "difficulty": "Easy" | "Medium" | "Hard",
      "estimated_time_min": number,
      "waste_diverted_g": number
    }
  ]
}`;

    const userPromptText = `Tools: ${tools.join(", ")}. Goal: ${customTags.length > 0 ? `Custom Focus (${customTags.join(", ")})` : goal}. Language: ${language}.${detectedItemName ? ` Verified Item: ${detectedItemName} (${detectedItemMaterial}).` : ""}${userItemNotes ? ` User notes: ${userItemNotes}.` : ""}${excludeTitles.length > 0 ? ` Exclude already shown: ${excludeTitles.slice(-20).join(", ")}.` : ""} Inspect all ${images.length} photo(s) carefully, keep the exact real material and shape (NO fake PET bottles!), and return 3 distinct matching ideas.`;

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
      maxOutputTokens: 3200,
      temperature: 0.85,
    });

    interface RawIdeasResponse {
      calibration?: RawCalibrationPayload;
      material_visual_spec?: string;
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
      items_detected?: Array<{
        id?: string;
        label?: string;
        exact_name?: string;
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
        detailed_visual_spec?: string;
        extra_needed?: string;
        difficulty?: string;
        estimated_time_min?: number;
        waste_diverted_g?: number;
      }>;
    }

    const parsed = parseModelJson<RawIdeasResponse>(text);
    const rawDetectedItems: DetectedWasteItem[] = (parsed.items_detected ?? []).map(
      (item, idx) => {
        const label =
          item.exact_name?.trim() ||
          item.label?.trim() ||
          detectedItemName ||
          `Item ${idx + 1}`;
        const exactName = item.exact_name?.trim() || detectedItemName || label;
        const material =
          item.material?.trim() || detectedItemMaterial || "Recycled Material";
        const w = Number(item.width_cm);
        const h = Number(item.height_cm);
        const d = Number(item.depth_cm);
        const qty = Number(item.quantity);
        return {
          id: item.id || `item-${idx + 1}`,
          label,
          exactName,
          quantity: Number.isFinite(qty) && qty >= 1 ? Math.round(qty) : 1,
          visual_profile: normalizeVisualProfile(
            item.visual_profile,
            exactName,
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

    const parsedMechanics: StructuralMechanics | undefined =
      body.verifiedMechanics ||
      (parsed.structuralMechanics
        ? {
            structureType:
              parsed.structuralMechanics.structureType?.trim() ||
              itemsDetected[0]?.exactName ||
              itemsDetected[0]?.label ||
              "Recycled Item",
            openingMechanism:
              parsed.structuralMechanics.openingMechanism?.trim() || "unknown",
            foldLinesVisible: Array.isArray(parsed.structuralMechanics.foldLinesVisible)
              ? parsed.structuralMechanics.foldLinesVisible
                  .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                  .map((s) => s.trim())
                  .slice(0, 6)
              : "unknown",
            uncertainties: Array.isArray(parsed.structuralMechanics.uncertainties)
              ? parsed.structuralMechanics.uncertainties
                  .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                  .map((s) => s.trim())
                  .slice(0, 4)
              : [],
          }
        : undefined);

    const mechanicsClause = parsedMechanics
      ? ` | STRUCTURE: ${parsedMechanics.structureType}; OPENING: ${parsedMechanics.openingMechanism}`
      : "";
    const synthesizedSpec = buildLockedPartSpec(
      itemsDetected,
      parsed.material_visual_spec
    );
    const notesSuffix = userItemNotes ? ` | User confirmed: ${userItemNotes}` : "";
    const materialVisualSpec =
      (synthesizedSpec ||
        parsed.material_visual_spec?.trim() ||
        (detectedItemName
          ? `${detectedItemName} made of ${detectedItemMaterial || "its visible material"}`
          : "the exact uploaded recycled item matching its visible shape, color, and material")) +
      mechanicsClause +
      notesSuffix;

    // Score & verify ALL catalog ideas against real detected materials, quantities & custom tags
    // Enforces strict requiredMaterials ⊆ detectedMaterials (zero wrong-material ideas!)
    const detectedCounts = normalizeMaterialCounts(itemsDetected);
    const isNonCatalogMaterial = Object.keys(detectedCounts).length === 0;
    const isNarrowGlassInput = isNarrowNeckGlassBottle(itemsDetected);
    const hasPetBottle = (detectedCounts.pet_bottle ?? 0) > 0;
    const sizeSanityNote = getTagSizeSanityNote(customTags, itemsDetected, language);
    const topCompatible = selectTopCatalogCandidates(itemsDetected, {
      goal,
      customTags,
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
      {
        title?: string;
        description?: string;
        purposeSummary?: string;
        detailedVisualSpec?: string;
      }
    >();

    // Optional custom AI ideas (only used when Custom Focus tags are active and catalog has <3 tag matches)
    const customAiIdeas: ConceptIdea[] = [];

    // Build balanced 3-concept mix:
    // - Auto mode: 1 solo-item concept + 2 multi-unit/extra-material concepts
    // - Custom Focus mode: prioritize semantic tag matches (pre-made catalog first, then live Vertex AI custom ideas)
    const soloBucket: typeof topCompatible = [];
    const extraBucket: typeof topCompatible = [];
    const matchedTagBucket: typeof topCompatible = [];

    // Collect valid AI-selected candidates first
    for (const rawIdea of parsed.ideas ?? []) {
      const slug = rawIdea.slug?.trim().toLowerCase();
      if (!slug) continue;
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
        })
      ) {
        continue;
      }
      // Physical Conservation Gate: reject single-bottle concepts claiming 2 necks/rims/bases without extra bottle
      if (
        (detectedCounts.pet_bottle ?? 0) === 1 &&
        /\b(two|dual|twin|2)\s+(?:trimmed\s+)?(?:bottle\s+)?(?:necks?|collars?|rims?|flanges?|bases?)\b/i.test(
          `${rawIdea.title || ""} ${rawIdea.description || ""}`
        ) &&
        !/extra|2×|2x|two\s+bottles|identical\s+bottle/i.test(
          `${rawIdea.extra_needed || ""} ${rawIdea.description || ""}`
        )
      ) {
        continue;
      }
      if (
        excludeSet.has(slug) ||
        (rawIdea.title && excludeSet.has(rawIdea.title.trim().toLowerCase()))
      ) {
        continue;
      }

      const verified = getCatalogEntryBySlug(slug);
      const scored = compatibleBySlug.get(slug);

      if (verified && scored) {
        if (
          !isPhysicallyFeasibleForItems(
            `${slug} ${rawIdea.title || ""} ${rawIdea.description || ""}`,
            itemsDetected
          )
        ) {
          continue;
        }
        localizedTextBySlug.set(slug, {
          title: rawIdea.title?.trim(),
          description: rawIdea.description?.trim(),
          purposeSummary: rawIdea.purpose_summary?.trim(),
          detailedVisualSpec: rawIdea.detailed_visual_spec?.trim(),
        });
        if (customTags.length > 0 && scored.tagMatchScore > 0) {
          matchedTagBucket.push(scored);
        } else if (scored.requiresExtra) {
          extraBucket.push(scored);
        } else {
          soloBucket.push(scored);
        }
        continue;
      }

      // Allow clean, material-accurate AI custom idea whenever:
      // 1) The uploaded object is NOT in our pre-made catalog (e.g., blue EVA Crocs clog, shoe, mug, toy)
      // 2) The input is a narrow-neck glass bottle (so we never morph it into wide-mouth jar catalog ideas)
      // 3) OR the user explicitly selected Custom Focus tag(s)
      if (
        (isNonCatalogMaterial || isNarrowGlassInput || customTags.length > 0) &&
        rawIdea.title?.trim() &&
        rawIdea.description?.trim()
      ) {
        if (
          isNarrowGlassInput &&
          /\b(wide[\s-]*mouth|mason\s*jar|canning\s*jar|pantry\s*dry\s*jars?|bathroom\s*jar)\b/i.test(
            `${rawIdea.title || ""} ${rawIdea.description || ""}`
          )
        ) {
          continue;
        }
        const cleanTitle = sanitizeFocusTag(rawIdea.title.trim());
        const customSlug = `custom-${cleanTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 40)}`;
        if (
          !customSlug ||
          customSlug === "custom-" ||
          excludeSet.has(customSlug) ||
          customAiIdeas.some((c) => c.slug === customSlug)
        ) {
          continue;
        }
        const rawExtra = rawIdea.extra_needed?.trim();
        const combinedFitText = `${customSlug} ${rawIdea.title} ${rawIdea.description}`;
        const physicallyFits = isPhysicallyFeasibleForItems(
          combinedFitText,
          itemsDetected
        );
        const derivedExtra =
          rawExtra ||
          (!physicallyFits
            ? language === "ar"
              ? "كرتون مقوّى إضافي للتثبيت"
              : "extra cardboard support"
            : undefined);
        const baseSpec =
          buildLockedPartSpec(itemsDetected, materialVisualSpec) ||
          materialVisualSpec;
        const wasteG = Number(rawIdea.waste_diverted_g);
        const estMin = Number(rawIdea.estimated_time_min);
        const diffRaw = rawIdea.difficulty?.toLowerCase();
        const difficulty: "Easy" | "Medium" | "Hard" =
          diffRaw === "hard" ? "Hard" : diffRaw === "medium" ? "Medium" : "Easy";
        const defaultArch: VisualArchetype = detectedCounts.food_tray
          ? "food_tray_organizer"
          : detectedCounts.cardboard
            ? "cardboard_desk_tray"
            : detectedCounts.pet_bottle
              ? "desk_caddy"
              : "cloth_upcycle";
        const usedSummary = itemsDetected
          .slice(0, 2)
          .map((i) => `${i.quantity ?? 1}× ${i.exactName || i.label}`)
          .join(", ");
        const matchScore =
          customTags.length > 0
            ? scoreIdeaAgainstFocusTags(
                {
                  slug: customSlug,
                  title: rawIdea.title,
                  description: rawIdea.description,
                  category: customTags[0] || "Custom Focus",
                  archetype: defaultArch,
                },
                customTags
              )
            : 1;
        if (matchScore > 0 || customTags.length > 0 || isNonCatalogMaterial) {
            const detailedVisualSpec =
              rawIdea.detailed_visual_spec?.trim() || undefined;
            customAiIdeas.push({
            id: `idea-${customSlug}-${customAiIdeas.length + 1}`,
            slug: customSlug,
            seed_id: customSlug,
            category:
              customTags[0] ||
              itemsDetected[0]?.exactName ||
              itemsDetected[0]?.material ||
              "Custom Build",
            title: rawIdea.title.trim(),
            description: rawIdea.description.trim(),
            purposeSummary:
              rawIdea.purpose_summary?.trim() ||
              (customTags[0]
                ? `Built directly for your ${customTags[0]} goal using your scanned item.`
                : `Gives your ${itemsDetected[0]?.exactName || "item"} a smart, practical second life.`),
            visual_archetype: defaultArch,
            difficulty,
            estimated_time_min:
              Number.isFinite(estMin) && estMin >= 5 && estMin <= 120
                ? Math.round(estMin)
                : 15,
            waste_diverted_g:
              Number.isFinite(wasteG) && wasteG >= 20 && wasteG <= 2000
                ? Math.round(wasteG)
                : 140,
            estimatedWasteGrams:
              Number.isFinite(wasteG) && wasteG >= 20 && wasteG <= 2000
                ? Math.round(wasteG)
                : 140,
            co2_prevented_g: Math.round(
              (Number.isFinite(wasteG) && wasteG >= 20 ? wasteG : 140) * 2.4
            ),
            visual_prompt: detailedVisualSpec
              ? `${detailedVisualSpec} Parts strictly used: ${baseSpec}. STRICTLY preserve the transformed CAD geometry (NO unmodified raw object, NO water bottles unless explicitly listed).`
              : baseSpec
                ? `Parts strictly used: ${baseSpec}. STRICTLY preserve the real object shape & material (NO water bottles, NO unrelated containers unless explicitly listed). ${rawIdea.title.trim()} — ${rawIdea.description.trim()}`
                : `${rawIdea.title.trim()} — ${rawIdea.description.trim()}`,
            fallback_image: "",
            sketchImage: undefined,
            realisticImage: undefined,
            usedSummary: usedSummary || detectedItemName || "Detected item",
            leftoverSummary: "None",
            extraMaterialBadge: derivedExtra
              ? language === "ar"
                ? `+ يحتاج: ${derivedExtra}`
                : `+ Needs: ${derivedExtra}`
              : undefined,
            usesOnlyDetected: !derivedExtra,
            materialTags: isNonCatalogMaterial
              ? [itemsDetected[0]?.material || "Recycled Item"]
              : Object.keys(detectedCounts),
            materialVisualSpec: baseSpec || undefined,
            detailedVisualSpec,
            scene_objects: normalizeSceneObjects(undefined, itemsDetected),
          });
        }
      }
    }

    // Append catalog-ranked compatible items as fallbacks
    for (const candidate of topCompatible) {
      if (customTags.length > 0 && candidate.tagMatchScore > 0) {
        if (!matchedTagBucket.some((c) => c.entry.slug === candidate.entry.slug)) {
          matchedTagBucket.push(candidate);
        }
      }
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

    if (customTags.length > 0) {
      // Custom Focus: pick strongest semantic catalog matches first (instant pre-made assets!)
      pushUnique(matchedTagBucket, 3, false, true);
      if (chosenCandidates.length < 3) pushUnique(matchedTagBucket, 3, false, false);
    } else {
      // Auto mode: Slot 1 solo-item build + Slots 2–3 creative multi-unit / extra-material builds
      pushUnique(soloBucket, 1, true, true);
      if (chosenCandidates.length < 1) pushUnique(soloBucket, 1, false, false);

      pushUnique(extraBucket, 3, true, true);
      if (chosenCandidates.length < 3) pushUnique(extraBucket, 3, false, true);
      if (chosenCandidates.length < 3) pushUnique(extraBucket, 3, false, false);
    }

    const catalogIdeas: ConceptIdea[] = chosenCandidates
      .slice(0, 3)
      .map((candidate, idx) => {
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
        estimatedWasteGrams: entry.wasteDivertedG,
        co2_prevented_g: entry.co2PreventedG,
        visual_prompt: aiCopy?.detailedVisualSpec
          ? `${aiCopy.detailedVisualSpec} Parts strictly used: ${lockedVisualSpec}.`
          : lockedVisualSpec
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
        detailedVisualSpec: aiCopy?.detailedVisualSpec,
        scene_objects: normalizeSceneObjects(undefined, itemsDetected),
      };
    });

    // Hybrid merge:
    // - Non-catalog materials (e.g., EVA Crocs clog, shoe, mug) OR Custom Focus tags:
    //   STRICTLY keep matching catalog entries + live Vertex AI custom ideas. NEVER pad with unrelated catalog images!
    // - Auto mode on known catalog materials: fill from remaining topCompatible catalog entries.
    const ideas: ConceptIdea[] = isNonCatalogMaterial ? [] : [...catalogIdeas];
    if ((isNonCatalogMaterial || isNarrowGlassInput || customTags.length > 0) && ideas.length < 3) {
      for (const customIdea of customAiIdeas) {
        if (ideas.length >= 3) break;
        if (ideas.some((i) => i.slug === customIdea.slug)) continue;
        ideas.push(customIdea);
      }
    } else if (!isNonCatalogMaterial && customTags.length === 0 && ideas.length < 3) {
      const remainingPool = topCompatible.filter(
        (c) => !ideas.some((i) => i.slug === c.entry.slug)
      );
      for (const candidate of remainingPool) {
        if (ideas.length >= 3) break;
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
        const usedOnlySpec =
          buildUsedOnlyMaterialSpec(entry.minMaterials, itemsDetected) ||
          buildLockedPartSpec(itemsDetected, materialVisualSpec);
        const sizeClause = calibrated?.summaryText
          ? ` (measured size ${calibrated.summaryText})`
          : "";
        const lockedVisualSpec = usedOnlySpec
          ? `${usedOnlySpec}${usedOnlySpec.includes("cm") ? "" : sizeClause}`
          : buildLockedPartSpec(itemsDetected, materialVisualSpec);
        const extraMaterialBadge = candidate.requiresExtra
          ? language === "ar"
            ? `+ يحتاج: ${candidate.extraNeededAr || candidate.extraNeededEn}`
            : `+ Needs: ${candidate.extraNeededEn}`
          : undefined;
        ideas.push({
          id: `idea-${entry.slug}-${ideas.length + 1}`,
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
          estimatedWasteGrams: entry.wasteDivertedG,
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
        });
      }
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
                  ? "صورة إضافية من هذه الزاوية تساعد على فهم الشكل ثلاثي الأبعاد بدقة."
                  : "One shot from this angle helps map the hidden shape accurately."),
              promptHint:
                a.promptHint?.trim() ||
                (language === "ar"
                  ? "ثبّت الكاميرا بشكل واضح لالتقاط هذه الزاوية"
                  : "Hold the camera steady to frame this angle clearly"),
            }));

    return NextResponse.json({
      fallback: false,
      focusMode: customTags.length > 0 ? "custom" : "auto",
      activeTags: customTags,
      sizeSanityNote,
      material_visual_spec: materialVisualSpec,
      structuralMechanics: parsedMechanics,
      missingAngles,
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
