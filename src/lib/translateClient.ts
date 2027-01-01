"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppLanguage } from "@/lib/i18n";

const TR_CACHE_STORAGE_KEY = "scrapie_tr_cache_v1";
const MAX_CACHE_ENTRIES = 450;

const PURE_TECHNICAL_TOKENS = new Set([
  "egp",
  "usd",
  "co2",
  "co₂",
  "pet",
  "hdpe",
  "led",
  "fsc",
  "usb",
  "usb-c",
  "sd",
  "diy",
  "ai",
  "mena",
  "cm",
  "mm",
  "kg",
  "km",
  "min",
]);

function hashText(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function cacheKey(lang: AppLanguage, text: string): string {
  return `${lang}:${hashText(text.trim())}`;
}

export function needsTranslation(text: string, targetLang: AppLanguage): boolean {
  const clean = text.trim();
  if (clean.length < 2) return false;
  if (/^[\d\s.,+\-×x/:•()%°'"—–]+$/.test(clean)) return false;

  const lower = clean.toLowerCase();
  if (PURE_TECHNICAL_TOKENS.has(lower)) return false;

  if (targetLang === "ar") {
    // Strip known technical acronyms & units before checking for untranslated English words
    const stripped = clean
      .replace(/\b(EGP|CO₂|CO2|PET|HDPE|LED|FSC|USB-C|USB|SD|DIY|AI|EVA|cm|mm|kg|km|g|min)\b/gi, "")
      .trim();
    return /[A-Za-z]{2,}/.test(stripped);
  }

  // Target is English: translate whenever Arabic script is present
  return /[\u0600-\u06FF]/.test(clean);
}

let memoryCache: Map<string, string> | null = null;
const listeners = new Set<() => void>();
const pendingQueues: Record<AppLanguage, Map<string, string>> = {
  en: new Map(),
  ar: new Map(),
};
const inflightKeys = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function ensureCacheLoaded(): Map<string, string> {
  if (memoryCache) return memoryCache;
  memoryCache = new Map<string, string>();
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(TR_CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && v.trim()) {
            memoryCache.set(k, v);
          }
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }
  return memoryCache;
}

function persistCache() {
  if (typeof window === "undefined" || !memoryCache) return;
  try {
    const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHE_ENTRIES);
    const obj: Record<string, string> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(TR_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota issues
  }
}

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

async function flushLangQueue(lang: AppLanguage) {
  const queue = pendingQueues[lang];
  if (queue.size === 0) return;

  const batchEntries = Array.from(queue.entries()).slice(0, 35);
  for (const [key] of batchEntries) {
    queue.delete(key);
    inflightKeys.add(key);
  }

  const texts = batchEntries.map(([, original]) => original);

  try {
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetLang: lang, texts }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      translations?: string[];
      fallback?: boolean;
    };

    const cache = ensureCacheLoaded();
    let changed = false;
    if (res.ok && !data.fallback && Array.isArray(data.translations)) {
      batchEntries.forEach(([key, original], idx) => {
        const tr = data.translations?.[idx];
        if (typeof tr === "string" && tr.trim() && tr.trim() !== original.trim()) {
          cache.set(key, tr.trim());
          changed = true;
        }
      });
      if (changed) {
        persistCache();
        notifyListeners();
      }
    }
  } catch {
    // Fail softly — keep original text visible
  } finally {
    for (const [key] of batchEntries) {
      inflightKeys.delete(key);
    }
    if (queue.size > 0) {
      scheduleFlush();
    }
  }
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushLangQueue("ar");
    void flushLangQueue("en");
  }, 60);
}

export function getCachedTranslation(
  text: string | undefined,
  targetLang: AppLanguage
): string {
  if (!text) return "";
  const clean = text.trim();
  if (!clean) return "";
  if (!needsTranslation(clean, targetLang)) return text;
  const cache = ensureCacheLoaded();
  return cache.get(cacheKey(targetLang, clean)) || text;
}

export function queueTranslation(text: string | undefined, targetLang: AppLanguage) {
  if (typeof window === "undefined" || !text) return;
  const clean = text.trim();
  if (!needsTranslation(clean, targetLang)) return;

  const key = cacheKey(targetLang, clean);
  const cache = ensureCacheLoaded();
  if (cache.has(key) || inflightKeys.has(key) || pendingQueues[targetLang].has(key)) {
    return;
  }
  pendingQueues[targetLang].set(key, clean);
  scheduleFlush();
}

/**
 * React hook that instantly displays original text and smoothly swaps in
 * cached / AI-translated strings for the active language (EN ↔ AR).
 */
export function useAutoTranslateList(
  texts: Array<string | undefined | null>,
  lang: AppLanguage
) {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const signature = useMemo(
    () =>
      texts
        .filter((t): t is string => Boolean(t && t.trim()))
        .map((t) => hashText(t.trim()))
        .join("|"),
    [texts]
  );

  useEffect(() => {
    for (const item of texts) {
      if (item) queueTranslation(item, lang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, lang]);

  const tr = useCallback(
    (raw?: string | null): string => {
      if (!raw) return "";
      void version; // Subscribe to cache updates cleanly
      return getCachedTranslation(raw, lang);
    },
    [lang, version]
  );

  return { tr };
}
