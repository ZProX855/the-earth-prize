/**
 * Client-side Gallery service backed by localStorage (`scrapie_gallery_posts_v1`).
 * Clean service boundary so swapping to Supabase tables/storage later requires
 * zero refactor in GalleryTab.tsx.
 */

export const GALLERY_STORAGE_KEY = "scrapie_gallery_posts_v1";

export const GALLERY_PRESET_TAGS = [
  "All",
  "Desk Setup",
  "Planters",
  "Lighting",
  "Storage",
  "Decor",
  "Cardboard",
  "PET Bottle",
  "Glass",
] as const;

export const GALLERY_TAG_LABELS_AR: Record<string, string> = {
  All: "الكل",
  "Desk Setup": "تنظيم المكتب",
  Planters: "أصص نباتات",
  Lighting: "إضاءة",
  Storage: "تخزين",
  Decor: "ديكور",
  Cardboard: "كرتون",
  "PET Bottle": "زجاجة بلاستيك",
  Glass: "زجاج",
};

export interface GalleryComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface GalleryPost {
  id: string;
  title: string;
  description?: string;
  imageUrl: string;
  tags: string[];
  author: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  comments: GalleryComment[];
  aspectClass: string;
}

export function sanitizeGalleryTag(raw: string): string {
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 28)
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const INITIAL_GALLERY_POSTS: GalleryPost[] = [
  {
    id: "gal-1",
    title: "A-Frame Kraft Headphone Stand",
    description:
      "Cut from two overlapping shipping box flaps and finished with matte folded edge tabs. Holds heavy over-ear headphones rock-solid.",
    imageUrl: "/images/concepts/realistic/cardboard-headphone-stand.webp",
    tags: ["Desk Setup", "Cardboard"],
    author: "Omar Hassan",
    createdAt: "2h ago",
    likes: 42,
    likedByMe: false,
    aspectClass: "aspect-[3/4]",
    comments: [
      {
        id: "c-101",
        author: "Salma N.",
        text: "So clean! Looks like a boutique studio piece.",
        createdAt: "1h ago",
      },
      {
        id: "c-102",
        author: "Youssef M.",
        text: "Did you double-layer the top saddle?",
        createdAt: "35m ago",
      },
    ],
  },
  {
    id: "gal-2",
    title: "Self-Watering Basil Herb Planter",
    description:
      "Clear ribbed bottle cut neatly in half with a cotton cloth strip wick through the cap and jute twine wrap around the base.",
    imageUrl: "/images/concepts/realistic/pet-self-watering-planter.webp",
    tags: ["Planters", "PET Bottle"],
    author: "Mariam Adel",
    createdAt: "5h ago",
    likes: 68,
    likedByMe: true,
    aspectClass: "aspect-square",
    comments: [
      {
        id: "c-201",
        author: "Nour E.",
        text: "Mine kept fresh mint happy for two whole weeks!",
        createdAt: "3h ago",
      },
    ],
  },
  {
    id: "gal-3",
    title: "Emerald Bottle Table Lamp",
    description:
      "Reclaimed glass bottle fitted with a cool warm LED bulb and linen shade for my reading corner.",
    imageUrl: "/images/market-glass-lamp.jpg",
    tags: ["Lighting", "Glass", "Decor"],
    author: "Karim Tarek",
    createdAt: "Yesterday",
    likes: 94,
    likedByMe: false,
    aspectClass: "aspect-[4/5]",
    comments: [
      {
        id: "c-301",
        author: "Hana S.",
        text: "That glow against the wall is gorgeous.",
        createdAt: "18h ago",
      },
    ],
  },
  {
    id: "gal-4",
    title: "Vented Interlocking Laptop Riser",
    description:
      "Built using five interlocking kraft panels with zero glue. Keeps my laptop cool all afternoon.",
    imageUrl: "/images/concepts/realistic/cardboard-laptop-riser.webp",
    tags: ["Desk Setup", "Cardboard", "Storage"],
    author: "Ziad Fathy",
    createdAt: "2 days ago",
    likes: 51,
    likedByMe: false,
    aspectClass: "aspect-[4/3]",
    comments: [],
  },
  {
    id: "gal-5",
    title: "Hanging Balcony Bottle Planter",
    imageUrl: "/images/concepts/realistic/pet-hanging-planter.webp",
    tags: ["Planters", "PET Bottle", "Decor"],
    author: "Laila Mostafa",
    createdAt: "2 days ago",
    likes: 37,
    likedByMe: false,
    aspectClass: "aspect-[3/4]",
    comments: [
      {
        id: "c-501",
        author: "Dina A.",
        text: "Love how simple the rope knots are.",
        createdAt: "1 day ago",
      },
    ],
  },
  {
    id: "gal-6",
    title: "Mini Geometric Kraft Wall Shelf",
    description:
      "Triangular gusset supports hold lightweight desk accessories and framed notes neatly off the table.",
    imageUrl: "/images/concepts/realistic/cardboard-wall-shelf-mini.webp",
    tags: ["Storage", "Cardboard", "Decor"],
    author: "Tamer Samir",
    createdAt: "3 days ago",
    likes: 29,
    likedByMe: false,
    aspectClass: "aspect-[4/3]",
    comments: [],
  },
  {
    id: "gal-7",
    title: "Honeycomb Bottle Cap Coaster",
    description:
      "Sorted blue, teal, and white caps pressed flat into a sturdy geometric mug pad.",
    imageUrl: "/images/concepts/realistic/cap-mosaic-coaster.webp",
    tags: ["Decor", "PET Bottle"],
    author: "Rana Khaled",
    createdAt: "4 days ago",
    likes: 63,
    likedByMe: false,
    aspectClass: "aspect-square",
    comments: [
      {
        id: "c-701",
        author: "Ali R.",
        text: "The color gradient looks awesome!",
        createdAt: "3 days ago",
      },
    ],
  },
  {
    id: "gal-8",
    title: "Mediterranean Glass Vase Trio",
    imageUrl: "/images/market-glass-vases.jpg",
    tags: ["Decor", "Glass"],
    author: "Farida Younes",
    createdAt: "5 days ago",
    likes: 82,
    likedByMe: false,
    aspectClass: "aspect-[4/5]",
    comments: [],
  },
];

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadGalleryPosts(): GalleryPost[] {
  if (!canUseStorage()) return INITIAL_GALLERY_POSTS;
  try {
    const raw = window.localStorage.getItem(GALLERY_STORAGE_KEY);
    if (!raw) return INITIAL_GALLERY_POSTS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return INITIAL_GALLERY_POSTS;
    }
    return parsed.filter(
      (item): item is GalleryPost =>
        Boolean(item && typeof item.id === "string" && typeof item.imageUrl === "string")
    );
  } catch {
    return INITIAL_GALLERY_POSTS;
  }
}

export function saveGalleryPosts(posts: GalleryPost[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(posts.slice(0, 60)));
  } catch {
    // Ignore localStorage quota issues gracefully
  }
}

export function createGalleryPost(input: {
  title: string;
  description?: string;
  imageUrl: string;
  tags: string[];
  author: string;
}): GalleryPost[] {
  const existing = loadGalleryPosts();
  const cleanTags = Array.from(
    new Set(
      input.tags
        .map(sanitizeGalleryTag)
        .filter((tag) => tag.length > 0 && tag.toLowerCase() !== "all")
    )
  );
  const aspects = ["aspect-[4/5]", "aspect-square", "aspect-[3/4]", "aspect-[4/3]"];
  const newPost: GalleryPost = {
    id: `gal-user-${Date.now()}`,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    imageUrl: input.imageUrl,
    tags: cleanTags.length > 0 ? cleanTags : ["Decor"],
    author: input.author.trim() || "Circular Maker",
    createdAt: "Just now",
    likes: 0,
    likedByMe: false,
    comments: [],
    aspectClass: aspects[existing.length % aspects.length],
  };
  const next = [newPost, ...existing];
  saveGalleryPosts(next);
  return next;
}

export function toggleGalleryLike(postId: string): GalleryPost[] {
  const next = loadGalleryPosts().map((post) => {
    if (post.id !== postId) return post;
    const nextLiked = !post.likedByMe;
    return {
      ...post,
      likedByMe: nextLiked,
      likes: Math.max(0, post.likes + (nextLiked ? 1 : -1)),
    };
  });
  saveGalleryPosts(next);
  return next;
}

export function addGalleryComment(
  postId: string,
  author: string,
  text: string
): GalleryPost[] {
  const cleanText = text.trim();
  if (!cleanText) return loadGalleryPosts();
  const next = loadGalleryPosts().map((post) => {
    if (post.id !== postId) return post;
    return {
      ...post,
      comments: [
        ...post.comments,
        {
          id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          author: author.trim() || "Circular Maker",
          text: cleanText,
          createdAt: "Just now",
        },
      ],
    };
  });
  saveGalleryPosts(next);
  return next;
}
