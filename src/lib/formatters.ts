import type { AppLanguage } from "@/lib/i18n";

const KNOWN_ITEM_PREFIXES: Array<[RegExp, string, string]> = [
  [/^ribbed_pet_bottle(?:_(\d+))?$/i, "PET Bottle", "زجاجة PET"],
  [/^smooth_bottle(?:_(\d+))?$/i, "Bottle", "زجاجة"],
  [/^wide_jar(?:_(\d+))?$/i, "Jar", "برطمان"],
  [/^open_folded_box(?:_(\d+))?$/i, "Kraft Box", "صندوق كرافت"],
  [/^closed_box(?:_(\d+))?$/i, "Carton Box", "صندوق كرتون"],
  [/^flat_sheet(?:_(\d+))?$/i, "Cardboard Sheet", "لوح كرتون"],
  [/^bent_straw(?:_(\d+))?$/i, "Straw", "شفاطة"],
  [/^straight_straw(?:_(\d+))?$/i, "Straw", "شفاطة"],
  [/^plastic_cap(?:_(\d+))?$/i, "Cap", "غطاء"],
  [/^cut_ring(?:_(\d+))?$/i, "Collar Ring", "طوق"],
];

const KNOWN_ACTION_LABELS: Record<string, { en: string; ar: string }> = {
  inventory: { en: "Parts Inventory", ar: "جرد الأجزاء" },
  measure_mark: { en: "Measure & Mark", ar: "القياس والتحديد" },
  cut_prep: { en: "Cut & Keep", ar: "القص والفرز" },
  punch_hole: { en: "Punch Hole", ar: "ثقب الغطاء" },
  trim_straw: { en: "Trim Straw", ar: "قص الشفاطة" },
  trim_punch: { en: "Trim & Punch", ar: "التشذيب والثقب" },
  thread_straw: { en: "Thread Straw", ar: "تمرير الشفاطة" },
  glue_cure: { en: "Glue & Cure", ar: "اللصق والتثبيت" },
  fill_water: { en: "Fill Water", ar: "ملء الماء" },
  fill_soil: { en: "Add Pebbles & Soil", ar: "الحصى والتربة" },
  assembly: { en: "Join & Align", ar: "التجميع والمحاذاة" },
  final: { en: "Final Check", ar: "الفحص النهائي" },
};

/**
 * Formats any internal snake_case token or technical ID (e.g. `plastic_cap_1`,
 * `punch_hole`, `trim_straw`) into a clean human-readable label.
 */
export function formatHumanLabel(raw: string, lang: AppLanguage = "en"): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const lowerKey = trimmed.toLowerCase();
  if (KNOWN_ACTION_LABELS[lowerKey]) {
    return KNOWN_ACTION_LABELS[lowerKey][lang];
  }

  for (const [pattern, enLabel, arLabel] of KNOWN_ITEM_PREFIXES) {
    const match = trimmed.match(pattern);
    if (match) {
      const base = lang === "ar" ? arLabel : enLabel;
      return match[1] ? `${base} ${match[1]}` : base;
    }
  }

  // Convert any other snake_case strings to clean Title Case
  if (trimmed.includes("_")) {
    return trimmed
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  return trimmed;
}
