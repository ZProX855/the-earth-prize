import type { DetectedWasteItem } from "@/types/studio";

export const EGYPTIAN_1_EGP_COIN_MM = 25.0;
export const EGYPTIAN_1_EGP_COIN_CM = 2.5;
export const STANDARD_CARD_WIDTH_CM = 8.5;
export const STANDARD_CARD_HEIGHT_CM = 5.4;

export interface RawCalibrationPayload {
  reference_type?: string;
  coin_diameter_px?: number;
  card_width_px?: number;
  object_bbox_px?: {
    w?: number;
    h?: number;
  };
  width_cm?: number;
  length_cm?: number;
  height_cm?: number;
}

export interface CalibratedObjectMetrics {
  referenceDetected: "egp_1_coin" | "card" | "estimated";
  widthCm: number;
  lengthCm: number;
  heightCm: number;
  maxSpanCm: number;
  minSpanCm: number;
  summaryText: string;
}

function roundToOneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Computes real-world object dimensions (in cm) from the reference coin's
 * pixel diameter (`Egyptian 1 EGP coin = 25.0 mm`) or reference card (`8.5 x 5.4 cm`),
 * then syncs calibrated dimensions back into detected waste items.
 */
export function calibrateDetectedItemsFromCoin(
  items: DetectedWasteItem[],
  rawCalibration?: RawCalibrationPayload
): {
  items: DetectedWasteItem[];
  calibrated: CalibratedObjectMetrics | null;
} {
  if (items.length === 0) {
    return { items, calibrated: null };
  }

  let cmPerPx = 0;
  let referenceDetected: CalibratedObjectMetrics["referenceDetected"] = "estimated";

  const coinPx = Number(rawCalibration?.coin_diameter_px);
  const cardPx = Number(rawCalibration?.card_width_px);
  const bboxW = Number(rawCalibration?.object_bbox_px?.w);
  const bboxH = Number(rawCalibration?.object_bbox_px?.h);

  if (Number.isFinite(coinPx) && coinPx > 8) {
    cmPerPx = EGYPTIAN_1_EGP_COIN_CM / coinPx;
    referenceDetected = "egp_1_coin";
  } else if (Number.isFinite(cardPx) && cardPx > 12) {
    cmPerPx = STANDARD_CARD_WIDTH_CM / cardPx;
    referenceDetected = "card";
  }

  const ratioWidthCm =
    cmPerPx > 0 && Number.isFinite(bboxW) && bboxW > 0
      ? roundToOneDecimal(bboxW * cmPerPx)
      : Number.isFinite(Number(rawCalibration?.width_cm)) &&
          Number(rawCalibration?.width_cm) > 0
        ? roundToOneDecimal(Number(rawCalibration?.width_cm))
        : undefined;

  const ratioLengthCm =
    cmPerPx > 0 && Number.isFinite(bboxH) && bboxH > 0
      ? roundToOneDecimal(bboxH * cmPerPx)
      : Number.isFinite(Number(rawCalibration?.length_cm)) &&
          Number(rawCalibration?.length_cm) > 0
        ? roundToOneDecimal(Number(rawCalibration?.length_cm))
        : undefined;

  const modelHeightCm =
    Number.isFinite(Number(rawCalibration?.height_cm)) &&
    Number(rawCalibration?.height_cm) > 0
      ? roundToOneDecimal(Number(rawCalibration?.height_cm))
      : undefined;

  const primary = items[0];
  const fallbackW = primary.width_cm && primary.width_cm > 0 ? primary.width_cm : 9.0;
  const fallbackL = primary.height_cm && primary.height_cm > 0 ? primary.height_cm : 11.5;
  const fallbackH = primary.depth_cm && primary.depth_cm > 0 ? primary.depth_cm : 2.5;

  const finalW = ratioWidthCm ?? fallbackW;
  const finalL = ratioLengthCm ?? fallbackL;
  const finalH = modelHeightCm ?? fallbackH;

  const syncedItems = items.map((item, idx) => {
    if (idx !== 0) return item;
    const w = item.width_cm && ratioWidthCm === undefined ? item.width_cm : finalW;
    const l = item.height_cm && ratioLengthCm === undefined ? item.height_cm : finalL;
    const d = item.depth_cm ?? finalH;
    const dimText =
      d && item.visual_profile === "food_tray"
        ? `${roundToOneDecimal(w)} × ${roundToOneDecimal(l)} × ${roundToOneDecimal(d)} cm`
        : `${roundToOneDecimal(w)} × ${roundToOneDecimal(l)} cm`;
    return {
      ...item,
      width_cm: roundToOneDecimal(w),
      height_cm: roundToOneDecimal(l),
      depth_cm: roundToOneDecimal(d),
      dimensions_cm: dimText,
    };
  });

  const lead = syncedItems[0];
  const wCm = lead.width_cm ?? finalW;
  const lCm = lead.height_cm ?? finalL;
  const hCm = lead.depth_cm ?? finalH;

  const maxSpanCm = Math.max(wCm, lCm);
  const minSpanCm = Math.min(wCm, lCm);

  return {
    items: syncedItems,
    calibrated: {
      referenceDetected,
      widthCm: wCm,
      lengthCm: lCm,
      heightCm: hCm,
      maxSpanCm,
      minSpanCm,
      summaryText: `~${wCm} × ${lCm} × ${hCm} cm`,
    },
  };
}

/**
 * Extracts measured interior max/min span from detected items.
 */
export function getCalibratedBoundsCm(items: DetectedWasteItem[]): {
  maxSpanCm: number;
  minSpanCm: number;
  depthCm: number;
  summaryText: string;
} {
  let maxSpan = 0;
  let minSpan = 999;
  let depthCm = 2.5;

  for (const item of items) {
    let w = Number(item.width_cm);
    let h = Number(item.height_cm);
    let d = Number(item.depth_cm);

    if ((!Number.isFinite(w) || !Number.isFinite(h)) && item.dimensions_cm) {
      const nums = item.dimensions_cm
        .match(/\d+(?:\.\d+)?/g)
        ?.map(Number)
        .filter((n) => Number.isFinite(n) && n > 0);
      if (nums && nums.length >= 2) {
        w = nums[0];
        h = nums[1];
        if (nums[2]) d = nums[2];
      }
    }

    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      maxSpan = Math.max(maxSpan, w, h);
      minSpan = Math.min(minSpan, w, h);
    }
    if (Number.isFinite(d) && d > 0) {
      depthCm = d;
    }
  }

  if (maxSpan <= 0) {
    return {
      maxSpanCm: 18,
      minSpanCm: 12,
      depthCm: 3,
      summaryText: "",
    };
  }

  const cleanMin = minSpan < 999 ? minSpan : maxSpan;
  return {
    maxSpanCm: roundToOneDecimal(maxSpan),
    minSpanCm: roundToOneDecimal(cleanMin),
    depthCm: roundToOneDecimal(depthCm),
    summaryText: `~${roundToOneDecimal(cleanMin)} × ${roundToOneDecimal(maxSpan)} × ${roundToOneDecimal(depthCm)} cm`,
  };
}

/**
 * Physical Feasibility Gate:
 * Rejects concepts requiring objects wider/longer than the coin-calibrated container/panel.
 */
export function isPhysicallyFeasibleForItems(
  candidateText: string,
  items: DetectedWasteItem[]
): boolean {
  const bounds = getCalibratedBoundsCm(items);
  if (!bounds.summaryText) return true;

  const text = candidateText.toLowerCase();

  // Standard sunglasses fold to ~13.5–14.5 cm; reject sunglass trays under 14.5 cm!
  if (/\b(sunglass|sunglasses|eyewear|eyeglasses|glasses)\b/.test(text) && bounds.maxSpanCm < 14.5) {
    return false;
  }

  // Full laptop risers / monitor stands require >= 18 cm span
  if (/\b(laptop\s*riser|monitor\s*shelf|keyboard\s*tray|tablet\s*stand)\b/.test(text) && bounds.maxSpanCm < 17.5) {
    return false;
  }

  // Full smartphone resting flat inside a tray needs >= 15.0 cm interior length
  if (/\b(phones?\s+rest\s+flat|flat\s+phone\s+tray)\b/.test(text) && bounds.maxSpanCm < 15.0) {
    return false;
  }

  // Shallow containers (<= 3.5 cm deep) cannot support deep-rooted plants or large potted planters
  if (bounds.depthCm <= 3.5) {
    if (
      /\b(deep-?rooted|terracotta\s+pot|potted\s+plant|large\s+pot|basil\s+plant|mint\s+plant|tomato|hanging\s+planter)\b/.test(
        text
      )
    ) {
      return false;
    }
  }

  return true;
}
