"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Hammer,
  Layers,
  Leaf,
  MessageSquarePlus,
  Palette,
  Scissors,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { BlueprintCanvas } from "@/components/BlueprintCanvas";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL, SPRING_UI } from "@/lib/motion";
import type { BlueprintPlan, BlueprintStepCard } from "@/types/studio";

interface BlueprintCarouselProps {
  blueprint: BlueprintPlan;
  builtConfirmed: boolean;
  onBuiltThis: () => void;
  onSubmitFeedback: (rating: number, note: string) => void;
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
  isSavedView = false,
}: BlueprintCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);

  // Best-Looking Finish AI Visual state
  const [bestFinishUrl, setBestFinishUrl] = useState<string | null>(null);
  const [loadingFinish, setLoadingFinish] = useState(false);

  // Feedback & Rating Memory state
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [rating, setRating] = useState(5);
  const [refineNote, setRefineNote] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const totalSteps = blueprint.steps.length;
  const currentStep = blueprint.steps[activeIndex] ?? blueprint.steps[0];

  const cardBadgeLabel = (cardType: BlueprintStepCard["card_type"]) => {
    if (cardType === "inventory") return t.studio.blueprint.cardInventory;
    if (cardType === "cut_prep") return t.studio.blueprint.cardCutPrep;
    if (cardType === "assembly") return t.studio.blueprint.cardAssembly;
    return t.studio.blueprint.cardFinal;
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

  const handleGenerateBestFinish = async () => {
    setLoadingFinish(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch("/api/generate-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: blueprint.best_finish_prompt,
          projectTitle: blueprint.project_title,
          style: "finish",
        }),
      });
      const data = await res.json();
      setBestFinishUrl(data.imageDataUrl || blueprint.previewImage);
    } catch {
      setBestFinishUrl(blueprint.previewImage);
    } finally {
      clearTimeout(timer);
      setLoadingFinish(false);
    }
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitFeedback(rating, refineNote);
    setFeedbackSent(true);
    setShowFeedbackBox(false);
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

      {/* Swipeable Technical Blueprint Step Deck */}
      <div className="rounded-3xl border border-[#DCE6E4] bg-white p-4 shadow-[0_8px_30px_rgb(17,75,95,0.07)]">
        <div className="mb-3 flex items-center justify-between">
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
            <span className="min-w-[36px] text-center text-xs font-bold text-[#4A6068]">
              {activeIndex + 1}/{totalSteps}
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

        <div className="overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={`${blueprint.id}-card-${currentStep.step_number}`}
              custom={direction}
              initial={{ opacity: 0, x: direction > 0 ? 36 : -36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction > 0 ? -36 : 36 }}
              transition={SPRING_UI}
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
                    Fig. 0{currentStep.step_number}
                  </span>
                  <span className="text-[10px] font-semibold text-[#119DA4]">
                    {currentStep.card_type === "inventory" && "Parts Inventory"}
                    {currentStep.card_type === "cut_prep" && "Cut & Prep"}
                    {currentStep.card_type === "assembly" && "Exploded Assembly"}
                    {currentStep.card_type === "final" && "Completed Build"}
                  </span>
                </div>
                <BlueprintCanvas
                  mode={currentStep.card_type}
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
                      {target}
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
                              {item.label}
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

              {currentStep.card_type === "cut_prep" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#119DA4]/30 bg-[#C9FFE2]/60 px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#114B5F] text-[#C9FFE2]">
                      <Scissors size={15} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#119DA4]">
                        {t.studio.blueprint.cutAction}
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

              {currentStep.card_type === "assembly" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#119DA4]/30 bg-[#F4F8F7] px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#119DA4] text-white">
                      <Layers size={15} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#119DA4]">
                        {t.studio.blueprint.assemblyAction}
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

              {currentStep.card_type === "final" && (
                <div className="space-y-3">
                  <p className="rounded-2xl bg-[#F4F8F7] p-3.5 text-xs leading-relaxed text-[#4A6068]">
                    {currentStep.instruction}
                  </p>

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

        {/* Dot Pagination */}
        <div className="mt-4 flex items-center justify-center gap-1.5 border-t border-[#DCE6E4] pt-3">
          {blueprint.steps.map((s, idx) => (
            <button
              key={s.step_number}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`View step ${s.step_number}`}
              className={`h-2 rounded-full transition-all ${
                idx === activeIndex
                  ? "w-6 bg-[#119DA4]"
                  : "w-2 bg-[#DCE6E4] hover:bg-[#119DA4]/40"
              }`}
            />
          ))}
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

        {/* Generate Best-Looking Finish Button & Preview */}
        <div className="mt-4">
          {bestFinishUrl ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7]"
            >
              <div className="flex items-center justify-between bg-white px-3.5 py-2">
                <span className="text-[11px] font-bold text-[#114B5F]">
                  {t.studio.blueprint.bestFinishTitle}
                </span>
                <button
                  type="button"
                  onClick={handleGenerateBestFinish}
                  className="text-[11px] font-semibold text-[#119DA4]"
                >
                  Refresh
                </button>
              </div>
              <div className="aspect-[4/3] w-full">
                <img
                  src={bestFinishUrl}
                  alt={t.studio.blueprint.bestFinishTitle}
                  className="h-full w-full object-cover"
                />
              </div>
            </motion.div>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={loadingFinish}
              onClick={handleGenerateBestFinish}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#114B5F] py-3 text-xs font-bold text-[#C9FFE2] shadow-[0_8px_20px_rgba(17,75,95,0.2)] disabled:opacity-70"
            >
              <Palette size={15} />
              <span>
                {loadingFinish
                  ? t.studio.blueprint.generatingFinish
                  : t.studio.blueprint.bestFinishBtn}
              </span>
            </motion.button>
          )}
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
