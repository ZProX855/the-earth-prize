export interface UpcyclingPattern {
  id: string;
  name: string;
  mechanism: string;
  exampleOutput: string;
  keyTransformations: string;
}

const PATTERNS_BY_CLASS: Record<string, UpcyclingPattern[]> = {
  footwear_foam: [
    {
      id: "eva-sole-slice-dock",
      name: "Section-Cut Stepped Device Dock",
      mechanism: "Cut off the domed upper vamp completely, flatten the thick cushioned sole base, and carve precision angled cross-slots.",
      exampleOutput: "Weighted non-slip phone/tablet desk dock with hidden cord channel",
      keyTransformations: "Remove curved toe dome along horizontal line; bevel cut rear heel collar as backrest; cut 1.4 cm slanted slot into thick foam sole.",
    },
    {
      id: "eva-sole-laminated-blocks",
      name: "Slab-Cut Cushioning Pads & Doorstop Wedge",
      mechanism: "Slice the thick foam sole into flat geometric strips/wedges and laminate or bevel-cut for grip and shock absorption.",
      exampleOutput: "Beveled anti-slip doorstop wedge or washing-machine vibration isolator pads",
      keyTransformations: "Remove upper completely; slice sole into two angled wedges or four uniform square pads with crisp beveled edges showing cellular EVA cross-section.",
    },
    {
      id: "eva-heel-strap-organizer",
      name: "Re-Mounted Strap & Cut-Ring Utility Rail",
      mechanism: "Detach the heel strap and cut uniform vertical bands from the side wall to form flexible elastic/foam tool loops bonded onto a flat sole plate.",
      exampleOutput: "Wall-mounted or desk-mounted non-slip tool/cable rail with flat cut-sole backplate",
      keyTransformations: "Flatten sole plate vertically as backing board; trim curved upper into clean parallel strips; re-rivet/glue loops across the flat plate.",
    },
    {
      id: "eva-carved-wrist-rest",
      name: "Contoured Ergonomic Keyboard Wrist Rest",
      mechanism: "Cut away all upper walls, square off toe/heel ends, flip sole upside down for grip, and carve a gentle sloped wrist trough.",
      exampleOutput: "Low-profile non-slip ergonomic wrist cushion or kneeling pad block",
      keyTransformations: "Trim sides flush vertically; remove strap & upper shell; bevel front edge at 20° slope while retaining treaded underside as anti-slip desk base.",
    },
  ],
  pet_bottle: [
    {
      id: "pet-nested-cylinder",
      name: "Dual-Half Nested Capsule Joinery",
      mechanism: "Cut horizontally at exact calibrated heights and telescope/invert sections with rim collars for tight friction fit.",
      exampleOutput: "Two-part clear sealed capsule, travel organizer, or self-watering capillary reservoir",
      keyTransformations: "Clean horizontal cut lines, removed upper shoulder neck where open-top is needed, nested interference fit.",
    },
    {
      id: "pet-slotted-collar",
      name: "Slit-Tab Interlocking Collar & Funnel",
      mechanism: "Trim neck cones, slice straight vertical ribs, or punch aligned opposite cross-holes for dowel/cord joinery.",
      exampleOutput: "Ventilated desk organizer tower, dual-flange cable spool, or hanging planter pod",
      keyTransformations: "Uniform trimmed rims, crisp punched pass-through holes, folded rim tabs.",
    },
  ],
  cardboard: [
    {
      id: "cb-half-lap-slot",
      name: "Cross-Slotted Half-Lap Structural Frame",
      mechanism: "Cut flat profiles with matching perpendicular half-height slots that interlock cleanly at 90° without excess tape.",
      exampleOutput: "Ventilated laptop riser, A-frame tablet easel, or modular drawer divider grid",
      keyTransformations: "Multiple separated flat-cut structural panels (side supports, cross braces, slotted top deck) with exposed fluted edges.",
    },
    {
      id: "cb-scored-gusset",
      name: "Scored Fold & Triangular Gusset Cantilever",
      mechanism: "Score clean fold lines, add triangular stabilizing side gussets, and laminate double-ply load decks.",
      exampleOutput: "Weighted bookends, angled magazine file, headphone stand, or monitor bridge shelf",
      keyTransformations: "Precision 90° crease folds, folded interlocking locking tabs, double-thick laminated edges.",
    },
  ],
  food_tray: [
    {
      id: "tray-notched-baffle",
      name: "Rim-Slotted Internal Baffle & Cord Channel",
      mechanism: "Cut crisp U-shaped rim channels or inward-folded corner baffle flaps that physically split the cavity and lock cables or props.",
      exampleOutput: "Cord-slot charging dock, rubber-band phone cradle, or tabbed pocket divider tray",
      keyTransformations: "Smooth sloped walls retained, clean U-shaped front notches or inward folded divider tabs.",
    },
    {
      id: "tray-dual-hinge",
      name: "Twin-Unit Hinged Clamshell / Two-Tier Rack",
      mechanism: "Pair two identical thin-walled trays via cloth hinge tape or slotted vertical risers to double capacity.",
      exampleOutput: "Snap-shut gadget travel case, double-deck stationery rack, or self-draining sprouter base",
      keyTransformations: "Precise edge-aligned hinge strip or vertical slotted side legs separating upper and lower tiers.",
    },
  ],
  glass_jar: [
    {
      id: "jar-collar-suspension",
      name: "Cord-Collared Mount & Diffuser Sleeve",
      mechanism: "Bind neck grooves with tension twine/brackets and line interior with translucent parchment cylinders.",
      exampleOutput: "Frosted LED night lantern, wall-mounted bathroom caddy, or pincushion sewing jar",
      keyTransformations: "Wrapped neck collar, clean lid/liner insert, zero glass cutting required.",
    },
  ],
  tin_can: [
    {
      id: "tin-banded-cluster",
      name: "Banded Multi-Cell Cluster & Perforated Light Matrix",
      mechanism: "Wrap edges safely, bundle cans into rigid triangular clusters, or pierce geometric pin-hole arrays.",
      exampleOutput: "Stepped triple-tin desk tower, geometric constellation LED lantern, or angled wall fastener bin",
      keyTransformations: "Rolled smooth lip, geometric punched pattern, rigid outer strap binding.",
    },
  ],
  cloth: [
    {
      id: "cloth-fold-bond",
      name: "Third-Fold Pocket Architecture & Knotted Gusset",
      mechanism: "Cut geometric panels, fold stepped pockets, and secure with fringe knots or straight bonded seams.",
      exampleOutput: "Multi-pocket wall organizer strip, folded eyeglass sleeve, or elastic cable keeper",
      keyTransformations: "Trimmed rectangular panels, crisp stepped fold lines, bonded side seams or knotted base fringe.",
    },
  ],
  other_item: [
    {
      id: "gen-planar-cut",
      name: "Section-Cut Reshaping & Base Reorientation",
      mechanism: "Remove bulky unused shells/domes, establish a flat gravity-stable base, and cut clean functional notches or slots.",
      exampleOutput: "Custom desk dock, beveled wedge, tool caddy, or modular wall rail",
      keyTransformations: "Visible structural removal, crisp straight/beveled cut lines, clear exposed material cross-section.",
    },
    {
      id: "gen-strip-remount",
      name: "Deconstruct & Re-Mount Assembly",
      mechanism: "Separate existing straps/handles/walls and re-mount them orthogonally onto the flat base plate for a totally new geometry.",
      exampleOutput: "Minimalist wall organizer rail, stepped countertop holder, or protective utility pad",
      keyTransformations: "Original form broken down into flat sub-parts and reassembled in a new functional configuration.",
    },
  ],
};

export function resolveMaterialPatternClass(
  visualProfile?: string,
  materialText?: string,
  labelText?: string
): keyof typeof PATTERNS_BY_CLASS {
  const blob = `${visualProfile || ""} ${materialText || ""} ${labelText || ""}`.toLowerCase();
  if (
    visualProfile === "footwear_foam" ||
    /\b(shoe|clog|crocs|croc|sandal|slipper|eva|foam|rubber|footwear|حذاء|شبشب|كروكس)\b/.test(blob)
  ) {
    return "footwear_foam";
  }
  if (
    visualProfile === "food_tray" ||
    /\b(food\s*tray|takeout\s*tray|meal\s*prep|tray|طبق|صينية)\b/.test(blob)
  ) {
    return "food_tray";
  }
  if (
    visualProfile === "ribbed_pet_bottle" ||
    visualProfile === "smooth_bottle" ||
    /\b(pet|water\s*bottle|bottle|زجاجة)\b/.test(blob)
  ) {
    return "pet_bottle";
  }
  if (
    visualProfile === "open_folded_box" ||
    visualProfile === "flat_sheet" ||
    visualProfile === "closed_box" ||
    /\b(cardboard|kraft|carton|corrugated|كرتون|صندوق)\b/.test(blob)
  ) {
    return "cardboard";
  }
  if (visualProfile === "wide_jar" || /\b(glass|jar|برطمان|زجاج)\b/.test(blob)) {
    return "glass_jar";
  }
  if (visualProfile === "tin_can" || /\b(tin|metal\s*can|aluminum\s*can|علبة\s*معدن)\b/.test(blob)) {
    return "tin_can";
  }
  if (visualProfile === "cloth" || /\b(cloth|fabric|textile|denim|cotton|قماش)\b/.test(blob)) {
    return "cloth";
  }
  return "other_item";
}

export function getTransformativePatternsForMaterial(params: {
  visualProfile?: string;
  material?: string;
  label?: string;
}): UpcyclingPattern[] {
  const cls = resolveMaterialPatternClass(
    params.visualProfile,
    params.material,
    params.label
  );
  return PATTERNS_BY_CLASS[cls] || PATTERNS_BY_CLASS.other_item;
}

/**
 * Formats our curated maker pattern library AND mandatory Pre-Approval Self-Critique
 * Scoring Gate so Gemini NEVER returns lazy unmodified-object ideas.
 */
export function buildQualityGateAndPatternsPrompt(params: {
  visualProfile?: string;
  material?: string;
  label?: string;
}): string {
  const patterns = getTransformativePatternsForMaterial(params);
  const patternBullets = patterns
    .map(
      (p, i) =>
        `  ${i + 1}) ${p.name}: ${p.mechanism} -> e.g. ${p.exampleOutput}. [Key cuts: ${p.keyTransformations}]`
    )
    .join("\n");

  return `CURATED TRANSFORMATIVE UPCYCLING PATTERNS (QUALITY BENCHMARKS):
${patternBullets}

STRICT PRE-APPROVAL SELF-CRITIQUE SCORING GATE (MANDATORY — INTERNAL CHECK BEFORE OUTPUT):
Score every candidate idea from 1–10 internally. Discard and replace any candidate that fails ANY gate:
1) PHYSICAL TRANSFORMATION (>= 7/10 REQUIRED): Does the object get VISIBLY cut, sliced, beveled, reshaped, disassembled, stacked, hinged, or re-engineered into a genuinely NEW geometry?
   - AUTO-REJECT any lazy zero-transformation idea that keeps the original object intact (e.g., sticking pens inside shoe holes, hanging a whole intact Crocs shoe as a planter, looping cables through existing vents, putting soil inside an uncut shoe, or just tossing keys in an uncut tray)!
2) STRUCTURAL LOGIC & USABILITY (>= 7/10 REQUIRED): Does it sit flat and stable with real gravity, hold weight safely, and solve an actual everyday problem?
3) AESTHETIC APPEAL (>= 7/10 REQUIRED): Would a design-conscious user genuinely want this minimalist object on their desk, shelf, or wall? (No tacky "trash-with-stuff-inside" vibes!)

NOVEL-LEVEL X/Y/Z INDUSTRIAL DESIGN CAD SPEC ("detailed_visual_spec" — REQUIRED FOR EVERY IDEA):
Write "detailed_visual_spec" like a senior industrial designer's unambiguous CAD brief (100–160 words) covering ALL 5 sections verbatim:
- AXES: X-axis (left-to-right width in cm & symmetry), Y-axis (bottom-to-top height, flat standing base, center of gravity), Z-axis (front-to-back depth & tilt angle).
- CUTS & REMOVALS: Exactly which parts of the original item are sliced off, discarded, or reshaped (with cut line geometry & exact cm).
- TRANSFORMATIONS & ASSEMBLY: How each cut piece is rotated, flipped, beveled, stacked, glued, or slotted together into the new product silhouette.
- PROPS & PLACEMENT: Where every pen, cable, phone, tool, or liner enters, rests, and sits—referencing exact carved slots/openings.
- FINISH & SILHOUETTE: Exposed cross-section edges (e.g. matte blue EVA foam cell edge or corrugated kraft flute), original color retention, edge thickness, and crisp flat 2D isometric line-art clarity.`;
}
