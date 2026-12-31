import { EXISTING_SKETCH_SLUGS } from "@/lib/conceptAssetManifest";
import type { DetectedWasteItem } from "@/types/studio";
import { getCalibratedBoundsCm } from "@/lib/vision/calibration";

export interface PresetFocusTag {
  label: string;
  labelAr: string;
  group: "featured" | "catalog";
}

/**
 * Normalizes any raw string (including slugs with `-` or `_`) into clean,
 * natural plain English with normal spaces and zero dashes/underscores.
 */
export function sanitizeFocusTag(raw: string): string {
  const cleaned = raw
    .replace(/[-_]+/g, " ")
    .replace(/[^a-zA-Z0-9\u0600-\u06FF\s/&+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";

  // Preserve Arabic input cleanly without casing transforms
  if (/[\u0600-\u06FF]/.test(cleaned)) {
    return cleaned.slice(0, 42);
  }

  return cleaned
    .slice(0, 42)
    .split(" ")
    .map((word) => {
      const upper = word.toUpperCase();
      if (upper === "LED" || upper === "USB" || upper === "PET" || upper === "DIY") {
        return upper;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/**
 * Deduplicates and normalizes a tag list into clean plain-English labels.
 */
export function normalizeFocusTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of tags) {
    if (typeof item !== "string") continue;
    const clean = sanitizeFocusTag(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 5) break;
  }

  return result;
}

/**
 * Deterministic normalized key for caching concept batches by
 * (sessionId + normalizedTags + batchIndex).
 */
export function getNormalizedTagsCacheKey(tags: string[]): string {
  const clean = normalizeFocusTags(tags);
  if (clean.length === 0) return "auto";
  return clean
    .map((t) => t.toLowerCase())
    .sort()
    .join("|");
}

/**
 * Converts a pre-made catalog slug into a clean plain-English tag label
 * with normal spaces (no dashes, underscores, or material prefixes).
 */
function slugToCleanTag(slug: string): string {
  const overrideMap: Record<string, string> = {
    "cardboard-cable-box": "Cable Organizer",
    "cardboard-mail-pocket": "Mail Pocket",
    "cardboard-magazine-holder": "Magazine Holder",
    "cardboard-phone-stand": "Phone Stand",
    "cardboard-tablet-stand": "Tablet Stand",
    "cardboard-laptop-riser": "Laptop Stand",
    "cardboard-drawer-divider": "Drawer Divider",
    "cardboard-pen-tray": "Pen Tray",
    "cardboard-desk-organizer": "Desk Organizer",
    "cardboard-monitor-shelf": "Monitor Shelf",
    "cardboard-notebook-rack": "Notebook Rack",
    "cardboard-receipt-box": "Receipt Box",
    "cardboard-key-holder": "Key Holder",
    "cardboard-coin-bank": "Savings Box",
    "cardboard-jewelry-tray": "Jewelry Tray",
    "cardboard-shadow-frame": "Shadow Frame",
    "cardboard-geometric-trivet": "Hot Pad Trivet",
    "cardboard-coaster-set": "Coaster Set",
    "cardboard-bookends": "Bookends",
    "cardboard-headphone-stand": "Headphone Stand",
    "cardboard-acoustic-amplifier": "Sound Amplifier",
    "cardboard-watch-stand": "Watch Stand",
    "cardboard-tool-caddy": "Tool Caddy",
    "cardboard-wall-shelf-mini": "Wall Shelf",
    "pet-self-watering-planter": "Self Watering Planter",
    "pet-vertical-herb-pod": "Herb Planter",
    "pet-hanging-planter": "Hanging Planter",
    "pet-desk-pen-cup": "Pen Holder",
    "pet-toothbrush-cup": "Toothbrush Holder",
    "pet-cutlery-drainer": "Utensil Drainer",
    "pet-scoop-shovel": "Dry Scoop",
    "pet-funnel-pourer": "Pouring Funnel",
  };
  if (overrideMap[slug]) return overrideMap[slug];
  const stripped = slug.replace(/^(cardboard|pet|cap|straw|tin|jar|tray|cloth|combo)-/, "");
  return sanitizeFocusTag(stripped);
}

const CATALOG_TAG_AR: Record<string, string> = {
  "Device Holder": "حامل أجهزة",
  "Desk Storage": "تنظيم المكتب",
  "Phone Stand": "حامل هاتف",
  "Tablet Stand": "حامل تابلت",
  "Laptop Stand": "حامل لابتوب",
  "Headphone Stand": "حامل سماعات",
  "Monitor Shelf": "رف شاشة",
  "Watch Stand": "حامل ساعة",
  "Pen Holder": "حامل أقلام",
  "Pen Tray": "صينية أقلام",
  "Desk Organizer": "منظم مكتب",
  "Drawer Divider": "مقسم أدراج",
  "Cable Organizer": "منظم أسلاك",
  "Mail Pocket": "حافظة بريد",
  "Magazine Holder": "حامل مجلات",
  "Notebook Rack": "رف دفاتر",
  "Receipt Box": "صندوق فواتير",
  "Key Holder": "حامل مفاتيح",
  "Savings Box": "حصالة نقود",
  "Jewelry Tray": "صينية إكسسوارات",
  "Shadow Frame": "إطار حائط",
  "Hot Pad Trivet": "قاعدة أكواب ساخنة",
  "Coaster Set": "طقم قواعد أكواب",
  "Bookends": "مسند كتب",
  "Sound Amplifier": "مضخم صوت",
  "Tool Caddy": "حامل أدوات",
  "Wall Shelf": "رف حائط",
  "Self Watering Planter": "أصيص ري ذاتي",
  "Herb Planter": "حوض أعشاب",
  "Hanging Planter": "أصيص معلق",
  "Toothbrush Holder": "حامل فرش أسنان",
  "Utensil Drainer": "مصفاة أدوات مطبخ",
  "Dry Scoop": "مغرفة جافة",
  "Pouring Funnel": "قمع سكب",
  "Wall Storage": "تخزين حائط",
  "Kitchen Utility": "أدوات مطبخ",
  "Planter": "أصيص نباتات",
  "Travel Case": "علبة سفر",
  "Lighting": "إضاءة",
};

const FEATURED_TAGS: string[] = [
  "Device Holder",
  "Phone Stand",
  "Laptop Stand",
  "Headphone Stand",
  "Monitor Shelf",
  "Watch Stand",
  "Pen Holder",
  "Cable Organizer",
  "Desk Storage",
  "Key Holder",
  "Self Watering Planter",
  "Savings Box",
  "Utensil Drainer",
  "Wall Storage",
  "Kitchen Utility",
  "Travel Case",
  "Lighting",
];

/**
 * Rich preset tag list combining featured semantic categories AND every
 * pre-made catalog asset slug converted into clean plain English.
 */
export const PRESET_FOCUS_TAGS: PresetFocusTag[] = (() => {
  const seen = new Set<string>();
  const list: PresetFocusTag[] = [];

  for (const label of FEATURED_TAGS) {
    const clean = sanitizeFocusTag(label);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    list.push({
      label: clean,
      labelAr: CATALOG_TAG_AR[clean] || clean,
      group: "featured",
    });
  }

  for (const slug of EXISTING_SKETCH_SLUGS) {
    const clean = slugToCleanTag(slug);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    list.push({
      label: clean,
      labelAr: CATALOG_TAG_AR[clean] || clean,
      group: "catalog",
    });
  }

  return list;
})();

/**
 * Semantic expansion dictionary mapping high-level user intents to concrete
 * related keywords across titles, categories, archetypes, and descriptions.
 */
const SEMANTIC_EXPANSION_GROUPS: Array<{
  triggers: string[];
  keywords: string[];
}> = [
  {
    triggers: ["device holder", "device stand", "gadget holder", "tech stand", "حامل أجهزة", "حامل اجهزة"],
    keywords: [
      "phone",
      "smartphone",
      "tablet",
      "laptop",
      "riser",
      "headphone",
      "watch",
      "monitor",
      "dock",
      "stand",
      "easel",
      "amplifier",
      "charging",
      "clamshell",
      "earbud",
    ],
  },
  {
    triggers: ["phone stand", "phone holder", "mobile stand", "حامل هاتف", "حامل موبايل"],
    keywords: ["phone", "smartphone", "mobile", "acoustic amplifier", "charging tray", "phone dock"],
  },
  {
    triggers: ["laptop stand", "laptop riser", "حامل لابتوب"],
    keywords: ["laptop", "notebook riser", "laptop riser"],
  },
  {
    triggers: ["tablet stand", "ipad stand", "tablet holder", "حامل تابلت"],
    keywords: ["tablet", "ipad", "tablet easel"],
  },
  {
    triggers: ["headphone stand", "headset holder", "حامل سماعات"],
    keywords: ["headphone", "headset", "earphone stand"],
  },
  {
    triggers: ["monitor shelf", "screen shelf", "monitor riser", "رف شاشة"],
    keywords: ["monitor", "monitor shelf", "screen riser"],
  },
  {
    triggers: ["watch stand", "watch holder", "حامل ساعة"],
    keywords: ["watch", "wristwatch", "bracelet stand"],
  },
  {
    triggers: ["cable organizer", "cord organizer", "wire organizer", "cable holder", "منظم أسلاك", "منظم اسلاك"],
    keywords: ["cable", "cord", "charger", "charging", "usb", "spool", "winder", "clip", "sleeve", "power strip", "wire"],
  },
  {
    triggers: ["desk storage", "desk organizer", "stationery", "office organizer", "تنظيم المكتب", "منظم مكتب"],
    keywords: ["desk", "organizer", "pen", "tray", "caddy", "divider", "drawer", "notebook", "magazine", "receipt", "bookend", "stationery", "clip", "memo"],
  },
  {
    triggers: ["pen holder", "pencil holder", "brush holder", "حامل أقلام", "حامل اقلام"],
    keywords: ["pen", "pencil", "marker", "brush", "cup", "caddy", "tray", "stationery", "vanity", "fluted"],
  },
  {
    triggers: ["key holder", "entryway", "mail organizer", "حامل مفاتيح"],
    keywords: ["key", "mail", "entryway", "pocket", "envelope", "peg", "hook", "wall"],
  },
  {
    triggers: ["wall storage", "wall organizer", "hanging storage", "تخزين حائط"],
    keywords: ["wall", "pocket", "shelf", "mounted", "hanging", "hook", "peg", "key", "vertical", "rack"],
  },
  {
    triggers: ["planter", "plant pot", "herb planter", "self watering planter", "garden", "أصيص", "نباتات", "حوض أعشاب"],
    keywords: ["planter", "herb", "sprout", "microgreen", "seed", "cloche", "watering", "drip", "irrigator", "vase", "terrarium", "trellis", "rooting", "basil", "plant", "garden", "bird"],
  },
  {
    triggers: ["savings box", "coin bank", "piggy bank", "money box", "حصالة"],
    keywords: ["coin", "bank", "savings", "slot", "cube", "box"],
  },
  {
    triggers: ["kitchen utility", "kitchen organizer", "utensil drainer", "kitchen", "مطبخ", "مصفاة"],
    keywords: ["utensil", "cutlery", "drainer", "scoop", "funnel", "spice", "pantry", "napkin", "trivet", "coaster", "bag seal", "soap", "pour"],
  },
  {
    triggers: ["travel case", "travel organizer", "portable", "علبة سفر"],
    keywords: ["travel", "clamshell", "spool", "pouch", "capsule", "pocket", "spice tube", "tic tac toe", "checkers"],
  },
  {
    triggers: ["lighting", "lamp", "lantern", "light", "إضاءة", "اضاءة", "مصباح"],
    keywords: ["lamp", "lantern", "diffuser", "led", "light", "candle", "fairy", "glow"],
  },
  {
    triggers: ["decor", "art", "frame", "display", "ديكور"],
    keywords: ["frame", "shadow", "relief", "mosaic", "tile", "coaster", "trivet", "lantern", "vase", "cozy", "terrarium"],
  },
];

/**
 * Expands a list of user focus tags into weighted semantic keywords for
 * matching catalog candidates and steering AI generation.
 */
export function expandSemanticKeywords(tags: string[]): string[] {
  const expanded = new Set<string>();
  const cleanTags = normalizeFocusTags(tags);

  for (const tag of cleanTags) {
    const lower = tag.toLowerCase();
    expanded.add(lower);
    for (const token of lower.split(/[\s/&+]+/)) {
      if (token.length >= 2) expanded.add(token);
    }

    for (const group of SEMANTIC_EXPANSION_GROUPS) {
      const triggered = group.triggers.some(
        (tr) => lower.includes(tr) || tr.includes(lower)
      );
      if (triggered) {
        for (const kw of group.keywords) {
          expanded.add(kw);
        }
      }
    }
  }

  return Array.from(expanded);
}

const GENERIC_TAG_STOPWORDS = new Set([
  "stand",
  "holder",
  "organizer",
  "storage",
  "box",
  "tray",
  "rack",
  "shelf",
  "case",
  "kit",
  "set",
  "utility",
  "mini",
  "desk",
  "wall",
  "home",
  "item",
  "pod",
  "cup",
  "dock",
]);

/**
 * Scores a catalog idea entry against active user focus tags using STRICT
 * intent matching for specific tags (e.g. "Laptop Stand" never hits Tablet Easel,
 * Monitor Shelf, or Wall Shelf) while keeping broad umbrella tags (e.g. "Device Holder")
 * semantically expansive.
 */
export function scoreIdeaAgainstFocusTags(
  candidateText: {
    slug: string;
    title: string;
    description: string;
    category: string;
    archetype: string;
  },
  tags: string[]
): number {
  const cleanTags = normalizeFocusTags(tags);
  if (cleanTags.length === 0) return 0;

  const titleLower = candidateText.title.toLowerCase();
  const slugWords = candidateText.slug.replace(/[-_]+/g, " ").toLowerCase();
  const primaryHaystack = `${slugWords} ${titleLower}`;
  const fullHaystack = [
    slugWords,
    titleLower,
    candidateText.description.toLowerCase(),
    candidateText.category.toLowerCase(),
    candidateText.archetype.replace(/[-_]+/g, " ").toLowerCase(),
  ].join(" ");

  let score = 0;

  for (const tag of cleanTags) {
    const lower = tag.toLowerCase();
    const matchedGroup = SEMANTIC_EXPANSION_GROUPS.find((group) =>
      group.triggers.some((tr) => lower === tr || lower.includes(tr))
    );

    if (matchedGroup) {
      // Exact phrase in title/slug gets top score
      if (titleLower.includes(lower) || slugWords.includes(lower)) {
        score += 140;
      }
      // Require semantic keyword match in TITLE/SLUG (never weak description-only hits)
      let primaryHits = 0;
      for (const kw of matchedGroup.keywords) {
        if (primaryHaystack.includes(kw)) {
          primaryHits += 1;
        }
      }
      if (primaryHits > 0) {
        score += 90 + primaryHits * 25;
      }
      continue;
    }

    // Free-text custom tag: require exact phrase OR all meaningful non-stopword tokens!
    if (titleLower.includes(lower) || slugWords.includes(lower)) {
      score += 130;
      continue;
    }
    if (fullHaystack.includes(lower)) {
      score += 95;
      continue;
    }

    const meaningfulTokens = lower
      .split(/[\s/&+]+/)
      .filter((t) => t.length >= 3 && !GENERIC_TAG_STOPWORDS.has(t));
    if (meaningfulTokens.length > 0) {
      const titleHits = meaningfulTokens.filter((tok) =>
        primaryHaystack.includes(tok)
      ).length;
      if (titleHits === meaningfulTokens.length) {
        score += 80 + titleHits * 20;
      }
    }
  }

  return score;
}

export function isStrictTagMatch(
  candidateText: {
    slug: string;
    title: string;
    description: string;
    category: string;
    archetype: string;
  },
  tags: string[]
): boolean {
  return scoreIdeaAgainstFocusTags(candidateText, tags) > 0;
}

/**
 * Checks whether a user-requested tag implies an object larger than the
 * coin-calibrated detected item (e.g., typing "Laptop Stand" for a ~9x11.5cm tray).
 * Returns a plain-English warning/note for extra materials when needed.
 */
export function getTagSizeSanityNote(
  tags: string[],
  items: DetectedWasteItem[],
  lang: "en" | "ar" = "en"
): string | null {
  const cleanTags = normalizeFocusTags(tags);
  if (cleanTags.length === 0 || items.length === 0) return null;

  const bounds = getCalibratedBoundsCm(items);
  if (!bounds.summaryText) return null;

  const joined = cleanTags.join(" ").toLowerCase();
  if (
    /\b(laptop|monitor|keyboard|macbook|notebook\s*stand)\b/.test(joined) &&
    bounds.maxSpanCm < 17.5
  ) {
    return lang === "ar"
      ? `حجم القطعة (${bounds.summaryText}) أصغر من حامل اللابتوب الكامل — ستُضاف خامات إضافية (مثل كرتون مقوّى) أو بدائل مدمجة للأجهزة الأصغر.`
      : `Measured item (${bounds.summaryText}) is smaller than a full laptop stand — we’ll show compact fits or clearly mark extra cardboard needed.`;
  }

  if (
    /\b(sunglass|eyeglass|glasses)\b/.test(joined) &&
    bounds.maxSpanCm < 14.5
  ) {
    return lang === "ar"
      ? `حجم القطعة (${bounds.summaryText}) أقصر من النظارات القياسية (~١٤٫٥ سم) — سنعرض بدائل مدمجة تناسب المقاس الفعلي.`
      : `Measured item (${bounds.summaryText}) is shorter than standard glasses (~14.5 cm) — we’ll prioritize builds that fit the real size.`;
  }

  return null;
}

/**
 * Formats a clean button label for "More Ideas for [Tag Name]"
 * with zero dashes or underscores.
 */
export function formatMoreIdeasLabel(
  tags: string[],
  lang: "en" | "ar"
): string {
  const clean = normalizeFocusTags(tags);
  if (clean.length === 0) {
    return lang === "ar"
      ? "أخرى — اعرض ٣ أفكار مختلفة"
      : "Else — Show 3 Different Ideas";
  }
  const tagDisplay =
    clean.length === 1
      ? clean[0]
      : `${clean[0]} + ${clean.length - 1}`;
  return lang === "ar"
    ? `أفكار أخرى لـ ${tagDisplay}`
    : `More Ideas for ${tagDisplay}`;
}
