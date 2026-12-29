"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { SPRING_UI } from "@/lib/motion";

interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0, y: -16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={SPRING_UI}
          className="pointer-events-none fixed left-1/2 top-5 z-50 w-[min(390px,calc(100%-2rem))] -translate-x-1/2"
        >
          <div className="flex items-center gap-2.5 rounded-full border border-[#49974E]/25 bg-[#49974E] px-4 py-2.5 text-sm font-medium text-white shadow-[0_10px_30px_rgba(17,75,95,0.22)]">
            <CheckCircle2 size={18} strokeWidth={2} className="shrink-0" />
            <span className="truncate">{message}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
