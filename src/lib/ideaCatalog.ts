import {
  getLocalRealisticUrl,
  getLocalSketchUrl,
  hasRealisticAsset,
  hasSketchAsset,
} from "@/lib/conceptAssetManifest";
import {
  normalizeFocusTags,
  scoreIdeaAgainstFocusTags,
} from "@/lib/customFocusTags";
import {
  buildVisualIsolationSkillPrompt,
  isLazyOrTrivialIdea,
} from "@/lib/skills/circularEngineeringSkill";
import { isPhysicallyFeasibleForItems } from "@/lib/vision/calibration";
import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

export type CatalogMaterialKey =
  | "cardboard"
  | "pet_bottle"
  | "plastic_cap"
  | "straw"
  | "paper"
  | "tin_can"
  | "glass_jar"
  | "food_tray"
  | "cloth";

export type CatalogGroup =
  | "cardboard"
  | "pet_bottle"
  | "plastic_cap"
  | "straw"
  | "tin_can"
  | "glass_jar"
  | "food_tray"
  | "cloth"
  | "hybrid";

export interface CatalogIdeaEntry {
  slug: string;
  title: string;
  shortDescription: string;
  group: CatalogGroup;
  category: string;
  archetype: VisualArchetype;
  minMaterials: Partial<Record<CatalogMaterialKey, number>>;
  optionalMaterials: CatalogMaterialKey[];
  forbidsLiquids: boolean;
  maxComplexity: "easy" | "medium" | "hard";
  estimatedMinutes: number;
  wasteDivertedG: number;
  co2PreventedG: number;
  sketchImage?: string;
  realisticImage?: string;
  sketchPrompt: string;
  realisticPrompt: string;
}

export interface ScoredCatalogCandidate {
  entry: CatalogIdeaEntry;
  score: number;
  tagMatchScore: number;
  usedSummary: string;
  leftoverSummary: string;
  usedMaterials: Partial<Record<CatalogMaterialKey, number>>;
  leftoverMaterials: Partial<Record<CatalogMaterialKey, number>>;
  extraUnitsNeeded: Partial<Record<CatalogMaterialKey, number>>;
  requiresExtra: boolean;
  extraNeededEn?: string;
  extraNeededAr?: string;
}

type RawIdeaSpec = [
  slug: string,
  title: string,
  shortDescription: string,
  category: string,
  archetype: VisualArchetype,
  minMaterials: Partial<Record<CatalogMaterialKey, number>>,
  optionalMaterials: CatalogMaterialKey[],
  maxComplexity: "easy" | "medium" | "hard",
  estimatedMinutes: number,
  wasteDivertedG: number,
  sketchSubject: string,
  realisticSubject: string,
];

function buildEntry(
  group: CatalogGroup,
  forbidsLiquids: boolean,
  spec: RawIdeaSpec
): CatalogIdeaEntry {
  const [
    slug,
    title,
    shortDescription,
    category,
    archetype,
    minMaterials,
    optionalMaterials,
    maxComplexity,
    estimatedMinutes,
    wasteDivertedG,
    sketchSubject,
    realisticSubject,
  ] = spec;

  return {
    slug,
    title,
    shortDescription,
    group,
    category,
    archetype,
    minMaterials,
    optionalMaterials,
    forbidsLiquids,
    maxComplexity,
    estimatedMinutes,
    wasteDivertedG,
    co2PreventedG: Math.round(wasteDivertedG * 2.4),
    sketchImage: getLocalSketchUrl(slug) ?? undefined,
    realisticImage: getLocalRealisticUrl(slug) ?? undefined,
    sketchPrompt: buildVisualIsolationSkillPrompt(sketchSubject, "sketch"),
    realisticPrompt: buildVisualIsolationSkillPrompt(realisticSubject, "realistic"),
  };
}

// 25 Cardboard ideas — STRICTLY dry builds (no water, soil, liquids, or planters)
const CARDBOARD_SPECS: RawIdeaSpec[] = [
  ["cardboard-cable-box", "Lidded Cable Management Box", "Hides power strips and adapters inside a lidded kraft box with twin U-shaped side cord slots.", "Tech Desk", "cardboard_cable_box", { cardboard: 1 }, ["paper"], "easy", 20, 140, "a lidded corrugated kraft cable organizer box with twin U-shaped side cord slots and tidy braided cables", "a neatly crafted corrugated kraft cardboard cable management box with a matte sage lid and two tidy braided cords exiting side slots"],
  ["cardboard-mail-pocket", "Wall-Mounted Mail Pocket", "Folded kraft entryway pocket holding envelopes, bills, and keys cleanly off the counter.", "Wall Storage", "cardboard_mail_pocket", { cardboard: 1 }, ["paper"], "easy", 15, 110, "a folded corrugated kraft wall mail pocket with beveled front lip and envelopes", "a clean wall-mounted corrugated kraft cardboard mail pocket with sage linen edge trim holding cream envelopes on a plaster wall"],
  ["cardboard-magazine-holder", "Diagonal Magazine File Holder", "Upright slanted organizer built from scored box panels for notebooks and binders.", "Home Office", "cardboard_magazine_holder", { cardboard: 1 }, ["paper"], "easy", 20, 160, "an upright diagonal-cut kraft cardboard magazine file holder with notebooks inside", "an upright diagonal-cut corrugated kraft cardboard magazine holder with frosted-mint spine tape holding linen notebooks"],
  ["cardboard-phone-stand", "Slotted A-Frame Phone Stand", "Pocket-sized interlocking triangular stand holding smartphones at an ergonomic desk angle.", "Tech Desk", "cardboard_phone_stand", { cardboard: 1 }, [], "easy", 10, 65, "a precision-slotted interlocking A-frame kraft cardboard smartphone stand holding a phone", "a minimalist slotted corrugated kraft cardboard A-frame smartphone stand holding a sleek smartphone on a pale desk"],
  ["cardboard-tablet-stand", "Wide-Base Tablet Easel", "Reinforced double-ply kraft easel tilted for recipes, sketches, or video calls.", "Tech Desk", "cardboard_phone_stand", { cardboard: 1 }, ["paper"], "medium", 25, 130, "a sturdy double-ply kraft cardboard tablet easel stand holding a tablet", "a reinforced double-ply kraft cardboard tablet stand holding a sleek tablet in soft daylight"],
  ["cardboard-laptop-riser", "Ventilated Laptop Riser", "Interlocking multi-part stand built from 2 side supports, 2 cross braces, and a vented angled top deck lifting laptops for airflow.", "Tech Desk", "cardboard_phone_stand", { cardboard: 2 }, ["paper"], "hard", 35, 320, "an interlocking corrugated kraft laptop riser with 2 sloped side supports, 2 horizontal cross braces, and 1 vented angled top deck", "an architectural corrugated kraft cardboard laptop riser with two side supports, cross braces, and a vented angled top deck elevating a slim laptop on a minimalist desk"],
  ["cardboard-drawer-divider", "Modular Drawer Grid Divider", "Notched cross-slotted strips subdividing cluttered drawers into neat custom cells.", "Closet & Desk", "cardboard_desk_tray", { cardboard: 1 }, ["paper"], "easy", 15, 120, "cross-notched kraft cardboard drawer divider strips creating tidy grid compartments", "interlocking notched kraft cardboard drawer dividers neatly separating desk accessories inside a clean tray"],
  ["cardboard-pen-tray", "Low Slanted Pen Valet", "Compact horizontal desk tray keeping daily pens, markers, and rulers aligned.", "Home Office", "cardboard_desk_tray", { cardboard: 1 }, ["paper"], "easy", 12, 80, "a low folded kraft cardboard horizontal pen tray with two narrow slots", "a refined low corrugated kraft pen tray with wrapped edges holding matte pens and a wooden ruler"],
  ["cardboard-desk-organizer", "Multi-Slot Desk Organizer", "Interlocked stepped tray separating stationery, sticky notes, clips, and small tools.", "Home Office", "cardboard_desk_tray", { cardboard: 1 }, ["paper"], "medium", 25, 180, "a stepped multi-compartment corrugated kraft desk organizer tray", "a shallow corrugated kraft multi-compartment desk organizer holding pens, notes, and brass clips"],
  ["cardboard-monitor-shelf", "Compact Monitor Top Shelf", "Cantilevered dry-storage bridge for tiny notebooks and adapters beneath a screen.", "Tech Desk", "cardboard_desk_tray", { cardboard: 2 }, ["paper"], "hard", 35, 290, "a reinforced corrugated kraft monitor bridge shelf with two folded leg columns", "a clean corrugated kraft monitor riser shelf supporting tiny stationery boxes underneath"],
  ["cardboard-notebook-rack", "Accordion Notebook Rack", "Three-tier sloped pocket rack keeping journals, pads, and folders visibly stacked.", "Home Office", "cardboard_magazine_holder", { cardboard: 1 }, ["paper"], "medium", 25, 175, "a three-tier sloped kraft cardboard notebook rack", "a tidy three-tier folded kraft cardboard notebook rack lined with neutral paper tape holding sketchbooks"],
  ["cardboard-receipt-box", "Tabbed Receipt Archive Box", "Small hinged desktop filing box with folded divider tabs for bills and warranties.", "Home Office", "cardboard_cable_box", { cardboard: 1 }, ["paper"], "easy", 18, 130, "a compact hinged kraft receipt archive box with stepped divider tabs", "a minimalist hinged kraft cardboard archive box containing cream index tabs and receipts"],
  ["cardboard-key-holder", "Entryway Key Peg Panel", "Layered kraft backing board with reinforced dowel-cut slots for daily keys.", "Wall Storage", "cardboard_mail_pocket", { cardboard: 1 }, ["paper"], "easy", 15, 95, "a layered kraft cardboard wall key panel with angled key hooks", "a neat laminated kraft wall key board holding minimal brass key rings"],
  ["cardboard-coin-bank", "Slot-Top Savings Coin Bank", "Glued cube bank with a precision reinforced coin slot and bottom clean-out flap.", "Daily Utility", "cardboard_cable_box", { cardboard: 1 }, ["paper"], "easy", 18, 115, "a minimalist glued kraft cube savings bank with a slim top coin slot", "a crisp kraft cardboard savings cube bank with matte mint top trim and brass coins beside it"],
  ["cardboard-jewelry-tray", "Lined Jewelry Valet Tray", "Shallow partitioned tray keeping rings, watches, and studs sorted scratch-free.", "Bedroom", "cardboard_desk_tray", { cardboard: 1 }, ["paper"], "easy", 20, 90, "a shallow kraft jewelry valet tray with paper-lined ring ridges", "a refined shallow kraft cardboard valet tray holding minimalist rings and earrings on soft linen"],
  ["cardboard-shadow-frame", "Deep Gallery Shadow Frame", "Stepped miter-folded wall frame showcasing pressed botanicals, sketches, or postcards.", "Decor", "cardboard_mail_pocket", { cardboard: 1 }, ["paper"], "medium", 30, 150, "a deep stepped kraft cardboard shadow-box picture frame with minimalist art inside", "a sculptural stepped kraft shadow-box wall frame displaying a simple botanical print"],
  ["cardboard-geometric-trivet", "Hex Corrugated Hot-Pad", "Coiled and layered kraft hexagon resting pad protecting desks from dry warm mugs.", "Kitchen Dry", "cardboard_desk_tray", { cardboard: 1 }, [], "medium", 22, 100, "a tightly layered geometric hexagonal corrugated kraft trivet pad", "a clean hexagonal stacked corrugated kraft trivet resting on a pale stone surface"],
  ["cardboard-coaster-set", "Four-Piece Edge-Bound Coasters", "Stacked double-ply square coasters with matte-taped moisture-resistant outer edges.", "Kitchen Dry", "cardboard_desk_tray", { cardboard: 1 }, ["paper"], "easy", 15, 75, "a neat stack of four square kraft cardboard coasters with clean taped borders", "a tidy stack of four minimalist corrugated kraft coasters edged in matte sage tape"],
  ["cardboard-bookends", "Weighted L-Brace Bookends", "Pair of double-gusset triangular bookends keeping paperbacks upright on open shelves.", "Library", "cardboard_magazine_holder", { cardboard: 2 }, ["paper"], "medium", 25, 220, "a matching pair of triangular gusseted kraft cardboard bookends holding two books", "a crisp pair of folded kraft cardboard triangular bookends stabilizing neutral linen-bound books"],
  ["cardboard-headphone-stand", "Cantilever Headphone Stand", "Triangulated upright pedestal resting over-ear headphones safely off your desk.", "Tech Desk", "cardboard_phone_stand", { cardboard: 1 }, ["paper"], "medium", 28, 170, "a triangular folded kraft cardboard upright headphone stand with wide saddle", "a sculpted corrugated kraft cardboard stand cradling minimalist over-ear headphones"],
  ["cardboard-acoustic-amplifier", "Passive Acoustic Horn Dock", "Hollow flared kraft sound chamber projecting smartphone speakers naturally without power.", "Audio", "cardboard_acoustic_amplifier", { cardboard: 1 }, [], "medium", 25, 145, "a faceted hollow kraft cardboard acoustic phone amplifier horn with top dock slot", "a sculptural folded kraft cardboard passive smartphone acoustic horn amplifier with sound dock"],
  ["cardboard-watch-stand", "T-Bar Watch Display Stand", "Compact rolled-spine T-stand holding wristwatches or bracelets neatly upright.", "Bedroom", "cardboard_phone_stand", { cardboard: 1 }, ["paper"], "easy", 16, 70, "a compact kraft T-bar wristwatch display stand on a square base", "a sleek minimal kraft cardboard T-bar stand holding a leather-strap wristwatch"],
  ["cardboard-tool-caddy", "Double-Bay Craft Tool Caddy", "Sturdy handled kraft tote carrying dry scissors, rulers, tape, and pencils neatly.", "Workshop", "cardboard_desk_tray", { cardboard: 2 }, ["paper"], "medium", 30, 260, "a two-bay kraft cardboard craft caddy with central bridge handle", "a sturdy handled corrugated kraft craft caddy holding scissors, ruler, and colored pencils"],
  ["cardboard-gift-box", "Origami Ribbon Gift Box", "Precision-scored clamshell presentation box folded cleanly with zero excess tape.", "Gifting", "cardboard_cable_box", { cardboard: 1 }, ["paper"], "easy", 15, 95, "a precision-folded kraft clamshell gift box tied with minimal twine", "a refined origami-folded kraft cardboard gift box wrapped neatly in thin natural jute cord"],
  ["cardboard-wall-shelf-mini", "Tri-Bracket Mini Wall Shelf", "Lightweight display ledge for tiny dry figurines, notes, or sunglasses.", "Wall Storage", "cardboard_mail_pocket", { cardboard: 2 }, ["paper"], "hard", 35, 240, "a lightweight geometric mini kraft wall shelf supported by folded triangular gussets", "a clean minimalist kraft cardboard mini display ledge mounted on a bright plaster wall"],
];

// 25 PET Bottle ideas
const PET_SPECS: RawIdeaSpec[] = [
  ["pet-self-watering-planter", "Self-Watering Herb Planter", "Inverted ribbed funnel nested above a clear water reservoir fed by a cotton cloth or string wick.", "Gardening", "self_watering_planter", { pet_bottle: 1 }, ["plastic_cap"], "easy", 18, 120, "a cutaway clear ribbed PET plastic bottle self-watering herb planter with inverted funnel, blue cap, and a twisted cotton string or cloth strip wick dipping down into clean water below (NO plastic straw wick)", "a clear ribbed PET bottle self-watering basil planter with jute base band, inverted bottle funnel with blue cap, cotton string wick dipping into water below soil, and vibrant green basil"],
  ["pet-vertical-herb-pod", "Tiered Vertical Herb Pod", "Side-cut hanging bottle pods chained vertically for balcony mint and herbs.", "Gardening", "vertical_planter", { pet_bottle: 2 }, ["plastic_cap"], "medium", 28, 210, "two stacked horizontal PET bottle planter pods suspended on vertical cords", "two tiered horizontal clear PET bottle herb pods hung with natural jute cord on a white wall"],
  ["pet-hanging-planter", "Minimalist Hanging Planter", "Trimmed ribbed bottle base suspended on three balanced cords for trailing greenery.", "Gardening", "vertical_planter", { pet_bottle: 1 }, [], "easy", 15, 90, "a trimmed clear PET bottle base hanging planter suspended by three cords", "a trimmed clear PET bottle hanging planter wrapped in sage cord with trailing green pothos"],
  ["pet-seed-starter-tray", "Vented Seed Starter Mini-Dome", "Bottom potting cup paired with the clear dome top as a humid germination cover.", "Gardening", "self_watering_planter", { pet_bottle: 2 }, ["plastic_cap"], "easy", 18, 170, "two clear PET bottle mini-greenhouse seed starter cups with vented dome lids", "clean trimmed clear PET bottle seed starters holding sprouts under clear humidity domes"],
  ["pet-desk-pen-cup", "Weighted Desk Pen Cup", "Smoothly trimmed bottle base banded with kraft paper for pens and brushes.", "Home Office", "desk_caddy", { pet_bottle: 1 }, ["paper"], "easy", 10, 60, "a trimmed PET bottle pen cup wrapped cleanly in a kraft paper band holding pens", "staggered clear PET bottle cups wrapped in kraft bands and teal cord inside a low tray holding pens"],
  ["pet-makeup-brush-holder", "Tall Brush Vanity Cup", "Tapered high-cut cylinder storing tall makeup brushes upright and visible.", "Vanity", "desk_caddy", { pet_bottle: 1 }, ["paper"], "easy", 12, 65, "a tall trimmed clear PET cylinder holding neatly fanned cosmetic brushes", "a crystal-clean trimmed PET brush cylinder accented with soft sage tape on a pale stone vanity"],
  ["pet-toothbrush-cup", "Draining Toothbrush Tumbler", "Two-part cup featuring drainage pinholes at the inner cup floor above a drip catch.", "Bathroom", "desk_caddy", { pet_bottle: 1 }, [], "easy", 14, 70, "a clear PET toothbrush tumbler with inner drainage holes and removable catch base", "a minimalist clear PET bathroom tumbler neatly holding two bamboo toothbrushes"],
  ["pet-cutlery-drainer", "Twin Cutlery Drying Stand", "Side-by-side vented bottle bases linked cleanly to drip-dry washed utensils.", "Kitchen", "desk_caddy", { pet_bottle: 2 }, [], "easy", 18, 145, "two joined vented PET bottle bases draining forks and spoons upright", "twin joined trimmed clear PET cylinders neatly wrapped in teal cord draining wooden utensils"],
  ["pet-scoop-shovel", "Ergonomic Dry-Goods Scoop", "Diagonal cut near the bottle neck turns the grip and cap into a sturdy scoop.", "Utility", "desk_caddy", { pet_bottle: 1 }, ["plastic_cap"], "easy", 10, 55, "a diagonally cut PET bottle transformed into an ergonomic scoop using its capped neck", "a clean clear PET bottle scoop beside a ceramic bowl of dry grains on linen"],
  ["pet-funnel-pourer", "Precision Pouring Funnel", "Cleanly inverted bottle neck funneling dry pantry grains, rice, or soil without spills.", "Kitchen", "desk_caddy", { pet_bottle: 1 }, [], "easy", 8, 45, "a trimmed inverted PET bottle upper cone acting as a clean wide funnel", "a crisp trimmed PET bottle pouring funnel resting neatly over a glass pantry jar"],
  ["pet-bag-seal-clip", "Screw-Cap Bag Seal Pourer", "Threaded bottle neck threaded through open snack bags for airtight re-sealable pouring.", "Kitchen", "cable_spool", { pet_bottle: 1 }, ["plastic_cap"], "easy", 8, 40, "a threaded PET bottle neck and cap sealing a folded dry-food pouch", "a neat pantry bag fitted with a recycled PET bottle screw-neck spout and blue cap"],
  ["pet-cable-spool", "Dual-Collar Cable Spool", "Cut the upper threaded necks off 2 identical bottles and tape/bond their flat rims waist-to-waist to wind chargers neatly.", "Travel", "cable_spool", { pet_bottle: 2 }, [], "medium", 16, 110, "EXACTLY 2 real clear trimmed PET bottle upper shoulder-and-neck funnels taped tightly back-to-back at their cut waist edges (forming an hourglass bobbin made from REAL thin translucent plastic bottle shoulders with 1 threaded collar on each side — NO solid molded industrial flat discs, NO side-protruding hub!), holding a coiled braided teal USB cord around the center waist", "a clean travel cable spool crafted from 2 real trimmed clear PET bottle upper neck-and-shoulder cones bonded back-to-back with matte teal tape at the waist, winding a braided white USB cord neatly"],
  ["pet-zipper-pencil-case", "Clear Snap Stationery Tube", "Interlocking twin bottle bases nested snugly like a transparent capsule case.", "School", "desk_caddy", { pet_bottle: 2 }, [], "easy", 18, 130, "two nested PET bottle bases forming a closed capsule pencil case", "a clear nested PET bottle capsule case filled neatly with minimalist pencils and erasers"],
  ["pet-snack-canister", "Airtight Dry Canister", "Nested ribbed bottle halves storing dry stationery, screws, or craft beads visibly.", "Storage", "desk_caddy", { pet_bottle: 2 }, [], "easy", 15, 125, "two tightly nested clear PET bottle bases forming a transparent storage canister", "a clean clear PET capsule canister holding wooden craft beads on a warm-white shelf"],
  ["pet-watering-can-head", "Soft-Shower Watering Head", "Pin-pricked bottle cap converting any filled bottle into a gentle seedling shower.", "Gardening", "self_watering_planter", { pet_bottle: 1 }, ["plastic_cap"], "easy", 8, 45, "a PET bottle cap pierced with neat showerhead pinholes watering sprouts gently", "a clean clear PET bottle pouring a gentle mist onto fresh green basil seedlings"],
  ["pet-drip-irrigator", "Slow-Release Drip Spike", "Adjustable pinhole cap buried beside pot roots releasing water over 3 days.", "Gardening", "self_watering_planter", { pet_bottle: 1 }, ["plastic_cap"], "easy", 10, 55, "an inverted PET bottle drip irrigator inserted beside a potted herb plant", "a minimalist clear PET bottle slowly hydrating a terracotta herb pot in sunlight"],
  ["pet-bird-feeder", "Gravity Seed Bird Feeder", "Horizontal perch slots below a capped bottle dispensing dry seed cleanly outdoors.", "Outdoor", "bird_feeder", { pet_bottle: 1 }, ["plastic_cap", "straw"], "medium", 22, 135, "a hanging clear PET bottle gravity bird feeder with dowel perch and seed notches", "an architectural clear PET bird feeder wrapped in teal cord holding clean birdseed outdoors"],
  ["pet-vented-plant-cloche", "Vented Seedling Plant Cloche", "Trim off the base and clip two clean U-shaped side air vents to shield tender outdoor seedlings.", "Gardening", "self_watering_planter", { pet_bottle: 1 }, ["plastic_cap"], "easy", 12, 85, "a clear ribbed PET upper bottle dome with two clean U-shaped side airflow vents near the bottom rim and blue cap", "a clear ribbed PET bottle plant cloche resting upright over a fresh green seedling with clean U-shaped side vents"],
  ["pet-lantern-diffuser-led", "Faceted LED Lantern Diffuser", "Clip straight vertical slits around the bottle cylinder and fold outward over a safe battery LED puck.", "Lighting", "lamp_diffuser", { pet_bottle: 1 }, [], "medium", 22, 110, "a clear ribbed PET bottle shade with straight vertical scissor-cut window slits folded slightly outward over a small LED puck base", "a warm-glowing translucent faceted table lantern shade over a safe battery LED puck on stone"],
  ["pet-soap-dish-drain", "Slotted Sink Soap Tray", "Shallow fluted bottle base contoured to lift bar soap dry above runoff water.", "Bathroom", "desk_caddy", { pet_bottle: 1 }, [], "easy", 12, 50, "a shallow ribbed PET soap tray draining water underneath a natural soap bar", "a neat clear scalloped PET dish holding a pale artisanal bar of soap beside a sink"],
  ["pet-cotton-pad-dispenser", "Stacking Cotton Pad Tower", "Front-notched cylinder dispensing round pads smoothly from the bottom slot.", "Vanity", "desk_caddy", { pet_bottle: 1 }, [], "easy", 14, 65, "an upright clear PET tube with a clean bottom thumb-slot holding stacked cotton pads", "a spotless clear PET cylinder neatly displaying stacked white cotton pads on pale stone"],
  ["pet-hair-tie-holder", "Tapered Scrunchie Pillar", "Capped narrow bottle top storing hair ties and bangles neatly in one vertical stack.", "Vanity", "desk_caddy", { pet_bottle: 1 }, ["plastic_cap"], "easy", 10, 55, "a sleek capped PET upper cylinder holding neatly stacked elastic hair bands", "a minimal clear upright stand neatly displaying neutral linen hair ties on a vanity"],
  ["pet-spice-shaker", "Dry-Craft Glitter/Seed Shaker", "Small perforated cap bottle dispensing grass seed, sand, or craft powders evenly.", "Craft", "desk_caddy", { pet_bottle: 1 }, ["plastic_cap"], "easy", 12, 60, "a small capped PET shaker jar with even micro-perforations in its cap", "a tidy clear mini PET shaker filled with fine crafting sand on a clean studio desk"],
  ["pet-paint-water-cup", "Spill-Safe Brush Rinse Cup", "Wide-base cut bottle fitted with notched lip rests keeping paintbrushes clean.", "Art Studio", "desk_caddy", { pet_bottle: 1 }, [], "easy", 10, 65, "a clear PET rinse cup with notched rim resting two angled paintbrushes", "a clean transparent PET paint rinse jar holding two wooden artist brushes cleanly"],
  ["pet-charging-wall-pocket", "Bedside Charger Wall Pocket", "Curved rear hang tab cradles a phone beside its wall plug while cords stay tucked.", "Tech Utility", "cable_spool", { pet_bottle: 1 }, [], "easy", 15, 70, "a trimmed PET bottle pocket mounted cleanly beside a wall socket holding a phone", "a minimalist trimmed PET charging caddy mounted beside a crisp white socket holding a phone"],
];

// 15 Plastic Cap ideas
const CAP_SPECS: RawIdeaSpec[] = [
  ["cap-mosaic-coaster", "Honeycomb Cap Coaster", "Tightly packed color-sorted caps bonded into a heat-safe geometric coaster mat.", "Decor", "cap_mosaic", { plastic_cap: 7 }, ["cardboard"], "easy", 20, 45, "a honeycomb arrangement of cobalt, teal, and mint plastic caps forming a coaster", "an overhead studio shot of a neat cobalt, teal, and white plastic bottle cap mosaic coaster on kraft"],
  ["cap-trinket-tray", "Rimmed Cap Trinket Dish", "Flat mosaic ring bordered with upturned caps holding keys, rings, or ear studs.", "Bedroom", "cap_mosaic", { plastic_cap: 10 }, ["cardboard"], "medium", 25, 65, "a shallow circular mosaic dish of sorted plastic bottle caps", "a crisp patterned plastic cap trinket dish holding small brass rings on a pale table"],
  ["cap-fridge-magnets", "Color-Dot Fridge Magnets", "Smooth matte caps fitted with tiny adhesive magnets clipping notes stylishly.", "Kitchen", "cap_mosaic", { plastic_cap: 4 }, [], "easy", 12, 25, "four neatly spaced blue, teal, and white round plastic caps as minimal fridge magnets", "minimalist recycled bottle cap magnets neatly pinning cream paper notes on a matte fridge"],
  ["cap-checker-game-set", "Pocket Checkers Token Set", "Matched alternating-color caps sorted cleanly for portable tabletop checkers.", "Games", "cap_mosaic", { plastic_cap: 12 }, ["cardboard"], "easy", 15, 55, "two neat rows of contrasting colored plastic bottle cap game pieces", "a clean handmade game set of cobalt and white bottle caps arranged on a kraft grid board"],
  ["cap-tic-tac-toe-board", "Nine-Cell Travel Tic-Tac-Toe", "Six contrasting bottle caps paired with a compact scored grid board.", "Games", "cap_mosaic", { plastic_cap: 6 }, ["cardboard"], "easy", 15, 45, "a compact 3x3 kraft grid holding alternating blue and mint plastic cap tokens", "a charming minimal tic-tac-toe board made of kraft card and crisp blue and mint bottle caps"],
  ["cap-cable-winder-clip", "Slotted Mini Cable Clip", "Notched plastic cap pairs clamping loose charging cords flush against desk edges.", "Tech Desk", "cable_spool", { plastic_cap: 2 }, [], "easy", 10, 15, "two round blue threaded plastic bottle caps cut with small U-shaped side slots holding a thin charging cord pinched inside each cap rim on a pale desk", "two matte blue recycled plastic bottle caps with neat side cord notches clamping white USB charging cables flat on a clean desk"],
  ["cap-wall-hooks-mini", "Micro-Peg Wall Hooks", "Sturdy caps anchored flat for lightweight lanyards, hair ties, and mask loops.", "Wall Storage", "cap_mosaic", { plastic_cap: 3 }, [], "easy", 14, 20, "three aligned round plastic bottle caps mounted horizontally as sleek micro wall pegs", "three minimalist matte blue bottle caps arranged evenly on a white wall holding thin cords"],
  ["cap-toothpick-holder", "Twin-Cap Capsule Holder", "Tall rimmed cap cylinder nesting travel pins, cotton swabs, or toothpicks dry.", "Travel", "cable_spool", { plastic_cap: 2 }, [], "easy", 10, 15, "two plastic bottle caps joined face-to-face into a miniature pocket capsule", "a tidy miniature blue cap capsule resting open beside wooden toothpicks on linen"],
  ["cap-pill-organizer-mini", "Daily Micro-Tray Organizer", "Row of labeled clean caps aligned flat to sort tiny beads or daily vitamins.", "Daily Utility", "cap_mosaic", { plastic_cap: 5 }, ["cardboard"], "easy", 12, 35, "five aligned plastic bottle caps mounted on a slim flat strip as a compartment sorter", "a crisp row of five white and teal bottle caps mounted on a clean kraft strip"],
  ["cap-bead-sorter-tray", "Maker Bead & Screw Sorter", "Multi-color grid tray sorting tiny craft beads, pins, and electronic washers.", "Craft", "cap_mosaic", { plastic_cap: 8 }, ["cardboard"], "easy", 18, 50, "an orderly matrix of open-side-up plastic caps holding colorful beads and brass screws", "a tidy maker sorting tray built from lined-up bottle caps filled with tiny brass fasteners"],
  ["cap-phone-grip-stand", "Compact Twin-Cap Dock", "Notched bottle caps spaced evenly to prop a phone horizontally on airplanes.", "Travel", "cardboard_phone_stand", { plastic_cap: 2 }, [], "easy", 8, 15, "two parallel slotted blue plastic caps supporting the base edge of a smartphone", "two clean slotted blue plastic caps acting as a pocket smartphone kickstand on pale stone"],
  ["cap-door-bumper-pad", "Quiet Door-Stop Bumpers", "Inverted cushioned caps protecting plaster walls behind swinging cabinet doors.", "Home Fix", "cap_mosaic", { plastic_cap: 2 }, [], "easy", 6, 12, "a clean round inverted plastic cap mounted subtly as a wall bumper stop", "a neat discreet recycled cap buffer mounted cleanly along a white baseboard corner"],
  ["cap-drawer-knob-set", "Minimalist Cabinet Knobs", "Clean flat-faced caps paired with washers offering a crisp pop of accent color.", "Furniture", "cap_mosaic", { plastic_cap: 4 }, [], "medium", 20, 28, "four aligned matte bottle caps framed as sleek circular drawer pulls", "a minimal white drawer chest upgraded with clean cobalt recycled cap pull knobs"],
  ["cap-paint-palette-mini", "Artist Micro Paint Palette", "Clustered upturned caps mixing gouache or watercolor pigments cleanly.", "Art Studio", "cap_mosaic", { plastic_cap: 6 }, ["cardboard"], "easy", 10, 30, "a flower-cluster palette of upturned white bottle caps holding dots of teal and green paint", "an artist palette of upturned clean bottle caps dotted with sage, teal, and ochre watercolor"],
  ["cap-mosaic-wall-tile", "Framed Geometric Wall Tile", "Architectural grid of tonal caps framed cleanly as modern recycled wall art.", "Decor", "cap_mosaic", { plastic_cap: 12 }, ["cardboard"], "medium", 32, 95, "a framed square wall mosaic tile of alternating teal, blue, and white plastic caps", "a crisp studio square wall art mosaic of blue, teal, mint, and white caps framed on kraft"],
];

// 10 Straw ideas
const STRAW_SPECS: RawIdeaSpec[] = [
  ["straw-slit-cord-sleeve", "Straight-Slit Cable Guard Sleeve", "Cut one straight slit along a trimmed straw to snap neatly around frayed charger cable ends.", "Tech Fix", "cable_spool", { straw: 2 }, [], "easy", 10, 12, "two straight slit plastic straw sleeves snapped cleanly along a white charging cable neck", "a neat white charging cable reinforced cleanly with a straight-slit teal straw guard sleeve"],
  ["straw-travel-spice-tubes", "Sealed Travel Micro-Tubes", "Crimped straight straw segments packing single-use salt, pepper, or craft glitter.", "Travel", "desk_caddy", { straw: 3 }, [], "easy", 12, 14, "three short straight sealed straw tubes holding dry seasoning grains", "three clean minimal travel spice tubes crafted from crimped clear and teal straws"],
  ["straw-square-photo-frame", "Corner-Taped Straw Desk Frame", "Cut four equal straight straw rails and tape flat at the corners into a crisp desk photo frame.", "Decor", "cardboard_phone_stand", { straw: 4 }, ["paper"], "easy", 18, 22, "a flat rectangular desk photo frame built from four straight cut straws taped cleanly at corners holding a postcard", "a crisp minimalist square straw frame displaying a botanical card upright on a pale desk"],
  ["straw-pencil-grip-sleeve", "Cushioned Pencil Sleeve", "Slit straw shaft slipped along narrow pencils or stylus barrels for easy tagging.", "School", "desk_caddy", { straw: 1 }, [], "easy", 5, 8, "a clean trimmed straw sleeve slid neatly along a minimalist wooden pencil", "a sleek matte pencil fitted with a color-coded recycled straw collar sleeve"],
  ["straw-cord-label-clips", "Color-Coded Cord Clips", "Short notched rings identifying power, audio, and monitor cables in seconds.", "Tech Desk", "cable_spool", { straw: 2 }, [], "easy", 8, 8, "short slit straw ring labels snapped cleanly around three parallel cables", "clean color-coded recycled straw clips labeling braided desk charging cables"],
  ["straw-mini-plant-trellis", "Tiny Potted Herb Trellis", "Cross-tied straight straw poles propping up delicate basil or trailing indoor stems.", "Gardening", "vertical_planter", { straw: 3 }, [], "easy", 14, 15, "a delicate mini ladder trellis made of crossed straight straws supporting a small plant", "a minimal tiny straw trellis propping up a lush green potted herb in soft daylight"],
  ["straw-jewelry-display-bar", "Compact Earring Display Bar", "Stepped horizontal straw bar organizing studs and lightweight hoops visibly.", "Vanity", "desk_caddy", { straw: 2 }, ["cardboard"], "easy", 16, 16, "a slim horizontal straw bar framed cleanly between folded cardboard legs holding earrings", "a crisp minimal jewelry stand with a neat horizontal recycled bar holding gold studs"],
  ["straw-air-vent-brush-ext", "Keyboard Vent Micro-Nozzle", "Tapered straw tip bundled neatly to guide airflow or dust into narrow keyboard gaps.", "Tech Care", "cable_spool", { straw: 2 }, [], "easy", 10, 10, "a trimmed angled straw micro-nozzle detailing fine keyboard crevices", "a sleek minimalist desk cleaning nozzle crafted from bundled trimmed recycled straws"],
  ["straw-desk-pencil-tray", "Fluted Straw Desk Rest Tray", "Glue four cut straight straws side by side onto a card backing to hold two pens neatly.", "Home Office", "cardboard_desk_tray", { straw: 4 }, ["cardboard"], "easy", 15, 24, "four aligned parallel cut straws glued onto a compact kraft tray base resting two matte pens", "a clean fluted straw pen rest crafted from four straight parallel straws on a pale desk"],
  ["straw-desk-name-frame", "Minimalist Card Stand Frame", "Triangular prism straw frame holding business cards or daily reminder notes upright.", "Home Office", "cardboard_phone_stand", { straw: 3 }, ["paper"], "easy", 15, 16, "a slim triangular straw tripod frame holding a clean cream desk note card", "a refined minimalist triangular recycled frame propping up a cream printed card on a desk"],
];

// 10 Tin Can ideas
const TIN_SPECS: RawIdeaSpec[] = [
  ["tin-utensil-caddy", "Wrapped Kitchen Utensil Tin", "Jute-wrapped clean tin canister keeping wooden spoons and whisks tidy by the stove.", "Kitchen", "desk_caddy", { tin_can: 1 }, ["paper"], "easy", 16, 140, "a clean steel tin can wrapped in natural kraft and twine holding wooden kitchen spoons", "a sleek jute-wrapped upcycled tin canister holding wooden kitchen utensils on pale stone"],
  ["tin-herb-planter", "Drain-Hole Herb Planter Tin", "Matte-painted tin cylinder with base drainage dots showcasing rosemary or basil.", "Gardening", "self_watering_planter", { tin_can: 1 }, [], "easy", 18, 130, "a matte sage tin can herb planter showing clean base drainage perforations", "a chic matte-painted recycled tin can planter with thriving green basil on a bright windowsill"],
  ["tin-desk-organizer-tier", "Stepped Triple-Tin Desk Tower", "Three banded cans locked in a triangle cluster sorting pens, scissors, and markers.", "Home Office", "desk_caddy", { tin_can: 3 }, ["paper"], "medium", 26, 360, "three joined tin cans wrapped in matching kraft sleeves in a triangular cluster", "a crisp trio of matte-wrapped recycled tin cans holding minimalist stationery on a pale desk"],
  ["tin-wine-rack-mini", "Stacked Twin-End Bottle Rack", "Double-open banded steel sleeves cradling rolled towels or bottles horizontally.", "Kitchen", "desk_caddy", { tin_can: 3 }, [], "hard", 35, 390, "three stacked open-ended tin cans bound cleanly into a hexagonal tabletop rack", "a sculptural triangular tabletop rack of clean matte-banded recycled cylinders"],
  ["tin-tea-light-lantern", "Pinhole Glow Tin Lantern", "Geometric pin-punched constellation pattern casting warm light over a safe LED tea light.", "Lighting", "lamp_diffuser", { tin_can: 1 }, [], "medium", 25, 135, "a pin-punched geometric tin lantern glowing warmly with a safe LED candle inside", "a refined perforated tin lantern casting delicate starlight shadows on a neutral wall"],
  ["tin-brush-dryer-stand", "Wide-Mouth Brush Caddy", "Smoothly rolled-rim metal cup organizing artist brushes and palettes upright.", "Art Studio", "desk_caddy", { tin_can: 1 }, [], "easy", 12, 125, "a clean wide tin can holding fanned paintbrushes upright", "a matte-teal wrapped recycled metal brush cup neatly displaying wooden artist brushes"],
  ["tin-ribbon-dispenser", "Side-Slot Ribbon Dispenser", "Notched side lip feeds spools of twine, craft ribbon, or masking tape smoothly.", "Craft", "cable_spool", { tin_can: 1 }, [], "medium", 20, 130, "a tin can fitted with a clean vertical feed slot dispensing a roll of natural twine", "a tidy matte tin canister feeding crisp natural jute twine cleanly through a front lip slot"],
  ["tin-screw-storage-wall", "Horizontal Wall Fastener Bins", "Mounted angled tins sorting screws, bolts, and washers right above a workbench.", "Workshop", "vertical_planter", { tin_can: 2 }, [], "medium", 28, 250, "two horizontally mounted tin cans arranged neatly on a workshop panel holding hardware", "clean matte-labeled recycled tin bins mounted tidily on a pale workshop wall"],
  ["tin-napkin-holder", "Trimmed Arch Napkin Caddy", "Shallow smooth-edged cylinder holding rolled linen table napkins crisply.", "Dining", "desk_caddy", { tin_can: 1 }, [], "easy", 15, 120, "a low smooth-edged wrapped tin holder framing neatly rolled linen napkins", "a minimal wrapped tin table holder displaying soft cream linen napkins in natural daylight"],
  ["tin-makeup-organizer", "Vanity Dual-Tin Brush Duo", "Paired tall and short cans keeping makeup brushes and cotton swabs neatly grouped.", "Vanity", "desk_caddy", { tin_can: 2 }, ["paper"], "easy", 18, 240, "a paired tall and short tin can vanity organizer wrapped cleanly in linen bands", "a serene pair of matte-wrapped recycled tin canisters holding vanity brushes cleanly"],
];

// 15 Glass Jar ideas
const JAR_SPECS: RawIdeaSpec[] = [
  ["jar-pantry-storage-set", "Labelled Pantry Dry Jars", "Cleaned wide-mouth jars storing lentils, rice, tea, and nuts airtight.", "Kitchen", "desk_caddy", { glass_jar: 2 }, [], "easy", 12, 420, "two matching clear glass jars filled neatly with grains and wooden lids", "two gleaming recycled glass pantry jars filled with oats and tea beside neutral linen"],
  ["jar-night-lamp-led", "Frosted LED Night Lantern", "Soft parchment-lined jar housing a safe rechargeable LED puck light.", "Lighting", "lamp_diffuser", { glass_jar: 1 }, ["paper"], "easy", 15, 220, "a frosted glass jar table lantern glowing softly over a minimal LED puck base", "a warm-lit frosted recycled glass jar night lamp resting cleanly on a pale bedside table"],
  ["jar-terrarium-ecosystem", "Mini Glass Terrarium Dome", "Layered pebbles, charcoal, soil, and moss living inside a clean recycled jar.", "Gardening", "self_watering_planter", { glass_jar: 1 }, [], "medium", 25, 260, "a cutaway clear glass jar terrarium layered with pebbles, soil, and small moss", "a lush minimalist recycled glass jar moss terrarium glowing in soft morning window light"],
  ["jar-herb-window-vase", "Minimalist Stem Propagation Vase", "Twine-collared jar rooting fresh mint, rosemary, or pothos cuttings cleanly in water.", "Gardening", "self_watering_planter", { glass_jar: 1 }, [], "easy", 10, 210, "a clear glass jar wrapped at the neck with twine holding leafy green stem cuttings", "a sunlit recycled glass jar rooting vibrant green basil stems wrapped in subtle jute cord"],
  ["jar-cotton-swab-holder", "Clean Vanity Swab Apothecary", "Sparkling clear jar organizing cotton swabs, rounds, or bath salts tidily.", "Bathroom", "desk_caddy", { glass_jar: 1 }, [], "easy", 10, 195, "a crystal-clear glass apothecary jar neatly holding white cotton swabs", "a calm minimalist recycled glass jar displaying white cotton swabs on pale stone"],
  ["jar-desk-lamp-base", "Architectural Filled Lamp Base", "Weighted clear glass cylinder supporting a safe low-heat clip-on LED diffuser.", "Lighting", "lamp_diffuser", { glass_jar: 1 }, ["plastic_cap"], "medium", 28, 280, "a minimalist glass jar lamp base holding decorative pebbles below a clean LED shade", "a studio-grade upcycled glass jar lamp base topped by a crisp frosted paper diffuser"],
  ["jar-spice-rack-magnetic", "Matched Spice Jar Trio", "Cleaned compact jars displaying colorful ground spices with uniform matte lids.", "Kitchen", "desk_caddy", { glass_jar: 3 }, [], "easy", 18, 480, "three matching compact glass spice jars aligned neatly in a row", "three clean uniform recycled glass spice jars filled with warm ochre and green herbs"],
  ["jar-salad-lunch-pod", "Layered Lunch Jar Pod", "Tall food-safe rinsed glass jar stacking crisp greens, grains, and dressing cleanly.", "Kitchen", "self_watering_planter", { glass_jar: 1 }, [], "easy", 8, 250, "a tall clear glass jar showing crisp layered salad ingredients", "a sunlit clean glass jar packed with fresh greens, seeds, and colorful vegetables"],
  ["jar-candle-holder-frosted", "Ribbed Tea-Light Glass Holder", "Twine-trimmed glass vessel framing a safe LED tea light for ambient evening glow.", "Decor", "lamp_diffuser", { glass_jar: 1 }, [], "easy", 12, 210, "a clear glass jar wrapped in soft twine framing an inner glowing tea light", "a serene frosted recycled glass candle vessel glowing softly on a pale linen table"],
  ["jar-bathroom-caddy", "Mounted Bathroom Jar Duo", "Twin wide-mouth jars holding brushes, tweezers, and toothpaste neatly off wet counters.", "Bathroom", "vertical_planter", { glass_jar: 2 }, [], "medium", 24, 390, "two clear glass bathroom jars anchored neatly to a slim vertical wooden strip", "two crisp wall-mounted recycled glass jars storing bathroom brushes neatly on white tile"],
  ["jar-oil-vinegar-cruet", "Refillable Pantry Pour Jar", "Narrow-neck clean glass vessel refilled for bulk kitchen oils or dry dressings.", "Kitchen", "desk_caddy", { glass_jar: 1 }, [], "easy", 10, 270, "a tall slender glass bottle vessel displaying clean golden olive oil", "a minimalist sunlit recycled glass pantry cruet standing neatly on pale stone"],
  ["jar-sewing-kit-lid", "Pincushion-Lid Sewing Jar", "Compact glass jar storing thread spools inside with a padded fabric pincushion lid.", "Craft", "desk_caddy", { glass_jar: 1 }, ["paper"], "medium", 22, 240, "a clear glass jar filled with colorful thread spools topped by a neat domed pincushion lid", "a charming minimalist recycled glass sewing jar topped with a sage linen pincushion lid"],
  ["jar-button-jar-display", "Atelier Button Display Jar", "Transparent storage showcasing sorted buttons, ribbons, or antique fasteners.", "Craft", "desk_caddy", { glass_jar: 1 }, [], "easy", 8, 200, "a clean clear glass jar displaying neatly layered wooden and pearl buttons", "a crisp recycled glass atelier jar filled with warm wooden buttons on a white shelf"],
  ["jar-fairy-light-lantern", "Ambient Wire-Light Jar", "Clear glass vessel softly diffusing warm battery copper-wire micro LEDs.", "Lighting", "lamp_diffuser", { glass_jar: 1 }, [], "easy", 10, 220, "a glowing glass jar filled with delicate warm micro-LED points of light", "a dreamy minimal recycled glass jar diffusing warm micro-LED string lights on stone"],
  ["jar-brush-rinse-jar", "Heavy-Base Studio Rinse Jar", "Tip-resistant glass jar soaking watercolor brushes clearly without clouding fast.", "Art Studio", "desk_caddy", { glass_jar: 1 }, [], "easy", 8, 240, "a sturdy wide-base clear glass jar holding wooden artist paintbrushes", "a clean heavy-base recycled glass rinse jar holding minimal wooden brushes on a studio desk"],
];

// 8 Multi-Quantity & Hybrid Combo ideas (bringing total to 108 unique verified ideas!)
const HYBRID_SPECS: RawIdeaSpec[] = [
  ["combo-twin-bottle-desk-station", "Twin-Bottle Cardboard Desk Station", "Two open-top trimmed bottle cups anchored snugly inside a notched folded kraft tray base to hold pens, markers, and scissors upright.", "Home Office", "desk_caddy", { pet_bottle: 2, cardboard: 1 }, ["paper"], "easy", 22, 280, "EXACTLY 2 clear transparent ribbed 600ml PET plastic bottle lower-halves cleanly cut completely open at the top with NO bottle caps and NO upper necks — NO 3rd cup, NO closed bottles — standing upright side by side inside a shallow folded corrugated kraft cardboard tray base holding pens, markers, and scissors", "EXACTLY 2 clear open-top trimmed ribbed 600ml PET plastic bottle cups (upper necks and caps completely removed, NO closed capped bottles) accented with thin kraft paper bands and matte sage rim tape — NO 3rd cup — nested snugly inside a folded corrugated kraft cardboard desk tray holding pens, markers, and scissors upright"],
  ["combo-triple-bottle-wall-rack", "Triple-Pod Modular Storage Wall", "Three staggered bottle compartments framed against a reinforced kraft backing board.", "Wall Storage", "vertical_planter", { pet_bottle: 3, cardboard: 1 }, ["plastic_cap"], "medium", 32, 390, "EXACTLY 3 staggered cut PET bottle pockets mounted firmly onto one flat vertical corrugated kraft cardboard backing panel (two side-by-side pockets on the lower row and one single pocket centered above). NO 4th or 5th pocket. NO loose floor trash, NO loose caps, zero plants or leaves, holding minimalist pens and scissors", "EXACTLY 3 staggered clear transparent ribbed 600ml PET bottle organizer pockets wrapped at cut rims in neat kraft trim, mounted firmly onto one flat vertical corrugated kraft cardboard backing board edged in sage linen tape (two side-by-side pockets on the bottom row and one centered above). NO 4th or 5th pocket. NO loose floor trash, NO loose caps, holding studio stationery"],
  ["combo-bottle-straw-cap-bird-feeder", "Straw-Perch Gravity Bird Feeder", "Inverted seed hopper with capped neck and bent-straw perch crossing cleanly through.", "Outdoor", "bird_feeder", { pet_bottle: 1, straw: 1, plastic_cap: 1 }, [], "medium", 24, 150, "EXACTLY 1 clear transparent ribbed 600ml PET plastic bottle standing upright with its blue threaded plastic cap screwed onto the top neck, filled halfway with small bird seeds, with EXACTLY 1 plastic bent drinking straw passing cleanly straight through two aligned opposite circular holes pierced through the lower bottle wall as a perch beneath two small feeding cutouts", "EXACTLY 1 clean transparent ribbed 600ml PET plastic bottle bird feeder with blue cap, matte sage painted lower rim band, visible birdseed inside, and EXACTLY 1 recycled plastic straw passing straight through two aligned opposite circular holes in the lower bottle wall as a perch"],
  ["combo-bottle-straw-herb-planter", "Top-Down Drip & Aeration Herb Planter", "Twin ribbed bottle halves with a bent-straw pour/aeration tube and a cotton cloth strip through the cap.", "Gardening", "self_watering_planter", { pet_bottle: 2, straw: 1, plastic_cap: 1 }, [], "easy", 22, 220, "a cutaway real clear transparent ribbed 600ml PET plastic bottle cut cleanly in half (NO blue mesh basket, NO ceramic pot): the inverted ribbed upper bottle funnel with its blue threaded plastic cap holds dark soil and small green basil leaves above a clear lower bottle water reservoir, with a folded cotton cloth strip wick through the cap hole AND 1 bent plastic straw inserted cleanly from the top soil edge as a root aeration & top-down watering funnel tube", "a real crystal-clear ribbed 600ml PET plastic bottle cut cleanly in half (NO blue mesh basket, NO ceramic pot) finished with a natural jute twine base band: the inverted top bottle funnel with blue cap holds lush basil in dark soil, a cotton strip passes through the cap into clean water, and 1 colorful bent plastic straw sits angled neatly in the soil rim as a top-down watering & aeration tube"],
  ["combo-cardboard-paper-frame", "Layered Architectural Relief Frame", "Stepped kraft backing overlaid with crisp folded white paper geometric reliefs.", "Decor", "cardboard_mail_pocket", { cardboard: 1, paper: 1 }, [], "easy", 25, 130, "a single square stepped corrugated kraft cardboard shadow-box frame containing crisp layered geometric folded white paper triangles arranged in subtle 3D relief", "a minimalist framed architectural relief art piece combining a corrugated kraft box frame with matte sage inner border and folded white paper geometric triangles"],
  ["combo-cardboard-paper-drawer-liner", "Paper-Lined Drawer Grid Organizer", "Sturdy slotted kraft box panels wrapped neatly in smooth matte paper lining.", "Closet & Desk", "cardboard_desk_tray", { cardboard: 1, paper: 1 }, [], "easy", 24, 175, "a shallow rectangular corrugated kraft cardboard drawer organizer box with intersecting slotted grid walls neatly lined inside with crisp pale mint and white matte paper", "a boutique matte-paper-lined corrugated kraft cardboard drawer organizer with crisp grid cells holding minimalist stationery"],
  ["combo-cardboard-cap-mosaic-tray", "Cap-Mosaic Framed Valet Tray", "Shallow folded kraft border tray showcasing a neat patterned cap inlay base.", "Decor", "cap_mosaic", { cardboard: 1, plastic_cap: 6 }, ["paper"], "medium", 28, 145, "a shallow square corrugated kraft cardboard tray with folded rim walls holding EXACTLY 6 round blue, teal, and mint plastic bottle caps arranged cleanly in a flat 2x3 mosaic inlay on the tray floor", "a crisp kraft-bordered desk valet tray whose interior base is neatly inlaid with EXACTLY 6 flat blue, teal, and white plastic bottle caps and subtle edge trim"],
  ["combo-cardboard-cap-tic-tac-toe", "Portable Cap Tic-Tac-Toe Board", "Folded kraft game grid board storing contrasting blue and white cap tokens flat.", "Games", "cap_mosaic", { cardboard: 1, plastic_cap: 10 }, ["paper"], "easy", 18, 125, "a flat square corrugated kraft cardboard game board drawn with a clean 3x3 notched grid accompanied by EXACTLY 10 round alternating blue and white plastic bottle cap tokens placed neatly beside and inside the grid cells", "a minimalist flat kraft cardboard tic-tac-toe game board with sage linen edge trim paired with EXACTLY 10 round cobalt blue and matte white plastic bottle cap playing pieces"],
];

// 7 Rigid Food Tray / Black Takeout Container ideas (thin thermoformed black plastic, smooth sloped walls — NO vertical flutes/ribs — rounded corners, flared lip, waffle grid floor, realistic ~9x11.5x2.5 cm scale!)
const TRAY_SPECS: RawIdeaSpec[] = [
  ["tray-seed-propagation-flat", "Mini Window Sprout Tray", "Poke small drain holes in the bottom so shallow microgreen seeds sprout in damp paper towel or thin soil without rotting.", "Gardening", "food_tray_organizer", { food_tray: 1 }, ["paper"], "easy", 12, 85, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer side walls (NO vertical ribs or fluting on the outer sides), rounded corners, outward flared flat top rim/lip, and embossed square waffle-grid interior floor partially visible, pierced cleanly at the bottom corners for drainage and holding a shallow ~1.5 cm layer of dark soil with realistic 4–6 cm green microgreen sprouts", "one thin-walled satin black thermoformed plastic food tray with smooth flat sloped outer sides (zero side ribbing), rounded corners, flared lip, and faint square waffle floor texture holding realistic fresh green microgreen sprouts in shallow ~1.5 cm dark soil on a bright window sill"],
  ["tray-cable-dock-valet", "Cord-Slot Charging Tray", "Cut two clean U-shaped side slots into the front rim so charger cables snap through neatly and stay within reach.", "Tech Desk", "food_tray_organizer", { food_tray: 1 }, [], "easy", 14, 80, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer walls (NO vertical ribs or fluting), rounded corners, outward flared top rim/lip, and clearly visible embossed square waffle-grid flat interior floor, with two neat U-shaped side cord slots cut cleanly through the front rim anchoring realistic 1:1 scale braided USB-C charging cables", "one thin-walled matte black thermoformed plastic desk tray with smooth sloped outer walls, rounded corners, flared rim, and visible embossed square waffle-grid interior floor, featuring two U-shaped front rim cutouts neatly holding realistic USB charging cords"],
  ["tray-paint-palette-station", "Notched Brush & Paint Dock", "Cut two small U-shaped notches in the tray rim so wet paintbrushes rest flat above your colors.", "Art Studio", "food_tray_organizer", { food_tray: 1 }, [], "easy", 10, 75, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer walls (NO vertical ribs or fluting), rounded corners, outward flared top rim/lip, and visible embossed square waffle-grid flat interior bottom, with two neat U-shaped notches cut into opposite rim edges cradling two realistic wooden paintbrushes horizontally above small teal and sage paint dabs", "one thin-walled black thermoformed plastic tray with smooth sloped outer sides, rounded corners, flared lip, and visible embossed waffle-grid interior bottom holding two wooden paintbrushes seated cleanly in U-shaped rim notches"],
  ["tray-rim-flap-organizer", "Cut-Tab Pocket Divider Tray", "Slit and fold two corner tabs from the wide rim inward so the tray splits neatly for keys, coins, and earbuds using only the tray itself.", "Home Office", "food_tray_organizer", { food_tray: 1 }, [], "easy", 12, 85, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer side walls (NO vertical ribs or fluting), rounded corners, flared outward lip, and clearly visible embossed square waffle-grid bottom floor, modified by folding two clean inward-slit rim baffle flaps that divide the tray cavity into two sections holding realistic-sized coins and keys", "one thin-walled matte black thermoformed plastic tray with smooth sloped walls, rounded corners, and embossed square waffle-grid floor featuring two cut-and-folded black plastic divider tabs separating coins and brass keys"],
  ["tray-modular-desk-catchall", "Slotted Coin & Clip Tray", "Cut thin interlocking notched dividers from a scrap cardboard strip to split the tray for coins, paper clips, and SD cards.", "Home Office", "food_tray_organizer", { food_tray: 1 }, ["cardboard"], "easy", 15, 90, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer walls (NO vertical ribs or fluting), rounded corners, flared outward top rim/lip, and clearly visible embossed square waffle-grid bottom floor, VISIBLY divided inside by two intersecting notched tan kraft cardboard strips interlocked at 90 degrees forming four pockets containing realistic ~2.5 cm coins, ~3 cm paper clips, and an SD card", "one thin-walled black thermoformed plastic tray with smooth sloped walls, rounded corners, flared rim, and visible embossed square waffle-grid floor, visibly sectioned into 4 compartments by two interlocking notched kraft cardboard strips holding normal-sized coins and paper clips"],
  ["tray-hinged-flap-holder", "Clip-On Memo & Pin Dock", "Cut small corner tabs in the rim so a folded note card stands upright behind binder clips and thumbtacks.", "Tech Desk", "food_tray_organizer", { food_tray: 1 }, ["paper"], "easy", 12, 70, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer walls (NO vertical ribs or fluting), rounded corners, flared outward lip, and clearly visible embossed square waffle-grid flat floor, VISIBLY featuring two clean scissor-slit corner tabs anchoring an upright folded cream memo note card beside 2 brass binder clips and pins", "one thin-walled black thermoformed plastic tray with smooth sloped walls, rounded corners, flared lip, and visible embossed waffle-grid floor holding an upright cream note card wedged cleanly into cut rim corner tabs beside brass binder clips"],
  ["tray-pebble-sprout-bed", "Vented Micro-Cuttings Rooting Bed", "Poke small corner air-slots and lay shallow damp pebbles or cotton across the waffle base to root small succulent leaves in 2.5 cm depth.", "Gardening", "food_tray_organizer", { food_tray: 1 }, [], "easy", 10, 65, "EXACTLY 1 thin-walled (~1.2 mm) black thermoformed plastic food tray with SMOOTH flat sloped outer walls (NO vertical ribs or fluting), rounded corners, flared outward top rim/lip, and embossed square waffle-grid bottom, with small pierced corner side vents holding a shallow ~1.5 cm bed of smooth pale river pebbles with 3–4 realistic succulent leaf cuttings resting naturally on top (NO tiny miniature terracotta pot)", "one thin-walled matte black thermoformed plastic tray with smooth sloped walls, rounded corners, flared lip, and embossed waffle-grid interior holding shallow ~1.5 cm pebbles rooting realistic succulent leaf cuttings cleanly on a pale windowsill"],
  ["tray-hinged-clamshell-box", "Hinged Clamshell Gadget Case", "Tape two matching food trays along one long back rim with a front snap tab to carry earbuds, adapters, and SD cards safely.", "Travel", "food_tray_organizer", { food_tray: 2 }, [], "easy", 14, 160, "EXACTLY 2 matching thin-walled (~1.2 mm) matte black thermoformed plastic food trays with smooth sloped walls, rounded corners, flared top lips, and embossed waffle-grid floors, joined along one long rim by a clean teal cloth hinge strip and opened at ~105 degrees like a neat clamshell case holding coiled white earbuds and an SD card", "two matching thin-walled black thermoformed plastic trays hinged cleanly along the back rim with sage cloth tape opened flat on a desk holding earbuds and adapters"],
  ["tray-stacked-sprout-greenhouse", "Double-Tray Sprouter & Drip Base", "Poke drain holes in one tray and nest it slightly raised inside a solid second tray so excess water drains cleanly without wetting your sill.", "Gardening", "food_tray_organizer", { food_tray: 2 }, [], "easy", 15, 165, "EXACTLY 2 nested thin-walled matte black thermoformed plastic food trays stacked slightly offset vertically: upper perforated tray lined with shallow dark soil and vibrant green microgreen sprouts nested neatly above an identical solid lower catch tray with waffle-grid edge visible", "two stacked thin-walled black thermoformed plastic trays forming a self-draining microgreen sprouter and catch base on a sunlit windowsill"],
  ["tray-double-tier-stationery-rack", "Twin-Tray Double-Decker Desk Rack", "Slot two scrap cardboard side risers between two trays to create a two-shelf pocket desk rack for keys below and pens above.", "Home Office", "cardboard_desk_tray", { food_tray: 2 }, ["cardboard"], "medium", 22, 185, "EXACTLY 2 thin-walled matte black thermoformed plastic food trays with smooth sloped walls and embossed waffle-grid floors stacked vertically in two tiers supported by two crisp tan corrugated kraft cardboard slotted side risers holding pens on top and keys below", "two black thermoformed plastic trays mounted in two neat tiers on slotted kraft cardboard side legs holding desk stationery and keys"],
  ["tray-rubber-band-phone-dock", "Rubber-Band Anti-Slip Desk Dock", "Cut two front rim notches and stretch two rubber bands across the tray to cradle a phone upright while keeping cables tidy underneath.", "Tech Desk", "cardboard_phone_stand", { food_tray: 1 }, [], "easy", 10, 82, "EXACTLY 1 thin-walled matte black thermoformed plastic food tray with smooth sloped outer walls, rounded corners, flared lip, and embossed square waffle-grid interior floor, notched cleanly at the front rim and wrapped vertically with two neat taut teal rubber bands holding an upright smartphone tilted at an ergonomic desk angle", "one thin-walled black thermoformed plastic tray wrapped cleanly with two taut teal rubber bands across notched front tabs holding a smartphone tilted beside small desk accessories"],
];

// 5 Upcycled Cloth / Textile ideas (zero PET bottle leaks!)
const CLOTH_SPECS: RawIdeaSpec[] = [
  ["cloth-folded-pocket-pouch", "Folded Soft Eyeglass Pouch", "Cut a clean rectangle, fold in thirds, and glue both side edges into a scratch-free sleeve.", "Daily Utility", "cloth_upcycle", { cloth: 1 }, [], "easy", 14, 120, "a flat crisp folded textile sleeve pouch with neat straight bonded side edges", "a minimal Scandinavian folded cotton sleeve pouch resting flat on an off-white table"],
  ["cloth-no-sew-tote-bag", "Knotted Fringe Market Tote", "Trim sleeves and hem fringe cuts into sturdy tied bottom knots for a zero-sew grocery bag.", "Daily Utility", "cloth_upcycle", { cloth: 1 }, [], "easy", 18, 220, "a clean folded woven canvas tote bag formed from cut fabric handles and knotted base tabs", "a minimalist woven textile tote bag crafted with crisp knotted bottom fringe hanging on a pale wall peg"],
  ["cloth-pocket-wall-caddy", "Folded Wall Pocket Strip", "Fold stiff fabric into stepped pockets stitched or bonded cleanly onto a narrow hanging panel.", "Wall Storage", "cloth_upcycle", { cloth: 1 }, ["cardboard"], "medium", 24, 150, "a vertical woven textile wall organizer with two crisp folded pockets holding scissors and notebooks", "a minimal Scandinavian sage-linen hanging pocket strip mounted neatly on an off-white plaster wall"],
  ["cloth-scrunchie-cord-keeper", "Elastic Fabric Cable Wraps", "Rolled fabric sleeves fitted with snap/knot tabs keeping laptop chargers bundled neatly.", "Tech Desk", "cloth_upcycle", { cloth: 1 }, [], "easy", 12, 65, "two neat rolled woven fabric cable tie straps wrapped snugly around braided USB cords", "clean upcycled cotton cord keepers wrapping neutral charging cables neatly on a light desk"],
  ["cloth-pot-cozy-sleeve", "Tailored Textile Planter Wrap", "Pleated folded cloth cuff dressing ordinary containers with soft Scandinavian texture.", "Decor", "cloth_upcycle", { cloth: 1 }, [], "easy", 15, 95, "a folded cuff textile planter cover with neat crisp pleats", "a tactile minimalist folded linen-and-denim storage basket cuff on a pale oak shelf"],
];

export const IDEA_CATALOG: CatalogIdeaEntry[] = [
  ...CARDBOARD_SPECS.map((s) => buildEntry("cardboard", true, s)),
  ...PET_SPECS.map((s) => buildEntry("pet_bottle", false, s)),
  ...CAP_SPECS.map((s) => buildEntry("plastic_cap", false, s)),
  ...STRAW_SPECS.map((s) => buildEntry("straw", false, s)),
  ...TIN_SPECS.map((s) => buildEntry("tin_can", false, s)),
  ...JAR_SPECS.map((s) => buildEntry("glass_jar", false, s)),
  ...TRAY_SPECS.map((s) => buildEntry("food_tray", false, s)),
  ...CLOTH_SPECS.map((s) => buildEntry("cloth", true, s)),
  ...HYBRID_SPECS.map((s) =>
    buildEntry(
      "hybrid",
      !s[5].pet_bottle && !s[5].tin_can && !s[5].glass_jar && !s[5].food_tray,
      s
    )
  ),
];

export const IDEA_CATALOG_BY_SLUG = new Map<string, CatalogIdeaEntry>(
  IDEA_CATALOG.map((entry) => [entry.slug, entry])
);

export function getCatalogEntryBySlug(slug?: string): CatalogIdeaEntry | undefined {
  if (!slug) return undefined;
  return IDEA_CATALOG_BY_SLUG.get(slug.trim().toLowerCase());
}

const MATERIAL_HUMAN_NAMES: Record<CatalogMaterialKey, string> = {
  cardboard: "Cardboard",
  pet_bottle: "PET Bottle",
  plastic_cap: "Cap",
  straw: "Straw",
  paper: "Paper",
  tin_can: "Tin Can",
  glass_jar: "Glass Jar",
  food_tray: "Food Tray",
  cloth: "Cloth",
};

export function isNarrowNeckGlassBottle(items: DetectedWasteItem[] = []): boolean {
  return items.some((item) => {
    if (item.visual_profile === "narrow_neck_glass_bottle") return true;
    const blob = `${item.exactName ?? ""} ${item.label} ${item.material} ${item.geometry_features ?? ""}`.toLowerCase();
    return (
      /\b(glass|soda[\s-]*lime|زجاج|زجاجية)\b/.test(blob) &&
      /\b(bottle|narrow[\s-]*neck|square|rectangular|oil|vinegar|syrup|wine|slender|زجاجة)\b/.test(
        blob
      ) &&
      !/\b(wide[\s-]*mouth|mason\s*jar|برطمان)\b/.test(blob)
    );
  });
}

const WIDE_MOUTH_ONLY_JAR_SLUGS = new Set<string>([
  "jar-pantry-storage-set",
  "jar-bathroom-caddy",
  "jar-terrarium-ecosystem",
  "jar-cotton-swab-holder",
  "jar-salad-lunch-pod",
  "jar-sewing-kit-lid",
  "jar-button-jar-display",
  "jar-spice-rack-magnetic",
  "jar-brush-rinse-jar",
]);

export function classifyDetectedMaterialKey(item: DetectedWasteItem): CatalogMaterialKey | null {
  const blob = `${item.visual_profile ?? ""} ${item.exactName ?? ""} ${item.label} ${item.material}`.toLowerCase();
  if (
    /calibration|reference\s*card|white\s*card|scale\s*card|8\.5\s*[×x]\s*5\.4|business\s*card|\bcoin\b|pound\s*coin|credit\s*card|بطاقة|عملة|مرجع/i.test(
      blob
    )
  ) {
    return null;
  }
  // Explicitly reject shoes / Crocs / EVA foam / unknown items from matching PET bottle, cardboard, or tray catalogs!
  if (
    item.visual_profile === "footwear_foam" ||
    item.visual_profile === "other_item" ||
    /\b(shoe|shoes|clog|clogs|crocs|croc|sandal|sandals|slipper|slippers|flip[\s-]*flop|sneaker|boot|footwear|eva\s*foam|mug|ceramic|porcelain|keyboard|chair|tire|wood|branch|حذاء|شبشب|كروكس|صندل)\b/.test(
      blob
    )
  ) {
    return null;
  }
  // Check Food Tray & Cloth BEFORE generic bottle/plastic/cardboard keywords
  if (/food_tray|food\s*tray|takeout\s*tray|meal\s*prep|clamshell|\btub\b|\btray\b|طبق|صينية/.test(blob)) {
    return "food_tray";
  }
  if (/cloth|fabric|textile|denim|t-shirt|shirt|cotton|linen|rag|قماش/.test(blob)) {
    return "cloth";
  }
  if (/straw|شفاط/.test(blob)) return "straw";
  if (/plastic_cap|\bcap\b|\blid\b|غطاء/.test(blob)) return "plastic_cap";
  if (/tin_can|tin\s*can|metal\s*can|aluminum\s*can|علبة\s*معدن/.test(blob)) return "tin_can";
  if (/narrow_neck_glass_bottle|glass\s*jar|wide_jar|\bjar\b|glass\s*bottle|برطمان|زجاج/.test(blob)) return "glass_jar";
  if (/ribbed_pet_bottle|smooth_bottle|pet_bottle|cut_ring|\bbottle\b|water\s*bottle|soda\s*bottle|زجاجة/.test(blob)) {
    return "pet_bottle";
  }
  if (/cardboard|kraft|carton|corrugated|open_folded_box|closed_box|\bbox\b|كرتون|صندوق/.test(blob)) {
    return "cardboard";
  }
  if (/paper|sheet|newspaper|flat_sheet|ورق/.test(blob)) return "paper";
  return null;
}

export function normalizeMaterialCounts(
  items: DetectedWasteItem[]
): Partial<Record<CatalogMaterialKey, number>> {
  const counts: Partial<Record<CatalogMaterialKey, number>> = {};
  for (const item of items) {
    const key = classifyDetectedMaterialKey(item);
    if (!key) continue;
    const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
    counts[key] = (counts[key] ?? 0) + qty;
  }
  return counts;
}

/**
 * Builds a STRICTLY USED-ONLY material description for a specific concept
 * so leftover bottles, boxes, crumpled paper, or loose caps NEVER leak into image prompts.
 */
export function buildUsedOnlyMaterialSpec(
  usedMaterials: Partial<Record<CatalogMaterialKey, number>>,
  itemsDetected: DetectedWasteItem[]
): string {
  const usedKeys = (Object.keys(usedMaterials) as CatalogMaterialKey[]).filter(
    (k) => (usedMaterials[k] ?? 0) > 0
  );
  if (usedKeys.length === 0) return "";

  const parts: string[] = [];
  for (const key of usedKeys) {
    const qty = usedMaterials[key] ?? 1;
    const sample = itemsDetected.find(
      (item) => classifyDetectedMaterialKey(item) === key
    );
    if (sample) {
      const capHint = sample.cap_color ? ` with ${sample.cap_color} screw cap` : "";
      const accentHint =
        !capHint && sample.accent_color ? ` (${sample.accent_color})` : "";
      const dimHint = sample.dimensions_cm ? ` [${sample.dimensions_cm}]` : "";
      if (key === "food_tray") {
        const trayDesc =
          sample.geometry_features ||
          "thin-walled (~1.2 mm) black thermoformed plastic tray with SMOOTH flat sloped side walls (NO vertical flutes or ribs), rounded corners, flared outward top lip/rim, and embossed square waffle-grid interior floor";
        parts.push(`EXACTLY ${qty}× ${sample.label}${accentHint}: ${trayDesc}${dimHint}`);
      } else if (key === "glass_jar" && sample.visual_profile === "narrow_neck_glass_bottle") {
        const bottleDesc =
          sample.geometry_features ||
          "narrow-neck square/rectangular glass bottle with slim threaded neck (STRICTLY NOT a wide-mouth mason jar!)";
        parts.push(`EXACTLY ${qty}× ${sample.label}${accentHint}: ${bottleDesc}${dimHint}`);
      } else {
        const geomHint = sample.geometry_features
          ? ` — ${sample.geometry_features}`
          : "";
        parts.push(
          `EXACTLY ${qty}× ${sample.label}${capHint}${accentHint}${geomHint}${dimHint}`
        );
      }
    } else {
      parts.push(`EXACTLY ${qty}× ${MATERIAL_HUMAN_NAMES[key]}`);
    }
  }
  return parts.join(", ");
}

function formatMaterialSummary(
  counts: Partial<Record<CatalogMaterialKey, number>>
): string {
  const entries = (Object.entries(counts) as Array<[CatalogMaterialKey, number]>).filter(
    ([, qty]) => qty > 0
  );
  if (entries.length === 0) return "";
  return entries
    .map(([key, qty]) => `${qty}× ${MATERIAL_HUMAN_NAMES[key]}`)
    .join(", ");
}

export function evaluateCatalogCompatibility(
  entry: CatalogIdeaEntry,
  detectedCounts: Partial<Record<CatalogMaterialKey, number>>,
  options: {
    goal?: string;
    customTags?: string[];
    excludeSet?: Set<string>;
    relaxed?: boolean;
    detectedItems?: DetectedWasteItem[];
  } = {}
): ScoredCatalogCandidate | null {
  const keysPresent = (Object.keys(detectedCounts) as CatalogMaterialKey[]).filter(
    (k) => (detectedCounts[k] ?? 0) > 0
  );
  if (keysPresent.length === 0) return null;

  const isDryPaperOnly = keysPresent.every((k) => k === "cardboard" || k === "paper");
  const liquidPlanterRegex =
    /\b(water|liquid|hydro|planter|soil|basin|reservoir|terrarium|herb|vase|irrigator|sprinkler|rinse)\b/i;

  const activeTags = normalizeFocusTags(options.customTags ?? []);
  const tagMatchScore =
    activeTags.length > 0
      ? scoreIdeaAgainstFocusTags(
          {
            slug: entry.slug,
            title: entry.title,
            description: entry.shortDescription,
            category: entry.category,
            archetype: entry.archetype,
          },
          activeTags
        )
      : 0;

  // Hard Disqualifier 0: Reject lazy/trivial concepts (e.g., Twin-Bottle Cardboard Desk Station / uncut bottles in boxes)
  if (
    isLazyOrTrivialIdea({
      slug: entry.slug,
      title: entry.title,
      description: entry.shortDescription,
    })
  ) {
    return null;
  }

  // Hard Disqualifier 0.5: Physical Conservation Gate (1x PET bottle has ONLY 1 neck, 1 shoulder, 1 base!)
  const petNeed = entry.minMaterials.pet_bottle ?? 0;
  if (
    petNeed === 1 &&
    /\b(two|dual|twin|2)\s+(?:trimmed\s+)?(?:bottle\s+)?(?:necks?|collars?|caps?|rims?|bases?|halves\s+fused|spools?)\b/i.test(
      `${entry.title} ${entry.shortDescription}`
    )
  ) {
    return null;
  }

  // Hard Disqualifier 1: No water/soil/planter ideas when only cardboard/paper detected
  if (isDryPaperOnly && (!entry.forbidsLiquids || liquidPlanterRegex.test(`${entry.title} ${entry.shortDescription}`))) {
    return null;
  }

  // Hard Disqualifier 1.2: Narrow-neck square/rectangular glass bottles MUST NEVER morph into wide-mouth mason jars!
  const narrowGlassBottle = isNarrowNeckGlassBottle(options.detectedItems ?? []);
  if (
    narrowGlassBottle &&
    (WIDE_MOUTH_ONLY_JAR_SLUGS.has(entry.slug) ||
      /\b(wide[\s-]*mouth|mason\s*jar|canning\s*jar|pantry\s*dry\s*jars?|apothecary|bathroom\s*jar)\b/i.test(
        `${entry.title} ${entry.shortDescription}`
      ))
  ) {
    return null;
  }

  // Hard Disqualifier 1.5: Coin-calibrated Physical Size Gate (e.g. never fit >14.5cm sunglasses inside a compact tray!)
  if (
    options.detectedItems &&
    options.detectedItems.length > 0 &&
    !isPhysicallyFeasibleForItems(
      `${entry.slug} ${entry.title} ${entry.shortDescription}`,
      options.detectedItems
    )
  ) {
    return null;
  }

  // Hard Disqualifier 2 (STRICT MATERIAL-TYPE SUBSET GATE + OPTIONAL EXTRA IDENTICAL UNIT)
  // NEVER suggest a different container type (e.g. PET Bottle when only Food Tray uploaded),
  // but DO allow +1 extra identical unit (e.g. 2x Food Tray when user has 1x) clearly tagged!
  const usedMaterials: Partial<Record<CatalogMaterialKey, number>> = {};
  const extraUnitsNeeded: Partial<Record<CatalogMaterialKey, number>> = {};
  let totalMinUsed = 0;
  for (const [matKey, minQty] of Object.entries(entry.minMaterials) as Array<
    [CatalogMaterialKey, number]
  >) {
    const have = detectedCounts[matKey] ?? 0;
    if (have === 0) return null;
    if (have < minQty) {
      const gap = minQty - have;
      const maxAllowedGap =
        Object.keys(entry.minMaterials).length === 1 ? 1 : 0;
      if (gap > maxAllowedGap) return null;
      usedMaterials[matKey] = have;
      extraUnitsNeeded[matKey] = gap;
      totalMinUsed += have;
    } else {
      usedMaterials[matKey] = minQty;
      totalMinUsed += minQty;
    }
  }

  // Secondary Cross-Material Leak Guard
  if ((detectedCounts.pet_bottle ?? 0) === 0 && /\b(pet\s*bottle|bottle)\b/i.test(`${entry.slug} ${entry.title}`)) {
    return null;
  }

  // Allow optional materials present in photo to participate cleanly in the combo
  let optionalMatched = 0;
  for (const optKey of entry.optionalMaterials) {
    const have = detectedCounts[optKey] ?? 0;
    const alreadyUsed = usedMaterials[optKey] ?? 0;
    if (have > alreadyUsed) {
      usedMaterials[optKey] = alreadyUsed + 1;
      optionalMatched += 1;
    }
  }

  const leftoverMaterials: Partial<Record<CatalogMaterialKey, number>> = {};
  for (const matKey of keysPresent) {
    const rem = (detectedCounts[matKey] ?? 0) - (usedMaterials[matKey] ?? 0);
    if (rem > 0) leftoverMaterials[matKey] = rem;
  }

  const totalDetectedQty = keysPresent.reduce(
    (sum, k) => sum + (detectedCounts[k] ?? 0),
    0
  );
  const totalUsedQty = (Object.values(usedMaterials) as number[]).reduce(
    (sum, q) => sum + (q || 0),
    0
  );
  const utilizationRatio = totalDetectedQty > 0 ? totalUsedQty / totalDetectedQty : 1;

  // Hard Disqualifier 3: When 5+ total items are uploaded, ban low-yield trivial ideas (<100g or <40% utilization)
  const isTinySingleGroupIdea =
    (entry.group === "plastic_cap" || entry.group === "straw") && totalMinUsed <= 3;
  if (totalDetectedQty >= 5 && !options.relaxed) {
    if (isTinySingleGroupIdea) return null;
    if (entry.wasteDivertedG < 100 && Object.keys(entry.minMaterials).length <= 1) {
      return null;
    }
    if (utilizationRatio < 0.4 && entry.wasteDivertedG < 100) {
      return null;
    }
  }

  // Score: heavily reward high-yield, multi-material, functionally rich concepts
  let score = 20;
  score += totalMinUsed * 16;
  score += totalUsedQty * 8;
  score += Object.keys(entry.minMaterials).length * 32;
  score += optionalMatched * 12;
  score += Math.min(40, Math.round(entry.wasteDivertedG / 10));
  if (entry.group === "hybrid") score += 38;

  // Priority boost for verified designs with approved local `.webp` assets (0ms, $0 API cost!)
  if (hasSketchAsset(entry.slug) && hasRealisticAsset(entry.slug)) {
    score += 28;
  } else if (hasSketchAsset(entry.slug)) {
    score += 14;
  }

  // Strong utilization threshold bonus/penalty when user uploads larger hauls (5+ items)
  if (totalDetectedQty >= 5) {
    if (utilizationRatio >= 0.5) {
      score += 70;
    } else if (utilizationRatio >= 0.4) {
      score += 45;
    } else {
      score -= 100;
    }
    if (totalUsedQty <= 2 || entry.wasteDivertedG < 100) {
      score -= 110;
    }
  }

  // Reward matching detected multi-quantity (e.g., if user has 3 bottles, prefer 2x/3x builds)
  if ((detectedCounts.pet_bottle ?? 0) >= 2 && (entry.minMaterials.pet_bottle ?? 0) >= 2) {
    score += 24;
  }
  if ((detectedCounts.cardboard ?? 0) >= 2 && (entry.minMaterials.cardboard ?? 0) >= 2) {
    score += 20;
  }
  if ((detectedCounts.plastic_cap ?? 0) >= 4 && (entry.minMaterials.plastic_cap ?? 0) >= 4) {
    score += 24;
  }

  // Light goal alignment bonus
  const goal = (options.goal || "").toLowerCase();
  const textBlob = `${entry.category} ${entry.title} ${entry.shortDescription}`.toLowerCase();
  if (goal.includes("organizer") && /organ|desk|tray|rack|divider|caddy|storage/.test(textBlob)) {
    score += 14;
  } else if (goal.includes("decor") && /decor|frame|mosaic|lamp|lantern|spinner|mobile/.test(textBlob)) {
    score += 14;
  } else if (goal.includes("quick") && entry.maxComplexity === "easy") {
    score += 14;
  }

  // Custom Focus Tag semantic steering boost (dominates unrelated categories when user specifies a goal!)
  if (tagMatchScore > 0) {
    score += 160 + tagMatchScore * 2.2;
  } else if (activeTags.length > 0) {
    score -= 90;
  }

  // Small freshness jitter so repeated scans feel fresh without overriding high-impact builds
  score += Math.random() * 10;

  // Heavy penalty for previously excluded titles/slugs (only used as fallback if pool exhausted)
  if (
    options.excludeSet &&
    (options.excludeSet.has(entry.slug.toLowerCase()) ||
      options.excludeSet.has(entry.title.toLowerCase()))
  ) {
    score -= 260;
  }

  // Detect clear plain-English extra items required beyond the uploaded photo
  const extraPartsEn: string[] = [];
  const extraPartsAr: string[] = [];
  for (const [k, gap] of Object.entries(extraUnitsNeeded) as Array<
    [CatalogMaterialKey, number]
  >) {
    if (gap > 0) {
      const enUnit =
        k === "food_tray"
          ? "identical tray"
          : k === "pet_bottle"
            ? "identical bottle"
            : k === "glass_jar"
              ? narrowGlassBottle
                ? "identical glass bottle"
                : "identical glass jar"
              : k === "cardboard"
                ? "cardboard sheet"
                : MATERIAL_HUMAN_NAMES[k].toLowerCase();
      const arUnit =
        k === "food_tray"
          ? "صينية مماثلة"
          : k === "pet_bottle"
            ? "زجاجة مماثلة"
            : k === "glass_jar"
              ? narrowGlassBottle
                ? "زجاجة زجاجية مماثلة"
                : "برطمان زجاجي مماثل"
              : k === "cardboard"
                ? "قطعة كرتون"
                : MATERIAL_HUMAN_NAMES[k];
      extraPartsEn.push(`${gap}× extra ${enUnit}`);
      extraPartsAr.push(`${gap}× ${arUnit} إضافية`);
    }
  }

  const descLower = `${entry.title} ${entry.shortDescription}`.toLowerCase();
  const previewLower = `${entry.sketchPrompt} ${entry.realisticPrompt}`.toLowerCase();
  const addExtra = (en: string, ar: string) => {
    if (!extraPartsEn.includes(en)) extraPartsEn.push(en);
    if (!extraPartsAr.includes(ar)) extraPartsAr.push(ar);
  };

  if ((detectedCounts.cardboard ?? 0) === 0 && /\b(cardboard|carrier)\b/.test(`${descLower} ${previewLower}`)) {
    if (/\bcarrier\b/.test(`${descLower} ${previewLower}`)) {
      addExtra("cardboard carrier", "حامل كرتون");
    } else if (/\bcardboard\b/.test(descLower)) {
      addExtra("scrap cardboard", "قطعة كرتون صغيرة");
    }
  }
  if ((detectedCounts.paper ?? 0) === 0 && /\b(note\s*card|index\s*card|clips?)\b/.test(descLower)) {
    addExtra("spare note card & 2 clips", "بطاقة ورقية و٢ مشبك");
  }
  if (/\brubber\s*band/.test(descLower)) {
    addExtra("2 rubber bands", "٢ رباط مطاطي");
  }
  // Honest + Needs audit for ALL visible non-input accessories in preview illustrations
  if (/\bwooden\s+lids?\b/.test(`${descLower} ${previewLower}`)) {
    addExtra("wooden lids", "أغطية خشبية");
  }
  if (/\b(wall\s+bracket|mounting\s+bracket|wooden\s+strip|wall[\s-]*mounted)\b/.test(`${descLower} ${previewLower}`) && /\b(jar|bottle|glass)\b/.test(entry.group)) {
    addExtra("wall brackets / mounting strip", "حوامل تثبيت جدارية");
  }
  if (/\b(led\s+puck|fairy\s+lights?|micro[\s-]*led|tea\s+light|copper[\s-]*wire)\b/.test(`${descLower} ${previewLower}`)) {
    addExtra("battery LED light", "إضاءة LED بالبطارية");
  }
  if (/\b(twine|jute\s+cord|jute\s+band)\b/.test(`${descLower} ${previewLower}`)) {
    addExtra("jute twine", "خيط جوت");
  }
  if (/\b(cork|wooden\s+stopper)\b/.test(`${descLower} ${previewLower}`)) {
    addExtra("cork stopper", "سدادة فلين");
  }
  if (/\b(parchment|frosted\s+film)\b/.test(`${descLower} ${previewLower}`)) {
    addExtra("frosted parchment paper", "ورق شبه شفاف");
  }
  if (/\b(pebbles|moss|potting\s+soil)\b/.test(`${descLower} ${previewLower}`) && /\b(jar|glass)\b/.test(entry.group)) {
    addExtra("pebbles & soil", "حصى وتربة زراعية");
  }
  if (
    entry.archetype === "self_watering_planter" &&
    /\b(cotton|cloth\s*strip|string)\b/.test(descLower) &&
    (detectedCounts.cloth ?? 0) === 0
  ) {
    addExtra("cotton cloth strip", "شريط قماش قطني");
  }

  const extraNeededEn =
    extraPartsEn.length > 0 ? extraPartsEn.join(" & ") : undefined;
  const extraNeededAr =
    extraPartsAr.length > 0 ? extraPartsAr.join(" و ") : undefined;
  const requiresExtra = Boolean(extraNeededEn);

  return {
    entry,
    score,
    tagMatchScore,
    usedSummary: formatMaterialSummary(usedMaterials) || "Detected items",
    leftoverSummary: formatMaterialSummary(leftoverMaterials) || "None",
    usedMaterials,
    leftoverMaterials,
    extraUnitsNeeded,
    requiresExtra,
    extraNeededEn,
    extraNeededAr,
  };
}

export function selectTopCatalogCandidates(
  items: DetectedWasteItem[],
  options: {
    goal?: string;
    customTags?: string[];
    excludeTitles?: string[];
    limit?: number;
  } = {}
): ScoredCatalogCandidate[] {
  const counts = normalizeMaterialCounts(items);
  const customTags = normalizeFocusTags(options.customTags ?? []);
  const excludeSet = new Set(
    (options.excludeTitles ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
  const limit = options.limit ?? 3;

  const scored = IDEA_CATALOG.map((entry) =>
    evaluateCatalogCompatibility(entry, counts, {
      goal: options.goal,
      customTags,
      excludeSet,
      relaxed: false,
      detectedItems: items,
    })
  )
    .filter((c): c is ScoredCatalogCandidate => c !== null)
    .sort((a, b) => b.score - a.score);

  if (scored.length < limit) {
    const relaxedScored = IDEA_CATALOG.map((entry) =>
      evaluateCatalogCompatibility(entry, counts, {
        goal: options.goal,
        customTags,
        excludeSet,
        relaxed: true,
        detectedItems: items,
      })
    )
      .filter((c): c is ScoredCatalogCandidate => c !== null)
      .sort((a, b) => b.score - a.score);
    const seen = new Set(scored.map((c) => c.entry.slug));
    for (const candidate of relaxedScored) {
      if (!seen.has(candidate.entry.slug)) {
        scored.push(candidate);
        seen.add(candidate.entry.slug);
      }
    }
  }

  const picked: ScoredCatalogCandidate[] = [];
  const usedSlugs = new Set<string>();
  const usedArchetypes = new Set<VisualArchetype>();
  const usedCategories = new Set<string>();

  const tryPick = (
    predicate: (c: ScoredCatalogCandidate) => boolean,
    requireUniqueArchetype: boolean,
    requireUniqueCategory: boolean
  ) => {
    for (const candidate of scored) {
      if (picked.length >= limit) return;
      if (!predicate(candidate)) continue;
      if (usedSlugs.has(candidate.entry.slug)) continue;
      const catKey = candidate.entry.category.toLowerCase();
      if (requireUniqueArchetype && usedArchetypes.has(candidate.entry.archetype)) continue;
      if (requireUniqueCategory && usedCategories.has(catKey)) continue;
      picked.push(candidate);
      usedSlugs.add(candidate.entry.slug);
      usedArchetypes.add(candidate.entry.archetype);
      usedCategories.add(catKey);
      if (customTags.length === 0 && limit === 3 && picked.length >= 1 && predicate === soloPredicate) {
        return;
      }
    }
  };

  const soloPredicate = (c: ScoredCatalogCandidate) => !c.requiresExtra;
  const creativeExtraPredicate = (c: ScoredCatalogCandidate) => c.requiresExtra;

  if (customTags.length > 0) {
    // STRICT INTENT GATE: When Custom Focus tags are active, return ONLY strictly matching
    // catalog entries — NEVER pad with unrelated pre-made images (e.g. Wall Shelf for Laptop Stand)!
    tryPick((c) => c.tagMatchScore > 0, true, false);
    if (picked.length < limit) tryPick((c) => c.tagMatchScore > 0, false, false);
    return picked;
  }

  if (limit === 3) {
    // Balanced 3-concept mix for Auto mode:
    // 1) Top solo-item build (✓ Uses only your item)
    // 2) Up to 2 creative multi-unit / extra-material builds
    tryPick(soloPredicate, true, true);
    if (picked.length === 0) tryPick(soloPredicate, false, false);

    tryPick(creativeExtraPredicate, true, true);
    if (picked.length < 3) tryPick(creativeExtraPredicate, false, true);
    if (picked.length < 3) tryPick(creativeExtraPredicate, false, false);
  }

  // Pass 1: maximize distinct functional categories AND unique archetypes
  tryPick(() => true, true, true);
  // Pass 2: unique archetypes if fewer than limit distinct categories exist
  tryPick(() => true, true, false);
  // Pass 3: fill remaining slots with unique slugs
  tryPick(() => true, false, false);

  return picked;
}

const CUSTOM_PURPOSE_SUMMARIES: Record<string, string> = {
  "combo-twin-bottle-desk-station":
    "Holds pens, markers, and scissors upright on your desk without tipping over, freeing up clutter in two clean open-top cups.",
  "combo-triple-bottle-wall-rack":
    "Moves stationery, brushes, and craft tools off your desk onto a tidy vertical wall board so your workspace stays clear.",
  "combo-bottle-straw-cap-bird-feeder":
    "Gives balcony or garden birds a dry, weather-shielded spot to eat seeds while keeping loose hulls off the floor.",
  "combo-bottle-straw-herb-planter":
    "Waters kitchen herbs steadily from a hidden bottom reservoir so fresh basil or mint stays green even if you forget a day.",
  "pet-self-watering-planter":
    "Keeps soil evenly moist using a cotton wick drawing water upward from the clear base, cutting daily watering effort.",
  "pet-desk-pen-cup":
    "Keeps everyday pens, highlighters, and scissors neatly grouped upright on your desk instead of rolling around.",
  "cardboard-cable-box":
    "Hides messy power strips and tangled charger bricks out of sight while guiding only the cords you need through clean side slots.",
  "cardboard-mail-pocket":
    "Collects incoming mail, bills, and keys in one slim wall spot by the door so important papers never get lost.",
  "cardboard-phone-stand":
    "Props your phone upright hands-free at a comfortable angle for video calls, study notes, or following recipes.",
  "cardboard-magazine-holder":
    "Keeps notebooks, folders, and magazines standing straight and easy to grab without sliding across your shelf.",
  "cardboard-desk-organizer":
    "Sorts pens, sticky notes, clips, and small tools into separate compartments so everything stays visible and within reach.",
  "cardboard-headphone-stand":
    "Lifts over-ear headphones off your desk surface to prevent cable bends, cushion flattening, and clutter.",
  "cardboard-bookends":
    "Stops paperbacks and textbooks from tipping over on open shelves using sturdy angled cardboard braces.",
  "tray-seed-propagation-flat":
    "Grow fresh herbs or micro-greens on a sunny windowsill for free.",
  "tray-modular-desk-catchall":
    "Keeps loose coins, paper clips, and SD cards easy to find instead of rolling across your desk.",
  "tray-paint-palette-station":
    "Stops wet brushes from staining your table while giving you one washable mixing dish.",
  "tray-cable-dock-valet":
    "Stops your phone and earbud cords from falling behind the desk whenever you unplug.",
  "tray-hinged-flap-holder":
    "Holds daily reminders right in view next to small pins and clips.",
  "tray-rim-flap-organizer":
    "Keeps keys, coins, and earbuds separated inside one tray using nothing but the tray itself.",
  "tray-pebble-sprout-bed":
    "Roots fresh succulent cuttings right on a sunny shelf without taking up counter space.",
  "tray-hinged-clamshell-box":
    "Turns two identical trays into a snap-shut travel box for chargers, adapters, and earbuds.",
  "tray-stacked-sprout-greenhouse":
    "Prevents muddy sill leaks by catching excess watering runoff neatly in the lower tray.",
  "tray-double-tier-stationery-rack":
    "Doubles usable desk space vertically so keys tuck below and everyday pens stay on top.",
  "tray-rubber-band-phone-dock":
    "Holds your phone upright without sliding around so notifications stay visible while charging.",
  "tray-drip-saucer-base":
    "Protects wooden furniture and windowsills from messy plant water rings.",
};

const CATEGORY_PURPOSE_BENEFITS: Record<string, string> = {
  gardening: "Lets you grow fresh herbs or care for plants at home for zero cost.",
  "home office": "Keeps small desk items neat so you find what you need in seconds.",
  "tech desk": "Tames loose cords and everyday gadgets so your desk stays clear.",
  "art studio": "Keeps craft supplies organized and protects your table from spills.",
  kitchen: "Turns spare containers into clean, handy kitchen storage in minutes.",
  "wall storage": "Frees up counter space by moving everyday essentials onto the wall.",
  outdoor: "Puts clean backyard or balcony materials to smart use outdoors.",
  decor: "Adds useful, clean storage while keeping plastic and cardboard out of landfills.",
};

export function getPurposeSummaryForEntry(
  entry: CatalogIdeaEntry,
  aiPurpose?: string
): string {
  const cleanedAi = aiPurpose?.trim();
  const normalizedDesc = entry.shortDescription.trim().toLowerCase();
  if (
    cleanedAi &&
    cleanedAi.length >= 24 &&
    cleanedAi.toLowerCase() !== normalizedDesc &&
    !cleanedAi.toLowerCase().includes(normalizedDesc.slice(0, 28)) &&
    !/closed\s+capped|decorative\s+only|sit(?:ting)?\s+inside\s+box|just\s+(?:wash|rinse)\s+tray/i.test(
      cleanedAi
    )
  ) {
    return cleanedAi;
  }
  if (CUSTOM_PURPOSE_SUMMARIES[entry.slug]) {
    return CUSTOM_PURPOSE_SUMMARIES[entry.slug];
  }
  return (
    CATEGORY_PURPOSE_BENEFITS[entry.category.toLowerCase()] ||
    "Gives spare household items a practical second life in just a few minutes."
  );
}
