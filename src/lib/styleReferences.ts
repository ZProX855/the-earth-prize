import {
  buildStepDeltaEditPrompt,
  buildVisualIsolationSkillPrompt,
  isLazyOrTrivialIdea,
  SKILL_STRICT_NEGATIVE_CONSTRAINTS,
  SKILL_ZERO_TEXT_RULE,
} from "@/lib/skills/circularEngineeringSkill";

export type VisualMode = "sketch" | "realistic";

export const ZERO_TEXT_RULE = SKILL_ZERO_TEXT_RULE;

export const ISOLATION_SKETCH_SUFFIX = `FLAT 2D VECTOR-STYLE EDITORIAL LINE-ART ILLUSTRATION ONLY (NOT A PHOTOGRAPH, NOT A 3D RENDER). Single isolated finished product centered on a clean solid #FAFDFC pure off-white background in isometric 3/4 view. Crisp uniform #114B5F dark-teal ink outlines with subtle flat cel fills (#119DA4 teal, #49974E botanical green, #E8D8C3 kraft). All parts physically connected, glued, or slotted together with realistic gravity and contact points. All bottles used as cups, pods, or planters are cleanly cut open at the top with NO closed capped bottles sitting inside boxes. ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE} 4:3 composition.`;

export const ISOLATION_REALISTIC_SUFFIX = `Photorealistic Scandinavian studio photograph matching the EXACT geometry, part count, orientation, and placement of the reference sketch. NO upside-down bottles, NO merged/fused bottles, NO extra caps, NO missing parts. Crisp bright off-white tabletop (#F4F7F6) and soft plastered wall background, diffused natural window daylight, realistic shadows, clean corrugated kraft edges where cardboard is used, tasteful minimal finishing touches (matte sage/terracotta accent band or neat jute twine). ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} 4:3 composition.`;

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
    return /STRICTLY NO floating leaves/i.test(cleanObject)
      ? cleanObject
      : `${cleanObject} ${SKILL_STRICT_NEGATIVE_CONSTRAINTS}`;
  }
  if (
    mode === "realistic" &&
    /Photorealistic Scandinavian studio photograph/i.test(cleanObject)
  ) {
    return /STRICTLY NO floating leaves/i.test(cleanObject)
      ? cleanObject
      : `${cleanObject} ${SKILL_STRICT_NEGATIVE_CONSTRAINTS}`;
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

  return buildVisualIsolationSkillPrompt(strippedObject, mode);
}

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

export function ensureStepVisualPromptDNA(params: {
  rawPrompt?: string;
  title?: string;
  instruction?: string;
  cardType?: string;
  cutCm?: number;
}): string {
  return buildStepDeltaEditPrompt({
    stepNum: params.cardType === "inventory" ? 1 : 2,
    totalSteps: 6,
    cardType: params.cardType,
    title: params.title,
    instruction: params.instruction,
    rawPrompt: params.rawPrompt,
    bottleSpec:
      "the exact uploaded recycled item matching its visible shape, color, and material",
    hasPrevStepImage: false,
    hasTargetSketch: false,
  });
}

export { isLazyOrTrivialIdea };
