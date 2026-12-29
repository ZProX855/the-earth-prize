"use client";

import { animate, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useState } from "react";
import { EASE_EDITORIAL } from "@/lib/motion";

interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  suffix?: string;
}

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = "",
}: AnimatedCounterProps) {
  const count = useMotionValue(0);
  const rounded = useTransform(count, (latest) =>
    decimals > 0 ? latest.toFixed(decimals) : Math.round(latest).toString()
  );
  const [display, setDisplay] = useState(
    decimals > 0 ? (0).toFixed(decimals) : "0"
  );

  useEffect(() => {
    const unsubscribe = rounded.on("change", (v) => setDisplay(v));
    const controls = animate(count, value, {
      duration: 0.9,
      ease: EASE_EDITORIAL,
    });
    return () => {
      unsubscribe();
      controls.stop();
    };
  }, [count, rounded, value]);

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
}
