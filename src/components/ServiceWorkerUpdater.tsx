"use client";

import { AnimatePresence, motion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { AppLanguage } from "@/lib/i18n";
import { SPRING_UI } from "@/lib/motion";

export function ServiceWorkerUpdater({ lang }: { lang: AppLanguage }) {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(
    null
  );

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    ) {
      return;
    }

    let refreshing = false;

    const handleControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );

    let registrationRef: ServiceWorkerRegistration | null = null;

    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => {
        registrationRef = reg;

        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
        }

        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;

          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setWaitingWorker(newWorker);
            }
          });
        });
      })
      .catch(() => {});

    const handleFocus = () => {
      registrationRef?.update().catch(() => {});
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        registrationRef?.update().catch(() => {});
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const handleApplyUpdate = () => {
    if (!waitingWorker) {
      window.location.reload();
      return;
    }
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  return (
    <AnimatePresence>
      {waitingWorker && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={SPRING_UI}
          onClick={handleApplyUpdate}
          className="fixed bottom-20 left-1/2 z-50 flex w-[min(360px,calc(100%-2rem))] -translate-x-1/2 items-center justify-center gap-2 rounded-full bg-[#114B5F] px-4 py-2.5 text-xs font-bold text-[#C9FFE2] shadow-[0_12px_32px_rgba(17,75,95,0.28)]"
        >
          <RefreshCw size={14} className="shrink-0" />
          <span>
            {lang === "ar"
              ? "تحديث جديد متاح — اضغط للتحديث"
              : "New update available — Tap to refresh"}
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
