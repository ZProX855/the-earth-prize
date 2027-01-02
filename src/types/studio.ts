export type TabKey = "studio" | "market" | "prizes" | "brands" | "profile";

export type StudioSubTab = "create" | "gallery" | "activity" | "statistics";

export type ToolOption = "Scissors Only" | "Scissors + Glue" | "Advanced Tools";

export type GoalOption = "Auto" | "Home Organizer" | "Quick Fix" | "Decor";

export type StepCardType =
  | "inventory"
  | "measure_mark"
  | "cut_prep"
  | "punch_hole"
  | "trim_straw"
  | "trim_punch"
  | "thread_straw"
  | "glue_cure"
  | "fill_water"
  | "fill_soil"
  | "assembly"
  | "final";

export type VisualProfile =
  | "ribbed_pet_bottle"
  | "smooth_bottle"
  | "narrow_neck_glass_bottle"
  | "wide_jar"
  | "food_tray"
  | "tin_can"
  | "cloth"
  | "footwear_foam"
  | "other_item"
  | "open_folded_box"
  | "flat_sheet"
  | "closed_box"
  | "bent_straw"
  | "straight_straw"
  | "plastic_cap"
  | "cut_ring";

export type VisualArchetype =
  | "desk_caddy"
  | "self_watering_planter"
  | "cap_mosaic"
  | "cable_spool"
  | "drawer_divider"
  | "vertical_planter"
  | "garden_spinner"
  | "kinetic_mobile"
  | "bird_feeder"
  | "lamp_diffuser"
  | "food_tray_organizer"
  | "cloth_upcycle"
  | "cardboard_desk_tray"
  | "cardboard_phone_stand"
  | "cardboard_mail_pocket"
  | "cardboard_magazine_holder"
  | "cardboard_cable_box"
  | "cardboard_acoustic_amplifier";

export type SceneObjectType =
  | "bottle"
  | "box"
  | "tray"
  | "tin_can"
  | "cloth"
  | "straw"
  | "cap"
  | "cut_ring";

export type SceneAccentWrap =
  | "kraft"
  | "linen"
  | "teal_tape"
  | "botanical"
  | "mint"
  | "natural";

export interface SceneObject {
  id: string;
  type: SceneObjectType;
  visual_profile?: VisualProfile;
  label: string;
  quantity?: number;
  width_cm: number;
  height_cm: number;
  cut_height_cm?: number;
  x: number;
  y: number;
  rotation?: number;
  fill_color?: string;
  accent_color?: string;
  cap_color?: string;
  accent_wrap?: SceneAccentWrap;
  is_cut?: boolean;
  attached_to?: string;
}

export interface SampleItem {
  id: string;
  name: string;
  nameAr: string;
  material: string;
  image: string;
  calibrationNote: string;
}

export interface MissingAngle {
  id: string;
  label: string;
  reason: string;
  promptHint: string;
}

export interface StructuralMechanics {
  structureType: string;
  openingMechanism: string;
  foldLinesVisible: string[] | "unknown";
  uncertainties: string[];
}

export interface DetectedWasteItem {
  id: string;
  label: string;
  exactName?: string;
  quantity?: number;
  visual_profile?: VisualProfile;
  material: string;
  dimensions_cm: string;
  width_cm?: number;
  height_cm?: number;
  depth_cm?: number;
  geometry_features?: string;
  structuralMechanics?: StructuralMechanics;
  cap_color?: string;
  accent_color?: string;
  estimated_weight_g: number;
}

export interface MascotQuestion {
  id: string;
  prompt: string;
  quickReplies: string[];
  placeholder?: string;
}

export interface MascotCheckResult {
  exactName: string;
  material: string;
  visual_profile: VisualProfile;
  accent_color?: string;
  dimensions_cm?: string;
  geometry_features?: string;
  structuralMechanics?: StructuralMechanics;
  missingAngles?: MissingAngle[];
  hasCoinOrCard: boolean;
  reaction: string;
  questions: MascotQuestion[];
}

export interface UserVerifiedItemContext {
  exactName: string;
  material: string;
  visual_profile?: VisualProfile;
  verifiedSpecs: string;
  mechanicsSummary?: string;
  openingMechanism?: string;
  structuralMechanics?: StructuralMechanics;
  userItemNotes: string;
  answers: Array<{ question: string; answer: string }>;
}

export interface ConceptIdea {
  id: string;
  slug?: string;
  title: string;
  description: string;
  purposeSummary?: string;
  difficulty: "Easy" | "Medium" | "Hard";
  estimated_time_min: number;
  waste_diverted_g: number;
  estimatedWasteGrams?: number;
  co2_prevented_g: number;
  visual_prompt: string;
  fallback_image: string;
  sketchImage?: string;
  realisticImage?: string;
  usedSummary?: string;
  leftoverSummary?: string;
  extraMaterialBadge?: string;
  usesOnlyDetected?: boolean;
  materialTags?: string[];
  materialVisualSpec?: string;
  detailedVisualSpec?: string;
  structuralMechanics?: StructuralMechanics;
  visual_archetype?: VisualArchetype;
  seed_id?: string;
  category?: string;
  scene_objects?: SceneObject[];
}

export interface BlueprintStepCard {
  step_number: number;
  card_type: StepCardType;
  title: string;
  target_items: string[];
  instruction: string;
  cut_or_action_label: string;
  keep_cm?: number;
  discard_cm?: number;
  total_cm?: number;
  base_width_cm?: number;
  piece_dimensions?: string[];
  hole_cm?: number;
  pebbles_cm?: number;
  soil_cm?: number;
  show_discard?: boolean;
  needsVisual?: boolean;
  visual_prompt?: string;
  step_image_url?: string;
  step_image_status?: "idle" | "generating" | "ready" | "error";
  step_image_error?: string;
  visual_archetype?: VisualArchetype;
  seed_id?: string;
  category?: string;
  scene_objects?: SceneObject[];
}

export interface BlueprintPlan {
  id: string;
  slug?: string;
  sketchImage?: string;
  realisticImage?: string;
  project_title: string;
  purposeSummary?: string;
  visual_archetype?: VisualArchetype;
  difficulty: "Easy" | "Medium" | "Hard";
  estimated_time_min: number;
  safety_status: {
    is_safe: boolean;
    badge: string;
    warning: string;
  };
  items_detected: DetectedWasteItem[];
  impact_metrics: {
    waste_diverted_g: number;
    co2_prevented_g: number;
    estimated_value_saved_egp: number;
  };
  tools_required: string[];
  steps: BlueprintStepCard[];
  finishing_tips: string[];
  best_finish_prompt: string;
  materialVisualSpec?: string;
  detailedVisualSpec?: string;
  geometrySpec?: string;
  structuralMechanics?: StructuralMechanics;
  userUploadedImage?: string;
  stepImagesEnabled?: boolean;
  // UI Metadata
  sourceMaterial: string;
  toolLevel: ToolOption;
  goal: GoalOption;
  previewImage: string;
  createdAt: string;
  savedAt?: string;
  userRating?: number;
  isLiveAi?: boolean;
}

export type MarketCategory = "All" | "Near Me" | "Decor" | "Organizers" | "Fashion";

export interface MarketItem {
  id: string;
  title: string;
  priceEgp: number;
  quantity: number;
  city: string;
  distanceKm: number;
  category: Exclude<MarketCategory, "All" | "Near Me">;
  condition: "Like New" | "Handcrafted" | "Studio Edition";
  description: string;
  image: string;
  sellerName: string;
  sellerRole: string;
  sellerVerified: boolean;
  sellerWhatsapp: string;
  featured?: boolean;
}

export type BrandCategory = "All" | "Clothing" | "Homeware" | "Packaging";

export interface EcoBrand {
  id: string;
  name: string;
  nameAr?: string;
  city: string;
  cityAr?: string;
  country: string;
  countryAr?: string;
  category: Exclude<BrandCategory, "All">;
  tagline: string;
  taglineAr?: string;
  materialsUsed: string[];
  materialsUsedAr?: string[];
  acceptsDropOff: boolean;
  acceptsMaterialsNote: string;
  acceptsMaterialsNoteAr?: string;
  dropOffHoursAr?: string;
  carbonSavedBadge: string;
  carbonSavedValue?: string;
  carbonSavedUnitAr?: string;
  address: string;
  addressAr?: string;
  website: string;
  image: string;
}

export interface ImpactActivity {
  id: string;
  kind: "blueprint" | "bookmark" | "market";
  title: string;
  subtitle: string;
  timeAgo: string;
  metricBadge: string;
  blueprintId?: string;
  marketItemId?: string;
}
