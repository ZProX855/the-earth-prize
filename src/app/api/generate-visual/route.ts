import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  hasRealisticAsset,
  hasSketchAsset,
} from "@/lib/conceptAssetManifest";
import { getCatalogEntryBySlug } from "@/lib/ideaCatalog";
import {
  generateOrEditImage,
  ImageProviderError,
  type InputImageBlob,
} from "@/lib/imageProviders/cloudflareFlux2";
import {
  applyStyleDna,
  pickCanonicalReferencePath,
  type VisualMode,
} from "@/lib/styleReferences";
import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

export const maxDuration = 60;

interface JsonVisualRequest {
  slug?: string;
  mode?: VisualMode;
  prompt?: string;
  projectTitle?: string;
  visualArchetype?: VisualArchetype;
  itemsDetected?: DetectedWasteItem[];
  width?: number;
  height?: number;
  guidance?: number;
  seed?: number;
  useStyleReference?: boolean;
  /** Optional base64 data URLs for image-to-image editing (`input_image_0`..`input_image_3`) */
  inputImages?: Array<{ base64: string; mimeType?: string; filename?: string }>;
  /** Bypass local asset cache only when explicitly running a fresh edit or test */
  bypassLocalCache?: boolean;
}

function parseDataUrlToBytes(
  raw: string,
  fallbackMime = "image/png"
): { data: Uint8Array; mimeType: string } {
  const match = raw.match(/^data:([^;]+);base64,(.+)$/i);
  const mimeType = match?.[1] || fallbackMime;
  const b64 = (match?.[2] || raw).trim();
  const buf = Buffer.from(b64, "base64");
  return { data: new Uint8Array(buf), mimeType };
}

async function readCanonicalReference(
  mode: VisualMode,
  hintText: string,
  originUrl?: string
): Promise<InputImageBlob | null> {
  const relPath = pickCanonicalReferencePath(mode, hintText);
  const filename = path.basename(relPath);
  try {
    const absPath = path.join(
      /*turbopackIgnore: true*/ process.cwd(),
      "public",
      "images",
      "concepts",
      mode,
      filename
    );
    const buf = await fs.readFile(absPath);
    return {
      data: new Uint8Array(buf),
      mimeType: "image/webp",
      filename,
    };
  } catch {
    // Fallback over HTTP on Vercel Serverless when public/ assets are served from CDN
    if (!originUrl) return null;
    try {
      const publicUrl = new URL(`/images/concepts/${mode}/${filename}`, originUrl);
      const res = await fetch(publicUrl.toString());
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      return {
        data: new Uint8Array(buf),
        mimeType: "image/webp",
        filename,
      };
    } catch {
      return null;
    }
  }
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let slug = "";
    let mode: VisualMode = "sketch";
    let customPrompt = "";
    let projectTitle = "";
    let itemsDetected: DetectedWasteItem[] = [];
    let width = 1024;
    let height = 768;
    let guidance: number = 5.0;
    let seed: number | undefined;
    let useStyleReference = true;
    let bypassLocalCache = false;
    const inputImages: InputImageBlob[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      slug = String(form.get("slug") ?? "").trim().toLowerCase();
      mode =
        String(form.get("mode") ?? "sketch").toLowerCase() === "realistic"
          ? "realistic"
          : "sketch";
      customPrompt = String(form.get("prompt") ?? "").trim();
      projectTitle = String(form.get("projectTitle") ?? "").trim();
      const w = Number(form.get("width"));
      const h = Number(form.get("height"));
      if (Number.isFinite(w) && w >= 256 && w <= 1536) width = Math.round(w);
      if (Number.isFinite(h) && h >= 256 && h <= 1536) height = Math.round(h);
      const g = Number(form.get("guidance"));
      if (Number.isFinite(g) && g > 0) guidance = g;
      const s = Number(form.get("seed"));
      if (Number.isFinite(s)) seed = Math.round(s);
      useStyleReference = form.get("useStyleReference") !== "false";
      bypassLocalCache = form.get("bypassLocalCache") === "true";

      for (let i = 0; i < 4; i++) {
        const entry = form.get(`input_image_${i}`);
        if (entry instanceof Blob && entry.size > 0) {
          const buf = Buffer.from(await entry.arrayBuffer());
          inputImages.push({
            data: new Uint8Array(buf),
            mimeType: entry.type || "image/png",
            filename:
              entry instanceof File ? entry.name : `input_image_${i}.png`,
          });
        }
      }
    } else {
      const body = (await req.json()) as JsonVisualRequest;
      slug = (body.slug ?? "").trim().toLowerCase();
      mode = body.mode === "realistic" ? "realistic" : "sketch";
      customPrompt = (body.prompt ?? "").trim();
      projectTitle = (body.projectTitle ?? "").trim();
      itemsDetected = Array.isArray(body.itemsDetected) ? body.itemsDetected : [];
      if (
        typeof body.width === "number" &&
        body.width >= 256 &&
        body.width <= 1536
      ) {
        width = Math.round(body.width);
      }
      if (
        typeof body.height === "number" &&
        body.height >= 256 &&
        body.height <= 1536
      ) {
        height = Math.round(body.height);
      }
      if (typeof body.guidance === "number" && Number.isFinite(body.guidance)) {
        guidance = body.guidance;
      }
      if (typeof body.seed === "number" && Number.isFinite(body.seed)) {
        seed = Math.round(body.seed);
      }
      useStyleReference = body.useStyleReference !== false;
      bypassLocalCache = Boolean(body.bypassLocalCache);

      if (Array.isArray(body.inputImages)) {
        for (const item of body.inputImages.slice(0, 4)) {
          if (!item?.base64) continue;
          const parsed = parseDataUrlToBytes(item.base64, item.mimeType);
          if (parsed.data.byteLength > 0) {
            inputImages.push({
              data: parsed.data,
              mimeType: parsed.mimeType,
              filename: item.filename,
            });
          }
        }
      }
    }

    const isEditMode = inputImages.length > 0;

    // 1. STRICT LOCAL-FIRST CHECK (ZERO API WASTE)
    if (!isEditMode && !bypassLocalCache && slug) {
      const existsLocally =
        mode === "realistic" ? hasRealisticAsset(slug) : hasSketchAsset(slug);
      if (existsLocally) {
        return NextResponse.json({
          source: "local",
          fallback: false,
          imageUrl: `/images/concepts/${mode}/${slug}.webp`,
          slug,
          mode,
          width: 1024,
          height: 768,
        });
      }
    }

    // 2. Build final prompt strictly preserving approved Style DNA for catalog generations
    const catalogEntry = getCatalogEntryBySlug(slug);
    let finalPrompt = customPrompt;

    if (!isEditMode) {
      if (catalogEntry && !customPrompt) {
        finalPrompt =
          mode === "realistic"
            ? catalogEntry.realisticPrompt
            : catalogEntry.sketchPrompt;
      } else if (customPrompt) {
        finalPrompt = applyStyleDna(customPrompt, mode);
      } else {
        const materials =
          itemsDetected.length > 0
            ? itemsDetected
                .map((i) => `${i.quantity ?? 1} ${i.label} (${i.material})`)
                .join(", ")
            : "recycled household materials";
        finalPrompt = applyStyleDna(
          `${projectTitle || "upcycled home organizer"} crafted cleanly from ${materials}`,
          mode
        );
      }
    } else if (!finalPrompt) {
      return NextResponse.json(
        {
          error: "Please provide an edit instruction prompt.",
          fallback: true,
        },
        { status: 400 }
      );
    }

    // 3. Always attach canonical local material-family reference as input_image_0 for style fidelity
    const finalInputImages: InputImageBlob[] = [...inputImages];
    if (!isEditMode && useStyleReference && finalInputImages.length === 0) {
      const materialHint = [
        catalogEntry?.group || "",
        slug,
        projectTitle,
        ...itemsDetected.map((i) => `${i.material} ${i.label}`),
      ].join(" ");
      const refBlob = await readCanonicalReference(mode, materialHint, req.url);
      if (refBlob) finalInputImages.push(refBlob);
    }

    const result = await generateOrEditImage({
      prompt: finalPrompt,
      mode,
      width,
      height,
      guidance,
      seed,
      inputImages: finalInputImages,
    });

    return NextResponse.json({
      source: "cloudflare",
      fallback: false,
      imageDataUrl: result.imageDataUrl,
      imageUrl: result.imageDataUrl,
      mimeType: result.mimeType,
      provider: result.provider,
      model: result.model,
      width: result.width,
      height: result.height,
      slug: slug || undefined,
      mode,
      isEdit: isEditMode,
    });
  } catch (err) {
    if (err instanceof ImageProviderError) {
      return NextResponse.json(
        {
          fallback: true,
          code: err.code,
          error: err.message,
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        fallback: true,
        error: "Could not render visual preview right now. Please try again.",
      },
      { status: 502 }
    );
  }
}
