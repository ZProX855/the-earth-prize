export const BUILD_REWARD_POINTS = 100;
export const PRIZE_UNLOCK_POINTS = 2000;

export const REWARDS_STORAGE_KEY = "circular_rewards_state_v1";

export interface PrizeCatalogItem {
  id: string;
  brand: string;
  title: string;
  titleAr: string;
  discountBadge: string;
  discountBadgeAr: string;
  category: string;
  categoryAr: string;
  description: string;
  descriptionAr: string;
  pointCost: number;
  accentBg: string;
  accentText: string;
  mockCodePrefix: string;
  validNote: string;
  validNoteAr: string;
}

export interface RedeemedPrizeRecord {
  prizeId: string;
  code: string;
  redeemedAt: string;
}

export interface RewardHistoryEntry {
  id: string;
  kind: "earn" | "redeem";
  label: string;
  pointsDelta: number;
  createdAt: string;
}

export interface RewardsState {
  points: number;
  rewardedBuildKeys: string[];
  redeemedPrizes: Record<string, RedeemedPrizeRecord>;
  history: RewardHistoryEntry[];
}

export const MOCK_PRIZES: PrizeCatalogItem[] = [
  {
    id: "prize-cairo-coffee",
    brand: "Cairo Coffee Collective",
    title: "Organic Coffee & Bakery Voucher",
    titleAr: "قسيمة قهوة عضوية ومخبوزات",
    discountBadge: "20% Off",
    discountBadgeAr: "خصم ٢٠٪",
    category: "Café",
    categoryAr: "مقهى",
    description: "Valid on specialty pour-overs, iced brews, and plant-based bakes across Cairo.",
    descriptionAr: "صالحة على القهوة المختصة والمشروبات الباردة والمخبوزات النباتية في القاهرة.",
    pointCost: PRIZE_UNLOCK_POINTS,
    accentBg: "from-[#114B5F] to-[#119DA4]",
    accentText: "text-[#C9FFE2]",
    mockCodePrefix: "CCC-ECO20",
    validNote: "Bring your own cup for a bonus stamp",
    validNoteAr: "أحضر كوبك القابل لإعادة الاستخدام لختم إضافي",
  },
  {
    id: "prize-nileweave",
    brand: "NileWeave Studio",
    title: "Recycled Denim Workshop Credit",
    titleAr: "رصيد متجر نيل ويف للدنيم المعاد تدويره",
    discountBadge: "150 EGP Off",
    discountBadgeAr: "خصم ١٥٠ ج.م",
    category: "Fashion",
    categoryAr: "أزياء",
    description: "Redeem on upcycled totes, denim aprons, and local maker accessories.",
    descriptionAr: "استبدله بحقائب وإكسسوارات ومريول عمل من الدنيم المعاد تدويره محلياً.",
    pointCost: PRIZE_UNLOCK_POINTS,
    accentBg: "from-[#214E34] to-[#49974E]",
    accentText: "text-[#C9FFE2]",
    mockCodePrefix: "NWS-150",
    validNote: "Valid in-store (Maadi) or online",
    validNoteAr: "صالح بالمتجر (المعادي) أو أونلاين",
  },
  {
    id: "prize-papercraft",
    brand: "Papercraft Supply Co.",
    title: "Eco Craft & Cutting Tools Pass",
    titleAr: "خصم أدوات الحرف والخامات البيئية",
    discountBadge: "25% Off",
    discountBadgeAr: "خصم ٢٥٪",
    category: "Craft Supplies",
    categoryAr: "أدوات حرفية",
    description: "Save on kraft boards, linen tape, non-toxic wood glue, and precision rulers.",
    descriptionAr: "وفر على ألواح الكرافت وشريط الكتان والغراء الآمن ومسطرة القياس الدقيقة.",
    pointCost: PRIZE_UNLOCK_POINTS,
    accentBg: "from-[#116466] to-[#119DA4]",
    accentText: "text-white",
    mockCodePrefix: "PCS-25DIY",
    validNote: "Applies to orders over 200 EGP",
    validNoteAr: "ساري على الطلبات فوق ٢٠٠ ج.م",
  },
  {
    id: "prize-greenbean",
    brand: "GreenBean Refill",
    title: "Zero-Waste Pantry Refill Credit",
    titleAr: "رصيد إعادة تعبئة المنتجات الغذائية",
    discountBadge: "100 EGP Off",
    discountBadgeAr: "خصم ١٠٠ ج.م",
    category: "Zero-Waste",
    categoryAr: "بلا نفايات",
    description: "Refill grains, loose-leaf teas, herbs, and eco soaps in your own clean jars.",
    descriptionAr: "أعد تعبئة الحبوب والشاي والأعشاب والصابون الصديق للبيئة في برطماناتك.",
    pointCost: PRIZE_UNLOCK_POINTS,
    accentBg: "from-[#2D6A4F] to-[#49974E]",
    accentText: "text-[#C9FFE2]",
    mockCodePrefix: "GBR-100",
    validNote: "Valid across Zamalek & New Cairo",
    validNoteAr: "صالح في الزمالك والقاهرة الجديدة",
  },
  {
    id: "prize-qahira-glass",
    brand: "Qahira Glassworks",
    title: "Handblown Recycled Glass Coupon",
    titleAr: "قسيمة زجاج معاد تدويره يدوي الصنع",
    discountBadge: "200 EGP Off",
    discountBadgeAr: "خصم ٢٠٠ ج.م",
    category: "Homeware",
    categoryAr: "أدوات منزلية",
    description: "Discount on tumblers, carafes, and vases shaped from salvaged glass bottles.",
    descriptionAr: "خصم على الأكواب والأباريق والمزهريات المصنوعة من زجاج معاد تشكيله.",
    pointCost: PRIZE_UNLOCK_POINTS,
    accentBg: "from-[#114B5F] to-[#2B6E7F]",
    accentText: "text-[#C9FFE2]",
    mockCodePrefix: "QGW-200",
    validNote: "Single voucher per studio purchase",
    validNoteAr: "قسيمة واحدة لكل عملية شراء",
  },
  {
    id: "prize-oasis-botanicals",
    brand: "Oasis Botanicals",
    title: "Balcony Herb Seed Starter Kit",
    titleAr: "طقم بذور أعشاب الشرفة المنزلية",
    discountBadge: "Free Kit",
    discountBadgeAr: "طقم مجاني",
    category: "Gardening",
    categoryAr: "زراعة",
    description: "Organic basil, mint, and microgreen seeds with peat-free starter soil pack.",
    descriptionAr: "بذور ريحان ونعناع وخضار صغيرة عضوية مع تربة خفيفة خالية من الخث.",
    pointCost: PRIZE_UNLOCK_POINTS,
    accentBg: "from-[#386641] to-[#49974E]",
    accentText: "text-[#C9FFE2]",
    mockCodePrefix: "OAB-KIT",
    validNote: "Pickup or free local shipping",
    validNoteAr: "استلام محلي أو شحن مجاني",
  },
];

const DEFAULT_REWARDS_STATE: RewardsState = {
  points: 0,
  rewardedBuildKeys: [],
  redeemedPrizes: {},
  history: [],
};

/**
 * Generates a stable key identifying a specific blueprint so the same build
 * cannot be rewarded repeatedly for infinite points.
 */
export function getBuildRewardKey(plan: {
  id?: string;
  slug?: string;
  project_title?: string;
}): string {
  const cleanSlug = plan.slug?.trim().toLowerCase();
  if (cleanSlug) return `slug:${cleanSlug}`;
  const cleanId = plan.id?.trim().toLowerCase();
  if (cleanId) return `id:${cleanId}`;
  return `title:${(plan.project_title || "build").trim().toLowerCase()}`;
}

export function loadRewardsState(): RewardsState {
  if (typeof window === "undefined") return DEFAULT_REWARDS_STATE;
  try {
    const raw = window.localStorage.getItem(REWARDS_STORAGE_KEY);
    if (!raw) return DEFAULT_REWARDS_STATE;
    const parsed = JSON.parse(raw) as Partial<RewardsState>;
    return {
      points:
        typeof parsed.points === "number" && Number.isFinite(parsed.points) && parsed.points >= 0
          ? Math.round(parsed.points)
          : 0,
      rewardedBuildKeys: Array.isArray(parsed.rewardedBuildKeys)
        ? parsed.rewardedBuildKeys.filter((k): k is string => typeof k === "string")
        : [],
      redeemedPrizes:
        parsed.redeemedPrizes && typeof parsed.redeemedPrizes === "object"
          ? parsed.redeemedPrizes
          : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : [],
    };
  } catch {
    return DEFAULT_REWARDS_STATE;
  }
}

function saveRewardsState(state: RewardsState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REWARDS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasBuildBeenRewarded(
  state: RewardsState,
  buildKey: string
): boolean {
  return state.rewardedBuildKeys.includes(buildKey);
}

/**
 * Awards +100 points once per unique build. Idempotent across repeated calls.
 */
export function awardBuildCompletionPoints(
  buildKey: string,
  projectTitle: string
): { state: RewardsState; awarded: boolean; delta: number } {
  const current = loadRewardsState();
  if (current.rewardedBuildKeys.includes(buildKey)) {
    return { state: current, awarded: false, delta: 0 };
  }

  const nextState: RewardsState = {
    ...current,
    points: current.points + BUILD_REWARD_POINTS,
    rewardedBuildKeys: [buildKey, ...current.rewardedBuildKeys],
    history: [
      {
        id: `rew-${Date.now()}`,
        kind: "earn" as const,
        label: projectTitle,
        pointsDelta: BUILD_REWARD_POINTS,
        createdAt: new Date().toISOString(),
      },
      ...current.history,
    ].slice(0, 30),
  };

  saveRewardsState(nextState);
  return { state: nextState, awarded: true, delta: BUILD_REWARD_POINTS };
}

function generateMockRedeemCode(prefix: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${suffix}`;
}

/**
 * Redeems a single prize when the user has >= 2,000 points and has not
 * already redeemed that same prize.
 */
export function redeemPrize(prizeId: string): {
  ok: boolean;
  error?: "not_found" | "already_redeemed" | "insufficient_points";
  state: RewardsState;
  record?: RedeemedPrizeRecord;
} {
  const current = loadRewardsState();
  const prize = MOCK_PRIZES.find((p) => p.id === prizeId);
  if (!prize) {
    return { ok: false, error: "not_found", state: current };
  }
  if (current.redeemedPrizes[prizeId]) {
    return {
      ok: false,
      error: "already_redeemed",
      state: current,
      record: current.redeemedPrizes[prizeId],
    };
  }
  if (current.points < prize.pointCost) {
    return { ok: false, error: "insufficient_points", state: current };
  }

  const record: RedeemedPrizeRecord = {
    prizeId,
    code: generateMockRedeemCode(prize.mockCodePrefix),
    redeemedAt: new Date().toISOString(),
  };

  const nextState: RewardsState = {
    ...current,
    points: current.points - prize.pointCost,
    redeemedPrizes: {
      ...current.redeemedPrizes,
      [prizeId]: record,
    },
    history: [
      {
        id: `rdm-${Date.now()}`,
        kind: "redeem" as const,
        label: prize.brand,
        pointsDelta: -prize.pointCost,
        createdAt: record.redeemedAt,
      },
      ...current.history,
    ].slice(0, 30),
  };

  saveRewardsState(nextState);
  return { ok: true, state: nextState, record };
}
