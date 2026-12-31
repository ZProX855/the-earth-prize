"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MASCOT_NAME } from "@/lib/brandConfig";

export type ScrapiePose =
  | "engineer"
  | "sprout"
  | "market"
  | "ok"
  | "sleeping"
  | "sad"
  | "thinking"
  | "love"
  | "happy"
  | "curious"
  | "leaf";

const POSE_SRC_MAP: Record<ScrapiePose, string> = {
  engineer: "/mascot/engineer.webp",
  sprout: "/mascot/sprout.webp",
  market: "/mascot/market.webp",
  ok: "/mascot/ok.webp",
  sleeping: "/mascot/sleeping.webp",
  sad: "/mascot/sad.webp",
  thinking: "/mascot/thinking.webp",
  love: "/mascot/love.webp",
  happy: "/mascot/happy.webp",
  curious: "/mascot/curious.webp",
  leaf: "/mascot/leaf.webp",
};

interface MascotAvatarProps {
  pose: ScrapiePose;
  size?: number;
  className?: string;
  alt?: string;
  float?: boolean;
  priority?: boolean;
}

export function MascotAvatar({
  pose,
  size = 96,
  className = "",
  alt,
  float = true,
  priority = false,
}: MascotAvatarProps) {
  const src = POSE_SRC_MAP[pose] || POSE_SRC_MAP.leaf;

  return (
    <motion.div
      animate={float ? { y: [0, -5, 0] } : undefined}
      transition={
        float
          ? { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
          : undefined
      }
      style={{ width: size, height: size }}
      className={`relative flex shrink-0 items-center justify-center select-none ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.img
          key={pose}
          src={src}
          alt={alt || `${MASCOT_NAME} (${pose})`}
          width={size}
          height={size}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          initial={{ opacity: 0, scale: 0.9, y: 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: -3 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          className="h-full w-full object-contain drop-shadow-[0_12px_20px_rgba(17,75,95,0.2)]"
        />
      </AnimatePresence>
    </motion.div>
  );
}
