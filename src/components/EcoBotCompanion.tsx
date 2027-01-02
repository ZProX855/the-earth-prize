"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Send,
} from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { MascotAvatar, type ScrapiePose } from "@/components/MascotAvatar";
import type { AppLanguage } from "@/lib/i18n";
import { MASCOT_NAME, MASCOT_NAME_AR } from "@/lib/brandConfig";
import { useRegisterOverlay } from "@/lib/modalContext";
import { SPRING_UI } from "@/lib/motion";
import { useAutoTranslateList } from "@/lib/translateClient";
import type {
  MascotCheckResult,
  UserVerifiedItemContext,
} from "@/types/studio";

interface EcoBotCompanionProps {
  visible: boolean;
  isLoading: boolean;
  checkResult: MascotCheckResult | null;
  checkpointComplete: boolean;
  onComplete: (context: UserVerifiedItemContext, skipToIdeas: boolean) => void;
  onReopen?: () => void;
  lang: AppLanguage;
}

export function EcoBotCompanion({
  visible,
  isLoading,
  checkResult,
  checkpointComplete,
  onComplete,
  onReopen,
  lang,
}: EcoBotCompanionProps) {
  const [stepMode, setStepMode] = useState<"intro" | "chat">("intro");
  const [questionIdx, setQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState<Array<{ question: string; answer: string }>>([]);
  const [customInput, setCustomInput] = useState("");
  useRegisterOverlay(visible && !checkpointComplete);

  const { tr } = useAutoTranslateList(
    [
      checkResult?.exactName,
      checkResult?.reaction,
      ...(checkResult?.questions ?? []).flatMap((q) => [
        q.prompt,
        q.placeholder,
        ...q.quickReplies,
      ]),
    ],
    lang
  );

  if (!visible) return null;

  const botName = lang === "ar" ? MASCOT_NAME_AR : MASCOT_NAME;
  const activeQuestions = checkResult?.questions ?? [];
  const currentQuestion = activeQuestions[questionIdx];

  const buildVerifiedContext = (
    collectedAnswers: Array<{ question: string; answer: string }>
  ): UserVerifiedItemContext => {
    const exactName = checkResult?.exactName || "Recycled Item";
    const material = checkResult?.material || "Household material";
    const notes = collectedAnswers
      .map((a) => `${a.question} -> ${a.answer}`)
      .join(" | ");
    const dimSummary = collectedAnswers
      .filter((a) => /\b(cm|mm|length|width|height|depth|طول|عرض|ارتفاع|عمق)\b/i.test(`${a.question} ${a.answer}`))
      .map((a) => a.answer.trim())
      .join(" × ");
    const mechanicsAnswers = collectedAnswers
      .filter((a) =>
        /\b(open|flap|lid|hinge|fold|unfold|glued|slide|tuck|opening|تفتح|غطاء|جوانب|طي|ملصقة|ألسنة|مسطح)\b/i.test(
          `${a.question} ${a.answer}`
        )
      )
      .map((a) => a.answer.trim());
    const baseMech = checkResult?.structuralMechanics;
    const confirmedOpening =
      mechanicsAnswers[0] ||
      (baseMech?.openingMechanism && baseMech.openingMechanism !== "unknown"
        ? baseMech.openingMechanism
        : undefined);
    const updatedMechanics = baseMech
      ? {
          ...baseMech,
          openingMechanism: confirmedOpening || baseMech.openingMechanism,
          uncertainties:
            mechanicsAnswers.length > 0 ? [] : baseMech.uncertainties,
        }
      : confirmedOpening
        ? {
            structureType: exactName,
            openingMechanism: confirmedOpening,
            foldLinesVisible: "unknown" as const,
            uncertainties: [],
          }
        : undefined;
    const mechanicsSummary = [
      updatedMechanics?.structureType ? `structure: ${updatedMechanics.structureType}` : "",
      confirmedOpening ? `opening: ${confirmedOpening}` : "",
      mechanicsAnswers.length > 0
        ? `user confirmed mechanics: ${mechanicsAnswers.join("; ")}`
        : "",
    ]
      .filter(Boolean)
      .join("; ");

    const specsParts = [
      checkResult?.accent_color ? `color: ${checkResult.accent_color}` : "",
      dimSummary
        ? `user-confirmed dimensions: ${dimSummary}`
        : checkResult?.dimensions_cm
          ? `approx size: ${checkResult.dimensions_cm}`
          : "",
      mechanicsSummary ? `mechanics: ${mechanicsSummary}` : "",
      checkResult?.geometry_features || "",
      collectedAnswers.length > 0
        ? `exact answers: ${collectedAnswers.map((a) => a.answer).join(", ")}`
        : "",
    ].filter(Boolean);

    return {
      exactName,
      material,
      visual_profile: checkResult?.visual_profile,
      verifiedSpecs: specsParts.join("; "),
      mechanicsSummary: mechanicsSummary || undefined,
      openingMechanism: confirmedOpening,
      structuralMechanics: updatedMechanics,
      userItemNotes: notes,
      answers: collectedAnswers,
    };
  };

  const handleSkipToIdeas = () => {
    setStepMode("intro");
    setQuestionIdx(0);
    setAnswers([]);
    setCustomInput("");
    onComplete(buildVerifiedContext([]), true);
  };

  const handleAnswerCurrent = (answerText: string) => {
    const clean = answerText.trim();
    if (!clean || !currentQuestion) return;

    const updated = [
      ...answers.filter((a) => a.question !== currentQuestion.prompt),
      { question: currentQuestion.prompt, answer: clean },
    ];
    setAnswers(updated);
    setCustomInput("");

    if (questionIdx + 1 < activeQuestions.length) {
      setQuestionIdx(questionIdx + 1);
    } else {
      setStepMode("intro");
      setQuestionIdx(0);
      onComplete(buildVerifiedContext(updated), true);
    }
  };

  const handleFinishEarly = () => {
    setStepMode("intro");
    setQuestionIdx(0);
    setCustomInput("");
    onComplete(buildVerifiedContext(answers), true);
  };

  if (typeof document === "undefined") return null;

  // Render smooth bottom-up backdrop blur + subtle pale brand blue/teal gradient
  // (50% opacity at bottom edge fading cleanly to 0% right around the vertical middle of the screen).
  const gradientBackdrop = (
    <AnimatePresence>
      {visible && !checkpointComplete && (
        <>
          <motion.div
            key="ecobot-gradient-blur"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: "easeOut" }}
            style={{
              maskImage:
                "linear-gradient(to top, black 0%, black 42%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to top, black 0%, black 42%, transparent 100%)",
            }}
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[42] h-[72dvh] backdrop-blur-md"
          />
          <motion.div
            key="ecobot-brand-scrim"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: "easeOut" }}
            style={{
              background:
                "linear-gradient(to top, rgba(17, 157, 164, 0.50) 0%, rgba(201, 255, 226, 0.24) 24%, rgba(17, 157, 164, 0) 50%)",
            }}
            className="pointer-events-none fixed inset-0 z-[43]"
          />
        </>
      )}
    </AnimatePresence>
  );

  // Compact verified peeking pill once checkpoint is complete
  if (checkpointComplete && !isLoading) {
    return createPortal(
      <>
        {gradientBackdrop}
        <div className="pointer-events-none fixed bottom-[86px] inset-x-0 z-[45] mx-auto flex max-w-md justify-end px-3">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              setStepMode("intro");
              setQuestionIdx(0);
              onReopen?.();
            }}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#119DA4]/40 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#114B5F] shadow-[0_8px_24px_rgba(17,75,95,0.14)] backdrop-blur-sm"
          >
            <CheckCircle2 size={13} className="text-[#49974E]" />
            <span className="max-w-[170px] truncate">
              {botName}: {checkResult?.exactName || (lang === "ar" ? "تم التأكيد" : "Verified")}
            </span>
          </motion.button>
        </div>
      </>,
      document.body
    );
  }

  return createPortal(
    <>
      {gradientBackdrop}
      <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-0 z-[105] mx-auto flex max-w-md flex-col items-end px-3">
      <AnimatePresence mode="wait">
        <motion.div
          key={isLoading ? "loading" : `${stepMode}-${questionIdx}`}
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={SPRING_UI}
          className="pointer-events-auto relative mb-1 w-full max-w-[348px] rounded-[24px] border-2 border-[#114B5F] bg-white p-3.5 shadow-[0_14px_34px_rgba(17,75,95,0.18)]"
        >
          {/* Speech Bubble Header */}
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
              <MessageCircle size={10} className="text-[#49974E]" />
              <span>{botName}</span>
            </span>
            {checkResult && !isLoading && (
              <span className="max-w-[190px] truncate rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2 py-0.5 text-[10px] font-bold text-[#119DA4]">
                {tr(checkResult.exactName)}
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 py-1 text-xs font-semibold text-[#114B5F]">
              <Loader2 size={14} className="shrink-0 animate-spin text-[#119DA4]" />
              <span>
                {lang === "ar"
                  ? "لحظة… بشوف إنت صورت إيه بالظبط!"
                  : "Hold on… checking what you scanned!"}
              </span>
            </div>
          ) : stepMode === "intro" ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold leading-relaxed text-[#114B5F]">
                {tr(checkResult?.reaction)}
              </p>
              <p className="text-[11px] font-medium text-[#4A6068]">
                {lang === "ar"
                  ? "تحب تديني تفصيلتين سريعة قبل ما أطلعلك الأفكار؟"
                  : "Want to share 2 quick details before I pitch ideas?"}
              </p>

              {/* Mandatory Yes / No Choice Gate */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setStepMode("chat");
                    setQuestionIdx(0);
                  }}
                  className="inline-flex items-center justify-center rounded-full bg-[#114B5F] px-3 py-2 text-[11px] font-bold text-[#C9FFE2]"
                >
                  <span className="whitespace-nowrap">
                    {lang === "ar" ? "أيوة، هقولك" : "Yes, tell you more"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleSkipToIdeas}
                  className="inline-flex items-center justify-center gap-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-2 text-[11px] font-bold text-[#114B5F]"
                >
                  <span className="whitespace-nowrap">
                    {lang === "ar" ? "لأ، اعرض الأفكار" : "No, skip to ideas"}
                  </span>
                  <ArrowRight size={12} className="shrink-0 rtl:rotate-180" />
                </button>
              </div>
            </div>
          ) : currentQuestion ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-[#119DA4]">
                <span>
                  {lang === "ar"
                    ? `سؤال ${questionIdx + 1} من ${activeQuestions.length}`
                    : `Question ${questionIdx + 1} of ${activeQuestions.length}`}
                </span>
                <button
                  type="button"
                  onClick={handleFinishEarly}
                  className="font-bold text-[#49974E] hover:underline"
                >
                  {lang === "ar" ? "كفاية، اعرض الأفكار" : "Done, show ideas"}
                </button>
              </div>

              <p className="text-xs font-bold leading-snug text-[#114B5F]">
                {tr(currentQuestion.prompt)}
              </p>

              {/* Quick-Reply Chips */}
              {currentQuestion.quickReplies.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {currentQuestion.quickReplies.map((reply) => (
                    <motion.button
                      key={reply}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleAnswerCurrent(reply)}
                      className="rounded-full border border-[#119DA4]/40 bg-[#C9FFE2]/55 px-2.5 py-1 text-[11px] font-bold text-[#114B5F] transition-colors hover:bg-[#C9FFE2]"
                    >
                      {tr(reply)}
                    </motion.button>
                  ))}
                </div>
              )}

              {/* Optional Text Answer */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && customInput.trim()) {
                      e.preventDefault();
                      handleAnswerCurrent(customInput);
                    }
                  }}
                  placeholder={
                    currentQuestion.placeholder ||
                    (lang === "ar" ? "أو اكتب إجابتك هنا…" : "Or type your own answer…")
                  }
                  className="min-w-0 flex-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-1.5 text-[11px] font-medium text-[#114B5F] placeholder:text-[#4A6068]/65 focus:border-[#119DA4] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!customInput.trim()}
                  onClick={() => handleAnswerCurrent(customInput)}
                  aria-label="Send answer"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#49974E] text-white disabled:opacity-40"
                >
                  <Send size={12} />
                </button>
              </div>
            </div>
          ) : null}

          {/* Comic Bubble Tail pointing at Sprout */}
          <span
            aria-hidden="true"
            className="absolute -bottom-[10px] end-7 h-4 w-4 rotate-45 border-b-2 border-e-2 border-[#114B5F] bg-white"
          />
        </motion.div>
      </AnimatePresence>

      {/* Peeking Scrapie Mascot Pose (dynamic emotion engine!) */}
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_UI}
        className="pointer-events-auto me-0.5 -mb-1"
      >
        <MascotAvatar
          pose={
            (isLoading
              ? "thinking"
              : stepMode === "intro"
                ? "happy"
                : questionIdx === 0
                  ? "curious"
                  : questionIdx === 1
                    ? "thinking"
                    : "engineer") as ScrapiePose
          }
          size={98}
          float
          priority
        />
      </motion.div>
    </div>
    </>,
    document.body
  );
}
