"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, PlusSquare, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { MascotAvatar } from "@/components/MascotAvatar";
import { BRAND_NAME, BRAND_NAME_AR } from "@/lib/brandConfig";
import type { AppLanguage } from "@/lib/i18n";
import { OverlayPortal, useRegisterOverlay } from "@/lib/modalContext";
import { SPRING_SHEET } from "@/lib/motion";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone = window.matchMedia?.(
    "(display-mode: standalone)"
  ).matches;
  const iosStandalone =
    (window.navigator as NavigatorWithStandalone).standalone === true;
  return Boolean(mediaStandalone || iosStandalone);
}

function detectIsIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  return /iphone|ipad|ipod/i.test(ua);
}

interface InstallPwaButtonProps {
  lang: AppLanguage;
  onShowToast?: (msg: string) => void;
  className?: string;
  iconOnly?: boolean;
  installedFallback?: React.ReactNode;
}

export function InstallPwaButton({
  lang,
  onShowToast,
  className = "",
  iconOnly = false,
  installedFallback = null,
}: InstallPwaButtonProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(true); // Start hidden to prevent flash inside standalone PWA
  const [isIos, setIsIos] = useState(false);
  const [showGuideSheet, setShowGuideSheet] = useState(false);

  useRegisterOverlay(showGuideSheet);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone = isRunningStandalone();
    const rafId = window.requestAnimationFrame(() => {
      setIsInstalled(standalone);
      setIsIos(detectIsIos());
    });

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstalled(false);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setShowGuideSheet(false);
      onShowToast?.(
        lang === "ar"
          ? `تم تثبيت ${BRAND_NAME_AR} بنجاح!`
          : `${BRAND_NAME} installed!`
      );
    };

    const mediaQuery = window.matchMedia?.("(display-mode: standalone)");
    const handleDisplayChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) setIsInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    mediaQuery?.addEventListener?.("change", handleDisplayChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery?.removeEventListener?.("change", handleDisplayChange);
    };
  }, [lang, onShowToast]);

  // Inside the installed PWA: swap seamlessly to the clean installedFallback (Bookmark icon) or hide
  if (isInstalled) return <>{installedFallback}</>;

  const brandName = lang === "ar" ? BRAND_NAME_AR : BRAND_NAME;

  const handleClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === "accepted") {
          setDeferredPrompt(null);
          setIsInstalled(true);
        }
      } catch {
        setShowGuideSheet(true);
      }
      return;
    }

    // iOS Safari (or browsers without beforeinstallprompt fired yet): open quick guide sheet
    setShowGuideSheet(true);
  };

  return (
    <>
      {iconOnly ? (
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => void handleClick()}
          aria-label={lang === "ar" ? `تثبيت تطبيق ${brandName}` : `Download ${brandName}`}
          title={lang === "ar" ? `تثبيت ${brandName}` : `Download ${brandName}`}
          className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DCE6E4] bg-white text-[#114B5F] shadow-[0_6px_20px_rgba(17,75,95,0.06)] transition-colors hover:border-[#119DA4]/50 hover:bg-[#C9FFE2]/40 ${className}`}
        >
          <Download size={17} strokeWidth={1.85} />
        </motion.button>
      ) : (
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => void handleClick()}
          aria-label={lang === "ar" ? `تثبيت تطبيق ${brandName}` : `Download ${brandName}`}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#119DA4]/40 bg-[#C9FFE2]/85 px-3 py-1.5 text-[11px] font-bold text-[#114B5F] shadow-[0_6px_18px_rgba(17,75,95,0.08)] transition-colors hover:bg-[#C9FFE2] ${className}`}
        >
          <Download size={13} strokeWidth={2.2} className="shrink-0 text-[#49974E]" />
          <span className="whitespace-nowrap">
            {lang === "ar" ? "تحميل" : "Download"}
          </span>
        </motion.button>
      )}

      <OverlayPortal>
        <AnimatePresence>
          {showGuideSheet && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowGuideSheet(false)}
              className="fixed inset-0 z-[115] flex items-end justify-center bg-[#114B5F]/45 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:items-center sm:pb-0"
            >
              <motion.div
                initial={{ y: 36, opacity: 0, scale: 0.98 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 36, opacity: 0, scale: 0.98 }}
                transition={SPRING_SHEET}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[390px] rounded-[28px] border border-[#DCE6E4] bg-white p-5 shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <MascotAvatar pose="happy" size={58} float={false} />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#119DA4]">
                        {lang === "ar" ? "تثبيت سريع" : "Install App"}
                      </p>
                      <h3 className="font-serif text-lg font-semibold leading-snug text-[#114B5F]">
                        {lang === "ar"
                          ? `أضف ${brandName} لهاتفك`
                          : `Get ${brandName} on your phone`}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGuideSheet(false)}
                    aria-label="Close install guide"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center gap-3 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#119DA4] shadow-sm">
                      <Share size={17} />
                    </div>
                    <p className="text-xs font-medium leading-snug text-[#114B5F]">
                      {isIos
                        ? lang === "ar"
                          ? <>١. اضغط على زر <strong>المشاركة (Share)</strong> أسفل Safari.</>
                          : <>1. Tap <strong>Share</strong> at the bottom of Safari.</>
                        : lang === "ar"
                          ? <>١. افتح قائمة المتصفح (النقاط الثلاث).</>
                          : <>1. Open your browser menu (top or bottom corner).</>}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#49974E] shadow-sm">
                      <PlusSquare size={17} />
                    </div>
                    <p className="text-xs font-medium leading-snug text-[#114B5F]">
                      {lang === "ar"
                        ? <>٢. اختر <strong>إضافة إلى الشاشة الرئيسية</strong>.</>
                        : <>2. Tap <strong>Add to Home Screen</strong>.</>}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuideSheet(false)}
                  className="mt-4 w-full rounded-full bg-[#114B5F] py-3 text-xs font-bold text-[#C9FFE2]"
                >
                  {lang === "ar" ? "فهمت!" : "Got it!"}
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </OverlayPortal>
    </>
  );
}
