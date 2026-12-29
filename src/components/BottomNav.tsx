"use client";

import { motion } from "framer-motion";
import { Compass, DraftingCompass, ShoppingBag, User } from "lucide-react";
import type { Translations } from "@/lib/i18n";
import { SPRING_UI } from "@/lib/motion";
import type { TabKey } from "@/types/studio";

interface BottomNavProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  t: Translations;
}

export function BottomNav({ activeTab, onChangeTab, t }: BottomNavProps) {
  const navItems: {
    key: TabKey;
    label: string;
    icon: typeof DraftingCompass;
  }[] = [
    { key: "studio", label: t.nav.studio, icon: DraftingCompass },
    { key: "market", label: t.nav.market, icon: ShoppingBag },
    { key: "brands", label: t.nav.brands, icon: Compass },
    { key: "profile", label: t.nav.profile, icon: User },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-1/2 z-50 w-full max-w-md -translate-x-1/2 border-t border-[#DCE6E4] bg-[#FFFFFF]/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_28px_rgba(17,75,95,0.08)] backdrop-blur-md sm:rounded-t-3xl"
    >
      <div className="grid grid-cols-4 gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;

          return (
            <motion.button
              key={item.key}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onChangeTab(item.key)}
              className="relative flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold tracking-tight transition-colors focus:outline-none"
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  transition={SPRING_UI}
                  className="absolute inset-x-1.5 inset-y-0.5 rounded-2xl bg-[#C9FFE2]"
                />
              )}
              <Icon
                size={20}
                strokeWidth={isActive ? 2 : 1.75}
                className={`relative z-10 transition-colors ${
                  isActive ? "text-[#114B5F]" : "text-[#4A6068]"
                }`}
              />
              <span
                className={`relative z-10 transition-colors ${
                  isActive ? "text-[#114B5F]" : "text-[#4A6068]"
                }`}
              >
                {item.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
