import { getCalibratedBoundsCm } from "@/lib/vision/calibration";
import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

export const SKILL_ZERO_TEXT_RULE =
  "STRICTLY NO text, NO numbers, NO cm labels, NO dimension arrows, NO baked-in part labels like 'TRAY 1', 'BOTTLE 1', or 'STEP 1', NO dimension lines, NO dashed measurement guides, NO callout bubbles, NO annotations anywhere inside the image.";

export const SKILL_STRICT_NEGATIVE_CONSTRAINTS =
  "STRICTLY NO vertical fluted ridges or ribs along outer tray walls, NO thick brick-like walls, NO sharp 90-degree wooden or cardboard box corners, NO oversized planter boxes, NO absurdly shrunken miniature pots, NO floating leaves, NO random green or beige blocks, NO hallucinated 4-compartment grids on an open single-cavity tray, NO random cardboard flaps or paper scraps, NO extra straws sticking out of caps, NO extra holes not described in this step, NO unmentioned wire hooks or central metal rods or axle pins, NO messy spiral ribbons, NO melted blobs of glue, NO shape/height drift of the main object, NO baked-in text labels like 'TRAY 1', NO numbers, NO dimension arrows.";

/**
 * Lazy, obvious, or structurally trivial ideas that must NEVER pass the AI/catalog gate.
 */
export const TRIVIAL_LAZY_IDEA_SLUGS = new Set<string>([
  "combo-twin-bottle-desk-station",
  "tray-entryway-key-valet",
  "pet-garden-spinner",
  "straw-cable-spiral-wrap",
  "straw-geometric-star-decor",
  "straw-kinetic-mobile",
  "cloth-braided-hot-trivet",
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
  return /uncut\s+bottle[s]?\s+(?:in|inside)|closed\s+capped|capped\s+bottle[s]?\s+(?:sitting|placed|inside)|put\s+bottles?\s+in\s+(?:a\s+)?box|just\s+(?:wash|rinse)\s+(?:the\s+)?tray|put\s+keys?\s+in\s+(?:it|tray)|decorative\s+only|no\s+purpose|\b(?:pens?\s+(?:in|through|into)\s+(?:shoe|clog|crocs?)\s*(?:holes?|vents?)|(?:loop|thread|route)\s+cables?\s+through\s+(?:shoe|clog|crocs?)?\s*vents?|hang(?:ing)?\s+(?:the\s+)?(?:whole|intact)?\s*(?:shoe|clog|crocs?|slipper)|fill\s+(?:the\s+)?(?:shoe|clog|crocs?)\s+with\s+soil)\b|\b(?:helical|spiral\s+vanes|spiral-slit|interwoven\s+ribbon|himmeli|octahedral|kinetic\s+mobile|central\s+axle)\b/i.test(
    text
  );
}

/**
 * Builds ONE canonical locked geometry specification so Steps 1..N and the
 * Concept Sketch share identical cut patterns, part counts, and orientation
 * with zero unmentioned wire hooks, central rods, or sudden Step 5 morphs.
 */
export function buildGeometrySpec(params: {
  title: string;
  description?: string;
  lockedPartSpec: string;
  items?: DetectedWasteItem[];
}): string {
  const itemsSummary =
    params.items && params.items.length > 0
      ? params.items
          .map(
            (i) =>
              `${i.quantity ?? 1}x ${i.label.trim()}${i.dimensions_cm ? ` (${i.dimensions_cm})` : ""}`
          )
          .join(", ")
      : params.lockedPartSpec;

  const cleanDesc = (params.description || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);

  return `LOCKED BUILD GEOMETRY for "${params.title}": Parts=[${itemsSummary}]. Cut & Fold Plan=[${cleanDesc || "Simple straight/U-shaped household scissor cuts and crisp folds only"}]. Orientation=[consistent upright isometric 3/4 view matching the concept sketch]. Forbidden=[NO unmentioned wire hooks, NO central rods/axles, NO spiral ribbons, NO extra unmentioned items].`;
}

/**
 * Decides whether a blueprint step depicts a genuine physical/visual transformation
 * worthy of generating an AI illustration (`needsVisual: true`), or a trivial prep checklist
 * step (`Gather`, `Wash & Dry`, `Let sit`) that needs ZERO AI image credits.
 */
export function shouldStepGenerateVisual(step: {
  card_type?: string;
  title?: string;
  instruction?: string;
  needsVisual?: boolean;
}): boolean {
  if (step.card_type === "inventory") return false;

  const titleText = `${step.title || ""}`.trim();
  const text = `${titleText} ${step.instruction || ""}`.trim();

  // Active physical/assembly actions MUST ALWAYS generate an illustration —
  // even if the LLM mistakenly set needsVisual: false (e.g. "Step 5: Glue the corners")!
  const hasActivePhysicalAction =
    /\b(mark|measure|draw|score|cut|slice|trim|notch|slot|hole|pierce|poke|drill|fold|bend|hinge|glue|bond|stick|apply\s+(?:a\s+)?(?:tiny\s+)?(?:dot|line|bead)?\s*(?:of\s+)?glue|corner\s*tabs?|assemble|join|insert|attach|wrap|tie|ribbon|twine|bow|cord|finished|final|complete|رسم|قياس|قص|ثقب|طي|لصق|غراء|ربط|خيط|شريط|تجميع|نهائي)\b/i.test(
      text
    );

  // Quick Prep Checklist is strictly reserved for gathering tools or passive waiting/drying only
  const isPureGatherOrWait =
    /^(?:step\s*\d+\s*[:.-]?\s*)?(?:gather|collect|wash|rinse|clean|dry|wipe|soak|prep|wait|let\s+(?:it\s+)?(?:sit|dry|cure))\b/i.test(
      titleText
    ) ||
    /\b(wash\s+(?:and|&)\s+dry|rinse\s+(?:and|&)\s+dry|wipe\s+(?:clean|dry)|gather\s+your)\b/i.test(
      text
    );
  const isPassiveCureOnly =
    /\b(let\s+(?:it\s+)?(?:sit|dry|cure)\s+(?:for|until)|allow\s+(?:it\s+)?to\s+dry)\b/i.test(
      text
    ) && !/\b(apply|dot|press|fold|glue\s+the\s+corners|tie|wrap|ribbon|twine|attach)\b/i.test(text);

  if ((isPureGatherOrWait && !hasActivePhysicalAction) || isPassiveCureOnly) {
    return false;
  }

  if (step.needsVisual === false && !hasActivePhysicalAction) {
    return false;
  }

  return (
    step.card_type === "measure_mark" ||
    step.card_type === "cut_prep" ||
    step.card_type === "punch_hole" ||
    step.card_type === "trim_straw" ||
    step.card_type === "trim_punch" ||
    step.card_type === "thread_straw" ||
    step.card_type === "assembly" ||
    step.card_type === "glue_cure" ||
    step.card_type === "fill_water" ||
    step.card_type === "fill_soil" ||
    step.card_type === "final" ||
    hasActivePhysicalAction
  );
}

/**
 * Locks ONE canonical physical silhouette description (`bottleSpec`) for the entire project lifecycle
 * so Step 1 -> Final Step and Realistic Finish preserve exact uploaded shape & dimensions.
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
    const geom = item.geometry_features?.trim();
    const dimTag = item.dimensions_cm?.trim() ? ` (${item.dimensions_cm.trim()})` : "";

    if (profile === "food_tray") {
      buildParts.push(
        `${geom || `thin-walled (~1–1.5 mm) ${accentColor ? `${accentColor} ` : "matte/satin black "}thermoformed plastic takeout tray with SMOOTH flat sloped outer side walls (NO vertical ribs or fluting on outside walls), smoothly rounded corners, flared outward top rim/lip, and embossed square waffle-grid flat interior bottom clearly visible beneath items (NOT a thick brick box, NO built-in molded grid compartments)`}${dimTag}`
      );
    } else if (profile === "footwear_foam") {
      buildParts.push(
        `${geom || `${accentColor ? `${accentColor} ` : ""}molded EVA foam clog/shoe/sandal (${item.exactName || item.label}) — STRICTLY NO water bottles, NO cardboard boxes, NO unrelated containers`}${dimTag}`
      );
    } else if (profile === "other_item") {
      buildParts.push(
        `${geom || `${accentColor ? `${accentColor} ` : ""}${item.exactName || item.label} made of ${item.material} — preserve its exact visible shape and material (NO unrelated bottles or boxes)`}${dimTag}`
      );
    } else if (profile === "cloth") {
      buildParts.push(
        `${accentColor ? `${accentColor} ` : "woven "}upcycled cotton/denim textile panel${dimTag}`
      );
    } else if (profile === "tin_can") {
      buildParts.push(`clean ridged cylindrical metal tin can${dimTag}`);
    } else if (profile === "ribbed_pet_bottle") {
      buildParts.push(
        `standard 600ml clear PET bottle with horizontal ribs${capColor ? `, ${capColor} screw cap` : ""}, and 5-petaloid bottom base${dimTag}`
      );
    } else if (profile === "smooth_bottle") {
      buildParts.push(
        `smooth clear PET bottle${capColor ? ` with ${capColor} screw cap` : ""}${dimTag}`
      );
    } else if (profile === "narrow_neck_glass_bottle") {
      buildParts.push(
        `${geom || `${accentColor ? `${accentColor} ` : ""}narrow-neck glass bottle`} — STRICTLY preserve the exact narrow-neck square/rectangular glass bottle silhouette (NEVER morph into a wide-mouth mason jar or round canning jar!)${dimTag}`
      );
    } else if (profile === "wide_jar") {
      buildParts.push(`wide-mouth clear cylindrical glass jar${dimTag}`);
    } else if (
      profile === "open_folded_box" ||
      profile === "flat_sheet" ||
      profile === "closed_box"
    ) {
      buildParts.push(
        `${geom || "brown fluted corrugated kraft cardboard panel"}${dimTag}`
      );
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
      buildParts.push(`${geom || item.label.trim()}${dimTag}`);
    }
  }

  const deduped = Array.from(new Set(buildParts.filter(Boolean)));
  if (cleanRaw && deduped.length === 0) {
    return cleanRaw;
  }
  if (deduped.length > 0) {
    const baseSpec = deduped.join("; ");
    const bounds = getCalibratedBoundsCm(items);
    if (
      cleanRaw &&
      cleanRaw.length > 20 &&
      !/bottle/i.test(cleanRaw) === !/bottle/i.test(baseSpec) &&
      !baseSpec.toLowerCase().includes(cleanRaw.slice(0, 18).toLowerCase())
    ) {
      return `${cleanRaw} (${baseSpec})`;
    }
    return bounds.summaryText && !baseSpec.includes("cm")
      ? `${baseSpec} [${bounds.summaryText}]`
      : baseSpec;
  }
  return "the exact uploaded recycled item matching its visible shape, color, and material (NO unrelated water bottles, boxes, or containers)";
}

export function buildIdeaAnalysisSkillPrompt(options: {
  goal: string;
  tools: string[];
  excludeTitles: string[];
  customTags?: string[];
  sizeSanityNote?: string | null;
}): string {
  const rotationHint = CREATIVE_CATEGORY_ROTATION.join(", ");
  const exclusionClause =
    options.excludeTitles.length > 0
      ? `\nROTATION & ANTI-REPEAT GATE (already shown — do NOT repeat): ${options.excludeTitles.slice(-30).join(" | ")}.`
      : "";
  const activeTags = (options.customTags ?? [])
    .map((t) => t.trim())
    .filter(Boolean);
  const customFocusClause =
    activeTags.length > 0
      ? `\nCUSTOM USER FOCUS / SEMANTIC EXPANSION (HIGHEST PRIORITY):
   - The user explicitly chose to build: ${activeTags.map((t) => `"${t}"`).join(", ")}.
   - Interpret these tags SEMANTICALLY (NOT literal string matching only)! Example: "Device Holder" -> Phone Stand, Tablet Holder, Laptop Riser, Headphone Stand, Watch Stand, Sound Amplifier, or Charging Dock.
   - Return 3 DISTINCT, genuinely useful ideas matching this user intent using the detected waste material(s).
   - If the requested item exceeds the coin-calibrated dimensions of the detected material, EITHER offer realistic compact builds matching the same intent OR clearly note extra cardboard/materials needed (never pretend a tiny ~9×11.5 cm tray can hold a full laptop alone!).${options.sizeSanityNote ? `\n   - SIZE SANITY NOTE: ${options.sizeSanityNote}` : ""}`
      : "";

  return `CIRCULAR ENGINEERING SKILL (MANDATORY):
1) REAL COIN-SCALE CALIBRATION & PHYSICS GATE:
   - First look for a reference coin (Egyptian 1 EGP coin = 25.0 mm = 2.5 cm diameter) or standard card (8.5 x 5.4 cm).
   - Compare the main object's bounding box against the coin's pixel diameter to compute true width_cm x length_cm x height_cm BEFORE picking any concept!
   - STRICT PHYSICAL FIT RULE: NEVER suggest holding items larger than the measured object (for example, NEVER suggest a Sunglasses Tray if the tray is shorter than 14.5 cm; standard sunglasses are ~13.5–14.5 cm).
2) AESTHETIC, SCISSOR-BUILDABLE & ANTI-TRIVIAL GATE:
   - STRICTLY REJECT lazy ideas (e.g., "just wash the tray and put keys in it", uncut bottles inside a box, closed bottles sitting in boxes) AND reject messy spiral, helical, interwoven ribbon, hanging wire-hook, or central-axle designs that cannot be cut cleanly with household scissors in 5 steps.
   - Every selected concept MUST use simple, repeatable straight/U-shaped scissor cuts, clean punch holes, or straight folds where Step 1 -> Step 2 -> Step 3 -> Step 4 builds smoothly into the exact Final Result.
3) PLAIN, HUMAN, GRADE 6–8 ENGLISH COPY:
   - Write crisp, everyday titles and descriptions (e.g. "Mini herb tray — poke small drain holes in the bottom so sprouts grow without rotting."). Avoid stiff academic jargon.
   - "purpose_summary" answers "Why build this?" in ONE fresh practical benefit sentence (NEVER repeat the description!).
4) PHYSICAL CONSERVATION & SINGLE-ITEM ANATOMY GATE (CRITICAL):
   - Count REAL anatomical parts strictly! A single 1x PET bottle has EXACTLY ONE threaded neck/cap, ONE shoulder, ONE ribbed cylinder wall, and ONE bottom base.
   - AUTO-REJECT any idea that claims "two bottle necks", "two bottle collars/rims", "dual flange spool", or "two bottle bases" from a SINGLE bottle unless usedQuantity >= 2 is explicitly required AND surfaced as "+ Needs: 1x extra identical bottle".
   - NEVER invent rigid molded industrial discs, hubs, or extruded flanges from thin flexible plastic bottles or flat sheets. Keep every cut piece faithful to the real bottle/box/item profile (neck, shoulder, ribbed wall, base).
5) STRICT MATERIAL-TYPE & VISUAL FIDELITY GATE:
   - REQUIRED MATERIALS SUBSET RULE: Obey \`requiredMaterials ⊆ detectedMaterials\`. NEVER suggest PET Bottle concepts when a Black Food Tray, Cardboard Box, Tin Can, or Cloth is uploaded!
   - GLASS BOTTLE SILHOUETTE LOCK: If the uploaded item is a narrow-neck square/rectangular glass bottle, classify visual_profile as "narrow_neck_glass_bottle", preserve that exact silhouette ("narrow-neck square glass bottle"), and NEVER morph it into wide-mouth mason jars or suggest "Labelled Pantry Dry Jars" / "Mounted Bathroom Jar Duo"!
   - HONEST EXTRA-PARTS RULE: EVERY non-input object visible in the proposed build (extra bottles/jars, wooden lids, cardboard carrier, wall brackets, cork stopper, LED light, jute twine, pebbles/soil) MUST be explicitly listed in "extra_needed"!
   - Extract exact "geometry_features" and "material_visual_spec" matching ONLY the real uploaded shape (e.g., "1 single open matte black rectangular tray with rounded corners and flat waffle-textured bottom, NO built-in 4-grid compartments"). Ignore any calibration coin or card as a build material.
   - Cardboard/paper builds stay 100% dry. Plastic drinking straws cannot wick water upward.
5) SMART 3-IDEA BALANCED MIX & CREATIVE DIVERSITY (${activeTags.length > 0 ? `Custom Focus: ${activeTags.join(", ")}` : options.goal === "Auto" ? "balanced rotation" : options.goal}, tools: ${options.tools.join(", ")}):
   - ${activeTags.length > 0 ? "Prioritize 3 distinct builds matching the user's selected Custom Focus tag(s), mixing solo-item fits and clearly labeled multi-unit/extra-material upgrades where helpful." : `Always aim for a smart mix of 3 concepts:
     * 1 concept using ONLY the uploaded item(s) (1x) with zero extra materials.
     * 2 higher-value, more creative concepts that either use multiple identical units (e.g. 2x Food Tray hinged/stacked) OR add 1–2 simple household extras (scrap cardboard, rubber bands, clips, note card).`}
   - ${activeTags.length > 0 ? "Keep variety across the 3 options even inside the same focus area." : `Pick 3 distinct categories from (${rotationHint}).`}${customFocusClause}${exclusionClause}`;
}

export function buildBlueprintSkillPrompt(params: {
  title: string;
  archetype: VisualArchetype;
  bottleSpec: string;
  geometrySpec?: string;
}): string {
  return `CIRCULAR ENGINEERING & VISUAL CONSISTENCY SKILL (LOCKED):
- Locked Part Geometry ("bottleSpec"): ${params.bottleSpec}.
${params.geometrySpec ? `- Locked Build Spec ("geometrySpec"): ${params.geometrySpec}\n` : ""}- Target Project: "${params.title}" (archetype: ${params.archetype}).
- ENGINEERING MULTI-PART STEP SEQUENCE (5–8 STEPS — use 6–8 steps for multi-part interlocking builds!):
  * Every cut/fold MUST be cleanly achievable with household scissors using simple straight, curved, or U-shaped cuts (NO spiral vanes, NO unmentioned wire hooks, NO central rods, NO misleading "X-shape" copy unless the design literally folds into an X-shape!).
  * For multi-part interlocking builds (e.g., laptop riser, multi-tier rack, slotted organizer):
    1) Inventory / Prep (text checklist, needsVisual: false)
    2) Flat Pattern / Marking — Top-Down (uncut flat sheet with ALL distinct part outlines & slots drawn, needsVisual: true)
    3) Cut & Separate Parts — Top-Down Exploded Flat-Lay (ALL cut pieces completely separated and laid flat side-by-side showing notches, needsVisual: true)
    4) Base Frame Assembly (ONLY base supports & cross braces sliding together, needsVisual: true)
    5) Attach Top Deck / Upper Tier / Dividers (locking the final major panel onto the base frame, needsVisual: true)
    6) Final Completed Check (exact completed build matching targetFinalReference 1-to-1, needsVisual: true)
- STEP IMAGE BUDGETING RULE ("needsVisual"):
  * Set "needsVisual": false ONLY on pure non-visual gathering or passive waiting/drying steps ("Gather materials", "Wash and dry", "Wipe clean", "Let sit 5 min to dry").
  * Set "needsVisual": true on ALL active making steps — INCLUDING "Glue the corners", Mark & Measure, Cut / Notch / Punch Holes, Fold / Slot / Assemble, Tie Ribbon / Jute Twine, and Final Finished Build!
- FINISHING ACCESSORY / RIBBON-TYING PARITY RULE:
  * If the final product or targetFinalReference shows ANY finishing accessory (e.g., jute twine, ribbon bow, cork stopper, LED light, handle cord), you MUST include an explicit instruction before the Final Check telling the user to attach or tie it (e.g., "Tie the jute twine in a neat bow around the closed box"). NEVER let a ribbon/bow suddenly appear in the Final Step without explaining it first!
- TOPOLOGICAL HONESTY & PART CONSERVATION RULE:
  * Every cut piece in Step 1 -> Step N -> Final MUST come honestly from the real uploaded part anatomy (e.g. 1x PET bottle = 1 neck, 1 shoulder, 1 ribbed wall, 1 base).
  * Hollow cylinder rings CANNOT magically turn into solid circular flat discs with a protruding central hub! If the cutting step yields hollow rings, the assembled final product MUST visibly be built from hollow rings.
- ZERO PREMATURE FEATURES RULE:
  1) Mark Step ("measure_mark"): Single isolated part matching locked bottleSpec with clean marker cut lines ONLY. No holes cut yet, no stray blocks, no finished multi-part items beside it.
  2) Cut/Punch Step ("cut_prep" / "punch_hole" / "trim_straw" / "trim_punch"): Holes, notches, or cut openings appear ONLY in this cutting step.
  3) Glue Step ("glue_cure"): Tiny, neat thin bead strictly at the contact seam (never puddles).
  4) Final Step ("final"): Finished object with realistic contents (sprouts, pens, coins, cords) matching exact size.
- EXACT PER-PIECE DIMENSIONS & TAB/SLOT PARITY RULE (CRITICAL FOR CARDBOARD & MULTI-PART BUILDS):
  * On Step 2 ("measure_mark") and Step 3 ("cut_prep"), ALWAYS populate "piece_dimensions" with REAL per-piece dimensions for EVERY distinct cut piece (e.g., ["Triangle: 15 × 12 cm", "Base: 14 × 10 cm"] or ["Side Support ×2: 24 × 14 cm", "Cross Brace ×2: 18 × 6 cm"]) — NEVER repeat only the outer sheet total (e.g. "21.7 cm")!
  * EQUAL PAIRED GEOMETRY: Both paired base plates / side supports (e.g., left & right Bookends base plates) MUST share identical equal dimensions across Step 3, Step 4, and the Final Completed Check!
  * TAB & SLOT PARITY: Every tab, notch, finger joint, and slot shape drawn in Step 3 (cut pieces) MUST match Step 4 (assembled base frame) and the Final Completed Check / Styled Final Finish Preview identically in count, width, and shape!
- VISUAL_PROMPT & LANGUAGE RULES:
  * Write step instructions in Grade 6–8 plain, active English (1–2 short everyday sentences).
  * Write each visual step's "visual_prompt" in English describing ONLY the exact object in locked bottleSpec (NEVER invent a 4-compartment grid on an open tray, NEVER add stray green/beige blocks, NEVER bake text labels like 'TRAY 1' or 'cm' numbers).
  * Negative constraints: ${SKILL_STRICT_NEGATIVE_CONSTRAINTS}`;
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
  geometrySpec?: string;
  hasPrevStepImage: boolean;
  hasTargetSketch: boolean;
  qaRetryFeedback?: string;
}): string {
  const stepNum = Math.max(1, params.stepNum);
  const totalSteps = Math.max(stepNum, params.totalSteps);
  const isFinalStep =
    params.cardType === "final" || stepNum >= totalSteps;
  const isMarkStep = params.cardType === "measure_mark";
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
    .replace(/\bTRAY\s*\d+\b|\bBOTTLE\s*\d+\b|\bSTEP\s*\d+\b/gi, "")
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
  let viewOverride = "isometric 3/4 view";
  if (stepNum === 1 || params.cardType === "inventory") {
    phaseDeltaRule =
      "STARTING SPEC: Intact, clean, uncut, unmarked raw material ONLY matching locked bottleSpec. Zero marker lines, zero cuts, zero extra blocks, zero compartments if not in bottleSpec.";
  } else if (isMarkStep) {
    viewOverride = "clean top-down overhead flat-pattern view";
    phaseDeltaRule =
      "FLAT PATTERN / MARKING STEP (TOP-DOWN): Show the uncut flat sheet/object from a crisp top-down overhead view with ALL distinct individual part outlines and slot/cut lines cleanly drawn in thin dark-teal (#114B5F) ink. STRICTLY NO scissors, NO cuts yet, NO stray colored blocks, NO assembled 3D shape.";
  } else if (isCutOrPunchStep) {
    const isMultiPartCut =
      /\b(separate|pieces|supports|braces|deck|panel|strips|exploded|flat-lay|flat lay)\b/i.test(
        `${params.title || ""} ${params.instruction || ""} ${params.rawPrompt || ""}`
      );
    if (isMultiPartCut) {
      viewOverride = "clean top-down exploded flat-lay view";
      phaseDeltaRule =
        "CUT & SEPARATE PARTS (TOP-DOWN EXPLODED FLAT-LAY): Show ALL distinct cut pieces COMPLETELY SEPARATED and laid flat side-by-side from a clean top-down overhead view (NOT fused inside the raw outer sheet!) so every piece and its exact interlocking notches/slots/vents are unmistakably clear. Paired pieces (e.g., left & right base plates or side supports) MUST have EQUAL matching dimensions, and every tab/slot shape must match the assembled Step 4 & final reference identically.";
    } else {
      phaseDeltaRule =
        "CUTTING / HOLE PUNCH STEP: Show the exact object matching bottleSpec now visibly cut, notched, or pierced with clean openings (must differ clearly from the unmarked/marked state), with zero stray blocks.";
    }
  } else if (isAssemblyStep) {
    phaseDeltaRule =
      "ASSEMBLY / SUB-ASSEMBLY STEP: Show ONLY the specific cut/prepped pieces named in this step joining cleanly together (e.g., if assembling the base frame, show ONLY cross braces + side supports without the top deck yet; if attaching the top deck, show the vented top deck locking onto the base frame) — zero unrelated stray parts. Paired base plates/supports MUST be equal in size and every tab/slot shape, count, and position MUST match Step 3 and targetFinalReference identically!";
  } else if (isGlueStep) {
    const mentionsTie = /\b(tie|bow|ribbon|twine|cord|wrap)\b/i.test(
      `${params.title || ""} ${params.instruction || ""}`
    );
    phaseDeltaRule = mentionsTie
      ? "GLUE & FINISH STEP: Show the closed folded box with a tiny thin adhesive seam at the corners and jute twine/ribbon neatly tied into a bow around it (NO giant glue blobs, NO stray blocks)."
      : "GLUE CORNERS STEP: Show the folded corners receiving tiny neat adhesive dots at the corner tabs as they press flush against the inner side walls matching locked bottleSpec (NO giant melted blobs, NO stray blocks).";
  } else if (isFinalStep) {
    phaseDeltaRule =
      "FINAL COMPLETED CHECK (1-TO-1 PARITY): Show the EXACT completed assembled finished product matching targetFinalReference 1-to-1 with ALL parts attached (including vented top deck, cross braces, upper tiers, tabs, or trays — NEVER leave an incomplete frame missing its top panel!).";
  } else {
    phaseDeltaRule =
      "Apply ONLY this single step transformation clearly to the exact uploaded object while keeping parts grounded.";
  }

  const qaCorrection = params.qaRetryFeedback?.trim()
    ? ` MANDATORY QA CORRECTION: ${params.qaRetryFeedback.trim()}.`
    : "";

  const geomLock = params.geometrySpec?.trim()
    ? ` ${params.geometrySpec.trim()}`
    : "";

  const isIntermediateStep = !isFinalStep && stepNum < totalSteps;
  const inProgressRule = isIntermediateStep
    ? " IN-PROGRESS STATE ONLY: SHOW IN-PROGRESS RAW PARTS ONLY — NOT THE ASSEMBLED FINAL BUILD. Never copy or reproduce the finished assembled product yet."
    : "";

  const styleFooter = `Minimalist editorial catalog line-art illustration on a crisp #FAFDFC pure off-white background, uniform #114B5F dark-teal strokes, subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft), ${viewOverride}. Preserve exact locked object geometry: ${params.bottleSpec}.${geomLock} ${phaseDeltaRule}${inProgressRule}${qaCorrection} ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE} 4:3 composition.`;

  if (isFinalStep && params.hasTargetSketch) {
    return `FINAL STEP 1-TO-1 PARITY: Reference Image 1 is the targetFinalReference (Catalog Sketch). Reproduce this exact completed build 1-to-1 in crisp editorial line-art with EVERY part fully attached and grounded (${cleanAction}.${activeParts}). ${styleFooter}`;
  }

  if (params.hasPrevStepImage && stepNum >= 2) {
    return `SEQUENTIAL INCREMENTAL STEP EDIT: Reference Image 1 is Step ${stepNum - 1}; keep Image 1's exact part shapes, proportions, and material spec, and apply ONLY this single incremental change for Step ${stepNum}: ${cleanAction}.${activeParts}${params.hasTargetSketch ? " Reference Image 2 is the targetFinalReference for future cut-angle alignment ONLY — DO NOT jump ahead or draw the finished assembled object shown in Image 2!" : ""} ${styleFooter}`;
  }

  if (params.hasTargetSketch) {
    return `CRITICAL — DO NOT COPY OR RE-DRAW THE ASSEMBLED FINAL BUILD in targetFinalReference! Use targetFinalReference strictly to inspect the real part shapes (side supports, braces, vented deck, cutouts, notches), and draw ONLY Step ${stepNum}'s IN-PROGRESS state (${cleanAction}.${activeParts}) in ${viewOverride}. ${styleFooter}`;
  }

  return `Draw this single isolated step matching exact locked object (${params.bottleSpec}): ${cleanAction}.${activeParts} ${styleFooter}`;
}

export function buildVisualIsolationSkillPrompt(
  objectDesc: string,
  mode: "sketch" | "realistic"
): string {
  const cleanObject = objectDesc.replace(/\.+$/, "").trim();
  const isTray = /food\s*tray|thermoformed|waffle/i.test(cleanObject);
  const isNarrowGlass = /narrow[\s-]*neck|square.*glass\s*bottle|rectangular.*glass\s*bottle/i.test(
    cleanObject
  );
  const trayLock = isTray
    ? " Keep exact thermoformed plastic tray silhouette: thin ~1.2 mm matte/dark-slate walls, smooth flat sloped outer sides (NO vertical flutes/ribs on outer walls), rounded corners, flared outward top lip, and embossed square waffle-grid interior floor clearly visible."
    : isNarrowGlass
      ? " Keep exact narrow-neck square/rectangular glass bottle silhouette and slim neck — STRICTLY NEVER morph into a wide-mouth mason jar or round canning jar!"
      : "";

  if (mode === "realistic") {
    return `Photorealistic Scandinavian studio photograph of ${cleanObject}, matching the exact reference sketch geometry, single-object cavity/shape, and orientation.${trayLock} NO upside-down objects, NO merged/fused parts, NO random green/beige blocks, NO hallucinated grid compartments unless built by hand. Crisp bright off-white tabletop (#F4F7F6) and soft plaster wall background, diffused natural window daylight, realistic shadows, tasteful minimal finishing touches. ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} 4:3 composition.`;
  }
  return `FLAT 2D VECTOR-STYLE EDITORIAL LINE-ART ILLUSTRATION ONLY (STRICTLY NOT A PHOTOGRAPH, NOT A 3D RENDER, NO REALISTIC CAMERA LIGHTING OR PLASTIC GLOSS). Single isolated finished build centered on a pure solid #FAFDFC off-white background in clean isometric 3/4 view: MUST VISIBLY DEPICT EVERY PROMISED CUT, TAB, SLOT, AND PROP for ${cleanObject}. Crisp uniform #114B5F dark-teal ink outlines with clean flat cel fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft, matte #2A353A slate for black plastic). All parts physically connected or slotted together with realistic gravity.${trayLock} NEVER draw an empty unmodified tray when cuts, cards, or props are required. ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE} 4:3 composition.`;
}
