export type VisualMode = "sketch" | "realistic";

export const ZERO_TEXT_RULE =
  "STRICTLY NO text, NO numbers, NO cm labels, NO arrows, NO dimension lines, NO dashed measurement guides, NO callout bubbles, NO annotations anywhere inside the image.";

export const ISOLATION_SKETCH_SUFFIX = `Single isolated finished product centered on a clean solid #FAFDFC pure off-white background. Isometric 3/4 view. Crisp uniform #114B5F dark-teal line-art with subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft). All parts physically connected, glued, or slotted together with realistic gravity and contact points. All bottles used as cups, pods, or planters are cleanly cut open at the top with NO closed capped bottles sitting inside boxes. STRICTLY NO leftover materials, NO unused bottles, NO cardboard boxes unless part of the build, NO crumpled paper, NO loose caps, NO floating objects, NO disconnected leaves, NO background clutter, ${ZERO_TEXT_RULE} 4:3 composition.`;

export const ISOLATION_REALISTIC_SUFFIX = `Photorealistic Scandinavian studio photograph matching the EXACT geometry, part count, orientation, and placement of the reference sketch. NO upside-down bottles, NO merged/fused bottles, NO extra caps, NO missing parts. Crisp bright off-white tabletop (#F4F7F6) and soft plastered wall background, diffused natural window daylight, realistic shadows, clean corrugated kraft edges where cardboard is used, tasteful minimal finishing touches (matte sage/terracotta accent band or neat jute twine). STRICTLY NO leftover materials, NO trash, NO unused bottles or boxes, NO loose caps, NO clutter, ${ZERO_TEXT_RULE} 4:3 composition.`;

export const APPROVED_STYLE_DNA: Record<VisualMode, string> = {
  sketch: `{OBJECT}. ${ISOLATION_SKETCH_SUFFIX}`,
  realistic: `{OBJECT}. ${ISOLATION_REALISTIC_SUFFIX}`,
};

export function applyStyleDna(
  objectDescription: string,
  mode: VisualMode
): string {
  const cleanObject =
    objectDescription.trim() || "a minimalist upcycled home design object";

  if (
    mode === "sketch" &&
    /Single isolated finished product centered/i.test(cleanObject)
  ) {
    return /STRICTLY NO text, NO numbers/i.test(cleanObject)
      ? cleanObject
      : `${cleanObject} ${ZERO_TEXT_RULE}`;
  }
  if (
    mode === "realistic" &&
    /Photorealistic Scandinavian studio photograph/i.test(cleanObject)
  ) {
    return /STRICTLY NO text, NO numbers/i.test(cleanObject)
      ? cleanObject
      : `${cleanObject} ${ZERO_TEXT_RULE}`;
  }

  const strippedObject = cleanObject
    .replace(
      /^Minimalist editorial catalog line-art illustration of\s*/i,
      ""
    )
    .replace(/^Minimalist studio product photography of\s*/i, "")
    .replace(
      /,?\s*clean uniform #114B5F dark-teal strokes.*$/i,
      ""
    )
    .replace(
      /,?\s*soft natural window daylight on a clean #F4F7F6 neutral tabletop.*$/i,
      ""
    )
    .replace(/\.+$/, "")
    .trim();

  return APPROVED_STYLE_DNA[mode].replace("{OBJECT}", strippedObject);
}

/**
 * Returns true when a step should depict ONE single isolated part (e.g., marking,
 * cutting, punching, trimming) instead of a multi-part assembly or wall organizer.
 */
export function isSinglePartPrepStep(cardType?: string, title = "", instruction = ""): boolean {
  if (
    cardType === "measure_mark" ||
    cardType === "cut_prep" ||
    cardType === "punch_hole" ||
    cardType === "trim_straw" ||
    cardType === "trim_punch"
  ) {
    return true;
  }
  return /\b(step\s*2|step\s*3|mark\s+line|draw\s+line|cut\s+along|cut\s+off|trim\s+straw|punch\s+hole)\b/i.test(
    `${title} ${instruction}`
  );
}

/**
 * Guarantees every blueprint step prompt strictly enforces single-object isolation,
 * realistic physics, ZERO text/numbers/arrows/dashed guides, and zero leftover trash.
 */
export function ensureStepVisualPromptDNA(params: {
  rawPrompt?: string;
  title?: string;
  instruction?: string;
  cardType?: string;
  cutCm?: number;
}): string {
  const baseAction = (
    params.rawPrompt?.trim() ||
    params.instruction?.trim() ||
    params.title?.trim() ||
    "upcycling preparation step"
  )
    // Strip any legacy baked-in text/measurement/dashed-line instructions
    .replace(/The cut line marked clearly with a dashed line.*?style\.?/gi, "")
    .replace(/Mark the exact cut line clearly.*?grounded\.?/gi, "")
    .replace(/labeled with\s*['"]?[^'"]+['"]?/gi, "")
    .replace(/\b\d+(\.\d+)?\s*cm\b/gi, "")
    .replace(/\bdashed (teal |cut |measurement )?line(s)?\b/gi, "clean edge")
    .replace(/\s{2,}/g, " ")
    .replace(/\.+$/, "")
    .trim();

  const singlePart = isSinglePartPrepStep(
    params.cardType,
    params.title,
    params.instruction
  );

  const isolationRule = singlePart
    ? "CRITICAL ISOLATION: Depict ONLY ONE single clean isolated bottle or part being prepared, marked, or cut on its own. NEVER show the finished multi-part organizer, wall board, or other completed units next to it."
    : "All parts physically grounded and connected with realistic gravity and contact points.";

  return `Single isolated work-in-progress illustration showing: ${baseAction}. ${isolationRule} Centered on a clean solid #FAFDFC pure off-white background, isometric 3/4 view, crisp uniform #114B5F dark-teal line-art with subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft). STRICTLY NO leftover trash, NO unused bottles, NO crumpled paper, NO loose caps, NO floating objects, NO background clutter, ${ZERO_TEXT_RULE} 4:3 composition.`;
}
