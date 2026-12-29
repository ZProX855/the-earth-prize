"use client";

import { motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { EASE_EDITORIAL } from "@/lib/motion";
import type {
  BlueprintStepCard,
  DetectedWasteItem,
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

type ProjectArchetype =
  | "planter"
  | "feeder"
  | "desk_caddy"
  | "lamp"
  | "stand_box";

function detectArchetype(
  title: string,
  step?: BlueprintStepCard,
  items: DetectedWasteItem[] = []
): ProjectArchetype {
  const txt = `${title} ${step?.title ?? ""} ${step?.instruction ?? ""}`.toLowerCase();
  if (/planter|plant|herb|botanical|wick|greenhouse|soil|hydro|garden|seedling|sprout|نبات|أصيص|ري/.test(txt)) {
    return "planter";
  }
  if (/bird|feeder|perch|seed tray|seed chamber|طيور|علف/.test(txt)) {
    return "feeder";
  }
  if (/lamp|light|lantern|diffuser|sconce|glow|مصباح|إضاءة|فانوس/.test(txt)) {
    return "lamp";
  }
  if (/stand|cradle|tablet|laptop|tray|cable|box|divider|shelf|حامل|صندوق|رف/.test(txt)) {
    return "stand_box";
  }
  if (items.length > 0 && items.every((i) => /box|cardboard|kraft/.test(`${i.label} ${i.material}`.toLowerCase()))) {
    return "stand_box";
  }
  return "desk_caddy";
}

function classifyItemKind(
  label: string,
  material: string
): "bottle" | "box" | "straw" | "cap" | "cut_ring" {
  const s = `${label} ${material}`.toLowerCase();
  if (/straw|tube|stick|perch|rod|pipe|شفاط/.test(s)) return "straw";
  if (/cap|lid|cork|غطاء/.test(s)) return "cap";
  if (/ring|collar|cuff|طوق/.test(s)) return "cut_ring";
  if (/box|cardboard|kraft|carton|tray|كرتون|صندوق/.test(s)) return "box";
  return "bottle";
}

function shortCalloutLabel(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 18) return trimmed;
  return `${trimmed.slice(0, 16)}…`;
}

function extractCutCm(step?: BlueprintStepCard): string {
  const text = `${step?.cut_or_action_label ?? ""} ${step?.instruction ?? ""}`;
  const m = text.match(/(\d+(?:\.\d+)?\s*cm)/i);
  return m ? m[1] : "12 cm";
}

interface CalloutItem {
  id: string;
  label: string;
  ax: number; // Exact anchor X in 1000x1000 canvas
  ay: number; // Exact anchor Y in 1000x1000 canvas
  side?: "left" | "right";
}

interface PlacedCallout extends CalloutItem {
  side: "left" | "right";
  pillX: number;
  pillY: number;
  pillW: number;
  pillH: number;
}

/**
 * Places ALL callouts strictly in the left or right margin (never on top of objects),
 * evenly spaced vertically with orthogonal leader lines pointing to exact visible anchors.
 */
function layoutSideMarginCallouts(items: CalloutItem[]): PlacedCallout[] {
  if (items.length === 0) return [];

  const leftBucket: CalloutItem[] = [];
  const rightBucket: CalloutItem[] = [];

  // Balance sides based on anchor x position, keeping <=3 per side cleanly
  const sortedByX = [...items].sort((a, b) => a.ax - b.ax);
  sortedByX.forEach((item, idx) => {
    const preferred =
      item.side ?? (item.ax < 495 || (item.ax === 500 && idx % 2 === 0) ? "left" : "right");
    if (preferred === "left" && leftBucket.length < Math.ceil(items.length / 2) + 1) {
      leftBucket.push(item);
    } else if (preferred === "right" && rightBucket.length < Math.ceil(items.length / 2) + 1) {
      rightBucket.push(item);
    } else if (leftBucket.length <= rightBucket.length) {
      leftBucket.push(item);
    } else {
      rightBucket.push(item);
    }
  });

  const placeColumn = (
    bucket: CalloutItem[],
    side: "left" | "right"
  ): PlacedCallout[] => {
    const sorted = [...bucket].sort((a, b) => a.ay - b.ay);
    const pillH = 42;
    const minGap = 58;
    const minY = 120;
    const maxY = 855;

    const ys = sorted.map((it) => Math.max(minY, Math.min(maxY, it.ay - pillH / 2)));
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] < ys[i - 1] + minGap) {
        ys[i] = ys[i - 1] + minGap;
      }
    }
    // Pull back from bottom edge if pushed too far
    if (ys.length > 0 && ys[ys.length - 1] > maxY) {
      ys[ys.length - 1] = maxY;
      for (let i = ys.length - 2; i >= 0; i--) {
        if (ys[i] > ys[i + 1] - minGap) {
          ys[i] = Math.max(minY, ys[i + 1] - minGap);
        }
      }
    }

    return sorted.map((it, i) => {
      const text = shortCalloutLabel(it.label);
      const pillW = Math.min(188, Math.max(106, text.length * 10.5 + 34));
      const pillX = side === "left" ? 22 : 1000 - 22 - pillW;
      return {
        ...it,
        side,
        label: text,
        pillX,
        pillY: ys[i],
        pillW,
        pillH,
      };
    });
  };

  return [
    ...placeColumn(leftBucket, "left"),
    ...placeColumn(rightBucket, "right"),
  ];
}

interface RawBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function computeFitTransform(bounds: RawBounds, hasSideMargins: boolean) {
  const stageLeft = hasSideMargins ? 232 : 140;
  const stageRight = hasSideMargins ? 768 : 860;
  const stageTop = 105;
  const stageBottom = 885;

  const stageW = stageRight - stageLeft;
  const stageH = stageBottom - stageTop;
  const rawW = Math.max(40, bounds.maxX - bounds.minX);
  const rawH = Math.max(40, bounds.maxY - bounds.minY);

  // Target 72%–75% card utilization
  const scale = Math.min((stageW * 0.92) / rawW, (stageH * 0.92) / rawH);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const targetCx = (stageLeft + stageRight) / 2;
  const targetCy = (stageTop + stageBottom) / 2;

  return {
    scale,
    tx: targetCx - cx * scale,
    ty: targetCy - cy * scale,
    mapPoint: (x: number, y: number) => ({
      x: x * scale + (targetCx - cx * scale),
      y: y * scale + (targetCy - cy * scale),
    }),
  };
}

/**
 * Detailed vector shape for an inventory item in local coords centered near (x, y)
 */
function VectorInventoryItem({
  kind,
  x,
  y,
  accentColor,
}: {
  kind: "bottle" | "box" | "straw" | "cap" | "cut_ring";
  x: number;
  y: number;
  accentColor: string;
}) {
  if (kind === "straw") {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx={0} cy={120} rx={16} ry={5} fill="#114B5F" fillOpacity={0.08} />
        <rect
          x={-7}
          y={-110}
          width={14}
          height={226}
          rx={7}
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect x={-5.5} y={-76} width={11} height={18} fill="#119DA4" />
        <rect x={-5.5} y={76} width={11} height={14} fill="#C9FFE2" />
      </g>
    );
  }

  if (kind === "cap") {
    return (
      <g transform={`translate(${x}, ${y + 72})`}>
        <ellipse cx={0} cy={28} rx={36} ry={8} fill="#114B5F" fillOpacity={0.1} />
        <rect
          x={-30}
          y={-14}
          width={60}
          height={36}
          rx={7}
          fill="#119DA4"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <ellipse cx={0} cy={-14} rx={30} ry={7} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.2} />
        {[-18, -9, 0, 9, 18].map((rx) => (
          <line
            key={rx}
            x1={rx}
            y1={-4}
            x2={rx}
            y2={18}
            stroke="#C9FFE2"
            strokeWidth={1.8}
          />
        ))}
      </g>
    );
  }

  if (kind === "box") {
    return (
      <g transform={`translate(${x}, ${y + 18})`}>
        <ellipse cx={6} cy={98} rx={78} ry={12} fill="#114B5F" fillOpacity={0.09} />
        {/* Side & Top isometric kraft faces */}
        <path
          d="M-64,-68 L-34,-94 L82,-94 L52,-68 Z"
          fill="#DFC49C"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <path
          d="M52,-68 L82,-94 L82,66 L52,92 Z"
          fill="#C9A878"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect
          x={-64}
          y={-68}
          width={116}
          height={160}
          rx={4}
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect x={-46} y={-20} width={80} height={54} rx={6} fill={accentColor} fillOpacity={0.65} stroke="#114B5F" strokeWidth={1.8} />
      </g>
    );
  }

  if (kind === "cut_ring") {
    return (
      <g transform={`translate(${x}, ${y + 42})`}>
        <ellipse cx={0} cy={42} rx={48} ry={10} fill="#114B5F" fillOpacity={0.08} />
        <path
          d="M-42,-26 L42,-26 L42,26 C42,36 -42,36 -42,26 Z"
          fill="#C9FFE2"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <ellipse cx={0} cy={-26} rx={42} ry={11} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.4} />
      </g>
    );
  }

  // Bottle (cel-shaded technical bottle illustration)
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx={0} cy={126} rx={52} ry={10} fill="#114B5F" fillOpacity={0.09} />
      <path
        d="M-16,-116 L16,-116 L16,-94 C16,-78 44,-62 44,-40 L44,104 C44,116 34,122 0,122 C-34,122 -44,116 -44,104 L-44,-40 C-44,-62 -16,-78 -16,-94 Z"
        fill="#EAF6F4"
        stroke="#114B5F"
        strokeWidth={2.8}
      />
      {/* Soft cel highlight */}
      <path
        d="M-30,-32 L-30,96 C-30,104 -24,106 -18,106 L-18,-36 Z"
        fill="#FFFFFF"
        fillOpacity={0.78}
      />
      {/* Mid accent collar band */}
      <rect
        x={-43}
        y={-8}
        width={86}
        height={64}
        fill={accentColor}
        fillOpacity={0.48}
        stroke="#114B5F"
        strokeWidth={1.8}
      />
      {/* Cap */}
      <rect
        x={-19}
        y={-130}
        width={38}
        height={16}
        rx={4}
        fill="#119DA4"
        stroke="#114B5F"
        strokeWidth={2.4}
      />
    </g>
  );
}

/**
 * Bespoke detailed finished product vector scenes driven by project archetype
 */
function DetailedArchetypeScene({
  archetype,
  mode,
}: {
  archetype: ProjectArchetype;
  mode: BlueprintCanvasMode;
}) {
  const isFinalGlow = mode === "final";

  if (archetype === "planter") {
    return (
      <g>
        {isFinalGlow && (
          <motion.circle
            cx={0}
            cy={10}
            r={186}
            fill="none"
            stroke="#49974E"
            strokeWidth={3}
            strokeDasharray="10 10"
            initial={{ opacity: 0.25, scale: 0.96 }}
            animate={{ opacity: [0.25, 0.75, 0.25], scale: [0.97, 1.02, 0.97] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
        {/* Contact shadow */}
        <ellipse cx={0} cy={176} rx={118} ry={18} fill="#114B5F" fillOpacity={0.1} />

        {/* Lower cut bottle water reservoir */}
        <path
          d="M-86,-16 L86,-16 L86,144 C86,162 68,170 0,170 C-68,170 -86,162 -86,144 Z"
          fill="#F4FBFA"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Water fill inside bottom reservoir */}
        <path
          d="M-83,48 C-40,36 40,60 83,48 L83,144 C83,159 64,166 0,166 C-64,166 -83,159 -83,144 Z"
          fill="#C9FFE2"
          fillOpacity={0.85}
        />
        <path
          d="M-83,48 C-40,36 40,60 83,48"
          fill="none"
          stroke="#119DA4"
          strokeWidth={2.5}
        />
        {/* Decorative kraft wrap band at base */}
        <rect
          x={-86}
          y={94}
          width={172}
          height={44}
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        <line x1={-60} y1={94} x2={-44} y2={138} stroke="#C6A476" strokeWidth={1.6} />
        <line x1={0} y1={94} x2={16} y2={138} stroke="#C6A476" strokeWidth={1.6} />
        <line x1={60} y1={94} x2={76} y2={138} stroke="#C6A476" strokeWidth={1.6} />

        {/* Visible Straw/Cotton Wick dipping into water */}
        <path
          d="M-10,-8 L-10,80 C-10,104 8,116 24,116"
          fill="none"
          stroke="#119DA4"
          strokeWidth={12}
          strokeLinecap="round"
        />
        <path
          d="M-10,-8 L-10,80 C-10,104 8,116 24,116"
          fill="none"
          stroke="#114B5F"
          strokeWidth={2.2}
          strokeDasharray="6 5"
          strokeLinecap="round"
        />

        {/* Inverted Upper Planter Funnel */}
        <path
          d="M-84,-76 L84,-76 L62,8 C54,28 24,38 0,38 C-24,38 -54,28 -62,8 Z"
          fill="#E8F6F4"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Rich soil mound */}
        <path
          d="M-76,-76 C-56,-98 56,-98 76,-76 C58,-54 -58,-54 -76,-76 Z"
          fill="#8D6E52"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        {/* Mint rim tape collar */}
        <ellipse
          cx={0}
          cy={-16}
          rx={86}
          ry={12}
          fill="none"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect
          x={-88}
          y={-22}
          width={176}
          height={12}
          rx={6}
          fill="#119DA4"
          stroke="#114B5F"
          strokeWidth={2}
        />

        {/* Botanical Sprouting Leaves */}
        <motion.g
          animate={{ rotate: [-1.5, 1.5, -1.5] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "0px -76px" }}
        >
          <path
            d="M0,-76 C-4,-118 -48,-154 -72,-142 C-58,-112 -22,-88 0,-76 Z"
            fill="#49974E"
            stroke="#114B5F"
            strokeWidth={2.6}
          />
          <path
            d="M0,-76 C6,-126 52,-162 76,-144 C58,-112 22,-88 0,-76 Z"
            fill="#49974E"
            stroke="#114B5F"
            strokeWidth={2.6}
          />
          <path
            d="M0,-76 C-12,-132 10,-178 0,-186 C-12,-172 -18,-126 0,-76 Z"
            fill="#C9FFE2"
            stroke="#114B5F"
            strokeWidth={2.5}
          />
        </motion.g>
      </g>
    );
  }

  if (archetype === "feeder") {
    return (
      <g>
        {isFinalGlow && (
          <motion.circle
            cx={0}
            cy={10}
            r={186}
            fill="none"
            stroke="#49974E"
            strokeWidth={3}
            strokeDasharray="10 10"
            animate={{ opacity: [0.25, 0.75, 0.25] }}
            transition={{ duration: 3, repeat: Infinity }}
          />
        )}
        <ellipse cx={0} cy={176} rx={126} ry={16} fill="#114B5F" fillOpacity={0.1} />

        {/* Hanging loop */}
        <path
          d="M-24,-154 C-24,-192 24,-192 24,-154"
          fill="none"
          stroke="#119DA4"
          strokeWidth={4}
        />
        {/* Bottle Cap */}
        <rect
          x={-26}
          y={-158}
          width={52}
          height={20}
          rx={5}
          fill="#119DA4"
          stroke="#114B5F"
          strokeWidth={2.8}
        />
        {/* Vertical Seed Reservoir */}
        <path
          d="M-22,-138 L22,-138 C28,-112 70,-94 70,-66 L70,126 C70,144 50,152 0,152 C-50,152 -70,144 -70,126 L-70,-66 C-70,-94 -28,-112 -22,-138 Z"
          fill="#FAFDFC"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Bird Seed Fill */}
        <path
          d="M-67,12 C-25,2 25,18 67,8 L67,126 C67,140 48,148 0,148 C-48,148 -67,140 -67,126 Z"
          fill="#E8D8C3"
        />
        {[
          [-34, 48], [12, 38], [-12, 72], [32, 74], [-40, 102], [18, 108], [-8, 128],
        ].map(([sx, sy], i) => (
          <ellipse key={i} cx={sx} cy={sy} rx={7} ry={4} fill="#114B5F" fillOpacity={0.45} />
        ))}

        {/* Decorative botanical collar */}
        <rect
          x={-70}
          y={-52}
          width={140}
          height={34}
          fill="#C9FFE2"
          stroke="#114B5F"
          strokeWidth={2.4}
        />

        {/* Side Seed Feeding Cutouts */}
        <rect
          x={-72}
          y={66}
          width={28}
          height={36}
          rx={10}
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect
          x={44}
          y={66}
          width={28}
          height={36}
          rx={10}
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2.5}
        />

        {/* Perch Straw passing right through bottle */}
        <rect
          x={-136}
          y={110}
          width={272}
          height={14}
          rx={7}
          fill="#49974E"
          stroke="#114B5F"
          strokeWidth={2.6}
        />

        {/* Seed Catch Tray Base */}
        <path
          d="M-112,138 L112,138 L94,172 L-94,172 Z"
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={3}
        />
      </g>
    );
  }

  if (archetype === "lamp") {
    return (
      <g>
        <motion.circle
          cx={0}
          cy={-24}
          r={154}
          fill="#C9FFE2"
          animate={{ opacity: [0.22, 0.45, 0.22], scale: [0.96, 1.04, 0.96] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <ellipse cx={0} cy={176} rx={110} ry={16} fill="#114B5F" fillOpacity={0.1} />

        {/* Architectural Pleated Lamp Shade / Upper Bottle Diffuser */}
        <path
          d="M-64,-138 L64,-138 L108,24 L-108,24 Z"
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {[-52, -26, 0, 26, 52].map((lx) => (
          <line
            key={lx}
            x1={lx * 0.6}
            y1={-138}
            x2={lx * 1.3}
            y2={24}
            stroke="#119DA4"
            strokeOpacity={0.45}
            strokeWidth={2}
          />
        ))}
        {/* Teal Trim Collar */}
        <rect
          x={-108}
          y={10}
          width={216}
          height={16}
          rx={6}
          fill="#119DA4"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        {/* Kraft Wrapped Base Vessel */}
        <path
          d="M-58,26 L58,26 L72,154 C72,166 50,170 0,170 C-50,170 -72,166 -72,154 Z"
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        <rect
          x={-62}
          y={74}
          width={124}
          height={42}
          fill="#C9FFE2"
          stroke="#114B5F"
          strokeWidth={2.2}
        />
      </g>
    );
  }

  if (archetype === "stand_box") {
    return (
      <g>
        {isFinalGlow && (
          <motion.circle
            cx={0}
            cy={10}
            r={186}
            fill="none"
            stroke="#49974E"
            strokeWidth={3}
            strokeDasharray="10 10"
            animate={{ opacity: [0.25, 0.75, 0.25] }}
            transition={{ duration: 3, repeat: Infinity }}
          />
        )}
        <ellipse cx={0} cy={168} rx={152} ry={18} fill="#114B5F" fillOpacity={0.1} />

        {/* Back angled support panel */}
        <path
          d="M-120,126 L-28,-124 L76,-124 L40,126 Z"
          fill="#DFC49C"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Depth edge */}
        <path
          d="M76,-124 L112,-104 L76,144 L40,126 Z"
          fill="#C6A476"
          stroke="#114B5F"
          strokeWidth={3}
        />
        {/* Front slotted cradle lip */}
        <path
          d="M-142,88 L98,88 L98,148 L-142,148 Z"
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Decorative Mint & Teal binding band */}
        <rect
          x={-114}
          y={104}
          width={186}
          height={24}
          rx={6}
          fill="#C9FFE2"
          stroke="#114B5F"
          strokeWidth={2.2}
        />
        {/* Architectural Tablet / Sketchboard resting cleanly */}
        <path
          d="M-86,-94 L46,-94 L20,88 L-112,88 Z"
          fill="#FFFFFF"
          stroke="#119DA4"
          strokeWidth={3}
        />
        <line x1={-66} y1={-44} x2={16} y2={-44} stroke="#DCE6E4" strokeWidth={4} />
        <line x1={-72} y1={-22} x2={-2} y2={-22} stroke="#C9FFE2" strokeWidth={4} />
      </g>
    );
  }

  // Default: Modular Desk Caddy / Stationery Organizer (staggered styled bottle cups + pens!)
  return (
    <g>
      {isFinalGlow && (
        <motion.circle
          cx={0}
          cy={10}
          r={186}
          fill="none"
          stroke="#49974E"
          strokeWidth={3}
          strokeDasharray="10 10"
          animate={{ opacity: [0.25, 0.75, 0.25] }}
          transition={{ duration: 3, repeat: Infinity }}
        />
      )}
      <ellipse cx={0} cy={172} rx={158} ry={18} fill="#114B5F" fillOpacity={0.1} />

      {/* Left taller cup */}
      <g transform="translate(-58, 12)">
        {/* Pens poking out cleanly */}
        <rect x={-18} y={-152} width={12} height={82} rx={4} fill="#119DA4" stroke="#114B5F" strokeWidth={2.2} transform="rotate(-10 -12 -110)" />
        <rect x={8} y={-166} width={10} height={96} rx={3} fill="#49974E" stroke="#114B5F" strokeWidth={2.2} transform="rotate(8 12 -118)" />
        <path
          d="M-54,-92 L54,-92 L54,142 C54,154 38,158 0,158 C-38,158 -54,154 -54,142 Z"
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={3}
        />
        <rect x={-54} y={-24} width={108} height={58} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.2} />
        <ellipse cx={0} cy={-92} rx={54} ry={12} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.8} />
      </g>

      {/* Right lower front cup */}
      <g transform="translate(56, 52)">
        <rect x={-8} y={-114} width={16} height={68} rx={4} fill="#E8D8C3" stroke="#114B5F" strokeWidth={2.2} transform="rotate(14 0 -80)" />
        <path
          d="M-52,-64 L52,-64 L52,104 C52,114 36,118 0,118 C-36,118 -52,114 -52,104 Z"
          fill="#FAFDFC"
          stroke="#114B5F"
          strokeWidth={3}
        />
        <rect x={-52} y={-4} width={104} height={64} fill="#119DA4" fillOpacity={0.85} stroke="#114B5F" strokeWidth={2.2} />
        <ellipse cx={0} cy={-64} rx={52} ry={11} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.6} />
      </g>

      {/* Front kraft tray base tying cups together */}
      <path
        d="M-126,134 L126,134 L114,166 L-114,166 Z"
        fill="#49974E"
        stroke="#114B5F"
        strokeWidth={2.8}
      />
    </g>
  );
}

export function BlueprintCanvas({
  mode,
  sceneObjects,
  itemsDetected = [],
  step,
  title = "",
  className = "",
}: BlueprintCanvasProps) {
  const [replaySeed, setReplaySeed] = useState(0);

  const archetype = useMemo(
    () => detectArchetype(title, step, itemsDetected),
    [title, step, itemsDetected]
  );

  // Determine exact inventory items list (guaranteeing ALL itemsDetected are drawn in inventory!)
  const inventoryItems = useMemo(() => {
    if (itemsDetected.length > 0) {
      return itemsDetected.map((item, idx) => ({
        id: item.id || `inv-${idx + 1}`,
        label: item.label,
        kind: classifyItemKind(item.label, item.material),
        dim: item.dimensions_cm,
      }));
    }
    if (sceneObjects && sceneObjects.length > 0) {
      return sceneObjects.map((o, idx) => ({
        id: o.id || `inv-${idx + 1}`,
        label: o.label,
        kind: o.type,
        dim: `${o.width_cm}×${o.height_cm}cm`,
      }));
    }
    return [
      { id: "inv-1", label: "Bottle 1", kind: "bottle" as const, dim: "8.5×26cm" },
      { id: "inv-2", label: "Bottle 2", kind: "bottle" as const, dim: "8.5×26cm" },
    ];
  }, [itemsDetected, sceneObjects]);

  const cutTarget = useMemo(() => {
    const firstTarget = step?.target_items?.[0];
    if (firstTarget) {
      const match = inventoryItems.find(
        (i) =>
          i.label.toLowerCase().includes(firstTarget.toLowerCase()) ||
          firstTarget.toLowerCase().includes(i.label.toLowerCase())
      );
      if (match) return match;
    }
    return inventoryItems[0];
  }, [inventoryItems, step]);

  const cutCm = useMemo(() => extractCutCm(step), [step]);

  // Compute raw scene bounds & callouts with exact anchors for auto-fit (70%-75% fill!)
  const { fit, placedCallouts } = useMemo(() => {
    const isConcept = mode === "concept";

    if (mode === "inventory") {
      const count = inventoryItems.length;
      const cols = count <= 4 ? count : Math.ceil(count / 2);
      const rows = count <= 4 ? 1 : 2;
      const colGap = 136;
      const rowGap = 270;

      const rawBounds: RawBounds = {
        minX: -((cols - 1) * colGap) / 2 - 70,
        maxX: ((cols - 1) * colGap) / 2 + 70,
        minY: -((rows - 1) * rowGap) / 2 - 140,
        maxY: ((rows - 1) * rowGap) / 2 + 135,
      };
      const f = computeFitTransform(rawBounds, true);

      const rawCallouts: CalloutItem[] = inventoryItems.map((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rx = (col - (cols - 1) / 2) * colGap;
        const ry = (row - (rows - 1) / 2) * rowGap;
        const mapped = f.mapPoint(rx, ry - 18);
        return {
          id: item.id,
          label: `${idx + 1}. ${item.label}`,
          ax: mapped.x,
          ay: mapped.y,
        };
      });

      return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
    }

    if (mode === "cut_prep") {
      const rawBounds: RawBounds = {
        minX: -120,
        maxX: 140,
        minY: -175,
        maxY: 165,
      };
      const f = computeFitTransform(rawBounds, true);
      const targetPt = f.mapPoint(-16, -24);
      const cutLinePt = f.mapPoint(62, 16);

      const rawCallouts: CalloutItem[] = [
        {
          id: "cut-target",
          label: cutTarget?.label || "Target Part",
          ax: targetPt.x,
          ay: targetPt.y,
          side: "left",
        },
        {
          id: "cut-meas",
          label: `Cut at ${cutCm}`,
          ax: cutLinePt.x,
          ay: cutLinePt.y,
          side: "right",
        },
      ];

      return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
    }

    if (mode === "assembly") {
      const rawBounds: RawBounds = {
        minX: -170,
        maxX: 170,
        minY: -195,
        maxY: 180,
      };
      const f = computeFitTransform(rawBounds, true);

      const p1 = f.mapPoint(-42, -92);
      const p2 = f.mapPoint(48, 56);
      const rawCallouts: CalloutItem[] = [
        {
          id: "asm-upper",
          label: inventoryItems[1]?.label || "Upper Part",
          ax: p1.x,
          ay: p1.y,
          side: "left",
        },
        {
          id: "asm-base",
          label: inventoryItems[0]?.label || "Base Chamber",
          ax: p2.x,
          ay: p2.y,
          side: "right",
        },
      ];

      return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
    }

    // "concept" & "final" modes — bespoke architectural product view!
    const rawBounds: RawBounds = {
      minX: -165,
      maxX: 165,
      minY: -190,
      maxY: 180,
    };
    const f = computeFitTransform(rawBounds, !isConcept);

    if (isConcept) {
      // Clean visual hero on Concepts with zero clutter callouts
      return { fit: f, placedCallouts: [] as PlacedCallout[] };
    }

    // Final card has crisp 2-side margin callouts anchored to real finished features
    const a1 = f.mapPoint(
      archetype === "planter" ? -28 : -54,
      archetype === "planter" ? -110 : -36
    );
    const a2 = f.mapPoint(
      archetype === "feeder" ? 76 : 64,
      archetype === "feeder" ? 116 : 96
    );

    const rawCallouts: CalloutItem[] = [
      {
        id: "fin-top",
        label:
          archetype === "planter"
            ? "Plant & Soil"
            : archetype === "feeder"
              ? "Feed Chamber"
              : archetype === "lamp"
                ? "Diffuser Shade"
                : "Styled Rim",
        ax: a1.x,
        ay: a1.y,
        side: "left",
      },
      {
        id: "fin-base",
        label:
          archetype === "planter"
            ? "Water Wick"
            : archetype === "feeder"
              ? "Perch & Tray"
              : "Wrapped Base",
        ax: a2.x,
        ay: a2.y,
        side: "right",
      },
    ];

    return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
  }, [mode, inventoryItems, cutTarget, cutCm, archetype]);

  const showReplay = mode !== "concept";

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] ${className}`}>
      {showReplay && (
        <button
          type="button"
          onClick={() => setReplaySeed((s) => s + 1)}
          aria-label="Replay step animation"
          className="absolute bottom-2.5 end-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm transition-colors hover:border-[#119DA4] hover:text-[#119DA4]"
        >
          <RotateCcw size={11} />
          <span>Replay</span>
        </button>
      )}

      <svg
        key={`${mode}-${replaySeed}-${title}`}
        viewBox="0 0 1000 1000"
        className="block aspect-square w-full select-none"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label={`Technical illustration: ${title || mode}`}
      >
        {/* Ultra-clean warm-white surface (#FAFDFC) + faint architectural corner ticks ONLY */}
        <rect x={0} y={0} width={1000} height={1000} fill="#FAFDFC" />
        <g stroke="#DCE6E4" strokeWidth={2.5}>
          <path d="M28,62 L28,28 L62,28" />
          <path d="M938,28 L972,28 L972,62" />
          <path d="M28,938 L28,972 L62,972" />
          <path d="M938,972 L972,972 L972,938" />
        </g>

        {/* Auto-fitted 72-75% centered scene */}
        <g transform={`translate(${fit.tx}, ${fit.ty}) scale(${fit.scale})`}>
          {/* INVENTORY MODE (Card 1): ALL detected parts in staggered crisp slide-in */}
          {mode === "inventory" && (
            <g>
              {inventoryItems.map((item, idx) => {
                const count = inventoryItems.length;
                const cols = count <= 4 ? count : Math.ceil(count / 2);
                const col = idx % cols;
                const row = Math.floor(idx / cols);
                const colGap = 136;
                const rowGap = 270;
                const rx = (col - (cols - 1) / 2) * colGap;
                const ry = (row - (Math.ceil(count / cols) - 1) / 2) * rowGap;
                const colors = ["#C9FFE2", "#119DA4", "#E8D8C3", "#49974E"];
                return (
                  <motion.g
                    key={item.id}
                    initial={{ opacity: 0, y: 26 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: idx * 0.12,
                      ease: EASE_EDITORIAL,
                    }}
                  >
                    <VectorInventoryItem
                      kind={item.kind}
                      x={rx}
                      y={ry}
                      accentColor={colors[idx % colors.length]}
                    />
                  </motion.g>
                );
              })}
            </g>
          )}

          {/* CUT & PREP MODE (Card 2): Looping sliding scissors + lifting upper cut portion */}
          {mode === "cut_prep" && (
            <g>
              <ellipse cx={0} cy={146} rx={92} ry={12} fill="#114B5F" fillOpacity={0.09} />

              {cutTarget?.kind === "box" ? (
                <>
                  {/* Stationary Lower Cardboard Base */}
                  <rect
                    x={-84}
                    y={16}
                    width={168}
                    height={120}
                    rx={6}
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  <rect x={-70} y={54} width={140} height={44} rx={6} fill="#C9FFE2" fillOpacity={0.7} stroke="#114B5F" strokeWidth={2} />

                  {/* Animated Lifting Top Flap / Strip */}
                  <motion.g
                    initial={{ y: 0, opacity: 1 }}
                    animate={{ y: [0, -28, -28, 0], opacity: [1, 0.72, 0.72, 1] }}
                    transition={{
                      duration: 3.6,
                      times: [0, 0.45, 0.82, 1],
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  >
                    <rect
                      x={-84}
                      y={-106}
                      width={168}
                      height={122}
                      rx={6}
                      fill="#DFC49C"
                      stroke="#114B5F"
                      strokeWidth={3}
                      strokeDasharray="6 4"
                    />
                  </motion.g>
                </>
              ) : (
                <>
                  {/* Stationary Lower Retained Portion */}
                  <path
                    d="M-68,16 L68,16 L68,122 C68,136 48,142 0,142 C-48,142 -68,136 -68,122 Z"
                    fill="#EAF6F4"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  <rect
                    x={-67}
                    y={58}
                    width={134}
                    height={42}
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={2.2}
                  />

                  {/* Animated Lifting Upper Cut Portion */}
                  <motion.g
                    initial={{ y: 0, opacity: 1 }}
                    animate={{ y: [0, -28, -28, 0], opacity: [1, 0.72, 0.72, 1] }}
                    transition={{
                      duration: 3.6,
                      times: [0, 0.45, 0.82, 1],
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  >
                    <path
                      d="M-22,-130 L22,-130 L22,-104 C22,-84 68,-64 68,-34 L68,16 L-68,16 L-68,-34 C-68,-64 -22,-84 -22,-104 Z"
                      fill="#F5FBF9"
                      stroke="#114B5F"
                      strokeWidth={3}
                      strokeDasharray="6 4"
                    />
                    <rect
                      x={-26}
                      y={-148}
                      width={52}
                      height={20}
                      rx={5}
                      fill="#119DA4"
                      stroke="#114B5F"
                      strokeWidth={2.6}
                    />
                  </motion.g>
                </>
              )}

              {/* Dashed Cyan Cut Line */}
              <line
                x1={-110}
                y1={16}
                x2={110}
                y2={16}
                stroke="#119DA4"
                strokeWidth={3.8}
                strokeDasharray="11 8"
              />

              {/* Looping Vector Scissors gliding across the cut line */}
              <motion.g
                initial={{ x: -102 }}
                animate={{ x: [-102, 102, -102] }}
                transition={{
                  duration: 3.6,
                  times: [0, 0.48, 1],
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                <g transform="translate(0, 16)">
                  <circle cx={-16} cy={-10} r={8} fill="#FFFFFF" stroke="#119DA4" strokeWidth={3} />
                  <circle cx={-16} cy={10} r={8} fill="#FFFFFF" stroke="#119DA4" strokeWidth={3} />
                  <line x1={-8} y1={-6} x2={24} y2={8} stroke="#114B5F" strokeWidth={3.2} />
                  <line x1={-8} y1={6} x2={24} y2={-8} stroke="#114B5F" strokeWidth={3.2} />
                </g>
              </motion.g>
            </g>
          )}

          {/* ASSEMBLY MODE (Card 3): Pulsing glue dots + sliding parts joining along dashed arrows */}
          {mode === "assembly" && (
            <g>
              <ellipse cx={0} cy={156} rx={104} ry={14} fill="#114B5F" fillOpacity={0.09} />

              {/* Base Chamber */}
              <path
                d="M-82,12 L82,12 L82,134 C82,148 56,154 0,154 C-56,154 -82,148 -82,134 Z"
                fill="#EAF6F4"
                stroke="#114B5F"
                strokeWidth={3.2}
              />
              <rect
                x={-81}
                y={64}
                width={162}
                height={44}
                fill="#E8D8C3"
                stroke="#114B5F"
                strokeWidth={2.2}
              />

              {/* Dashed directional guide arrows */}
              <path
                d="M-44,-138 L-44,-22"
                stroke="#119DA4"
                strokeWidth={3}
                strokeDasharray="8 6"
              />
              <path
                d="M44,-138 L44,-22"
                stroke="#119DA4"
                strokeWidth={3}
                strokeDasharray="8 6"
              />
              <polygon points="-44,-12 -52,-26 -36,-26" fill="#119DA4" />
              <polygon points="44,-12 36,-26 52,-26" fill="#119DA4" />

              {/* Sliding Upper Cut Component joining into Base */}
              <motion.g
                initial={{ y: -56 }}
                animate={{ y: [-56, 0, 0, -56] }}
                transition={{
                  duration: 3.4,
                  times: [0, 0.45, 0.8, 1],
                  repeat: Infinity,
                  ease: EASE_EDITORIAL,
                }}
              >
                <path
                  d="M-74,-82 L74,-82 L58,-12 C50,4 22,12 0,12 C-22,12 -50,4 -58,-12 Z"
                  fill="#C9FFE2"
                  fillOpacity={0.85}
                  stroke="#114B5F"
                  strokeWidth={3}
                />
                <ellipse
                  cx={0}
                  cy={-82}
                  rx={74}
                  ry={11}
                  fill="#FFFFFF"
                  stroke="#114B5F"
                  strokeWidth={2.6}
                />
                {/* Vertical Straw / Pin Component sliding along */}
                <rect
                  x={-7}
                  y={-124}
                  width={14}
                  height={118}
                  rx={7}
                  fill="#49974E"
                  stroke="#114B5F"
                  strokeWidth={2.2}
                />
              </motion.g>

              {/* Pulsing #119DA4 Glue-Dot Markers on Contact Rim */}
              {[-66, 0, 66].map((gx) => (
                <motion.g
                  key={gx}
                  animate={{ scale: [0.9, 1.32, 0.9], opacity: [0.65, 1, 0.65] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                  style={{ transformOrigin: `${gx}px 12px` }}
                >
                  <circle cx={gx} cy={12} r={14} fill="#119DA4" fillOpacity={0.22} />
                  <circle cx={gx} cy={12} r={6.5} fill="#119DA4" stroke="#FFFFFF" strokeWidth={2} />
                </motion.g>
              ))}
            </g>
          )}

          {/* CONCEPT & FINAL MODES: Detailed Bespoke Archetype Assemblies */}
          {(mode === "concept" || mode === "final") && (
            <motion.g
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
            >
              <DetailedArchetypeScene archetype={archetype} mode={mode} />
            </motion.g>
          )}
        </g>

        {/* STRICT SIDE-MARGIN ONLY CALLOUTS WITH ORTHOGONAL LEADER LINES */}
        {placedCallouts.map((c, idx) => {
          const pillEdgeX = c.side === "left" ? c.pillX + c.pillW : c.pillX;
          const pillMidY = c.pillY + c.pillH / 2;
          const elbowX = c.side === "left" ? pillEdgeX + 20 : pillEdgeX - 20;

          return (
            <motion.g
              key={c.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.1 + idx * 0.08 }}
            >
              {/* Orthogonal 1.25px leader line */}
              <path
                d={`M${pillEdgeX},${pillMidY} L${elbowX},${pillMidY} L${elbowX},${c.ay} L${c.ax},${c.ay}`}
                fill="none"
                stroke="#114B5F"
                strokeWidth={2}
              />
              {/* Exact Anchor Endpoint Dot on real visible part */}
              <circle
                cx={c.ax}
                cy={c.ay}
                r={5.5}
                fill="#119DA4"
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              {/* Clean Side-Margin Pill */}
              <rect
                x={c.pillX}
                y={c.pillY}
                width={c.pillW}
                height={c.pillH}
                rx={21}
                fill="#C9FFE2"
                stroke="#114B5F"
                strokeWidth={2.2}
              />
              <text
                x={c.pillX + c.pillW / 2}
                y={pillMidY + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#114B5F"
                fontSize={21}
                fontWeight={700}
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {c.label}
              </text>
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
