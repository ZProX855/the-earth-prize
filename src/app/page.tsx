"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthGateScreen } from "@/components/AuthGateScreen";
import { BottomNav } from "@/components/BottomNav";
import { BrandsTab } from "@/components/BrandsTab";
import { MarketTab } from "@/components/MarketTab";
import { OnboardingScreen } from "@/components/OnboardingScreen";
import { PrizesTab } from "@/components/PrizesTab";
import { ProfileTab } from "@/components/ProfileTab";
import { ScrapieLaunchSplash } from "@/components/ScrapieLaunchSplash";
import { ServiceWorkerUpdater } from "@/components/ServiceWorkerUpdater";
import { StudioTab } from "@/components/StudioTab";
import { Toast } from "@/components/Toast";
import {
  INITIAL_ACTIVITY_BLUEPRINTS,
  INITIAL_IMPACT_ACTIVITIES,
  INITIAL_MARKET_ITEMS,
} from "@/data/mockData";
import { type AppLanguage, DICTIONARY } from "@/lib/i18n";
import { OverlayProvider } from "@/lib/modalContext";
import { EASE_EDITORIAL } from "@/lib/motion";
import { recordGoldenBuild } from "@/lib/qa/learningLoop";
import {
  awardBuildCompletionPoints,
  getBuildRewardKey,
  loadRewardsState,
  redeemPrize,
  type RewardsState,
} from "@/lib/rewards/rewardsService";
import {
  loadSavedBlueprints,
  saveBlueprintLocally,
} from "@/lib/savedLibrary";
import {
  fetchSavedBlueprintsFromDb,
  fetchUserProfile,
  getSupabaseClient,
  saveBlueprintToDb,
  signOutUser,
  submitBlueprintFeedbackToDb,
  upsertUserProfile,
} from "@/lib/supabase";
import type {
  BlueprintPlan,
  ImpactActivity,
  MarketItem,
  TabKey,
} from "@/types/studio";

const HAS_ENTERED_KEY = "scrapie_has_entered_v1";
const THEME_STORAGE_KEY = "scrapie_theme_v1";

export default function HomePage() {
  const [entryStep, setEntryStep] = useState<"welcome" | "auth" | "app">(
    "welcome"
  );
  const [activeTab, setActiveTab] = useState<TabKey>("studio");
  const [theme, setTheme] = useState<"light" | "dark">("light");

  const markUserEntered = useCallback(() => {
    setEntryStep("app");
    try {
      window.localStorage.setItem(HAS_ENTERED_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [lang, setLang] = useState<AppLanguage>("en");

  // Auth & Profile state
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("Circular Maker");

  const [savedBlueprints, setSavedBlueprints] = useState<BlueprintPlan[]>(
    INITIAL_ACTIVITY_BLUEPRINTS
  );
  const [marketItems, setMarketItems] = useState<MarketItem[]>(
    INITIAL_MARKET_ITEMS
  );
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(["mkt-1"]);
  const [activities, setActivities] = useState<ImpactActivity[]>(
    INITIAL_IMPACT_ACTIVITIES
  );
  const [rewards, setRewards] = useState<RewardsState>({
    points: 0,
    rewardedBuildKeys: [],
    redeemedPrizes: {},
    history: [],
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const t = DICTIONARY[lang];

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  // Sync HTML dir & lang dynamically for full RTL support
  useEffect(() => {
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
  }, [lang]);

  // Hydrate full persistent `Saved` library, Rewards state, AND auto-enter homepage
  // underneath the Scrapie Launch Splash for installed PWAs or returning visitors.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const localSaved = loadSavedBlueprints();
      if (localSaved.length > 0) {
        setSavedBlueprints((prev) => {
          const localIds = new Set(localSaved.map((b) => b.id));
          return [...localSaved, ...prev.filter((b) => !localIds.has(b.id))];
        });
      }
      setRewards(loadRewardsState());

      try {
        const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (storedTheme === "dark") {
          setTheme("dark");
          document.documentElement.classList.add("dark");
        } else {
          setTheme("light");
          document.documentElement.classList.remove("dark");
        }
      } catch {
        // Ignore storage errors
      }

      const isStandalone =
        window.matchMedia?.("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone ===
          true;
      let hasEntered = false;
      try {
        hasEntered = window.localStorage.getItem(HAS_ENTERED_KEY) === "1";
      } catch {
        hasEntered = false;
      }
      if (isStandalone || hasEntered) {
        setEntryStep("app");
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Supabase Auth & Cloud Sync (runs only when Supabase keys are configured)
  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) return;

    const loadUserData = async (
      uid: string,
      email: string | null,
      fallbackName?: string,
      nextAvatarUrl?: string | null
    ) => {
      setUserId(uid);
      setUserEmail(email);
      if (nextAvatarUrl) setAvatarUrl(nextAvatarUrl);
      setEntryStep("app");

      const profile = await fetchUserProfile(uid);
      if (profile) {
        setDisplayName(profile.display_name);
        if (profile.avatar_url) setAvatarUrl(profile.avatar_url);
        if (profile.language === "ar" || profile.language === "en") {
          setLang(profile.language);
        }
      } else if (fallbackName) {
        setDisplayName(fallbackName);
        await upsertUserProfile(uid, fallbackName, "en", nextAvatarUrl ?? null);
      }

      const cloudBlueprints = await fetchSavedBlueprintsFromDb(uid);
      if (cloudBlueprints.length > 0) {
        setSavedBlueprints((prev) => {
          const existingIds = new Set(cloudBlueprints.map((b) => b.id));
          return [...cloudBlueprints, ...prev.filter((b) => !existingIds.has(b.id))];
        });
      }
    };

    sb.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (user) {
        const metaName =
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split("@")[0] ||
          "Circular Maker";
        const avatar =
          (user.user_metadata?.avatar_url as string | undefined) || null;
        loadUserData(user.id, user.email ?? null, metaName, avatar);
      }
    });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (user) {
        const metaName =
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split("@")[0] ||
          "Circular Maker";
        const avatar =
          (user.user_metadata?.avatar_url as string | undefined) || null;
        loadUserData(user.id, user.email ?? null, metaName, avatar);
      } else {
        setUserId(null);
        setUserEmail(null);
        setAvatarUrl(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleChangeLang = useCallback(
    async (nextLang: AppLanguage) => {
      setLang(nextLang);
      if (userId) {
        await upsertUserProfile(userId, displayName, nextLang);
      }
      showToast(nextLang === "ar" ? "تم التحويل إلى العربية" : "Switched to English");
    },
    [userId, displayName, showToast]
  );

  const handleChangeTheme = useCallback(
    (nextTheme: "light" | "dark") => {
      setTheme(nextTheme);
      document.documentElement.classList.toggle("dark", nextTheme === "dark");
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch {
        // Ignore storage errors
      }
      showToast(
        nextTheme === "dark"
          ? lang === "ar"
            ? "تم تفعيل الوضع الداكن"
            : "Dark mode enabled"
          : lang === "ar"
            ? "تم تفعيل الوضع الفاتح"
            : "Light mode enabled"
      );
    },
    [lang, showToast]
  );

  const handleUpdateDisplayName = useCallback(
    async (name: string) => {
      setDisplayName(name);
      if (userId) {
        await upsertUserProfile(userId, name, lang);
      }
      showToast(lang === "ar" ? "تم تحديث الاسم" : "Profile name updated");
    },
    [userId, lang, showToast]
  );

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setUserId(null);
    setUserEmail(null);
    setAvatarUrl(null);
    setDisplayName("Circular Maker");
    setEntryStep("auth");
    showToast(lang === "ar" ? "تم تسجيل الخروج" : "Signed out");
  }, [lang, showToast]);

  const handleSaveBlueprint = useCallback(
    (plan: BlueprintPlan) => {
      const { savedList } = saveBlueprintLocally(plan);
      setSavedBlueprints((prev) => {
        const savedIds = new Set(savedList.map((b) => b.id));
        const seedItems = prev.filter((b) => !savedIds.has(b.id));
        return [...savedList, ...seedItems];
      });
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          kind: "blueprint",
          title: plan.project_title,
          subtitle: `${plan.impact_metrics.waste_diverted_g}g • ${plan.sourceMaterial}`,
          timeAgo: lang === "ar" ? "الآن" : "Just now",
          metricBadge: `+${(plan.impact_metrics.co2_prevented_g / 1000).toFixed(2)} kg CO₂`,
          blueprintId: plan.id,
        },
        ...prev,
      ]);

      if (userId) {
        void saveBlueprintToDb(userId, plan).then((savedUuid) => {
          if (plan.isLiveAi) {
            void submitBlueprintFeedbackToDb({
              blueprintId: savedUuid,
              userId,
              projectTitle: plan.project_title,
              rating: 5,
              tags: ["Built Verified"],
              note: "Verified build completion",
            });
          }
        });
      } else if (plan.isLiveAi) {
        void submitBlueprintFeedbackToDb({
          blueprintId: null,
          userId: null,
          projectTitle: plan.project_title,
          rating: 5,
          tags: ["Built Verified"],
          note: "Verified build completion",
        });
      }
    },
    [userId, lang]
  );

  const handleSubmitFeedback = useCallback(
    (projectTitle: string, rating: number, note: string, tags?: string[]) => {
      void submitBlueprintFeedbackToDb({
        userId,
        projectTitle,
        rating,
        note,
        tags,
      });
      showToast(
        lang === "ar"
          ? "شكراً! تم حفظ التقييم لتحسين الدقة"
          : "Rating saved to improve future blueprints"
      );
    },
    [userId, lang, showToast]
  );

  const handleToggleBookmark = useCallback(
    (item: MarketItem) => {
      setBookmarkedIds((prev) => {
        const exists = prev.includes(item.id);
        if (exists) {
          showToast(
            lang === "ar" ? "تمت الإزالة من المحفوظات" : "Removed from bookmarks"
          );
          return prev.filter((id) => id !== item.id);
        }
        showToast(
          lang === "ar"
            ? "تم الحفظ في ملف الأثر"
            : "Bookmarked to your Impact profile"
        );
        setActivities((acts) => [
          {
            id: `act-bm-${Date.now()}`,
            kind: "bookmark",
            title: item.title,
            subtitle: `${item.city} • ${item.priceEgp} EGP`,
            timeAgo: lang === "ar" ? "الآن" : "Just now",
            metricBadge: lang === "ar" ? "محفوظ" : "Saved",
            marketItemId: item.id,
          },
          ...acts,
        ]);
        return [item.id, ...prev];
      });
    },
    [lang, showToast]
  );

  const handleAddMarketItem = useCallback(
    (item: MarketItem) => {
      setMarketItems((prev) => [item, ...prev]);
      setActivities((prev) => [
        {
          id: `act-mkt-${Date.now()}`,
          kind: "market",
          title: item.title,
          subtitle: `${item.priceEgp} EGP • ${item.city}`,
          timeAgo: lang === "ar" ? "الآن" : "Just now",
          metricBadge: lang === "ar" ? "متاح" : "Live",
          marketItemId: item.id,
        },
        ...prev,
      ]);
    },
    [lang]
  );

  const handleVerifyBuildSuccess = useCallback(
    (plan: BlueprintPlan) => {
      const buildKey = getBuildRewardKey(plan);
      const result = awardBuildCompletionPoints(buildKey, plan.project_title);
      setRewards(result.state);
      recordGoldenBuild({
        slug: plan.slug,
        title: plan.project_title,
        material: plan.sourceMaterial || plan.items_detected?.[0]?.material || "general",
        source: "verified_build",
      });
      if (result.awarded) {
        showToast(
          lang === "ar"
            ? "تم التوثيق! ربحت +١٠٠ نقطة مكافأة"
            : "Build verified! +100 pts added to your balance"
        );
      }
      return { points: result.state.points, awarded: result.awarded };
    },
    [lang, showToast]
  );

  const handleRedeemPrize = useCallback(
    (prizeId: string) => {
      const res = redeemPrize(prizeId);
      setRewards(res.state);
      if (res.ok && res.record) {
        showToast(
          lang === "ar"
            ? `تم استبدال الجائزة! الكود: ${res.record.code}`
            : `Prize redeemed! Code: ${res.record.code}`
        );
      } else if (res.error === "insufficient_points") {
        showToast(
          lang === "ar"
            ? "تحتاج إلى ٢٬٠٠٠ نقطة لفتح هذه الجائزة."
            : "Reach 2,000 pts to unlock this voucher."
        );
      } else if (res.error === "already_redeemed") {
        showToast(
          lang === "ar"
            ? "لقد استبدلت هذه الجائزة من قبل."
            : "This prize has already been redeemed."
        );
      }
    },
    [lang, showToast]
  );

  const bookmarkedItems = useMemo(
    () => marketItems.filter((m) => bookmarkedIds.includes(m.id)),
    [marketItems, bookmarkedIds]
  );

  return (
    <OverlayProvider>
      <ScrapieLaunchSplash lang={lang} />
      <div dir={lang === "ar" ? "rtl" : "ltr"} className="min-h-[100dvh] w-full">
      <div className="flex min-h-[100dvh] w-full items-center justify-center sm:px-4 sm:py-5">
        <Toast message={toastMessage} />
        <ServiceWorkerUpdater lang={lang} />

        {/* Centered sleek mobile shell on desktop, full-bleed on mobile (zero fixed-breaking transform/overflow wrappers) */}
        <div className="relative flex min-h-[100dvh] w-full max-w-md flex-col bg-[#F4F8F7] sm:my-5 sm:min-h-[820px] sm:rounded-[40px] sm:border sm:border-[#DCE6E4] sm:shadow-[0_24px_80px_rgba(17,75,95,0.14)]">
          <AnimatePresence mode="wait">
            {entryStep === "welcome" ? (
              <OnboardingScreen
                key="onboarding"
                onEnter={() => setEntryStep(userId ? "app" : "auth")}
                t={t}
                lang={lang}
              />
            ) : entryStep === "auth" ? (
              <AuthGateScreen
                key="auth-gate"
                onContinueGuest={markUserEntered}
                onAuthSuccess={markUserEntered}
                lang={lang}
                onChangeLang={handleChangeLang}
                t={t}
              />
            ) : (
              <motion.div
                key="app-shell"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                className="relative flex flex-1 flex-col"
              >
                {/* Clipped ambient breathing aurora background */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden sm:rounded-[40px]"
                >
                  <motion.div
                    animate={{ opacity: [0.08, 0.14, 0.08] }}
                    transition={{
                      duration: 9,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute -end-16 -top-16 h-64 w-64 rounded-full bg-[#C9FFE2] blur-3xl"
                  />
                  <motion.div
                    animate={{ opacity: [0.06, 0.11, 0.06] }}
                    transition={{
                      duration: 11,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: 1.5,
                    }}
                    className="absolute -start-20 top-1/3 h-64 w-64 rounded-full bg-[#119DA4] blur-3xl"
                  />
                </div>

                {/* Scrollable Viewport with generous pb-28 clearance above fixed BottomNav */}
                <main className="relative z-10 flex-1 pb-28">
                  <AnimatePresence mode="wait">
                    {activeTab === "studio" && (
                      <motion.div
                        key="tab-studio"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                      >
                        <StudioTab
                          displayName={displayName.split(" ")[0] || displayName}
                          avatarUrl={avatarUrl}
                          savedBlueprints={savedBlueprints}
                          rewards={rewards}
                          onVerifyBuildSuccess={handleVerifyBuildSuccess}
                          onOpenPrizes={() => setActiveTab("prizes")}
                          onSaveBlueprint={handleSaveBlueprint}
                          onSubmitFeedback={handleSubmitFeedback}
                          onShowToast={showToast}
                          onOpenProfile={() => setActiveTab("profile")}
                          t={t}
                          lang={lang}
                        />
                      </motion.div>
                    )}

                    {activeTab === "prizes" && (
                      <motion.div
                        key="tab-prizes"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                      >
                        <PrizesTab
                          rewards={rewards}
                          onRedeemPrize={handleRedeemPrize}
                          onGoToStudio={() => setActiveTab("studio")}
                          onShowToast={showToast}
                          t={t}
                          lang={lang}
                        />
                      </motion.div>
                    )}

                    {activeTab === "market" && (
                      <motion.div
                        key="tab-market"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                      >
                        <MarketTab
                          items={marketItems}
                          bookmarkedIds={bookmarkedIds}
                          displayName={displayName}
                          onToggleBookmark={handleToggleBookmark}
                          onAddItem={handleAddMarketItem}
                          onShowToast={showToast}
                          t={t}
                          lang={lang}
                        />
                      </motion.div>
                    )}

                    {activeTab === "brands" && (
                      <motion.div
                        key="tab-brands"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                      >
                        <BrandsTab onShowToast={showToast} t={t} lang={lang} />
                      </motion.div>
                    )}

                    {activeTab === "profile" && (
                      <motion.div
                        key="tab-profile"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                      >
                        <ProfileTab
                          userId={userId}
                          userEmail={userEmail}
                          avatarUrl={avatarUrl}
                          displayName={displayName}
                          onUpdateDisplayName={handleUpdateDisplayName}
                          onOpenAuthGate={() => setEntryStep("auth")}
                          onSignOut={handleSignOut}
                          lang={lang}
                          onChangeLang={handleChangeLang}
                          theme={theme}
                          onChangeTheme={handleChangeTheme}
                          blueprints={savedBlueprints}
                          bookmarkedItems={bookmarkedItems}
                          allMarketItems={marketItems}
                          activities={activities}
                          rewards={rewards}
                          onVerifyBuildSuccess={handleVerifyBuildSuccess}
                          onOpenPrizes={() => setActiveTab("prizes")}
                          onSubmitFeedback={handleSubmitFeedback}
                          onReplayOnboarding={() => setEntryStep("welcome")}
                          onShowToast={showToast}
                          t={t}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </main>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Root-level Fixed Bottom Navigation Bar (auto-hides whenever any modal/sheet is open) */}
      {entryStep === "app" && (
        <BottomNav activeTab={activeTab} onChangeTab={setActiveTab} t={t} />
      )}
    </div>
    </OverlayProvider>
  );
}
