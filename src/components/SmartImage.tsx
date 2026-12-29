"use client";

import { useState } from "react";

interface SmartImageProps {
  src: string;
  alt: string;
  fallbackSrc?: string;
  className?: string;
  containerClassName?: string;
  priority?: boolean;
}

export function SmartImage({
  src,
  alt,
  fallbackSrc = "/images/market-denim-organizer.jpg",
  className = "h-full w-full object-cover",
  containerClassName = "relative h-full w-full overflow-hidden bg-[#F4F8F7]",
  priority = false,
}: SmartImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const resolvedSrc = failed ? fallbackSrc : src || fallbackSrc;

  return (
    <div className={containerClassName}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#EEF4F2] via-[#E2ECE9] to-[#EEF4F2]"
        />
      )}
      <img
        src={resolvedSrc}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!failed) {
            setFailed(true);
          } else {
            setLoaded(true);
          }
        }}
        className={`${className} transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
