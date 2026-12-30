"use client";

/**
 * Gemini-inspired ambient gradient mesh + orbiting geometric rings loader.
 * Zero grid lines, zero loading text — pure smooth 60fps CSS keyframes in brand colors.
 */
export function GeminiGradientLoader({
  className = "",
}: {
  className?: string;
}) {
  return (
    <div
      aria-label="Loading preview"
      role="status"
      data-gemini-loader="true"
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#FAFDFC] ${className}`}
    >
      {/* Breathing soft radial gradient mesh in brand palette */}
      <div
        aria-hidden="true"
        className="animate-mesh-breathe pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 28% 30%, rgba(17,157,164,0.22) 0%, transparent 52%), radial-gradient(circle at 74% 26%, rgba(73,151,78,0.18) 0%, transparent 48%), radial-gradient(circle at 68% 76%, rgba(232,216,195,0.42) 0%, transparent 54%), radial-gradient(circle at 26% 74%, rgba(17,75,95,0.14) 0%, transparent 50%)",
        }}
      />

      {/* Minimalist orbiting geometric rings */}
      <div className="relative h-16 w-16">
        <div
          aria-hidden="true"
          className="animate-orbital-spin absolute inset-0 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(17,157,164,0.85)",
            borderRightColor: "rgba(73,151,78,0.55)",
          }}
        />
        <div
          aria-hidden="true"
          className="animate-orbital-spin-reverse absolute inset-2 rounded-full border-2 border-transparent"
          style={{
            borderBottomColor: "rgba(17,75,95,0.75)",
            borderLeftColor: "rgba(232,216,195,0.95)",
          }}
        />
        <div
          aria-hidden="true"
          className="animate-mesh-breathe absolute inset-[22px] rounded-full bg-gradient-to-tr from-[#114B5F] via-[#119DA4] to-[#49974E] opacity-80 shadow-[0_0_24px_rgba(17,157,164,0.4)]"
        />
      </div>
    </div>
  );
}
