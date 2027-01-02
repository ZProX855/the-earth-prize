import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  resolveLocalAssetSlug,
} from "@/lib/conceptAssetManifest";
import {
  buildUsedOnlyMaterialSpec,
  getCatalogEntryBySlug,
} from "@/lib/ideaCatalog";
import {
  ImageProviderError,
  type InputImageBlob,
  type ImageResult,
} from "@/lib/imageProviders/cloudflareFlux2";
import {
  generateOrEditImageWithVertex,
  isVertexConfigured,
  sanitizeClientImageError,
} from "@/lib/imageProviders/vertexNanoBanana";
import { critiqueGeneratedImage } from "@/lib/qa/imageCritic";
import { formatLearningPromptBlock } from "@/lib/qa/learningLoop";
import {
  buildLockedPartSpec,
  SKILL_STRICT_NEGATIVE_CONSTRAINTS,
  SKILL_ZERO_TEXT_RULE,
} from "@/lib/skills/circularEngineeringSkill";
import {
  applyStyleDna,
  ISOLATION_REALISTIC_SUFFIX,
  type VisualMode,
} from "@/lib/styleReferences";
import type {
  DetectedWasteItem,
  StructuralMechanics,
  VisualArchetype,
} from "@/types/studio";

export const maxDuration = 60;

interface JsonVisualRequest {
  slug?: string;
  mode?: VisualMode;
  prompt?: string;
  description?: string;
  projectTitle?: string;
  visualArchetype?: VisualArchetype;
  itemsDetected?: DetectedWasteItem[];
  materialVisualSpec?: string;
  detailedVisualSpec?: string;
  width?: number;
  height?: number;
  guidance?: number;
  seed?: number;
  /** Optional base64 data URLs for explicit editing OR passing the concept's own sketch */
  inputImages?: Array<{ base64: string; mimeType?: string; filename?: string }>;
  /** Exact user-uploaded photo compressed to <=800-1024px JPEG for strict visual reference fidelity */
  userUploadedImage?: string;
  structuralMechanics?: StructuralMechanics;
  bypassLocalCache?: boolean;
  learnedRules?: string[];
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
  slugOrTitle: string,
  originUrl?: string
): Promise<InputImageBlob | null> {
  const matchedSlug = resolveLocalAssetSlug(slugOrTitle, "sketch");
  if (!matchedSlug) return null;
  const filename = `${matchedSlug}.webp`;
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
    let description = "";
    let projectTitle = "";
    let materialVisualSpec = "";
    let detailedVisualSpec = "";
    let itemsDetected: DetectedWasteItem[] = [];
    let width = 1024;
    let height = 768;
    let guidance: number = 5.0;
    let seed: number | undefined;
    let bypassLocalCache = false;
    let learnedRules: string[] = [];
    let userUploadedImage = "";
    let structuralMechanics: StructuralMechanics | undefined;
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
      description = (body.description ?? "").trim();
      projectTitle = (body.projectTitle ?? "").trim();
      materialVisualSpec = (body.materialVisualSpec ?? "").trim();
      detailedVisualSpec = (body.detailedVisualSpec ?? "").trim();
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
      learnedRules = Array.isArray(body.learnedRules) ? body.learnedRules : [];
      userUploadedImage =
        typeof body.userUploadedImage === "string" && body.userUploadedImage.startsWith("data:")
          ? body.userUploadedImage
          : "";
      structuralMechanics = body.structuralMechanics;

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

    // 1. STRICT LOCAL-FIRST CHECK (exact OR fuzzy/canonical local `.webp` match — 0ms, $0 API cost)
    const matchedLocalSlug =
      !isExplicitEdit && !bypassLocalCache
        ? resolveLocalAssetSlug(slug || projectTitle, mode)
        : null;
    if (matchedLocalSlug) {
      return NextResponse.json({
        source: "local",
        fallback: false,
        imageUrl: `/images/concepts/${mode}/${matchedLocalSlug}.webp`,
        slug: matchedLocalSlug,
        mode,
        width: 1024,
        height: 768,
      });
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
          : buildLockedPartSpec(itemsDetected));
      const specClause = usedOnlySpec
        ? ` ONLY depict these exact connected parts: ${usedOnlySpec}.`
        : "";
      const cadBriefClause = detailedVisualSpec
        ? ` NOVEL-LEVEL X/Y/Z INDUSTRIAL DESIGN CAD BRIEF (FOLLOW STRICTLY — DO NOT DRAW THE UNMODIFIED RAW OBJECT): ${detailedVisualSpec}.`
        : "";
      const featureChecklist =
        description || catalogEntry?.shortDescription || "";
      const sketchTailLock =
        mode === "sketch"
          ? `${featureChecklist ? ` MUST VISIBLY SHOW: ${featureChecklist}` : ""} STYLE LOCK: Flat 2D crisp dark-teal vector line-art illustration on #FAFDFC background — strictly NOT a photograph and NOT a bare unmodified container/shoe.`
          : "";
      const glassSilhouetteLock = /narrow[\s-]*neck|square.*glass\s*bottle|rectangular.*glass\s*bottle/i.test(
        `${usedOnlySpec} ${detailedVisualSpec} ${projectTitle}`
      )
        ? " GLASS BOTTLE SILHOUETTE LOCK: Preserve the exact narrow-neck square/rectangular glass bottle shape — STRICTLY NEVER morph into a wide-mouth mason jar or round canning jar!"
        : "";
      const learningPromptBlock = formatLearningPromptBlock(
        itemsDetected[0]?.material || materialVisualSpec || projectTitle,
        learnedRules
      );

      if (catalogEntry && !customPrompt && !detailedVisualSpec) {
        finalPrompt =
          (mode === "realistic"
            ? applyStyleDna(catalogEntry.realisticPrompt, "realistic")
            : catalogEntry.sketchPrompt) +
          specClause +
          glassSilhouetteLock +
          sketchTailLock +
          learningPromptBlock;
      } else if (detailedVisualSpec && !customPrompt) {
        finalPrompt =
          applyStyleDna(projectTitle || "transformed upcycled design", mode) +
          cadBriefClause +
          specClause +
          glassSilhouetteLock +
          sketchTailLock +
          learningPromptBlock;
      } else if (customPrompt) {
        finalPrompt =
          applyStyleDna(customPrompt, mode) +
          cadBriefClause +
          specClause +
          glassSilhouetteLock +
          sketchTailLock +
          learningPromptBlock;
      } else {
        finalPrompt =
          applyStyleDna(
            projectTitle || "upcycled home organizer",
            mode
          ) +
          specClause +
          glassSilhouetteLock +
          sketchTailLock +
          learningPromptBlock;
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
    //    - For `sketch` Concept Previews, ALWAYS attach the user's exact `userUploadedImage`
    //      as the visual reference input to Nano Banana 3 so every concept matches the real silhouette & flaps!
    //    - For `realistic`, ALWAYS attach THAT exact concept's OWN `sketch` image (either provided
    //      by the client or read from disk) and strictly lock geometry, count, and orientation.
    const finalInputImages: InputImageBlob[] = [...inputImages];
    const userPhotoBlob =
      userUploadedImage && userUploadedImage.startsWith("data:")
        ? parseDataUrlToBytes(userUploadedImage, "image/jpeg")
        : null;
    const hasUserPhotoRef = Boolean(userPhotoBlob && userPhotoBlob.data.byteLength > 0);
    const mechanicsClause = structuralMechanics
      ? ` CONFIRMED STRUCTURE: ${structuralMechanics.structureType}; OPENING MECHANISM: ${structuralMechanics.openingMechanism}.`
      : "";

    if (!isExplicitEdit && mode === "sketch" && hasUserPhotoRef && userPhotoBlob) {
      finalInputImages.unshift({
        data: userPhotoBlob.data,
        mimeType: userPhotoBlob.mimeType,
        filename: "user_reference_photo.jpg",
      });
      finalPrompt = `STRICT VISUAL REFERENCE: Start directly from the attached user reference photo. Preserve the exact box silhouette, flap layout, hinge side, proportions, and material color. Apply ONLY the transformations/cuts described in detailedVisualSpec.${mechanicsClause} Redraw cleanly as a FLAT 2D dark-teal editorial vector line-art illustration on #FAFDFC background (NOT a raw camera photograph!). ${finalPrompt}`;
    } else if (!isExplicitEdit && mode === "realistic") {
      if (finalInputImages.length === 0) {
        const ownSketch = await readOwnConceptSketch(slug || projectTitle, req.url);
        if (ownSketch) {
          finalInputImages.push(ownSketch);
        }
      }
      if (finalInputImages.length > 0) {
        const calSpec =
          materialVisualSpec ||
          (catalogEntry
            ? buildUsedOnlyMaterialSpec(catalogEntry.minMaterials, itemsDetected)
            : buildLockedPartSpec(itemsDetected));
        const learningTail = formatLearningPromptBlock(
          itemsDetected[0]?.material || calSpec || projectTitle,
          learnedRules
        );
        finalPrompt = `${ISOLATION_REALISTIC_SUFFIX} Match the reference sketch's EXACT DIY handmade structure, cut slits, openings, part count, orientation, and material (STRICTLY DO NOT replace it with a store-bought glass lamp, fabric shade, or unrelated commercial product!).${mechanicsClause}${calSpec ? ` Subject geometry & calibrated scale: ${calSpec}.` : ""}${detailedVisualSpec ? ` X/Y/Z CAD BRIEF: ${detailedVisualSpec}.` : ""}${learningTail} ${SKILL_STRICT_NEGATIVE_CONSTRAINTS} ${SKILL_ZERO_TEXT_RULE}`;
      }
    }

    // Fast 1K tier for Realistic Finish (and crisp 1K 4:3 fallback dimensions)
    const targetWidth = mode === "realistic" ? 896 : width;
    const targetHeight = mode === "realistic" ? 672 : height;

    const genInput = {
      prompt: finalPrompt,
      mode,
      width: targetWidth,
      height: targetHeight,
      imageSize: (mode === "realistic" ? "1K" : undefined) as "1K" | undefined,
      guidance,
      seed,
      inputImages: finalInputImages,
    };

    // 4. Primary & Sole Active 2D Engine: Nano Banana on Vertex AI + Automatic Vision Self-Critique Retry QA (up to 2 retries)
    if (!isVertexConfigured()) {
      throw new ImageProviderError(
        "Preview temporarily unavailable — tap Retry.",
        "MISSING_CREDENTIALS",
        503
      );
    }

    let result: ImageResult | null = null;
    let qaRetries = 0;
    let qaFailureNote = "";
    const deadlineMs = Date.now() + 54000;
    // Realistic Finish already uses the QA-verified sketch as its geometry reference:
    // keep it fast (1 shot, 0 slow double-QA blocking). Sketches run at most 1 fast QA check.
    const maxAttempts = mode === "realistic" || isExplicitEdit ? 1 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const remaining = deadlineMs - Date.now();
      if (remaining < 8000 && result) break;

      const attemptPrompt = qaFailureNote
        ? `${finalPrompt}\nMANDATORY QA CORRECTION: ${qaFailureNote}`
        : finalPrompt;

      try {
        result = await generateOrEditImageWithVertex({
          ...genInput,
          prompt: attemptPrompt,
          timeoutMs: Math.min(32000, Math.max(14000, remaining)),
        });
      } catch (retryErr) {
        if (result) {
          console.warn(
            "[generate-visual] QA retry failed, keeping previous valid image:",
            retryErr instanceof Error ? retryErr.message : String(retryErr)
          );
          break;
        }
        throw retryErr;
      }

      if (attempt < maxAttempts && deadlineMs - Date.now() > 14000) {
        const critique = await critiqueGeneratedImage({
          imageDataUrl: result.imageDataUrl,
          userUploadedImageDataUrl: hasUserPhotoRef ? userUploadedImage : undefined,
          openingMechanism: structuralMechanics?.openingMechanism,
          expectedAction:
            customPrompt || projectTitle || `${mode} preview for ${slug || "concept"}`,
          expectedFeatures:
            customPrompt || description || catalogEntry?.shortDescription,
          materialSpec: materialVisualSpec || catalogEntry?.sketchPrompt,
          mode,
        });
        if (!critique.pass) {
          qaRetries += 1;
          qaFailureNote = [critique.failureReason, critique.fixInstruction]
            .filter(Boolean)
            .join(" — ");
          console.warn(
            `[generate-visual] QA attempt ${attempt} rejected:`,
            qaFailureNote.slice(0, 160)
          );
          continue;
        }
      }
      break;
    }

    if (!result) {
      throw new ImageProviderError(
        "Preview temporarily unavailable — tap Retry.",
        "UPSTREAM_ERROR",
        502
      );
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
      qaRetries,
    });
  } catch (err) {
    console.error(
      "[generate-visual] error:",
      err instanceof Error ? err.message : String(err)
    );
    if (err instanceof ImageProviderError) {
      return NextResponse.json(
        {
          fallback: true,
          code: err.code,
          error: sanitizeClientImageError(err.message),
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        fallback: true,
        error: "Preview temporarily unavailable — tap Retry.",
      },
      { status: 502 }
    );
  }
}
