import type { AppLanguage } from "@/lib/i18n";
import type {
  BlueprintPlan,
  ConceptIdea,
  DetectedWasteItem,
  EcoBrand,
  GoalOption,
  ImpactActivity,
  MarketItem,
  SampleItem,
  ToolOption,
} from "@/types/studio";

export const SAMPLE_MATERIALS: SampleItem[] = [
  {
    id: "sample-pet",
    name: "1.5L PET Bottle",
    nameAr: "زجاجة بلاستيك ١.٥ لتر",
    material: "Food-Grade PET #1",
    image: "/images/sample-pet-bottle.jpg",
    calibrationNote: "Standard 8.5×5.4 cm card scale",
  },
  {
    id: "sample-cardboard",
    name: "Kraft Box",
    nameAr: "صندوق كرتون كرافت",
    material: "Corrugated Kraft",
    image: "/images/sample-cardboard.jpg",
    calibrationNote: "2.4 cm coin scale reference",
  },
  {
    id: "sample-glass",
    name: "Glass Bottle",
    nameAr: "زجاجة زيت زجاجية",
    material: "Soda-Lime Glass",
    image: "/images/sample-glass-bottle.jpg",
    calibrationNote: "Standard 8.5×5.4 cm card scale",
  },
];

export const TOOL_OPTIONS: ToolOption[] = [
  "Scissors Only",
  "Scissors + Glue",
  "Advanced Tools",
];

export const GOAL_OPTIONS: GoalOption[] = [
  "Auto",
  "Home Organizer",
  "Quick Fix",
  "Decor",
];

export function buildMockIdeas(
  sample: SampleItem,
  goal: GoalOption,
  language: AppLanguage,
  excludeTitles: string[] = []
): {
  items_detected: DetectedWasteItem[];
  safety_status: { is_safe: boolean; badge: string; warning: string };
  ideas: ConceptIdea[];
} {
  const excludedSet = new Set(excludeTitles.map((t) => t.trim().toLowerCase()));
  const pickThreeIdeas = (pool: ConceptIdea[]) => {
    const fresh = pool.filter(
      (idea) => !excludedSet.has(idea.title.trim().toLowerCase())
    );
    const chosen = fresh.length >= 3 ? fresh.slice(0, 3) : [...fresh, ...pool].slice(0, 3);
    const archetypes = [
      "desk_caddy",
      "self_watering_planter",
      "cap_mosaic",
      "cable_spool",
      "drawer_divider",
      "vertical_planter",
      "bird_feeder",
      "lamp_diffuser",
    ] as const;
    return chosen.map((idea, idx) => ({
      ...idea,
      visual_archetype:
        idea.visual_archetype ?? archetypes[idx % archetypes.length],
    }));
  };
  const isAr = language === "ar";
  const isKraft = sample.id === "sample-cardboard";
  const isGlass = sample.id === "sample-glass";

  if (isKraft) {
    return {
      items_detected: [
        {
          id: "item-1",
          label: "Cardboard Box 1",
          material: "Corrugated Kraft",
          dimensions_cm: "32 × 24 × 11 cm",
          estimated_weight_g: 620,
        },
      ],
      safety_status: {
        is_safe: true,
        badge: isAr ? "آمن للاستخدام الداخلي الجاف" : "Safe dry indoor use",
        warning: isAr
          ? "الكرتون غير المعالج آمن تماماً. يُحفظ بعيداً عن الرطوبة المباشرة."
          : "Untreated corrugated kraft is non-toxic. Keep away from direct sink moisture.",
      },
      ideas: pickThreeIdeas([
        {
          id: "idea-kraft-1",
          title: isAr ? "حامل تابلت وكتب مفرغ" : "Slotted Kraft Tablet Cradle",
          description: isAr
            ? "حامل هندسي بزاوية ٣٠ درجة مع حواف مطلية بألوان داكنة."
            : "30° architectural stand wrapped in matte teal edge trim.",
          visual_archetype: "cardboard_phone_stand",
          difficulty: "Easy",
          estimated_time_min: 15,
          waste_diverted_g: 620,
          co2_prevented_g: 1650,
          visual_prompt:
            "Minimalist luxury studio photograph of an upcycled slotted kraft cardboard tablet stand finished with matte dark teal paper edge binding on a soft cool off-white pedestal, bright diffused daylight",
          fallback_image: "/images/market-kraft-stand.jpg",
        },
        {
          id: "idea-kraft-2",
          title: isAr ? "منظم مكتب متعدد الجيوب" : "Wrapped Linen Desk Tray",
          description: isAr
            ? "صينية مكتب مقسمة ومغلفة بورق كرافت أنيق وشريط قطني."
            : "Divided desk valet neatly wrapped in kraft paper and cotton tape.",
          visual_archetype: "cardboard_desk_tray",
          difficulty: "Easy",
          estimated_time_min: 18,
          waste_diverted_g: 580,
          co2_prevented_g: 1500,
          visual_prompt:
            "Minimalist studio photograph of a sleek segmented desk organizer crafted from upcycled cardboard wrapped in matte warm linen paper and jute trim on a cool off-white table",
          fallback_image: "/images/market-denim-organizer.jpg",
        },
        {
          id: "idea-kraft-3",
          title: isAr ? "حامل شحن مخفي للأسلاك" : "Concealed Cable Dock Box",
          description: isAr
            ? "غطاء أنيق لمشترك الكهرباء مع فتحات جانبية لمرور الأسلاك."
            : "Clean cable-hiding enclosure with trimmed side pass-throughs.",
          visual_archetype: "cardboard_cable_box",
          difficulty: "Easy",
          estimated_time_min: 12,
          waste_diverted_g: 540,
          co2_prevented_g: 1420,
          visual_prompt:
            "Minimalist architectural photograph of a matte stone-painted upcycled cardboard cable organizer box with neat wooden dowel lid on a cool off-white desk",
          fallback_image: "/images/market-kraft-stand.jpg",
        },
        {
          id: "idea-kraft-4",
          title: isAr ? "حامل مجلات وملفات مائل" : "Angled Spine Magazine Holder",
          description: isAr
            ? "حامل مائل للمجلات والدفاتر بتشطيب كرافت متين."
            : "Sloped spine corrugated rack organizing notebooks & files upright.",
          visual_archetype: "cardboard_magazine_holder",
          difficulty: "Easy",
          estimated_time_min: 14,
          waste_diverted_g: 600,
          co2_prevented_g: 1580,
          visual_prompt:
            "Minimalist studio product photo of precision-slotted matte cream wrapped cardboard magazine organizers arranged neatly on an off-white background",
          fallback_image: "/images/market-woven-baskets.jpg",
        },
        {
          id: "idea-kraft-5",
          title: isAr ? "جيب بريد جداري مطوي" : "Folded Kraft Wall Mail Pocket",
          description: isAr
            ? "جيب جداري مسطح مطوي من الكرتون لحفظ الرسائل والمفاتيح."
            : "Flat-folded corrugated wall envelope pocket with hanging keyhole tab.",
          visual_archetype: "cardboard_mail_pocket",
          difficulty: "Easy",
          estimated_time_min: 16,
          waste_diverted_g: 620,
          co2_prevented_g: 1650,
          visual_prompt:
            "Minimalist editorial photo of a folded corrugated cardboard wall mail pocket finished with clean linen trim",
          fallback_image: "/images/brands/dunes-kraft.jpg",
        },
      ]),
    };
  }

  if (isGlass) {
    return {
      items_detected: [
        {
          id: "item-1",
          label: "Glass Bottle 1",
          material: "Soda-Lime Glass",
          dimensions_cm: "Ø 7.6 × 24.5 cm",
          estimated_weight_g: 510,
        },
      ],
      safety_status: {
        is_safe: true,
        badge: isAr ? "آمن للإضاءة LED والديكور" : "Safe for LED & indoor decor",
        warning: isAr
          ? "استخدم إضاءة LED باردة أو أعواد عطرية فقط ولا تستخدم لهباً مكشوفاً."
          : "Use cool 2700K LED lights or diffuser reeds only. Avoid open-flame candles.",
      },
      ideas: pickThreeIdeas([
        {
          id: "idea-glass-1",
          title: isAr ? "مصباح طاولة بياقة نحاسية" : "Brushed Brass Bottle Lamp",
          description: isAr
            ? "مصباح دافئ بياقة مضفرة من الجوت وغطاء كتان ناعم."
            : "Warm bedside lamp wrapped with braided jute collar and linen shade.",
          difficulty: "Medium",
          estimated_time_min: 22,
          waste_diverted_g: 510,
          co2_prevented_g: 1400,
          visual_prompt:
            "Luxury minimalist studio photo of an upcycled glass olive bottle table lamp with brushed brass neck collar and warm linen shade on a cool off-white pedestal",
          fallback_image: "/images/market-glass-lamp.jpg",
        },
        {
          id: "idea-glass-2",
          title: isAr ? "مزهرية مضلعة بلمسة جوت" : "Twine-Wrapped Reed Vase",
          description: isAr
            ? "مزهرية أنيقة ملفوفة بخيوط الجوت الطبيعية للأغصان المجففة."
            : "Clean de-labeled vessel accented with natural twine and eucalyptus.",
          difficulty: "Easy",
          estimated_time_min: 12,
          waste_diverted_g: 510,
          co2_prevented_g: 1400,
          visual_prompt:
            "Minimalist studio photo of a clear upcycled glass bottle vase wrapped at the neck with fine jute twine holding dried eucalyptus stems on pale stone",
          fallback_image: "/images/market-glass-vases.jpg",
        },
        {
          id: "idea-glass-3",
          title: isAr ? "فانوس شرفة مضيء" : "Coastal LED Balcony Lantern",
          description: isAr
            ? "فانوس معلق بأسلاك دقيقة وإضاءة LED دافئة للمساء."
            : "Suspended evening lantern with woven cord handle and micro-LED cork.",
          difficulty: "Easy",
          estimated_time_min: 15,
          waste_diverted_g: 510,
          co2_prevented_g: 1400,
          visual_prompt:
            "Editorial photograph of an upcycled glass bottle lantern with woven cotton rope wrap and warm glowing micro LED fairy lights inside on a stone terrace",
          fallback_image: "/images/market-glass-lamp.jpg",
        },
        {
          id: "idea-glass-4",
          title: isAr ? "موزع عطور منزلي" : "Minimalist Reed Diffuser",
          description: isAr
            ? "زجاجة معطرة أنيقة مطلية بطلاء غير لامع جزئياً."
            : "Color-blocked matte ceramic-finish bottle paired with reed sticks.",
          difficulty: "Easy",
          estimated_time_min: 14,
          waste_diverted_g: 490,
          co2_prevented_g: 1320,
          visual_prompt:
            "Luxury studio photo of a half-dipped matte sage-teal glass bottle reed diffuser with wooden collar on a cool off-white pedestal",
          fallback_image: "/images/brands/qahira-glass.jpg",
        },
        {
          id: "idea-glass-5",
          title: isAr ? "وعاء ري ذاتي للنباتات" : "Self-Watering Herb Globe",
          description: isAr
            ? "نظام ري بطيء لأصص النباتات المنزلية باستخدام فتيل قطني."
            : "Inverted hydration reservoir fitted with woven cotton wick.",
          difficulty: "Easy",
          estimated_time_min: 10,
          waste_diverted_g: 510,
          co2_prevented_g: 1400,
          visual_prompt:
            "Minimalist studio photo of a sleek upcycled glass bottle hydration planter with terracotta pot and green basil plant on an off-white background",
          fallback_image: "/images/market-glass-vases.jpg",
        },
      ]),
    };
  }

  return {
    items_detected: [
      {
        id: "item-1",
        label: "Bottle 1",
        material: "Clear PET #1",
        dimensions_cm: "Ø 8.8 × 29.0 cm",
        estimated_weight_g: 450,
      },
    ],
    safety_status: {
      is_safe: true,
      badge: isAr ? "آمن للاستخدام غير الغذائي" : "Safe for non-food use",
      warning: isAr
        ? "البلاستيك PET #1 آمن للتنظيم الجاف. غلّف الحواف المقصوصة بورق كرافت أو شريط قماشي."
        : "PET #1 is safe for dry desk organization. Wrap cut rims with kraft paper or washi tape.",
    },
    ideas: pickThreeIdeas([
      {
        id: "idea-pet-1",
        title: isAr ? "منظم مكتب وكابلات معياري" : "Kraft-Wrapped Desk Caddy",
        description: isAr
          ? "حامل أقلام وأسلاك مبطن بورق الكرافت وحبل الجوت بلمسة استوديو."
          : "Trimmed cylinder neatly wrapped in matte kraft paper and jute twine.",
        difficulty: "Easy",
        estimated_time_min: 15,
        waste_diverted_g: 450,
        co2_prevented_g: 1200,
        visual_prompt:
          "Luxury minimalist studio photograph of an upcycled cylindrical desk pen and cable organizer wrapped smoothly in matte kraft paper and teal linen trim holding sleek pens on a cool off-white pedestal",
        fallback_image: "/images/market-denim-organizer.jpg",
      },
      {
        id: "idea-pet-2",
        title: isAr ? "أصيص نباتات مضلع غير لامع" : "Matte Fluted Desk Planter",
        description: isAr
          ? "أصيص أنيق مطلي باللون التيراكوتا أو الأخضر البارد مع حافة ملساء."
          : "Self-draining minimalist planter finished in matte mineral sage coat.",
        difficulty: "Easy",
        estimated_time_min: 14,
        waste_diverted_g: 430,
        co2_prevented_g: 1150,
        visual_prompt:
          "Minimalist editorial studio photo of a matte sage-teal painted upcycled plastic bottle planter holding a small succulent with clean rolled rim on off-white stone",
        fallback_image: "/images/market-woven-baskets.jpg",
      },
      {
        id: "idea-pet-3",
        title: isAr ? "وحدة شحن هاتف جدارية" : "Woven Wall Phone Dock",
        description: isAr
          ? "جيب شحن أنيق مغلف بقماش الدنيم أو الكتان بجانب المقبس."
          : "Bedside charging cradle wrapped in salvaged cotton fabric.",
        difficulty: "Easy",
        estimated_time_min: 16,
        waste_diverted_g: 420,
        co2_prevented_g: 1100,
        visual_prompt:
          "Minimalist studio photo of an upcycled hanging phone charging pocket wrapped in indigo linen fabric with stitched trim on a clean white wall",
        fallback_image: "/images/market-denim-tote.jpg",
      },
      {
        id: "idea-pet-4",
        title: isAr ? "حافظة خيوط ومستلزمات حرفية" : "Studio Twine & Brush Jar",
        description: isAr
          ? "علبة أسطوانية بياقة جلدية معاد تدويرها وفتحة لسحب الخيط."
          : "Cylinder caddy accented with stitched strap collar and smooth rim.",
        difficulty: "Easy",
        estimated_time_min: 12,
        waste_diverted_g: 440,
        co2_prevented_g: 1180,
        visual_prompt:
          "Luxury minimalist studio photo of an upcycled cylindrical craft storage jar wrapped in warm ribbed fabric and leather collar accent on off-white backdrop",
        fallback_image: "/images/market-woven-baskets.jpg",
      },
      {
        id: "idea-pet-5",
        title: isAr ? "منظم مكياج وفرش متعدد الطبقات" : "Tiered Vanity Brush Holder",
        description: isAr
          ? "منظم ثنائي الارتفاع مغلف بشريط لاصق أبيض غير لامع."
          : "Two-tier desktop holder finished in crisp matte chalk tape.",
        difficulty: goal === "Decor" ? "Medium" : "Easy",
        estimated_time_min: 18,
        waste_diverted_g: 450,
        co2_prevented_g: 1200,
        visual_prompt:
          "Minimalist studio photo of a tiered cylindrical brush organizer wrapped in matte off-white textured paper with dark teal rim band",
        fallback_image: "/images/market-glass-vases.jpg",
      },
    ]),
  };
}

export function buildMockFallbackBlueprint(
  sample: SampleItem,
  toolLevel: ToolOption,
  goal: GoalOption,
  language: AppLanguage = "en",
  chosenIdea?: ConceptIdea
): BlueprintPlan {
  const isAr = language === "ar";
  const isKraft = sample.id === "sample-cardboard";
  const isGlass = sample.id === "sample-glass";

  if (isKraft) {
    return {
      id: `bp-${Date.now()}`,
      project_title:
        chosenIdea?.title ||
        (isAr ? "حامل تابلت وكتب مفرغ" : "Slotted Kraft Tablet Cradle"),
      difficulty: "Easy",
      estimated_time_min: 15,
      safety_status: {
        is_safe: true,
        badge: isAr ? "آمن للاستخدام الداخلي الجاف" : "Safe dry indoor use",
        warning: isAr
          ? "الكرتون غير المعالج آمن تماماً. يُحفظ بعيداً عن الرطوبة المباشرة."
          : "Untreated corrugated kraft is non-toxic. Keep away from direct sink moisture.",
      },
      items_detected: [
        {
          id: "item-1",
          label: "Cardboard Box 1",
          material: "Double-Wall Corrugated Kraft",
          dimensions_cm: "32 × 24 × 11 cm",
          estimated_weight_g: 620,
        },
      ],
      impact_metrics: {
        waste_diverted_g: 620,
        co2_prevented_g: 1650,
        estimated_value_saved_egp: 240,
      },
      tools_required:
        toolLevel === "Scissors Only"
          ? [isAr ? "مقص قوي" : "Heavy Scissors", isAr ? "قلم رصاص" : "Pencil", isAr ? "بطاقة قياس" : "Card Scale"]
          : [isAr ? "مقص قوي" : "Heavy Scissors", isAr ? "غراء حرفي" : "Craft Glue", isAr ? "مسطرة" : "Ruler"],
      steps: [
        {
          step_number: 1,
          card_type: "inventory",
          title: isAr ? "جرد وتجهيز ألواح الكرتون" : "Inventory & Flattened Sheet Check",
          target_items: ["Cardboard Box 1"],
          instruction: isAr
            ? "افرد Cardboard Box 1 بالكامل وتأكد من جفافه ونظافة السطح."
            : "Flatten Cardboard Box 1 completely and verify clean dry surfaces.",
          cut_or_action_label: isAr ? "تجهيز Cardboard Box 1" : "Inspect & flatten Cardboard Box 1",
        },
        {
          step_number: 2,
          card_type: "cut_prep",
          title: isAr ? "قص الضلعين المائلين والعارضة" : "Cut Twin Angled Ribs & Cross-Brace",
          target_items: ["Cardboard Box 1"],
          instruction: isAr
            ? "اقطع ضلعين مائلين بمقاس ٢٢×١٦.٥ سم وعارضة متقاطعة ١٨×٧.٥ سم بفتحات ٠.٥ سم."
            : "Cut two 22×16.5 cm angled side ribs and one 18×7.5 cm cross-brace with 0.5 cm interlocking notches from Cardboard Box 1.",
          cut_or_action_label: isAr ? "قص Cardboard Box 1 بارتفاع ١٦.٥ سم" : "Cut Cardboard Box 1 at 16.5 cm height",
        },
        {
          step_number: 3,
          card_type: "assembly",
          title: isAr ? "تعشيق الإطار المتشابك" : "Slot Interlocking Stand Frame",
          target_items: ["Cardboard Box 1"],
          instruction: isAr
            ? "ثبّت العارضة عمودياً داخل شقوق الضلعين حتى تستقر بزاوية ٣٠ درجة."
            : "Slide the cross-brace slots vertically down into the angled ribs of Cardboard Box 1 until friction-locked at 30°.",
          cut_or_action_label: isAr ? "تعشيق الأضلاع بزاوية ٣٠°" : "Interlock ribs + cross-brace at 30°",
        },
        {
          step_number: 4,
          card_type: "final",
          title: isAr ? "اختبار التحمل والوضع على المكتب" : "Load Test & Desk Placement",
          target_items: ["Cardboard Box 1"],
          instruction: isAr
            ? "تأكد من استقامة حافة الإسناد الأمامية وضع الجهاز اللوحي أو الكتاب بثبات."
            : "Confirm the front retention ledge sits flush and place your tablet or sketchbook securely onto the cradle.",
          cut_or_action_label: isAr ? "جاهز لتحمل ١.٨ كجم" : "Ready for 1.8 kg desk load",
        },
      ],
      finishing_tips: isAr
        ? [
            "غلّف الحواف المكشوفة بشريط ورقي داكن لإخفاء تموجات الكرتون.",
            "أضف طبقة رقيقة من الغراء المخفف بالماء لتقوية السطح ومقاومة البقع.",
            "الصق شريطاً صغيراً من اللباد أو القماش على حافة الإسناد لحماية الجهاز.",
          ]
        : [
            "Wrap exposed corrugated edges with matte dark-teal paper tape for a crisp architectural silhouette.",
            "Seal the kraft surface with a light matte varnish or diluted craft glue coat for spill resistance.",
            "Line the front retention lip with a thin felt or denim strip to cushion devices.",
          ],
      best_finish_prompt:
        chosenIdea?.visual_prompt ||
        "Minimalist luxury studio photograph of an upcycled slotted kraft cardboard tablet stand finished with matte dark teal paper edge binding on a soft cool off-white pedestal",
      sourceMaterial: "Double-Wall Corrugated Kraft",
      toolLevel,
      goal,
      previewImage: chosenIdea?.fallback_image || sample.image,
      createdAt: isAr ? "الآن" : "Just now",
    };
  }

  if (isGlass) {
    return {
      id: `bp-${Date.now()}`,
      project_title:
        chosenIdea?.title ||
        (isAr ? "مصباح طاولة بياقة نحاسية" : "Mediterranean Reed & LED Vessel"),
      difficulty: "Easy",
      estimated_time_min: 14,
      safety_status: {
        is_safe: true,
        badge: isAr ? "آمن للإضاءة LED والديكور" : "Safe for LED & indoor decor",
        warning: isAr
          ? "استخدم إضاءة LED باردة أو أعواد عطرية فقط ولا تستخدم لهباً مكشوفاً."
          : "Use cool 2700K LED fairy lights or diffuser reeds only. Never use open-flame candles.",
      },
      items_detected: [
        {
          id: "item-1",
          label: "Glass Bottle 1",
          material: "Clear Soda-Lime Glass",
          dimensions_cm: "Ø 7.6 × 24.5 cm",
          estimated_weight_g: 510,
        },
      ],
      impact_metrics: {
        waste_diverted_g: 510,
        co2_prevented_g: 1400,
        estimated_value_saved_egp: 310,
      },
      tools_required: isAr
        ? ["مقص", "خيط جوت طبيعي", "إضاءة LED بغطاء فلين"]
        : ["Scissors", "Natural Twine / Cord", "Micro LED Cork"],
      steps: [
        {
          step_number: 1,
          card_type: "inventory",
          title: isAr ? "جرد وتنظيف الزجاجة" : "Inventory & Glass Sanitization",
          target_items: ["Glass Bottle 1"],
          instruction: isAr
            ? "افحص Glass Bottle 1 وأزل الغطاء وانقعها في ماء دافئ لإزالة الملصق."
            : "Inspect Glass Bottle 1 for hairline cracks, remove cap, and soak in warm soapy water to lift the label.",
          cut_or_action_label: isAr ? "تنظيف Glass Bottle 1" : "Clean & de-label Glass Bottle 1",
        },
        {
          step_number: 2,
          card_type: "cut_prep",
          title: isAr ? "قياس وقص طوق الجوت" : "Measure & Cut Woven Neck Collar",
          target_items: ["Glass Bottle 1"],
          instruction: isAr
            ? "اقطع ٣٢ سم من خيط الجوت أو الشريط القماشي دون قطع الزجاج."
            : "Cut a 32 cm length of natural twine or linen ribbon to wrap around the neck of Glass Bottle 1.",
          cut_or_action_label: isAr ? "قص خيط ٣٢ سم لطوق ١٨ سم" : "Cut 32 cm cord at 18 cm neck",
        },
        {
          step_number: 3,
          card_type: "assembly",
          title: isAr ? "لف الطوق وإدخال إضاءة LED" : "Wrap Collar & Insert LED / Reeds",
          target_items: ["Glass Bottle 1"],
          instruction: isAr
            ? "لف ١٤ لفة متراصة حول عنق Glass Bottle 1 وأدخل سلك الإضاءة LED."
            : "Wind 14 tight coils around the shoulder of Glass Bottle 1 and seat the warm LED cork.",
          cut_or_action_label: isAr ? "تثبيت الطوق وإدخال الإضاءة" : "Wrap neck collar + seat LED cork",
        },
        {
          step_number: 4,
          card_type: "final",
          title: isAr ? "فحص الأمان والعرض النهائي" : "Final Safety Check & Placement",
          target_items: ["Glass Bottle 1"],
          instruction: isAr
            ? "تأكد من استخدام إضاءة LED منخفضة الحرارة وضع القطعة على سطح مستوٍ."
            : "Verify low-heat LED operation only and display on a flat shelf or balcony table.",
          cut_or_action_label: isAr ? "مصباح LED آمن وجاهز" : "LED-safe ambient vessel complete",
        },
      ],
      finishing_tips: isAr
        ? [
            "امسح الزجاج بقطرة خل أبيض للحصول على لمعان نقي خالٍ من الآثار.",
            "ثبّت طرف خيط الجوت بنقطة غراء شفافة أسفل اللفة الأخيرة لإخفاء العقدة.",
            "أضف طوقاً معدنياً بسيطاً أو شريط كتان لإبراز الطابع المعماري.",
          ]
        : [
            "Polish the exterior glass with white vinegar for crystal-clear refraction.",
            "Tuck the twine tail underneath the final two coils with a pin-drop of clear glue for a knotless finish.",
            "Pair with warm 2700K micro-LEDs and neutral linen accents for soft ambient shadows.",
          ],
      best_finish_prompt:
        chosenIdea?.visual_prompt ||
        "Luxury minimalist studio photo of an upcycled glass olive bottle table lamp with brushed brass neck collar and warm linen shade on a cool off-white pedestal",
      sourceMaterial: "Clear Soda-Lime Glass",
      toolLevel,
      goal,
      previewImage: chosenIdea?.fallback_image || sample.image,
      createdAt: isAr ? "الآن" : "Just now",
    };
  }

  return {
    id: `bp-${Date.now()}`,
    project_title:
      chosenIdea?.title ||
      (isAr ? "منظم مكتب وكابلات معياري" : "Kraft-Wrapped Desk Caddy"),
    difficulty: "Easy",
    estimated_time_min: toolLevel === "Scissors Only" ? 12 : 16,
    safety_status: {
      is_safe: true,
      badge: isAr ? "آمن للاستخدام غير الغذائي" : "Safe for non-food use",
      warning: isAr
        ? "البلاستيك PET #1 آمن للتنظيم الجاف. غلّف الحواف المقصوصة بشريط أو ورق كرافت."
        : "PET #1 is safe for dry desk organization. Smooth rim edges with folded collar and kraft wrap.",
    },
    items_detected: [
      {
        id: "item-1",
        label: "Bottle 1",
        material: "Clear PET #1 Plastic",
        dimensions_cm: "Ø 8.8 × 29.0 cm",
        estimated_weight_g: 450,
      },
    ],
    impact_metrics: {
      waste_diverted_g: 450,
      co2_prevented_g: 1200,
      estimated_value_saved_egp: 190,
    },
    tools_required:
      toolLevel === "Scissors Only"
        ? [isAr ? "مقص حاد" : "Sharp Scissors", isAr ? "قلم تحديد" : "Marker Pen"]
        : [isAr ? "مقص حاد" : "Sharp Scissors", isAr ? "غراء شفاف" : "Clear Craft Glue", isAr ? "ورق كرافت" : "Kraft Paper"],
    steps: [
      {
        step_number: 1,
        card_type: "inventory",
        title: isAr ? "جرد وضبط مقاس الزجاجة" : "Inventory & Dimension Calibration",
        target_items: ["Bottle 1"],
        instruction: isAr
          ? "اغسل Bottle 1 جيداً وأزل الملصق، ثم حدد ارتفاع ١٣.٥ سم من القاعدة."
          : "Rinse Bottle 1 thoroughly, remove the label, and mark 13.5 cm up from the base.",
        cut_or_action_label: isAr ? "تحديد ١٣.٥ سم على Bottle 1" : "Prep & mark Bottle 1 at 13.5 cm",
      },
      {
        step_number: 2,
        card_type: "cut_prep",
        title: isAr ? "قص القاعدة وفتحات الكابلات" : "Cut Base Cup & Cable Relief Slots",
        target_items: ["Bottle 1"],
        instruction: isAr
          ? "اقطع Bottle 1 على ارتفاع ١٣.٥ سم، ثم اصنع فتحتين أماميتين بمقاس ١.٤×٢.٨ سم لمرور الكابلات."
          : "Cut Bottle 1 cleanly at 13.5 cm from the base, then carve two 1.4×2.8 cm U-notches along the front rim.",
        cut_or_action_label: isAr ? "قص Bottle 1 عند ١٣.٥ سم + فتحتين" : "Cut Bottle 1 at 13.5 cm from base",
      },
      {
        step_number: 3,
        card_type: "assembly",
        title: isAr ? "تثبيت الطوق العلوي والفاصل" : "Insert Collar Ring & Divider Fin",
        target_items: ["Bottle 1"],
        instruction: isAr
          ? "اثنِ طوقاً بسمك ٥ سم فوق الحافة لتنعيمها ثم ثبّت الفاصل الداخلي عمودياً داخل Bottle 1."
          : "Fold a 5 cm collar ring over the cut rim for smooth edges and slide the divider fin vertically inside Bottle 1.",
        cut_or_action_label: isAr ? "تثبيت الطوق والفاصل داخل Bottle 1" : "Lock collar rim + divider on Bottle 1",
      },
      {
        step_number: 4,
        card_type: "final",
        title: isAr ? "الفحص النهائي والتنسيق" : "Rim Smoothness Check & Desk Setup",
        target_items: ["Bottle 1"],
        instruction: isAr
          ? "تأكد من تغطية كل الحواف المقصوصة ورتب الأقلام وكابلات الشحن بأناقة."
          : "Check that all cut edges on Bottle 1 are covered and styled before organizing pens and cables.",
        cut_or_action_label: isAr ? "منظم المكتب جاهز وآمن" : "Desk Caddy ready • Safe non-food use",
      },
    ],
    finishing_tips: isAr
      ? [
          "لف الجسم الخارجي بورق كرافت غير لامع أو قماش كتان لإخفاء البلاستيك الشفاف بالكامل.",
          "غلّف الحافة العلوية بشريط واصق بلون أخضر داكن أو خيط جوت رفيع.",
          "ضع قطعة لباد أو فلين رقيقة في القاعدة الداخلية لمنع انزلاق الأقلام.",
        ]
      : [
          "Wrap the cylinder exterior with matte kraft paper or woven cotton canvas so it never reads as raw plastic.",
          "Bind the top rim with matte dark-teal washi tape or fine braided jute twine.",
          "Drop a thin cork or felt disk at the inner base to dampen pen clatter and add weight.",
        ],
    best_finish_prompt:
      chosenIdea?.visual_prompt ||
      "Luxury minimalist studio photograph of an upcycled cylindrical desk pen and cable organizer wrapped smoothly in matte kraft paper and teal linen trim holding sleek pens on a cool off-white pedestal",
    sourceMaterial: "Clear PET #1 Plastic",
    toolLevel,
    goal,
    previewImage: chosenIdea?.fallback_image || sample.image,
    createdAt: isAr ? "الآن" : "Just now",
  };
}

export const INITIAL_ACTIVITY_BLUEPRINTS: BlueprintPlan[] = [
  buildMockFallbackBlueprint(
    SAMPLE_MATERIALS[0],
    "Scissors + Glue",
    "Home Organizer"
  ),
  {
    ...buildMockFallbackBlueprint(
      SAMPLE_MATERIALS[1],
      "Scissors Only",
      "Home Organizer"
    ),
    id: "bp-seed-2",
    createdAt: "Yesterday",
  },
  {
    ...buildMockFallbackBlueprint(SAMPLE_MATERIALS[2], "Scissors + Glue", "Decor"),
    id: "bp-seed-3",
    createdAt: "3 days ago",
  },
];

export const INITIAL_MARKET_ITEMS: MarketItem[] = [
  {
    id: "mkt-1",
    title: "Emerald Glass Ribbed Table Lamp",
    priceEgp: 780,
    quantity: 1,
    city: "Zamalek, Cairo",
    distanceKm: 2.4,
    category: "Decor",
    condition: "Studio Edition",
    description:
      "Handcrafted table lamp upcycled from a salvaged emerald soda-lime bottle, fitted with a brushed brass collar, braided linen cord, and warm 2700K LED bulb.",
    image: "/images/market-glass-lamp.jpg",
    sellerName: "Nour El-Din",
    sellerRole: "Circular Lighting Artisan",
    sellerVerified: true,
    sellerWhatsapp: "201001234567",
    featured: true,
  },
  {
    id: "mkt-2",
    title: "Indigo Denim & Beech Desk Caddy",
    priceEgp: 420,
    quantity: 3,
    city: "Maadi, Cairo",
    distanceKm: 4.1,
    category: "Organizers",
    condition: "Handcrafted",
    description:
      "Structured desk organizer stitched from post-consumer Cairo denim offcuts with reclaimed beechwood dividers for notebooks, pens, and tablets.",
    image: "/images/market-denim-organizer.jpg",
    sellerName: "Salma Mansour",
    sellerRole: "Textile Upcycler",
    sellerVerified: true,
    sellerWhatsapp: "201119876543",
    featured: true,
  },
  {
    id: "mkt-3",
    title: "Slotted Kraft Laptop & Tablet Stand",
    priceEgp: 290,
    quantity: 5,
    city: "New Cairo",
    distanceKm: 8.6,
    category: "Organizers",
    condition: "Studio Edition",
    description:
      "Precision laser-scored from 5-ply industrial corrugated kraft board with sealed dark-teal edge trim. Supports up to 3.2 kg and folds completely flat.",
    image: "/images/market-kraft-stand.jpg",
    sellerName: "Kareem Atelier",
    sellerRole: "Paper Architecture Lab",
    sellerVerified: true,
    sellerWhatsapp: "201223344556",
  },
  {
    id: "mkt-4",
    title: "Mediterranean Bottle Vase Trio",
    priceEgp: 540,
    quantity: 2,
    city: "Smouha, Alexandria",
    distanceKm: 12.0,
    category: "Decor",
    condition: "Handcrafted",
    description:
      "Three diamond-cut and fire-polished vases reclaimed from local hospitality glass waste in Alexandria. Comes with dried olive and eucalyptus stems.",
    image: "/images/market-glass-vases.jpg",
    sellerName: "Youssef Farouk",
    sellerRole: "Alexandria Glass Collective",
    sellerVerified: true,
    sellerWhatsapp: "201098765432",
  },
  {
    id: "mkt-5",
    title: "Patchwork Indigo Utility Tote",
    priceEgp: 650,
    quantity: 1,
    city: "Sheikh Zayed",
    distanceKm: 14.5,
    category: "Fashion",
    condition: "Like New",
    description:
      "Heavyweight architectural tote assembled from 4 pairs of salvaged denim and deadstock cotton canvas lining with reinforced shoulder straps.",
    image: "/images/market-denim-tote.jpg",
    sellerName: "Hana El-Sherif",
    sellerRole: "Slow Fashion Maker",
    sellerVerified: true,
    sellerWhatsapp: "201554433221",
    featured: true,
  },
  {
    id: "mkt-6",
    title: "Woven Polymer & Palm Storage Set",
    priceEgp: 490,
    quantity: 4,
    city: "Maadi, Cairo",
    distanceKm: 3.7,
    category: "Organizers",
    condition: "Handcrafted",
    description:
      "Set of two nested cylindrical baskets hand-woven from sterilized HDPE bottle strips blended with Upper Egypt palm fiber.",
    image: "/images/market-woven-baskets.jpg",
    sellerName: "Amina & Co.",
    sellerRole: "Heritage Circular Craft",
    sellerVerified: true,
    sellerWhatsapp: "201023456789",
  },
];

export const ECO_BRANDS: EcoBrand[] = [
  {
    id: "brand-1",
    name: "Reform Studio Cairo",
    nameAr: "ريفورم ستوديو القاهرة",
    city: "Zamalek, Cairo",
    cityAr: "الزمالك، القاهرة",
    country: "Egypt",
    countryAr: "مصر",
    category: "Homeware",
    tagline:
      "Transforming post-consumer plastic bags into architectural woven textiles and bespoke home accents.",
    taglineAr:
      "تحويل أكياس البلاستيك المستهلكة إلى منسوجات معمارية منسوجة وقطع ديكور منزلية مميزة.",
    materialsUsed: ["HDPE Plastic Bags", "Cotton Loom Offcuts"],
    materialsUsedAr: ["أكياس بلاستيك HDPE", "بقايا نسيج قطني"],
    acceptsDropOff: true,
    acceptsMaterialsNote: "Accepts clean sorted plastic bags",
    acceptsMaterialsNoteAr: "تستقبل أكياس البلاستيك النظيفة والمفروزة",
    dropOffHoursAr: "الثلاثاء – الأحد، ١٠ ص – ٧ م",
    carbonSavedBadge: "-4.8 kg CO₂ / piece",
    carbonSavedValue: "-4.8 kg CO₂",
    carbonSavedUnitAr: "/ قطعة",
    address: "14 Brazil St, Zamalek, Cairo",
    addressAr: "١٤ شارع البرازيل، الزمالك، القاهرة",
    website: "https://example.com/reform-cairo",
    image: "/images/brands/reform-cairo.jpg",
  },
  {
    id: "brand-2",
    name: "NileWeave Apparel",
    nameAr: "نايل ويف للملابس المستدامة",
    city: "Maadi, Cairo",
    cityAr: "المعادي، القاهرة",
    country: "Egypt",
    countryAr: "مصر",
    category: "Clothing",
    tagline:
      "Zero-waste contemporary outerwear and utility bags tailored from Egyptian garment factory deadstock.",
    taglineAr:
      "ملابس خارجية عصرية وحقائب عملية بلا هدر مصنوعة من بقايا أقمشة مصانع الملابس المصرية.",
    materialsUsed: ["Recycled Denim", "Organic Cotton Scraps"],
    materialsUsedAr: ["دنيم معاد تدويره", "قصاصات قطن عضوي"],
    acceptsDropOff: true,
    acceptsMaterialsNote: "Accepts worn 100% cotton denim",
    acceptsMaterialsNoteAr: "تستقبل الدنيم القطني المستعمل النظيف",
    dropOffHoursAr: "الثلاثاء – الأحد، ١٠ ص – ٧ م",
    carbonSavedBadge: "-6.2 kg CO₂ / garment",
    carbonSavedValue: "-6.2 kg CO₂",
    carbonSavedUnitAr: "/ قطعة ملابس",
    address: "Road 9, Maadi, Cairo",
    addressAr: "شارع ٩، المعادي، القاهرة",
    website: "https://example.com/nileweave",
    image: "/images/brands/nileweave.jpg",
  },
  {
    id: "brand-3",
    name: "Dunes & Kraft",
    nameAr: "ديونز آند كرافت",
    city: "6th of October",
    cityAr: "٦ أكتوبر",
    country: "Egypt",
    countryAr: "مصر",
    category: "Packaging",
    tagline:
      "Molded pulp and honeycomb corrugated mailers engineered from agricultural rice straw and recovered cardboard.",
    taglineAr:
      "عبوات شحن كرتونية مصممة من لب قش الأرز الزراعي والكرتون المعاد تدويره.",
    materialsUsed: ["Rice Straw Pulp", "Recovered Kraft"],
    materialsUsedAr: ["لب قش الأرز", "كرتون كرافت مسترجع"],
    acceptsDropOff: true,
    acceptsMaterialsNote: "Accepts clean flattened shipping boxes",
    acceptsMaterialsNoteAr: "تستقبل صناديق الشحن النظيفة والمسطحة",
    dropOffHoursAr: "الأحد – الخميس، ٩ ص – ٥ م",
    carbonSavedBadge: "-2.9 kg CO₂ / batch",
    carbonSavedValue: "-2.9 kg CO₂",
    carbonSavedUnitAr: "/ دفعة",
    address: "Industrial Zone 3, 6th of October",
    addressAr: "المنطقة الصناعية ٣، مدينة ٦ أكتوبر",
    website: "https://example.com/dunes-kraft",
    image: "/images/brands/dunes-kraft.jpg",
  },
  {
    id: "brand-4",
    name: "Qahira Glassworks",
    nameAr: "قاهرة للزجاج المعاد تشكيله",
    city: "Smouha, Alexandria",
    cityAr: "سموحة، الإسكندرية",
    country: "Egypt",
    countryAr: "مصر",
    category: "Homeware",
    tagline:
      "Mouth-blown tableware and pendant fixtures melted exclusively from hospitality glass collected across the Nile Delta.",
    taglineAr:
      "أدوات مائدة ومعلقات إضاءة منفوخة يدوياً من زجاج الفنادق والمطاعم المجمع في الدلتا.",
    materialsUsed: ["Reclaimed Glass Bottles", "Recycled Brass"],
    materialsUsedAr: ["زجاجات زجاجية مسترجعة", "نحاس معاد تدويره"],
    acceptsDropOff: true,
    acceptsMaterialsNote: "Accepts clear & emerald glass bottles",
    acceptsMaterialsNoteAr: "تستقبل الزجاجات الشفافة والخضراء النظيفة",
    dropOffHoursAr: "الثلاثاء – الأحد، ١٠ ص – ٧ م",
    carbonSavedBadge: "-3.4 kg CO₂ / set",
    carbonSavedValue: "-3.4 kg CO₂",
    carbonSavedUnitAr: "/ طقم",
    address: "28 Fawzi Moaz St, Alexandria",
    addressAr: "٢٨ شارع فوزي معاذ، سموحة، الإسكندرية",
    website: "https://example.com/qahira-glass",
    image: "/images/brands/qahira-glass.jpg",
  },
  {
    id: "brand-5",
    name: "Cedar & Loop",
    nameAr: "سيدار آند لوب",
    city: "Amman",
    cityAr: "عمّان",
    country: "Jordan",
    countryAr: "الأردن",
    category: "Packaging",
    tagline:
      "Compostable olive-pomace packaging films and refill pouches designed for regional skincare and pantry brands.",
    taglineAr:
      "أغلفة تغليف قابلة للتحلل من تفل الزيتون وأكياس إعادة تعبئة لعلامات العناية والمطبخ.",
    materialsUsed: ["Olive Pomace Bio-Resin", "FSC Recycled Paper"],
    materialsUsedAr: ["راتنج حيوي من تفل الزيتون", "ورق FSC معاد تدويره"],
    acceptsDropOff: false,
    acceptsMaterialsNote: "Partner drop-off in Cairo & Amman",
    acceptsMaterialsNoteAr: "نقاط تسليم شريكة في القاهرة وعمّان",
    dropOffHoursAr: "الإثنين – الجمعة، ١٠ ص – ٦ م",
    carbonSavedBadge: "-3.1 kg CO₂ / 100 units",
    carbonSavedValue: "-3.1 kg CO₂",
    carbonSavedUnitAr: "/ ١٠٠ وحدة",
    address: "King Hussein Business Park, Amman",
    addressAr: "مجمع الملك حسين للأعمال، عمّان",
    website: "https://example.com/cedar-loop",
    image: "/images/brands/cedar-loop.jpg",
  },
  {
    id: "brand-6",
    name: "Oasis Loom",
    nameAr: "أوازيس لوم",
    city: "El Gouna",
    cityAr: "الجونة",
    country: "Egypt",
    countryAr: "مصر",
    category: "Clothing",
    tagline:
      "Resort capsules spun from Red Sea recovered marine nylon and upcycled hotel linens.",
    taglineAr:
      "أزياء منتجعات منسوجة من نايلون بحري مسترجع من البحر الأحمر وبياضات فنادق معاد تدويرها.",
    materialsUsed: ["Recovered Marine Nylon", "Upcycled Linen"],
    materialsUsedAr: ["نايلون بحري مسترجع", "كتان معاد تدويره"],
    acceptsDropOff: true,
    acceptsMaterialsNote: "Accepts clean linen & cotton textiles",
    acceptsMaterialsNoteAr: "تستقبل المنسوجات القطنية والكتانية النظيفة",
    dropOffHoursAr: "يومياً، ١٠ ص – ٨ م",
    carbonSavedBadge: "-5.1 kg CO₂ / piece",
    carbonSavedValue: "-5.1 kg CO₂",
    carbonSavedUnitAr: "/ قطعة",
    address: "Abu Tig Marina, El Gouna",
    addressAr: "مارينا أبو تيج، الجونة",
    website: "https://example.com/oasis-loom",
    image: "/images/brands/oasis-loom.jpg",
  },
];

export const INITIAL_IMPACT_ACTIVITIES: ImpactActivity[] = [
  {
    id: "act-1",
    kind: "blueprint",
    title: "Completed Kraft-Wrapped Desk Caddy",
    subtitle: "Saved 450g plastic from landfill • Studio Blueprint",
    timeAgo: "2h ago",
    metricBadge: "+1.2 kg CO₂",
    blueprintId: INITIAL_ACTIVITY_BLUEPRINTS[0].id,
  },
  {
    id: "act-2",
    kind: "bookmark",
    title: "Bookmarked Emerald Glass Table Lamp",
    subtitle: "Zamalek, Cairo • 780 EGP",
    timeAgo: "Yesterday",
    metricBadge: "Saved",
    marketItemId: "mkt-1",
  },
  {
    id: "act-3",
    kind: "blueprint",
    title: "Built Slotted Kraft Tablet Cradle",
    subtitle: "Saved 620g corrugated cardboard • 15 mins",
    timeAgo: "3 days ago",
    metricBadge: "+1.65 kg CO₂",
    blueprintId: "bp-seed-2",
  },
  {
    id: "act-4",
    kind: "market",
    title: "Indigo Denim & Beech Desk Caddy",
    subtitle: "Local maker pickup • Maadi, Cairo",
    timeAgo: "5 days ago",
    metricBadge: "420 EGP",
    marketItemId: "mkt-2",
  },
];
