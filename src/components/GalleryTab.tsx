"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  Heart,
  ImagePlus,
  MessageCircle,
  Plus,
  Send,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CameraCaptureModal } from "@/components/CameraCaptureModal";
import { SmartImage } from "@/components/SmartImage";
import {
  addGalleryComment,
  createGalleryPost,
  GALLERY_PRESET_TAGS,
  GALLERY_TAG_LABELS_AR,
  type GalleryPost,
  INITIAL_GALLERY_POSTS,
  loadGalleryPosts,
  sanitizeGalleryTag,
  toggleGalleryLike,
} from "@/lib/gallery/galleryService";
import type { AppLanguage } from "@/lib/i18n";
import { OverlayPortal, useRegisterOverlay } from "@/lib/modalContext";
import { SPRING_SHEET, SPRING_UI } from "@/lib/motion";
import { useAutoTranslateList } from "@/lib/translateClient";

interface GalleryTabProps {
  displayName: string;
  onShowToast: (msg: string) => void;
  lang: AppLanguage;
}

function compressPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error("Could not read photo."));
    reader.readAsDataURL(file);
  });
}

export function GalleryTab({ displayName, onShowToast, lang }: GalleryTabProps) {
  const [posts, setPosts] = useState<GalleryPost[]>(INITIAL_GALLERY_POSTS);
  const [activeTag, setActiveTag] = useState<string>("All");
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState("");

  // Share Build modal state
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [shareImage, setShareImage] = useState<string>("");
  const [shareTitle, setShareTitle] = useState("");
  const [shareDesc, setShareDesc] = useState("");
  const [shareTags, setShareTags] = useState<string[]>(["Desk Setup"]);
  const [customTagInput, setCustomTagInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useRegisterOverlay(Boolean(selectedPostId) || showShareModal || showCameraModal);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setPosts(loadGalleryPosts());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const availableTags = useMemo(() => {
    const set = new Set<string>(GALLERY_PRESET_TAGS);
    for (const post of posts) {
      for (const tag of post.tags) {
        const clean = sanitizeGalleryTag(tag);
        if (clean) set.add(clean);
      }
    }
    return Array.from(set);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    if (activeTag === "All") return posts;
    const needle = activeTag.toLowerCase();
    return posts.filter((post) =>
      post.tags.some((t) => t.toLowerCase() === needle)
    );
  }, [posts, activeTag]);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) ?? null,
    [posts, selectedPostId]
  );

  const translatableTexts = useMemo(
    () => [
      ...posts.flatMap((p) => [
        p.title,
        p.description,
        p.author,
        p.createdAt,
        ...p.tags,
        ...p.comments.flatMap((c) => [c.author, c.text, c.createdAt]),
      ]),
    ],
    [posts]
  );
  const { tr } = useAutoTranslateList(translatableTexts, lang);

  const tagLabel = useCallback(
    (tag: string) => {
      if (lang === "ar") {
        return GALLERY_TAG_LABELS_AR[tag] || tr(tag);
      }
      return tag;
    },
    [lang, tr]
  );

  const handleToggleLike = (postId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPosts(toggleGalleryLike(postId));
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !commentInput.trim()) return;
    const updated = addGalleryComment(
      selectedPost.id,
      displayName || "Circular Maker",
      commentInput
    );
    setPosts(updated);
    setCommentInput("");
    onShowToast(lang === "ar" ? "تم نشر تعليقك" : "Comment posted");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressPhotoFile(file);
      setShareImage(compressed);
    } catch {
      onShowToast(
        lang === "ar" ? "تعذر قراءة الصورة" : "Could not read selected photo"
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleToggleShareTag = (tag: string) => {
    setShareTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleAddCustomTag = () => {
    const clean = sanitizeGalleryTag(customTagInput);
    if (!clean || clean.toLowerCase() === "all") return;
    setShareTags((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomTagInput("");
  };

  const handleShareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareImage) {
      onShowToast(
        lang === "ar"
          ? "التقط أو ارفع صورة أولاً"
          : "Please upload or capture a photo first"
      );
      return;
    }
    if (!shareTitle.trim()) return;

    const updated = createGalleryPost({
      title: shareTitle.trim(),
      description: shareDesc.trim() || undefined,
      imageUrl: shareImage,
      tags: shareTags,
      author: displayName || "Circular Maker",
    });
    setPosts(updated);
    setActiveTag("All");
    setShareImage("");
    setShareTitle("");
    setShareDesc("");
    setShareTags(["Desk Setup"]);
    setCustomTagInput("");
    setShowShareModal(false);
    onShowToast(
      lang === "ar"
        ? "تمت مشاركة عملك في المعرض!"
        : "Your build is now live in Gallery!"
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Row with compact + Share button */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-xl font-semibold text-[#114B5F]">
            {lang === "ar" ? "معرض الأعمال" : "Community Gallery"}
          </h2>
          <p className="mt-0.5 text-xs text-[#4A6068]">
            {lang === "ar"
              ? "استلهم من مشاريع حقيقية وشارك إبداعك"
              : "Real upcycled builds shared by makers"}
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => setShowShareModal(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#114B5F] px-3.5 py-2 text-xs font-bold text-[#C9FFE2] shadow-[0_8px_20px_rgba(17,75,95,0.18)]"
        >
          <Plus size={14} strokeWidth={2.4} />
          <span>{lang === "ar" ? "مشاركة" : "Share"}</span>
        </motion.button>
      </div>

      {/* Horizontal Scrollable Tag Filter Bar */}
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {availableTags.map((tag) => {
          const active = activeTag === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={`relative shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-colors ${
                active
                  ? "text-[#114B5F]"
                  : "border border-[#DCE6E4] bg-white text-[#4A6068]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="gallery-tag-pill"
                  transition={SPRING_UI}
                  className="absolute inset-0 rounded-full bg-[#C9FFE2]"
                />
              )}
              <span className="relative z-10">{tagLabel(tag)}</span>
            </button>
          );
        })}
      </div>

      {/* Minimal Pinterest-Style Masonry Grid */}
      {filteredPosts.length === 0 ? (
        <div className="rounded-3xl border border-[#DCE6E4] bg-white p-8 text-center">
          <p className="text-sm font-bold text-[#114B5F]">
            {lang === "ar"
              ? "لا توجد أعمال تحت هذا الوسم بعد"
              : "No builds under this tag yet"}
          </p>
          <button
            type="button"
            onClick={() => setActiveTag("All")}
            className="mt-3 rounded-full bg-[#C9FFE2] px-4 py-2 text-xs font-bold text-[#114B5F]"
          >
            {lang === "ar" ? "عرض الكل" : "Show All"}
          </button>
        </div>
      ) : (
        <div className="columns-2 gap-3 md:columns-3 lg:columns-4">
          {filteredPosts.map((post, idx) => (
            <motion.article
              key={post.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.2) }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setSelectedPostId(post.id)}
              className="group relative mb-3 break-inside-avoid cursor-pointer overflow-hidden rounded-2xl border border-[#DCE6E4] bg-white shadow-[0_6px_22px_rgba(17,75,95,0.08)]"
            >
              <div className={`relative w-full ${post.aspectClass} bg-[#F4F8F7]`}>
                <SmartImage
                  src={post.imageUrl}
                  alt={tr(post.title)}
                  priority={idx < 4}
                />
                {/* Minimal dark vignette strictly for tiny heart + like count overlay */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
                <button
                  type="button"
                  onClick={(e) => handleToggleLike(post.id, e)}
                  aria-label={post.likedByMe ? "Unlike build" : "Like build"}
                  className="absolute bottom-2 end-2 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm transition-transform hover:scale-105"
                >
                  <Heart
                    size={11}
                    className={
                      post.likedByMe
                        ? "fill-rose-400 text-rose-400"
                        : "text-white"
                    }
                  />
                  <bdi dir="ltr">{post.likes}</bdi>
                </button>
              </div>
              <p className="truncate px-2.5 py-2 text-[11px] font-semibold text-[#114B5F]">
                {tr(post.title)}
              </p>
            </motion.article>
          ))}
        </div>
      )}

      {/* Post Detail Bottom Sheet (hides BottomNav via OverlayPortal + useRegisterOverlay) */}
      <OverlayPortal>
        <AnimatePresence>
          {selectedPost && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedPostId(null)}
              className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            >
              <motion.div
                dir={lang === "ar" ? "rtl" : "ltr"}
                initial={{ y: 44, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 44, opacity: 0 }}
                transition={SPRING_SHEET}
                onClick={(e) => e.stopPropagation()}
                className="no-scrollbar flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[32px] bg-white shadow-2xl sm:rounded-[32px]"
              >
                <div className="no-scrollbar flex-1 overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                  {/* High-res Hero Photo */}
                  <div className="relative aspect-[4/3] w-full bg-[#F4F8F7]">
                    <SmartImage
                      src={selectedPost.imageUrl}
                      alt={tr(selectedPost.title)}
                      priority
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedPostId(null)}
                      aria-label="Close post"
                      className="absolute end-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#114B5F] shadow-sm"
                    >
                      <X size={17} />
                    </button>
                  </div>

                  <div className="space-y-4 p-5">
                    {/* Title + Author + Like */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-xl font-semibold leading-snug text-[#114B5F]">
                          {tr(selectedPost.title)}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-medium text-[#4A6068]">
                          {tr(selectedPost.author)} • {tr(selectedPost.createdAt)}
                        </p>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => handleToggleLike(selectedPost.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                          selectedPost.likedByMe
                            ? "border-rose-200 bg-rose-50 text-rose-600"
                            : "border-[#DCE6E4] bg-[#F4F8F7] text-[#114B5F]"
                        }`}
                      >
                        <Heart
                          size={14}
                          className={
                            selectedPost.likedByMe
                              ? "fill-rose-500 text-rose-500"
                              : ""
                          }
                        />
                        <bdi dir="ltr">{selectedPost.likes}</bdi>
                      </motion.button>
                    </div>

                    {/* Optional Description (hidden if author didn't write one) */}
                    {selectedPost.description && (
                      <p className="text-xs leading-relaxed text-[#4A6068]">
                        {tr(selectedPost.description)}
                      </p>
                    )}

                    {/* Clickable Tag Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPost.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setActiveTag(tag);
                            setSelectedPostId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-2.5 py-1 text-[10px] font-bold text-[#114B5F]"
                        >
                          <Tag size={10} className="text-[#49974E]" />
                          <span>{tagLabel(tag)}</span>
                        </button>
                      ))}
                    </div>

                    {/* Comments Section */}
                    <div className="border-t border-[#DCE6E4] pt-4">
                      <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-[#114B5F]">
                        <MessageCircle size={14} className="text-[#119DA4]" />
                        <span>
                          {lang === "ar" ? "التعليقات" : "Comments"} (
                          <bdi dir="ltr">{selectedPost.comments.length}</bdi>)
                        </span>
                      </div>

                      {selectedPost.comments.length === 0 ? (
                        <p className="rounded-2xl bg-[#F4F8F7] px-3.5 py-3 text-center text-[11px] text-[#4A6068]">
                          {lang === "ar"
                            ? "كن أول من يكتب تعليقاً!"
                            : "Be the first to leave a comment!"}
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedPost.comments.map((comment) => (
                            <div
                              key={comment.id}
                              className="rounded-2xl bg-[#F4F8F7] px-3.5 py-2.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-bold text-[#114B5F]">
                                  {tr(comment.author)}
                                </span>
                                <span className="text-[#4A6068]">
                                  {tr(comment.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-[#4A6068]">
                                {tr(comment.text)}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <form
                        onSubmit={handleAddComment}
                        className="mt-3 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          placeholder={
                            lang === "ar"
                              ? "اكتب تعليقك…"
                              : "Write a comment…"
                          }
                          className="min-w-0 flex-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!commentInput.trim()}
                          aria-label="Post comment"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#119DA4] text-white disabled:opacity-45"
                        >
                          <Send size={14} />
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Share Build Modal */}
        <AnimatePresence>
          {showShareModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowShareModal(false)}
              className="fixed inset-0 z-[105] flex items-end justify-center bg-[#114B5F]/45 backdrop-blur-md sm:items-center sm:p-4"
            >
              <motion.div
                dir={lang === "ar" ? "rtl" : "ltr"}
                initial={{ y: 44, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 44, opacity: 0 }}
                transition={SPRING_SHEET}
                onClick={(e) => e.stopPropagation()}
                className="no-scrollbar max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[32px] bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[32px] sm:pb-6"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#119DA4]">
                      {lang === "ar" ? "المعرض" : "Gallery"}
                    </span>
                    <h3 className="font-serif text-xl font-semibold text-[#114B5F]">
                      {lang === "ar" ? "شارك عملك" : "Share Build"}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowShareModal(false)}
                    aria-label="Close share modal"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F8F7] text-[#4A6068]"
                  >
                    <X size={16} />
                  </button>
                </div>

                <form onSubmit={handleShareSubmit} className="space-y-4">
                  {/* Photo Upload / Use Camera */}
                  <div className="space-y-2.5">
                    <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#119DA4]/45 bg-[#F4F8F7]">
                      {shareImage ? (
                        <>
                          <img
                            src={shareImage}
                            alt="Build preview"
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setShareImage("")}
                            aria-label="Remove preview"
                            className="absolute end-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white"
                          >
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-center text-[#4A6068]">
                          <ImagePlus size={26} className="text-[#119DA4]" />
                          <p className="text-xs font-semibold">
                            {lang === "ar"
                              ? "أضف صورة لعملك المنفذ"
                              : "Add a photo of your finished build"}
                          </p>
                        </div>
                      )}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCameraModal(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#114B5F] py-2.5 text-xs font-bold text-[#C9FFE2]"
                      >
                        <Camera size={14} />
                        <span>{lang === "ar" ? "استخدم الكاميرا" : "Use Camera"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] py-2.5 text-xs font-bold text-[#114B5F]"
                      >
                        <Upload size={14} className="text-[#119DA4]" />
                        <span>{lang === "ar" ? "رفع صورة" : "Upload Photo"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Title (required) */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                      {lang === "ar" ? "العنوان *" : "Title *"}
                    </label>
                    <input
                      required
                      type="text"
                      value={shareTitle}
                      onChange={(e) => setShareTitle(e.target.value)}
                      placeholder={
                        lang === "ar"
                          ? "مثال: حامل مكتب من الكرتون"
                          : "e.g., Slotted Kraft Desk Stand"
                      }
                      className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2.5 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
                    />
                  </div>

                  {/* Description (optional) */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#114B5F]">
                      {lang === "ar" ? "الوصف (اختياري)" : "Description (optional)"}
                    </label>
                    <textarea
                      rows={2}
                      value={shareDesc}
                      onChange={(e) => setShareDesc(e.target.value)}
                      placeholder={
                        lang === "ar"
                          ? "كيف صنعتها أو أي نصيحة سريعة؟"
                          : "Any tips or materials you used?"
                      }
                      className="w-full rounded-2xl border border-[#DCE6E4] bg-[#F4F8F7] p-3 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
                    />
                  </div>

                  {/* Tags Selector */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#114B5F]">
                      {lang === "ar" ? "الوسوم" : "Tags"}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {GALLERY_PRESET_TAGS.filter((t) => t !== "All").map((tag) => {
                        const active = shareTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleShareTag(tag)}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                              active
                                ? "bg-[#C9FFE2] text-[#114B5F] ring-1 ring-[#119DA4]"
                                : "border border-[#DCE6E4] bg-[#F4F8F7] text-[#4A6068]"
                            }`}
                          >
                            {tagLabel(tag)}
                          </button>
                        );
                      })}
                      {shareTags
                        .filter((t) => !(GALLERY_PRESET_TAGS as readonly string[]).includes(t))
                        .map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleShareTag(tag)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#C9FFE2] px-3 py-1 text-[11px] font-bold text-[#114B5F]"
                          >
                            <span>{tag}</span>
                            <X size={10} />
                          </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customTagInput}
                        onChange={(e) => setCustomTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomTag();
                          }
                        }}
                        placeholder={
                          lang === "ar" ? "أضف وسماً مخصصاً…" : "Add custom tag…"
                        }
                        className="min-w-0 flex-1 rounded-full border border-[#DCE6E4] bg-[#F4F8F7] px-3.5 py-2 text-xs text-[#114B5F] placeholder:text-[#4A6068]/70 focus:border-[#119DA4] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTag}
                        className="rounded-full bg-[#119DA4] px-3.5 py-2 text-[11px] font-bold text-white"
                      >
                        {lang === "ar" ? "+ إضافة" : "+ Add"}
                      </button>
                    </div>
                  </div>

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    className="w-full rounded-full bg-[#49974E] py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(73,151,78,0.28)]"
                  >
                    {lang === "ar" ? "نشر في المعرض" : "Publish to Gallery"}
                  </motion.button>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </OverlayPortal>

      <CameraCaptureModal
        open={showCameraModal}
        title={lang === "ar" ? "التقط صورة عملك" : "Capture Your Build"}
        framingHint={
          lang === "ar"
            ? "صوّر العمل في إضاءة واضحة"
            : "Frame your finished build in good light"
        }
        onCapture={(dataUrl) => {
          setShareImage(dataUrl);
          setShowCameraModal(false);
        }}
        onFallbackUpload={() => fileInputRef.current?.click()}
        onClose={() => setShowCameraModal(false)}
        lang={lang}
      />
    </div>
  );
}
