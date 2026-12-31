"use client";

import { motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { formatHumanLabel } from "@/lib/formatters";
import {
  inferCardboardArchetypeFromText,
  isCardboardOnlyInventory,
} from "@/lib/gemini";
import { EASE_EDITORIAL } from "@/lib/motion";
import type {
  BlueprintStepCard,
  DetectedWasteItem,
  SceneObject,
  StepCardType,
  VisualArchetype,
  VisualProfile,
} from "@/types/studio";

export type BlueprintCanvasMode = "concept" | StepCardType;

interface BlueprintCanvasProps {
  mode: BlueprintCanvasMode;
  visualArchetype?: VisualArchetype;
  sceneObjects?: SceneObject[];
  itemsDetected?: DetectedWasteItem[];
  step?: BlueprintStepCard;
  title?: string;
  className?: string;
}

const CARDBOARD_ARCHETYPES = new Set<VisualArchetype>([
  "cardboard_desk_tray",
  "cardboard_phone_stand",
  "cardboard_mail_pocket",
  "cardboard_magazine_holder",
  "cardboard_cable_box",
  "cardboard_acoustic_amplifier",
]);

function resolveArchetype(
  explicit?: VisualArchetype,
  title = "",
  step?: BlueprintStepCard,
  items: DetectedWasteItem[] = []
): VisualArchetype {
  const txt = `${title} ${step?.title ?? ""} ${step?.instruction ?? ""}`.toLowerCase();

  // Strictly block bottle/planter/cap/cylinder renderers whenever inventory is cardboard/paper-only
  if (isCardboardOnlyInventory(items)) {
    const candidate = explicit || step?.visual_archetype;
    if (candidate && CARDBOARD_ARCHETYPES.has(candidate)) {
      return candidate;
    }
    return inferCardboardArchetypeFromText(txt);
  }

  if (
    /spinner|turbine|wind\s*vane|whirligig|kinetic|mobile|rotor|windmill|aerodynamic|aero-dynamic|دوار|توربين|رياح/.test(
      txt
    )
  ) {
    return explicit === "kinetic_mobile" ? "kinetic_mobile" : "garden_spinner";
  }
  if (explicit) return explicit;
  if (step?.visual_archetype) return step.visual_archetype;
  if (/mosaic|tile|coaster|checker|pattern|فسيفساء/.test(txt)) return "cap_mosaic";
  if (/spool|cable|cord|winder|بكرة|كابل/.test(txt)) return "cable_spool";
  if (/divider|drawer|partition|مقسم|درج/.test(txt)) return "drawer_divider";
  if (/vertical|wall planter|hanging herb|جداري/.test(txt)) return "vertical_planter";
  if (/water|wick|hydro|greenhouse|herb|planter|plant|sprout|ري|نبات|أصيص/.test(txt)) {
    return "self_watering_planter";
  }
  if (/bird|feeder|perch|seed|طيور/.test(txt)) return "bird_feeder";
  if (/lamp|light|lantern|diffuser|glow|مصباح|فانوس/.test(txt)) return "lamp_diffuser";
  return "desk_caddy";
}

function inferProfile(
  profile: VisualProfile | undefined,
  label: string,
  material: string
): VisualProfile {
  if (profile) return profile;
  const s = `${label} ${material}`.toLowerCase();
  if (/straw|tube|perch|wick|شفاط/.test(s)) return "bent_straw";
  if (/cap|lid|غطاء/.test(s)) return "plastic_cap";
  if (/ring|collar|cuff/.test(s)) return "cut_ring";
  if (/sheet|flat/.test(s)) return "flat_sheet";
  if (/box|cardboard|kraft|carton|كرتون|صندوق/.test(s)) return "open_folded_box";
  if (/jar/.test(s)) return "wide_jar";
  return "ribbed_pet_bottle";
}

function extractFirstNumber(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d+)?)\s*cm/i);
  return m ? Number(m[1]) : undefined;
}

function shortLabel(raw: string): string {
  const t = raw.trim();
  return t.length <= 18 ? t : `${t.slice(0, 16)}…`;
}

interface CalloutItem {
  id: string;
  label: string;
  ax: number;
  ay: number;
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
 * Strictly places all callouts in the left or right margin (never overlapping each other or objects),
 * enforcing >= 62px minimum vertical spacing.
 */
function layoutSideMarginCallouts(items: CalloutItem[]): PlacedCallout[] {
  if (items.length === 0) return [];

  const leftBucket: CalloutItem[] = [];
  const rightBucket: CalloutItem[] = [];
  const sorted = [...items].sort((a, b) => a.ax - b.ax);

  sorted.forEach((item, idx) => {
    const pref = item.side ?? (idx % 2 === 0 ? "left" : "right");
    if (pref === "left" && leftBucket.length < Math.ceil(items.length / 2) + 1) {
      leftBucket.push(item);
    } else if (pref === "right" && rightBucket.length < Math.ceil(items.length / 2) + 1) {
      rightBucket.push(item);
    } else if (leftBucket.length <= rightBucket.length) {
      leftBucket.push(item);
    } else {
      rightBucket.push(item);
    }
  });

  const placeColumn = (bucket: CalloutItem[], side: "left" | "right"): PlacedCallout[] => {
    const ordered = [...bucket].sort((a, b) => a.ay - b.ay);
    const pillH = 40;
    const minGap = 62;
    const minY = 95;
    const maxY = 865;

    const ys = ordered.map((it) => Math.max(minY, Math.min(maxY, it.ay - pillH / 2)));
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] < ys[i - 1] + minGap) {
        ys[i] = ys[i - 1] + minGap;
      }
    }
    if (ys.length > 0 && ys[ys.length - 1] > maxY) {
      ys[ys.length - 1] = maxY;
      for (let i = ys.length - 2; i >= 0; i--) {
        if (ys[i] > ys[i + 1] - minGap) {
          ys[i] = Math.max(minY, ys[i + 1] - minGap);
        }
      }
    }

    return ordered.map((it, i) => {
      const text = shortLabel(it.label);
      const pillW = Math.min(194, Math.max(108, text.length * 10.2 + 34));
      const pillX = side === "left" ? 20 : 1000 - 20 - pillW;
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

  return [...placeColumn(leftBucket, "left"), ...placeColumn(rightBucket, "right")];
}

interface RawBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function computeFitTransform(bounds: RawBounds, hasSideMargins: boolean) {
  const stageLeft = hasSideMargins ? 236 : 120;
  const stageRight = hasSideMargins ? 764 : 880;
  const stageTop = 95;
  const stageBottom = 895;

  const stageW = stageRight - stageLeft;
  const stageH = stageBottom - stageTop;
  const rawW = Math.max(40, bounds.maxX - bounds.minX);
  const rawH = Math.max(40, bounds.maxY - bounds.minY);

  const scale = Math.min((stageW * 0.92) / rawW, (stageH * 0.92) / rawH);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const targetCx = (stageLeft + stageRight) / 2;
  const targetCy = (stageTop + stageBottom) / 2;
  const tx = targetCx - cx * scale;
  const ty = targetCy - cy * scale;

  return {
    scale,
    tx,
    ty,
    mapPoint: (x: number, y: number) => ({
      x: x * scale + tx,
      y: y * scale + ty,
    }),
  };
}

/**
 * CAD-style thin #119DA4 dimension bracket helper
 */
function CadDimensionBracket({
  x1,
  y1,
  x2,
  y2,
  label,
  orientation,
  offset = 24,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  orientation: "vertical" | "horizontal";
  offset?: number;
}) {
  if (orientation === "vertical") {
    const bx = x1 + offset;
    const midY = (y1 + y2) / 2;
    const pillW = Math.max(76, label.length * 9.8 + 20);
    return (
      <g>
        <line x1={x1} y1={y1} x2={bx + 6} y2={y1} stroke="#119DA4" strokeWidth={1.6} strokeDasharray="3 3" />
        <line x1={x2} y1={y2} x2={bx + 6} y2={y2} stroke="#119DA4" strokeWidth={1.6} strokeDasharray="3 3" />
        <line x1={bx} y1={y1} x2={bx} y2={y2} stroke="#119DA4" strokeWidth={2} />
        <line x1={bx - 7} y1={y1} x2={bx + 7} y2={y1} stroke="#119DA4" strokeWidth={2.2} />
        <line x1={bx - 7} y1={y2} x2={bx + 7} y2={y2} stroke="#119DA4" strokeWidth={2.2} />
        <rect
          x={bx + 10}
          y={midY - 15}
          width={pillW}
          height={30}
          rx={15}
          fill="#FFFFFF"
          stroke="#119DA4"
          strokeWidth={1.8}
        />
        <text
          x={bx + 10 + pillW / 2}
          y={midY + 1}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#114B5F"
          stroke="#FFFFFF"
          strokeWidth={4}
          paintOrder="stroke"
          fontSize={16}
          fontWeight={700}
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {label}
        </text>
      </g>
    );
  }

  const by = y1 + offset;
  const midX = (x1 + x2) / 2;
  const boxW = Math.max(72, label.length * 10 + 18);
  return (
    <g>
      <line x1={x1} y1={y1} x2={x1} y2={by + 6} stroke="#119DA4" strokeWidth={1.6} strokeDasharray="3 3" />
      <line x1={x2} y1={y2} x2={x2} y2={by + 6} stroke="#119DA4" strokeWidth={1.6} strokeDasharray="3 3" />
      <line x1={x1} y1={by} x2={x2} y2={by} stroke="#119DA4" strokeWidth={2} />
      <line x1={x1} y1={by - 7} x2={x1} y2={by + 7} stroke="#119DA4" strokeWidth={2.2} />
      <line x1={x2} y1={by - 7} x2={x2} y2={by + 7} stroke="#119DA4" strokeWidth={2.2} />
      <rect
        x={midX - boxW / 2}
        y={by + 10}
        width={boxW}
        height={28}
        rx={14}
        fill="#FFFFFF"
        stroke="#119DA4"
        strokeWidth={1.8}
      />
      <text
        x={midX}
        y={by + 25}
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#114B5F"
        fontSize={16}
        fontWeight={700}
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {label}
      </text>
    </g>
  );
}

/**
 * Exact Physical Profile Vector Renderers (ribbed PET bottle, open folded box, bent straw, plastic cap)
 */
function RealProfileShape({
  profile,
  x,
  y,
  capColor = "#2563EB",
  accentColor = "#119DA4",
}: {
  profile: VisualProfile;
  x: number;
  y: number;
  capColor?: string;
  accentColor?: string;
}) {
  if (profile === "bent_straw") {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx={6} cy={120} rx={22} ry={5} fill="#114B5F" fillOpacity={0.08} />
        {/* Straight lower straw tube + 35-degree bent elbow */}
        <path
          d="M-6,112 L-6,-42 L18,-96 L31,-90 L7,-36 L7,112 Z"
          fill={accentColor}
          fillOpacity={0.85}
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        {/* Flexible accordion bend rings */}
        {[-36, -42, -48].map((ry) => (
          <line
            key={ry}
            x1={-7}
            y1={ry}
            x2={9}
            y2={ry - 3}
            stroke="#FFFFFF"
            strokeWidth={2}
          />
        ))}
      </g>
    );
  }

  if (profile === "straight_straw") {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx={0} cy={120} rx={16} ry={5} fill="#114B5F" fillOpacity={0.08} />
        <rect
          x={-6.5}
          y={-108}
          width={13}
          height={224}
          rx={6.5}
          fill={accentColor}
          fillOpacity={0.85}
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        <rect x={-5} y={-68} width={10} height={18} fill="#FFFFFF" fillOpacity={0.6} />
      </g>
    );
  }

  if (profile === "plastic_cap") {
    return (
      <g transform={`translate(${x}, ${y + 62})`}>
        <ellipse cx={0} cy={26} rx={30} ry={7} fill="#114B5F" fillOpacity={0.1} />
        <rect
          x={-26}
          y={-10}
          width={52}
          height={30}
          rx={6}
          fill={capColor}
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        <ellipse cx={0} cy={-10} rx={26} ry={6.5} fill="#C9FFE2" fillOpacity={0.7} stroke="#114B5F" strokeWidth={2} />
        {[-16, -8, 0, 8, 16].map((rx) => (
          <line key={rx} x1={rx} y1={-1} x2={rx} y2={16} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={1.6} />
        ))}
      </g>
    );
  }

  if (profile === "open_folded_box") {
    return (
      <g transform={`translate(${x}, ${y + 24})`}>
        <ellipse cx={0} cy={92} rx={86} ry={12} fill="#114B5F" fillOpacity={0.09} />
        {/* Dark open interior cavity */}
        <path
          d="M-64,-54 L-26,-78 L78,-78 L44,-54 Z"
          fill="#9E825D"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        {/* Open top splayed flaps (real open kraft box!) */}
        <path
          d="M-64,-54 L-92,-96 L-24,-108 L-26,-78 Z"
          fill="#DFC49C"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        <path
          d="M44,-54 L76,-98 L108,-82 L78,-78 Z"
          fill="#C9A878"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        <path
          d="M-64,-54 L44,-54 L64,-18 L-44,-18 Z"
          fill="#EAD7BC"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        {/* Right & Front kraft carton walls */}
        <path
          d="M44,-54 L78,-78 L78,56 L44,82 Z"
          fill="#C5A375"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect
          x={-64}
          y={-54}
          width={108}
          height={136}
          rx={4}
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={2.6}
        />
        <line x1={-46} y1={14} x2={24} y2={14} stroke="#B8976B" strokeWidth={2} />
      </g>
    );
  }

  if (profile === "flat_sheet" || profile === "closed_box") {
    return (
      <g transform={`translate(${x}, ${y + 22})`}>
        <ellipse cx={0} cy={90} rx={78} ry={11} fill="#114B5F" fillOpacity={0.09} />
        <path
          d="M-60,-64 L-32,-88 L74,-88 L46,-64 Z"
          fill="#DFC49C"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <path
          d="M46,-64 L74,-88 L74,58 L46,82 Z"
          fill="#C6A476"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <rect
          x={-60}
          y={-64}
          width={106}
          height={146}
          rx={4}
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={2.6}
        />
      </g>
    );
  }

  if (profile === "cut_ring") {
    return (
      <g transform={`translate(${x}, ${y + 42})`}>
        <ellipse cx={0} cy={40} rx={46} ry={9} fill="#114B5F" fillOpacity={0.08} />
        <path
          d="M-40,-24 L40,-24 L40,24 C40,34 -40,34 -40,24 Z"
          fill="#C9FFE2"
          stroke="#114B5F"
          strokeWidth={2.5}
        />
        <ellipse cx={0} cy={-24} rx={40} ry={10} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.4} />
      </g>
    );
  }

  // ribbed_pet_bottle (default or explicit) vs smooth_bottle / wide_jar
  const isRibbed = profile === "ribbed_pet_bottle";
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx={0} cy={124} rx={48} ry={9} fill="#114B5F" fillOpacity={0.09} />
      <path
        d="M-15,-112 L15,-112 L15,-92 C15,-76 42,-60 42,-38 L42,102 C42,114 32,120 0,120 C-32,120 -42,114 -42,102 L-42,-38 C-42,-60 -15,-76 -15,-92 Z"
        fill="#EDF7F6"
        stroke="#114B5F"
        strokeWidth={2.6}
      />
      {/* Highlight */}
      <path
        d="M-28,-30 L-28,94 C-28,100 -22,102 -16,102 L-16,-34 Z"
        fill="#FFFFFF"
        fillOpacity={0.82}
      />
      {/* Structural horizontal PET ribs */}
      {isRibbed && (
        <g stroke="#119DA4" strokeOpacity={0.55} strokeWidth={2.2}>
          <path d="M-41,-12 Q0,-6 41,-12" />
          <path d="M-41,14 Q0,20 41,14" />
          <path d="M-41,40 Q0,46 41,40" />
          <path d="M-41,66 Q0,72 41,66" />
        </g>
      )}
      {/* Real Cap Color */}
      <rect
        x={-18}
        y={-126}
        width={36}
        height={16}
        rx={4}
        fill={capColor}
        stroke="#114B5F"
        strokeWidth={2.3}
      />
    </g>
  );
}

/**
 * 8 Distinct Parametric Product Renderers (ZERO duplicate illustrations across 3 concepts!)
 */
function ArchetypeAssemblyRenderer({
  archetype,
  mode,
  capColor = "#2563EB",
  strawColor = "#119DA4",
}: {
  archetype: VisualArchetype;
  mode: BlueprintCanvasMode;
  capColor?: string;
  strawColor?: string;
}) {
  const isFinal = mode === "final";
  const glowRing = isFinal ? (
    <motion.circle
      cx={0}
      cy={10}
      r={194}
      fill="none"
      stroke="#49974E"
      strokeWidth={3}
      strokeDasharray="10 10"
      animate={{ opacity: [0.25, 0.78, 0.25], scale: [0.97, 1.02, 0.97] }}
      transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
    />
  ) : null;

  if (archetype === "self_watering_planter") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={176} rx={116} ry={16} fill="#114B5F" fillOpacity={0.1} />

        {/* Lower Cut Ribbed Bottle Reservoir */}
        <path
          d="M-84,-6 L84,-6 L84,144 C84,162 66,170 0,170 C-66,170 -84,162 -84,144 Z"
          fill="#F4FBFA"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Water fill inside reservoir */}
        <path
          d="M-81,64 C-38,54 38,74 81,62 L81,144 C81,158 64,166 0,166 C-64,166 -81,158 -81,144 Z"
          fill="#C9FFE2"
          fillOpacity={0.85}
        />
        <path d="M-81,64 C-38,54 38,74 81,62" stroke="#119DA4" strokeWidth={2.4} />

        {/* Inverted Upper Ribbed Bottle Cone (neck pointing straight down through rim!) */}
        <path
          d="M-82,-74 L82,-74 L82,-22 C82,2 24,18 22,40 L22,60 L-22,60 L-22,40 C-24,18 -82,2 -82,-22 Z"
          fill="#EAF6F4"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Ribbed grooves on inverted funnel */}
        <path d="M-78,-42 Q0,-34 78,-42" stroke="#119DA4" strokeOpacity={0.5} strokeWidth={2} />

        {/* Inverted Blue Screw Cap on Bottle Neck */}
        <rect
          x={-25}
          y={46}
          width={50}
          height={18}
          rx={4}
          fill={capColor}
          stroke="#114B5F"
          strokeWidth={2.5}
        />

        {/* Physics-Accurate Straight Wick/Straw passing THROUGH neck & cap into lower reservoir! */}
        <rect
          x={-6}
          y={-48}
          width={12}
          height={188}
          rx={6}
          fill={strawColor}
          stroke="#114B5F"
          strokeWidth={2.4}
        />

        {/* Soil Dome & Sprouting Leaves */}
        <path
          d="M-74,-74 C-54,-98 54,-98 74,-74 C56,-54 -56,-54 -74,-74 Z"
          fill="#8D6E52"
          stroke="#114B5F"
          strokeWidth={2.4}
        />
        <rect
          x={-86}
          y={-12}
          width={172}
          height={12}
          rx={6}
          fill="#119DA4"
          stroke="#114B5F"
          strokeWidth={2}
        />
        <motion.g
          animate={{ rotate: [-1.5, 1.5, -1.5] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "0px -74px" }}
        >
          <path d="M0,-74 C-4,-116 -46,-152 -70,-140 C-56,-110 -22,-86 0,-74 Z" fill="#49974E" stroke="#114B5F" strokeWidth={2.6} />
          <path d="M0,-74 C6,-124 50,-160 74,-142 C56,-110 22,-86 0,-74 Z" fill="#49974E" stroke="#114B5F" strokeWidth={2.6} />
          <path d="M0,-74 C-12,-130 10,-174 0,-182 C-12,-168 -18,-124 0,-74 Z" fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.4} />
        </motion.g>
      </g>
    );
  }

  if (archetype === "cap_mosaic") {
    const capCoords = [
      [-86, -68], [-28, -68], [30, -68], [88, -68],
      [-86, -12], [-28, -12], [30, -12], [88, -12],
      [-86, 44],  [-28, 44],  [30, 44],  [88, 44],
    ];
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={146} rx={152} ry={16} fill="#114B5F" fillOpacity={0.1} />
        {/* Isometric Kraft Cardboard Backing Board */}
        <path
          d="M-148,-124 L118,-124 L152,-96 L152,116 L-114,116 L-148,88 Z"
          fill="#C6A476"
          stroke="#114B5F"
          strokeWidth={3}
        />
        <rect
          x={-136}
          y={-112}
          width={274}
          height={214}
          rx={10}
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        {/* Mosaic Grid of Blue & Mint Caps */}
        {capCoords.map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx}, ${cy})`}>
            <circle
              cx={0}
              cy={0}
              r={22}
              fill={idx % 3 === 0 ? "#119DA4" : idx % 5 === 0 ? "#49974E" : capColor}
              stroke="#114B5F"
              strokeWidth={2.4}
            />
            <circle cx={0} cy={0} r={14} fill="#FFFFFF" fillOpacity={0.22} />
          </g>
        ))}
      </g>
    );
  }

  if (archetype === "cable_spool") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={156} rx={138} ry={16} fill="#114B5F" fillOpacity={0.1} />
        {/* Bottom Flange (Cut Bottle Collar Ring) */}
        <ellipse cx={0} cy={104} rx={126} ry={34} fill="#C9FFE2" stroke="#114B5F" strokeWidth={3.2} />
        {/* Inner Kraft Core Cylinder + Wrapped Teal Cable */}
        <rect x={-72} y={-58} width={144} height={158} fill="#E8D8C3" stroke="#114B5F" strokeWidth={3} />
        {[-28, -4, 20, 44, 68].map((cy) => (
          <path
            key={cy}
            d={`M-74,${cy} Q0,${cy + 20} 74,${cy}`}
            fill="none"
            stroke="#119DA4"
            strokeWidth={11}
            strokeLinecap="round"
          />
        ))}
        {/* Loose USB Plug Tail */}
        <path d="M74,44 C132,48 144,104 114,126" fill="none" stroke="#119DA4" strokeWidth={8} />
        <rect x={96} y={118} width={28} height={22} rx={4} fill="#114B5F" />
        {/* Top Cut Bottle Collar Flange */}
        <ellipse cx={0} cy={-58} rx={126} ry={34} fill="#EAF6F4" stroke="#114B5F" strokeWidth={3.2} />
        <ellipse cx={0} cy={-58} rx={46} ry={13} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.5} />
      </g>
    );
  }

  if (archetype === "drawer_divider") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={166} rx={162} ry={18} fill="#114B5F" fillOpacity={0.1} />
        {/* Isometric Open Kraft Box Tray */}
        <path
          d="M-156,-42 L-86,-106 L158,-106 L88,-42 Z"
          fill="#DFC49C"
          stroke="#114B5F"
          strokeWidth={3}
        />
        <path
          d="M88,-42 L158,-106 L158,64 L88,128 Z"
          fill="#C6A476"
          stroke="#114B5F"
          strokeWidth={3}
        />
        <rect x={-156} y={-42} width={244} height={170} rx={6} fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
        {/* Slotted Bottle Divider Cups Inside Box */}
        <rect x={-136} y={-22} width={96} height={128} rx={12} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.6} />
        <rect x={-26} y={-22} width={96} height={128} rx={12} fill="#EAF6F4" stroke="#114B5F" strokeWidth={2.6} />
        {/* Trim Ribbon */}
        <rect x={-156} y={64} width={244} height={26} fill="#119DA4" fillOpacity={0.85} stroke="#114B5F" strokeWidth={2.2} />
      </g>
    );
  }

  if (archetype === "cardboard_desk_tray") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={166} rx={174} ry={18} fill="#114B5F" fillOpacity={0.1} />
        {/* Isometric Outer Corrugated Kraft Tray */}
        <path d="M-158,-28 L34,-94 L158,-22 L-34,54 Z" fill="#FAFDFC" stroke="#114B5F" strokeWidth={2.8} />
        <path d="M-158,-28 L-34,54 L-34,142 L-158,64 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3} />
        <path d="M-34,54 L158,-22 L158,68 L-34,142 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3} />
        {/* Fold & Score Lines + Interlocking Inner Dividers */}
        <path d="M-98,12 L94,-58 L94,20 L-98,90 Z" fill="#C9FFE2" fillOpacity={0.68} stroke="#114B5F" strokeWidth={2.4} />
        <line x1={-66} y1={-56} x2={56} y2={16} stroke="#114B5F" strokeWidth={2.8} />
        <line x1={-158} y1={16} x2={-34} y2={98} stroke="#119DA4" strokeWidth={2} strokeDasharray="6 5" />
        <line x1={-34} y1={98} x2={158} y2={24} stroke="#119DA4" strokeWidth={2} strokeDasharray="6 5" />
        {/* Pen & Sticky Note Tabs Inside Compartment */}
        <rect x={-16} y={-88} width={12} height={74} rx={4} fill="#119DA4" stroke="#114B5F" strokeWidth={2.2} transform="rotate(18 -10 -50)" />
        <rect x={16} y={-62} width={54} height={42} rx={4} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.2} transform="rotate(-12 42 -40)" />
      </g>
    );
  }

  if (archetype === "cardboard_phone_stand") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={172} rx={152} ry={16} fill="#114B5F" fillOpacity={0.1} />
        {/* Back A-Frame Corrugated Support Strut */}
        <path d="M18,-108 L108,136 L44,136 L-8,-16 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3} />
        {/* Front Slotted Inclined Kraft Panel */}
        <path d="M-86,128 L-10,-124 L42,-124 L-24,128 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
        {/* Bottom Shelf Catch Lip + Tab Joint */}
        <path d="M-112,92 L-14,122 L-14,154 L-112,124 Z" fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.8} />
        <line x1={-28} y1={134} x2={106} y2={134} stroke="#119DA4" strokeWidth={3} strokeDasharray="7 5" />
        {/* Minimalist Phone Silhouette Resting in Slot */}
        <path d="M-76,92 L-18,-96 L58,-96 L0,92 Z" fill="#FAFDFC" stroke="#114B5F" strokeWidth={2.8} />
        <path d="M-64,76 L-12,-78 L44,-78 L-8,76 Z" fill="#119DA4" fillOpacity={0.22} stroke="#119DA4" strokeWidth={1.8} />
      </g>
    );
  }

  if (archetype === "cardboard_mail_pocket") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={176} rx={140} ry={15} fill="#114B5F" fillOpacity={0.1} />
        {/* Flat Folded Corrugated Backplate with Hanging Tab Hole */}
        <path d="M-116,-162 L116,-162 L116,144 L-116,144 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3.2} />
        <circle cx={0} cy={-132} r={14} fill="#FAFDFC" stroke="#114B5F" strokeWidth={2.6} />
        {/* Crisp Paper Envelope & Postcards Tucked Inside Flat Pocket */}
        <rect x={-82} y={-96} width={164} height={110} rx={6} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.6} />
        <path d="M-82,-96 L0,-34 L82,-96" fill="none" stroke="#119DA4" strokeWidth={2.4} />
        {/* Front Scored Origami-Fold Kraft Pocket Flap */}
        <path d="M-116,-24 L0,22 L116,-24 L116,144 L-116,144 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
        <path d="M-104,-14 L-104,132 L104,132 L104,-14" fill="none" stroke="#119DA4" strokeWidth={2.2} strokeDasharray="7 5" />
        {/* Folded Accent Strip + Bottom Key Hook Tab */}
        <rect x={-96} y={48} width={192} height={26} rx={4} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.2} />
      </g>
    );
  }

  if (archetype === "cardboard_magazine_holder") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={174} rx={148} ry={16} fill="#114B5F" fillOpacity={0.1} />
        {/* Inside Back Wall & Vertical Colored Folders */}
        <path d="M-108,-148 L-108,128 L20,164 L20,-42 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3} />
        <path d="M-78,-126 L18,-154 L46,-142 L46,118 L-78,108 Z" fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.4} />
        <path d="M-42,-104 L52,-130 L78,-118 L78,126 L-42,116 Z" fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.4} />
        {/* Angled Side-Cut Corrugated Front/Side Spine */}
        <path d="M-108,-148 L-28,-168 L112,-28 L112,138 L20,164 L20,18 L-108,-148 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
        <path d="M20,18 L112,-28 L112,138 L20,164 Z" fill="#DFC49C" stroke="#114B5F" strokeWidth={3} />
        {/* Fold/Score Lines */}
        <line x1={-100} y1={120} x2={16} y2={152} stroke="#119DA4" strokeWidth={2.4} strokeDasharray="7 5" />
      </g>
    );
  }

  if (archetype === "cardboard_cable_box") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={170} rx={166} ry={17} fill="#114B5F" fillOpacity={0.1} />
        {/* Lidded Isometric Corrugated Box Body */}
        <path d="M-148,-42 L14,-114 L152,-42 L-10,30 Z" fill="#FAFDFC" stroke="#114B5F" strokeWidth={3} />
        <path d="M-148,-42 L-10,30 L-10,144 L-148,70 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
        <path d="M-10,30 L152,-42 L152,70 L-10,144 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3.2} />
        {/* Hinged Top Kraft Lid Lip */}
        <path d="M-154,-50 L14,-124 L158,-50 L-10,24 Z" fill="#C9FFE2" fillOpacity={0.85} stroke="#114B5F" strokeWidth={2.8} />
        {/* Clean U-Shaped Side Cord Pass-Through Notches + Exiting Teal Cables */}
        <path d="M44,12 L44,54 C44,64 68,64 68,54 L68,2 Z" fill="#114B5F" />
        <path d="M104,-14 L104,28 C104,38 128,38 128,28 L128,-24 Z" fill="#114B5F" />
        <path d="M56,48 C72,96 122,94 156,118" fill="none" stroke="#119DA4" strokeWidth={5} />
        <path d="M116,22 C136,64 166,54 182,78" fill="none" stroke="#49974E" strokeWidth={4.5} />
        <line x1={-140} y1={-12} x2={-14} y2={54} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="6 5" />
      </g>
    );
  }

  if (archetype === "cardboard_acoustic_amplifier") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={166} rx={168} ry={17} fill="#114B5F" fillOpacity={0.1} />
        {/* Back Angled Acoustic Cradle Spine */}
        <path d="M-136,-54 L-26,-116 L84,-52 L-26,12 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3} />
        {/* Left & Right Flared Twin Sound Baffle Wings */}
        <path d="M-136,-54 L-156,96 L-26,142 L-26,12 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
        <path d="M-26,12 L84,-52 L114,98 L-26,142 Z" fill="#DFC49C" stroke="#114B5F" strokeWidth={3.2} />
        {/* Deep Flared Horn Mouth Aperture */}
        <path d="M-12,26 L74,-24 L94,82 L-12,120 Z" fill="#114B5F" fillOpacity={0.88} stroke="#114B5F" strokeWidth={2.4} />
        {/* Top Phone Cradle Slot */}
        <path d="M-92,-56 L-18,-96 L12,-78 L-62,-38 Z" fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.6} />
        {/* Score Creases */}
        <line x1={-136} y1={24} x2={-26} y2={78} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="6 5" />
        {/* Animated Concentric Sound-Wave Arcs Radiating Outward */}
        <motion.g
          animate={{ opacity: [0.35, 1, 0.35], scale: [0.95, 1.06, 0.95] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "76px 34px" }}
        >
          <path d="M98,4 C122,22 122,58 98,76" fill="none" stroke="#119DA4" strokeWidth={3.4} />
          <path d="M122,-14 C156,14 156,66 122,94" fill="none" stroke="#49974E" strokeWidth={3.2} />
          <path d="M146,-32 C190,8 190,74 146,114" fill="none" stroke="#119DA4" strokeOpacity={0.65} strokeWidth={2.6} />
        </motion.g>
      </g>
    );
  }

  if (archetype === "garden_spinner" || archetype === "kinetic_mobile") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={176} rx={104} ry={14} fill="#114B5F" fillOpacity={0.1} />
        {/* Hanging Cord / Vertical Fishing Line Above */}
        <path d="M-16,-162 C-16,-188 16,-188 16,-162" fill="none" stroke="#119DA4" strokeWidth={3.5} />
        <line x1={0} y1={-162} x2={0} y2={-116} stroke="#119DA4" strokeWidth={3} strokeDasharray="5 4" />

        {/* Central Pivot Straw Axle */}
        <rect
          x={-7}
          y={-122}
          width={14}
          height={270}
          rx={6}
          fill={strawColor}
          stroke="#114B5F"
          strokeWidth={2.6}
        />

        {/* Upper Bottle Shoulder Hub */}
        <path
          d="M-24,-120 L24,-120 L58,-72 L-58,-72 Z"
          fill="#EAF6F4"
          stroke="#114B5F"
          strokeWidth={3}
        />
        <rect x={-26} y={-136} width={52} height={18} rx={4} fill={capColor} stroke="#114B5F" strokeWidth={2.6} />

        {/* Curved Angled 1.5 cm Wind Vane Blades Fanning Outward */}
        <motion.g
          animate={{ scaleX: [1, 0.92, 1] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "0px 10px" }}
        >
          {/* Left Wind Blades (angled outward) */}
          <path
            d="M-58,-72 C-118,-48 -134,12 -106,56 L-64,46 C-86,12 -74,-34 -36,-66 Z"
            fill="#C9FFE2"
            stroke="#114B5F"
            strokeWidth={2.8}
          />
          <path
            d="M-50,-56 C-92,-22 -96,34 -72,82 L-38,76 C-56,36 -54,-14 -24,-52 Z"
            fill="#EAF6F4"
            stroke="#114B5F"
            strokeWidth={2.6}
          />
          {/* Right Wind Blades (counter-angled outward) */}
          <path
            d="M58,-72 C118,-48 134,12 106,56 L64,46 C86,12 74,-34 36,-66 Z"
            fill="#119DA4"
            fillOpacity={0.28}
            stroke="#114B5F"
            strokeWidth={2.8}
          />
          <path
            d="M50,-56 C92,-22 96,34 72,82 L38,76 C56,36 54,-14 24,-52 Z"
            fill="#C9FFE2"
            stroke="#114B5F"
            strokeWidth={2.6}
          />
        </motion.g>

        {/* Bottom Balance Cap & Collar Ring */}
        <path
          d="M-54,76 L54,76 L46,112 L-46,112 Z"
          fill="#E8D8C3"
          stroke="#114B5F"
          strokeWidth={2.8}
        />
        <rect
          x={-28}
          y={112}
          width={56}
          height={24}
          rx={6}
          fill={capColor}
          stroke="#114B5F"
          strokeWidth={2.8}
        />

        {/* Balanced Rotational Spin Arrows */}
        <path
          d="M-112,118 C-62,150 62,150 112,118"
          fill="none"
          stroke="#119DA4"
          strokeWidth={3.2}
          strokeDasharray="8 6"
        />
        <polygon points="122,112 106,112 114,126" fill="#119DA4" />
        <polygon points="-122,112 -106,112 -114,126" fill="#119DA4" />
      </g>
    );
  }

  if (archetype === "vertical_planter") {
    return (
      <g>
        {glowRing}
        {/* Vertical Hanging Strut Rails */}
        <line x1={-94} y1={-170} x2={-94} y2={160} stroke="#119DA4" strokeWidth={5} />
        <line x1={94} y1={-170} x2={94} y2={160} stroke="#119DA4" strokeWidth={5} />
        {/* Upper Bottle Pod */}
        <g transform="translate(0, -64)">
          <rect x={-118} y={-38} width={236} height={82} rx={36} fill="#EAF6F4" stroke="#114B5F" strokeWidth={3} />
          <rect x={-130} y={-14} width={16} height={28} rx={4} fill={capColor} stroke="#114B5F" strokeWidth={2.4} />
          <path d="M-74,-38 C-48,-84 22,-88 46,-38 Z" fill="#49974E" stroke="#114B5F" strokeWidth={2.4} />
          <rect x={-70} y={-4} width={140} height={34} fill="#E8D8C3" stroke="#114B5F" strokeWidth={2} />
        </g>
        {/* Lower Staggered Bottle Pod */}
        <g transform="translate(0, 74)">
          <rect x={-118} y={-38} width={236} height={82} rx={36} fill="#EAF6F4" stroke="#114B5F" strokeWidth={3} />
          <rect x={114} y={-14} width={16} height={28} rx={4} fill={capColor} stroke="#114B5F" strokeWidth={2.4} />
          <path d="M-42,-38 C-12,-86 58,-84 78,-38 Z" fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.4} />
          <rect x={-70} y={-4} width={140} height={34} fill="#119DA4" fillOpacity={0.8} stroke="#114B5F" strokeWidth={2} />
        </g>
      </g>
    );
  }

  if (archetype === "bird_feeder") {
    return (
      <g>
        {glowRing}
        <ellipse cx={0} cy={176} rx={126} ry={16} fill="#114B5F" fillOpacity={0.1} />
        <path d="M-24,-154 C-24,-190 24,-190 24,-154" fill="none" stroke="#119DA4" strokeWidth={4} />
        <rect x={-26} y={-158} width={52} height={20} rx={5} fill={capColor} stroke="#114B5F" strokeWidth={2.8} />
        <path
          d="M-22,-138 L22,-138 C28,-112 70,-94 70,-66 L70,126 C70,144 50,152 0,152 C-50,152 -70,144 -70,126 L-70,-66 C-70,-94 -28,-112 -22,-138 Z"
          fill="#FAFDFC"
          stroke="#114B5F"
          strokeWidth={3.2}
        />
        <path d="M-67,14 C-24,4 24,18 67,10 L67,126 C67,140 48,148 0,148 C-48,148 -67,140 -67,126 Z" fill="#E8D8C3" />
        <rect x={-72} y={66} width={28} height={36} rx={10} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.5} />
        <rect x={44} y={66} width={28} height={36} rx={10} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.5} />
        <rect x={-136} y={110} width={272} height={14} rx={7} fill="#49974E" stroke="#114B5F" strokeWidth={2.6} />
        <path d="M-112,138 L112,138 L94,172 L-94,172 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3} />
      </g>
    );
  }

  if (archetype === "lamp_diffuser") {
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
        <path d="M-64,-138 L64,-138 L108,24 L-108,24 Z" fill="#FFFFFF" stroke="#114B5F" strokeWidth={3.2} />
        {[-52, -26, 0, 26, 52].map((lx) => (
          <line key={lx} x1={lx * 0.6} y1={-138} x2={lx * 1.3} y2={24} stroke="#119DA4" strokeOpacity={0.45} strokeWidth={2} />
        ))}
        <rect x={-108} y={10} width={216} height={16} rx={6} fill="#119DA4" stroke="#114B5F" strokeWidth={2.5} />
        <path d="M-58,26 L58,26 L72,154 C72,166 50,170 0,170 C-50,170 -72,166 -72,154 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
      </g>
    );
  }

  // desk_caddy (cut ribbed bottle bases wrapped in kraft/linen inside trimmed cardboard tray + pens/straws)
  return (
    <g>
      {glowRing}
      <ellipse cx={0} cy={172} rx={160} ry={18} fill="#114B5F" fillOpacity={0.1} />
      <g transform="translate(-58, 10)">
        <rect x={-18} y={-152} width={12} height={82} rx={4} fill={strawColor} stroke="#114B5F" strokeWidth={2.2} transform="rotate(-10 -12 -110)" />
        <rect x={8} y={-166} width={10} height={96} rx={3} fill="#49974E" stroke="#114B5F" strokeWidth={2.2} transform="rotate(8 12 -118)" />
        <path d="M-54,-92 L54,-92 L54,142 C54,154 38,158 0,158 C-38,158 -54,154 -54,142 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3} />
        <rect x={-54} y={-24} width={108} height={58} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.2} />
        <ellipse cx={0} cy={-92} rx={54} ry={12} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.8} />
      </g>
      <g transform="translate(56, 52)">
        <rect x={-8} y={-114} width={16} height={68} rx={4} fill="#E8D8C3" stroke="#114B5F" strokeWidth={2.2} transform="rotate(14 0 -80)" />
        <path d="M-52,-64 L52,-64 L52,104 C52,114 36,118 0,118 C-36,118 -52,114 -52,104 Z" fill="#FAFDFC" stroke="#114B5F" strokeWidth={3} />
        <rect x={-52} y={-4} width={104} height={64} fill="#119DA4" fillOpacity={0.85} stroke="#114B5F" strokeWidth={2.2} />
        <ellipse cx={0} cy={-64} rx={52} ry={11} fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.6} />
      </g>
      <path d="M-132,124 L132,124 L118,166 L-118,166 Z" fill="#DFC49C" stroke="#114B5F" strokeWidth={3} />
    </g>
  );
}

export function BlueprintCanvas({
  mode,
  visualArchetype,
  sceneObjects,
  itemsDetected = [],
  step,
  title = "",
  className = "",
}: BlueprintCanvasProps) {
  const [replaySeed, setReplaySeed] = useState(0);

  const archetype = useMemo(
    () => resolveArchetype(visualArchetype, title, step, itemsDetected),
    [visualArchetype, title, step, itemsDetected]
  );

  // Real physical profiles + colors synced from Gemini's items_detected
  const inventoryItems = useMemo(() => {
    if (itemsDetected.length > 0) {
      return itemsDetected.map((item, idx) => ({
        id: item.id || `inv-${idx + 1}`,
        label: item.label,
        qty: item.quantity ?? 1,
        profile: inferProfile(item.visual_profile, item.label, item.material),
        capColor: item.cap_color || "#2563EB",
        accentColor: item.accent_color || "#119DA4",
      }));
    }
    if (sceneObjects && sceneObjects.length > 0) {
      return sceneObjects.map((o, idx) => ({
        id: o.id || `inv-${idx + 1}`,
        label: o.label,
        qty: o.quantity ?? 1,
        profile: inferProfile(o.visual_profile, o.label, o.type),
        capColor: o.cap_color || "#2563EB",
        accentColor: o.accent_color || "#119DA4",
      }));
    }
    const isDefaultCardboard = archetype.startsWith("cardboard_");
    return [
      {
        id: "inv-1",
        label: isDefaultCardboard ? "Kraft Box Blank" : "PET Bottle",
        qty: 1,
        profile: (isDefaultCardboard
          ? "open_folded_box"
          : "ribbed_pet_bottle") as VisualProfile,
        capColor: "#2563EB",
        accentColor: "#119DA4",
      },
    ];
  }, [itemsDetected, sceneObjects, archetype]);

  const isCardboardOnly = useMemo(() => {
    if (CARDBOARD_ARCHETYPES.has(archetype)) return true;
    return isCardboardOnlyInventory(itemsDetected);
  }, [archetype, itemsDetected]);

  // Identify exact target item for measure/cut/trim steps (strictly forbids bottle fallback for cardboard-only)
  const activeTarget = useMemo(() => {
    const targetText = `${step?.target_items?.join(" ") ?? ""} ${step?.title ?? ""} ${step?.instruction ?? ""}`.toLowerCase();
    const matched = inventoryItems.find(
      (it) =>
        targetText.includes(it.label.toLowerCase()) ||
        (it.profile.includes("straw") && /straw|wick|شفاط/.test(targetText)) ||
        ((it.profile.includes("box") || it.profile === "flat_sheet") &&
          /box|cardboard|kraft|sheet|panel|كرتون/.test(targetText)) ||
        (it.profile === "plastic_cap" && /cap|lid|غطاء/.test(targetText))
    );
    return matched ?? inventoryItems[0];
  }, [inventoryItems, step]);

  // Representative cap & straw colors for realistic final assembly tinting
  const primaryCapColor =
    inventoryItems.find((i) => i.capColor)?.capColor ||
    inventoryItems.find((i) => i.profile === "plastic_cap")?.accentColor ||
    "#2563EB";
  const primaryStrawColor =
    inventoryItems.find((i) => i.profile.includes("straw"))?.accentColor || "#119DA4";

  // CAD cm measurements extracted cleanly
  const totalCm =
    step?.total_cm ??
    (activeTarget.profile.includes("straw") ? 19 : activeTarget.profile.includes("box") ? 24 : 20);
  const keepCm =
    step?.keep_cm ??
    extractFirstNumber(`${step?.cut_or_action_label ?? ""} ${step?.instruction ?? ""}`) ??
    (activeTarget.profile.includes("straw") ? 4 : 12);
  const baseWidthCm =
    step?.base_width_cm ?? (activeTarget.profile.includes("straw") ? 0.6 : 6.5);

  const isPunchHole =
    mode === "punch_hole" ||
    (mode === "trim_punch" &&
      /hole|punch|cap|غطاء|ثقب/i.test(
        `${step?.target_items?.join(" ")} ${step?.title} ${step?.instruction}`
      ));
  const isTrimStraw =
    !isCardboardOnly &&
    (mode === "trim_straw" ||
      ((mode === "cut_prep" || mode === "measure_mark" || mode === "trim_punch") &&
        (activeTarget.profile.includes("straw") ||
          /straw|wick|شفاط/i.test(
            `${step?.target_items?.join(" ")} ${step?.title}`
          ))));
  const isThreadStraw = !isCardboardOnly && mode === "thread_straw";
  const isFillWater = !isCardboardOnly && mode === "fill_water";
  const isFillSoil = !isCardboardOnly && mode === "fill_soil";
  const isMeasureCutTrim =
    !isPunchHole &&
    !isThreadStraw &&
    !isFillWater &&
    !isFillSoil &&
    (isTrimStraw ||
      mode === "measure_mark" ||
      mode === "cut_prep" ||
      mode === "trim_punch");
  const isAssemblyOrGlue =
    (!isThreadStraw && (mode === "assembly" || mode === "glue_cure")) ||
    (isCardboardOnly &&
      (mode === "thread_straw" || mode === "fill_water" || mode === "fill_soil"));

  const actionBlob = `${step?.cut_or_action_label || ""} ${step?.title || ""} ${step?.instruction || ""}`.toLowerCase();
  const isCardboardNotches =
    isCardboardOnly &&
    (mode === "cut_prep" || mode === "trim_punch") &&
    /notch|u-shaped|pass-through|cord\s*slot|cable\s*slot|aperture|slot|فتحة/.test(actionBlob);
  const isCardboardCreaseWalls =
    isCardboardOnly &&
    (mode === "trim_punch" || mode === "cut_prep") &&
    !isCardboardNotches &&
    /crease|pre-fold|fold\s*wall|90[\s-]*deg|bend\s*wall|score\s*line|طي|ثني/.test(actionBlob);
  const isCardboardMeasureScore = isCardboardOnly && mode === "measure_mark";
  const hasActualDiscard =
    (mode === "cut_prep" || mode === "trim_straw") &&
    !isCardboardNotches &&
    !isCardboardCreaseWalls &&
    ((step?.discard_cm ?? 0) > 0 || (Boolean(step?.show_discard) && keepCm < totalCm));

  const isSpinnerArchetype =
    !isCardboardOnly &&
    (archetype === "garden_spinner" || archetype === "kinetic_mobile");
  const isPlanterArchetype =
    !isCardboardOnly && archetype === "self_watering_planter";

  const holeCm = step?.hole_cm ?? 0.6;
  const pebblesCm = step?.pebbles_cm ?? 2;
  const soilCm = step?.soil_cm ?? 5;
  const waterLineCm = step?.keep_cm ?? 6;
  const reservoirTotalCm = step?.total_cm ?? 12;

  const targetOneLabel = step?.target_items?.[0]
    ? formatHumanLabel(step.target_items[0])
    : "";
  const targetTwoLabel = step?.target_items?.[1]
    ? formatHumanLabel(step.target_items[1])
    : "";

  const { fit, placedCallouts } = useMemo(() => {
    const isConcept = mode === "concept";

    if (mode === "inventory") {
      // Expand each detected entry by quantity cleanly (up to 8 visible icons so all 4 bottles / open box / straws render!)
      const expanded: Array<(typeof inventoryItems)[number] & { drawId: string }> = [];
      for (const it of inventoryItems) {
        const copies = Math.min(4, Math.max(1, it.qty));
        for (let c = 0; c < copies; c++) {
          expanded.push({ ...it, drawId: `${it.id}-copy-${c}` });
        }
      }
      const list = expanded.slice(0, 8);
      const cols = list.length <= 4 ? list.length : Math.ceil(list.length / 2);
      const rows = list.length <= 4 ? 1 : 2;
      const colGap = 136;
      const rowGap = 275;

      const rawBounds: RawBounds = {
        minX: -((cols - 1) * colGap) / 2 - 78,
        maxX: ((cols - 1) * colGap) / 2 + 78,
        minY: -((rows - 1) * rowGap) / 2 - 140,
        maxY: ((rows - 1) * rowGap) / 2 + 135,
      };
      const f = computeFitTransform(rawBounds, true);

      // Anchor ONE clean formatted pill per unique item group
      const rawCallouts: CalloutItem[] = inventoryItems.map((group) => {
        const firstIdx = list.findIndex((x) => x.id === group.id);
        const idx = firstIdx >= 0 ? firstIdx : 0;
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rx = (col - (cols - 1) / 2) * colGap;
        const ry = (row - (rows - 1) / 2) * rowGap;
        const mapped = f.mapPoint(rx, ry - 20);
        const qtyPrefix = group.qty > 1 ? `${group.qty}× ` : "1× ";
        return {
          id: group.id,
          label: `${qtyPrefix}${formatHumanLabel(group.label)}`,
          ax: mapped.x,
          ay: mapped.y,
        };
      });

      return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
    }

    if (isPunchHole) {
      const rawBounds: RawBounds = { minX: -145, maxX: 195, minY: -145, maxY: 160 };
      const f = computeFitTransform(rawBounds, true);
      const capEdge = f.mapPoint(-86, -42);
      const holeCtr = f.mapPoint(0, 0);
      return {
        fit: f,
        placedCallouts: layoutSideMarginCallouts([
          {
            id: "cap-body",
            label: formatHumanLabel(
              step?.target_items?.[0] || (isCardboardOnly ? "Kraft Panel" : "Cap 1")
            ),
            ax: capEdge.x,
            ay: capEdge.y,
            side: "left",
          },
          {
            id: "cap-hole",
            label: isCardboardOnly ? `${holeCm} cm Slot/Hole` : `${holeCm} cm Hole`,
            ax: holeCtr.x,
            ay: holeCtr.y,
            side: "right",
          },
        ]),
      };
    }

    if (isThreadStraw) {
      const rawBounds: RawBounds = { minX: -130, maxX: 130, minY: -175, maxY: 165 };
      const f = computeFitTransform(rawBounds, true);
      const strawPt = f.mapPoint(0, -82);
      const capPt = f.mapPoint(36, 12);
      const axleLabel = isPlanterArchetype
        ? "Straw Wick"
        : isSpinnerArchetype
          ? targetOneLabel || "Pivot Straw"
          : targetOneLabel || "Center Axle Straw";
      const capLabel = isPlanterArchetype
        ? "Cap Center Hole"
        : targetTwoLabel || (isSpinnerArchetype ? "Balance Cap" : "Cap Center Hole");
      return {
        fit: f,
        placedCallouts: layoutSideMarginCallouts([
          { id: "thr-straw", label: axleLabel, ax: strawPt.x, ay: strawPt.y, side: "left" },
          { id: "thr-cap", label: capLabel, ax: capPt.x, ay: capPt.y, side: "right" },
        ]),
      };
    }

    if (isFillWater || isFillSoil) {
      const rawBounds: RawBounds = { minX: -130, maxX: 205, minY: -165, maxY: 170 };
      const f = computeFitTransform(rawBounds, true);
      const layerPt = f.mapPoint(-42, 42);
      return {
        fit: f,
        placedCallouts: layoutSideMarginCallouts([
          {
            id: "fill-target",
            label: isFillWater ? `${waterLineCm} cm Water` : `${soilCm} cm Soil`,
            ax: layerPt.x,
            ay: layerPt.y,
            side: "left",
          },
        ]),
      };
    }

    if (isMeasureCutTrim) {
      if (isCardboardNotches) {
        const rawBounds: RawBounds = { minX: -175, maxX: 195, minY: -175, maxY: 175 };
        const f = computeFitTransform(rawBounds, true);
        const notchPt = f.mapPoint(-38, -28);
        const wallPt = f.mapPoint(72, 54);
        return {
          fit: f,
          placedCallouts: layoutSideMarginCallouts([
            { id: "cb-notches", label: "U-Cord Notches", ax: notchPt.x, ay: notchPt.y, side: "left" },
            { id: "cb-wall", label: "Kraft Side Wall", ax: wallPt.x, ay: wallPt.y, side: "right" },
          ]),
        };
      }

      if (isCardboardCreaseWalls) {
        const rawBounds: RawBounds = { minX: -175, maxX: 175, minY: -185, maxY: 165 };
        const f = computeFitTransform(rawBounds, true);
        const wallPt = f.mapPoint(-72, -48);
        const hingePt = f.mapPoint(48, 86);
        return {
          fit: f,
          placedCallouts: layoutSideMarginCallouts([
            { id: "cb-fold90", label: "90° Fold Wall", ax: wallPt.x, ay: wallPt.y, side: "left" },
            { id: "cb-hinge", label: "Score Hinge Line", ax: hingePt.x, ay: hingePt.y, side: "right" },
          ]),
        };
      }

      const rawBounds: RawBounds = {
        minX: -145,
        maxX: 390,
        minY: -185,
        maxY: 185,
      };
      const f = computeFitTransform(rawBounds, true);
      const keepRatioLocal = Math.min(0.8, Math.max(0.2, keepCm / Math.max(1, totalCm)));
      const cutYLocal = 115 - 230 * keepRatioLocal;

      const keptAnchor = f.mapPoint(-24, isCardboardMeasureScore ? 0 : (cutYLocal + 115) / 2);
      const discardAnchor = f.mapPoint(-24, (-115 + cutYLocal) / 2);

      const rawCallouts: CalloutItem[] = [
        {
          id: "kept-part",
          label: isCardboardMeasureScore ? `${baseWidthCm}×${totalCm} Blank` : `Keep ${keepCm} cm`,
          ax: keptAnchor.x,
          ay: keptAnchor.y,
          side: "left",
        },
        ...(hasActualDiscard
          ? [
              {
                id: "discard-part",
                label: "Cut & Discard",
                ax: discardAnchor.x,
                ay: discardAnchor.y,
                side: "left" as const,
              },
            ]
          : []),
      ];
      return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
    }

    if (isAssemblyOrGlue) {
      const rawBounds: RawBounds = {
        minX: -175,
        maxX: 180,
        minY: -195,
        maxY: 180,
      };
      const f = computeFitTransform(rawBounds, true);
      const upperAnchor = f.mapPoint(
        isCardboardOnly ? -64 : isSpinnerArchetype ? -84 : -24,
        isCardboardOnly ? -74 : isSpinnerArchetype ? -18 : -84
      );
      const joinAnchor = f.mapPoint(
        isCardboardOnly ? 16 : isSpinnerArchetype ? 24 : 32,
        isCardboardOnly ? 18 : isSpinnerArchetype ? 108 : 12
      );
      const primaryPart =
        targetOneLabel ||
        (isCardboardOnly
          ? "Folded Kraft Box"
          : isSpinnerArchetype
            ? "Wind Vanes"
            : formatHumanLabel(activeTarget.label));
      const secondaryPart =
        mode === "glue_cure"
          ? isCardboardOnly
            ? "3 mm Glue Seams"
            : "Glue & Cure"
          : targetTwoLabel ||
            (isCardboardOnly
              ? "Dry-Fit 90° Box"
              : isSpinnerArchetype
                ? "Balance Cap"
                : isPlanterArchetype
                  ? "Reservoir Base"
                  : "Bonded Tray");
      const rawCallouts: CalloutItem[] = [
        {
          id: "asm-top",
          label: primaryPart,
          ax: upperAnchor.x,
          ay: upperAnchor.y,
          side: "left",
        },
        {
          id: "asm-glue",
          label: secondaryPart,
          ax: joinAnchor.x,
          ay: joinAnchor.y,
          side: "right",
        },
      ];
      return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
    }

    // Concept & Final modes
    const rawBounds: RawBounds = {
      minX: -165,
      maxX: 165,
      minY: -190,
      maxY: 180,
    };
    const f = computeFitTransform(rawBounds, !isConcept);

    if (isConcept) {
      return { fit: f, placedCallouts: [] as PlacedCallout[] };
    }

    if (isSpinnerArchetype) {
      const bladePt = f.mapPoint(-114, -22);
      const stripPt = f.mapPoint(98, 22);
      const axlePt = f.mapPoint(0, -108);
      const capPt = f.mapPoint(24, 124);
      return {
        fit: f,
        placedCallouts: layoutSideMarginCallouts([
          { id: "spin-axle", label: "Pivot Straw", ax: axlePt.x, ay: axlePt.y, side: "left" },
          { id: "spin-vane", label: "Wind Vane", ax: bladePt.x, ay: bladePt.y, side: "left" },
          { id: "spin-strip", label: "Cut Strip 1.5 cm", ax: stripPt.x, ay: stripPt.y, side: "right" },
          { id: "spin-cap", label: "Balance Cap", ax: capPt.x, ay: capPt.y, side: "right" },
        ]),
      };
    }

    const domainLabelMap: Record<VisualArchetype, [string, string]> = {
      self_watering_planter: ["Inverted Top", "Wick & Water"],
      garden_spinner: ["Wind Vane", "Balance Cap"],
      kinetic_mobile: ["Wind Vane", "Balance Cap"],
      desk_caddy: ["Cut Holder Cups", "Kraft Base Tray"],
      cap_mosaic: ["Cap Grid Inlay", "Kraft Backing"],
      cable_spool: ["Bottle Flanges", "Central Core"],
      drawer_divider: ["Divider Walls", "Tray Frame"],
      vertical_planter: ["Hanging Pods", "Support Cords"],
      bird_feeder: ["Cut Feed Ports", "Seed Tray"],
      lamp_diffuser: ["Ribbed Shade", "Weighted Base"],
      cardboard_desk_tray: ["Divider Partitions", "Folded Kraft Tray"],
      cardboard_phone_stand: ["Angled Front Rest", "Slotted A-Frame Spine"],
      cardboard_mail_pocket: ["Scored Wall Flap", "Folded Mail Sleeve"],
      cardboard_magazine_holder: ["Angled Side Spine", "Slotted File Base"],
      cardboard_cable_box: ["Hinged Kraft Lid", "Side Cord Notches"],
      cardboard_acoustic_amplifier: ["Folded Sound Wings", "Acoustic Cradle Base"],
      food_tray_organizer: ["Slotted Dividers", "Rigid Tray Base"],
      cloth_upcycle: ["Folded Textile Body", "Reinforced Seam"],
    };
    const [defaultTopLabel, defaultBottomLabel] = domainLabelMap[archetype];
    const a1 = f.mapPoint(-48, -68);
    const a2 = f.mapPoint(58, 92);
    const rawCallouts: CalloutItem[] = [
      {
        id: "fin-top",
        label: defaultTopLabel,
        ax: a1.x,
        ay: a1.y,
        side: "left",
      },
      {
        id: "fin-base",
        label: defaultBottomLabel,
        ax: a2.x,
        ay: a2.y,
        side: "right",
      },
    ];
    return { fit: f, placedCallouts: layoutSideMarginCallouts(rawCallouts) };
  }, [
    mode,
    inventoryItems,
    isPunchHole,
    isThreadStraw,
    isFillWater,
    isFillSoil,
    isMeasureCutTrim,
    isAssemblyOrGlue,
    isCardboardOnly,
    isCardboardNotches,
    isCardboardCreaseWalls,
    isCardboardMeasureScore,
    hasActualDiscard,
    isSpinnerArchetype,
    isPlanterArchetype,
    targetOneLabel,
    targetTwoLabel,
    keepCm,
    totalCm,
    baseWidthCm,
    holeCm,
    waterLineCm,
    soilCm,
    step,
    activeTarget,
    archetype,
  ]);

  // Expanded icon list for rendering Inventory grid
  const expandedInventory = useMemo(() => {
    const out: Array<(typeof inventoryItems)[number] & { drawId: string }> = [];
    for (const it of inventoryItems) {
      const copies = Math.min(4, Math.max(1, it.qty));
      for (let c = 0; c < copies; c++) {
        out.push({ ...it, drawId: `${it.id}-copy-${c}` });
      }
    }
    return out.slice(0, 8);
  }, [inventoryItems]);

  const keepRatio = Math.min(0.8, Math.max(0.2, keepCm / Math.max(1, totalCm)));
  const cutY = 115 - 230 * keepRatio;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] ${className}`}
    >
      {mode !== "concept" && (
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
        key={`${mode}-${step?.step_number ?? 0}-${replaySeed}-${archetype}`}
        viewBox="0 0 1000 1000"
        className="block aspect-square w-full select-none"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label={`Technical illustration: ${title || archetype}`}
      >
        <rect x={0} y={0} width={1000} height={1000} fill="#FAFDFC" />
        <g stroke="#DCE6E4" strokeWidth={2.5}>
          <path d="M28,62 L28,28 L62,28" />
          <path d="M938,28 L972,28 L972,62" />
          <path d="M28,938 L28,972 L62,972" />
          <path d="M938,972 L972,972 L972,938" />
        </g>

        <g transform={`translate(${fit.tx}, ${fit.ty}) scale(${fit.scale})`}>
          {/* 1. INVENTORY: Exact real profiles & item counts */}
          {mode === "inventory" && (
            <g>
              {expandedInventory.map((item, idx) => {
                const count = expandedInventory.length;
                const cols = count <= 4 ? count : Math.ceil(count / 2);
                const col = idx % cols;
                const row = Math.floor(idx / cols);
                const rx = (col - (cols - 1) / 2) * 136;
                const ry = (row - (Math.ceil(count / cols) - 1) / 2) * 275;
                return (
                  <motion.g
                    key={item.drawId}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.42,
                      delay: idx * 0.08,
                      ease: EASE_EDITORIAL,
                    }}
                  >
                    <RealProfileShape
                      profile={item.profile}
                      x={rx}
                      y={ry}
                      capColor={item.capColor}
                      accentColor={item.accentColor}
                    />
                  </motion.g>
                );
              })}
            </g>
          )}

          {/* 1b. PUNCH HOLE: Cardboard tab punch when cardboard-only; zoomed cap punch otherwise */}
          {isPunchHole && (
            <g>
              <ellipse cx={0} cy={138} rx={116} ry={16} fill="#114B5F" fillOpacity={0.1} />
              {isCardboardOnly ? (
                <>
                  <rect x={-110} y={-94} width={220} height={188} rx={14} fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.6} />
                  <rect x={-96} y={-80} width={192} height={160} rx={8} fill="none" stroke="#119DA4" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="6 5" />
                </>
              ) : (
                <>
                  <circle cx={0} cy={0} r={116} fill={primaryCapColor} stroke="#114B5F" strokeWidth={4} />
                  <circle cx={0} cy={0} r={96} fill={primaryCapColor} stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={2.5} />
                  {Array.from({ length: 18 }).map((_, i) => {
                    const ang = (i * 20 * Math.PI) / 180;
                    return (
                      <line
                        key={i}
                        x1={Math.cos(ang) * 98}
                        y1={Math.sin(ang) * 98}
                        x2={Math.cos(ang) * 114}
                        y2={Math.sin(ang) * 114}
                        stroke="#FFFFFF"
                        strokeOpacity={0.55}
                        strokeWidth={3}
                      />
                    );
                  })}
                </>
              )}
              <line x1={-76} y1={0} x2={76} y2={0} stroke={isCardboardOnly ? "#114B5F" : "#C9FFE2"} strokeWidth={2.2} strokeDasharray="7 6" />
              <line x1={0} y1={-76} x2={0} y2={76} stroke={isCardboardOnly ? "#114B5F" : "#C9FFE2"} strokeWidth={2.2} strokeDasharray="7 6" />
              <motion.circle
                cx={0}
                cy={0}
                r={22}
                fill="#FFFFFF"
                stroke="#119DA4"
                strokeWidth={3.5}
                animate={{ scale: [0.85, 1.15, 0.85] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                style={{ transformOrigin: "0px 0px" }}
              />
              <CadDimensionBracket
                x1={-22}
                y1={100}
                x2={22}
                y2={100}
                label={`${holeCm} cm Ø`}
                orientation="horizontal"
                offset={16}
              />
            </g>
          )}

          {/* 1c. THREAD STRAW: Domain-aware! Inverted funnel ONLY for self_watering_planter; Hub & Axle for Spinner/Other */}
          {isThreadStraw && (
            <g>
              <ellipse cx={0} cy={146} rx={104} ry={14} fill="#114B5F" fillOpacity={0.09} />
              {isCardboardOnly ? (
                <>
                  {/* Flat Corrugated Kraft Folding Panel Joinery (zero bottles/caps/straws) */}
                  <path
                    d="M-128,28 L128,28 L112,134 C112,144 90,148 0,148 C-90,148 -112,144 -112,134 Z"
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  <line x1={-118} y1={72} x2={118} y2={72} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="7 5" />
                  <path d="M-54,-128 L-54,-12" stroke="#119DA4" strokeWidth={3} strokeDasharray="8 6" />
                  <path d="M54,-128 L54,-12" stroke="#119DA4" strokeWidth={3} strokeDasharray="8 6" />
                  <polygon points="-54,-2 -62,-16 -46,-16" fill="#119DA4" />
                  <polygon points="54,-2 46,-16 62,-16" fill="#119DA4" />

                  {/* Interlocking Scored Kraft Panel / Divider Tab lowering into Slot */}
                  <motion.g
                    animate={{ y: [-38, 0, 0, -38] }}
                    transition={{ duration: 3.4, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
                  >
                    <rect
                      x={-92}
                      y={-88}
                      width={184}
                      height={104}
                      rx={8}
                      fill="#C9FFE2"
                      fillOpacity={0.85}
                      stroke="#114B5F"
                      strokeWidth={3}
                    />
                    <rect x={-74} y={-70} width={148} height={68} rx={4} fill="#E8D8C3" stroke="#114B5F" strokeWidth={2} />
                    <line x1={-46} y1={-88} x2={-46} y2={16} stroke="#119DA4" strokeWidth={2.4} strokeDasharray="6 5" />
                    <line x1={46} y1={-88} x2={46} y2={16} stroke="#119DA4" strokeWidth={2.4} strokeDasharray="6 5" />
                  </motion.g>
                </>
              ) : isPlanterArchetype ? (
                <>
                  {/* Inverted Bottle Neck & Cap Profile */}
                  <path
                    d="M-86,-94 L86,-94 C78,-36 32,-12 30,12 L30,42 L-30,42 L-30,12 C-32,-12 -78,-36 -86,-94 Z"
                    fill="#EAF6F4"
                    stroke="#114B5F"
                    strokeWidth={3}
                  />
                  <rect x={-34} y={24} width={68} height={24} rx={5} fill={primaryCapColor} stroke="#114B5F" strokeWidth={2.8} />
                </>
              ) : (
                <>
                  {/* Upright Spinner Hub Collar + Balance Cap Disc */}
                  <path
                    d="M-76,12 L76,12 L58,76 L-58,76 Z"
                    fill="#EAF6F4"
                    stroke="#114B5F"
                    strokeWidth={3}
                  />
                  <rect x={-36} y={76} width={72} height={26} rx={6} fill={primaryCapColor} stroke="#114B5F" strokeWidth={2.8} />
                  <circle cx={0} cy={12} r={20} fill="#FFFFFF" stroke="#119DA4" strokeWidth={2.2} strokeDasharray="4 4" />
                </>
              )}
              {/* Sliding Straight Straw Axle/Wick passing cleanly through center hole */}
              <motion.g
                animate={{ y: [-46, 8, 8, -46] }}
                transition={{ duration: 3.2, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
              >
                <rect x={-8} y={-90} width={16} height={206} rx={8} fill={primaryStrawColor} stroke="#114B5F" strokeWidth={2.6} />
              </motion.g>
              <path d="M26,-110 L26,-26" stroke="#119DA4" strokeWidth={2.6} strokeDasharray="6 5" />
              <polygon points="26,-16 19,-28 33,-28" fill="#119DA4" />
            </g>
          )}

          {/* 1d. FILL WATER: Reservoir Cutaway + Meniscus Line + Water cm Bracket + Air Gap */}
          {isFillWater && (
            <g>
              <ellipse cx={0} cy={146} rx={96} ry={13} fill="#114B5F" fillOpacity={0.09} />
              <path
                d="M-78,-108 L78,-108 L78,124 C78,138 56,144 0,144 C-56,144 -78,138 -78,124 Z"
                fill="#FAFDFC"
                stroke="#114B5F"
                strokeWidth={3.2}
              />
              {/* Animated Rising/Settled Water Column */}
              <path
                d={`M-75,${cutY} C-35,${cutY - 8} 35,${cutY + 8} 75,${cutY} L75,124 C75,136 54,140 0,140 C-54,140 -75,136 -75,124 Z`}
                fill="#C9FFE2"
                fillOpacity={0.9}
              />
              <path d={`M-75,${cutY} C-35,${cutY - 8} 35,${cutY + 8} 75,${cutY}`} stroke="#119DA4" strokeWidth={3} />
              <line x1={-96} y1={cutY} x2={96} y2={cutY} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="8 6" />
              <CadDimensionBracket
                x1={84}
                y1={cutY}
                x2={84}
                y2={136}
                label={`${waterLineCm} cm water`}
                orientation="vertical"
                offset={16}
              />
              <CadDimensionBracket
                x1={84}
                y1={-108}
                x2={84}
                y2={cutY}
                label={`${Math.max(2, reservoirTotalCm - waterLineCm)} cm air`}
                orientation="vertical"
                offset={16}
              />
            </g>
          )}

          {/* 1e. FILL SOIL: Inverted Funnel Cutaway + Pebbles Layer + Soil Layer + Brackets */}
          {isFillSoil && (
            <g>
              <ellipse cx={0} cy={146} rx={92} ry={12} fill="#114B5F" fillOpacity={0.09} />
              <path
                d="M-86,-96 L86,-96 L64,28 C54,54 22,72 22,92 L22,118 L-22,118 L-22,92 C-22,72 -54,54 -64,28 Z"
                fill="#FAFDFC"
                stroke="#114B5F"
                strokeWidth={3.2}
              />
              {/* Bottom Drainage Pebbles Layer */}
              <path
                d="M-58,28 L58,28 L22,92 L-22,92 Z"
                fill="#DCE6E4"
                stroke="#114B5F"
                strokeWidth={2}
              />
              {[[-28, 48], [0, 44], [26, 48], [-12, 68], [14, 68], [0, 82]].map(([px, py], i) => (
                <circle key={i} cx={px} cy={py} r={8} fill="#FFFFFF" stroke="#114B5F" strokeWidth={1.8} />
              ))}
              {/* Rich Soil Layer */}
              <path
                d="M-78,-62 L78,-62 L58,28 L-58,28 Z"
                fill="#8D6E52"
                stroke="#114B5F"
                strokeWidth={2.2}
              />
              {/* Small Sprout on Top */}
              <path d="M0,-62 C-6,-94 -34,-114 -46,-104 C-34,-84 -12,-70 0,-62 Z" fill="#49974E" stroke="#114B5F" strokeWidth={2.2} />
              <path d="M0,-62 C8,-98 36,-116 48,-102 C36,-82 14,-70 0,-62 Z" fill="#C9FFE2" stroke="#114B5F" strokeWidth={2.2} />
              <rect x={-24} y={108} width={48} height={18} rx={4} fill={primaryCapColor} stroke="#114B5F" strokeWidth={2.4} />
              <CadDimensionBracket x1={88} y1={-62} x2={88} y2={28} label={`${soilCm} cm soil`} orientation="vertical" offset={14} />
              <CadDimensionBracket x1={88} y1={28} x2={88} y2={92} label={`${pebblesCm} cm stone`} orientation="vertical" offset={14} />
            </g>
          )}

          {/* 2. MEASURE, CUT, NOTCHES & CREASE: True Action-Specific Engineering Diagrams */}
          {isMeasureCutTrim && (
            <g>
              <ellipse cx={0} cy={136} rx={86} ry={12} fill="#114B5F" fillOpacity={0.09} />

              {isCardboardNotches ? (
                <>
                  {/* Isometric Close-Up Corrugated Side Panel with 2 U-Shaped Cord Notches */}
                  <path
                    d="M-136,-62 L136,-62 L136,96 L-136,96 Z"
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  {/* U-Shaped Left Cord Pass-Through Notch Cutout */}
                  <path
                    d="M-74,-62 L-74,4 C-74,24 -34,24 -34,4 L-34,-62 Z"
                    fill="#FAFDFC"
                    stroke="#119DA4"
                    strokeWidth={3}
                    strokeDasharray="6 4"
                  />
                  {/* U-Shaped Right Cord Pass-Through Notch Cutout */}
                  <path
                    d="M34,-62 L34,4 C34,24 74,24 74,4 L74,-62 Z"
                    fill="#FAFDFC"
                    stroke="#119DA4"
                    strokeWidth={3}
                    strokeDasharray="6 4"
                  />
                  {/* Bottom Hinge Score Line */}
                  <line x1={-130} y1={68} x2={130} y2={68} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="7 5" />
                  {/* Animated Sliding Scissors Across Side Wall Notch Height */}
                  <motion.g
                    animate={{ x: [-90, 90, -90] }}
                    transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                  >
                    <g transform="translate(0, -18)">
                      <circle cx={-12} cy={-8} r={6.5} fill="#FFFFFF" stroke="#119DA4" strokeWidth={2.5} />
                      <circle cx={-12} cy={8} r={6.5} fill="#FFFFFF" stroke="#119DA4" strokeWidth={2.5} />
                      <line x1={-6} y1={-4} x2={20} y2={7} stroke="#114B5F" strokeWidth={2.8} />
                      <line x1={-6} y1={4} x2={20} y2={-7} stroke="#114B5F" strokeWidth={2.8} />
                    </g>
                  </motion.g>
                </>
              ) : isCardboardCreaseWalls ? (
                <>
                  {/* Base Kraft Panel Resting Flat + Score Hinge */}
                  <path d="M-24,78 L128,78 L108,112 L-44,112 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3} />
                  <line x1={-24} y1={78} x2={-44} y2={112} stroke="#119DA4" strokeWidth={3.2} strokeDasharray="6 4" />
                  {/* Folding Upright 90° Wall Panel */}
                  <motion.g
                    animate={{ rotate: [-28, 0, 0, -28] }}
                    transition={{ duration: 3.4, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
                    style={{ transformOrigin: "-24px 78px" }}
                  >
                    <path d="M-24,78 L-24,-96 L-62,-62 L-62,112 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
                    <path d="M-24,78 L-24,-96 L88,-96 L88,78 Z" fill="#C9FFE2" fillOpacity={0.35} stroke="#114B5F" strokeWidth={2.4} />
                  </motion.g>
                  {/* Crisp 90° Right-Angle Symbol */}
                  <path d="M-24,42 L12,42 L12,78" fill="none" stroke="#49974E" strokeWidth={3} />
                  <circle cx={-6} cy={60} r={3.5} fill="#49974E" />
                  <text
                    x={30}
                    y={58}
                    fill="#114B5F"
                    fontSize={22}
                    fontWeight={800}
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    90°
                  </text>
                  {/* Curved Upward Directional Fold Arrow */}
                  <path d="M-112,38 C-112,-34 -74,-86 -36,-96" fill="none" stroke="#119DA4" strokeWidth={3.2} strokeDasharray="6 4" />
                  <polygon points="-24,-98 -42,-104 -38,-88" fill="#119DA4" />
                </>
              ) : isCardboardMeasureScore ? (
                <>
                  {/* Flat Unfolded Kraft Blank with Internal Dashed Score Lines & Corner Tabs (NO Discard Block) */}
                  <rect
                    x={-84}
                    y={-115}
                    width={160}
                    height={230}
                    rx={6}
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  {/* Inner Floor Footprint & Dashed Folding Score Grid */}
                  <rect
                    x={-48}
                    y={-72}
                    width={88}
                    height={144}
                    rx={3}
                    fill="#C9FFE2"
                    fillOpacity={0.55}
                    stroke="#119DA4"
                    strokeWidth={2.6}
                    strokeDasharray="7 5"
                  />
                  <line x1={-84} y1={-72} x2={76} y2={-72} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="6 5" />
                  <line x1={-84} y1={72} x2={76} y2={72} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="6 5" />
                  <line x1={-48} y1={-115} x2={-48} y2={115} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="6 5" />
                  <line x1={40} y1={-115} x2={40} y2={115} stroke="#119DA4" strokeWidth={2.2} strokeDasharray="6 5" />
                  <CadDimensionBracket
                    x1={76}
                    y1={-72}
                    x2={76}
                    y2={72}
                    label={`${keepCm} cm keep`}
                    orientation="vertical"
                    offset={44}
                  />
                  <CadDimensionBracket
                    x1={76}
                    y1={-115}
                    x2={76}
                    y2={115}
                    label={`${totalCm} cm total`}
                    orientation="vertical"
                    offset={188}
                  />
                  <CadDimensionBracket
                    x1={-84}
                    y1={122}
                    x2={76}
                    y2={122}
                    label={`${baseWidthCm} × ${totalCm} cm`}
                    orientation="horizontal"
                    offset={14}
                  />
                </>
              ) : (
                <>
                  {!isCardboardOnly && (isTrimStraw || activeTarget.profile.includes("straw")) ? (
                    <>
                      <rect
                        x={-11}
                        y={cutY}
                        width={22}
                        height={115 - cutY}
                        rx={6}
                        fill="#C9FFE2"
                        stroke="#114B5F"
                        strokeWidth={3}
                      />
                      {hasActualDiscard && (
                        <motion.g
                          initial={{ y: 0, opacity: 0.9 }}
                          animate={{ y: [-2, -26, -26, -2], opacity: [0.85, 0.42, 0.42, 0.85] }}
                          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                        >
                          <path
                            d={`M-10,${cutY} L-10,-48 L22,-106 L40,-96 L11,-42 L11,${cutY} Z`}
                            fill="#F4F8F7"
                            stroke="#4A6068"
                            strokeWidth={2.5}
                            strokeDasharray="6 5"
                          />
                        </motion.g>
                      )}
                    </>
                  ) : isCardboardOnly || activeTarget.profile.includes("box") || activeTarget.profile === "flat_sheet" ? (
                    <>
                      {/* Kept Corrugated Kraft Panel */}
                      <rect
                        x={-76}
                        y={hasActualDiscard ? cutY : -115}
                        width={152}
                        height={hasActualDiscard ? 115 - cutY : 230}
                        rx={6}
                        fill="#C9FFE2"
                        fillOpacity={0.75}
                        stroke="#114B5F"
                        strokeWidth={3}
                      />
                      <rect
                        x={-62}
                        y={(hasActualDiscard ? cutY : -115) + 18}
                        width={124}
                        height={Math.max(16, (hasActualDiscard ? 115 - cutY : 230) * 0.65)}
                        rx={4}
                        fill="#E8D8C3"
                        stroke="#114B5F"
                        strokeWidth={1.8}
                      />
                      {/* Only draw dashed discard strip when material is genuinely trimmed */}
                      {hasActualDiscard && (
                        <motion.g
                          animate={{ y: [0, -24, -24, 0], opacity: [0.85, 0.42, 0.42, 0.85] }}
                          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                        >
                          <rect
                            x={-76}
                            y={-115}
                            width={152}
                            height={cutY + 115}
                            rx={6}
                            fill="#FAFDFC"
                            stroke="#4A6068"
                            strokeWidth={2.5}
                            strokeDasharray="6 5"
                          />
                        </motion.g>
                      )}
                    </>
                  ) : (
                    <>
                      <path
                        d={`M-66,${hasActualDiscard ? cutY : -112} L66,${hasActualDiscard ? cutY : -112} L66,102 C66,114 48,120 0,120 C-48,120 -66,114 -66,102 Z`}
                        fill="#C9FFE2"
                        fillOpacity={0.85}
                        stroke="#114B5F"
                        strokeWidth={3.2}
                      />
                      <path
                        d={`M-64,${Math.min(95, (hasActualDiscard ? cutY : -60) + 26)} Q0,${Math.min(102, (hasActualDiscard ? cutY : -60) + 34)} 64,${Math.min(95, (hasActualDiscard ? cutY : -60) + 26)}`}
                        stroke="#119DA4"
                        strokeWidth={2}
                      />
                      {hasActualDiscard && (
                        <motion.g
                          animate={{ y: [0, -26, -26, 0], opacity: [0.88, 0.42, 0.42, 0.88] }}
                          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                        >
                          <path
                            d={`M-20,-112 L20,-112 L20,-90 C20,-72 66,-54 66,-26 L66,${cutY} L-66,${cutY} L-66,-26 C-66,-54 -20,-72 -20,-90 Z`}
                            fill="#F5FBF9"
                            stroke="#4A6068"
                            strokeWidth={2.6}
                            strokeDasharray="7 5"
                          />
                          <rect
                            x={-24}
                            y={-130}
                            width={48}
                            height={18}
                            rx={4}
                            fill={primaryCapColor}
                            fillOpacity={0.55}
                            stroke="#4A6068"
                            strokeWidth={2.2}
                          />
                        </motion.g>
                      )}
                    </>
                  )}

                  {hasActualDiscard && (
                    <>
                      <line
                        x1={-108}
                        y1={cutY}
                        x2={108}
                        y2={cutY}
                        stroke="#119DA4"
                        strokeWidth={3.5}
                        strokeDasharray="10 7"
                      />
                      {(mode === "cut_prep" || mode === "trim_straw") && (
                        <motion.g
                          animate={{ x: [-96, 96, -96] }}
                          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                        >
                          <g transform={`translate(0, ${cutY})`}>
                            <circle cx={-14} cy={-9} r={7.5} fill="#FFFFFF" stroke="#119DA4" strokeWidth={2.8} />
                            <circle cx={-14} cy={9} r={7.5} fill="#FFFFFF" stroke="#119DA4" strokeWidth={2.8} />
                            <line x1={-7} y1={-5} x2={22} y2={8} stroke="#114B5F" strokeWidth={3} />
                            <line x1={-7} y1={5} x2={22} y2={-8} stroke="#114B5F" strokeWidth={3} />
                          </g>
                        </motion.g>
                      )}
                    </>
                  )}

                  {/* Strict Non-Overlapping CAD Lanes (Inner Lane +44px, Outer Lane +188px) */}
                  <CadDimensionBracket
                    x1={76}
                    y1={hasActualDiscard ? cutY : -115}
                    x2={76}
                    y2={115}
                    label={`${keepCm} cm keep`}
                    orientation="vertical"
                    offset={44}
                  />
                  <CadDimensionBracket
                    x1={76}
                    y1={-115}
                    x2={76}
                    y2={115}
                    label={`${totalCm} cm total`}
                    orientation="vertical"
                    offset={188}
                  />
                  <CadDimensionBracket
                    x1={-76}
                    y1={122}
                    x2={76}
                    y2={122}
                    label={`${baseWidthCm} cm`}
                    orientation="horizontal"
                    offset={14}
                  />
                </>
              )}
            </g>
          )}

          {/* 3. ASSEMBLY / GLUE CURE: Physics-Accurate Joinery */}
          {isAssemblyOrGlue && (
            <g>
              <ellipse cx={0} cy={160} rx={138} ry={16} fill="#114B5F" fillOpacity={0.09} />

              {isCardboardOnly ? (
                <>
                  {/* True Folded 3D Isometric Open Rectangular Kraft Box */}
                  {/* Interior Back Left & Right Walls */}
                  <path d="M-118,-22 L0,-76 L118,-22 L0,32 Z" fill="#FAFDFC" stroke="#114B5F" strokeWidth={2.6} />
                  <path d="M-118,-22 L0,-76 L0,42 L-118,96 Z" fill="#DFC49C" stroke="#114B5F" strokeWidth={2.8} />
                  <path d="M0,-76 L118,-22 L118,96 L0,42 Z" fill="#C6A476" stroke="#114B5F" strokeWidth={2.8} />

                  {/* Exterior Front Left & Front Right Folded Kraft Walls */}
                  <path d="M-118,-22 L0,32 L0,142 L-118,88 Z" fill="#E8D8C3" stroke="#114B5F" strokeWidth={3.2} />
                  <path d="M0,32 L118,-22 L118,88 L0,142 Z" fill="#D8BE9A" stroke="#114B5F" strokeWidth={3.2} />

                  {/* Hinged Top Kraft Lid Flap + Curved Closing Arrow */}
                  <motion.g
                    animate={{ rotate: [-14, 2, 2, -14] }}
                    transition={{ duration: 3.4, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
                    style={{ transformOrigin: "0px -76px" }}
                  >
                    <path
                      d="M-118,-22 L0,-76 L-28,-144 L-146,-90 Z"
                      fill="#C9FFE2"
                      fillOpacity={0.78}
                      stroke="#114B5F"
                      strokeWidth={2.8}
                    />
                  </motion.g>
                  <path
                    d="M-116,-116 C-82,-140 -38,-132 -18,-96"
                    fill="none"
                    stroke="#119DA4"
                    strokeWidth={3}
                    strokeDasharray="6 5"
                  />
                  <polygon points="-12,-86 -26,-96 -10,-104" fill="#119DA4" />

                  {/* Pulsing 3 mm Interior Vertical Corner Seam Glue Beads */}
                  {[
                    [0, -48, 0, 22],
                    [-110, 4, -110, 74],
                    [110, 4, 110, 74],
                  ].map(([sx1, sy1, sx2, sy2], i) => (
                    <g key={i}>
                      <line
                        x1={sx1}
                        y1={sy1}
                        x2={sx2}
                        y2={sy2}
                        stroke={mode === "glue_cure" ? "#119DA4" : "#49974E"}
                        strokeWidth={mode === "glue_cure" ? 4.5 : 2.6}
                        strokeDasharray="5 5"
                      />
                      {mode === "glue_cure" && (
                        <motion.circle
                          cx={sx1}
                          cy={(sy1 + sy2) / 2}
                          r={8}
                          fill="#119DA4"
                          stroke="#FFFFFF"
                          strokeWidth={2}
                          animate={{ scale: [0.85, 1.35, 0.85], opacity: [0.7, 1, 0.7] }}
                          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                          style={{ transformOrigin: `${sx1}px ${(sy1 + sy2) / 2}px` }}
                        />
                      )}
                    </g>
                  ))}
                </>
              ) : isPlanterArchetype ? (
                <>
                  {/* Lower Reservoir Base */}
                  <path
                    d="M-82,12 L82,12 L82,136 C82,150 56,156 0,156 C-56,156 -82,150 -82,136 Z"
                    fill="#EAF6F4"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  <path d="M-80,82 Q0,74 80,82 L80,136 C80,148 54,152 0,152 C-54,152 -80,148 -80,136 Z" fill="#C9FFE2" fillOpacity={0.8} />

                  {/* Inverted Bottle Neck & Cap + Wick Straw sliding straight THROUGH center neck down into water */}
                  <motion.g
                    animate={{ y: [-44, 0, 0, -44] }}
                    transition={{ duration: 3.4, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
                  >
                    <path
                      d="M-76,-96 L76,-96 L76,-48 C76,-24 22,-8 20,12 L20,30 L-20,30 L-20,12 C-22,-8 -76,-24 -76,-48 Z"
                      fill="#C9FFE2"
                      fillOpacity={0.75}
                      stroke="#114B5F"
                      strokeWidth={3}
                    />
                    <rect x={-24} y={18} width={48} height={16} rx={4} fill={primaryCapColor} stroke="#114B5F" strokeWidth={2.4} />
                    <rect x={-5.5} y={-54} width={11} height={154} rx={5.5} fill={primaryStrawColor} stroke="#114B5F" strokeWidth={2.2} />
                  </motion.g>

                  <line x1={0} y1={-136} x2={0} y2={-8} stroke="#119DA4" strokeWidth={2.6} strokeDasharray="6 5" />
                </>
              ) : isSpinnerArchetype ? (
                <>
                  {/* Vertical Pivot Straw Axle + Bottom Balance Cap */}
                  <rect
                    x={-7}
                    y={-124}
                    width={14}
                    height={254}
                    rx={6}
                    fill={primaryStrawColor}
                    stroke="#114B5F"
                    strokeWidth={2.6}
                  />
                  <path
                    d="M-52,72 L52,72 L44,108 L-44,108 Z"
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={2.8}
                  />
                  <rect
                    x={-28}
                    y={108}
                    width={56}
                    height={24}
                    rx={6}
                    fill={primaryCapColor}
                    stroke="#114B5F"
                    strokeWidth={2.8}
                  />

                  {/* Sliding Angled Wind Blades Collar descending cleanly onto Balance Cap Hub */}
                  <motion.g
                    animate={{ y: [-38, 0, 0, -38] }}
                    transition={{ duration: 3.4, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
                  >
                    <path
                      d="M-48,-82 L48,-82 L36,-48 L-36,-48 Z"
                      fill="#EAF6F4"
                      stroke="#114B5F"
                      strokeWidth={2.8}
                    />
                    <path
                      d="M-48,-76 C-112,-52 -128,8 -102,48 L-62,38 C-82,8 -70,-32 -34,-62 Z"
                      fill="#C9FFE2"
                      stroke="#114B5F"
                      strokeWidth={2.8}
                    />
                    <path
                      d="M48,-76 C112,-52 128,8 102,48 L62,38 C82,8 70,-32 34,-62 Z"
                      fill="#119DA4"
                      fillOpacity={0.28}
                      stroke="#114B5F"
                      strokeWidth={2.8}
                    />
                  </motion.g>

                  {/* Curved Wind Rotation Indicator */}
                  <path d="M-98,118 C-48,144 48,144 98,118" fill="none" stroke="#119DA4" strokeWidth={2.8} strokeDasharray="7 5" />
                  <polygon points="108,112 94,112 100,124" fill="#119DA4" />
                </>
              ) : (
                <>
                  {/* Upright Reinforced Base Frame / Tray */}
                  <path
                    d="M-112,48 L112,48 L100,138 C100,148 76,154 0,154 C-76,154 -100,148 -100,138 Z"
                    fill="#E8D8C3"
                    stroke="#114B5F"
                    strokeWidth={3.2}
                  />
                  <rect x={-94} y={68} width={188} height={36} rx={6} fill="#FAFDFC" stroke="#114B5F" strokeWidth={2} />
                  <path d="M-48,-132 L-48,-10" stroke="#119DA4" strokeWidth={3} strokeDasharray="8 6" />
                  <path d="M48,-132 L48,-10" stroke="#119DA4" strokeWidth={3} strokeDasharray="8 6" />
                  <polygon points="-48,0 -56,-14 -40,-14" fill="#119DA4" />
                  <polygon points="48,0 40,-14 56,-14" fill="#119DA4" />

                  {/* Cut Cylinder Component lowering upright into Tray */}
                  <motion.g
                    animate={{ y: [-42, 0, 0, -42] }}
                    transition={{ duration: 3.4, times: [0, 0.45, 0.8, 1], repeat: Infinity, ease: EASE_EDITORIAL }}
                  >
                    <path
                      d="M-74,-78 L74,-78 L74,42 C74,50 48,54 0,54 C-48,54 -74,50 -74,42 Z"
                      fill="#C9FFE2"
                      fillOpacity={0.85}
                      stroke="#114B5F"
                      strokeWidth={3}
                    />
                    <ellipse cx={0} cy={-78} rx={74} ry={11} fill="#FFFFFF" stroke="#114B5F" strokeWidth={2.6} />
                  </motion.g>
                </>
              )}

              {/* Pulsing #119DA4 Glue Dot Indicators (for non-cardboard bowl/hub seams) */}
              {!isCardboardOnly &&
                [-68, 0, 68].map((gx) => (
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

          {/* 4. CONCEPT & FINAL: Bespoke 8-Archetype Parametric Scenes */}
          {(mode === "concept" || mode === "final") && (
            <motion.g
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
            >
              <ArchetypeAssemblyRenderer
                archetype={archetype}
                mode={mode}
                capColor={primaryCapColor}
                strawColor={primaryStrawColor}
              />
            </motion.g>
          )}
        </g>

        {/* STRICT SIDE-MARGIN ONLY CALLOUTS WITH ORTHOGONAL LEADER LINES */}
        {placedCallouts.map((c, idx) => {
          const pillEdgeX = c.side === "left" ? c.pillX + c.pillW : c.pillX;
          const pillMidY = c.pillY + c.pillH / 2;
          const elbowX = c.side === "left" ? pillEdgeX + 18 : pillEdgeX - 18;

          return (
            <motion.g
              key={c.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18, delay: idx * 0.03 }}
            >
              <path
                d={`M${pillEdgeX},${pillMidY} L${elbowX},${pillMidY} L${elbowX},${c.ay} L${c.ax},${c.ay}`}
                fill="none"
                stroke="#114B5F"
                strokeWidth={2}
              />
              <circle
                cx={c.ax}
                cy={c.ay}
                r={5.5}
                fill="#119DA4"
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              <rect
                x={c.pillX}
                y={c.pillY}
                width={c.pillW}
                height={c.pillH}
                rx={20}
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
                fontSize={20}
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
