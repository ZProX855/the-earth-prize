export type TabKey = "studio" | "market" | "brands" | "profile";

export type StudioSubTab = "create" | "activity" | "statistics";

export type ToolOption = "Scissors Only" | "Scissors + Glue" | "Advanced Tools";

export type GoalOption = "Auto" | "Home Organizer" | "Quick Fix" | "Decor";

export type StepCardType = "inventory" | "cut_prep" | "assembly" | "final";

export type SceneObjectType =
  | "bottle"
  | "box"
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
  label: string;
  width_cm: number;
  height_cm: number;
  cut_height_cm?: number;
  x: number;
  y: number;
  rotation?: number;
  fill_color?: string;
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

export interface DetectedWasteItem {
  id: string;
  label: string;
  material: string;
  dimensions_cm: string;
  estimated_weight_g: number;
}

export interface ConceptIdea {
  id: string;
  title: string;
  description: string;
  difficulty: "Easy" | "Medium" | "Hard";
  estimated_time_min: number;
  waste_diverted_g: number;
  co2_prevented_g: number;
  visual_prompt: string;
  fallback_image: string;
  scene_objects?: SceneObject[];
}

export interface BlueprintStepCard {
  step_number: number;
  card_type: StepCardType;
  title: string;
  target_items: string[];
  instruction: string;
  cut_or_action_label: string;
  scene_objects?: SceneObject[];
}

export interface BlueprintPlan {
  id: string;
  project_title: string;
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
  // UI Metadata
  sourceMaterial: string;
  toolLevel: ToolOption;
  goal: GoalOption;
  previewImage: string;
  createdAt: string;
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
  city: string;
  country: string;
  category: Exclude<BrandCategory, "All">;
  tagline: string;
  materialsUsed: string[];
  acceptsDropOff: boolean;
  acceptsMaterialsNote: string;
  carbonSavedBadge: string;
  address: string;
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
