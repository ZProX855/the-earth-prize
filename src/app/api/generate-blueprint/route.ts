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
} from "@/lib/conceptAssetManifest";
import { selectGoldenBenchmark } from "@/lib/goldenBlueprints";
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
    purposeSummary?: string;
    title: string;
    description: string;
    visual_archetype?: VisualArchetype;
  };
  itemsDetected?: DetectedWasteItem[];
  dispatchStepImages?: boolean;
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
    const lockedGeometrySpec = buildGeometrySpec({
      title: body.selectedIdea?.title || "Upcycling Build",
      description: body.selectedIdea?.description || goal,
      lockedPartSpec: lockedBottleSpec,
      items: body.itemsDetected ?? [],
    });
    const skillBlueprintBlock = buildBlueprintSkillPrompt({
      title: body.selectedIdea?.title || "Upcycling Build",
      archetype: resolvedArchetype,
      bottleSpec: lockedBottleSpec,
      geometrySpec: lockedGeometrySpec,
    });
    const materialSpecLine = `\nLocked raw part spec ("bottleSpec" — preserve identical silhouette/ridges/base/cap across EVERY step): ${lockedBottleSpec}.`;

    const systemInstruction = `Lead Circular Fabrication Engineer. ${langRule}
${skillBlueprintBlock}
MATERIAL PHYSICS RULE: You may ONLY use objects physically visible in the photo (strictly IGNORE any calibration coin or card as a build material — it is strictly for cm scale). Never instruct the user to put water, soil, or liquids inside paper/cardboard. Never hallucinate cylinders, bottles, caps, or straws not in detected items.
REAL-WORLD FUNCTION RULE: Plastic straws CANNOT wick water upward by capillary action—for planters, use a folded cotton cloth strip, cotton string, or paper towel as a wick through the cap, OR use a plastic straw strictly as a top-down gravity watering/aeration tube.
NO-ROPE RULE: Do NOT use ropes, twine, or cords for binding unless the design specifically uses a flat cardboard joint or bottle cap screw.
Create a KID-FRIENDLY, ULTRA-CLEAR STEP-BY-STEP MANUAL for: "${body.selectedIdea?.title || "Upcycling Build"}" (${body.selectedIdea?.description || goal}), archetype "${resolvedArchetype}".
Tools allowed: ${tools.join(", ")}.${knownItemsSummary}${materialSpecLine}${goldenContext}${feedbackContext}

CONCISE STEP COUNT & IMAGE BUDGET RULE (STRICTLY 5 TO 6 STEPS MAX):
Combine prep steps cleanly and set "needsVisual" honestly so AI image credits are spent ONLY on real physical transformations:
- Step 1 ("inventory", needsVisual: false): Gather and rinse/dry intact starting material (text checklist only, NO AI image needed).
- Step 2 ("measure_mark", needsVisual: true): Draw straight marker lines on the exact uploaded object with cm measurements.
- Step 3 ("cut_prep" / "punch_hole", needsVisual: true): Cut slots/notches or poke drainage holes (include keep_cm, discard_cm, show_discard).
- Step 4 ("assembly" / "fill_soil" / "glue_cure", needsVisual: true): Fit pieces/dividers or add soil/drain layer cleanly (or if glue-cure wait, set needsVisual: false).
- Step 5–6 ("final", needsVisual: true): Completed working build with real items inside, checking smooth edges and stability.

CRITICAL VISUAL_PROMPT RULE (for every needsVisual: true step):
Write a detailed, exact "visual_prompt" in English matching this exact editorial line-art catalog template:
"Single isolated illustration of [exact step action matching locked bottleSpec — NEVER invent a 4-compartment grid on an open single tray or add stray green/beige blocks], clean uniform #114B5F dark-teal strokes, subtle #119DA4 teal, #49974E botanical green, and #E8D8C3 kraft flat accents on a crisp #FAFDFC warm-white background, isometric 3/4 view. ${ZERO_TEXT_RULE} 4:3 composition."
- NEVER bake numbers, cm text, dashed measurement guides, arrows, or labels like 'TRAY 1' inside images!

MANDATORY SELF-VERIFICATION CRITIC CHECKLIST:
1) Total steps array length MUST be between 5 and 7 inclusive.
2) Every cut/trim step states BOTH keep_cm and discard_cm plus show_discard: true.
3) NEVER claim a plastic straw wicks water upward by capillary action.
4) Final step explicitly checks rim finger-safety, balance stability, and material suitability.
5) Zero snake_case strings in target_items or titles, NEVER use vague labels like "Top Detail" or "Base Unit".
6) STRICT DOMAIN CONSISTENCY: NEVER output "wick", "soil", or "water reservoir" unless this project is a planter ("self_watering_planter" / "vertical_planter").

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
      "visual_profile": "ribbed_pet_bottle" | "smooth_bottle" | "wide_jar" | "food_tray" | "tin_can" | "cloth" | "open_folded_box" | "flat_sheet" | "closed_box" | "bent_straw" | "straight_straw" | "plastic_cap" | "cut_ring",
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
      "hole_cm": number,
      "pebbles_cm": number,
      "soil_cm": number,
      "show_discard": boolean
    }
  ],
  "finishing_tips": string[],
  "best_finish_prompt": string
}`;

    const userPromptText = `Tools: ${tools.join(", ")}. Concept: ${body.selectedIdea?.title || "Auto"} (archetype: ${resolvedArchetype}). Language: ${language}. Generate complete atomic micro-steps JSON with exact cm values.`;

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
      parsed.geometry_spec?.trim() ||
      buildGeometrySpec({
        title: projectTitle,
        description: body.selectedIdea?.description || goal,
        lockedPartSpec: lockedBottleSpec,
        items:
          itemsDetected.length > 0
            ? itemsDetected
            : (body.itemsDetected ?? []),
      });

    const localSketchMatch =
      getLocalSketchUrl(body.selectedIdea?.slug || projectTitle) || undefined;
    const localRealisticMatch =
      getLocalRealisticUrl(body.selectedIdea?.slug || projectTitle) || undefined;

    return NextResponse.json({
      fallback: false,
      blueprint: {
        slug: body.selectedIdea?.slug,
        materialVisualSpec: lockedBottleSpec,
        geometrySpec: finalGeometrySpec,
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
          waste_diverted_g: parsed.impact_metrics?.waste_diverted_g ?? 380,
          co2_prevented_g: parsed.impact_metrics?.co2_prevented_g ?? 980,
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
