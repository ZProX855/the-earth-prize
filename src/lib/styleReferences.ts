export type VisualMode = "sketch" | "realistic";

export const ISOLATION_SKETCH_SUFFIX =
  "Single isolated finished product centered on a clean solid #FAFDFC pure off-white background. Isometric 3/4 view. Crisp uniform #114B5F dark-teal line-art with subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft). All parts physically connected, glued, or slotted together with realistic gravity and contact points. STRICTLY NO leftover materials, NO unused bottles, NO cardboard boxes unless part of the build, NO crumpled paper, NO loose caps, NO floating objects, NO disconnected leaves, NO background clutter, NO text, NO labels, 4:3 composition.";

export const ISOLATION_REALISTIC_SUFFIX =
  "Single isolated finished product photographed in a clean minimalist Scandinavian studio against a crisp matte #F4F7F6 off-white wall and tabletop, soft diffused natural window light, sharp corrugated kraft edge detail where cardboard is used, realistic contact shadow, subtle tasteful DIY finishing touches matching the exact sketch geometry. STRICTLY NO leftover materials, NO trash, NO unused bottles or boxes, NO loose caps, NO clutter, NO text, NO logos, 4:3 composition.";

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
    return cleanObject;
  }
  if (
    mode === "realistic" &&
    /clean minimalist Scandinavian studio/i.test(cleanObject)
  ) {
    return cleanObject;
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
 * Guarantees every blueprint step prompt strictly enforces single-object isolation,
 * realistic physics, exact cm cut callouts, and zero leftover trash.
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
    .replace(/\.+$/, "")
    .trim();

  const isCutStep =
    params.cardType === "cut_prep" ||
    params.cardType === "trim_straw" ||
    params.cardType === "trim_punch" ||
    /\bcut\b|\btrim\b|\bslice\b/i.test(`${params.title ?? ""} ${params.instruction ?? ""}`);

  const cutLabel =
    typeof params.cutCm === "number" && Number.isFinite(params.cutCm) && params.cutCm > 0
      ? `${params.cutCm} cm`
      : "measured cm";

  const cutClause = isCutStep
    ? ` Mark the exact cut line clearly with a dashed teal line and '${cutLabel}' bracket, keeping parts clean and grounded.`
    : "";

  return `Single isolated work-in-progress object showing: ${baseAction}.${cutClause} Centered on a clean solid #FAFDFC pure off-white background, isometric 3/4 view, crisp uniform #114B5F dark-teal line-art with subtle flat fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft). All parts physically grounded with realistic gravity and contact points. STRICTLY NO leftover trash, NO unused bottles, NO crumpled paper, NO loose caps, NO floating objects, NO background clutter, NO text labels, 4:3 composition.`;
}
