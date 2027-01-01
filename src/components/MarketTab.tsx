"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Bookmark,
  Layers,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Search,
  Send,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { SmartImage } from "@/components/SmartImage";
import type { AppLanguage, Translations } from "@/lib/i18n";
import { OverlayPortal, useRegisterOverlay } from "@/lib/modalContext";
import {
  SPRING_SHEET,
  SPRING_UI,
  staggerContainer,
  staggerItem,
} from "@/lib/motion";
import { useAutoTranslateList } from "@/lib/translateClient";
import type { MarketCategory, MarketItem } from "@/types/studio";

interface MarketTabProps {
  items: MarketItem[];
  bookmarkedIds: string[];
  displayName?: string;
  onToggleBookmark: (item: MarketItem) => void;
  onAddItem: (item: MarketItem) => void;
  onShowToast: (msg: string) => void;
  t: Translations;
  lang: AppLanguage;
}

const CATEGORIES: MarketCategory[] = [
  "All",
  "Near Me",
  "Decor",
  "Organizers",
  "Fashion",
];

const SAMPLE_LISTING_IMAGES = [
  { label: "Glass Lamp", src: "/images/market-glass-lamp.jpg" },
  { label: "Denim Caddy", src: "/images/market-denim-organizer.jpg" },
  { label: "Kraft Stand", src: "/images/market-kraft-stand.jpg" },
  { label: "Woven Set", src: "/images/market-woven-baskets.jpg" },
];

export function MarketTab({
  items,
  bookmarkedIds,
  displayName = "Circular Maker",
  onToggleBookmark,
  onAddItem,
  onShowToast,
  t,
  lang,
}: MarketTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<MarketCategory>("All");
  const [selectedItem, setSelectedItem] = useState<MarketItem | null>(null);
  const [showContactSheet, setShowContactSheet] = useState(false);
  const [pickupMessage, setPickupMessage] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  useRegisterOverlay(
    Boolean(selectedItem) || showContactSheet || showCreateModal
  );

  // Create listing form state
  const [newTitle, setNewTitle] = useState("");
  const [newPrice, setNewPrice] = useState("350");
  const [newQty, setNewQty] = useState("1");
  const [newCity, setNewCity] = useState("Maadi, Cairo");
  const [newCategory, setNewCategory] =
    useState<MarketItem["category"]>("Organizers");
  const [newDescription, setNewDescription] = useState("");
  const [newImage, setNewImage] = useState(SAMPLE_LISTING_IMAGES[0].src);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const BackArrow = lang === "ar" ? ArrowRight : ArrowLeft;

  const translationTexts = useMemo(
    () =>
      items.flatMap((item) => [
        item.title,
        item.description,
        item.city,
        item.category,
        item.condition,
        item.sellerName,
        item.sellerRole,
      ]),
    [items]
  );
  const { tr } = useAutoTranslateList(translationTexts, lang);

  const featuredItems = useMemo(
    () => items.filter((item) => item.featured),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (selectedCategory === "All") return true;
      if (selectedCategory === "Near Me") return item.distanceKm <= 6;
      return item.category === selectedCategory;
    });
  }, [items, searchQuery, selectedCategory]);

  const categoryLabel = (cat: MarketCategory) => {
    if (lang === "ar") {
      if (cat === "All") return "الكل";
      if (cat === "Near Me") return "بالقرب مني (القاهرة)";
      if (cat === "Decor") return "ديكور";
      if (cat === "Organizers") return "منظمات";
      return "أزياء";
    }
    return cat === "Near Me" ? "Near Me (Cairo)" : cat;
  };

  const handleOpenContact = () => {
    if (!selectedItem) return;
    setPickupMessage(
      lang === "ar"
        ? `مرحباً ${selectedItem.sellerName}، أود طلب "${selectedItem.title}" (${selectedItem.priceEgp} جنيه). متى يناسبكم الاستلام بالقرب من ${selectedItem.city}؟`
        : `Hi ${selectedItem.sellerName}, I'd love to request "${selectedItem.title}" (${selectedItem.priceEgp} EGP). When can we meet near ${selectedItem.city} for pickup?`
    );
    setShowContactSheet(true);
  };

  const handleSendInAppMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupMessage.trim()) return;
    setShowContactSheet(false);
    onShowToast(
      lang === "ar"
        ? "تم إرسال طلب الاستلام للصانع"
        : "Pickup request sent to creator"
    );
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewImage(URL.createObjectURL(file));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const created: MarketItem = {
      id: `mkt-${Date.now()}`,
      title: newTitle.trim(),
      priceEgp: Math.max(50, Number(newPrice) || 250),
      quantity: Math.max(1, Number(newQty) || 1),
      city: newCity.trim() || "Cairo",
      distanceKm: 1.5,
      category: newCategory,
      condition: "Handcrafted",
      description:
        newDescription.trim() ||
        "Hand-upcycled local studio creation ready for neighborhood pickup.",
      image: newImage,
      sellerName: displayName || "Circular Maker",
      sellerRole: "Circular Builder",
      sellerVerified: true,
      sellerWhatsapp: "201000000000",
    };

    onAddItem(created);
    setShowCreateModal(false);
    setNewTitle("");
    setNewDescription("");
    onShowToast(
      lang === "ar"
        ? "تم نشر القطعة في السوق المحلي"
        : "Item listed on local market"
    );
  };

  return (
    <div className="relative min-h-full pb-12">
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="px-5 pt-6"
      >
        <motion.div
          variants={staggerItem}
          className="flex items-center justify-between"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#119DA4]">
              {t.market.eyebrow}
            </p>
            <h1 className="mt-0.5 font-serif text-[26px] font-semibold tracking-tight text-[#114B5F]">
              {t.market.title}
            </h1>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-3 py-1 text-xs font-bold text-[#114B5F]">
            <MapPin size={12} className="text-[#49974E]" />
            {lang === "ar" ? "القاهرة" : "Cairo"}
          </span>
        </motion.div>

        {/* Search Bar */}
        <motion.div variants={staggerItem} className="mt-4">
          <div className="flex items-center gap-2.5 rounded-full border border-[#DCE6E4] bg-white px-4 py-2.5 shadow-[0_8px_30px_rgb(17,75,95,0.06)]">
            <Search size={17} className="shrink-0 text-[#4A6068]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.market.searchPlaceholder}
              className="w-full bg-transparent text-sm text-[#114B5F] placeholder:text-[#4A6068]/70 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-[#4A6068]"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </motion.div>

        {/* Horizontal Filter Pills */}
        <motion.div
          variants={staggerItem}
          className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1"
        >
          {CATEGORIES.map((cat) => {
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
                    layoutId="market-filter-pill"
                    transition={SPRING_UI}
                    className="absolute inset-0 rounded-full bg-[#C9FFE2]"
                  />
                )}
                <span className="relative z-10">{categoryLabel(cat)}</span>
              </button>
            );
          })}
        </motion.div>

        {/* Featured Creations Carousel */}
        {!searchQuery && selectedCategory === "All" && (
          <motion.section variants={staggerItem} className="mt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
                {t.market.featured}
              </h2>
              <span className="text-[11px] font-semibold text-[#119DA4]">
                {t.market.directPickup}
              </span>
            </div>

            <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-2">
              {featuredItems.map((item, idx) => {
                const isSaved = bookmarkedIds.includes(item.id);
                return (
                  <motion.div
                    key={item.id}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setSelectedItem(item)}
                    className="w-60 shrink-0 cursor-pointer overflow-hidden rounded-3xl border border-[#DCE6E4] bg-white p-2.5 shadow-[0_8px_30px_rgb(17,75,95,0.07)]"
                  >
                    <div className="relative aspect-[16/11] w-full overflow-hidden rounded-2xl bg-[#F4F8F7]">
                      <SmartImage
                        src={item.image}
                        alt={item.title}
                        priority={idx < 2}
                      />
                      <button
                        type="button"
                        aria-label="Bookmark item"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(item);
                        }}
                        className="absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#114B5F] shadow-sm"
                      >
                        <Bookmark
                          size={14}
                          className={
                            isSaved
                              ? "fill-[#119DA4] text-[#119DA4]"
                              : "text-[#114B5F]"
                          }
                        />
                      </button>
                    </div>
                    <div className="mt-2.5 px-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#C9FFE2] px-2.5 py-0.5 text-[10px] font-bold text-[#114B5F]">
                          {item.quantity === 1
                            ? `1 ${t.market.pieceLeft}`
                            : `${item.quantity} ${t.market.available}`}
                        </span>
                        <span className="text-[11px] font-medium text-[#4A6068]">
                          <bdi dir="ltr">{item.distanceKm} km</bdi>
                        </span>
                      </div>
                      <h3 className="mt-1.5 truncate text-sm font-bold text-[#114B5F]">
                        {tr(item.title)}
                      </h3>
                      <div className="mt-1 flex items-center justify-between gap-1">
                        <span className="text-sm font-bold text-[#114B5F]">
                          <bdi dir="ltr">{item.priceEgp} EGP</bdi>
                        </span>
                        <span className="truncate text-[11px] text-[#4A6068]">
                          {tr(item.city)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.section>
        )}

        {/* 2-Column Product Grid */}
        <motion.section variants={staggerItem} className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#4A6068]">
              {selectedCategory === "All"
                ? t.market.allCreations
                : `${categoryLabel(selectedCategory)} (${filteredItems.length})`}
            </h2>
            <span className="text-[11px] text-[#4A6068]">
              {t.market.noFees}
            </span>
          </div>

          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-[#DCE6E4] bg-white px-6 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C9FFE2] text-[#114B5F]">
                <Search size={20} strokeWidth={1.6} />
              </div>
              <p className="mt-3 text-sm font-bold text-[#114B5F]">
                {t.market.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-[#4A6068]">
                {t.market.emptyDesc}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("All");
                }}
                className="mt-4 rounded-full bg-[#C9FFE2] px-4 py-2 text-xs font-bold text-[#114B5F]"
              >
                {t.market.resetFilters}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filteredItems.map((item, idx) => {
                const isSaved = bookmarkedIds.includes(item.id);
                return (
                  <motion.div
                    key={item.id}
                    layout
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setSelectedItem(item)}
                    className="cursor-pointer overflow-hidden rounded-2xl border border-[#DCE6E4] bg-white p-2 shadow-[0_8px_30px_rgb(17,75,95,0.06)]"
                  >
                    <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-xl bg-[#F4F8F7]">
                      <SmartImage
                        src={item.image}
                        alt={item.title}
                        priority={idx < 2}
                      />
                      <button
                        type="button"
                        aria-label="Toggle bookmark"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(item);
                        }}
                        className="absolute end-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-sm"
                      >
                        <Bookmark
                          size={13}
                          className={
                            isSaved
                              ? "fill-[#119DA4] text-[#119DA4]"
                              : "text-[#114B5F]"
                          }
                        />
                      </button>
                    </div>

                    <div className="mt-2 px-0.5 pb-1">
                      <span className="inline-block rounded-full bg-[#C9FFE2] px-2 py-0.5 text-[10px] font-bold text-[#114B5F]">
                        {item.quantity === 1
                          ? `1 ${t.market.pieceLeft}`
                          : `${item.quantity} ${t.market.available}`}
                      </span>
                      <h3 className="mt-1.5 line-clamp-2 min-h-[34px] text-[13px] font-bold leading-snug text-[#114B5F]">
                        {tr(item.title)}
                      </h3>
                      <div className="mt-1.5 flex items-baseline justify-between">
                        <span className="text-sm font-bold text-[#114B5F]">
                          <bdi dir="ltr">
                            {item.priceEgp}{" "}
                            <span className="text-[10px] font-semibold text-[#4A6068]">
                              EGP
                            </span>
                          </bdi>
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 truncate text-[10px] font-medium text-[#4A6068]">
                        <MapPin size={10} className="shrink-0 text-[#119DA4]" />
                        <span className="truncate">{tr(item.city)}</span>
                        <span>•</span>
                        <bdi dir="ltr" className="shrink-0">
                          {item.distanceKm} km
                        </bdi>
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </motion.section>
      </motion.div>

      {/* Floating "+" Button positioned cleanly above fixed BottomNav */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        whileHover={{ scale: 1.04 }}
        transition={SPRING_UI}
        onClick={() => setShowCreateModal(true)}
        aria-label={t.market.listNewItem}
        className="sticky bottom-24 z-30 ms-auto me-5 mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#49974E] text-white shadow-[0_12px_30px_rgba(73,151,78,0.38)]"
      >
        <Plus size={24} strokeWidth={2.3} />
      </motion.button>

      {/* PRODUCT DETAIL MODAL */}
      <OverlayPortal>
      <AnimatePresence>
        {selectedItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setSelectedItem(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[32px] bg-white shadow-2xl sm:max-h-[820px] sm:rounded-[36px]"
            >
              <div className="no-scrollbar flex-1 overflow-y-auto pb-24">
                <div className="relative aspect-[4/3.4] w-full bg-[#F4F8F7]">
                  <SmartImage
                    src={selectedItem.image}
                    alt={selectedItem.title}
                    priority
                  />

                  <div className="absolute inset-x-4 top-4 flex items-center justify-between">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => setSelectedItem(null)}
                      aria-label="Close detail"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#114B5F] shadow-[0_6px_20px_rgba(17,75,95,0.16)]"
                    >
                      <BackArrow size={18} />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => onToggleBookmark(selectedItem)}
                      aria-label="Bookmark item"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#114B5F] shadow-[0_6px_20px_rgba(17,75,95,0.16)]"
                    >
                      <Bookmark
                        size={18}
                        className={
                          bookmarkedIds.includes(selectedItem.id)
                            ? "fill-[#119DA4] text-[#119DA4]"
                            : "text-[#114B5F]"
                        }
                      />
                    </motion.button>
                  </div>
                </div>

                <div className="space-y-5 px-5 pt-5">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6068]">
                      <MapPin size={13} className="text-[#119DA4]" />
                      <span>{tr(selectedItem.city)}</span>
                      <span>•</span>
                      <bdi dir="ltr">{selectedItem.distanceKm} km</bdi>
                    </div>
                    <h2 className="mt-1.5 font-serif text-2xl font-semibold leading-snug text-[#114B5F]">
                      {tr(selectedItem.title)}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#4A6068]">
                      {tr(selectedItem.description)}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[#DCE6E4] rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] py-3 text-center">
                    <div className="px-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6068]">
                        {t.market.category}
                      </p>
                      <p className="mt-1 flex items-center justify-center gap-1 text-xs font-bold text-[#114B5F]">
                        <Layers size={12} className="text-[#119DA4]" />
                        {tr(selectedItem.category)}
                      </p>
                    </div>
                    <div className="px-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6068]">
                        {t.market.quantity}
                      </p>
                      <p className="mt-1 flex items-center justify-center gap-1 text-xs font-bold text-[#114B5F]">
                        <Package size={12} className="text-[#119DA4]" />
                        {selectedItem.quantity}
                      </p>
                    </div>
                    <div className="px-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6068]">
                        {t.market.condition}
                      </p>
                      <p className="mt-1 flex items-center justify-center gap-1 text-xs font-bold text-[#114B5F]">
                        <Award size={12} className="text-[#49974E]" />
                        {tr(selectedItem.condition)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-[#DCE6E4] bg-white p-3.5 shadow-[0_6px_24px_rgba(17,75,95,0.05)]">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C9FFE2] font-serif text-base font-bold text-[#114B5F]">
                        {selectedItem.sellerName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#114B5F]">
                            {tr(selectedItem.sellerName)}
                          </span>
                          {selectedItem.sellerVerified && (
                            <BadgeCheck
                              size={15}
                              className="fill-[#119DA4] text-white"
                            />
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-[#119DA4]">
                          {t.market.verifiedCreator} • {tr(selectedItem.sellerRole)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 border-t border-[#DCE6E4] bg-white/95 px-5 py-3.5 backdrop-blur-md">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6068]">
                    {t.market.localPickupPrice}
                  </p>
                  <p className="text-xl font-bold text-[#114B5F]">
                    <bdi dir="ltr">
                      {selectedItem.priceEgp}{" "}
                      <span className="text-xs font-semibold text-[#4A6068]">
                        EGP
                      </span>
                    </bdi>
                  </p>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleOpenContact}
                  className="flex-1 rounded-full bg-[#114B5F] px-5 py-3.5 text-center text-xs font-bold text-white shadow-[0_10px_24px_rgba(17,75,95,0.25)]"
                >
                  {t.market.requestSeller}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CONTACT SHEET */}
      <AnimatePresence>
        {showContactSheet && selectedItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setShowContactSheet(false)}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] rounded-t-[32px] bg-white p-6 shadow-2xl sm:rounded-[32px]"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#119DA4]">
                    {t.market.contactTitle}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-[#114B5F]">
                    {selectedItem.sellerName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContactSheet(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
                >
                  <X size={16} />
                </button>
              </div>

              <a
                href={`https://wa.me/${selectedItem.sellerWhatsapp}?text=${encodeURIComponent(pickupMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onShowToast("Opening WhatsApp")}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#49974E] py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(73,151,78,0.28)]"
              >
                <MessageCircle size={17} />
                <span>{t.market.whatsappBtn}</span>
              </a>

              <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-[#4A6068]">
                <span className="h-px flex-1 bg-[#DCE6E4]" />
                <span>{t.market.orInApp}</span>
                <span className="h-px flex-1 bg-[#DCE6E4]" />
              </div>

              <form onSubmit={handleSendInAppMessage} className="space-y-3">
                <textarea
                  rows={3}
                  value={pickupMessage}
                  onChange={(e) => setPickupMessage(e.target.value)}
                  className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3 text-xs leading-relaxed text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                />
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#114B5F] py-3 text-xs font-bold text-white"
                >
                  <Send size={14} />
                  <span>{t.market.sendProposal}</span>
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LIST RECYCLED ITEM DRAWER */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              transition={SPRING_SHEET}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[32px] bg-white p-6 shadow-2xl sm:rounded-[32px]"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#49974E]">
                    {t.market.title}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-[#114B5F]">
                    {t.market.listNewItem}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-3.5">
                <div>
                  <div className="relative flex aspect-[16/9] items-center justify-center overflow-hidden rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7]">
                    <img
                      src={newImage}
                      alt="Item preview"
                      className="h-full w-full object-cover"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-2.5 end-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#114B5F] shadow-sm"
                    >
                      <Upload size={12} />
                      <span>Upload Photo</span>
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {SAMPLE_LISTING_IMAGES.map((img) => (
                      <button
                        key={img.src}
                        type="button"
                        onClick={() => setNewImage(img.src)}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                          newImage === img.src
                            ? "bg-[#C9FFE2] text-[#114B5F]"
                            : "bg-[#F4F8F7] text-[#4A6068]"
                        }`}
                      >
                        {img.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                    Title
                  </label>
                  <input
                    required
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g., Upcycled Amber Bottle Desk Lamp"
                    className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5 text-sm text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                      Price (EGP)
                    </label>
                    <input
                      required
                      type="number"
                      min={10}
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5 text-sm text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                      {t.market.quantity}
                    </label>
                    <input
                      required
                      type="number"
                      min={1}
                      max={99}
                      value={newQty}
                      onChange={(e) => setNewQty(e.target.value)}
                      className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5 text-sm text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                      City / Area
                    </label>
                    <input
                      required
                      type="text"
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5 text-sm text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                      {t.market.category}
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(e.target.value as MarketItem["category"])
                      }
                      className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3 py-2.5 text-sm text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                    >
                      <option value="Organizers">Organizers</option>
                      <option value="Decor">Decor</option>
                      <option value="Fashion">Fashion</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                    Material &amp; Notes
                  </label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Briefly describe the salvaged material and dimensions…"
                    className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3 text-xs text-[#114B5F] focus:border-[#119DA4] focus:outline-none"
                  />
                </div>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  className="w-full rounded-full bg-[#49974E] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(73,151,78,0.28)]"
                >
                  {t.market.publishBtn}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </OverlayPortal>
    </div>
  );
}
