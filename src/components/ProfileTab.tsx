"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudOff,
  Gift,
  Globe,
  Hammer,
  Leaf,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  RotateCcw,
  Settings,
  ShoppingBag,
  Sun,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { BlueprintCarousel } from "@/components/BlueprintCarousel";
import { MascotAvatar } from "@/components/MascotAvatar";
import { SmartImage } from "@/components/SmartImage";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { OverlayPortal, useRegisterOverlay } from "@/lib/modalContext";
import { SPRING_SHEET, staggerContainer, staggerItem } from "@/lib/motion";
import {
  PRIZE_UNLOCK_POINTS,
  type RewardsState,
} from "@/lib/rewards/rewardsService";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAutoTranslateList } from "@/lib/translateClient";
import type { BlueprintPlan, ImpactActivity, MarketItem } from "@/types/studio";

interface ProfileTabProps {
  userId: string | null;
  userEmail: string | null;
  avatarUrl: string | null;
  displayName: string;
  onUpdateDisplayName: (name: string) => void;
  onOpenAuthGate: () => void;
  onSignOut: () => void;
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  theme?: "light" | "dark";
  onChangeTheme?: (theme: "light" | "dark") => void;
  blueprints: BlueprintPlan[];
  bookmarkedItems: MarketItem[];
  allMarketItems: MarketItem[];
  activities: ImpactActivity[];
  rewards: RewardsState;
  onVerifyBuildSuccess: (plan: BlueprintPlan) => { points: number; awarded: boolean };
  onOpenPrizes: () => void;
  onSubmitFeedback: (
    projectTitle: string,
    rating: number,
    note: string,
    tags?: string[]
  ) => void;
  onReplayOnboarding: () => void;
  onShowToast: (msg: string) => void;
  t: Translations;
}

export function ProfileTab({
  userId,
  userEmail,
  avatarUrl,
  displayName,
  onUpdateDisplayName,
  onOpenAuthGate,
  onSignOut,
  lang,
  onChangeLang,
  theme = "light",
  onChangeTheme,
  blueprints,
  bookmarkedItems,
  allMarketItems,
  activities,
  rewards,
  onVerifyBuildSuccess,
  onOpenPrizes,
  onSubmitFeedback,
  onReplayOnboarding,
  onShowToast,
  t,
}: ProfileTabProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [nameInput, setNameInput] = useState(displayName);
  const [selectedBlueprint, setSelectedBlueprint] =
    useState<BlueprintPlan | null>(null);
  const [selectedMarketItem, setSelectedMarketItem] =
    useState<MarketItem | null>(null);
  useRegisterOverlay(
    showSettings || Boolean(selectedBlueprint) || Boolean(selectedMarketItem)
  );

  const profileTranslatableTexts = useMemo(
    () => [
      ...blueprints.map((bp) => bp.project_title),
      ...bookmarkedItems.flatMap((m) => [m.title, m.description, m.city]),
      ...activities.flatMap((a) => [a.title, a.subtitle, a.timeAgo]),
    ],
    [blueprints, bookmarkedItems, activities]
  );
  const { tr } = useAutoTranslateList(profileTranslatableTexts, lang);

  const totalWasteKg = Number(
    (
      blueprints.reduce(
        (sum, bp) => sum + bp.impact_metrics.waste_diverted_g,
        0
      ) /
        1000 +
      2.4
    ).toFixed(2)
  );
  const totalCo2Kg = Number(
    (
      blueprints.reduce(
        (sum, bp) => sum + bp.impact_metrics.co2_prevented_g,
        0
      ) /
        1000 +
      4.1
    ).toFixed(1)
  );

  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "CM";

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    onUpdateDisplayName(nameInput.trim());
    setShowSettings(false);
  };

  const handleActivityClick = (act: ImpactActivity) => {
    if (act.blueprintId) {
      const bp = blueprints.find((b) => b.id === act.blueprintId);
      if (bp) {
        setSelectedBlueprint(bp);
        return;
      }
    }
    if (act.marketItemId) {
      const mk = allMarketItems.find((m) => m.id === act.marketItemId);
      if (mk) {
        setSelectedMarketItem(mk);
        return;
      }
    }
    if (blueprints[0]) {
      setSelectedBlueprint(blueprints[0]);
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="px-5 pb-10 pt-6"
    >
      {/* Profile Hero Header */}
      <motion.div
        variants={staggerItem}
        className="flex items-center justify-between gap-3"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-3xl bg-[#114B5F] font-serif text-xl font-semibold text-[#C9FFE2] shadow-[0_8px_24px_rgba(17,75,95,0.18)]">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
              <Award size={11} className="text-[#49974E]" />
              {t.profile.levelBadge}
            </span>
            <h1 className="mt-1 truncate font-serif text-2xl font-semibold text-[#114B5F]">
              {displayName}
            </h1>
            <p className="truncate text-xs text-[#4A6068]">
              {userEmail ? userEmail : t.profile.guestSubtitle}
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => {
            setNameInput(displayName);
            setShowSettings(true);
          }}
          aria-label={t.profile.settingsTitle}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DCE6E4] bg-white text-[#114B5F] shadow-[0_6px_18px_rgba(17,75,95,0.06)]"
        >
          <Settings size={17} strokeWidth={1.8} />
        </motion.button>
      </motion.div>

      {/* Quick Sign-In Banner if browsing as Guest */}
      {!userId && (
        <motion.div
          variants={staggerItem}
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#DCE6E4] bg-white px-4 py-3 shadow-[0_6px_20px_rgba(17,75,95,0.05)]"
        >
          <p className="text-xs font-medium text-[#4A6068]">
            {t.profile.guestSubtitle}
          </p>
          <button
            type="button"
            onClick={onOpenAuthGate}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
          >
            <LogIn size={12} />
            <span>{t.profile.signInAccount}</span>
          </button>
        </motion.div>
      )}

      {/* Rewards Points Balance & Progress Toward 2,000 pts */}
      <motion.section
        variants={staggerItem}
        className="mt-5 rounded-3xl bg-[#114B5F] p-4 text-white shadow-[0_12px_32px_rgba(17,75,95,0.18)]"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#C9FFE2]/85">
              {t.prizes.balanceLabel}
            </p>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="font-serif text-3xl font-semibold text-white">
                <AnimatedCounter value={rewards.points} />
              </span>
              <span className="text-xs font-bold text-[#C9FFE2]">
                / {PRIZE_UNLOCK_POINTS.toLocaleString()} pts
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPrizes}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#C9FFE2] px-3.5 py-2 text-[11px] font-bold text-[#114B5F]"
          >
            <Gift size={13} className="text-[#49974E]" />
            <span>{lang === "ar" ? "الجوائز" : "Prizes"}</span>
          </button>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/15">
          <motion.div
            initial={{ width: 0 }}
            animate={{
              width: `${Math.min(100, Math.round((rewards.points / PRIZE_UNLOCK_POINTS) * 100))}%`,
            }}
            transition={{ duration: 0.7 }}
            className="h-full rounded-full bg-gradient-to-r from-[#119DA4] via-[#49974E] to-[#C9FFE2]"
          />
        </div>
        <p className="mt-1.5 text-[11px] text-[#C9FFE2]/90">
          {rewards.points >= PRIZE_UNLOCK_POINTS
            ? lang === "ar"
              ? "مبروك! يمكنك استبدال قسيمة من متجر الجوائز الآن."
              : "Unlocked! Choose your voucher in the Prizes tab."
            : lang === "ar"
              ? `متبقي ${(PRIZE_UNLOCK_POINTS - rewards.points).toLocaleString()} نقطة لفتح الجوائز.`
              : `${(PRIZE_UNLOCK_POINTS - rewards.points).toLocaleString()} more pts to unlock rewards.`}
        </p>
      </motion.section>

      {/* Minimalist Eco Impact Dashboard Metrics */}
      <motion.div
        variants={staggerItem}
        className="mt-5 grid grid-cols-3 gap-2.5"
      >
        <div className="rounded-3xl border border-[#DCE6E4] bg-white p-3.5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#49974E]">
            <Leaf size={16} />
          </div>
          <p className="mt-3 font-serif text-xl font-bold text-[#114B5F]">
            <AnimatedCounter value={totalWasteKg} decimals={2} suffix="kg" />
          </p>
          <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#4A6068]">
            {t.profile.wasteDiverted}
          </p>
        </div>

        <div className="rounded-3xl border border-[#DCE6E4] bg-white p-3.5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#119DA4]">
            <Hammer size={16} />
          </div>
          <p className="mt-3 font-serif text-xl font-bold text-[#114B5F]">
            <AnimatedCounter value={blueprints.length} />
          </p>
          <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#4A6068]">
            {t.profile.blueprintsBuilt}
          </p>
        </div>

        <div className="rounded-3xl border border-[#DCE6E4] bg-white p-3.5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#114B5F]">
            <CloudOff size={16} />
          </div>
          <p className="mt-3 font-serif text-xl font-bold text-[#114B5F]">
            <AnimatedCounter value={totalCo2Kg} decimals={1} suffix="kg" />
          </p>
          <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#4A6068]">
            {t.profile.co2Prevented}
          </p>
        </div>
      </motion.div>

      {/* Interactive Saved Blueprints List */}
      <motion.section variants={staggerItem} className="mt-6">
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
          {t.profile.savedBlueprints} ({blueprints.length})
        </h2>

        {blueprints.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#DCE6E4] bg-white px-4 py-5 text-center text-xs text-[#4A6068]">
            <MascotAvatar pose="sleeping" size={82} float={false} />
            <p>{t.profile.noSavedBlueprints}</p>
          </div>
        ) : (
          <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
            {blueprints.map((bp) => (
              <motion.button
                key={bp.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setSelectedBlueprint(bp)}
                className="flex w-60 shrink-0 items-center gap-2.5 rounded-2xl border border-[#DCE6E4] bg-white p-2.5 text-start shadow-[0_6px_20px_rgba(17,75,95,0.05)] transition-colors hover:border-[#119DA4]/50"
              >
                <SmartImage
                  src={bp.previewImage}
                  alt={bp.project_title}
                  containerClassName="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#F4F8F7]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#114B5F]">
                    {tr(bp.project_title)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#119DA4]">
                    <bdi dir="ltr">{bp.impact_metrics.waste_diverted_g}g</bdi> •{" "}
                    <bdi dir="ltr">{bp.estimated_time_min} min</bdi>
                  </p>
                </div>
                <ChevronRight
                  size={15}
                  className="shrink-0 text-[#4A6068] rtl:rotate-180"
                />
              </motion.button>
            ))}
          </div>
        )}
      </motion.section>

      {/* Interactive Bookmarked Market Pieces */}
      <motion.section variants={staggerItem} className="mt-6">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
            {t.profile.bookmarkedPieces} ({bookmarkedItems.length})
          </h2>
        </div>

        {bookmarkedItems.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#DCE6E4] bg-white px-4 py-5 text-center text-xs text-[#4A6068]">
            <MascotAvatar pose="market" size={82} float={false} />
            <p>{t.profile.noBookmarks}</p>
          </div>
        ) : (
          <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
            {bookmarkedItems.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setSelectedMarketItem(item)}
                className="flex w-56 shrink-0 items-center gap-2.5 rounded-2xl border border-[#DCE6E4] bg-white p-2 text-start shadow-[0_6px_20px_rgba(17,75,95,0.05)] transition-colors hover:border-[#119DA4]/50"
              >
                <SmartImage
                  src={item.image}
                  alt={item.title}
                  containerClassName="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#F4F8F7]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#114B5F]">
                    {tr(item.title)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#119DA4]">
                    <bdi dir="ltr">{item.priceEgp} EGP</bdi> • {tr(item.city.split(",")[0])}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </motion.section>

      {/* Interactive Daily Circular Feed */}
      <motion.section variants={staggerItem} className="mt-6">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
          {t.profile.dailyFeed}
        </h2>

        <div className="space-y-2.5">
          {activities.map((act) => {
            const Icon =
              act.kind === "blueprint"
                ? CheckCircle2
                : act.kind === "bookmark"
                  ? Bookmark
                  : ShoppingBag;

            return (
              <motion.button
                key={act.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => handleActivityClick(act)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#DCE6E4] bg-white p-3.5 text-start shadow-[0_6px_24px_rgba(17,75,95,0.05)] transition-colors hover:border-[#119DA4]/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#F4F8F7] text-[#119DA4]">
                    <Icon size={16} strokeWidth={1.8} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#114B5F]">
                      {tr(act.title)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#4A6068]">
                      {tr(act.subtitle)}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <span className="inline-block rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                    <bdi dir="ltr">{act.metricBadge}</bdi>
                  </span>
                  <p className="mt-1 text-[10px] text-[#4A6068]">
                    {tr(act.timeAgo)}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </motion.section>

      {/* Profile Settings Sheet (Gear Modal) */}
      <OverlayPortal>
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setShowSettings(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="no-scrollbar max-h-[92dvh] w-full max-w-[430px] space-y-4 overflow-y-auto rounded-t-[32px] bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[32px] sm:pb-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#119DA4]">
                    {t.profile.accountTitle}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-[#114B5F]">
                    {t.profile.settingsTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Edit Display Name */}
              <form onSubmit={handleSaveName} className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#114B5F]">
                  {t.profile.displayNameLabel}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    aria-label={t.profile.displayNameLabel}
                    className="flex-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2 text-xs font-semibold text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-4 py-2 text-xs font-bold text-[#114B5F]"
                  >
                    <Check size={13} />
                    <span>{t.profile.saveName}</span>
                  </button>
                </div>
              </form>

              {/* Language Switcher (EN / AR) */}
              <div className="flex items-center justify-between border-t border-[#DCE6E4] pt-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#114B5F]">
                  <Globe size={15} className="text-[#119DA4]" />
                  <span>{t.profile.languageTitle}</span>
                </div>
                <div className="grid grid-cols-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeLang("en")}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      lang === "en"
                        ? "bg-[#114B5F] text-white"
                        : "text-[#4A6068]"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang("ar")}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      lang === "ar"
                        ? "bg-[#114B5F] text-white"
                        : "text-[#4A6068]"
                    }`}
                  >
                    العربية
                  </button>
                </div>
              </div>

              {/* Appearance Switcher (Light / Dark) */}
              {onChangeTheme && (
                <div className="flex items-center justify-between border-t border-[#DCE6E4] pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#114B5F]">
                    {theme === "dark" ? (
                      <Moon size={15} className="text-[#C9FFE2]" />
                    ) : (
                      <Sun size={15} className="text-[#119DA4]" />
                    )}
                    <span>{t.profile.appearanceTitle}</span>
                  </div>
                  <div className="grid grid-cols-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeTheme("light")}
                      className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        theme === "light"
                          ? "bg-[#114B5F] text-white"
                          : "text-[#4A6068]"
                      }`}
                    >
                      <Sun size={11} />
                      <span>{t.profile.lightMode}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTheme("dark")}
                      className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        theme === "dark"
                          ? "bg-[#C9FFE2] text-[#0B1F24]"
                          : "text-[#4A6068]"
                      }`}
                    >
                      <Moon size={11} />
                      <span>{t.profile.darkMode}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Replay Welcome & Sign In / Sign Out */}
              <div className="space-y-2 border-t border-[#DCE6E4] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    onReplayOnboarding();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] py-2.5 text-xs font-bold text-[#114B5F]"
                >
                  <RotateCcw size={14} />
                  <span>{t.profile.replayWelcome}</span>
                </button>

                {userId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettings(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-rose-50 py-2.5 text-xs font-bold text-rose-700"
                  >
                    <LogOut size={14} />
                    <span>{t.profile.signOut}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettings(false);
                      onOpenAuthGate();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-[#114B5F] py-3 text-xs font-bold text-[#C9FFE2]"
                  >
                    <LogIn size={14} />
                    <span>{t.profile.signInAccount}</span>
                  </button>
                )}

                {!isSupabaseConfigured && (
                  <p className="text-center text-[10px] text-[#4A6068]/80">
                    {t.profile.localModeNote}
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Blueprint Detail Modal */}
      <AnimatePresence>
        {selectedBlueprint && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setSelectedBlueprint(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="no-scrollbar max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[32px] bg-[#F4F8F7] p-5 shadow-2xl sm:rounded-[32px]"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#119DA4]">
                  {t.profile.savedBlueprints}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBlueprint(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#114B5F] shadow-sm"
                >
                  <X size={16} />
                </button>
              </div>
              <BlueprintCarousel
                key={selectedBlueprint.id}
                blueprint={selectedBlueprint}
                builtConfirmed
                rewards={rewards}
                onVerifyBuildSuccess={onVerifyBuildSuccess}
                onOpenPrizes={() => {
                  setSelectedBlueprint(null);
                  onOpenPrizes();
                }}
                onBuiltThis={() =>
                  onShowToast(t.studio.blueprint.verifiedInActivity)
                }
                onSubmitFeedback={(rating, note, tags) =>
                  onSubmitFeedback(
                    selectedBlueprint.project_title,
                    rating,
                    note,
                    tags
                  )
                }
                onReset={() => setSelectedBlueprint(null)}
                t={t}
                lang={lang}
                isSavedView
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Market Item Detail Modal */}
      <AnimatePresence>
        {selectedMarketItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setSelectedMarketItem(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] overflow-hidden rounded-t-[32px] bg-white shadow-2xl sm:rounded-[32px]"
            >
              <div className="relative aspect-[4/3] w-full bg-[#F4F8F7]">
                <SmartImage
                  src={selectedMarketItem.image}
                  alt={selectedMarketItem.title}
                  priority
                />
                <button
                  type="button"
                  onClick={() => setSelectedMarketItem(null)}
                  className="absolute end-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#114B5F] shadow-sm"
                >
                  <X size={17} />
                </button>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-1 text-xs font-semibold text-[#4A6068]">
                  <MapPin size={13} className="text-[#119DA4]" />
                  <span>{tr(selectedMarketItem.city)}</span>
                </div>
                <h3 className="mt-1 font-serif text-xl font-semibold text-[#114B5F]">
                  {tr(selectedMarketItem.title)}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4A6068]">
                  {tr(selectedMarketItem.description)}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-[#DCE6E4] pt-4">
                  <span className="text-lg font-bold text-[#114B5F]">
                    <bdi dir="ltr">{selectedMarketItem.priceEgp} EGP</bdi>
                  </span>
                  <a
                    href={`https://wa.me/${selectedMarketItem.sellerWhatsapp}?text=${encodeURIComponent(
                      `Hi ${selectedMarketItem.sellerName}, interested in ${selectedMarketItem.title}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#49974E] px-4 py-2.5 text-xs font-bold text-white"
                  >
                    <MessageCircle size={14} />
                    <span>{t.market.whatsappBtn}</span>
                  </a>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </OverlayPortal>
    </motion.div>
  );
}
