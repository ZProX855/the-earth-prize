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
import type { AppLanguage } from "@/lib/i18n";
import { MASCOT_NAME, MASCOT_NAME_AR } from "@/lib/mascotConfig";
import { SPRING_UI } from "@/lib/motion";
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

function SproutBotAvatar({ waving = false }: { waving?: boolean }) {
  return (
    <svg
      viewBox="0 0 88 92"
      className="h-[74px] w-[72px] shrink-0 drop-shadow-[0_10px_18px_rgba(17,75,95,0.22)]"
      aria-hidden="true"
    >
      {/* Sprout Leaf Antenna */}
      <motion.g
        animate={{ rotate: [-5, 6, -5] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
        style={{ transformOrigin: "44px 20px" }}
      >
        <path
          d="M44 20 C44 13, 44 10, 44 8"
          stroke="#49974E"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M44 12 C34 8, 30 3, 36 2 C41 2, 43 7, 44 12 Z"
          fill="#49974E"
        />
        <path
          d="M44 11 C53 6, 59 5, 57 10 C55 14, 48 13, 44 11 Z"
          fill="#7ED98A"
        />
      </motion.g>

      {/* Rounded Body Peeking Up */}
      <rect x="20" y="64" width="48" height="28" rx="14" fill="#119DA4" />
      <rect x="33" y="70" width="22" height="12" rx="6" fill="#C9FFE2" opacity="0.85" />
      <circle cx="44" cy="76" r="3" fill="#49974E" />

      {/* Cute Side Arm */}
      <motion.g
        animate={waving ? { rotate: [0, -24, 6, -20, 0] } : { rotate: 0 }}
        transition={{ duration: 1.6, repeat: waving ? Infinity : 0, repeatDelay: 1.2 }}
        style={{ transformOrigin: "18px 68px" }}
      >
        <rect x="8" y="54" width="12" height="20" rx="6" fill="#114B5F" />
        <circle cx="14" cy="52" r="5" fill="#C9FFE2" stroke="#114B5F" strokeWidth="2" />
      </motion.g>

      {/* Side Ear Pods */}
      <rect x="10" y="34" width="9" height="18" rx="4.5" fill="#114B5F" />
      <rect x="69" y="34" width="9" height="18" rx="4.5" fill="#114B5F" />

      {/* Rounded Bot Head */}
      <rect
        x="16"
        y="20"
        width="56"
        height="46"
        rx="20"
        fill="#FFFFFF"
        stroke="#114B5F"
        strokeWidth="3"
      />

      {/* Dark Teal Screen Face */}
      <rect x="24" y="29" width="40" height="28" rx="12" fill="#114B5F" />

      {/* Happy Mint Eyes */}
      <motion.path
        d="M32 42 Q36 37 40 42"
        stroke="#C9FFE2"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        animate={{ scaleY: [1, 1, 0.15, 1] }}
        transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.9, 0.95, 1] }}
        style={{ transformOrigin: "36px 40px" }}
      />
      <motion.path
        d="M48 42 Q52 37 56 42"
        stroke="#C9FFE2"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        animate={{ scaleY: [1, 1, 0.15, 1] }}
        transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.9, 0.95, 1] }}
        style={{ transformOrigin: "52px 40px" }}
      />

      {/* Subtle Mint Cheeks */}
      <circle cx="30" cy="48" r="2.8" fill="#119DA4" opacity="0.65" />
      <circle cx="58" cy="48" r="2.8" fill="#119DA4" opacity="0.65" />

      {/* Friendly Smile */}
      <path
        d="M39 49 Q44 53.5 49 49"
        stroke="#C9FFE2"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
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
    const specsParts = [
      checkResult?.accent_color ? `color: ${checkResult.accent_color}` : "",
      dimSummary
        ? `user-confirmed dimensions: ${dimSummary}`
        : checkResult?.dimensions_cm
          ? `approx size: ${checkResult.dimensions_cm}`
          : "",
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

  // Render the smooth bottom-up gradient blur backdrop outside the conditional branch
  // so it smoothly animates BOTH in AND out (320ms ease-out) whenever Eco-Bot opens/closes!
  const gradientBackdrop = (
    <AnimatePresence>
      {visible && !checkpointComplete && (
        <motion.div
          key="ecobot-gradient-blur"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32, ease: "easeOut" }}
          style={{
            maskImage:
              "linear-gradient(to top, black 0%, black 45%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to top, black 0%, black 45%, transparent 100%)",
          }}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[42] h-[72dvh] bg-[#F4F8F7]/68 backdrop-blur-md"
        />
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
      <div className="pointer-events-none fixed bottom-[84px] inset-x-0 z-[45] mx-auto flex max-w-md flex-col items-end px-3">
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
                {checkResult.exactName}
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
                {checkResult?.reaction}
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
                {currentQuestion.prompt}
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
                      {reply}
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

      {/* Peeking Eco-Bot Sprite */}
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_UI}
        className="pointer-events-auto me-1"
      >
        <SproutBotAvatar waving={!isLoading && stepMode === "intro"} />
      </motion.div>
    </div>
    </>,
    document.body
  );
}
