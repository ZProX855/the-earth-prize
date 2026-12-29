"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Hammer,
  Layers,
  Leaf,
  MessageSquarePlus,
  Palette,
  Ruler,
  Scissors,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BlueprintCanvas } from "@/components/BlueprintCanvas";
import {
  hasRealisticAsset,
  hasSketchAsset,
} from "@/lib/conceptAssetManifest";
import { formatHumanLabel } from "@/lib/formatters";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL } from "@/lib/motion";
import type { BlueprintPlan, BlueprintStepCard } from "@/types/studio";

interface BlueprintCarouselProps {
  blueprint: BlueprintPlan;
  builtConfirmed: boolean;
  onBuiltThis: () => void;
  onSubmitFeedback: (rating: number, note: string, tags?: string[]) => void;
  onReset: () => void;
  t: Translations;
  lang: AppLanguage;
  isSavedView?: boolean;
}

export function BlueprintCarousel({
  blueprint,
  builtConfirmed,
  onBuiltThis,
  onSubmitFeedback,
  onReset,
  t,
  lang,
  isSavedView = false,
}: BlueprintCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);

  // Feedback & Rating Memory state
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [finishView, setFinishView] = useState<"sketch" | "realistic">("sketch");
  const [failedFinishImages, setFailedFinishImages] = useState<Set<string>>(
    () => new Set()
  );
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [refineNote, setRefineNote] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const totalSteps = blueprint.steps.length;
  const currentStep = blueprint.steps[activeIndex] ?? blueprint.steps[0];
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const activePill = pillRefs.current[activeIndex];
    if (activePill) {
      activePill.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeIndex]);

  const cardBadgeLabel = (cardType: BlueprintStepCard["card_type"]) => {
    switch (cardType) {
      case "inventory":
        return t.studio.blueprint.cardInventory;
      case "measure_mark":
        return t.studio.blueprint.cardMeasureMark;
      case "cut_prep":
        return t.studio.blueprint.cardCutPrep;
      case "punch_hole":
        return t.studio.blueprint.cardPunchHole;
      case "trim_straw":
        return t.studio.blueprint.cardTrimStraw;
      case "trim_punch":
        return t.studio.blueprint.cardTrimPunch;
      case "thread_straw":
        return t.studio.blueprint.cardThreadStraw;
      case "assembly":
        return t.studio.blueprint.cardAssembly;
      case "glue_cure":
        return t.studio.blueprint.cardGlueCure;
      case "fill_water":
        return t.studio.blueprint.cardFillWater;
      case "fill_soil":
        return t.studio.blueprint.cardFillSoil;
      case "final":
      default:
        return formatHumanLabel(cardType, lang) || t.studio.blueprint.cardFinal;
    }
  };

  const goTo = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= totalSteps) return;
    setDirection(nextIdx > activeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -50 && activeIndex < totalSteps - 1) {
      goTo(activeIndex + 1);
    } else if (info.offset.x > 50 && activeIndex > 0) {
      goTo(activeIndex - 1);
    }
  };

  const toggleFeedbackTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitFeedback(rating, refineNote, selectedTags);
    setFeedbackSent(true);
    setShowFeedbackBox(false);
    setSelectedTags([]);
    setRefineNote("");
  };

  const co2Kg = (blueprint.impact_metrics.co2_prevented_g / 1000).toFixed(2);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
      className="space-y-4"
    >
      {/* Header Summary Card */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              blueprint.safety_status.is_safe
                ? "bg-[#C9FFE2] text-[#114B5F]"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {blueprint.safety_status.is_safe ? (
              <ShieldCheck size={14} strokeWidth={2.2} className="text-[#49974E]" />
            ) : (
              <AlertTriangle size={14} strokeWidth={2.2} className="text-amber-700" />
            )}
            <span>{blueprint.safety_status.badge}</span>
          </span>

          <div className="flex items-center gap-2 text-xs font-semibold text-[#4A6068]">
            <span className="rounded-full bg-[#F4F8F7] px-2.5 py-0.5 text-[11px] font-bold text-[#119DA4]">
              {blueprint.difficulty}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={13} className="text-[#119DA4]" />
              {blueprint.estimated_time_min} min
            </span>
          </div>
        </div>

        <h2 className="mt-3 font-serif text-[22px] font-semibold leading-snug text-[#114B5F]">
          {blueprint.project_title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#4A6068]">
          {blueprint.safety_status.warning}
        </p>

        {/* Estimated Impact Pill */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#49974E]/25 bg-[#F4F8F7] px-3 py-1.5 text-xs font-bold text-[#49974E]">
            <Leaf size={13} />
            <span>
              {blueprint.impact_metrics.waste_diverted_g}g • {co2Kg}kg CO₂
            </span>
          </span>
          <span className="rounded-full bg-[#C9FFE2]/60 px-3 py-1.5 text-[11px] font-bold text-[#114B5F]">
            ~{blueprint.impact_metrics.estimated_value_saved_egp} EGP
          </span>
        </div>
      </div>

      {/* Swipeable Dynamic Micro-Step Deck */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="rounded-full bg-[#C9FFE2] px-3 py-1 text-[11px] font-bold text-[#114B5F]">
            {cardBadgeLabel(currentStep.card_type)}
          </span>

          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={activeIndex === 0}
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous step"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F] disabled:opacity-35"
            >
              <ChevronLeft size={16} />
            </motion.button>
            <span className="min-w-[64px] text-center text-xs font-bold text-[#114B5F]">
              Step {activeIndex + 1} / {totalSteps}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={activeIndex === totalSteps - 1}
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next step"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F] disabled:opacity-35"
            >
              <ChevronRight size={16} />
            </motion.button>
          </div>
        </div>

        {/* Compact Progress Bar for Any Dynamic Step Count (6..20+ steps) */}
        <div className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F4F8F7]">
          <motion.div
            animate={{
              width: `${Math.round(((activeIndex + 1) / Math.max(1, totalSteps)) * 100)}%`,
            }}
            transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
            className="h-full rounded-full bg-gradient-to-r from-[#119DA4] to-[#49974E]"
          />
        </div>

        <div className="overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={`${blueprint.id}-card-${currentStep.step_number}-${activeIndex}`}
              custom={direction}
              initial={{ opacity: 0, x: direction > 0 ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction > 0 ? -24 : 24 }}
              transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleDragEnd}
              className="cursor-grab space-y-3.5 active:cursor-grabbing"
            >
              {/* Real-Scale 1000x1000 Technical Illustration Engine */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#4A6068]">
                    Fig. {String(currentStep.step_number).padStart(2, "0")}
                  </span>
                  <span className="text-[10px] font-semibold text-[#119DA4]">
                    {cardBadgeLabel(currentStep.card_type)}
                  </span>
                </div>
                <BlueprintCanvas
                  mode={currentStep.card_type}
                  visualArchetype={
                    currentStep.visual_archetype || blueprint.visual_archetype
                  }
                  step={currentStep}
                  sceneObjects={currentStep.scene_objects}
                  itemsDetected={blueprint.items_detected}
                  title={blueprint.project_title}
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {currentStep.target_items.map((target) => (
                    <span
                      key={target}
                      className="rounded-full bg-[#114B5F] px-2.5 py-0.5 text-[10px] font-bold text-[#C9FFE2]"
                    >
                      {formatHumanLabel(target, lang)}
                    </span>
                  ))}
                </div>
                <h3 className="mt-2 font-serif text-lg font-semibold text-[#114B5F]">
                  {currentStep.title}
                </h3>
              </div>

              {currentStep.card_type === "inventory" && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-[#4A6068]">
                    {currentStep.instruction}
                  </p>

                  <div className="space-y-2 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                      {t.studio.blueprint.detectedItems} (
                      {blueprint.items_detected.length})
                    </p>
                    {blueprint.items_detected.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C9FFE2] text-[11px] font-bold text-[#114B5F]">
                            {idx + 1}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#114B5F]">
                              {(item.quantity ?? 1) > 1
                                ? `${item.quantity}× `
                                : "1× "}
                              {formatHumanLabel(item.label, lang)}
                            </p>
                            <p className="text-[10px] text-[#4A6068]">
                              {item.material} • {item.estimated_weight_g}g
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[#F4F8F7] px-2 py-1 text-[10px] font-bold text-[#119DA4]">
                          {item.dimensions_cm}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                      <Wrench size={11} className="text-[#119DA4]" />
                      {t.studio.blueprint.toolsChecklist}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {blueprint.tools_required.map((tool) => (
                        <span
                          key={tool}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#114B5F]"
                        >
                          <CheckCircle2
                            size={11}
                            className="text-[#49974E]"
                          />
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {(currentStep.card_type === "measure_mark" ||
                currentStep.card_type === "cut_prep" ||
                currentStep.card_type === "punch_hole" ||
                currentStep.card_type === "trim_straw" ||
                currentStep.card_type === "trim_punch" ||
                currentStep.card_type === "fill_water" ||
                currentStep.card_type === "fill_soil") && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#119DA4]/30 bg-[#C9FFE2]/60 px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#114B5F] text-[#C9FFE2]">
                      {currentStep.card_type === "measure_mark" ? (
                        <Ruler size={15} />
                      ) : currentStep.card_type === "fill_water" ? (
                        <Droplets size={15} />
                      ) : currentStep.card_type === "fill_soil" ? (
                        <Leaf size={15} />
                      ) : (
                        <Scissors size={15} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#119DA4]">
                        {currentStep.card_type === "measure_mark"
                          ? t.studio.blueprint.measureAction
                          : currentStep.card_type === "punch_hole"
                            ? t.studio.blueprint.punchAction
                            : currentStep.card_type === "trim_straw"
                              ? t.studio.blueprint.trimAction
                              : currentStep.card_type === "fill_water"
                                ? t.studio.blueprint.waterAction
                                : currentStep.card_type === "fill_soil"
                                  ? t.studio.blueprint.soilAction
                                  : currentStep.card_type === "trim_punch"
                                    ? t.studio.blueprint.trimAction
                                    : t.studio.blueprint.cutAction}
                      </p>
                      <p className="text-xs font-bold text-[#114B5F]">
                        {currentStep.cut_or_action_label}
                      </p>
                    </div>
                  </div>

                  {(currentStep.total_cm ||
                    currentStep.keep_cm ||
                    currentStep.discard_cm ||
                    currentStep.hole_cm ||
                    currentStep.pebbles_cm ||
                    currentStep.soil_cm) && (
                    <div className="flex flex-wrap gap-1.5">
                      {currentStep.total_cm && (
                        <span className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                          Total: {currentStep.total_cm} cm
                        </span>
                      )}
                      {currentStep.keep_cm && (
                        <span className="rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                          Keep: {currentStep.keep_cm} cm
                        </span>
                      )}
                      {currentStep.discard_cm && (
                        <span className="rounded-full border border-dashed border-[#4A6068]/40 bg-[#F4F8F7] px-2.5 py-1 text-[10px] font-semibold text-[#4A6068]">
                          Discard: {currentStep.discard_cm} cm
                        </span>
                      )}
                      {currentStep.hole_cm && (
                        <span className="rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                          Hole Ø: {currentStep.hole_cm} cm
                        </span>
                      )}
                      {currentStep.pebbles_cm && (
                        <span className="rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                          Pebbles: {currentStep.pebbles_cm} cm
                        </span>
                      )}
                      {currentStep.soil_cm && (
                        <span className="rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]">
                          Soil: {currentStep.soil_cm} cm
                        </span>
                      )}
                    </div>
                  )}

                  <p className="rounded-2xl bg-[#F4F8F7] p-3.5 text-xs leading-relaxed text-[#4A6068]">
                    {currentStep.instruction}
                  </p>
                </div>
              )}

              {(currentStep.card_type === "assembly" ||
                currentStep.card_type === "thread_straw" ||
                currentStep.card_type === "glue_cure") && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#119DA4]/30 bg-[#F4F8F7] px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#119DA4] text-white">
                      {currentStep.card_type === "glue_cure" ? (
                        <Droplets size={15} />
                      ) : (
                        <Layers size={15} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#119DA4]">
                        {currentStep.card_type === "glue_cure"
                          ? t.studio.blueprint.glueAction
                          : currentStep.card_type === "thread_straw"
                            ? blueprint.visual_archetype === "self_watering_planter"
                              ? t.studio.blueprint.threadWickAction
                              : blueprint.visual_archetype === "garden_spinner" ||
                                  blueprint.visual_archetype === "kinetic_mobile"
                                ? t.studio.blueprint.threadSpinnerAction
                                : t.studio.blueprint.threadAction
                            : t.studio.blueprint.assemblyAction}
                      </p>
                      <p className="text-xs font-bold text-[#114B5F]">
                        {currentStep.cut_or_action_label}
                      </p>
                    </div>
                  </div>

                  <p className="rounded-2xl bg-[#F4F8F7] p-3.5 text-xs leading-relaxed text-[#4A6068]">
                    {currentStep.instruction}
                  </p>
                </div>
              )}

              {(currentStep.card_type === "final" ||
                activeIndex === totalSteps - 1) && (
                <div className="space-y-3">
                  {currentStep.card_type === "final" && (
                    <p className="rounded-2xl bg-[#F4F8F7] p-3.5 text-xs leading-relaxed text-[#4A6068]">
                      {currentStep.instruction}
                    </p>
                  )}

                  <div className="flex items-center justify-between rounded-2xl bg-[#C9FFE2]/65 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Award size={16} className="text-[#49974E]" />
                      <span className="text-xs font-bold text-[#114B5F]">
                        {blueprint.impact_metrics.waste_diverted_g}g{" "}
                        {t.studio.concepts.wasteSaved}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#49974E]">
                      -{co2Kg}kg CO₂
                    </span>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={onBuiltThis}
                    className={`flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold shadow-[0_10px_24px_rgba(73,151,78,0.28)] transition-colors ${
                      builtConfirmed
                        ? "bg-[#114B5F] text-[#C9FFE2]"
                        : "bg-[#49974E] text-white"
                    }`}
                  >
                    <Hammer size={16} />
                    <span>
                      {isSavedView
                        ? t.studio.blueprint.verifiedInActivity
                        : builtConfirmed
                          ? t.studio.blueprint.builtConfirmed
                          : t.studio.blueprint.iBuiltThis}
                    </span>
                  </motion.button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Scrollable Numbered Step Pill Strip (scales effortlessly from 6 to 20+ steps) */}
        <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto border-t border-[#DCE6E4] pt-3">
          {blueprint.steps.map((s, idx) => {
            const isCurrent = idx === activeIndex;
            const isDone = idx < activeIndex;
            return (
              <button
                key={`${s.step_number}-${idx}`}
                ref={(el) => {
                  pillRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`View step ${idx + 1}`}
                className={`flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-bold transition-all ${
                  isCurrent
                    ? "bg-[#119DA4] text-white shadow-sm"
                    : isDone
                      ? "bg-[#C9FFE2] text-[#114B5F]"
                      : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068]"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Finishing & Aesthetic Highlights Section */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#114B5F]">
            <Palette size={18} strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#114B5F]">
              {t.studio.blueprint.finishingTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[#4A6068]">
              {t.studio.blueprint.finishingSubtitle}
            </p>
          </div>
        </div>

        <ul className="mt-3.5 space-y-2">
          {(blueprint.finishing_tips ?? []).map((tip, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-2xl bg-[#F4F8F7] px-3 py-2.5 text-xs leading-relaxed text-[#114B5F]"
            >
              <CheckCircle2
                size={14}
                className="mt-0.5 shrink-0 text-[#49974E]"
              />
              <span>{tip}</span>
            </li>
          ))}
        </ul>

        {/* Dual-Visual Finishing Toggle: Catalog Sketch ↔ Realistic Finish */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-1">
            <button
              type="button"
              onClick={() => setFinishView("sketch")}
              className={`flex-1 rounded-full py-1.5 text-[11px] font-bold transition-colors ${
                finishView === "sketch"
                  ? "bg-white text-[#114B5F] shadow-sm"
                  : "text-[#4A6068]"
              }`}
            >
              {lang === "ar" ? "رسم الكتالوج" : "Catalog Sketch"}
            </button>
            <button
              type="button"
              onClick={() => setFinishView("realistic")}
              className={`flex-1 rounded-full py-1.5 text-[11px] font-bold transition-colors ${
                finishView === "realistic"
                  ? "bg-[#C9FFE2] text-[#114B5F] shadow-sm"
                  : "text-[#4A6068]"
              }`}
            >
              {lang === "ar" ? "الشكل الواقعي" : "Realistic Finish"}
            </button>
          </div>

          <div className="space-y-2 rounded-2xl border border-[#DCE6E4] bg-[#FAFDFC] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#114B5F]">
                {finishView === "realistic"
                  ? lang === "ar"
                    ? "معاينة واقعية للتشطيب"
                    : "Realistic Finish Preview"
                  : t.studio.blueprint.bestFinishTitle}
              </span>
              <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                {blueprint.difficulty}
              </span>
            </div>

            {(() => {
              const bpSlug = blueprint.slug?.trim().toLowerCase() || "";
              const sketchSrc =
                blueprint.sketchImage ||
                (bpSlug ? `/images/concepts/sketch/${bpSlug}.webp` : "");
              const realisticSrc =
                blueprint.realisticImage ||
                (bpSlug ? `/images/concepts/realistic/${bpSlug}.webp` : "");

              if (
                finishView === "realistic" &&
                hasRealisticAsset(bpSlug) &&
                realisticSrc &&
                !failedFinishImages.has(realisticSrc)
              ) {
                return (
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-white">
                    <img
                      src={realisticSrc}
                      alt={`${blueprint.project_title} realistic finish`}
                      className="h-full w-full object-cover"
                      onError={() =>
                        setFailedFinishImages((prev) => {
                          const next = new Set(prev);
                          next.add(realisticSrc);
                          return next;
                        })
                      }
                    />
                  </div>
                );
              }

              if (
                finishView === "sketch" &&
                hasSketchAsset(bpSlug) &&
                sketchSrc &&
                !failedFinishImages.has(sketchSrc)
              ) {
                return (
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DCE6E4] bg-white">
                    <img
                      src={sketchSrc}
                      alt={`${blueprint.project_title} catalog sketch`}
                      className="h-full w-full object-cover"
                      onError={() =>
                        setFailedFinishImages((prev) => {
                          const next = new Set(prev);
                          next.add(sketchSrc);
                          return next;
                        })
                      }
                    />
                  </div>
                );
              }

              if (finishView === "realistic") {
                return (
                  <div
                    className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCE6E4] bg-[#F4F8F7] px-5 text-center"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, rgba(17,75,95,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,75,95,0.04) 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  >
                    <Palette size={22} className="mb-2 text-[#119DA4]" />
                    <p className="font-serif text-sm font-semibold text-[#114B5F]">
                      {blueprint.project_title}
                    </p>
                    <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-[#4A6068]">
                      {lang === "ar"
                        ? "الصورة الواقعية لهذا التصميم قيد التجهيز في مكتبة الأصول."
                        : "Studio finish photography for this concept slug is queued in the local catalog."}
                    </p>
                  </div>
                );
              }

              return (
                <BlueprintCanvas
                  mode="final"
                  visualArchetype={blueprint.visual_archetype}
                  itemsDetected={blueprint.items_detected}
                  title={blueprint.project_title}
                />
              );
            })()}
          </div>

          <button
            type="button"
            onClick={() =>
              setFinishView((v) => (v === "realistic" ? "sketch" : "realistic"))
            }
            className="flex w-full items-center justify-center gap-2 rounded-full border border-[#119DA4]/40 bg-white py-2.5 text-xs font-bold text-[#114B5F] transition-colors hover:bg-[#C9FFE2]/40"
          >
            <Palette size={14} className="text-[#119DA4]" />
            <span>
              {finishView === "realistic"
                ? lang === "ar"
                  ? "عرض رسم الكتالوج"
                  : "Show Catalog Sketch"
                : t.studio.blueprint.bestFinishBtn}
            </span>
          </button>
        </div>
      </div>

      {/* Save Blueprint & AI Rating / Refinement Memory */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
        <div className="flex gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onBuiltThis}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold transition-colors ${
              builtConfirmed
                ? "bg-[#49974E] text-white"
                : "bg-[#C9FFE2] text-[#114B5F]"
            }`}
          >
            <CheckCircle2 size={14} />
            <span>
              {builtConfirmed
                ? t.studio.blueprint.savedToActivity
                : t.studio.blueprint.saveBlueprint}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowFeedbackBox((v) => !v)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border py-2.5 text-xs font-bold ${
              feedbackSent
                ? "border-[#49974E]/30 bg-[#C9FFE2]/40 text-[#49974E]"
                : "border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F]"
            }`}
          >
            <MessageSquarePlus size={14} className="text-[#119DA4]" />
            <span>{t.studio.blueprint.refineStep}</span>
          </motion.button>
        </div>

        <AnimatePresence>
          {showFeedbackBox && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleFeedbackSubmit}
              className="mt-3 overflow-hidden"
            >
              <p className="mb-2 text-[11px] font-semibold text-[#4A6068]">
                {t.studio.blueprint.rateBlueprint}
              </p>
              <div className="mb-2.5 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-0.5"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      size={20}
                      className={
                        star <= rating
                          ? "fill-[#49974E] text-[#49974E]"
                          : "text-[#DCE6E4]"
                      }
                    />
                  </button>
                ))}
              </div>
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {t.studio.blueprint.feedbackTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleFeedbackTag(tag)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? "bg-[#C9FFE2] text-[#114B5F] ring-1 ring-[#119DA4]"
                          : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068]"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <textarea
                rows={2}
                value={refineNote}
                onChange={(e) => setRefineNote(e.target.value)}
                placeholder={t.studio.blueprint.refinePlaceholder}
                className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
              />
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFeedbackBox(false)}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#4A6068]"
                >
                  {t.studio.blueprint.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#114B5F] px-4 py-1.5 text-xs font-bold text-white"
                >
                  {t.studio.blueprint.submitFeedback}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {!isSavedView && (
          <button
            type="button"
            onClick={onReset}
            className="mt-3 w-full text-center text-xs font-semibold text-[#119DA4]"
          >
            {t.studio.blueprint.scanAnother} →
          </button>
        )}
      </div>
    </motion.div>
  );
}
