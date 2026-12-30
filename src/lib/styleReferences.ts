export type VisualMode = "sketch" | "realistic";

export const APPROVED_STYLE_DNA: Record<VisualMode, string> = {
  sketch:
    "Minimalist editorial catalog line-art illustration of {OBJECT}, clean uniform #114B5F dark-teal strokes, subtle #119DA4 teal, #49974E botanical green, and #E8D8C3 kraft flat accents on a crisp #FAFDFC warm-white background, isometric 3/4 view, zero text, zero labels, zero watermarks, 4:3 composition.",
  realistic:
    "Minimalist studio product photography of {OBJECT}, elevated with tasteful achievable DIY finishing touches matching the exact build geometry (such as a matte sage or terracotta acrylic paint band, wrapped natural jute twine accent, colored craft paper sleeve, neat trimmed rim tape, and clean hidden adhesive), resting on a clean #F4F7F6 neutral tabletop, soft natural window daylight, Kinfolk and Scandinavian editorial aesthetic, subtle contact shadow, zero text, zero logos, zero watermarks, 4:3 composition.",
};

export function applyStyleDna(
  objectDescription: string,
  mode: VisualMode
): string {
  const cleanObject =
    objectDescription.trim() || "a minimalist upcycled home design object";

  if (
    mode === "sketch" &&
    /Minimalist editorial catalog line-art illustration/i.test(cleanObject)
  ) {
    return cleanObject;
  }
  if (
    mode === "realistic" &&
    /tasteful achievable DIY finishing touches/i.test(cleanObject)
  ) {
    return cleanObject;
  }

  // Strip older realistic framing so the elevated DIY finishing DNA applies cleanly
  const strippedObject =
    mode === "realistic"
      ? cleanObject
          .replace(/^Minimalist studio product photography of\s*/i, "")
          .replace(
            /,?\s*soft natural window daylight on a clean #F4F7F6 neutral tabletop.*$/i,
            ""
          )
          .trim()
      : cleanObject;

  return APPROVED_STYLE_DNA[mode].replace("{OBJECT}", strippedObject);
}

/**
 * Guarantees every step's visual prompt strictly enforces the approved
 * editorial catalog line-art DNA, exact cm cut callouts, and material consistency.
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
  ).trim();

  const hasDna = /#114B5F/i.test(baseAction) && /#FAFDFC/i.test(baseAction);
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
    ? ` Mark the exact cut line clearly with a crisp dashed teal line and '${cutLabel}' bracket, showing both parts to keep and parts to discard.`
    : "";

  const jointClause =
    " Keep exact raw material counts and silhouettes identical across every step. No ropes or cords unless specified as a flat cardboard joint or cap screw.";

  if (hasDna) {
    return `${baseAction}${/dashed/i.test(baseAction) ? "" : cutClause}${/no ropes/i.test(baseAction) ? "" : jointClause}`;
  }

  return `Minimalist editorial catalog line-art illustration of ${baseAction}, clean uniform #114B5F dark-teal strokes, subtle #119DA4 teal, #49974E botanical green, and #E8D8C3 kraft flat accents on a crisp #FAFDFC warm-white background, isometric 3/4 view, zero text, zero logos, zero watermarks, 4:3 composition.${cutClause}${jointClause}`;
}
