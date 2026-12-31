import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

export const CONCEPT_IMAGE_BY_ARCHETYPE: Record<VisualArchetype, string> = {
  cardboard_mail_pocket: "/images/concepts/mail_pocket.webp",
  cardboard_phone_stand: "/images/concepts/phone_stand.webp",
  cardboard_magazine_holder: "/images/concepts/magazine_holder.webp",
  cardboard_cable_box: "/images/concepts/cable_box.webp",
  cardboard_desk_tray: "/images/concepts/desk_organizer.webp",
  cardboard_acoustic_amplifier: "/images/concepts/phone_stand.webp",
  drawer_divider: "/images/concepts/desk_organizer.webp",
  self_watering_planter: "/images/concepts/self_watering_planter.webp",
  vertical_planter: "/images/concepts/self_watering_planter.webp",
  desk_caddy: "/images/concepts/desk_caddy.webp",
  cap_mosaic: "/images/concepts/cap_mosaic.webp",
  cable_spool: "/images/concepts/cable_box.webp",
  garden_spinner: "/images/concepts/cap_mosaic.webp",
  kinetic_mobile: "/images/concepts/cap_mosaic.webp",
  bird_feeder: "/images/concepts/self_watering_planter.webp",
  lamp_diffuser: "/images/concepts/lamp_diffuser.webp",
  food_tray_organizer: "/images/concepts/desk_organizer.webp",
  cloth_upcycle: "/images/concepts/desk_organizer.webp",
};

const CARDBOARD_FALLBACK_ORDER = [
  "/images/concepts/desk_organizer.webp",
  "/images/concepts/mail_pocket.webp",
  "/images/concepts/phone_stand.webp",
  "/images/concepts/magazine_holder.webp",
  "/images/concepts/cable_box.webp",
] as const;

const PLASTIC_GLASS_FALLBACK_ORDER = [
  "/images/concepts/desk_caddy.webp",
  "/images/concepts/self_watering_planter.webp",
  "/images/concepts/cap_mosaic.webp",
  "/images/concepts/lamp_diffuser.webp",
] as const;

export function getConceptMaterialFamilyFallback(
  visualArchetype?: VisualArchetype,
  itemsDetected: DetectedWasteItem[] = []
): string {
  const isCardboard =
    Boolean(visualArchetype?.startsWith("cardboard_")) ||
    visualArchetype === "drawer_divider" ||
    (itemsDetected.length > 0 &&
      itemsDetected.every((item) =>
        /cardboard|kraft|paper|carton|box|sheet/i.test(
          `${item.material} ${item.label} ${item.visual_profile ?? ""}`
        )
      ));

  return isCardboard
    ? CARDBOARD_FALLBACK_ORDER[0]
    : PLASTIC_GLASS_FALLBACK_ORDER[0];
}

/**
 * Resolves a guaranteed crisp studio product photograph (.webp) for Step 3 cards,
 * matching the archetype and avoiding duplicate images across the 3-card deck
 * whenever distinct cards fall back within the same material family.
 */
export function resolveConceptVisualUrl(
  visualArchetype?: VisualArchetype,
  itemsDetected: DetectedWasteItem[] = [],
  explicitFallback?: string,
  titleHint?: string,
  cardIndex = 0
): string {
  if (visualArchetype && CONCEPT_IMAGE_BY_ARCHETYPE[visualArchetype]) {
    return CONCEPT_IMAGE_BY_ARCHETYPE[visualArchetype];
  }

  if (
    explicitFallback &&
    explicitFallback.startsWith("/images/concepts/") &&
    explicitFallback.endsWith(".webp")
  ) {
    return explicitFallback;
  }

  const normalizedHint = (titleHint || "").toLowerCase();
  if (/mail|envelope|wall\s*pocket|key/.test(normalizedHint)) {
    return "/images/concepts/mail_pocket.webp";
  }
  if (/phone|tablet|stand|dock|amplif|speaker|horn|baffle/.test(normalizedHint)) {
    return "/images/concepts/phone_stand.webp";
  }
  if (/magazine|book|file|binder|notebook/.test(normalizedHint)) {
    return "/images/concepts/magazine_holder.webp";
  }
  if (/cable|cord|charger|wire|spool/.test(normalizedHint)) {
    return "/images/concepts/cable_box.webp";
  }
  if (/planter|herb|hydro|plant|feeder/.test(normalizedHint)) {
    return "/images/concepts/self_watering_planter.webp";
  }
  if (/cap|mosaic|coasters|trivet|art/.test(normalizedHint)) {
    return "/images/concepts/cap_mosaic.webp";
  }
  if (/lamp|light|lantern|diffuser|shade/.test(normalizedHint)) {
    return "/images/concepts/lamp_diffuser.webp";
  }
  if (/caddy|pencil|pen|stationery/.test(normalizedHint)) {
    return "/images/concepts/desk_caddy.webp";
  }

  const isCardboard =
    itemsDetected.length > 0 &&
    itemsDetected.every((item) =>
      /cardboard|kraft|paper|carton|box|sheet/i.test(
        `${item.material} ${item.label} ${item.visual_profile ?? ""}`
      )
    );

  const familyPool = isCardboard
    ? CARDBOARD_FALLBACK_ORDER
    : PLASTIC_GLASS_FALLBACK_ORDER;
  return familyPool[cardIndex % familyPool.length];
}
