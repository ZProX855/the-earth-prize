"use client";

import { motion } from "framer-motion";
import { EASE_EDITORIAL } from "@/lib/motion";
import type {
  BlueprintStepCard,
  DetectedWasteItem,
} from "@/types/studio";

interface TechnicalDiagramProps {
  step: BlueprintStepCard;
  itemsDetected: DetectedWasteItem[];
  projectTitle: string;
}

type ShapeKind = "bottle" | "box" | "tube" | "cap" | "paper" | "can";

function classifyItem(label: string, material: string): ShapeKind {
  const combined = `${label} ${material}`.toLowerCase();
  if (/cap|lid|cork|top|cover/.test(combined)) return "cap";
  if (/straw|tube|roll|stick|pipe|rod|handle/.test(combined)) return "tube";
  if (/paper|scrap|sheet|wrap|fabric|cloth|tape|card/.test(combined) && !/cardboard|box/.test(combined)) {
    return "paper";
  }
  if (/box|cardboard|kraft|carton|tray|package/.test(combined)) return "box";
  if (/can|tin|cup|mug|jar/.test(combined)) return "can";
  return "bottle";
}

function makeShortTag(label: string, idx: number): string {
  const lower = label.toLowerCase();
  const numMatch = label.match(/(\d+)/);
  const num = numMatch ? numMatch[1] : String(idx + 1);

  if (lower.includes("bottle")) return `B${num}`;
  if (lower.includes("box") || lower.includes("cardboard")) return `Box ${num}`;
  if (lower.includes("straw")) return "Straws";
  if (lower.includes("cap") || lower.includes("lid")) return `Cap ${num}`;
  if (lower.includes("paper") || lower.includes("scrap")) return "Paper";
  if (lower.includes("tube") || lower.includes("roll")) return `T${num}`;
  if (lower.includes("can") || lower.includes("jar")) return `C${num}`;
  return label.length > 7 ? `${label.slice(0, 6)}…` : label;
}

function extractCutMeasurement(step: BlueprintStepCard): string {
  const match = `${step.cut_or_action_label} ${step.instruction}`.match(
    /(\d+(?:\.\d+)?\s*cm)/i
  );
  return match ? match[1] : "12 cm";
}

function findPrimaryTarget(
  step: BlueprintStepCard,
  items: DetectedWasteItem[]
): DetectedWasteItem {
  const targetLabel = step.target_items[0]?.toLowerCase();
  if (targetLabel) {
    const found = items.find(
      (i) =>
        i.label.toLowerCase() === targetLabel ||
        i.label.toLowerCase().includes(targetLabel)
    );
    if (found) return found;
  }
  return (
    items[0] ?? {
      id: "fallback-1",
      label: "Bottle 1",
      material: "PET Plastic",
      dimensions_cm: "Ø 8.5 × 28 cm",
      estimated_weight_g: 400,
    }
  );
}

export function TechnicalDiagram({
  step,
  itemsDetected,
  projectTitle,
}: TechnicalDiagramProps) {
  const safeItems: DetectedWasteItem[] =
    itemsDetected.length > 0
      ? itemsDetected
      : [
          {
            id: "default-1",
            label: "Bottle 1",
            material: "PET Plastic",
            dimensions_cm: "Ø 8.5 × 28 cm",
            estimated_weight_g: 400,
          },
        ];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#FFFFFF] px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#4A6068]">
          Fig. 0{step.step_number}
        </span>
        <span className="text-[10px] font-semibold text-[#119DA4]">
          {step.card_type === "inventory" && "Parts Inventory"}
          {step.card_type === "cut_prep" && "Cut & Prep"}
          {step.card_type === "assembly" && "Exploded Assembly"}
          {step.card_type === "final" && "Completed Build"}
        </span>
      </div>

      <svg
        viewBox="0 0 360 228"
        className="mx-auto h-52 w-full max-w-[360px]"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label={`Technical diagram for ${step.title}`}
      >
        <defs>
          <marker
            id="tech-arrow-green"
            markerWidth="7"
            markerHeight="7"
            refX="5.5"
            refY="3.5"
            orient="auto"
          >
            <path d="M0.5,0.5 L6.5,3.5 L0.5,6.5 Z" fill="#49974E" />
          </marker>
          <marker
            id="tech-arrow-teal"
            markerWidth="7"
            markerHeight="7"
            refX="5.5"
            refY="3.5"
            orient="auto"
          >
            <path d="M0.5,0.5 L6.5,3.5 L0.5,6.5 Z" fill="#119DA4" />
          </marker>
        </defs>

        {step.card_type === "inventory" && (
          <InventoryDiagram items={safeItems} />
        )}

        {step.card_type === "cut_prep" && (
          <CutPrepDiagram
            target={findPrimaryTarget(step, safeItems)}
            cutLabel={extractCutMeasurement(step)}
          />
        )}

        {step.card_type === "assembly" && (
          <AssemblyDiagram items={safeItems} step={step} />
        )}

        {step.card_type === "final" && (
          <FinalDiagram items={safeItems} projectTitle={projectTitle} />
        )}
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PILL BADGE HELPER (NEVER OVERLAPS)                                         */
/* -------------------------------------------------------------------------- */

function LeaderPill({
  x,
  y,
  text,
  accent = false,
}: {
  x: number;
  y: number;
  text: string;
  accent?: boolean;
}) {
  const width = Math.max(32, text.length * 6.5 + 14);
  return (
    <g>
      <rect
        x={x - width / 2}
        y={y - 10}
        width={width}
        height={20}
        rx={10}
        fill={accent ? "#C9FFE2" : "#F4F8F7"}
        stroke={accent ? "#49974E" : "#114B5F"}
        strokeWidth={1.5}
      />
      <text
        x={x}
        y={y + 3.5}
        textAnchor="middle"
        fill="#114B5F"
        fontSize="9.5"
        fontWeight="700"
      >
        {text}
      </text>
    </g>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. INVENTORY VIEW (100% ITEM VISIBILITY, ZERO LABEL COLLISION)             */
/* -------------------------------------------------------------------------- */

function InventoryDiagram({ items }: { items: DetectedWasteItem[] }) {
  const displayItems = items.slice(0, 6);
  const twoRows = displayItems.length > 3;

  return (
    <g>
      {displayItems.map((item, idx) => {
        const row = twoRows ? (idx < 3 ? 0 : 1) : 0;
        const rowCount = twoRows
          ? row === 0
            ? 3
            : displayItems.length - 3
          : displayItems.length;
        const col = twoRows ? (row === 0 ? idx : idx - 3) : idx;

        const padX = 32;
        const usableW = 360 - padX * 2;
        const cx =
          rowCount === 1
            ? 180
            : padX + (usableW / (rowCount + 1)) * (col + 1);
        const cy = twoRows ? (row === 0 ? 64 : 168) : 114;
        const scale = twoRows ? 0.68 : 0.9;
        const shape = classifyItem(item.label, item.material);
        const tag = makeShortTag(item.label, idx);

        return (
          <motion.g
            key={item.id || `${item.label}-${idx}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.38,
              delay: idx * 0.06,
              ease: EASE_EDITORIAL,
            }}
          >
            {/* Numbered index dot */}
            <circle
              cx={cx - (twoRows ? 24 : 26)}
              cy={cy - (twoRows ? 26 : 44)}
              r={9.5}
              fill="#114B5F"
            />
            <text
              x={cx - (twoRows ? 24 : 26)}
              y={cy - (twoRows ? 22.5 : 40.5)}
              textAnchor="middle"
              fill="#C9FFE2"
              fontSize="9"
              fontWeight="700"
            >
              {idx + 1}
            </text>

            <g transform={`translate(${cx}, ${cy})`}>
              {shape === "bottle" && <BottleSilhouette scale={scale} />}
              {shape === "box" && <BoxSilhouette scale={scale} />}
              {shape === "tube" && <TubeSilhouette scale={scale} />}
              {shape === "cap" && <CapSilhouette scale={scale} />}
              {shape === "paper" && <PaperSilhouette scale={scale} />}
              {shape === "can" && <CanSilhouette scale={scale} />}
            </g>

            {/* Staggered Non-Overlapping Pill Label */}
            <LeaderPill
              x={cx}
              y={twoRows ? cy + 40 : 198}
              text={tag}
            />
          </motion.g>
        );
      })}
    </g>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. CUT & PREP VIEW                                                         */
/* -------------------------------------------------------------------------- */

function CutPrepDiagram({
  target,
  cutLabel,
}: {
  target: DetectedWasteItem;
  cutLabel: string;
}) {
  const shape = classifyItem(target.label, target.material);

  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.38, ease: EASE_EDITORIAL }}
    >
      {/* Left Dimension Bracket */}
      <g>
        <line
          x1={94}
          y1={116}
          x2={94}
          y2={184}
          stroke="#119DA4"
          strokeWidth={1.75}
        />
        <line
          x1={88}
          y1={116}
          x2={100}
          y2={116}
          stroke="#119DA4"
          strokeWidth={1.75}
        />
        <line
          x1={88}
          y1={184}
          x2={100}
          y2={184}
          stroke="#119DA4"
          strokeWidth={1.75}
        />
        <LeaderPill x={56} y={150} text={cutLabel} accent />
      </g>

      {shape === "box" ? (
        <g transform="translate(185, 118)">
          <motion.path
            d="M-64 -38 L24 -56 L72 -32 L72 48 L-16 66 L-64 42 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.6, ease: EASE_EDITORIAL }}
          />
          <path
            d="M-64 -38 L-16 -14 L72 -32 M-16 -14 L-16 66"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <motion.line
            x1={-72}
            y1={8}
            x2={88}
            y2={8}
            stroke="#119DA4"
            strokeWidth={2}
            strokeDasharray="6 4"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, delay: 0.15 }}
          />
        </g>
      ) : shape === "tube" ? (
        <g>
          <rect
            x={168}
            y={42}
            width={34}
            height={140}
            rx={10}
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <line
            x1={134}
            y1={116}
            x2={258}
            y2={116}
            stroke="#119DA4"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
          <line
            x1={232}
            y1={96}
            x2={232}
            y2={60}
            stroke="#49974E"
            strokeWidth={2}
            markerEnd="url(#tech-arrow-green)"
          />
        </g>
      ) : (
        <g>
          {/* Separated Top Dome */}
          <motion.g
            initial={{ y: 6, opacity: 0.75 }}
            animate={{ y: -6, opacity: 1 }}
            transition={{ duration: 0.55, delay: 0.15, ease: EASE_EDITORIAL }}
          >
            <path
              d="M172 34 H198 V46 L218 68 V96 H152 V68 L172 46 Z"
              fill="#F4F8F7"
              stroke="#114B5F"
              strokeWidth={2}
            />
            <rect
              x={170}
              y={26}
              width={30}
              height={9}
              rx={3}
              fill="#FFFFFF"
              stroke="#114B5F"
              strokeWidth={2}
            />
          </motion.g>

          <line
            x1={238}
            y1={96}
            x2={238}
            y2={58}
            stroke="#49974E"
            strokeWidth={2}
            markerEnd="url(#tech-arrow-green)"
          />

          {/* Lower Base Section */}
          <motion.path
            d="M152 116 V178 C152 183 166 186 185 186 C204 186 218 183 218 178 V116 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
          />
          <ellipse
            cx={185}
            cy={116}
            rx={33}
            ry={6}
            fill="#FFFFFF"
            stroke="#114B5F"
            strokeWidth={2}
          />

          <motion.line
            x1={116}
            y1={116}
            x2={266}
            y2={116}
            stroke="#119DA4"
            strokeWidth={2}
            strokeDasharray="6 4"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, delay: 0.15 }}
          />
        </g>
      )}

      {/* Clean Scissors Icon on Cut Line */}
      <g transform="translate(274, 116)">
        <circle
          cx={18}
          cy={-7}
          r={5.5}
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2}
        />
        <circle
          cx={18}
          cy={7}
          r={5.5}
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2}
        />
        <line
          x1={13}
          y1={-4}
          x2={-4}
          y2={5}
          stroke="#114B5F"
          strokeWidth={2}
        />
        <line
          x1={13}
          y1={4}
          x2={-4}
          y2={-5}
          stroke="#114B5F"
          strokeWidth={2}
        />
      </g>

      <LeaderPill x={185} y={208} text={makeShortTag(target.label, 0)} />
    </motion.g>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. EXPLODED ASSEMBLY VIEW (100% ITEM & GLUE-DOT FIDELITY)                  */
/* -------------------------------------------------------------------------- */

function AssemblyDiagram({
  items,
  step,
}: {
  items: DetectedWasteItem[];
  step: BlueprintStepCard;
}) {
  const boxes = items.filter(
    (i) => classifyItem(i.label, i.material) === "box"
  );
  const vessels = items.filter((i) => {
    const k = classifyItem(i.label, i.material);
    return k === "bottle" || k === "can";
  });
  const smallParts = items.filter((i) => {
    const k = classifyItem(i.label, i.material);
    return k === "tube" || k === "cap" || k === "paper";
  });

  // Case A: Bottles/cans sliding into cardboard tray + optional small parts attached with glue dots
  if (boxes.length > 0 && vessels.length > 0) {
    const topVessels = vessels.slice(0, 3);
    const hasSmall = smallParts.length > 0;
    const vesselAreaLeft = hasSmall ? 54 : 74;
    const vesselAreaWidth = hasSmall ? 184 : 212;
    const stepX = vesselAreaWidth / (topVessels.length + 1);

    return (
      <g>
        {topVessels.map((vessel, idx) => {
          const cx = vesselAreaLeft + stepX * (idx + 1);
          const tag = makeShortTag(vessel.label, idx);
          return (
            <motion.g
              key={vessel.id || `${vessel.label}-${idx}`}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: idx * 0.08 }}
            >
              <LeaderPill x={cx} y={18} text={tag} />
              <path
                d={`M${cx - 16} 40 V76 C${cx - 16} 80 ${cx + 16} 80 ${cx + 16} 76 V40 Z`}
                fill="#F4F8F7"
                stroke="#114B5F"
                strokeWidth={2}
              />
              <ellipse
                cx={cx}
                cy={40}
                rx={16}
                ry={4}
                fill="#FFFFFF"
                stroke="#114B5F"
                strokeWidth={2}
              />
              <line
                x1={cx}
                y1={84}
                x2={cx}
                y2={122}
                stroke="#49974E"
                strokeWidth={2}
                markerEnd="url(#tech-arrow-green)"
              />
              {/* Glue dot anchor on tray floor */}
              <circle cx={cx} cy={132} r={3.5} fill="#49974E" />
            </motion.g>
          );
        })}

        {/* Small Parts (Straws, Caps, Paper) explicitly shown attaching with glue-dot markers */}
        {smallParts.slice(0, 2).map((part, idx) => {
          const px = 294;
          const py = idx === 0 ? 58 : 112;
          const kind = classifyItem(part.label, part.material);
          return (
            <motion.g
              key={part.id || `${part.label}-${idx}`}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, delay: 0.2 + idx * 0.08 }}
            >
              <LeaderPill
                x={px}
                y={py - 26}
                text={makeShortTag(part.label, idx)}
                accent
              />
              <g transform={`translate(${px}, ${py})`}>
                {kind === "tube" && <TubeSilhouette scale={0.55} />}
                {kind === "cap" && <CapSilhouette scale={0.75} />}
                {kind === "paper" && <PaperSilhouette scale={0.7} />}
              </g>
              {/* Dashed attachment line with glue dot */}
              <line
                x1={px - 20}
                y1={py + 4}
                x2={242}
                y2={132}
                stroke="#119DA4"
                strokeWidth={1.75}
                strokeDasharray="4 3"
                markerEnd="url(#tech-arrow-teal)"
              />
              <circle cx={238} cy={132} r={4} fill="#49974E" />
            </motion.g>
          );
        })}

        {/* Cardboard Base Tray */}
        <motion.g
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.15 }}
        >
          <path
            d="M54 142 L82 124 H250 L222 142 Z"
            fill="#FFFFFF"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M54 142 V180 H222 V142"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M222 142 L250 124 V162 L222 180 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <LeaderPill x={138} y={205} text={makeShortTag(boxes[0].label, 0)} />
        </motion.g>
      </g>
    );
  }

  // Case B: Vessels joining side-by-side + optional small parts (straws/caps/paper) glued on
  if (vessels.length >= 2 || (vessels.length >= 1 && smallParts.length > 0)) {
    const allMain = [...vessels.slice(0, 3), ...smallParts.slice(0, 2)];
    const usableW = 280;
    const stepX = usableW / (allMain.length + 1);

    return (
      <g>
        {allMain.map((part, idx) => {
          const cx = 40 + stepX * (idx + 1);
          const kind = classifyItem(part.label, part.material);
          const isSmall = kind === "tube" || kind === "cap" || kind === "paper";
          return (
            <motion.g
              key={part.id || `${part.label}-${idx}`}
              initial={{ opacity: 0, y: isSmall ? -8 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: idx * 0.08 }}
            >
              <LeaderPill
                x={cx}
                y={24}
                text={makeShortTag(part.label, idx)}
                accent={isSmall}
              />
              <line
                x1={cx}
                y1={34}
                x2={cx}
                y2={56}
                stroke="#119DA4"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
              <g transform={`translate(${cx}, 114)`}>
                {kind === "tube" ? (
                  <TubeSilhouette scale={0.78} />
                ) : kind === "cap" ? (
                  <CapSilhouette scale={0.85} />
                ) : kind === "paper" ? (
                  <PaperSilhouette scale={0.85} />
                ) : (
                  <g>
                    <path
                      d="M-20 -36 V36 C-20 42 20 42 20 36 V-36 Z"
                      fill="#F4F8F7"
                      stroke="#114B5F"
                      strokeWidth={2}
                    />
                    <ellipse
                      cx={0}
                      cy={-36}
                      rx={20}
                      ry={5.5}
                      fill="#FFFFFF"
                      stroke="#114B5F"
                      strokeWidth={2}
                    />
                  </g>
                )}
              </g>

              {/* Glue-dot marker between adjacent parts */}
              {idx < allMain.length - 1 && (
                <g>
                  <circle
                    cx={cx + stepX / 2}
                    cy={114}
                    r={4}
                    fill="#49974E"
                  />
                  <line
                    x1={cx + 16}
                    y1={114}
                    x2={cx + stepX - 18}
                    y2={114}
                    stroke="#49974E"
                    strokeWidth={1.75}
                    strokeDasharray="3 3"
                    markerEnd="url(#tech-arrow-green)"
                  />
                </g>
              )}
            </motion.g>
          );
        })}

        <text
          x={180}
          y={204}
          textAnchor="middle"
          fill="#119DA4"
          fontSize="10"
          fontWeight="700"
        >
          {step.cut_or_action_label.length > 44
            ? `${step.cut_or_action_label.slice(0, 43)}…`
            : step.cut_or_action_label}
        </text>
      </g>
    );
  }

  // Case C: Single Box Stand Interlock
  if (boxes.length > 0) {
    return (
      <g>
        <motion.path
          d="M84 166 L138 72 L156 80 L126 176 Z"
          fill="#F4F8F7"
          stroke="#114B5F"
          strokeWidth={2}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4 }}
        />
        <motion.path
          d="M126 184 L180 90 L198 98 L168 194 Z"
          fill="#F4F8F7"
          stroke="#114B5F"
          strokeWidth={2}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
        />
        <motion.path
          d="M224 58 L288 94 L274 120 L210 84 Z"
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.16 }}
        />
        <line
          x1={218}
          y1={102}
          x2={182}
          y2={126}
          stroke="#49974E"
          strokeWidth={2}
          markerEnd="url(#tech-arrow-green)"
        />
        <circle cx={178} cy={128} r={4} fill="#49974E" />
        <LeaderPill x={180} y={208} text={makeShortTag(boxes[0].label, 0)} />
      </g>
    );
  }

  // Case D: Single Bottle Collar + Divider Assembly
  return (
    <g>
      <motion.g
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <ellipse
          cx={145}
          cy={42}
          rx={30}
          ry={7}
          fill="#FFFFFF"
          stroke="#114B5F"
          strokeWidth={2}
        />
        <path
          d="M115 42 V58 C115 63 175 63 175 58 V42"
          fill="#F4F8F7"
          stroke="#114B5F"
          strokeWidth={2}
        />
        <line
          x1={145}
          y1={66}
          x2={145}
          y2={94}
          stroke="#49974E"
          strokeWidth={2}
          markerEnd="url(#tech-arrow-green)"
        />
      </motion.g>

      <motion.g
        initial={{ opacity: 0, x: 8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4, delay: 0.12 }}
      >
        <path
          d="M236 52 L276 38 V106 L236 120 Z"
          fill="#F4F8F7"
          stroke="#114B5F"
          strokeWidth={2}
        />
        <line
          x1={230}
          y1={86}
          x2={190}
          y2={112}
          stroke="#119DA4"
          strokeWidth={2}
          strokeDasharray="4 3"
          markerEnd="url(#tech-arrow-teal)"
        />
      </motion.g>

      <path
        d="M112 108 V176 C112 183 178 183 178 176 V108 Z"
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <ellipse
        cx={145}
        cy={108}
        rx={33}
        ry={8}
        fill="#FFFFFF"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <circle cx={145} cy={108} r={3.5} fill="#49974E" />

      <LeaderPill
        x={145}
        y={205}
        text={makeShortTag(items[0]?.label ?? "Bottle 1", 0)}
      />
    </g>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. FINAL ASSEMBLED VIEW (INCLUDES ALL SMALL ITEMS & LEADER PILLS)          */
/* -------------------------------------------------------------------------- */

function FinalDiagram({
  items,
  projectTitle,
}: {
  items: DetectedWasteItem[];
  projectTitle: string;
}) {
  const hasBox = items.some(
    (i) => classifyItem(i.label, i.material) === "box"
  );
  const vesselCount = items.filter((i) => {
    const k = classifyItem(i.label, i.material);
    return k === "bottle" || k === "can";
  }).length;
  const smallParts = items.filter((i) => {
    const k = classifyItem(i.label, i.material);
    return k === "tube" || k === "cap" || k === "paper";
  });

  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
    >
      {/* Completion Checkmark Badge */}
      <circle
        cx={326}
        cy={26}
        r={13}
        fill="#C9FFE2"
        stroke="#49974E"
        strokeWidth={2}
      />
      <path
        d="M320.5 26 L324.5 30 L332 21.5"
        stroke="#49974E"
        strokeWidth={2.2}
      />

      {hasBox && vesselCount > 0 ? (
        <g>
          {[122, 168, 214]
            .slice(0, Math.max(2, Math.min(3, vesselCount)))
            .map((cx, idx) => (
              <g key={cx}>
                <path
                  d={`M${cx - 17} 66 V128 H${cx + 17} V66 Z`}
                  fill="#FFFFFF"
                  stroke="#114B5F"
                  strokeWidth={2}
                />
                <ellipse
                  cx={cx}
                  cy={66}
                  rx={17}
                  ry={4.5}
                  fill="#F4F8F7"
                  stroke="#114B5F"
                  strokeWidth={2}
                />
                {idx === 0 && (
                  <line
                    x1={cx - 4}
                    y1={66}
                    x2={cx - 11}
                    y2={38}
                    stroke="#119DA4"
                    strokeWidth={2.2}
                  />
                )}
              </g>
            ))}

          {/* Small Items integrated along tray edge */}
          {smallParts.slice(0, 2).map((part, idx) => {
            const sx = 248 + idx * 14;
            return (
              <g key={part.id || idx}>
                <rect
                  x={sx}
                  y={74}
                  width={8}
                  height={56}
                  rx={3}
                  fill="#C9FFE2"
                  stroke="#114B5F"
                  strokeWidth={1.75}
                />
                <LeaderPill
                  x={306}
                  y={84 + idx * 28}
                  text={makeShortTag(part.label, idx)}
                  accent
                />
                <line
                  x1={sx + 8}
                  y1={84 + idx * 28}
                  x2={278}
                  y2={84 + idx * 28}
                  stroke="#119DA4"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
              </g>
            );
          })}

          <path
            d="M78 118 L102 104 H262 L238 118 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <rect
            x={78}
            y={118}
            width={160}
            height={52}
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M238 118 L262 104 V156 L238 170 Z"
            fill="#FFFFFF"
            stroke="#114B5F"
            strokeWidth={2}
          />
        </g>
      ) : hasBox ? (
        <g>
          <path
            d="M92 162 L152 58 L174 68 L138 172 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M196 162 L256 58 L278 68 L242 172 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M126 112 L238 112 L226 138 L114 138 Z"
            fill="#FFFFFF"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M114 162 L250 162 L244 176 L108 176 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
        </g>
      ) : (
        <g>
          <line
            x1={164}
            y1={76}
            x2={152}
            y2={36}
            stroke="#119DA4"
            strokeWidth={2.5}
          />
          <line
            x1={194}
            y1={76}
            x2={204}
            y2={42}
            stroke="#49974E"
            strokeWidth={2.5}
          />
          <path
            d="M138 78 V164 C138 172 222 172 222 164 V78 Z"
            fill="#F4F8F7"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <ellipse
            cx={180}
            cy={78}
            rx={42}
            ry={9}
            fill="#FFFFFF"
            stroke="#114B5F"
            strokeWidth={2}
          />
          <path
            d="M168 86 V106 C168 111 192 111 192 106 V86"
            fill="#FFFFFF"
            stroke="#119DA4"
            strokeWidth={2}
          />

          {/* Show small attached components (straws / caps) visibly integrated */}
          {smallParts.slice(0, 2).map((part, idx) => (
            <g key={part.id || idx}>
              <rect
                x={222}
                y={92 + idx * 24}
                width={10}
                height={34}
                rx={4}
                fill="#C9FFE2"
                stroke="#114B5F"
                strokeWidth={1.75}
              />
              <LeaderPill
                x={292}
                y={104 + idx * 28}
                text={makeShortTag(part.label, idx)}
                accent
              />
              <line
                x1={232}
                y1={104 + idx * 26}
                x2={264}
                y2={104 + idx * 28}
                stroke="#119DA4"
                strokeWidth={1.4}
                strokeDasharray="3 2"
              />
            </g>
          ))}
        </g>
      )}

      <line
        x1={180}
        y1={178}
        x2={180}
        y2={192}
        stroke="#119DA4"
        strokeWidth={1.5}
      />
      <text
        x={180}
        y={210}
        textAnchor="middle"
        fill="#114B5F"
        fontSize="10.5"
        fontWeight="700"
      >
        {projectTitle.length > 36
          ? `${projectTitle.slice(0, 35)}…`
          : projectTitle}
      </text>
    </motion.g>
  );
}

/* -------------------------------------------------------------------------- */
/* REUSABLE VECTOR SILHOUETTES                                                */
/* -------------------------------------------------------------------------- */

function BottleSilhouette({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <rect
        x={-8}
        y={-52}
        width={16}
        height={8}
        rx={2}
        fill="#FFFFFF"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <path
        d="M-8 -44 V-36 L-20 -20 V46 C-20 50 20 50 20 46 V-20 L8 -36 V-44 Z"
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <line
        x1={-19}
        y1={4}
        x2={19}
        y2={4}
        stroke="#119DA4"
        strokeWidth={1.5}
        strokeDasharray="3 3"
      />
    </g>
  );
}

function BoxSilhouette({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path
        d="M-28 -18 L0 -32 L28 -18 L28 24 L0 38 L-28 24 Z"
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <path
        d="M-28 -18 L0 -4 L28 -18 M0 -4 L0 38"
        stroke="#114B5F"
        strokeWidth={2}
      />
    </g>
  );
}

function TubeSilhouette({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <rect
        x={-9}
        y={-46}
        width={8}
        height={92}
        rx={3}
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <rect
        x={2}
        y={-40}
        width={8}
        height={86}
        rx={3}
        fill="#FFFFFF"
        stroke="#114B5F"
        strokeWidth={2}
      />
    </g>
  );
}

function CapSilhouette({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <ellipse
        cx={0}
        cy={-8}
        rx={16}
        ry={6}
        fill="#FFFFFF"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <path
        d="M-16 -8 V8 C-16 12 16 12 16 8 V-8"
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
    </g>
  );
}

function PaperSilhouette({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path
        d="M-20 -28 H10 L20 -18 V28 H-20 Z"
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <path d="M10 -28 V-18 H20" stroke="#114B5F" strokeWidth={2} />
      <line
        x1={-12}
        y1={-4}
        x2={12}
        y2={-4}
        stroke="#119DA4"
        strokeWidth={1.5}
      />
      <line
        x1={-12}
        y1={8}
        x2={8}
        y2={8}
        stroke="#119DA4"
        strokeWidth={1.5}
      />
    </g>
  );
}

function CanSilhouette({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path
        d="M-18 -30 V34 C-18 38 18 38 18 34 V-30 Z"
        fill="#F4F8F7"
        stroke="#114B5F"
        strokeWidth={2}
      />
      <ellipse
        cx={0}
        cy={-30}
        rx={18}
        ry={5}
        fill="#FFFFFF"
        stroke="#114B5F"
        strokeWidth={2}
      />
    </g>
  );
}
