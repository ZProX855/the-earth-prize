import type { DetectedWasteItem, StepCardType, VisualArchetype } from "@/types/studio";

export interface GoldenMicroStep {
  step_number: number;
  card_type: StepCardType;
  action_tag: string;
  spec: string;
}

export interface GoldenBlueprintExample {
  id: string;
  archetypes: VisualArchetype[];
  title: string;
  materialsSummary: string;
  steps: GoldenMicroStep[];
}

export const GOLDEN_BLUEPRINTS: GoldenBlueprintExample[] = [
  {
    id: "golden-hydroponic-planter",
    archetypes: ["self_watering_planter", "vertical_planter"],
    title: "Self-Watering Capillary Herb Planter",
    materialsSummary: "1x Ribbed PET Bottle (22 cm), 1x Blue Cap, 1x Bent Straw (19 cm)",
    steps: [
      {
        step_number: 1,
        card_type: "inventory",
        action_tag: "Inventory & Rinse",
        spec: "Verify PET Bottle 1 (6.5×22 cm), Blue Cap 1 (3×1.4 cm), Bent Straw 1 (19 cm); wash & dry inside.",
      },
      {
        step_number: 2,
        card_type: "measure_mark",
        action_tag: "Measure & Mark Cut Line",
        spec: "total_cm: 22, keep_cm: 12, base_width_cm: 6.5 — draw 360° line 12 cm up from bottle base.",
      },
      {
        step_number: 3,
        card_type: "cut_prep",
        action_tag: "Cut Reservoir & Top Funnel",
        spec: "total_cm: 22, keep_cm: 12, discard_cm: 10, show_discard: true — cut cleanly; keep 12 cm base + inverted 10 cm funnel.",
      },
      {
        step_number: 4,
        card_type: "trim_punch",
        action_tag: "Smooth Rim Edges",
        spec: "Lightly bevel or tape the sharp 12 cm cut rim so fingers and stem leaves never snag.",
      },
      {
        step_number: 5,
        card_type: "trim_straw",
        action_tag: "Cut Straw Elbow Off",
        spec: "total_cm: 19, keep_cm: 11, discard_cm: 8, show_discard: true — snip off bent elbow; keep 11 cm straight wick stem.",
      },
      {
        step_number: 6,
        card_type: "punch_hole",
        action_tag: "Punch 0.6 cm Center Cap Hole",
        spec: "hole_cm: 0.6 — pierce dead-center in Blue Cap 1 so 11 cm straw slides snugly without wobble.",
      },
      {
        step_number: 7,
        card_type: "thread_straw",
        action_tag: "Thread Wick Through Cap & Dry-Fit",
        spec: "Push straw 5 cm into cap neck & 6 cm below cap; dry-fit inverted cone onto 12 cm base to check 2 cm clearance.",
      },
      {
        step_number: 8,
        card_type: "fill_water",
        action_tag: "Fill Reservoir to Exact Water Line",
        spec: "total_cm: 12, keep_cm: 6 — pour clean water to 6 cm mark (leaves 2 cm oxygen gap beneath inverted cap).",
      },
      {
        step_number: 9,
        card_type: "fill_soil",
        action_tag: "Layer Pebbles & Potting Soil",
        spec: "pebbles_cm: 2, soil_cm: 5 — spoon 2 cm drainage pebbles around straw wick, then 5 cm moist soil inside cone.",
      },
      {
        step_number: 10,
        card_type: "assembly",
        action_tag: "Seat Inverted Cone Into Reservoir",
        spec: "Lower filled cone straight into 12 cm base so straw tip rests 1 cm off bottom floor.",
      },
      {
        step_number: 11,
        card_type: "final",
        action_tag: "Stability & Moisture Check",
        spec: "Verify wobble-free base stance and no rim seepage; mist top leaves gently.",
      },
    ],
  },
  {
    id: "golden-modular-joinery-station",
    archetypes: ["desk_caddy", "drawer_divider", "cable_spool"],
    title: "Modular Partitioned Desk & Acoustic Frame",
    materialsSummary: "2x Ribbed PET Bottles (20 cm), 1x Open Kraft Box (18×12×8 cm), 2x Bent Straws",
    steps: [
      {
        step_number: 1,
        card_type: "inventory",
        action_tag: "Inventory & Tool Check",
        spec: "Verify PET Bottle 1 & 2 (6.5×20 cm), Open Kraft Box 1 (18×12×8 cm), Bent Straws s1 & s2.",
      },
      {
        step_number: 2,
        card_type: "measure_mark",
        action_tag: "Mark Stepped Cut Heights",
        spec: "total_cm: 20, keep_cm: 11, base_width_cm: 6.5 — mark Bottle 1 at 11 cm and Bottle 2 at 8 cm from base.",
      },
      {
        step_number: 3,
        card_type: "cut_prep",
        action_tag: "Cut Kept Cups vs. Discard Upper Necks",
        spec: "total_cm: 20, keep_cm: 11, discard_cm: 9, show_discard: true — slice both bottles cleanly along lines; set necks aside.",
      },
      {
        step_number: 4,
        card_type: "trim_straw",
        action_tag: "Trim Straight Straw Bracing",
        spec: "total_cm: 19, keep_cm: 12, discard_cm: 7, show_discard: true — cut curved elbows off; keep 12 cm straight struts.",
      },
      {
        step_number: 5,
        card_type: "trim_punch",
        action_tag: "Trim Tray Flaps & Smooth Plastic Rims",
        spec: "Cut Kraft Box top flaps flush at 8 cm wall height; bind plastic rims with thin craft tape.",
      },
      {
        step_number: 6,
        card_type: "assembly",
        action_tag: "Dry-Fit Layout Before Gluing",
        spec: "Position 11 cm cup on left, 8 cm cup on right inside box tray; align straight 12 cm straw ribs along seam.",
      },
      {
        step_number: 7,
        card_type: "glue_cure",
        action_tag: "Apply 4 Glue Dots & Cure 5 Min",
        spec: "Place 4 pea-sized glue dots under each cup base + 2 seam beads between cups; press firmly 60s and cure 5 min.",
      },
      {
        step_number: 8,
        card_type: "final",
        action_tag: "Rigidity & Load Verification",
        spec: "Test tray tilt and load pens/cables; confirm cured bonds show zero lift and all edges are finger-safe.",
      },
    ],
  },
  {
    id: "golden-radial-cap-relief-feeder",
    archetypes: ["cap_mosaic", "bird_feeder", "lamp_diffuser"],
    title: "Radial Lattice Relief & Gravity Dispenser",
    materialsSummary: "6x Plastic Caps (3 cm), 1x PET Bottle / Kraft Sheet (20×15 cm), 2x Bent Straws",
    steps: [
      {
        step_number: 1,
        card_type: "inventory",
        action_tag: "Clean, Dry & Color-Sort",
        spec: "Confirm backing sheet (20×15 cm), all 6 Plastic Caps (3 cm dia), bottle collar, and straws clean & dry.",
      },
      {
        step_number: 2,
        card_type: "measure_mark",
        action_tag: "Measure & Mark Symmetry Grid",
        spec: "total_cm: 20, keep_cm: 15, base_width_cm: 15 — rule 2 cm margin border and center crosshair on kraft backing.",
      },
      {
        step_number: 3,
        card_type: "cut_prep",
        action_tag: "Trim Backing Plate / Aperture Panel",
        spec: "total_cm: 20, keep_cm: 15, discard_cm: 5, show_discard: true — trim excess board to exact 15×15 cm square.",
      },
      {
        step_number: 4,
        card_type: "punch_hole",
        action_tag: "Punch Suspension / Drainage Port",
        spec: "hole_cm: 0.6 — punch clean 0.6 cm twin hang holes 1.5 cm from top edge (or port openings).",
      },
      {
        step_number: 5,
        card_type: "trim_straw",
        action_tag: "Cut Exact Spacer Segments",
        spec: "total_cm: 19, keep_cm: 8, discard_cm: 11, show_discard: true — trim straw ends into uniform 8 cm perch/spacer pins.",
      },
      {
        step_number: 6,
        card_type: "assembly",
        action_tag: "Dry-Fit Geometric Arrangement",
        spec: "Arrange caps/louvers in balanced radial pattern on grid; verify 0.5 cm uniform spacing before adhesive.",
      },
      {
        step_number: 7,
        card_type: "glue_cure",
        action_tag: "Bond Caps & Spacers — Cure 6 Min",
        spec: "Apply continuous 2 mm glue ring inside each cap rim; press onto pencil marks 30s and let cure undisturbed 6 min.",
      },
      {
        step_number: 8,
        card_type: "final",
        action_tag: "Edge Safety & Hang Test",
        spec: "Shake board gently to test every bonded cap and confirm smooth corners with zero loose tabs.",
      },
    ],
  },
  {
    id: "golden-garden-spinner",
    archetypes: ["garden_spinner", "kinetic_mobile"],
    title: "Aero-Dynamic Spiral Wind Spinner",
    materialsSummary: "1x Ribbed PET Bottle (22 cm), 1x Blue Cap (Balance Cap), 1x Bent Straw (19 cm)",
    steps: [
      {
        step_number: 1,
        card_type: "inventory",
        action_tag: "Inventory & Rinse",
        spec: "Confirm PET Bottle 1 (6.5×22 cm), Blue Balance Cap 1 (3×1.4 cm), Bent Straw 1 (19 cm); wash & dry completely.",
      },
      {
        step_number: 2,
        card_type: "measure_mark",
        action_tag: "Measure & Mark 1.5 cm Blade Strips",
        spec: "total_cm: 22, keep_cm: 14, base_width_cm: 6.5 — mark 6 equal vertical 1.5 cm strips along mid-body plus 5 cm base collar.",
      },
      {
        step_number: 3,
        card_type: "cut_prep",
        action_tag: "Cut Base Off & Slice 6 Wind Blades",
        spec: "total_cm: 22, keep_cm: 14, discard_cm: 8, show_discard: true — slice off bottom 8 cm base cup, then cut 6 vertical 1.5×12 cm blade strips.",
      },
      {
        step_number: 4,
        card_type: "trim_punch",
        action_tag: "Fold & Angle Blades 35° Outward",
        spec: "Crease every 1.5 cm blade outward at a 35° clockwise wind-vane tilt and smooth all plastic strip corners.",
      },
      {
        step_number: 5,
        card_type: "trim_straw",
        action_tag: "Trim Pivot Straw Axle",
        spec: "total_cm: 19, keep_cm: 14, discard_cm: 5, show_discard: true — snip off bent elbow; keep 14 cm straight pivot straw.",
      },
      {
        step_number: 6,
        card_type: "punch_hole",
        action_tag: "Punch 0.6 cm Center Axle Holes",
        spec: "hole_cm: 0.6 — pierce dead-center 0.6 cm holes in Balance Cap 1 and bottle base disc for friction-free spin.",
      },
      {
        step_number: 7,
        card_type: "thread_straw",
        action_tag: "Thread Pivot Straw Through Hub & Cap",
        spec: "Slide 14 cm pivot straw centrally through spinner body & Balance Cap; tie cord loop at top collar.",
      },
      {
        step_number: 8,
        card_type: "glue_cure",
        action_tag: "Bond Balance Cap & Cure 5 Min",
        spec: "Place 3 glue dots locking outer cap sleeve to bottom collar without blocking center pivot; cure undisturbed 5 min.",
      },
      {
        step_number: 9,
        card_type: "final",
        action_tag: "Free-Spin Balance & Edge Check",
        spec: "Blow gently on the 6 curved blades to verify smooth clockwise spin and confirm zero sharp strip corners.",
      },
    ],
  },
  {
    id: "golden-cardboard-folding",
    archetypes: [
      "cardboard_desk_tray",
      "cardboard_phone_stand",
      "cardboard_mail_pocket",
      "cardboard_magazine_holder",
      "cardboard_cable_box",
      "cardboard_acoustic_amplifier",
    ],
    title: "Flat Corrugated Folding Structural Build",
    materialsSummary: "1x Flat Kraft Cardboard Box Blank (32×24 cm, zero plastic/liquids)",
    steps: [
      {
        step_number: 1,
        card_type: "inventory",
        action_tag: "Inspect Flat Kraft Blank",
        spec: "Verify 1x Corrugated Kraft Box Blank (32×24×0.4 cm), scissors/craft knife, glue, and ruler; wipe surface dry.",
      },
      {
        step_number: 2,
        card_type: "measure_mark",
        action_tag: "Measure & Score Fold Lines",
        spec: "total_cm: 32, keep_cm: 24, base_width_cm: 16 — mark outer silhouette + inner score lines at 6 cm intervals.",
      },
      {
        step_number: 3,
        card_type: "cut_prep",
        action_tag: "Cut Outer Panel & Remove Waste",
        spec: "total_cm: 32, keep_cm: 24, discard_cm: 8, show_discard: true — trim off ragged top flaps along solid cut line.",
      },
      {
        step_number: 4,
        card_type: "cut_prep",
        action_tag: "Cut Slotted Lock Tabs / Notches",
        spec: "total_cm: 24, keep_cm: 18, discard_cm: 6, show_discard: true — cut 0.5 cm interlocking tab slots & U-notches cleanly.",
      },
      {
        step_number: 5,
        card_type: "trim_punch",
        action_tag: "Crease Along Score Lines",
        spec: "Pre-fold side walls 90° upward along pencil scores using ruler edge for crisp zero-tear corners.",
      },
      {
        step_number: 6,
        card_type: "assembly",
        action_tag: "Dry-Fit Folded Frame & Tabs",
        spec: "Interlock side panels into scored base slots to test crisp 90° geometry before applying glue.",
      },
      {
        step_number: 7,
        card_type: "glue_cure",
        action_tag: "Bond Folded Seams — Cure 5 Min",
        spec: "Apply continuous 3 mm glue beads inside folded flap seams; clamp with finger pressure 45s and cure 5 min.",
      },
      {
        step_number: 8,
        card_type: "final",
        action_tag: "Load & Edge Stability Check",
        spec: "Confirm dry, rigid folded structure sits flat with smooth paper edges (dry indoor use only — keep dry).",
      },
    ],
  },
];

/**
 * Selects the closest gold-standard blueprint benchmark matching the archetype/items
 * and returns a compact few-shot sequence string for /api/generate-blueprint.
 */
export function selectGoldenBenchmark(
  archetype: VisualArchetype,
  itemsDetected: DetectedWasteItem[] = []
): string {
  const hasLiquidOrPlant = itemsDetected.some((i) =>
    /straw|cap|bottle/i.test(`${i.label} ${i.visual_profile ?? ""} ${i.material}`)
  );

  const chosen =
    GOLDEN_BLUEPRINTS.find((g) => g.archetypes.includes(archetype)) ||
    (hasLiquidOrPlant ? GOLDEN_BLUEPRINTS[0] : GOLDEN_BLUEPRINTS[1]);

  const compactSteps = chosen.steps
    .map((s) => `${s.step_number}. [${s.card_type}] ${s.action_tag}: ${s.spec}`)
    .join("\n");

  return `\nGOLDEN BENCHMARK REFERENCE ("${chosen.title}" — mirror this physical rigor):\n${compactSteps}`;
}
