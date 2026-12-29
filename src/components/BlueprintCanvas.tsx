"use client";

import { useEffect, useMemo, useRef } from "react";
import type {
  BlueprintStepCard,
  DetectedWasteItem,
  SceneAccentWrap,
  SceneObject,
  StepCardType,
} from "@/types/studio";

export type BlueprintCanvasMode = "concept" | StepCardType;

interface BlueprintCanvasProps {
  mode: BlueprintCanvasMode;
  sceneObjects?: SceneObject[];
  itemsDetected?: DetectedWasteItem[];
  step?: BlueprintStepCard;
  title?: string;
  className?: string;
}

const LOGICAL_SIZE = 1000;
const BASE_PX_PER_CM = 12;

const WRAP_PALETTE: Record<
  SceneAccentWrap,
  { fill: string; pattern: "kraft" | "linen" | "solid"; stripe: string }
> = {
  kraft: { fill: "#DFC39B", pattern: "kraft", stripe: "#C6A476" },
  linen: { fill: "#EAE5DA", pattern: "linen", stripe: "#D1CAB8" },
  teal_tape: { fill: "#119DA4", pattern: "solid", stripe: "#0E8288" },
  botanical: { fill: "#49974E", pattern: "solid", stripe: "#397D3E" },
  mint: { fill: "#C9FFE2", pattern: "solid", stripe: "#9EE9C2" },
  natural: { fill: "#E7F0EE", pattern: "solid", stripe: "#C7D8D4" },
};

function parseDimCm(dimStr: string): { w: number; h: number } {
  const nums = (dimStr.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (nums.length >= 2) {
    const sorted = [...nums].sort((a, b) => a - b);
    return {
      w: Math.max(1, sorted[0]),
      h: Math.max(1.5, sorted[sorted.length - 1]),
    };
  }
  if (nums.length === 1) {
    return { w: Math.max(1, nums[0] * 0.4), h: Math.max(2, nums[0]) };
  }
  return { w: 8.5, h: 25 };
}

function buildFallbackObjects(
  items: DetectedWasteItem[],
  step?: BlueprintStepCard
): SceneObject[] {
  const source: DetectedWasteItem[] =
    items.length > 0
      ? items
      : [
          {
            id: "default-1",
            label: "Bottle 1",
            material: "PET #1",
            dimensions_cm: "Ø 8.5 × 26 cm",
            estimated_weight_g: 420,
          },
        ];

  const cutMatch = `${step?.cut_or_action_label ?? ""} ${step?.instruction ?? ""}`.match(
    /(\d+(?:\.\d+)?)\s*cm/i
  );
  const parsedCutCm = cutMatch ? Number(cutMatch[1]) : 13;

  return source.slice(0, 6).map((item, idx) => {
    const lower = `${item.label} ${item.material}`.toLowerCase();
    const dims = parseDimCm(item.dimensions_cm);
    const type: SceneObject["type"] = /cap|lid|cork/.test(lower)
      ? "cap"
      : /straw|tube|roll|stick/.test(lower)
        ? "straw"
        : /ring|collar|cuff/.test(lower)
          ? "cut_ring"
          : /box|cardboard|kraft|carton/.test(lower)
            ? "box"
            : "bottle";

    return {
      id: item.id || `obj-${idx + 1}`,
      type,
      label: item.label,
      width_cm: type === "straw" ? 0.8 : type === "cap" ? 3.2 : dims.w,
      height_cm: type === "straw" ? 20 : type === "cap" ? 1.6 : dims.h,
      cut_height_cm: parsedCutCm,
      x: 320 + idx * 180,
      y: 520,
      rotation: 0,
      fill_color: type === "box" ? "#DFC49B" : "#E5F3F1",
      accent_wrap: idx % 2 === 0 ? "kraft" : "teal_tape",
      is_cut: step?.card_type === "assembly" || step?.card_type === "final",
    };
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawWrapDecoration(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  wrap: SceneAccentWrap
) {
  const style = WRAP_PALETTE[wrap] ?? WRAP_PALETTE.kraft;
  ctx.save();
  ctx.fillStyle = style.fill;
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fill();

  ctx.clip();
  ctx.strokeStyle = style.stripe;
  ctx.lineWidth = 1.4;
  if (style.pattern === "kraft") {
    for (let sx = x - h; sx < x + w + h; sx += 14) {
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + h * 0.45, y + h);
      ctx.stroke();
    }
  } else if (style.pattern === "linen") {
    for (let sx = x; sx < x + w; sx += 12) {
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx, y + h);
      ctx.stroke();
    }
    for (let sy = y; sy < y + h; sy += 12) {
      ctx.beginPath();
      ctx.moveTo(x, sy);
      ctx.lineTo(x + w, sy);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.strokeStyle = "#114B5F";
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.stroke();
}

function drawScaledObject(
  ctx: CanvasRenderingContext2D,
  obj: SceneObject,
  cx: number,
  cy: number,
  pxPerCm: number,
  mode: BlueprintCanvasMode
) {
  const wPx = Math.max(obj.type === "straw" ? 12 : 34, obj.width_cm * pxPerCm);
  const fullHPx = Math.max(24, obj.height_cm * pxPerCm);
  const isTrimmedBody =
    (mode === "concept" || mode === "assembly" || mode === "final") &&
    obj.is_cut &&
    obj.cut_height_cm &&
    obj.cut_height_cm < obj.height_cm;
  const hPx = isTrimmedBody
    ? Math.max(40, (obj.cut_height_cm as number) * pxPerCm)
    : fullHPx;

  const wrapKey: SceneAccentWrap = obj.accent_wrap ?? "kraft";
  const bodyTint = obj.fill_color || "#E6F4F1";

  ctx.save();
  ctx.translate(cx, cy);
  if (obj.rotation) {
    ctx.rotate((obj.rotation * Math.PI) / 180);
  }

  // Subtle floor shadow for finished/concept views
  if (mode === "concept" || mode === "final") {
    ctx.save();
    ctx.fillStyle = "rgba(17, 75, 95, 0.08)";
    ctx.beginPath();
    ctx.ellipse(0, hPx / 2 + 12, wPx * 0.56, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const left = -wPx / 2;
  const top = -hPx / 2;

  if (obj.type === "bottle") {
    const hasShoulder = !isTrimmedBody && mode !== "final";
    const shoulderH = hasShoulder ? Math.min(hPx * 0.24, wPx * 0.65) : 0;
    const neckW = wPx * 0.34;
    const capH = hasShoulder ? Math.max(14, hPx * 0.06) : 0;

    // Bottle silhouette path
    ctx.beginPath();
    if (hasShoulder) {
      ctx.moveTo(-neckW / 2, top + capH);
      ctx.lineTo(neckW / 2, top + capH);
      ctx.bezierCurveTo(
        neckW / 2,
        top + shoulderH * 0.55,
        wPx / 2,
        top + shoulderH * 0.5,
        wPx / 2,
        top + shoulderH
      );
    } else {
      ctx.moveTo(left, top + 10);
    }
    ctx.lineTo(wPx / 2, top + hPx - 14);
    ctx.quadraticCurveTo(wPx / 2, top + hPx, wPx / 2 - 14, top + hPx);
    ctx.lineTo(left + 14, top + hPx);
    ctx.quadraticCurveTo(left, top + hPx, left, top + hPx - 14);
    if (hasShoulder) {
      ctx.lineTo(left, top + shoulderH);
      ctx.bezierCurveTo(
        left,
        top + shoulderH * 0.5,
        -neckW / 2,
        top + shoulderH * 0.55,
        -neckW / 2,
        top + capH
      );
    } else {
      ctx.lineTo(left, top + 10);
    }
    ctx.closePath();

    ctx.fillStyle = bodyTint;
    ctx.fill();

    // Specular architectural highlight stripe
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(left + wPx * 0.14, top + shoulderH, wPx * 0.14, hPx);
    ctx.restore();

    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Decorative styled wrap sleeve in concept / assembly / final modes
    if (mode === "concept" || mode === "final" || mode === "assembly") {
      const sleeveTop = top + shoulderH + (hPx - shoulderH) * 0.24;
      const sleeveH = Math.max(28, (hPx - shoulderH) * 0.58);
      drawWrapDecoration(ctx, left + 2, sleeveTop, wPx - 4, sleeveH, wrapKey);
    }

    // Cap or open oval cut rim
    if (hasShoulder) {
      ctx.fillStyle = "#119DA4";
      ctx.strokeStyle = "#114B5F";
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, -neckW * 0.58, top, neckW * 1.16, capH + 4, 4);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "#C9FFE2";
      ctx.strokeStyle = "#114B5F";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, top + 10, wPx / 2, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (obj.type === "box") {
    const depth = Math.min(26, wPx * 0.18);
    // Side/Top isometric depth faces
    ctx.fillStyle = "#D2B48C";
    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left + depth, top - depth * 0.65);
    ctx.lineTo(left + wPx + depth, top - depth * 0.65);
    ctx.lineTo(left + wPx, top);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#C5A377";
    ctx.beginPath();
    ctx.moveTo(left + wPx, top);
    ctx.lineTo(left + wPx + depth, top - depth * 0.65);
    ctx.lineTo(left + wPx + depth, top + hPx - depth * 0.65);
    ctx.lineTo(left + wPx, top + hPx);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front face
    ctx.fillStyle = bodyTint === "#E6F4F1" ? "#E2C9A4" : bodyTint;
    drawRoundedRect(ctx, left, top, wPx, hPx, 6);
    ctx.fill();
    ctx.stroke();

    // Styled trim wrap on box front
    if (mode === "concept" || mode === "final" || mode === "assembly") {
      drawWrapDecoration(
        ctx,
        left + 6,
        top + hPx * 0.25,
        wPx - 12,
        Math.max(24, hPx * 0.45),
        wrapKey
      );
    }
  } else if (obj.type === "straw") {
    ctx.fillStyle = mode === "concept" || mode === "final" ? "#C9FFE2" : "#FFFFFF";
    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 2.4;
    drawRoundedRect(ctx, left, top, wPx, hPx, wPx / 2);
    ctx.fill();
    ctx.stroke();

    // Tactile accent bands
    ctx.fillStyle = "#119DA4";
    ctx.fillRect(left + 1, top + hPx * 0.16, wPx - 2, 10);
    ctx.fillRect(left + 1, top + hPx * 0.78, wPx - 2, 10);
  } else if (obj.type === "cap") {
    ctx.fillStyle = "#119DA4";
    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, left, top, wPx, hPx, 6);
    ctx.fill();
    ctx.stroke();

    // Knurling ridges
    ctx.strokeStyle = "#C9FFE2";
    ctx.lineWidth = 1.6;
    for (let rx = left + 8; rx < left + wPx - 6; rx += 8) {
      ctx.beginPath();
      ctx.moveTo(rx, top + 4);
      ctx.lineTo(rx, top + hPx - 4);
      ctx.stroke();
    }
  } else {
    // cut_ring
    drawWrapDecoration(ctx, left, top, wPx, Math.max(28, hPx * 0.4), wrapKey);
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, top, wPx / 2, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawScissorsIcon(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#119DA4";
  ctx.fillStyle = "#FFFFFF";
  ctx.lineWidth = 3;

  // Handles
  ctx.beginPath();
  ctx.arc(-14, -10, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-14, 10, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Blades
  ctx.beginPath();
  ctx.moveTo(-7, -7);
  ctx.lineTo(22, 9);
  ctx.moveTo(-7, 7);
  ctx.lineTo(22, -9);
  ctx.stroke();
  ctx.restore();
}

function drawGlueDot(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.fillStyle = "rgba(73, 151, 78, 0.24)";
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#49974E";
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCurvedArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = "#49974E"
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  const cx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - 48;

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  ctx.setLineDash([]);
  const angle = Math.atan2(y2 - cy, x2 - cx);
  const headLen = 13;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface PositionedNode {
  obj: SceneObject;
  cx: number;
  cy: number;
  wPx: number;
  hPx: number;
}

function drawCalloutPills(
  ctx: CanvasRenderingContext2D,
  nodes: PositionedNode[],
  mode: BlueprintCanvasMode
) {
  ctx.save();
  ctx.font = "700 22px sans-serif";

  interface PillBox {
    text: string;
    ax: number;
    ay: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }

  const pills: PillBox[] = nodes.map((n, idx) => {
    const dimText =
      mode === "inventory"
        ? ` · ${n.obj.width_cm}×${n.obj.height_cm}cm`
        : "";
    const text = `${idx + 1}. ${n.obj.label}${dimText}`;
    const w = Math.min(310, ctx.measureText(text).width + 28);
    const h = 38;
    const placeTop = idx % 2 === 0;
    const targetY = placeTop
      ? Math.max(58, n.cy - n.hPx / 2 - 58)
      : Math.min(LOGICAL_SIZE - 96, n.cy + n.hPx / 2 + 46);
    const targetX = Math.max(36 + w / 2, Math.min(LOGICAL_SIZE - 36 - w / 2, n.cx));

    return {
      text,
      ax: n.cx,
      ay: placeTop ? n.cy - n.hPx / 2 : n.cy + n.hPx / 2,
      x: targetX - w / 2,
      y: targetY - h / 2,
      w,
      h,
    };
  });

  // De-collide pills vertically/horizontally so labels NEVER overlap
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < pills.length; i++) {
      for (let j = i + 1; j < pills.length; j++) {
        const a = pills[i];
        const b = pills[j];
        const overlapX = a.x < b.x + b.w + 10 && a.x + a.w + 10 > b.x;
        const overlapY = a.y < b.y + b.h + 10 && a.y + a.h + 10 > b.y;
        if (overlapX && overlapY) {
          b.y = Math.min(LOGICAL_SIZE - b.h - 56, b.y + b.h + 14);
          if (Math.abs(b.y - a.y) < b.h + 8) {
            b.x = Math.min(LOGICAL_SIZE - b.w - 30, b.x + 60);
          }
        }
      }
    }
  }

  for (const p of pills) {
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;

    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(p.ax, p.ay);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.fillStyle = "#119DA4";
    ctx.beginPath();
    ctx.arc(p.ax, p.ay, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#C9FFE2";
    ctx.strokeStyle = "#114B5F";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, p.x, p.y, p.w, p.h, 19);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#114B5F";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.text, px, py + 1, p.w - 18);
  }

  ctx.restore();
}

export function BlueprintCanvas({
  mode,
  sceneObjects,
  itemsDetected = [],
  step,
  title,
  className = "",
}: BlueprintCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const objects = useMemo<SceneObject[]>(() => {
    if (sceneObjects && sceneObjects.length > 0) return sceneObjects;
    if (step?.scene_objects && step.scene_objects.length > 0) {
      return step.scene_objects;
    }
    return buildFallbackObjects(itemsDetected, step);
  }, [sceneObjects, step, itemsDetected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const renderScene = () => {
      const cssSize = Math.max(240, Math.round(container.clientWidth));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(cssSize * dpr);
      canvas.height = Math.round(cssSize * dpr);

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale((cssSize * dpr) / LOGICAL_SIZE, (cssSize * dpr) / LOGICAL_SIZE);

      // 1. Clean white studio canvas & faint blueprint dot grid
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

      ctx.fillStyle = "#DCE6E4";
      for (let gx = 40; gx < LOGICAL_SIZE; gx += 40) {
        for (let gy = 40; gy < LOGICAL_SIZE; gy += 40) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Compute strict real-world px/cm ratio (12 px/cm default, auto-fitted cleanly with 130px margins)
      const activeObjs =
        mode === "cut_prep" ? objects.slice(0, 1) : objects;
      const totalWidthCm = activeObjs.reduce((s, o) => s + o.width_cm + 3.5, 0);
      const maxHeightCm = activeObjs.reduce((m, o) => Math.max(m, o.height_cm), 10);
      const fitPxPerCm = Math.min(
        BASE_PX_PER_CM,
        720 / Math.max(12, totalWidthCm),
        640 / Math.max(10, maxHeightCm)
      );

      // Position objects according to mode while strictly preserving real proportions
      const nodes: PositionedNode[] = activeObjs.map((obj, idx) => {
        const wPx = Math.max(obj.type === "straw" ? 12 : 34, obj.width_cm * fitPxPerCm);
        const hPx = Math.max(24, obj.height_cm * fitPxPerCm);

        if (mode === "inventory") {
          const span = 720;
          const stepX = activeObjs.length > 1 ? span / (activeObjs.length - 1) : 0;
          const cx = activeObjs.length === 1 ? 500 : 140 + idx * stepX;
          const cy = 540 - hPx / 2 + 120;
          return { obj, cx, cy, wPx, hPx };
        }

        if (mode === "cut_prep") {
          return { obj, cx: 470, cy: 500, wPx, hPx };
        }

        // Concept / Assembly / Final: honor Gemini x,y centered nicely around (500,510)
        const count = activeObjs.length;
        const spreadX =
          obj.x >= 180 && obj.x <= 820
            ? obj.x
            : count === 1
              ? 500
              : 240 + idx * (520 / (count - 1));
        const spreadY =
          obj.y >= 200 && obj.y <= 800
            ? obj.y
            : mode === "assembly" && idx > 0
              ? 430 + (idx % 2) * 90
              : 510;

        return { obj, cx: spreadX, cy: spreadY, wPx, hPx };
      });

      // Draw all scaled objects
      for (const n of nodes) {
        drawScaledObject(ctx, n.obj, n.cx, n.cy, fitPxPerCm, mode);
      }

      // Mode-specific technical overlays
      if (mode === "cut_prep" && nodes[0]) {
        const primary = nodes[0];
        const cutRatio = Math.min(
          0.85,
          Math.max(
            0.25,
            (primary.obj.cut_height_cm ?? primary.obj.height_cm * 0.5) /
              Math.max(1, primary.obj.height_cm)
          )
        );
        const cutY = primary.cy + primary.hPx / 2 - primary.hPx * cutRatio;

        // Dashed teal cut plane
        ctx.save();
        ctx.strokeStyle = "#119DA4";
        ctx.lineWidth = 3.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(primary.cx - primary.wPx / 2 - 70, cutY);
        ctx.lineTo(primary.cx + primary.wPx / 2 + 80, cutY);
        ctx.stroke();
        ctx.restore();

        drawScissorsIcon(ctx, primary.cx - primary.wPx / 2 - 52, cutY);

        // Right-side dimension bracket for cut height
        const bx = primary.cx + primary.wPx / 2 + 52;
        const bottomY = primary.cy + primary.hPx / 2;
        ctx.save();
        ctx.strokeStyle = "#114B5F";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(bx, cutY);
        ctx.lineTo(bx, bottomY);
        ctx.moveTo(bx - 12, cutY);
        ctx.lineTo(bx + 12, cutY);
        ctx.moveTo(bx - 12, bottomY);
        ctx.lineTo(bx + 12, bottomY);
        ctx.stroke();

        const cutCmLabel = `${Math.round((primary.obj.cut_height_cm ?? primary.obj.height_cm * 0.5) * 10) / 10} cm`;
        ctx.fillStyle = "#C9FFE2";
        drawRoundedRect(ctx, bx + 18, (cutY + bottomY) / 2 - 18, 108, 36, 18);
        ctx.fill();
        ctx.strokeStyle = "#114B5F";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#114B5F";
        ctx.font = "700 21px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(cutCmLabel, bx + 72, (cutY + bottomY) / 2 + 1);
        ctx.restore();
      }

      if (mode === "assembly" && nodes.length >= 1) {
        for (let i = 1; i < nodes.length; i++) {
          const prev = nodes[0];
          const curr = nodes[i];
          drawCurvedArrow(
            ctx,
            curr.cx,
            curr.cy - curr.hPx / 2 - 12,
            prev.cx + (i % 2 === 0 ? 18 : -18),
            prev.cy - 10,
            "#49974E"
          );
          drawGlueDot(ctx, (curr.cx + prev.cx) / 2, (curr.cy + prev.cy) / 2);
        }
        if (nodes.length === 1) {
          drawGlueDot(ctx, nodes[0].cx, nodes[0].cy - 16);
        }
      }

      // Draw crisp non-overlapping callout labels
      drawCalloutPills(ctx, nodes, mode);

      // Bottom-left real-scale 10 cm calibration bar
      const barPx = Math.round(10 * fitPxPerCm);
      ctx.save();
      ctx.strokeStyle = "#114B5F";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(44, 948);
      ctx.lineTo(44 + barPx, 948);
      ctx.moveTo(44, 938);
      ctx.lineTo(44, 956);
      ctx.moveTo(44 + barPx, 938);
      ctx.lineTo(44 + barPx, 956);
      ctx.stroke();

      ctx.fillStyle = "#4A6068";
      ctx.font = "600 20px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("10 cm scale", 44 + barPx + 14, 948);
      ctx.restore();
    };

    renderScene();
    const observer = new ResizeObserver(renderScene);
    observer.observe(container);
    return () => observer.disconnect();
  }, [objects, mode, title]);

  return (
    <div
      ref={containerRef}
      className={`relative aspect-square w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FFFFFF] ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-label={title ? `Technical illustration of ${title}` : "Technical blueprint canvas"}
        className="block h-full w-full"
      />
    </div>
  );
}
