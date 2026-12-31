import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

export const SKILL_ZERO_TEXT_RULE =
  "STRICTLY NO text, NO numbers, NO cm labels, NO dimension arrows, NO labels, NO dimension lines, NO dashed measurement guides, NO callout bubbles, NO annotations anywhere inside the image.";

export const SKILL_STRICT_NEGATIVE_CONSTRAINTS =
  "STRICTLY NO floating leaves, NO random cardboard flaps or paper scraps, NO extra straws sticking out of caps, NO extra holes not described in this step, NO melted blobs of glue, NO shape/height drift of the bottle, NO text, NO numbers, NO dimension arrows, NO labels.";

/**
 * Lazy, obvious, or structurally trivial ideas that must NEVER pass the AI/catalog gate.
 */
export const TRIVIAL_LAZY_IDEA_SLUGS = new Set<string>([
  "combo-twin-bottle-desk-station",
]);

export const CREATIVE_CATEGORY_ROTATION = [
  "Home Office",
  "Gardening",
  "Lighting",
  "Wall Storage",
  "Tech Desk",
  "Kitchen",
  "Outdoor",
  "Art Studio",
  "Audio",
  "Decor",
] as const;

export function isLazyOrTrivialIdea(params: {
  slug?: string;
  title?: string;
  description?: string;
  purposeSummary?: string;
}): boolean {
  const slug = (params.slug || "").trim().toLowerCase();
  if (slug && TRIVIAL_LAZY_IDEA_SLUGS.has(slug)) return true;

  const text = `${params.title || ""} ${params.description || ""} ${params.purposeSummary || ""}`;
  return /uncut\s+bottle[s]?\s+(?:in|inside)|closed\s+capped|capped\s+bottle[s]?\s+(?:sitting|placed|inside)|put\s+bottles?\s+in\s+(?:a\s+)?box|decorative\s+only|no\s+purpose/i.test(
    text
  );
}

/**
 * Locks ONE canonical physical silhouette description (`bottleSpec`) for the entire project lifecycle
 * so Step 1 -> Final Step and Realistic Finish never morph shapes, ridges, or cap colors.
 */
export function buildLockedPartSpec(
  items: DetectedWasteItem[] = [],
  rawVisualSpec?: string
): string {
  const cleanRaw = (rawVisualSpec || "").trim();
  const buildParts: string[] = [];

  for (const item of items) {
    const labelBlob = `${item.label} ${item.material} ${item.dimensions_cm}`;
    if (
      /calibration|reference\s*card|white\s*card|scale\s*card|8\.5\s*[×x]\s*5\.4|business\s*card|\bcoin\b|pound\s*coin|credit\s*card|بطاقة|عملة|مرجع/i.test(
        labelBlob
      )
    ) {
      continue;
    }

    const profile = item.visual_profile;
    const capColor = item.cap_color?.trim();
    const accentColor = item.accent_color?.trim();

    if (profile === "food_tray") {
      buildParts.push(
        `${accentColor ? `${accentColor} ` : "matte black "}rigid food-prep takeout tray`
      );
    } else if (profile === "cloth") {
      buildParts.push(
        `${accentColor ? `${accentColor} ` : "woven "}upcycled cotton/denim textile panel`
      );
    } else if (profile === "tin_can") {
      buildParts.push("clean ridged cylindrical metal tin can");
    } else if (profile === "ribbed_pet_bottle") {
      buildParts.push(
        `standard 600ml clear PET bottle with horizontal ribs${capColor ? `, ${capColor} screw cap` : ""}, and 5-petaloid bottom base`
      );
    } else if (profile === "smooth_bottle") {
      buildParts.push(
        `smooth clear PET bottle${capColor ? ` with ${capColor} screw cap` : ""}`
      );
    } else if (profile === "wide_jar") {
      buildParts.push("wide-mouth clear cylindrical glass jar");
    } else if (
      profile === "open_folded_box" ||
      profile === "flat_sheet" ||
      profile === "closed_box"
    ) {
      buildParts.push("brown fluted corrugated kraft cardboard panel");
    } else if (profile === "bent_straw") {
      buildParts.push(
        `${accentColor ? `${accentColor} ` : ""}plastic drinking straw with accordion bend`
      );
    } else if (profile === "straight_straw") {
      buildParts.push(
        `${accentColor ? `${accentColor} ` : ""}straight plastic drinking straw`
      );
    } else if (profile === "plastic_cap") {
      buildParts.push(
        `${accentColor || capColor || "blue"} ribbed plastic screw cap`
      );
    } else {
      buildParts.push(item.label.trim());
    }
  }

  const deduped = Array.from(new Set(buildParts.filter(Boolean)));
  if (deduped.length > 0) {
    return deduped.join("; ");
  }
  if (cleanRaw) return cleanRaw;
  return "standard 600ml clear PET bottle with horizontal ribs, screw cap, and 5-petaloid bottom base";
}

export function buildIdeaAnalysisSkillPrompt(options: {
  goal: string;
  tools: string[];
  excludeTitles: string[];
}): string {
  const rotationHint = CREATIVE_CATEGORY_ROTATION.join(", ");
  const exclusionClause =
    options.excludeTitles.length > 0
      ? `\nROTATION & ANTI-REPEAT GATE (already shown — do NOT repeat): ${options.excludeTitles.slice(-30).join(" | ")}.`
      : "";

  return `CIRCULAR ENGINEERING SKILL (MANDATORY):
1) AESTHETIC & ANTI-TRIVIAL GATE:
   - STRICTLY REJECT lazy, ugly, or obvious ideas (e.g., "put uncut bottles inside an open cardboard box", closed bottles sitting in boxes, or decorative filler with no function).
   - Every selected concept MUST require genuine structural transformation (cutting, slotting, interlocking, folding, hinge scoring, or mounting), real everyday utility, and clean minimalist Scandinavian/editorial aesthetics.
2) CREATIVE DIVERSITY & CATEGORY ROTATION:
   - Rotate across distinct functional categories (${rotationHint}) so every scan surfaces 3 genuinely distinct designs.
   - Respect Goal bias: ${options.goal === "Auto" ? "balanced creative utility across categories" : options.goal}. Tools: ${options.tools.join(", ")}.
3) STRICT MATERIAL-TYPE GATE & REAL-WORLD PHYSICS:
   - REQUIRED MATERIALS SUBSET RULE: Every suggested idea MUST obey \`requiredMaterials ⊆ detectedMaterials\`. NEVER suggest PET Bottle concepts when a user uploads a Black Food Tray, Cardboard Box, Tin Can, or Cloth!
   - Only use objects visibly present in the photo (IGNORE any scale coin or 8.5×5.4 cm reference card as a build material).
   - Cardboard/paper builds MUST stay 100% dry (no water, soil, or liquids).
   - Plastic drinking straws CANNOT wick water upward via capillary action; use cotton cloth/string for wicking or use straws only as rigid perches, axles, or top-down watering tubes.
4) LOCKED PART SPEC ("material_visual_spec"):
   - Extract ONE concise canonical material spec describing exact bottle silhouette, rib pattern, base shape (e.g. 5-petaloid), screw cap color, kraft cardboard fluting, or straw profile from the photo.${exclusionClause}`;
}

export function buildBlueprintSkillPrompt(params: {
  title: string;
  archetype: VisualArchetype;
  bottleSpec: string;
}): string {
  return `CIRCULAR ENGINEERING & VISUAL CONSISTENCY SKILL (LOCKED):
- Locked Part Geometry ("bottleSpec"): ${params.bottleSpec}.
- Target Project: "${params.title}" (archetype: ${params.archetype}).
- ZERO PREMATURE FEATURES RULE:
  1) Step 1 ("inventory"): Intact, clean, uncut, un-holed raw parts ONLY matching bottleSpec. NO holes, NO cut openings, NO glue, NO seeds, NO soil, NO plants, NO pens.
  2) Step 2 ("measure_mark"): Single isolated part being marked ONLY. NO holes cut yet, NO seeds/plants, NO finished multi-part assembly beside it.
  3) Cut/Punch Step ("cut_prep" / "punch_hole" / "trim_straw" / "trim_punch"): Holes and cut openings appear ONLY in this explicit cutting/punching step.
  4) Glue Step ("glue_cure"): Glue appears ONLY as a tiny, neat thin bead strictly at the contact seam (NEVER giant melted blobs or puddles).
  5) Final Step ("final"): Seeds, plants, birdseed, pens, or everyday items appear ONLY in the final completed step inside the finished object.
- VISUAL_PROMPT RULES:
  * Write each step's "visual_prompt" in English describing ONLY the exact single incremental change for that step in crisp #114B5F editorial line-art on a #FAFDFC pure off-white background.
  * NEVER bake numbers, cm text, dashed lines, or arrows into image prompts — all cm numbers belong strictly in JSON measurement fields for UI pills.
  * Always honor negative constraints: ${SKILL_STRICT_NEGATIVE_CONSTRAINTS}`;
}

export function buildStepDeltaEditPrompt(params: {
  stepNum: number;
  totalSteps: number;
  cardType?: string;
  title?: string;
  instruction?: string;
  rawPrompt?: string;
  targetItems?: string[];
  bottleSpec: string;
  hasPrevStepImage: boolean;
  hasTargetSketch: boolean;
  qaRetryFeedback?: string;
}): string {
  const stepNum = Math.max(1, params.stepNum);
  const totalSteps = Math.max(stepNum, params.totalSteps);
  const isFinalStep =
    params.cardType === "final" || stepNum >= totalSteps;
  const isMarkStep = params.cardType === "measure_mark" || stepNum === 2;
  const isGlueStep = params.cardType === "glue_cure";
  const isCutOrPunchStep =
    params.cardType === "cut_prep" ||
    params.cardType === "punch_hole" ||
    params.cardType === "trim_straw" ||
    params.cardType === "trim_punch";
  const isAssemblyStep =
    params.cardType === "assembly" ||
    params.cardType === "thread_straw" ||
    params.cardType === "fill_water" ||
    params.cardType === "fill_soil";

  const cleanAction = (
    params.rawPrompt?.trim() ||
    params.instruction?.trim() ||
    params.title?.trim() ||
    "clean preparation step"
  )
    .replace(/The cut line marked clearly with a dashed line.*?style\.?/gi, "")
    .replace(/Mark the exact cut line clearly.*?grounded\.?/gi, "")
    .replace(/labeled with\s*['"]?[^'"]+['"]?/gi, "")
    .replace(/\b\d+(\.\d+)?\s*(?:cm|mm)\b/gi, "")
    .replace(/\bdashed (teal |cut |measurement )?line(s)?\b/gi, "clean edge")
    .replace(/\s{2,}/g, " ")
    .replace(/\.+$/, "")
    .trim();

  const activeParts =
    params.targetItems && params.targetItems.length > 0
      ? ` Active parts: ${params.targetItems.join(", ")}.`
      : "";

  let phaseDeltaRule = "";
  if (stepNum === 1 || params.cardType === "inventory") {
    phaseDeltaRule =
      "STEP 1 (GATHER): Intact, clean, uncut, unmarked, un-holed starting raw materials ONLY matching bottleSpec. Zero marker lines, zero cuts, zero slots, zero holes, zero glue, zero finished contents.";
  } else if (isMarkStep) {
    phaseDeltaRule =
      "STEP 2 (MARK): Show the same starting material WITH bold dark-teal (#114B5F) straight marker cut/fold lines drawn visibly directly on its surface. STRICTLY NO scissors, NO cut separation yet, zero text/numbers.";
  } else if (isCutOrPunchStep) {
    phaseDeltaRule =
      "STEP 3 (CUT/PREP): Show clearly separated cut pieces, strips, or halved parts with visible rectangular half-slots, notches, or clean circular holes laid neatly side-by-side (visibly cut apart — MUST look clearly different from Step 2!).";
  } else if (isAssemblyStep) {
    phaseDeltaRule =
      "STEP 4 (SLOT/JOIN): Show 2–3 cut pieces mid-assembly sliding together perpendicularly at 90 degrees through their half-slots (or joining directly into the base frame) — visibly partially assembled and clearly different from Step 3!";
  } else if (isGlueStep) {
    phaseDeltaRule =
      "GLUE STEP: Show ONLY a tiny, neat thin adhesive bead strictly at the exact contact seam (NO giant melted puddles, NO seeds, NO plants).";
  } else if (isFinalStep) {
    phaseDeltaRule =
      "FINAL STEP: Show the complete, fully assembled product cleanly finished matching the exact target concept sketch, with all parts interlocked and grounded.";
  } else {
    phaseDeltaRule =
      "Apply ONLY this single step transformation clearly while keeping parts grounded.";
  }

  const qaCorrection = params.qaRetryFeedback?.trim()
    ? ` MANDATORY QA CORRECTION: ${params.qaRetryFeedback.trim()}.`
    : "";

  const styleFooter = `Crisp uniform #114B5F dark-teal editorial line-art with subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft) on a clean solid #FAFDFC pure off-white background, isometric 3/4 view. ${phaseDeltaRule}${qaCorrection} ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE} 4:3 composition.`;

  if (stepNum === 1) {
    return `Draw Step 1 (starting intact materials inventory ONLY): neatly lay out the exact intact, uncut, unmarked, un-holed starting parts matching: ${params.bottleSpec}.${activeParts} ${styleFooter}`;
  }

  if (isFinalStep && params.hasPrevStepImage && params.hasTargetSketch) {
    return `REFERENCE IMAGE 1 is the mid-build state from Step ${stepNum - 1}. REFERENCE IMAGE 2 is the approved target finished concept sketch. Keep the exact same material silhouette and camera angle from Reference Image 1 while completing the final step ("${params.title || "Final assembly"}") so the finished object matches Reference Image 2 cleanly: ${cleanAction}.${activeParts} ${styleFooter}`;
  }

  if (params.hasPrevStepImage) {
    return `REFERENCE IMAGE 1 shows Step ${stepNum - 1}. Keep the exact same material profile, proportions, and clean #FAFDFC studio background, and TRANSFORM the scene visibly to show ONLY Step ${stepNum}'s physical delta ("${params.title || cleanAction}"): ${cleanAction}.${activeParts} Do NOT repeat Step ${stepNum - 1} unchanged! Do NOT add leftover scraps, leaves, or baked text. ${styleFooter}`;
  }

  return `Single isolated illustration matching locked geometry (${params.bottleSpec}): ${cleanAction}.${activeParts} ${styleFooter}`;
}

export function buildVisualIsolationSkillPrompt(
  objectDescription: string,
  mode: "sketch" | "realistic"
): string {
  const clean = objectDescription.trim() || "a minimalist upcycled home design object";
  if (mode === "realistic") {
    return `${clean}. Photorealistic Scandinavian studio photograph matching the EXACT geometry, part count, orientation, and placement of the reference sketch. NO upside-down bottles, NO merged/fused bottles, NO extra caps, NO missing parts. Crisp bright off-white tabletop (#F4F7F6) and soft plastered wall background, diffused natural window daylight, realistic shadows, clean corrugated kraft edges where cardboard is used, tasteful minimal finishing touches (matte sage/terracotta accent band or neat jute twine). ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE} 4:3 composition.`;
  }
  return `${clean}. Single isolated finished product centered on a clean solid #FAFDFC pure off-white background. Isometric 3/4 view. Crisp uniform #114B5F dark-teal line-art with subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft). All parts physically connected, glued, or slotted together with realistic gravity and contact points. ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE} 4:3 composition.`;
}
