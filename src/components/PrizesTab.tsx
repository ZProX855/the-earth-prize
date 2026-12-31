"use client";

import { motion } from "framer-motion";
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Lock,
  Tag,
  Ticket,
} from "lucide-react";
import { useState } from "react";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { MascotAvatar } from "@/components/MascotAvatar";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { staggerContainer, staggerItem } from "@/lib/motion";
import {
  MOCK_PRIZES,
  PRIZE_UNLOCK_POINTS,
  type PrizeCatalogItem,
  type RewardsState,
} from "@/lib/rewards/rewardsService";

interface PrizesTabProps {
  rewards: RewardsState;
  onRedeemPrize: (prizeId: string) => void;
  onGoToStudio: () => void;
  onShowToast: (msg: string) => void;
  t: Translations;
  lang: AppLanguage;
}

export function PrizesTab({
  rewards,
  onRedeemPrize,
  onGoToStudio,
  onShowToast,
  t,
  lang,
}: PrizesTabProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isUnlocked = rewards.points >= PRIZE_UNLOCK_POINTS;
  const remaining = Math.max(0, PRIZE_UNLOCK_POINTS - rewards.points);
  const progressPct = Math.min(
    100,
    Math.round((rewards.points / PRIZE_UNLOCK_POINTS) * 100)
  );

  const handleCopyCode = async (prizeId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(prizeId);
      onShowToast(
        lang === "ar" ? "تم نسخ كود القسيمة!" : "Coupon code copied!"
      );
      setTimeout(() => setCopiedId((prev) => (prev === prizeId ? null : prev)), 2000);
    } catch {
      onShowToast(code);
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="px-5 pb-10 pt-6"
    >
      {/* Header */}
      <motion.header variants={staggerItem}>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#119DA4]">
          {t.prizes.eyebrow}
        </p>
        <h1 className="mt-1 font-serif text-[28px] font-semibold leading-tight tracking-tight text-[#114B5F]">
          {t.prizes.title}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
          {t.prizes.subtitle}
        </p>
      </motion.header>

      {/* Hero Balance & 2,000 pts Progress Card */}
      <motion.section
        variants={staggerItem}
        className="mt-5 overflow-hidden rounded-3xl bg-[#114B5F] p-5 text-white shadow-[0_14px_38px_rgba(17,75,95,0.2)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C9FFE2]/85">
              {t.prizes.balanceLabel}
            </p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-serif text-4xl font-semibold leading-none text-white">
                <AnimatedCounter value={rewards.points} />
              </span>
              <span className="text-xs font-bold text-[#C9FFE2]">pts</span>
            </div>
            <span className="mt-2 inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold text-[#C9FFE2]">
              {isUnlocked ? <Award size={11} /> : <Lock size={11} />}
              <span>
                {isUnlocked
                  ? lang === "ar"
                    ? "مفتوحة الآن!"
                    : "Rewards Unlocked!"
                  : lang === "ar"
                    ? "الهدف ٢٬٠٠٠ نقطة"
                    : "Goal: 2,000 pts"}
              </span>
            </span>
          </div>
          <MascotAvatar
            pose={isUnlocked ? "happy" : "sprout"}
            size={84}
            float
          />
        </div>

        {/* Progress Bar toward 2,000 pts */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-white/90">
            <span>
              {rewards.points.toLocaleString()} /{" "}
              {PRIZE_UNLOCK_POINTS.toLocaleString()} pts
            </span>
            <span className="text-[#C9FFE2]">{progressPct}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-white/15 p-0.5">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.7 }}
              className="h-full rounded-full bg-gradient-to-r from-[#119DA4] via-[#49974E] to-[#C9FFE2]"
            />
          </div>
          <p className="mt-2 text-[11px] leading-snug text-[#C9FFE2]/90">
            {isUnlocked
              ? lang === "ar"
                ? "لديك رصيد كافٍ! اختر قسيمة واحدة بالأسفل واضغط استبدال."
                : "You reached 2,000 pts! Pick one voucher below and tap Redeem."
              : lang === "ar"
                ? `متبقي ${remaining.toLocaleString()} نقطة لفتح القسائم (${rewards.rewardedBuildKeys.length} أعمال موثقة حتى الآن).`
                : `${remaining.toLocaleString()} more pts to unlock rewards (${rewards.rewardedBuildKeys.length} verified builds so far).`}
          </p>
        </div>

        {!isUnlocked && (
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#C9FFE2] py-2.5 text-xs font-bold text-[#114B5F]"
          >
            <Award size={14} className="text-[#49974E]" />
            <span>
              {lang === "ar"
                ? "اصنع قطعة واربح +١٠٠ نقطة"
                : "Verify a Build (+100 pts)"}
            </span>
          </button>
        )}
      </motion.section>

      {/* Prize Catalog */}
      <motion.section variants={staggerItem} className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
            {t.prizes.catalogHeading} ({MOCK_PRIZES.length})
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#119DA4]">
            <Ticket size={12} />
            <span>
              {lang === "ar" ? "٢٬٠٠٠ نقطة للقسيمة" : "2,000 pts each"}
            </span>
          </span>
        </div>

        <div className="space-y-3.5">
          {MOCK_PRIZES.map((prize: PrizeCatalogItem) => {
            const redeemedRecord = rewards.redeemedPrizes[prize.id];
            const isRedeemed = Boolean(redeemedRecord);
            const canRedeem = isUnlocked && !isRedeemed;
            const copied = copiedId === prize.id;

            return (
              <div
                key={prize.id}
                className="overflow-hidden rounded-3xl border border-[#DCE6E4] bg-white shadow-[0_8px_30px_rgb(17,75,95,0.06)]"
              >
                {/* Styled Visual Banner */}
                <div
                  className={`flex items-center justify-between bg-gradient-to-r ${prize.accentBg} px-4 py-3.5 text-white`}
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-[#C9FFE2]">
                      <Tag size={10} />
                      <span>
                        {lang === "ar" ? prize.categoryAr : prize.category}
                      </span>
                    </span>
                    <p className="mt-1 truncate text-xs font-bold text-white/95">
                      {prize.brand}
                    </p>
                  </div>
                  <div className="shrink-0 rounded-2xl bg-white/15 px-3 py-1.5 text-end backdrop-blur-sm">
                    <p className={`text-sm font-extrabold ${prize.accentText}`}>
                      {lang === "ar" ? prize.discountBadgeAr : prize.discountBadge}
                    </p>
                  </div>
                </div>

                {/* Card Details */}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-base font-semibold leading-snug text-[#114B5F]">
                      {lang === "ar" ? prize.titleAr : prize.title}
                    </h3>
                    <span className="shrink-0 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                      {prize.pointCost.toLocaleString()} pts
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                    {lang === "ar" ? prize.descriptionAr : prize.description}
                  </p>
                  <p className="mt-1.5 text-[10px] font-medium text-[#119DA4]">
                    {lang === "ar" ? prize.validNoteAr : prize.validNote}
                  </p>

                  {/* Redeemed Coupon Box OR Redeem CTA */}
                  <div className="mt-3.5 border-t border-[#DCE6E4] pt-3">
                    {isRedeemed && redeemedRecord ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#49974E]/30 bg-[#C9FFE2]/45 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#49974E]">
                              {lang === "ar" ? "تم الاستبدال • الكود" : "Redeemed • Code"}
                            </p>
                            <p className="truncate font-mono text-sm font-bold tracking-wider text-[#114B5F]">
                              {redeemedRecord.code}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyCode(prize.id, redeemedRecord.code)
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#114B5F] px-3 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
                          >
                            {copied ? <Check size={12} /> : <Copy size={12} />}
                            <span>
                              {copied
                                ? lang === "ar"
                                  ? "تم النسخ"
                                  : "Copied"
                                : lang === "ar"
                                  ? "نسخ الكود"
                                  : "Copy Code"}
                            </span>
                          </button>
                        </div>
                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#49974E]">
                          <CheckCircle2 size={13} />
                          <span>
                            {lang === "ar" ? "تم استبدال هذه الجائزة" : "Redeemed"}
                          </span>
                        </div>
                      </div>
                    ) : canRedeem ? (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() => onRedeemPrize(prize.id)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#49974E] py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_rgba(73,151,78,0.25)]"
                      >
                        <Gift size={14} />
                        <span>
                          {lang === "ar"
                            ? `استبدال (${prize.pointCost.toLocaleString()} نقطة)`
                            : `Redeem (${prize.pointCost.toLocaleString()} pts)`}
                        </span>
                      </motion.button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] py-2.5 text-xs font-bold text-[#4A6068] opacity-80"
                      >
                        <Lock size={13} />
                        <span>
                          {lang === "ar"
                            ? "تُفتح عند ٢٬٠٠٠ نقطة"
                            : "Unlock at 2,000 pts"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* Mock Data Notice */}
      <motion.p
        variants={staggerItem}
        className="mt-5 text-center text-[10px] leading-relaxed text-[#4A6068]/80"
      >
        {lang === "ar"
          ? "قسائم تجريبية محفوظة محلياً على جهازك حالياً حتى ربط الشركاء الفعليين."
          : "Demo reward coupons saved locally on your device via rewardsService.ts."}
      </motion.p>
    </motion.div>
  );
}
