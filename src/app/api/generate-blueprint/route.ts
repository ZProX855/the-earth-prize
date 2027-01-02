import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  inferArchetypeFromTitle,
  isCardboardOnlyInventory,
  normalizeVisualProfile,
  parseModelJson,
} from "@/lib/gemini";
import {
  getLocalRealisticUrl,
  getLocalSketchUrl,
  resolveLocalAssetSlug,
} from "@/lib/conceptAssetManifest";
import { selectGoldenBenchmark } from "@/lib/goldenBlueprints";
import { formatLearningPromptBlock } from "@/lib/qa/learningLoop";
import {
  buildBlueprintSkillPrompt,
  buildGeometrySpec,
  buildLockedPartSpec,
  buildStepDeltaEditPrompt,
  shouldStepGenerateVisual,
} from "@/lib/skills/circularEngineeringSkill";
import { ZERO_TEXT_RULE } from "@/lib/styleReferences";
import type {
  DetectedWasteItem,
  StepCardType,
  StructuralMechanics,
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
    slug?: string;
    sketchImage?: string;
    realisticImage?: string;
    materialVisualSpec?: string;
    detailedVisualSpec?: string;
    purposeSummary?: string;
    extraMaterialBadge?: string;
    waste_diverted_g?: number;
    estimatedWasteGrams?: number;
    co2_prevented_g?: number;
    structuralMechanics?: StructuralMechanics;
    title: string;
    description: string;
    visual_archetype?: VisualArchetype;
  };
  itemsDetected?: DetectedWasteItem[];
  structuralMechanics?: StructuralMechanics;
  dispatchStepImages?: boolean;
  learnedRules?: string[];
  goldenExamples?: string[];
}

const VALID_STEP_TYPES = new Set<StepCardType>([
  "inventory",
  "measure_mark",
  "cut_prep",
  "punch_hole",
  "trim_straw",
  "trim_punch",
  "thread_straw",
  "glue_cure",
  "fill_water",
  "fill_soil",
  "assembly",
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

async function resolveTargetFinalReferencePart(
  slugOrTitle: string,
  sketchDataUrl?: string,
  originUrl?: string
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  if (sketchDataUrl && sketchDataUrl.startsWith("data:")) {
    const match = sketchDataUrl.match(/^data:([^;]+);base64,(.+)$/i);
    if (match?.[2]) {
      return {
        inlineData: {
          mimeType: match[1] || "image/png",
          data: match[2].trim(),
        },
      };
    }
  }
  const matchedSlug = resolveLocalAssetSlug(slugOrTitle, "sketch");
  if (!matchedSlug) return null;
  const filename = `${matchedSlug}.webp`;
  try {
    const absPath = path.join(
      /*turbopackIgnore: true*/ process.cwd(),
      "public",
      "images",
      "concepts",
      "sketch",
      filename
    );
    const buf = await fs.readFile(absPath);
    return {
      inlineData: {
        mimeType: "image/webp",
        data: buf.toString("base64"),
      },
    };
  } catch {
    if (!originUrl) return null;
    try {
      const publicUrl = new URL(`/images/concepts/sketch/${filename}`, originUrl);
      const res = await fetch(publicUrl.toString());
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      return {
        inlineData: {
          mimeType: "image/webp",
          data: buf.toString("base64"),
        },
      };
    } catch {
      return null;
    }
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

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      return NextResponse.json(
        { fallback: true, message: "Vision API key not configured." },
        { status: 200 }
      );
    }

    const feedbackContext = await Promise.race([
      fetchTopRatedFewShotContext(),
      new Promise<string>((resolve) => setTimeout(() => resolve(""), 650)),
    ]);
    const learningBlock = formatLearningPromptBlock(
      body.itemsDetected?.[0]?.material || body.selectedIdea?.materialVisualSpec || "general",
      body.learnedRules,
      body.goldenExamples
    );

    const resolvedArchetype = inferArchetypeFromTitle(
      `${body.selectedIdea?.title || ""} ${body.selectedIdea?.description || ""}`,
      body.selectedIdea?.visual_archetype,
      body.itemsDetected ?? []
    );
    const goldenContext = selectGoldenBenchmark(
      resolvedArchetype,
      body.itemsDetected ?? []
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
        ? "ALL user-facing strings MUST be clear Modern Standard Arabic. Keep labels natural Arabic (NO underscores). Keep visual_prompt in English."
        : "ALL user-facing strings MUST use super simple, direct, kid-friendly English that a 10-year-old can follow immediately — 1 or 2 short action-first sentences per step (e.g. 'Rinse the bottles and dry them well.', 'Draw a line 12 cm up from the bottom.', 'Ask an adult to help cut along the line with scissors.'). Use clean human labels like 'Cap 1', 'Bottle 1', 'Straw 1' (NEVER snake_case).";

    const lockedBottleSpec = buildLockedPartSpec(
      body.itemsDetected ?? [],
      body.selectedIdea?.materialVisualSpec
    );
    const rawDetailedCad = body.selectedIdea?.detailedVisualSpec?.trim() || "";
    const lockedGeometrySpec =
      buildGeometrySpec({
        title: body.selectedIdea?.title || "Upcycling Build",
        description: body.selectedIdea?.description || goal,
        lockedPartSpec: lockedBottleSpec,
        items: body.itemsDetected ?? [],
      }) + (rawDetailedCad ? ` | CAD X/Y/Z SPEC: ${rawDetailedCad}` : "");
    const skillBlueprintBlock = buildBlueprintSkillPrompt({
      title: body.selectedIdea?.title || "Upcycling Build",
      archetype: resolvedArchetype,
      bottleSpec: lockedBottleSpec,
      geometrySpec: lockedGeometrySpec,
    });
    const materialSpecLine = `\nLocked raw part spec ("bottleSpec" — preserve identical silhouette/ridges/base/cap across EVERY step): ${lockedBottleSpec}.`;

    const lockedWasteG =
      typeof body.selectedIdea?.estimatedWasteGrams === "number" &&
      body.selectedIdea.estimatedWasteGrams > 0
        ? Math.round(body.selectedIdea.estimatedWasteGrams)
        : typeof body.selectedIdea?.waste_diverted_g === "number" &&
            body.selectedIdea.waste_diverted_g > 0
          ? Math.round(body.selectedIdea.waste_diverted_g)
          : undefined;
    const lockedCo2G =
      typeof body.selectedIdea?.co2_prevented_g === "number" &&
      body.selectedIdea.co2_prevented_g > 0
        ? Math.round(body.selectedIdea.co2_prevented_g)
        : lockedWasteG
          ? Math.round(lockedWasteG * 2.4)
          : undefined;
    const lockedMechanics =
      body.structuralMechanics || body.selectedIdea?.structuralMechanics;
    const mechanicsLockLine = lockedMechanics
      ? `\nLOCKED STRUCTURAL MECHANICS (STRICTLY OBEY — DO NOT CONTRADICT): structureType="${lockedMechanics.structureType}", openingMechanism="${lockedMechanics.openingMechanism}"${
          Array.isArray(lockedMechanics.foldLinesVisible) && lockedMechanics.foldLinesVisible.length > 0
            ? `, foldLinesVisible=[${lockedMechanics.foldLinesVisible.join(", ")}]`
            : ""
        }. Preserve these exact hinges, tuck flaps, fold lines, and opening mechanics in every step!`
      : "";
    const extraPartsHint = body.selectedIdea?.extraMaterialBadge?.trim()
      ? `\nExtra Finishing Accessories Needed (${body.selectedIdea.extraMaterialBadge.trim()}): You MUST include an explicit step before the Final Check instructing how to attach/tie this accessory (for example, "Tie the jute twine in a neat bow around the closed box").`
      : "";
    const systemInstruction = `Lead Circular Fabrication Engineer. ${langRule}
${skillBlueprintBlock}
MATERIAL PHYSICS RULE: You may ONLY use objects physically visible in the photo (strictly IGNORE any calibration coin or card as a build material — it is strictly for cm scale). Never instruct the user to put water, soil, or liquids inside paper/cardboard. Never hallucinate cylinders, bottles, caps, or straws not in detected items.
REAL-WORLD FUNCTION RULE: Plastic straws CANNOT wick water upward by capillary action—for planters, use a folded cotton cloth strip, cotton string, or paper towel as a wick through the cap, OR use a plastic straw strictly as a top-down gravity watering/aeration tube.
NO-ROPE RULE: Do NOT use ropes, twine, or cords for binding unless the design specifically mentions a ribbon/twine/cord bow or flat cardboard joint.
Create a KID-FRIENDLY, ULTRA-CLEAR STEP-BY-STEP MANUAL for: "${body.selectedIdea?.title || "Upcycling Build"}" (${body.selectedIdea?.description || goal}), archetype "${resolvedArchetype}".
Tools allowed: ${tools.join(", ")}.${mechanicsLockLine}${extraPartsHint}${knownItemsSummary}${materialSpecLine}${goldenContext}${feedbackContext}${learningBlock}

DYNAMIC ENGINEERING STEP COUNT & MULTI-PART BREAKDOWN (5 TO 8 STEPS):
- For simple 1-part builds (e.g., rim notch tray, pen cup): 5–6 crisp steps.
- For multi-part interlocking sheet/cardboard builds (e.g., laptop riser, multi-tier rack, slotted organizer): use 6–8 clear, logical engineering steps matching the ACTUAL targetFinalReference image!
  1) "inventory" (needsVisual: false): Gather & check raw material + tools (text checklist only).
  2) "measure_mark" (needsVisual: true): Flat Pattern / Marking (TOP-DOWN view) — draw ALL individual part outlines & slot lines on the uncut sheet (name real parts like "2× Side Supports, 2× Cross Braces, 1× Vented Top Deck" — NEVER write "fold into X-shape" unless the build literally folds into an X-shape!).
  3) "cut_prep" (needsVisual: true): Cut & Separate Parts (TOP-DOWN EXPLODED FLAT-LAY view) — separate EVERY piece completely side-by-side showing exact interlocking notches/slots/vents (include keep_cm, discard_cm, show_discard).
  4) "assembly" (needsVisual: true): Base Frame Assembly — join ONLY the base supports & cross braces together (do NOT attach top deck yet!).
  5) "assembly" (needsVisual: true): Attach Top Deck / Upper Tier / Dividers — lock the top vented deck or secondary sub-assembly onto the base frame.
  6) Optional "glue_cure" / reinforce (needsVisual: false if wait-to-dry only).
  7) "final" (needsVisual: true): Final Completed Check — exact completed finished product matching targetFinalReference 1-to-1 (ALL parts attached!), checking rim safety & balance.

CRITICAL VISUAL_PROMPT RULE (for every needsVisual: true step):
Write a detailed, exact "visual_prompt" in English matching this exact editorial line-art catalog template:
"Single isolated illustration of [exact step action matching locked bottleSpec AND the real parts visible in targetFinalReference — NEVER invent generic X-frames or unrelated 4-compartment grids], clean uniform #114B5F dark-teal strokes, subtle #119DA4 teal, #49974E botanical green, and #E8D8C3 kraft flat accents on a crisp #FAFDFC warm-white background, [top-down overhead view for mark/cut OR isometric 3/4 view for assembly/final]. ${ZERO_TEXT_RULE} 4:3 composition."
- NEVER bake numbers, cm text, dashed measurement guides, arrows, or labels like 'TRAY 1' inside images!

MANDATORY SELF-VERIFICATION CRITIC CHECKLIST:
1) Total steps array length MUST be between 5 and 8 inclusive (use 6–8 for multi-part interlocking builds).
2) Every step title, instruction, and measurement chip MUST match the real visible parts in targetFinalReference (NO wrong "X-shape" / "2 notches" filler!).
3) Every cut/trim step states BOTH keep_cm and discard_cm plus show_discard: true.
3b) On Step 2 (measure_mark) and Step 3 (cut_prep) for cardboard / multi-part builds (like Bookends, Risers, Racks), ALWAYS populate "piece_dimensions" with real per-piece cm sizes (e.g. ["Triangle: 15 × 12 cm", "Base: 14 × 10 cm"]) — NEVER repeat only the sheet total! Ensure paired base plates/supports share identical equal sizes and every tab/slot shape matches across Step 3, Step 4, and Final Completed Check.
4) NEVER claim a plastic straw wicks water upward by capillary action.
5) Final step explicitly shows ALL parts attached matching targetFinalReference 1-to-1 and checks rim finger-safety, balance stability, and material suitability.
6) Zero snake_case strings in target_items or titles, NEVER use vague labels like "Top Detail" or "Base Unit".
7) STRICT DOMAIN CONSISTENCY: NEVER output "wick", "soil", or "water reservoir" unless this project is a planter ("self_watering_planter" / "vertical_planter").

Return STRICT COMPACT JSON:
{
  "project_title": string,
  "geometry_spec": string,
  "visual_archetype": "${resolvedArchetype}",
  "difficulty": "Easy" | "Medium" | "Hard",
  "estimated_time_min": number,
  "safety_status": { "is_safe": boolean, "badge": string, "warning": string },
  "items_detected": [
    {
      "id": string,
      "label": string,
      "quantity": number,
      "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "narrow_neck_glass_bottle" | "wide_jar" | "food_tray" | "tin_can" | "cloth" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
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
      "card_type": "inventory" | "measure_mark" | "cut_prep" | "punch_hole" | "trim_straw" | "trim_punch" | "thread_straw" | "glue_cure" | "fill_water" | "fill_soil" | "assembly" | "final",
      "title": string,
      "target_items": string[],
      "instruction": string,
      "needsVisual": boolean,
      "visual_prompt": string,
      "cut_or_action_label": string,
      "total_cm": number,
      "keep_cm": number,
      "discard_cm": number,
      "base_width_cm": number,
      "piece_dimensions": string[],
      "hole_cm": number,
      "pebbles_cm": number,
      "soil_cm": number,
      "show_discard": boolean
    }
  ],
  "finishing_tips": string[],
  "best_finish_prompt": string
}`;

    const targetRefPart = await resolveTargetFinalReferencePart(
      body.selectedIdea?.slug || body.selectedIdea?.title || "",
      body.selectedIdea?.sketchImage,
      req.url
    );

    const userPromptText = `Tools: ${tools.join(", ")}. Concept: ${body.selectedIdea?.title || "Auto"} (archetype: ${resolvedArchetype}). Language: ${language}.${
      targetRefPart
        ? " IMPORTANT: The LAST attached image is the targetFinalReference (exact finished Catalog Sketch). Visually inspect EVERY distinct physical part in that sketch (side supports, cross braces, vented top deck, slots, tabs, trays) BEFORE writing step titles, instructions, and measurements so text matches the real design 1-to-1!"
        : ""
    } Generate complete engineering-grade micro-steps JSON (6–8 steps for multi-part interlocking builds) with exact cm values.`;

    const parts = [
      { text: userPromptText },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType || "image/jpeg",
          data: cleanBase64(img.base64),
        },
      })),
      ...(targetRefPart ? [targetRefPart] : []),
    ];

    const { text } = await generateStructuredJsonWithFailover({
      geminiKey,
      systemInstruction,
      userText: userPromptText,
      images,
      parts,
      maxOutputTokens: 3800,
      temperature: 0.25,
    });

    interface RawBlueprintResponse {
      project_title?: string;
      geometry_spec?: string;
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
        needsVisual?: boolean;
        visual_prompt?: string;
        cut_or_action_label?: string;
        total_cm?: number;
        keep_cm?: number;
        discard_cm?: number;
        base_width_cm?: number;
        piece_dimensions?: string[];
        hole_cm?: number;
        pebbles_cm?: number;
        soil_cm?: number;
        show_discard?: boolean;
      }>;
      finishing_tips?: string[];
      best_finish_prompt?: string;
    }

    let parsed = parseModelJson<RawBlueprintResponse>(text);

    // Quality & Logic Critic Validator Pass
    const runBlueprintCriticPass = (
      candidate: RawBlueprintResponse,
      archetype: VisualArchetype
    ): string[] => {
      const violations: string[] = [];
      const steps = Array.isArray(candidate.steps) ? candidate.steps : [];
      if (steps.length === 0) {
        violations.push("Empty steps array.");
        return violations;
      }

      const isPlanter =
        archetype === "self_watering_planter" || archetype === "vertical_planter";

      // 1. Zero Skipped Parts Rule (strips, blades, rings, holes, segments)
      const prepKeywords = ["strips", "blades", "rings", "holes", "segments"] as const;
      const prepStepTypes = new Set([
        "measure_mark",
        "cut_prep",
        "trim_straw",
        "punch_hole",
        "trim_punch",
      ]);

      for (const kw of prepKeywords) {
        const kwRegex = new RegExp(`\\b${kw.slice(0, -1)}s?\\b`, "i");
        const firstMentionIdx = steps.findIndex((s) =>
          kwRegex.test(`${s.title || ""} ${s.instruction || ""} ${s.cut_or_action_label || ""}`)
        );
        if (firstMentionIdx === -1) continue;

        const hasEarlierExplicitCutOrPunchWithCm = steps.some((s, idx) => {
          if (idx > firstMentionIdx) return false;
          const textBlob = `${s.title || ""} ${s.instruction || ""} ${s.cut_or_action_label || ""}`;
          const isPrep = prepStepTypes.has(String(s.card_type || ""));
          const hasActionVerb = /measure|mark|cut|slice|trim|punch|pierce|drill|قص|قياس|ثقب|تحديد/i.test(
            textBlob
          );
          const hasCm =
            /\d+(?:\.\d+)?\s*(?:cm|mm|سم)/i.test(textBlob) ||
            Number(s.keep_cm) > 0 ||
            Number(s.total_cm) > 0 ||
            Number(s.hole_cm) > 0 ||
            Number(s.base_width_cm) > 0;
          return (isPrep || idx < firstMentionIdx) && kwRegex.test(textBlob) && hasActionVerb && hasCm;
        });

        if (!hasEarlierExplicitCutOrPunchWithCm) {
          violations.push(
            `Zero Skipped Parts violation: "${kw}" are used without a prior explicit measure/cut/punch step specifying exact cm dimensions.`
          );
        }
      }

      // 2. Domain Consistency & Material Physics Rule
      const cardboardOnly = isCardboardOnlyInventory(body.itemsDetected ?? []);
      if (cardboardOnly) {
        const hallucinatedPartPattern =
          /\b(bottle|plastic\s*cap|straw|cylinder|water\s*reservoir|potting\s*soil|wick)\b|زجاجة|شفاط|فتيل/i;
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i];
          const blob = `${s.title || ""} ${s.instruction || ""} ${s.cut_or_action_label || ""}`;
          if (hallucinatedPartPattern.test(blob)) {
            violations.push(
              `Material Physics violation in step ${i + 1}: cardboard-only build cannot reference bottle/cap/straw/wick/water/cylinder ("${blob.slice(0, 60)}").`
            );
          }
          if (
            s.card_type === "trim_straw" ||
            s.card_type === "thread_straw" ||
            s.card_type === "fill_water" ||
            s.card_type === "fill_soil"
          ) {
            violations.push(
              `Material Physics violation in step ${i + 1}: card_type "${s.card_type}" is impossible for cardboard-only inventory.`
            );
          }
        }
      } else if (!isPlanter) {
        const domainLeakPattern = /\b(wick|potting\s*soil|water\s*reservoir|soil\s*layer)\b|فتيل/i;
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i];
          const blob = `${s.title || ""} ${s.instruction || ""} ${s.cut_or_action_label || ""}`;
          if (domainLeakPattern.test(blob)) {
            violations.push(
              `Domain Consistency violation in step ${i + 1}: "${blob.slice(0, 60)}" references planter terms (wick/soil/water reservoir) inside non-planter "${archetype}".`
            );
          }
          if (s.card_type === "fill_soil" || (s.card_type === "fill_water" && archetype !== "bird_feeder")) {
            violations.push(
              `Domain Consistency violation in step ${i + 1}: card_type "${s.card_type}" is invalid for "${archetype}".`
            );
          }
        }
        const finishBlob = (candidate.finishing_tips ?? []).join(" ");
        if (domainLeakPattern.test(finishBlob)) {
          violations.push(
            `Domain Consistency violation in finishing_tips: mentions planter terms inside "${archetype}".`
          );
        }
      }

      // 3. Concrete Labels Rule (reject vague labels like Top Detail, Base Unit, generic Assembly, or snake_case)
      const vaguePattern = /^(top\s*detail|base\s*unit|assembly|part\s*\d+|detail)$/i;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const labelsToCheck = [
          ...(Array.isArray(s.target_items) ? s.target_items : []),
          s.cut_or_action_label || "",
        ];
        for (const lbl of labelsToCheck) {
          const clean = lbl.trim();
          if (!clean) continue;
          if (vaguePattern.test(clean) || /^[a-z]+_[a-z0-9_]+$/.test(clean)) {
            violations.push(
              `Concrete Labels violation in step ${i + 1}: vague or snake_case label "${clean}" must be replaced with an exact part name.`
            );
          }
        }
      }

      // 4. Reject misleading generic "X-shape" / "X-frame" filler copy on multi-part flat-panel builds
      if (
        resolvedArchetype === "cardboard_phone_stand" &&
        /\blaptop\s*riser\b/i.test(body.selectedIdea?.title || "")
      ) {
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i];
          const blob = `${s.title || ""} ${s.instruction || ""}`;
          if (/\bx[- ]?(?:shape|frame)\b/i.test(blob)) {
            violations.push(
              `Text-to-Image Accuracy violation in step ${i + 1}: do NOT call the multi-part laptop riser an "X-shape" / "X-frame". Describe the actual pieces visible in targetFinalReference (2 side supports, 2 cross braces, and 1 vented angled top deck).`
            );
          }
        }
      }

      // 5. Per-piece dimensions required on cardboard measure_mark / cut_prep steps
      if (cardboardOnly) {
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i];
          if (s.card_type === "measure_mark" || s.card_type === "cut_prep") {
            const hasPieceDims =
              Array.isArray(s.piece_dimensions) &&
              s.piece_dimensions.some(
                (p) => typeof p === "string" && /\d/.test(p) && p.trim().length >= 5
              );
            if (!hasPieceDims) {
              violations.push(
                `Per-Piece Dimensions violation in step ${i + 1} (${s.card_type}): populate "piece_dimensions" with real individual piece sizes (e.g. ["Triangle: 15 × 12 cm", "Base: 14 × 10 cm"]) — paired pieces MUST share equal dimensions, never just the outer sheet total!`
              );
            }
          }
        }
      }

      // 6. Ribbon / Jute Twine parity check: if concept mentions ribbon/twine/bow, require an explicit tying step before Final Check
      const conceptBlob = `${body.selectedIdea?.title || ""} ${body.selectedIdea?.description || ""} ${body.selectedIdea?.extraMaterialBadge || ""}`.toLowerCase();
      if (/\b(ribbon|twine|jute|bow)\b/.test(conceptBlob)) {
        const hasTieStep = steps.some((s, idx) => {
          if (idx === steps.length - 1 && s.card_type === "final") return false;
          return /\b(tie|bow|ribbon|twine|jute|wrap\s+the\s+cord|ربط|خيط|شريط|فيونكة)\b/i.test(
            `${s.title || ""} ${s.instruction || ""}`
          );
        });
        if (!hasTieStep) {
          violations.push(
            `Finishing Accessory violation: This concept features ribbon/jute twine in the final result, so include an explicit instruction before the Final Check telling the user to tie the jute twine in a neat bow around the closed box.`
          );
        }
      }

      return violations;
    };

    const draftArchetype = inferArchetypeFromTitle(
      parsed.project_title || body.selectedIdea?.title || "",
      parsed.visual_archetype || resolvedArchetype,
      body.itemsDetected ?? []
    );
    const criticViolations = runBlueprintCriticPass(parsed, draftArchetype);

    if (criticViolations.length > 0) {
      console.warn(
        `[blueprint-critic] Detected ${criticViolations.length} violation(s); running silent repair:`,
        criticViolations.join(" | ").slice(0, 220)
      );
      try {
        const repairPrompt = `CRITIC VALIDATION FAILED. Fix EVERY listed violation while preserving the exact JSON schema and domain ("${draftArchetype}"):
${criticViolations.map((v, idx) => `${idx + 1}. ${v}`).join("\n")}

Original Draft JSON to repair:
${JSON.stringify(parsed)}`;

        const repairParts = [
          { text: repairPrompt },
          ...images.slice(0, 1).map((img) => ({
            inlineData: {
              mimeType: img.mimeType || "image/jpeg",
              data: cleanBase64(img.base64),
            },
          })),
        ];

        const { text: repairedText } = await generateStructuredJsonWithFailover({
          geminiKey,
          systemInstruction,
          userText: repairPrompt,
          images: images.slice(0, 1),
          parts: repairParts,
          maxOutputTokens: 3800,
          temperature: 0.2,
        });
        const repairedParsed = parseModelJson<RawBlueprintResponse>(repairedText);
        if (Array.isArray(repairedParsed.steps) && repairedParsed.steps.length > 0) {
          parsed = repairedParsed;
        }
      } catch (repairErr) {
        console.warn(
          "[blueprint-critic] Silent repair skipped due to transient error:",
          repairErr instanceof Error ? repairErr.message : String(repairErr)
        );
      }
    }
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
      parsed.visual_archetype || resolvedArchetype,
      itemsDetected.length > 0 ? itemsDetected : (body.itemsDetected ?? [])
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
      const holeCm = Number(step.hole_cm);
      const pebblesCm = Number(step.pebbles_cm);
      const soilCm = Number(step.soil_cm);

      const rawStepsLen = (parsed.steps ?? []).length;
      const needsVisual = shouldStepGenerateVisual({
        card_type: cardType,
        title: step.title,
        instruction: step.instruction,
        needsVisual:
          typeof step.needsVisual === "boolean" ? step.needsVisual : undefined,
      });

      return {
        step_number: step.step_number ?? index + 1,
        card_type: cardType,
        title: step.title || `Step ${index + 1}`,
        target_items: Array.isArray(step.target_items) ? step.target_items : [],
        instruction: step.instruction || "",
        needsVisual,
        visual_prompt: needsVisual
          ? buildStepDeltaEditPrompt({
              stepNum: step.step_number ?? index + 1,
              totalSteps: rawStepsLen || 6,
              cardType,
              title: step.title,
              instruction: step.instruction,
              rawPrompt: step.visual_prompt,
              targetItems: Array.isArray(step.target_items) ? step.target_items : [],
              bottleSpec: lockedBottleSpec,
              geometrySpec:
                parsed.geometry_spec?.trim() || lockedGeometrySpec,
              hasPrevStepImage: index > 0,
              hasTargetSketch: true,
            })
          : undefined,
        cut_or_action_label:
          step.cut_or_action_label || step.title || `Step ${index + 1}`,
        total_cm: Number.isFinite(totalCm) && totalCm > 0 ? totalCm : undefined,
        keep_cm: Number.isFinite(keepCm) && keepCm > 0 ? keepCm : undefined,
        discard_cm:
          Number.isFinite(discardCm) && discardCm > 0 ? discardCm : undefined,
        base_width_cm: Number.isFinite(baseW) && baseW > 0 ? baseW : undefined,
        piece_dimensions: Array.isArray(step.piece_dimensions)
          ? step.piece_dimensions
              .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
              .map((p) => p.trim())
              .slice(0, 6)
          : undefined,
        hole_cm: Number.isFinite(holeCm) && holeCm > 0 ? holeCm : undefined,
        pebbles_cm:
          Number.isFinite(pebblesCm) && pebblesCm > 0 ? pebblesCm : undefined,
        soil_cm: Number.isFinite(soilCm) && soilCm > 0 ? soilCm : undefined,
        show_discard:
          Boolean(step.show_discard) ||
          cardType === "cut_prep" ||
          cardType === "trim_straw",
        step_image_status: "idle" as const,
        visual_archetype: projectArchetype,
      };
    });

    if (normalizedSteps.length === 0) {
      return NextResponse.json(
        { error: "Blueprint generation returned empty steps." },
        { status: 502 }
      );
    }

    const finalSteps = normalizedSteps;

    const projectTitle =
      parsed.project_title ||
      body.selectedIdea?.title ||
      "Custom Upcycling Blueprint";
    const finalGeometrySpec =
      (parsed.geometry_spec?.trim() ||
        buildGeometrySpec({
          title: projectTitle,
          description: body.selectedIdea?.description || goal,
          lockedPartSpec: lockedBottleSpec,
          items:
            itemsDetected.length > 0
              ? itemsDetected
              : (body.itemsDetected ?? []),
        })) + (rawDetailedCad ? ` | CAD X/Y/Z SPEC: ${rawDetailedCad}` : "");

    const localSketchMatch =
      getLocalSketchUrl(body.selectedIdea?.slug || projectTitle) || undefined;
    const localRealisticMatch =
      getLocalRealisticUrl(body.selectedIdea?.slug || projectTitle) || undefined;

    return NextResponse.json({
      fallback: false,
      blueprint: {
        slug: body.selectedIdea?.slug,
        materialVisualSpec: lockedBottleSpec,
        detailedVisualSpec: rawDetailedCad || undefined,
        geometrySpec: finalGeometrySpec,
        structuralMechanics: lockedMechanics,
        sketchImage:
          localSketchMatch || body.selectedIdea?.sketchImage || undefined,
        realisticImage:
          localRealisticMatch || body.selectedIdea?.realisticImage || undefined,
        project_title: projectTitle,
        purposeSummary: body.selectedIdea?.purposeSummary,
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
          waste_diverted_g:
            lockedWasteG ?? parsed.impact_metrics?.waste_diverted_g ?? 380,
          co2_prevented_g:
            lockedCo2G ?? parsed.impact_metrics?.co2_prevented_g ?? 980,
          estimated_value_saved_egp:
            parsed.impact_metrics?.estimated_value_saved_egp ?? 180,
        },
        tools_required: Array.isArray(parsed.tools_required)
          ? parsed.tools_required
          : tools,
        steps: finalSteps,
        stepImagesEnabled: true,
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
