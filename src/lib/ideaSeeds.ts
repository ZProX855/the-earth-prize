import type { VisualArchetype } from "@/types/studio";

export type MaterialTag = "bottle" | "cardboard" | "cap" | "straw" | "led_unit";
export type ForbiddenMaterialTag =
  | "cardboard_only"
  | "paper_only"
  | "water"
  | "soil"
  | "liquids"
  | "high_heat";

export interface IdeaSeed {
  id: string;
  category: string;
  title: string;
  promptHint: string;
  archetype: VisualArchetype;
  requires?: MaterialTag[];
  forbidden_materials?: ForbiddenMaterialTag[];
}

export const IDEA_SEED_CATEGORIES = [
  "Lighting & Shadow Sculptures",
  "Acoustic & Phone Amplifiers",
  "Desk & Tech Ergonomics",
  "Architectural Mini-Decor",
  "Kitchen & Pantry Organizers",
  "Kinetic & Educational Physics Toys",
  "Gardening & Micro-Hydroponics",
  "Travel & Cable Engineering",
  "Art & Geometric Reliefs",
  "Pet Enrichment",
] as const;

export const IDEA_SEEDS: IdeaSeed[] = [
  // 1. Lighting & Shadow Sculptures (10)
  {
    id: "light-01",
    category: "Lighting & Shadow Sculptures",
    title: "Mashrabiya Lattice Ambient Shade",
    promptHint: "Perforated geometric shadow lantern casting Middle Eastern lattice light patterns",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-02",
    category: "Lighting & Shadow Sculptures",
    title: "Ribbed Prism Nightlight Diffuser",
    promptHint: "Segmented ribbed cylinder diffuser softening an LED puck light into warm ripples",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-03",
    category: "Lighting & Shadow Sculptures",
    title: "Faceted Louver Desk Beacon",
    promptHint: "Slotted Venetian louver ring shade directing glare-free glow down onto a study desk",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-04",
    category: "Lighting & Shadow Sculptures",
    title: "Crescent Halo Wall Sconce",
    promptHint: "Half-cut parabolic collar reflector bouncing ambient phone or fairy light off a wall",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-05",
    category: "Lighting & Shadow Sculptures",
    title: "Botanical Silhouette Lantern",
    promptHint: "Layered translucent sleeve with crisp cut leaf apertures for warm balcony evenings",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-06",
    category: "Lighting & Shadow Sculptures",
    title: "Helical Strand Pendant Diffuser",
    promptHint: "Spiral-cut ribbon shade hanging from knotted straw/twine struts",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-07",
    category: "Lighting & Shadow Sculptures",
    title: "Refraction Prism Flashlight Tower",
    promptHint: "Stacked water-filled optical diffuser tube transforming a phone torch into a camp lamp",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-08",
    category: "Lighting & Shadow Sculptures",
    title: "Modular Hexagonal Light Baffle",
    promptHint: "Nested ring collars framing a recessed warm night beacon",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-09",
    category: "Lighting & Shadow Sculptures",
    title: "Tidal Wave Reading Diffuser",
    promptHint: "Undulating rimmed cuff diffusing bedside glare without heating the shade",
    archetype: "lamp_diffuser",
  },
  {
    id: "light-10",
    category: "Lighting & Shadow Sculptures",
    title: "Sunburst Cap Halo Projector",
    promptHint: "Translucent disc ringed with colored caps acting as a stained-glass sun catcher",
    archetype: "cap_mosaic",
  },

  // 2. Acoustic & Phone Amplifiers (10)
  {
    id: "acoust-01",
    category: "Acoustic & Phone Amplifiers",
    title: "Dual-Horn Passive Phone Speaker",
    promptHint: "Twin flared acoustic chambers flanking a slotted cardboard bridge dock",
    archetype: "desk_caddy",
  },
  {
    id: "acoust-02",
    category: "Acoustic & Phone Amplifiers",
    title: "Resonance Box Sound Cradle",
    promptHint: "Tuned sound-chamber cradle projecting bottom-firing phone audio forward",
    archetype: "cardboard_acoustic_amplifier",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "acoust-03",
    category: "Acoustic & Phone Amplifiers",
    title: "Parabolic Podcast Voice Booster",
    promptHint: "Curved acoustic scoop focusing ambient desk speech cleanly toward a phone mic",
    archetype: "desk_caddy",
  },
  {
    id: "acoust-04",
    category: "Acoustic & Phone Amplifiers",
    title: "Acoustic Gramophone Funnel Dock",
    promptHint: "Inverted bell funnel horn redirecting smartphone speakers cleanly across a room",
    archetype: "lamp_diffuser",
  },
  {
    id: "acoust-05",
    category: "Acoustic & Phone Amplifiers",
    title: "Echo-Chamber Alarm Dock",
    promptHint: "Bedside slotted acoustic amplifier lifting the phone at an ergonomic 65° wake angle",
    archetype: "desk_caddy",
  },
  {
    id: "acoust-06",
    category: "Acoustic & Phone Amplifiers",
    title: "Folded Cardboard Concert Baffle",
    promptHint: "Angled twin acoustic wings laminated for richer midrange projection",
    archetype: "cardboard_acoustic_amplifier",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "acoust-07",
    category: "Acoustic & Phone Amplifiers",
    title: "Straw Pan-Flute Tuned Acoustic Pipes",
    promptHint: "Stepped straw resonator array clipped inside a rigid frame for acoustic experimentation",
    archetype: "desk_caddy",
  },
  {
    id: "acoust-08",
    category: "Acoustic & Phone Amplifiers",
    title: "Damped Earbud Studio Stand",
    promptHint: "Weighted neck-collar stand with recessed acoustic cup for wired/wireless buds",
    archetype: "cable_spool",
  },
  {
    id: "acoust-09",
    category: "Acoustic & Phone Amplifiers",
    title: "Isolation Desk Mic Pop & Stand",
    promptHint: "Elevated stabilizer base with tensioned screen frame for clear study calls",
    archetype: "desk_caddy",
  },
  {
    id: "acoust-10",
    category: "Acoustic & Phone Amplifiers",
    title: "Stereo Twin-Cup Kitchen Radio Dock",
    promptHint: "Splash-shielded dual chamber holding a phone safely above kitchen counters",
    archetype: "desk_caddy",
  },

  // 3. Desk & Tech Ergonomics (10)
  {
    id: "desk-01",
    category: "Desk & Tech Ergonomics",
    title: "15-Degree Laptop Cooling Riser",
    promptHint: "Triangulated ribbed strut wedge raising a laptop for airflow and wrist alignment",
    archetype: "drawer_divider",
  },
  {
    id: "desk-02",
    category: "Desk & Tech Ergonomics",
    title: "Tiered Brush & Stylus Tower",
    promptHint: "Stepped multi-height cups locked inside a rigid kraft tray for drawing tools",
    archetype: "desk_caddy",
  },
  {
    id: "desk-03",
    category: "Desk & Tech Ergonomics",
    title: "Under-Monitor Memo & SD Card Dock",
    promptHint: "Low-profile partitioned tray with cap-sized SD/USB wells and sticky-note bay",
    archetype: "drawer_divider",
  },
  {
    id: "desk-04",
    category: "Desk & Tech Ergonomics",
    title: "Weighted Wrist-Rest & Pen Bar",
    promptHint: "Curved cushioned barrel section with concealed clip compartment beneath",
    archetype: "cable_spool",
  },
  {
    id: "desk-05",
    category: "Desk & Tech Ergonomics",
    title: "Vertical Tablet Drafting Easel",
    promptHint: "Interlocking notched easel with reinforced spine support for sketching angles",
    archetype: "drawer_divider",
  },
  {
    id: "desk-06",
    category: "Desk & Tech Ergonomics",
    title: "Rotary Clip & Thumbtack Carousel",
    promptHint: "Capped central hub surrounded by low-rimmed radial trays for tiny desk hardware",
    archetype: "cap_mosaic",
  },
  {
    id: "desk-07",
    category: "Desk & Tech Ergonomics",
    title: "Cable-Drop Anchor Weighted Hub",
    promptHint: "Pebble-weighted base with notched cap slots gripping USB-C cords at desk edge",
    archetype: "cable_spool",
  },
  {
    id: "desk-08",
    category: "Desk & Tech Ergonomics",
    title: "Architectural Index Card Indexer",
    promptHint: "Slotted stepped organizer indexing flashcards, receipts, and business cards",
    archetype: "drawer_divider",
  },
  {
    id: "desk-09",
    category: "Desk & Tech Ergonomics",
    title: "Webcam Ring-Stand & Note Clip",
    promptHint: "Telescoping straw-reinforced column with weighted base for overhead document scans",
    archetype: "desk_caddy",
  },
  {
    id: "desk-10",
    category: "Desk & Tech Ergonomics",
    title: "Precision Watercolor Brush Rest",
    promptHint: "Scalloped cap-bridge water cup with grooved drying rack for fine paintbrushes",
    archetype: "desk_caddy",
  },

  // 4. Architectural Mini-Decor (10)
  {
    id: "decor-01",
    category: "Architectural Mini-Decor",
    title: "Fluted Brutalist Dried-Stem Bud Vase",
    promptHint: "Ribbed matte-wrapped silhouette framing dried reeds or pampas stems",
    archetype: "desk_caddy",
  },
  {
    id: "decor-02",
    category: "Architectural Mini-Decor",
    title: "Cycladic Arched Shelf Bookend",
    promptHint: "Twin weighted arched pillars framing paperbacks cleanly on a floating shelf",
    archetype: "drawer_divider",
  },
  {
    id: "decor-03",
    category: "Architectural Mini-Decor",
    title: "Terraced Valet Key & Watch Plinth",
    promptHint: "Two-level pedestal tray lined with twine trim for entryway keys and rings",
    archetype: "drawer_divider",
  },
  {
    id: "decor-04",
    category: "Architectural Mini-Decor",
    title: "Colonnade Incense Ash Catcher",
    promptHint: "Long narrow lined trough with weighted cap cradle (for non-flame cone/cold stick holder or dried incense pot)",
    archetype: "drawer_divider",
  },
  {
    id: "decor-05",
    category: "Architectural Mini-Decor",
    title: "Minimalist Jewelry Tree Arches",
    promptHint: "Weighted cup base supporting clean straw branches for rings and necklaces",
    archetype: "desk_caddy",
  },
  {
    id: "decor-06",
    category: "Architectural Mini-Decor",
    title: "Sandstone-Look Faux Terracotta Vessel",
    promptHint: "Matte paper-wrapped ribbed vessel painted/textured for dried botanicals",
    archetype: "self_watering_planter",
  },
  {
    id: "decor-07",
    category: "Architectural Mini-Decor",
    title: "Nordic Monolith Eyeglass Valet",
    promptHint: "Slotted cushioned notch stand cradling spectacles beside a bed",
    archetype: "desk_caddy",
  },
  {
    id: "decor-08",
    category: "Architectural Mini-Decor",
    title: "Layered Arch Shadowbox Frame",
    promptHint: "Deep-set corrugated cardboard frame creating 3D gallery depth for dried leaves",
    archetype: "cap_mosaic",
  },
  {
    id: "decor-09",
    category: "Architectural Mini-Decor",
    title: "Stacked Pebble Totem Candle Sleeves",
    promptHint: "Battery-LED tea light pedestal sleeves wrapped in woven kraft ribbons",
    archetype: "lamp_diffuser",
  },
  {
    id: "decor-10",
    category: "Architectural Mini-Decor",
    title: "Folded Kraft Wall Mail & Key Pocket",
    promptHint: "Flat scored & folded corrugated envelope pocket with key slot tab mounted on a wall",
    archetype: "cardboard_mail_pocket",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },

  // 5. Kitchen & Pantry Organizers (10)
  {
    id: "kitch-01",
    category: "Kitchen & Pantry Organizers",
    title: "Sealed Bag Pour-Spout Dispenser",
    promptHint: "Threaded bottle neck & cap collar converting dry goods pouches into sealable pour spouts",
    archetype: "cable_spool",
  },
  {
    id: "kitch-02",
    category: "Kitchen & Pantry Organizers",
    title: "Under-Sink Sponge & Brush Caddy",
    promptHint: "Drainage-perforated base with removable drip tray made from nested bottle bottoms",
    archetype: "desk_caddy",
  },
  {
    id: "kitch-03",
    category: "Kitchen & Pantry Organizers",
    title: "Spice Packet Indexed Drawer Bin",
    promptHint: "Rigid cardboard tray with diagonal ribbed partitions for tea, seasoning, and sauce packets",
    archetype: "drawer_divider",
  },
  {
    id: "kitch-04",
    category: "Kitchen & Pantry Organizers",
    title: "Plastic Grocery Bag Pull Dispenser",
    promptHint: "Mounted side-access cylinder cleanly dispensing folded reusable totes",
    archetype: "vertical_planter",
  },
  {
    id: "kitch-05",
    category: "Kitchen & Pantry Organizers",
    title: "Ergonomic Dry-Grain Scoop & Funnel",
    promptHint: "Angled diagonal shovel cut from rigid upper body with cap grip for pet kibble or rice",
    archetype: "bird_feeder",
  },
  {
    id: "kitch-06",
    category: "Kitchen & Pantry Organizers",
    title: "Cutlery & Wooden Spoon Drying Tower",
    promptHint: "Perforated elevated insert draining utensil moisture cleanly into an outer collar",
    archetype: "desk_caddy",
  },
  {
    id: "kitch-07",
    category: "Kitchen & Pantry Organizers",
    title: "Refrigerator Door Condiment Divider",
    promptHint: "Slim partitioned clip-tray keeping narrow sauce tubes upright in fridge shelves",
    archetype: "drawer_divider",
  },
  {
    id: "kitch-08",
    category: "Kitchen & Pantry Organizers",
    title: "Geometric Hot-Dish Coaster Hex-Tile",
    promptHint: "Flush-bonded heat-insulating kraft tile inlaid with leveled plastic cap pattern (warm/dry bowls)",
    archetype: "cap_mosaic",
  },
  {
    id: "kitch-09",
    category: "Kitchen & Pantry Organizers",
    title: "Coffee Pod / Tea Bag Cascade Tower",
    promptHint: "Front-slotted gravity feed column dispensing tea sachets or capsules from the base",
    archetype: "bird_feeder",
  },
  {
    id: "kitch-10",
    category: "Kitchen & Pantry Organizers",
    title: "Apron & Dish-Towel Collar Hooks",
    promptHint: "Mounted bar using rigid rings as clean snag-free loops for kitchen towels",
    archetype: "cable_spool",
  },

  // 6. Kinetic & Educational Physics Toys (10)
  {
    id: "phys-01",
    category: "Kinetic & Educational Physics Toys",
    title: "Twin-Bottle Laminar Vortex Tube",
    promptHint: "Dual caps drilled & bonded back-to-back demonstrating centripetal water vortex spin",
    archetype: "cable_spool",
  },
  {
    id: "phys-02",
    category: "Kinetic & Educational Physics Toys",
    title: "Archimedes Straw-Piston Air Rocket",
    promptHint: "Sealed bottle compression chamber launching lightweight paper/straw darts safely",
    archetype: "desk_caddy",
  },
  {
    id: "phys-03",
    category: "Kinetic & Educational Physics Toys",
    title: "Gravity Marble Spiral Track",
    promptHint: "Helical ramp chute spiraling marbles around a central structural column into a tray",
    archetype: "vertical_planter",
  },
  {
    id: "phys-04",
    category: "Kinetic & Educational Physics Toys",
    title: "Dry-Sand Precision Hourglass Timer",
    promptHint: "Joined twin chambers calibrated with a 0.4cm cap aperture for 2-minute desk timing",
    archetype: "cable_spool",
  },
  {
    id: "phys-05",
    category: "Kinetic & Educational Physics Toys",
    title: "Centrifugal Straw Water Sprinkler",
    promptHint: "Suspended bottle rotor with opposite angled bent straws demonstrating Newton's 3rd law",
    archetype: "garden_spinner",
  },
  {
    id: "phys-06",
    category: "Kinetic & Educational Physics Toys",
    title: "Siphon Pascal Equilibrium Fountain",
    promptHint: "Connected multi-chamber bottle & straw siphon demonstrating hydrostatic pressure",
    archetype: "self_watering_planter",
  },
  {
    id: "phys-07",
    category: "Kinetic & Educational Physics Toys",
    title: "Anemometer Cup Wind-Speed Meter",
    promptHint: "4-arm straw cross-rotor mounted with halved bottle-cap scoops on a central pivot",
    archetype: "cap_mosaic",
  },
  {
    id: "phys-08",
    category: "Kinetic & Educational Physics Toys",
    title: "Calibrated Millimeter Rain Gauge",
    promptHint: "Inverted funnel collector minimizing evaporation inside a straight marked measuring cylinder",
    archetype: "self_watering_planter",
  },
  {
    id: "phys-09",
    category: "Kinetic & Educational Physics Toys",
    title: "Magnetic/Ball Balance Pendulum",
    promptHint: "Rigid framed A-stand suspending weighted caps on equal strings for collision lessons",
    archetype: "desk_caddy",
  },
  {
    id: "phys-10",
    category: "Kinetic & Educational Physics Toys",
    title: "Periscope Dual-Mirror Optical Tube",
    promptHint: "Laminated 45-degree slotted viewing column teaching reflection optics",
    archetype: "drawer_divider",
  },

  // 7. Gardening & Micro-Hydroponics (10)
  {
    id: "garden-01",
    category: "Gardening & Micro-Hydroponics",
    title: "Kratky Passive Mint Hydroponic Pod",
    promptHint: "Light-shielded lower reservoir supporting suspended herb roots above oxygenated air gap",
    archetype: "self_watering_planter",
  },
  {
    id: "garden-02",
    category: "Gardening & Micro-Hydroponics",
    title: "Sub-Irrigated Capillary Herb Twin",
    promptHint: "Dual-chamber wick planter with straw water-level sight gauge and gravel aeration layer",
    archetype: "self_watering_planter",
  },
  {
    id: "garden-03",
    category: "Gardening & Micro-Hydroponics",
    title: "Cascading Balcony Herb Wall Ladder",
    promptHint: "Two-tier suspended bottle troughs channeling overflow drip cleanly downward",
    archetype: "vertical_planter",
  },
  {
    id: "garden-04",
    category: "Gardening & Micro-Hydroponics",
    title: "Mini Cloche Seed Germination Dome",
    promptHint: "Vented clear upper bell fitted tightly over a drainage tray for basil seedlings",
    archetype: "self_watering_planter",
  },
  {
    id: "garden-05",
    category: "Gardening & Micro-Hydroponics",
    title: "Slow-Drip Vacation Spike Irrigator",
    promptHint: "Inverted reservoir with micro-pinhole cap and straw stabilizer feeding potted plants",
    archetype: "self_watering_planter",
  },
  {
    id: "garden-06",
    category: "Gardening & Micro-Hydroponics",
    title: "Window-Frame Succulent Cradle Array",
    promptHint: "Side-cut ribbed pods strung along parallel cords for bright kitchen windows",
    archetype: "vertical_planter",
  },
  {
    id: "garden-07",
    category: "Gardening & Micro-Hydroponics",
    title: "Perforated Vermicompost Aerator Core",
    promptHint: "Buried perforated oxygen cylinder channeling air and moisture into deep planter soil",
    archetype: "self_watering_planter",
  },
  {
    id: "garden-08",
    category: "Gardening & Micro-Hydroponics",
    title: "Microgreens Mesh-Collar Tray",
    promptHint: "Shallow broad tray framed with cut bottle collars for countertop sprout harvests",
    archetype: "drawer_divider",
  },
  {
    id: "garden-09",
    category: "Gardening & Micro-Hydroponics",
    title: "Fine-Rose Mist Watering Nozzle",
    promptHint: "Pin-drilled plastic cap shower head converting any bottle into a delicate seedling sprayer",
    archetype: "bird_feeder",
  },
  {
    id: "garden-10",
    category: "Gardening & Micro-Hydroponics",
    title: "Bonsai Root-Over-Pebble Dish",
    promptHint: "Low linen-wrapped basin with concealed overflow reservoir beneath decorative stones",
    archetype: "self_watering_planter",
  },

  // 8. Travel & Cable Engineering (10)
  {
    id: "travel-01",
    category: "Travel & Cable Engineering",
    title: "Pocket Rotating USB-C Cable Reel",
    promptHint: "Dual-flange spool with snap-cut notch protecting charging connectors inside backpacks",
    archetype: "cable_spool",
  },
  {
    id: "travel-02",
    category: "Travel & Cable Engineering",
    title: "Crush-Proof Toothbrush & Paste Tube",
    promptHint: "Telescoping vented travel sleeve joining two base cups cleanly over toiletries",
    archetype: "cable_spool",
  },
  {
    id: "travel-03",
    category: "Travel & Cable Engineering",
    title: "Flat-Pack AirlineTray Phone Hammock",
    promptHint: "Snap-fold pocket cradle hooking securely onto seatback trays or luggage handles",
    archetype: "drawer_divider",
  },
  {
    id: "travel-04",
    category: "Travel & Cable Engineering",
    title: "Waterproof First-Aid & Battery Capsule",
    promptHint: "Dual-threaded dual-neck vault keeping AA batteries or bandages dry in hiking packs",
    archetype: "cable_spool",
  },
  {
    id: "travel-05",
    category: "Travel & Cable Engineering",
    title: "Modular Suitcase Shoe-Sole Separator",
    promptHint: "Folded protective kraft partition shield keeping dusty soles off clean shirts",
    archetype: "drawer_divider",
  },
  {
    id: "travel-06",
    category: "Travel & Cable Engineering",
    title: "Collar-Locked Headphone Tangler Shield",
    promptHint: "Figure-eight wrap hub storing wired earphones neatly without sharp kinks",
    archetype: "cable_spool",
  },
  {
    id: "travel-07",
    category: "Travel & Cable Engineering",
    title: "Compact Travel Makeup Brush Quiver",
    promptHint: "Snap-fit cylinder keeping bristles protected inside carry-on bags",
    archetype: "desk_caddy",
  },
  {
    id: "travel-08",
    category: "Travel & Cable Engineering",
    title: "Luggage Tag Waterproof ID Capsule",
    promptHint: "Ribbed clear sleeve window locking contact card cleanly under threaded collar",
    archetype: "cable_spool",
  },
  {
    id: "travel-09",
    category: "Travel & Cable Engineering",
    title: "Collapsible Camp Cutlery Sleeve",
    promptHint: "Slotted straw-edged sheath keeping camp spoon & fork hygienic in transit",
    archetype: "drawer_divider",
  },
  {
    id: "travel-10",
    category: "Travel & Cable Engineering",
    title: "Car Cup-Holder Coin & Toll Caddy",
    promptHint: "Tiered cylinder insert holding Cairo/Alexandria highway toll coins & parking cards",
    archetype: "desk_caddy",
  },

  // 9. Art & Geometric Reliefs (10)
  {
    id: "art-01",
    category: "Art & Geometric Reliefs",
    title: "Islamic Star Bottle-Cap Wall Relief",
    promptHint: "Symmetric 8-fold radial cap mosaic framed inside a beveled cardboard border",
    archetype: "cap_mosaic",
  },
  {
    id: "art-02",
    category: "Art & Geometric Reliefs",
    title: "Op-Art Straw Bas-Relief Canvas",
    promptHint: "Stepped cut straw angles forming kinetic diagonal depth across a dark backing board",
    archetype: "cap_mosaic",
  },
  {
    id: "art-03",
    category: "Art & Geometric Reliefs",
    title: "Bauhaus Nested Ring Wall Sculpture",
    promptHint: "Sliced bottle collars arranged in balanced overlapping modernist arcs",
    archetype: "cap_mosaic",
  },
  {
    id: "art-04",
    category: "Art & Geometric Reliefs",
    title: "Stained-Glass Botanical Sun Catcher",
    promptHint: "Pressed petal collage sandwiched cleanly inside translucent flattened plastic discs",
    archetype: "cap_mosaic",
  },
  {
    id: "art-05",
    category: "Art & Geometric Reliefs",
    title: "Tactile Sensory Grid Board",
    promptHint: "Alternating smooth caps, ribbed strips, and kraft textures for Montessori play",
    archetype: "cap_mosaic",
  },
  {
    id: "art-06",
    category: "Art & Geometric Reliefs",
    title: "Geometric Bead & Earring Loom",
    promptHint: "Notched cardboard frame tensioned cleanly for weaving handmade bracelets",
    archetype: "drawer_divider",
  },
  {
    id: "art-07",
    category: "Art & Geometric Reliefs",
    title: "Relief Printmaking Stamp Matrix",
    promptHint: "Raised glued cap & corrugated texture block for stamping wrapping paper patterns",
    archetype: "cap_mosaic",
  },
  {
    id: "art-08",
    category: "Art & Geometric Reliefs",
    title: "Kinetic Hanging Wind Spinner",
    promptHint: "Counter-angled curved petals cut from bottle walls rotating gently in balcony breezes",
    archetype: "garden_spinner",
  },
  {
    id: "art-09",
    category: "Art & Geometric Reliefs",
    title: "Mediterranean Pixel Trivet Board",
    promptHint: "Azure & white cap grid flush-mounted on rigid backing for entryway display",
    archetype: "cap_mosaic",
  },
  {
    id: "art-10",
    category: "Art & Geometric Reliefs",
    title: "Folded Accordion Art Portfolio",
    promptHint: "Gusseted cardboard sleeve storing A4 sketches flat with ribbon tie closure",
    archetype: "drawer_divider",
  },

  // 10. Pet Enrichment (10)
  {
    id: "pet-01",
    category: "Pet Enrichment",
    title: "Spinning Bottle Treat-Puzzle Carousel",
    promptHint: "Pivoting bottle suspended on a straw axle between box uprights for dog/cat foraging",
    archetype: "bird_feeder",
  },
  {
    id: "pet-02",
    category: "Pet Enrichment",
    title: "Balcony Gravity Sparrow Seed Station",
    promptHint: "Weather-shielded seed reservoir with double straw perches & catchment tray",
    archetype: "bird_feeder",
  },
  {
    id: "pet-03",
    category: "Pet Enrichment",
    title: "Cat Kibble Snuffle & Paw Maze",
    promptHint: "Box tray anchored with varied low bottle cups & cap domes slowing fast eaters",
    archetype: "drawer_divider",
  },
  {
    id: "pet-04",
    category: "Pet Enrichment",
    title: "Hummingbird & Sunbird Nectar Station",
    promptHint: "Suspended clear feeder with colorful cap flower-ports & anti-drip straw tubes",
    archetype: "bird_feeder",
  },
  {
    id: "pet-05",
    category: "Pet Enrichment",
    title: "Catnip & Crinkle Rattle Drum",
    promptHint: "Tape-sealed heavy cylinder filled with rattling loose plastic caps for swatting play",
    archetype: "cable_spool",
  },
  {
    id: "pet-06",
    category: "Pet Enrichment",
    title: "Rabbit & Rodent Hay Rack Tower",
    promptHint: "Wide front-slotted cylinder clipped vertically to hold fresh hay tidy & off floor",
    archetype: "vertical_planter",
  },
  {
    id: "pet-07",
    category: "Pet Enrichment",
    title: "Stray Pet Courtyard Water Station",
    promptHint: "Stable wide tray weighted and continuously topped by an inverted gravity water bottle",
    archetype: "bird_feeder",
  },
  {
    id: "pet-08",
    category: "Pet Enrichment",
    title: "Parakeet Swing & Treat Perch",
    promptHint: "Balanced ring swing inlaid with textured twine wrap & twin seed-cup caps",
    archetype: "bird_feeder",
  },
  {
    id: "pet-09",
    category: "Pet Enrichment",
    title: "Wall-Mounted Cat Whisker Grooming Arch",
    promptHint: "Cushioned felt/twine-wrapped bottle collar arc mounted at cheek height",
    archetype: "vertical_planter",
  },
  {
    id: "pet-10",
    category: "Pet Enrichment",
    title: "Interactive Treat Dispenser Tumbler",
    promptHint: "Weighted base wobbler bottle with 1.5cm smoothed exit holes releasing kibble on roll",
    archetype: "desk_caddy",
  },
];

export const CARDBOARD_ONLY_SEEDS: IdeaSeed[] = [
  {
    id: "cb-01",
    category: "Desk & Tech Ergonomics",
    title: "Folded Multi-Slot Desk & Drawer Organizer",
    promptHint: "Interlocking notched kraft tray partitioning pens, notes, and tiny stationery cleanly",
    archetype: "cardboard_desk_tray",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-02",
    category: "Desk & Tech Ergonomics",
    title: "Slotted A-Frame Phone & Tablet Stand",
    promptHint: "Cross-slotted flat corrugated A-frame cradle holding a phone at a clean 65° viewing angle",
    archetype: "cardboard_phone_stand",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-03",
    category: "Architectural Mini-Decor",
    title: "Angled Side-Cut Magazine & File Holder",
    promptHint: "Sloped spine corrugated rack organizing A4 notebooks, folders, and thin books upright",
    archetype: "cardboard_magazine_holder",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-04",
    category: "Architectural Mini-Decor",
    title: "Flat Folded Wall Mail Pocket",
    promptHint: "Scored origami-style corrugated envelope sleeve with key slot tab (flat folded — zero cylinders)",
    archetype: "cardboard_mail_pocket",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-05",
    category: "Travel & Cable Engineering",
    title: "Lidded Cable & Charger Management Box",
    promptHint: "Reinforced kraft box featuring slotted U-shaped side cord pass-through notches and hinged lid",
    archetype: "cardboard_cable_box",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-06",
    category: "Kitchen & Pantry Organizers",
    title: "Notebook & Pen Valet Desk Tray",
    promptHint: "Low-rimmed double-walled corrugated tray with a dedicated pen groove and pad bay",
    archetype: "cardboard_desk_tray",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-07",
    category: "Art & Geometric Reliefs",
    title: "Layered Recessed Shadow-Box Frame",
    promptHint: "Multi-layer corrugated mat frame creating architectural gallery depth for dry art prints",
    archetype: "cardboard_mail_pocket",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-08",
    category: "Kitchen & Pantry Organizers",
    title: "Geometric Kraft Dry-Bowl Coaster Trivet",
    promptHint: "Laminated hexagonal double-corrugated coaster tile edged with clean matte kraft strips",
    archetype: "cardboard_desk_tray",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-09",
    category: "Kinetic & Educational Physics Toys",
    title: "Folded Slotted Locking Coin Bank",
    promptHint: "Tab-locked cubic kraft vault with a precision 3.5 cm top coin slot and hinged base",
    archetype: "cardboard_cable_box",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-10",
    category: "Desk & Tech Ergonomics",
    title: "15-Degree Laptop Cooling Riser",
    promptHint: "Triangulated twin corrugated wedge struts elevating laptop airflow without bending",
    archetype: "cardboard_phone_stand",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-11",
    category: "Acoustic & Phone Amplifiers",
    title: "Acoustic Sound-Chamber Phone Dock",
    promptHint: "Folded acoustic chamber box amplifying bottom-firing phone speakers through a flared front slot",
    archetype: "cardboard_acoustic_amplifier",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
  {
    id: "cb-12",
    category: "Desk & Tech Ergonomics",
    title: "Stepped Document & Index Organizer",
    promptHint: "Tiered angled file dividers tabbed cleanly inside a slim corrugated desktop spine",
    archetype: "cardboard_magazine_holder",
    requires: ["cardboard"],
    forbidden_materials: ["water", "soil", "liquids", "high_heat"],
  },
];

function classifySeedCompatibility(seed: IdeaSeed): Required<IdeaSeed> {
  if (seed.requires && seed.forbidden_materials) {
    return seed as Required<IdeaSeed>;
  }
  const blob = `${seed.title} ${seed.promptHint} ${seed.archetype}`.toLowerCase();
  const needsWaterOrPlanter =
    /planter|hydro|water|wick|soil|irrigat|cloche|seed|herb|succulent|fountain|mist|sprinkler|vase|drip|moisture|nectar|dish/.test(
      blob
    ) ||
    seed.archetype === "self_watering_planter" ||
    seed.archetype === "vertical_planter";

  const needsBottleCylinder =
    /bottle|cylinder|ribbed|funnel|neck|collar|spout|tube|tumbler|bucket|spinner|rotor|vane|bird_feeder|feeder/.test(
      blob
    ) ||
    seed.archetype === "desk_caddy" ||
    seed.archetype === "cable_spool" ||
    seed.archetype === "bird_feeder" ||
    seed.archetype === "garden_spinner";

  const needsCapOrStraw = /cap|straw|mosaic/.test(blob) || seed.archetype === "cap_mosaic";
  const needsLighting =
    seed.archetype === "lamp_diffuser" || /lantern|shade|nightlight|sconce|beacon|candle|lamp/.test(blob);

  const reqs: MaterialTag[] = [];
  if (needsWaterOrPlanter || needsBottleCylinder) reqs.push("bottle");
  if (/straw/.test(blob)) reqs.push("straw");
  if (/cap|mosaic/.test(blob)) reqs.push("cap");
  if (needsLighting) reqs.push("led_unit");
  if (reqs.length === 0) reqs.push("cardboard");

  const forbidden: ForbiddenMaterialTag[] =
    needsWaterOrPlanter || needsBottleCylinder || needsCapOrStraw || needsLighting
      ? ["cardboard_only", "paper_only"]
      : ["water", "soil", "liquids", "high_heat"];

  return {
    ...seed,
    requires: seed.requires ?? Array.from(new Set(reqs)),
    forbidden_materials: seed.forbidden_materials ?? forbidden,
  };
}

export const ENRICHED_IDEA_SEEDS: Array<Required<IdeaSeed>> = IDEA_SEEDS.map(
  classifySeedCompatibility
);

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Picks `count` seeds strictly safe for flat corrugated cardboard / kraft sheets only
 * (zero water, zero soil, zero bottles/cylinders/caps/straws), with distinct archetypes.
 */
export function sampleCardboardOnlySeeds(
  excludeTitlesOrIds: string[] = [],
  count = 3
): IdeaSeed[] {
  const excluded = new Set(
    excludeTitlesOrIds.map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  const compatibleExtra = ENRICHED_IDEA_SEEDS.filter(
    (s) =>
      s.requires.includes("cardboard") &&
      !s.forbidden_materials.includes("cardboard_only") &&
      !CARDBOARD_ONLY_SEEDS.some((c) => c.title.toLowerCase() === s.title.toLowerCase())
  );
  const allCardboardPool = shuffleArray([...CARDBOARD_ONLY_SEEDS, ...compatibleExtra]);
  const freshPool = allCardboardPool.filter(
    (s) =>
      !excluded.has(s.id.toLowerCase()) && !excluded.has(s.title.toLowerCase())
  );
  const source = freshPool.length >= count ? freshPool : allCardboardPool;

  const picked: IdeaSeed[] = [];
  const usedArchetypes = new Set<VisualArchetype>();
  for (const seed of source) {
    if (picked.length >= count) break;
    if (!usedArchetypes.has(seed.archetype)) {
      picked.push(seed);
      usedArchetypes.add(seed.archetype);
    }
  }
  for (const seed of source) {
    if (picked.length >= count) break;
    if (!picked.some((p) => p.id === seed.id)) {
      picked.push(seed);
    }
  }
  return picked;
}

/**
 * Picks `count` seeds from completely distinct categories, excluding any previously
 * shown titles or seed IDs whenever possible.
 */
export function sampleDistinctSeeds(
  excludeTitlesOrIds: string[] = [],
  count = 3,
  materialMode: "all" | "cardboard_only" | "non_cardboard_priority" = "all"
): IdeaSeed[] {
  if (materialMode === "cardboard_only") {
    return sampleCardboardOnlySeeds(excludeTitlesOrIds, count);
  }

  const excluded = new Set(
    excludeTitlesOrIds.map((s) => s.trim().toLowerCase()).filter(Boolean)
  );

  const shuffledCategories = shuffleArray([...IDEA_SEED_CATEGORIES]);
  const picked: IdeaSeed[] = [];
  const usedArchetypes = new Set<VisualArchetype>();

  for (const cat of shuffledCategories) {
    if (picked.length >= count) break;

    const categorySeeds = ENRICHED_IDEA_SEEDS.filter((s) => s.category === cat);
    const freshSeeds = categorySeeds.filter(
      (s) =>
        !excluded.has(s.id.toLowerCase()) &&
        !excluded.has(s.title.toLowerCase())
    );
    const pool = freshSeeds.length > 0 ? freshSeeds : categorySeeds;

    // Prefer a seed whose visual archetype hasn't been picked yet
    const distinctArchPool = pool.filter((s) => !usedArchetypes.has(s.archetype));
    const finalPool = distinctArchPool.length > 0 ? distinctArchPool : pool;

    const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];
    if (chosen) {
      picked.push(chosen);
      usedArchetypes.add(chosen.archetype);
    }
  }

  return picked;
}
