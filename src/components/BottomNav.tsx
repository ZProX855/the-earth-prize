"use client";

import { motion } from "framer-motion";
import { Compass, DraftingCompass, Gift, ShoppingBag, User } from "lucide-react";
import type { Translations } from "@/lib/i18n";
import { useOverlayVisibility } from "@/lib/modalContext";
import { SPRING_UI } from "@/lib/motion";
import type { TabKey } from "@/types/studio";

interface BottomNavProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  t: Translations;
}

export function BottomNav({ activeTab, onChangeTab, t }: BottomNavProps) {
  const hasOpenOverlay = useOverlayVisibility();
  const navItems: {
    key: TabKey;
    label: string;
    icon: typeof DraftingCompass;
  }[] = [
    { key: "studio", label: t.nav.studio, icon: DraftingCompass },
    { key: "market", label: t.nav.market, icon: ShoppingBag },
    { key: "prizes", label: t.nav.prizes, icon: Gift },
    { key: "brands", label: t.nav.brands, icon: Compass },
    { key: "profile", label: t.nav.profile, icon: User },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      aria-hidden={hasOpenOverlay}
      className={`fixed bottom-0 inset-x-0 z-50 mx-auto w-full max-w-md border-t border-[#DCE6E4] bg-[#FFFFFF]/95 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_28px_rgba(17,75,95,0.08)] backdrop-blur-md transition-all duration-200 sm:rounded-t-3xl ${
        hasOpenOverlay
          ? "pointer-events-none translate-y-full opacity-0"
          : "translate-y-0 opacity-100"
      }`}
    >
      <div className="grid grid-cols-5 gap-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;

          return (
            <motion.button
              key={item.key}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onChangeTab(item.key)}
              className="relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[10px] font-semibold tracking-tight transition-colors focus:outline-none"
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  transition={SPRING_UI}
                  className="absolute inset-x-0.5 inset-y-0.5 rounded-2xl bg-[#C9FFE2]"
                />
              )}
              <Icon
                size={19}
                strokeWidth={isActive ? 2 : 1.75}
                className={`relative z-10 transition-colors ${
                  isActive ? "text-[#114B5F]" : "text-[#4A6068]"
                }`}
              />
              <span
                className={`relative z-10 truncate transition-colors ${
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
