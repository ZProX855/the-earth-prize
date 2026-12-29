export type VisualMode = "sketch" | "realistic";

export const APPROVED_STYLE_DNA: Record<VisualMode, string> = {
  sketch:
    "Minimalist editorial catalog line-art illustration of {OBJECT}, clean uniform #114B5F dark-teal strokes, subtle #119DA4 teal, #49974E botanical green, and #E8D8C3 kraft flat accents on a crisp #FAFDFC warm-white background, isometric 3/4 view, zero text, zero labels, zero watermarks, 4:3 composition.",
  realistic:
    "Minimalist studio product photography of {OBJECT}, soft natural window daylight on a clean #F4F7F6 neutral tabletop, Kinfolk and Scandinavian editorial aesthetic, subtle contact shadow, zero text, zero logos, zero watermarks, 4:3 composition.",
};

/**
 * Canonical approved local assets used as optional style references (`input_image_0`)
 * when calling Cloudflare Workers AI for missing catalog slugs.
 */
export const CANONICAL_STYLE_REFERENCES: Record<
  VisualMode,
  readonly string[]
> = {
  sketch: [
    "public/images/concepts/sketch/cardboard-tool-caddy.webp",
    "public/images/concepts/sketch/pet-self-watering-planter.webp",
  ],
  realistic: [
    "public/images/concepts/realistic/cardboard-tool-caddy.webp",
    "public/images/concepts/realistic/pet-self-watering-planter.webp",
  ],
};

export function applyStyleDna(
  objectDescription: string,
  mode: VisualMode
): string {
  const cleanObject = objectDescription.trim() || "a minimalist upcycled object";
  // Avoid double-wrapping prompts that already include the approved style framing
  if (
    mode === "sketch" &&
    /Minimalist editorial catalog line-art illustration/i.test(cleanObject)
  ) {
    return cleanObject;
  }
  if (
    mode === "realistic" &&
    /Minimalist studio product photography/i.test(cleanObject)
  ) {
    return cleanObject;
  }
  return APPROVED_STYLE_DNA[mode].replace("{OBJECT}", cleanObject);
}

export function pickCanonicalReferencePath(
  mode: VisualMode,
  hintText = ""
): string {
  const refs = CANONICAL_STYLE_REFERENCES[mode];
  // PET, hybrid multi-material, cap, straw, jar, and planter concepts reference the PET planter DNA
  if (/bottle|pet|planter|herb|jar|cup|straw|cap|tin|hybrid|combo|feeder|spinner|lantern/i.test(hintText)) {
    return refs[1] ?? refs[0];
  }
  return refs[0];
}
