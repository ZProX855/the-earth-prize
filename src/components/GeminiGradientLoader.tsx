"use client";

/**
 * Full-container fluid ambient gradient loader cycling across the brand palette
 * with a subtle moving micro-dot matrix overlay.
 * Zero spinning circles, zero loading text — pure 60fps CSS keyframes.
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
      className={`relative h-full w-full overflow-hidden bg-[#D9F2EA] ${className}`}
    >
      {/* Full-box smoothly morphing fluid gradient across brand palette */}
      <div
        aria-hidden="true"
        className="animate-gradient-shift absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(125deg, #114B5F 0%, #119DA4 28%, #49974E 54%, #D9F2EA 78%, #E8D8C3 100%)",
          opacity: 0.58,
        }}
      />

      {/* Soft translucent warm-white sheen for editorial lightness */}
      <div
        aria-hidden="true"
        className="animate-gradient-shift absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 22% 28%, rgba(255,255,255,0.45) 0%, transparent 56%), radial-gradient(circle at 78% 74%, rgba(217,242,234,0.52) 0%, transparent 58%)",
        }}
      />

      {/* Subtle minimal micro-dot matrix pattern drifting gently */}
      <div
        aria-hidden="true"
        className="animate-dot-drift pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(rgba(17,75,95,0.08) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      />
    </div>
  );
}
