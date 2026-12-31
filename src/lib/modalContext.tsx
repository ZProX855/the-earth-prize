"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";

interface OverlayContextValue {
  hasOpenOverlay: boolean;
  registerOverlay: () => () => void;
}

const OverlayContext = createContext<OverlayContextValue>({
  hasOpenOverlay: false,
  registerOverlay: () => () => {},
});

export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const [openCount, setOpenCount] = useState(0);

  const registerOverlay = useCallback(() => {
    setOpenCount((c) => c + 1);
    return () => {
      setOpenCount((c) => Math.max(0, c - 1));
    };
  }, []);

  // Lock background body scroll while any modal/sheet/overlay is active
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (openCount > 0) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return undefined;
  }, [openCount]);

  const value = useMemo(
    () => ({ hasOpenOverlay: openCount > 0, registerOverlay }),
    [openCount, registerOverlay]
  );

  return (
    <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>
  );
}

export function useOverlayVisibility() {
  return useContext(OverlayContext).hasOpenOverlay;
}

/**
 * Registers a modal, bottom sheet, or overlay while `isOpen` is true so
 * the global BottomNav slides out of the way and body scroll is locked.
 */
export function useRegisterOverlay(isOpen: boolean) {
  const { registerOverlay } = useContext(OverlayContext);
  useEffect(() => {
    if (!isOpen) return;
    return registerOverlay();
  }, [isOpen, registerOverlay]);
}

/**
 * Renders overlay content directly under document.body to escape any parent
 * z-index / transform stacking context cleanly.
 */
export function OverlayPortal({ children }: { children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
