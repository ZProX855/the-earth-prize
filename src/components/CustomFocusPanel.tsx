"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Compass,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  normalizeFocusTags,
  PRESET_FOCUS_TAGS,
  sanitizeFocusTag,
} from "@/lib/customFocusTags";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL, SPRING_UI } from "@/lib/motion";

interface CustomFocusPanelProps {
  activeTags: string[];
  onChangeTags: (nextTags: string[]) => void;
  onApplyTags?: (nextTags: string[]) => void;
  onBackToAuto?: () => void;
  sizeSanityNote?: string | null;
  isLoading?: boolean;
  showApplyButton?: boolean;
  defaultExpanded?: boolean;
  layoutIdPrefix?: string;
  t: Translations;
  lang: AppLanguage;
}

export function CustomFocusPanel({
  activeTags,
  onChangeTags,
  onApplyTags,
  onBackToAuto,
  sizeSanityNote,
  isLoading = false,
  showApplyButton = false,
  defaultExpanded = false,
  layoutIdPrefix = "focus-mode",
  t,
  lang,
}: CustomFocusPanelProps) {
  const [isCustomOpen, setIsCustomOpen] = useState(
    defaultExpanded && activeTags.length > 0
  );
  const [inputText, setInputText] = useState("");
  const [showAllPresets, setShowAllPresets] = useState(false);

  const normalizedActive = useMemo(
    () => normalizeFocusTags(activeTags),
    [activeTags]
  );
  const activeKeySet = useMemo(
    () => new Set(normalizedActive.map((tag) => tag.toLowerCase())),
    [normalizedActive]
  );

  const visiblePresets = useMemo(() => {
    const query = inputText.trim().toLowerCase();
    const base = showAllPresets
      ? PRESET_FOCUS_TAGS
      : PRESET_FOCUS_TAGS.filter((p) => p.group === "featured");
    if (!query) return base;
    return PRESET_FOCUS_TAGS.filter(
      (p) =>
        p.label.toLowerCase().includes(query) ||
        p.labelAr.toLowerCase().includes(query)
    );
  }, [inputText, showAllPresets]);

  const handleTogglePreset = (label: string) => {
    const clean = sanitizeFocusTag(label);
    if (!clean) return;
    const key = clean.toLowerCase();
    const exists = activeKeySet.has(key);
    const next = exists
      ? normalizedActive.filter((tag) => tag.toLowerCase() !== key)
      : normalizeFocusTags([...normalizedActive, clean]);
    onChangeTags(next);
  };

  const handleAddCustom = () => {
    const clean = sanitizeFocusTag(inputText);
    if (!clean) return;
    const next = normalizeFocusTags([...normalizedActive, clean]);
    onChangeTags(next);
    setInputText("");
  };

  const handleRemoveTag = (label: string) => {
    const key = label.toLowerCase();
    const next = normalizedActive.filter((tag) => tag.toLowerCase() !== key);
    onChangeTags(next);
    if (next.length === 0 && onBackToAuto) {
      onBackToAuto();
    }
  };

  const handleSwitchToAuto = () => {
    setIsCustomOpen(false);
    setInputText("");
    onChangeTags([]);
    if (onBackToAuto) {
      onBackToAuto();
    }
  };

  const handleSwitchToCustom = () => {
    setIsCustomOpen(true);
  };

  const modeIsCustom = isCustomOpen || normalizedActive.length > 0;
  const showCollapsedTagBar = !isCustomOpen && normalizedActive.length > 0;

  return (
    <div className="space-y-2.5">
      {/* Compact single-row bar when tags are applied and drawer is collapsed */}
      {showCollapsedTagBar ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] px-3 py-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {normalizedActive.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full border border-[#119DA4]/40 bg-[#C9FFE2] px-2.5 py-1 text-[11px] font-bold text-[#114B5F]"
              >
                <span className="truncate">{tag}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  aria-label={`Remove ${tag}`}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#114B5F]/15 text-[#114B5F] transition-colors hover:bg-[#114B5F] hover:text-white"
                >
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsCustomOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[11px] font-bold text-[#114B5F] transition-colors hover:border-[#119DA4]/50"
            >
              <Pencil size={11} className="text-[#119DA4]" />
              <span>{lang === "ar" ? "تعديل" : "Edit"}</span>
            </button>
            <button
              type="button"
              onClick={handleSwitchToAuto}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold text-[#4A6068] hover:text-[#114B5F]"
            >
              <RotateCcw size={11} />
              <span>{lang === "ar" ? "مسح" : "Clear"}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Auto vs Customize Toggle */
        <div className="grid grid-cols-2 gap-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-1">
          <button
            type="button"
            onClick={handleSwitchToAuto}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              !modeIsCustom ? "text-[#114B5F]" : "text-[#4A6068]"
            }`}
          >
            {!modeIsCustom && (
              <motion.span
                layoutId={`${layoutIdPrefix}-toggle-pill`}
                transition={SPRING_UI}
                className="absolute inset-0 rounded-full bg-white shadow-[0_3px_10px_rgba(17,75,95,0.08)]"
              />
            )}
            <Compass size={13} className="relative z-10 shrink-0 text-[#49974E]" />
            <span className="relative z-10 whitespace-nowrap">
              {t.studio.focus.autoIdeas}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSwitchToCustom}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              modeIsCustom ? "text-[#114B5F]" : "text-[#4A6068]"
            }`}
          >
            {modeIsCustom && (
              <motion.span
                layoutId={`${layoutIdPrefix}-toggle-pill`}
                transition={SPRING_UI}
                className="absolute inset-0 rounded-full bg-[#C9FFE2] shadow-[0_3px_10px_rgba(17,75,95,0.08)]"
              />
            )}
            <SlidersHorizontal
              size={13}
              className="relative z-10 shrink-0 text-[#119DA4]"
            />
            <span className="relative z-10 whitespace-nowrap">
              {t.studio.focus.customFocus}
            </span>
          </button>
        </div>
      )}

      {/* Compact size sanity note even when collapsed */}
      {showCollapsedTagBar && sizeSanityNote && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900">
          <AlertCircle size={13} className="mt-0.5 shrink-0 text-amber-700" />
          <span>{sizeSanityNote}</span>
        </div>
      )}

      {/* Inline Custom Tag Steering Drawer */}
      <AnimatePresence initial={false}>
        {isCustomOpen && (
          <motion.div
            key="custom-focus-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
            className="overflow-hidden"
          >
            <div className="space-y-3 rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] p-3.5">
              {/* Custom Input Box */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustom();
                    }
                  }}
                  placeholder={t.studio.focus.inputPlaceholder}
                  className="min-w-0 flex-1 rounded-full border border-[#DCE6E4] bg-white px-3.5 py-2 text-xs font-medium text-[#114B5F] placeholder:text-[#4A6068]/65 focus:border-[#119DA4] focus:outline-none"
                />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={handleAddCustom}
                  disabled={!sanitizeFocusTag(inputText)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#114B5F] px-3.5 py-2 text-[11px] font-bold text-[#C9FFE2] disabled:opacity-40"
                >
                  <Plus size={13} className="shrink-0" />
                  <span className="whitespace-nowrap">{t.studio.focus.addBtn}</span>
                </motion.button>
              </div>

              {/* Selected Removable Tag Chips + Clear All */}
              {normalizedActive.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4A6068]">
                      {t.studio.focus.selectedLabel}
                    </span>
                    <button
                      type="button"
                      onClick={handleSwitchToAuto}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#119DA4] hover:underline"
                    >
                      <RotateCcw size={10} />
                      <span>{t.studio.focus.clearBackToAuto}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {normalizedActive.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#119DA4]/40 bg-[#C9FFE2] px-2.5 py-1 text-[11px] font-bold text-[#114B5F]"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          aria-label={`Remove ${tag}`}
                          className="flex h-4 w-4 items-center justify-center rounded-full bg-[#114B5F]/15 text-[#114B5F] transition-colors hover:bg-[#114B5F] hover:text-white"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Size Sanity Note (e.g. Laptop Stand on a small shallow food tray) */}
              {sizeSanityNote && normalizedActive.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900">
                  <AlertCircle size={13} className="mt-0.5 shrink-0 text-amber-700" />
                  <span>{sizeSanityNote}</span>
                </div>
              )}

              {/* Preset Plain-English Tag Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4A6068]">
                    {t.studio.focus.presetLabel}
                  </span>
                  {!inputText.trim() && (
                    <button
                      type="button"
                      onClick={() => setShowAllPresets((v) => !v)}
                      className="text-[10px] font-bold text-[#119DA4]"
                    >
                      {showAllPresets
                        ? t.studio.focus.showLess
                        : t.studio.focus.showAll}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {visiblePresets.map((preset) => {
                    const active = activeKeySet.has(preset.label.toLowerCase());
                    return (
                      <motion.button
                        key={preset.label}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleTogglePreset(preset.label)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? "border-[#119DA4] bg-[#C9FFE2] text-[#114B5F]"
                            : "border-[#DCE6E4] bg-white text-[#4A6068] hover:border-[#119DA4]/50 hover:text-[#114B5F]"
                        }`}
                      >
                        {lang === "ar" ? preset.labelAr : preset.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Explicit Generate CTA inside Concept Deck */}
              {showApplyButton && onApplyTags && (
                <div className="flex items-center gap-2 pt-1">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    disabled={isLoading || normalizedActive.length === 0}
                    onClick={() => {
                      setIsCustomOpen(false);
                      setInputText("");
                      onApplyTags(normalizedActive);
                    }}
                    className="inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#49974E] px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_rgba(73,151,78,0.22)] disabled:opacity-45"
                  >
                    <span className="truncate whitespace-nowrap">
                      {normalizedActive.length > 0
                        ? lang === "ar"
                          ? `اعرض ٣ أفكار لـ ${normalizedActive[0]}`
                          : `Show 3 Ideas for ${normalizedActive[0]}`
                        : t.studio.focus.pickTagPrompt}
                    </span>
                  </motion.button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
