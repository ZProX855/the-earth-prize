"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ExternalLink,
  Leaf,
  MapPin,
  Recycle,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { SmartImage } from "@/components/SmartImage";
import { ECO_BRANDS } from "@/data/mockData";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { OverlayPortal, useRegisterOverlay } from "@/lib/modalContext";
import {
  SPRING_SHEET,
  SPRING_UI,
  staggerContainer,
  staggerItem,
} from "@/lib/motion";
import type { BrandCategory, EcoBrand } from "@/types/studio";

interface BrandsTabProps {
  onShowToast: (msg: string) => void;
  t: Translations;
  lang: AppLanguage;
}

const BRAND_CATEGORIES: BrandCategory[] = [
  "All",
  "Clothing",
  "Homeware",
  "Packaging",
];

const CITY_FILTERS = ["All Cities", "Cairo", "Alexandria", "El Gouna", "Amman"];

export function BrandsTab({ onShowToast, t, lang }: BrandsTabProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<BrandCategory>("All");
  const [selectedCity, setSelectedCity] = useState("All Cities");
  const [activeBrand, setActiveBrand] = useState<EcoBrand | null>(null);
  useRegisterOverlay(Boolean(activeBrand));

  const filteredBrands = useMemo(() => {
    return ECO_BRANDS.filter((brand) => {
      const catMatch =
        selectedCategory === "All" || brand.category === selectedCategory;
      const cityMatch =
        selectedCity === "All Cities" ||
        brand.city.toLowerCase().includes(selectedCity.toLowerCase()) ||
        (selectedCity === "Cairo" &&
          brand.city.toLowerCase().includes("october"));
      return catMatch && cityMatch;
    });
  }, [selectedCategory, selectedCity]);

  const catLabel = (cat: BrandCategory) => {
    if (lang === "ar") {
      if (cat === "All") return "الكل";
      if (cat === "Clothing") return "ملابس";
      if (cat === "Homeware") return "أدوات منزلية";
      return "تغليف";
    }
    return cat;
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="px-5 pb-10 pt-6"
    >
      <motion.header variants={staggerItem}>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#119DA4]">
          {t.brands.eyebrow}
        </p>
        <h1 className="mt-0.5 font-serif text-[26px] font-semibold tracking-tight text-[#114B5F]">
          {t.brands.title}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#4A6068]">
          {t.brands.subtitle}
        </p>
      </motion.header>

      {/* Category Filter Pills */}
      <motion.div
        variants={staggerItem}
        className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1"
      >
        {BRAND_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`relative shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "text-[#114B5F]"
                  : "border border-[#DCE6E4] bg-white text-[#4A6068]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="brand-cat-pill"
                  transition={SPRING_UI}
                  className="absolute inset-0 rounded-full bg-[#C9FFE2]"
                />
              )}
              <span className="relative z-10">{catLabel(cat)}</span>
            </button>
          );
        })}
      </motion.div>

      {/* City Filter Chips */}
      <motion.div
        variants={staggerItem}
        className="no-scrollbar -mx-5 mt-2.5 flex gap-1.5 overflow-x-auto px-5 pb-1"
      >
        {CITY_FILTERS.map((city) => {
          const active = selectedCity === city;
          return (
            <button
              key={city}
              type="button"
              onClick={() => setSelectedCity(city)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                active
                  ? "bg-[#114B5F] text-white"
                  : "border border-[#DCE6E4] bg-white/80 text-[#4A6068]"
              }`}
            >
              {city === "All Cities" ? t.brands.allCities : city}
            </button>
          );
        })}
      </motion.div>

      {/* Editorial Brand Cards with Real Studio Photography */}
      <motion.div variants={staggerItem} className="mt-5 space-y-4">
        {filteredBrands.length === 0 ? (
          <div className="rounded-3xl border border-[#DCE6E4] bg-white p-8 text-center">
            <p className="text-sm font-bold text-[#114B5F]">
              No brands found in {selectedCity}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All");
                setSelectedCity("All Cities");
              }}
              className="mt-3 rounded-full bg-[#C9FFE2] px-4 py-2 text-xs font-bold text-[#114B5F]"
            >
              {t.market.resetFilters}
            </button>
          </div>
        ) : (
          filteredBrands.map((brand, idx) => (
            <motion.article
              key={brand.id}
              layout
              whileTap={{ scale: 0.985 }}
              onClick={() => setActiveBrand(brand)}
              className="cursor-pointer overflow-hidden rounded-3xl border border-[#DCE6E4] bg-white shadow-[0_8px_30px_rgb(17,75,95,0.07)] transition-colors hover:border-[#119DA4]/45"
            >
              {/* Brand Editorial Photography */}
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F4F8F7]">
                <SmartImage
                  src={brand.image}
                  alt={brand.name}
                  priority={idx < 2}
                />
                <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#114B5F] shadow-sm">
                    {brand.category}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2]/95 px-2.5 py-1 text-[10px] font-bold text-[#114B5F] shadow-sm">
                    <Leaf size={11} className="text-[#49974E]" />
                    {brand.carbonSavedBadge}
                  </span>
                </div>
              </div>

              <div className="p-4">
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#4A6068]">
                  <MapPin size={11} className="text-[#119DA4]" />
                  <span>
                    {brand.city}, {brand.country}
                  </span>
                </div>
                <h2 className="mt-1 font-serif text-xl font-semibold text-[#114B5F]">
                  {brand.name}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                  {brand.tagline}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {brand.materialsUsed.map((mat) => (
                    <span
                      key={mat}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-2.5 py-1 text-[11px] font-semibold text-[#114B5F]"
                    >
                      <Recycle size={11} className="text-[#49974E]" />
                      {mat}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#DCE6E4] pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#49974E]">
                    <CheckCircle2 size={14} />
                    <span className="text-[#114B5F]">
                      {brand.acceptsMaterialsNote}
                    </span>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#119DA4] px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_6px_16px_rgba(17,157,164,0.24)]">
                    <span>{t.brands.visitBtn}</span>
                    <ExternalLink size={12} />
                  </span>
                </div>
              </div>
            </motion.article>
          ))
        )}
      </motion.div>

      {/* Brand Location & Drop-off Sheet */}
      <OverlayPortal>
      <AnimatePresence>
        {activeBrand && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setActiveBrand(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] overflow-hidden rounded-t-[32px] bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-[32px] sm:pb-0"
            >
              <div className="relative aspect-[16/9] w-full bg-[#F4F8F7]">
                <SmartImage
                  src={activeBrand.image}
                  alt={activeBrand.name}
                  priority
                />
                <button
                  type="button"
                  onClick={() => setActiveBrand(null)}
                  className="absolute end-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#114B5F] shadow-sm"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="p-6">
                <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                  {activeBrand.category} • {activeBrand.country}
                </span>
                <h3 className="mt-2 font-serif text-2xl font-semibold text-[#114B5F]">
                  {activeBrand.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A6068]">
                  {activeBrand.tagline}
                </p>

                <div className="mt-4 space-y-3 rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-4 text-xs">
                  <div className="flex items-start gap-2.5">
                    <MapPin
                      size={15}
                      className="mt-0.5 shrink-0 text-[#119DA4]"
                    />
                    <div>
                      <p className="font-bold text-[#114B5F]">
                        {t.brands.studioAddress}
                      </p>
                      <p className="text-[#4A6068]">{activeBrand.address}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Recycle
                      size={15}
                      className="mt-0.5 shrink-0 text-[#49974E]"
                    />
                    <div>
                      <p className="font-bold text-[#114B5F]">
                        {t.brands.dropOffPolicy}
                      </p>
                      <p className="text-[#4A6068]">
                        {activeBrand.acceptsMaterialsNote} (Tue–Sun, 10 AM – 7 PM)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      onShowToast(`Saved ${activeBrand.name} drop-off pin`);
                      setActiveBrand(null);
                    }}
                    className="flex-1 rounded-full bg-[#114B5F] py-3 text-xs font-bold text-white"
                  >
                    {t.brands.saveLocation}
                  </motion.button>
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(activeBrand.address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 rounded-full border border-[#119DA4]/40 bg-[#C9FFE2]/45 px-4 py-3 text-xs font-bold text-[#114B5F]"
                  >
                    <span>{t.brands.directions}</span>
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </OverlayPortal>
    </motion.div>
  );
}
