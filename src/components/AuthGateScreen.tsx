"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { useState } from "react";
import { MascotAvatar } from "@/components/MascotAvatar";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { EASE_EDITORIAL, SPRING_UI } from "@/lib/motion";
import {
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "@/lib/supabase";

interface AuthGateScreenProps {
  onContinueGuest: () => void;
  onAuthSuccess: () => void;
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  t: Translations;
}

export function AuthGateScreen({
  onContinueGuest,
  onAuthSuccess,
  lang,
  onChangeLang,
  t,
}: AuthGateScreenProps) {
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const ForwardArrow = lang === "ar" ? ArrowLeft : ArrowRight;

  const handleGoogle = async () => {
    setFeedback(null);
    setLoadingGoogle(true);
    const res = await signInWithGoogle();
    if (res.error) {
      setFeedback({ type: "error", message: res.error });
      setLoadingGoogle(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLoadingEmail(true);

    if (authMode === "signin") {
      const res = await signInWithEmail(email, password);
      setLoadingEmail(false);
      if (res.error) {
        setFeedback({ type: "error", message: res.error });
      } else {
        onAuthSuccess();
      }
      return;
    }

    const res = await signUpWithEmail(email, password, fullName);
    setLoadingEmail(false);
    if (res.error) {
      setFeedback({ type: "error", message: res.error });
    } else if (res.needsConfirmation) {
      setFeedback({ type: "success", message: t.auth.checkEmailNotice });
    } else {
      onAuthSuccess();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
      className="relative flex min-h-[100dvh] sm:min-h-[820px] flex-col justify-between bg-[#F4F8F7] px-6 pb-8 pt-10"
    >
      {/* Top Bar with Language Toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/icons/icon-192x192.png?v=2"
            alt={t.appName}
            className="h-9 w-9 rounded-2xl border border-[#DCE6E4] object-cover shadow-sm"
          />
          <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#114B5F]">
            {t.appName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onChangeLang(lang === "en" ? "ar" : "en")}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6E4] bg-white px-3 py-1.5 text-[11px] font-bold text-[#114B5F] shadow-sm"
        >
          <Globe size={13} className="text-[#119DA4]" />
          <span>{lang === "en" ? "العربية" : "English"}</span>
        </button>
      </div>

      {/* Main Luxury Auth Card */}
      <div className="my-auto py-4">
        <div className="rounded-3xl border border-[#DCE6E4] bg-white p-6 shadow-[0_12px_36px_rgba(17,75,95,0.08)]">
          <div className="mb-2 flex justify-center">
            <MascotAvatar pose="leaf" size={92} float priority />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#119DA4]">
            {t.auth.eyebrow}
          </p>
          <h1 className="mt-1 font-serif text-[26px] font-semibold leading-tight text-[#114B5F]">
            {t.auth.title}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
            {t.auth.subtitle}
          </p>

          {/* Prominent Google OAuth CTA */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_UI}
            disabled={loadingGoogle}
            onClick={handleGoogle}
            className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-full bg-[#114B5F] px-5 py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(17,75,95,0.22)] transition-opacity disabled:opacity-60"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                fill="#FFFFFF"
                d="M21.35 11.1H12v3.8h5.35c-.25 1.35-1.05 2.5-2.25 3.25v2.7h3.65c2.15-1.95 3.35-4.85 3.35-8.25 0-.5-.05-1-.15-1.5Z"
              />
              <path
                fill="#C9FFE2"
                d="M12 22c3.05 0 5.6-1 7.45-2.75l-3.65-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-1.95-6.25-4.6H2v2.8C3.85 19.55 7.65 22 12 22Z"
              />
              <path
                fill="#119DA4"
                d="M5.75 13.05A6.26 6.26 0 0 1 5.4 11c0-.7.12-1.4.35-2.05V6.15H2A10.01 10.01 0 0 0 2 15.85l3.75-2.8Z"
              />
              <path
                fill="#49974E"
                d="M12 5.35c1.65 0 3.15.55 4.35 1.7l3.25-3.25C17.6 1.95 15.05 1 12 1 7.65 1 3.85 3.45 2 7.15l3.75 2.8C6.6 7.3 9.1 5.35 12 5.35Z"
              />
            </svg>
            <span>
              {loadingGoogle ? "Connecting…" : t.auth.continueGoogle}
            </span>
          </motion.button>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-[#4A6068]">
            <span className="h-px flex-1 bg-[#DCE6E4]" />
            <span>{t.auth.orDivider}</span>
            <span className="h-px flex-1 bg-[#DCE6E4]" />
          </div>

          {/* Sign In / Create Account Pill Toggle */}
          <div className="grid grid-cols-2 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] p-1">
            {(
              [
                { key: "signin", label: t.auth.tabSignIn },
                { key: "signup", label: t.auth.tabSignUp },
              ] as const
            ).map((tab) => {
              const active = authMode === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setAuthMode(tab.key);
                    setFeedback(null);
                  }}
                  className={`relative rounded-full py-2 text-xs font-bold transition-colors ${
                    active ? "text-[#114B5F]" : "text-[#4A6068]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={SPRING_UI}
                      className="absolute inset-0 rounded-full bg-[#C9FFE2]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Email & Password Form */}
          <form onSubmit={handleEmailSubmit} className="mt-4 space-y-2.5">
            {authMode === "signup" && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5">
                <User size={15} className="shrink-0 text-[#119DA4]" />
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t.auth.fullNamePlaceholder}
                  className="w-full bg-transparent text-xs font-semibold text-[#114B5F] placeholder:text-[#4A6068]/70 focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center gap-2.5 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5">
              <Mail size={15} className="shrink-0 text-[#119DA4]" />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.auth.emailPlaceholder}
                className="w-full bg-transparent text-xs font-semibold text-[#114B5F] placeholder:text-[#4A6068]/70 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5">
              <Lock size={15} className="shrink-0 text-[#119DA4]" />
              <input
                required
                minLength={6}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.auth.passwordPlaceholder}
                className="w-full bg-transparent text-xs font-semibold text-[#114B5F] placeholder:text-[#4A6068]/70 focus:outline-none"
              />
            </div>

            {feedback && (
              <p
                className={`rounded-xl px-3 py-2 text-[11px] font-semibold ${
                  feedback.type === "error"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-[#C9FFE2]/65 text-[#114B5F]"
                }`}
              >
                {feedback.message}
              </p>
            )}

            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={loadingEmail}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-[#49974E] py-3 text-xs font-bold text-white shadow-[0_8px_20px_rgba(73,151,78,0.24)] disabled:opacity-60"
            >
              <span>
                {loadingEmail
                  ? "…"
                  : authMode === "signin"
                    ? t.auth.signInBtn
                    : t.auth.createAccountBtn}
              </span>
              <ForwardArrow size={14} />
            </motion.button>
          </form>
        </div>
      </div>

      {/* Subtle Guest Continue */}
      <div className="text-center">
        <button
          type="button"
          onClick={onContinueGuest}
          className="text-xs font-semibold text-[#4A6068] underline decoration-[#DCE6E4] underline-offset-4 transition-colors hover:text-[#114B5F]"
        >
          {t.auth.continueGuest}
        </button>
      </div>
    </motion.div>
  );
}
