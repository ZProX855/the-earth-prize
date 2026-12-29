"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BottomNav } from "@/components/BottomNav";
import { BrandsTab } from "@/components/BrandsTab";
import { ImpactTab } from "@/components/ImpactTab";
import { MarketTab } from "@/components/MarketTab";
import { OnboardingScreen } from "@/components/OnboardingScreen";
import { ServiceWorkerUpdater } from "@/components/ServiceWorkerUpdater";
import { StudioTab } from "@/components/StudioTab";
import { Toast } from "@/components/Toast";
import {
  INITIAL_ACTIVITY_BLUEPRINTS,
  INITIAL_IMPACT_ACTIVITIES,
  INITIAL_MARKET_ITEMS,
} from "@/data/mockData";
import { type AppLanguage, DICTIONARY } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import {
  fetchSavedBlueprintsFromDb,
  fetchUserProfile,
  getSupabaseClient,
  saveBlueprintToDb,
  signInWithGoogle,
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

export default function HomePage() {
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("studio");
  const [lang, setLang] = useState<AppLanguage>("en");

  // Auth & Profile state
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("Eyad Hassan");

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

  // Supabase Auth & Cloud Sync (runs only when Supabase keys are configured)
  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) return;

    const loadUserData = async (
      uid: string,
      email: string | null,
      fallbackName?: string,
      avatarUrl?: string | null
    ) => {
      setUserId(uid);
      setUserEmail(email);

      const profile = await fetchUserProfile(uid);
      if (profile) {
        setDisplayName(profile.display_name);
        if (profile.language === "ar" || profile.language === "en") {
          setLang(profile.language);
        }
      } else if (fallbackName) {
        setDisplayName(fallbackName);
        await upsertUserProfile(uid, fallbackName, "en", avatarUrl ?? null);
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
        const metaName = (user.user_metadata?.full_name as string | undefined) || "Circular Maker";
        const avatarUrl = (user.user_metadata?.avatar_url as string | undefined) || null;
        loadUserData(user.id, user.email ?? null, metaName, avatarUrl);
      }
    });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (user) {
        const metaName = (user.user_metadata?.full_name as string | undefined) || "Circular Maker";
        const avatarUrl = (user.user_metadata?.avatar_url as string | undefined) || null;
        loadUserData(user.id, user.email ?? null, metaName, avatarUrl);
      } else {
        setUserId(null);
        setUserEmail(null);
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

  const handleGoogleSignIn = useCallback(async () => {
    const res = await signInWithGoogle();
    if (res.error) {
      showToast(res.error);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setUserId(null);
    setUserEmail(null);
    showToast(lang === "ar" ? "تم تسجيل الخروج" : "Signed out");
  }, [lang, showToast]);

  const handleSaveBlueprint = useCallback(
    (plan: BlueprintPlan) => {
      setSavedBlueprints((prev) => {
        if (prev.some((b) => b.id === plan.id)) return prev;
        return [plan, ...prev];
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
        void saveBlueprintToDb(userId, plan);
      }
    },
    [userId, lang]
  );

  const handleSubmitFeedback = useCallback(
    (projectTitle: string, rating: number, note: string) => {
      void submitBlueprintFeedbackToDb({
        userId,
        projectTitle,
        rating,
        note,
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

  const bookmarkedItems = useMemo(
    () => marketItems.filter((m) => bookmarkedIds.includes(m.id)),
    [marketItems, bookmarkedIds]
  );

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="flex min-h-[100dvh] w-full items-center justify-center sm:px-4 sm:py-5"
    >
      <Toast message={toastMessage} />
      <ServiceWorkerUpdater lang={lang} />

      {/* Centered sleek mobile shell on desktop, full-bleed on mobile */}
      <div className="relative flex min-h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#F4F8F7] sm:min-h-[820px] sm:max-h-[890px] sm:rounded-[40px] sm:border sm:border-[#DCE6E4] sm:shadow-[0_24px_80px_rgba(17,75,95,0.14)]">
        <AnimatePresence mode="wait">
          {showOnboarding ? (
            <OnboardingScreen
              key="onboarding"
              onEnter={() => setShowOnboarding(false)}
              t={t}
              lang={lang}
            />
          ) : (
            <motion.div
              key="app-shell"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
              className="relative flex flex-1 flex-col overflow-hidden"
            >
              {/* Ambient breathing aurora */}
              <motion.div
                animate={{ opacity: [0.08, 0.14, 0.08] }}
                transition={{
                  duration: 9,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="pointer-events-none absolute -end-16 -top-16 h-64 w-64 rounded-full bg-[#C9FFE2] blur-3xl"
              />
              <motion.div
                animate={{ opacity: [0.06, 0.11, 0.06] }}
                transition={{
                  duration: 11,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: 1.5,
                }}
                className="pointer-events-none absolute -start-20 top-1/3 h-64 w-64 rounded-full bg-[#119DA4] blur-3xl"
              />

              {/* Scrollable Viewport */}
              <main className="no-scrollbar relative z-10 flex-1 overflow-y-auto">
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
                        savedBlueprints={savedBlueprints}
                        onSaveBlueprint={handleSaveBlueprint}
                        onSubmitFeedback={handleSubmitFeedback}
                        onShowToast={showToast}
                        onOpenImpact={() => setActiveTab("impact")}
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

                  {activeTab === "impact" && (
                    <motion.div
                      key="tab-impact"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                    >
                      <ImpactTab
                        userId={userId}
                        userEmail={userEmail}
                        displayName={displayName}
                        onUpdateDisplayName={handleUpdateDisplayName}
                        onGoogleSignIn={handleGoogleSignIn}
                        onSignOut={handleSignOut}
                        lang={lang}
                        onChangeLang={handleChangeLang}
                        blueprints={savedBlueprints}
                        bookmarkedItems={bookmarkedItems}
                        allMarketItems={marketItems}
                        activities={activities}
                        onSubmitFeedback={handleSubmitFeedback}
                        onReplayOnboarding={() => setShowOnboarding(true)}
                        onShowToast={showToast}
                        t={t}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </main>

              <BottomNav
                activeTab={activeTab}
                onChangeTab={setActiveTab}
                t={t}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
