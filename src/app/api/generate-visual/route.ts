import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  hasRealisticAsset,
  hasSketchAsset,
} from "@/lib/conceptAssetManifest";
import {
  buildUsedOnlyMaterialSpec,
  getCatalogEntryBySlug,
} from "@/lib/ideaCatalog";
import {
  generateOrEditImage as generateOrEditImageCloudflare,
  ImageProviderError,
  type InputImageBlob,
} from "@/lib/imageProviders/cloudflareFlux2";
import {
  generateOrEditImageWithVertex,
  isVertexConfigured,
} from "@/lib/imageProviders/vertexNanoBanana";
import {
  applyStyleDna,
  ISOLATION_REALISTIC_SUFFIX,
  ZERO_TEXT_RULE,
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
  materialVisualSpec?: string;
  width?: number;
  height?: number;
  guidance?: number;
  seed?: number;
  /** Optional base64 data URLs for explicit editing OR passing the concept's own sketch */
  inputImages?: Array<{ base64: string; mimeType?: string; filename?: string }>;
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

/**
 * Loads ONLY that exact concept's OWN sketch `.webp` (when generating its matching
 * realistic finish) — NEVER an unrelated planter or sample photo!
 */
async function readOwnConceptSketch(
  slug: string,
  originUrl?: string
): Promise<InputImageBlob | null> {
  if (!slug || !hasSketchAsset(slug)) return null;
  const filename = `${slug}.webp`;
  try {
    const absPath = path.join(
      /*turbopackIgnore: true*/ process.cwd(),
      "public",
      "images",
      "concepts",
      "sketch",
      filename
    );
    const buf = await fs.readFile(absPath);
    return {
      data: new Uint8Array(buf),
      mimeType: "image/webp",
      filename,
    };
  } catch {
    if (!originUrl) return null;
    try {
      const publicUrl = new URL(`/images/concepts/sketch/${filename}`, originUrl);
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
    let materialVisualSpec = "";
    let itemsDetected: DetectedWasteItem[] = [];
    let width = 1024;
    let height = 768;
    let guidance: number = 5.0;
    let seed: number | undefined;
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
      materialVisualSpec = String(form.get("materialVisualSpec") ?? "").trim();
      const w = Number(form.get("width"));
      const h = Number(form.get("height"));
      if (Number.isFinite(w) && w >= 256 && w <= 1536) width = Math.round(w);
      if (Number.isFinite(h) && h >= 256 && h <= 1536) height = Math.round(h);
      const g = Number(form.get("guidance"));
      if (Number.isFinite(g) && g > 0) guidance = g;
      const s = Number(form.get("seed"));
      if (Number.isFinite(s)) seed = Math.round(s);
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
      materialVisualSpec = (body.materialVisualSpec ?? "").trim();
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

    const isExplicitEdit = inputImages.length > 0 && Boolean(customPrompt);

    // 1. STRICT LOCAL-FIRST CHECK (ZERO API WASTE)
    if (!isExplicitEdit && !bypassLocalCache && slug) {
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

    // 2. Build prompt with ZERO unrelated reference contamination
    const catalogEntry = getCatalogEntryBySlug(slug);
    let finalPrompt = customPrompt;

    if (!isExplicitEdit) {
      // STRICTLY use ONLY the materials required by this concept — never dump leftover photo inventory!
      const usedOnlySpec =
        materialVisualSpec ||
        (catalogEntry
          ? buildUsedOnlyMaterialSpec(catalogEntry.minMaterials, itemsDetected)
          : "");
      const specClause = usedOnlySpec
        ? ` ONLY depict these exact connected parts: ${usedOnlySpec}.`
        : "";
      if (catalogEntry && !customPrompt) {
        finalPrompt =
          (mode === "realistic"
            ? applyStyleDna(catalogEntry.realisticPrompt, "realistic")
            : catalogEntry.sketchPrompt) + specClause;
      } else if (customPrompt) {
        finalPrompt = applyStyleDna(customPrompt, mode) + specClause;
      } else {
        finalPrompt =
          applyStyleDna(
            projectTitle || "upcycled home organizer",
            mode
          ) + specClause;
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

    // 3. STRICT REFERENCE RULE:
    //    - NEVER attach any unrelated photo/planter for `sketch` text-to-image!
    //    - For `realistic`, ALWAYS attach THAT exact concept's OWN `sketch` image (either provided
    //      by the client or read from disk) and strictly lock geometry, count, and orientation.
    const finalInputImages: InputImageBlob[] = [...inputImages];
    if (!isExplicitEdit && mode === "realistic") {
      if (finalInputImages.length === 0) {
        const ownSketch = await readOwnConceptSketch(slug, req.url);
        if (ownSketch) {
          finalInputImages.push(ownSketch);
        }
      }
      if (finalInputImages.length > 0) {
        finalPrompt = `${ISOLATION_REALISTIC_SUFFIX} Match the reference sketch's exact structure, part count, orientation, open/cut openings, and placement. ${ZERO_TEXT_RULE}`;
      }
    }

    const genInput = {
      prompt: finalPrompt,
      mode,
      width,
      height,
      guidance,
      seed,
      inputImages: finalInputImages,
    };

    // 4. Primary: Google Cloud Vertex AI ($300 credits, hard 15s cap) -> Silent Fallback: Cloudflare Flux-2 (16s cap)
    let result;
    let vertexErrMessage = "";

    if (isVertexConfigured()) {
      try {
        result = await generateOrEditImageWithVertex({
          ...genInput,
          timeoutMs: 19000,
        });
      } catch (err) {
        vertexErrMessage = err instanceof Error ? err.message : String(err);
        console.warn(
          "[generate-visual] Vertex AI failed, falling back silently to Cloudflare Flux-2:",
          vertexErrMessage.slice(0, 180)
        );
      }
    }

    if (!result) {
      try {
        result = await generateOrEditImageCloudflare({
          ...genInput,
          timeoutMs: 16000,
        });
      } catch (cfErr) {
        if (cfErr instanceof ImageProviderError) {
          throw cfErr;
        }
        throw new ImageProviderError(
          vertexErrMessage || "Visual generation could not complete right now.",
          "UPSTREAM_ERROR",
          502
        );
      }
    }

    return NextResponse.json({
      source: result.provider,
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
      isEdit: isExplicitEdit,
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
