import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { resolveLocalAssetSlug } from "@/lib/conceptAssetManifest";
import {
  ImageProviderError,
  type ImageResult,
  type InputImageBlob,
} from "@/lib/imageProviders/cloudflareFlux2";
import {
  generateOrEditImageWithVertex,
  isVertexConfigured,
  sanitizeClientImageError,
} from "@/lib/imageProviders/vertexNanoBanana";
import { critiqueGeneratedImage } from "@/lib/qa/imageCritic";
import { formatLearningPromptBlock } from "@/lib/qa/learningLoop";
import { buildStepDeltaEditPrompt } from "@/lib/skills/circularEngineeringSkill";
import type { StructuralMechanics } from "@/types/studio";

export const maxDuration = 60;

interface GenerateStepImageBody {
  slug?: string;
  prompt?: string;
  materialVisualSpec?: string;
  geometrySpec?: string;
  step_number?: number;
  total_steps?: number;
  title?: string;
  instruction?: string;
  target_items?: string[];
  card_type?: string;
  keep_cm?: number;
  discard_cm?: number;
  /** Step N-1's generated illustration used as primary base for delta editing */
  previous_step_image?: string;
  /** Final target concept preview (pre-made local catalog or generated sketch) */
  targetFinalReference?: string;
  /** Legacy alias for targetFinalReference */
  target_sketch_image?: string;
  /** Exact user-uploaded photo compressed to <=800-1024px JPEG (critical for Step 1 & Step 2 fidelity!) */
  userUploadedImage?: string;
  structuralMechanics?: StructuralMechanics;
  learnedRules?: string[];
}

function parseDataUrl(raw: string): InputImageBlob | null {
  if (!raw || !raw.startsWith("data:")) return null;
  const match = raw.match(/^data:([^;]+);base64,(.+)$/i);
  if (!match?.[2]) return null;
  return {
    data: new Uint8Array(Buffer.from(match[2].trim(), "base64")),
    mimeType: match[1] || "image/png",
  };
}

function blobToDataUrl(blob: InputImageBlob | null): string | undefined {
  if (!blob) return undefined;
  return `data:${blob.mimeType};base64,${Buffer.from(blob.data).toString("base64")}`;
}

async function resolveSketchReference(
  slug: string,
  providedTarget?: string,
  originUrl?: string
): Promise<InputImageBlob | null> {
  if (providedTarget && providedTarget.startsWith("data:")) {
    return parseDataUrl(providedTarget);
  }
  const matchedSlug = resolveLocalAssetSlug(slug, "sketch");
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
  const startedAt = Date.now();
  let stepForLog = 0;

  try {
    if (!isVertexConfigured()) {
      throw new ImageProviderError(
        "Preview temporarily unavailable — tap Retry.",
        "MISSING_CREDENTIALS",
        503
      );
    }

    const body = (await req.json()) as GenerateStepImageBody;
    const stepNum = Math.max(1, Math.round(Number(body.step_number) || 1));
    stepForLog = stepNum;
    const totalSteps = Math.max(stepNum, Math.round(Number(body.total_steps) || 6));
    const isFinalStep = body.card_type === "final" || stepNum >= totalSteps;

    const bottleSpec =
      body.materialVisualSpec?.trim() ||
      "the exact uploaded recycled item matching its visible shape, color, and material";

    const rawTargetRef = body.targetFinalReference || body.target_sketch_image;
    const prevBlob = body.previous_step_image
      ? parseDataUrl(body.previous_step_image)
      : null;
    // Always resolve targetFinalReference (even for pre-made local .webp previews!)
    // so BOTH Vertex AI and imageCritic compare intermediate steps against the assembled final build.
    const targetBlob = await resolveSketchReference(
      body.slug || "",
      rawTargetRef,
      req.url
    );
    const targetFinalDataUrl =
      rawTargetRef && rawTargetRef.startsWith("data:")
        ? rawTargetRef
        : blobToDataUrl(targetBlob);

    const isStartingOrMarkStep =
      stepNum <= 2 ||
      body.card_type === "inventory" ||
      body.card_type === "measure_mark";
    const userPhotoBlob =
      body.userUploadedImage && body.userUploadedImage.startsWith("data:")
        ? parseDataUrl(body.userUploadedImage)
        : null;
    const hasUserPhotoRef = Boolean(userPhotoBlob && userPhotoBlob.data.byteLength > 0);
    const mechanicsNote = body.structuralMechanics
      ? ` CONFIRMED STRUCTURE: ${body.structuralMechanics.structureType}; OPENING MECHANISM: ${body.structuralMechanics.openingMechanism}.`
      : "";

    const inputImages: InputImageBlob[] = [];
    if (isFinalStep && targetBlob) {
      // Final Completed Check: place targetFinalReference FIRST for strict 1-to-1 parity
      inputImages.push(targetBlob);
      if (prevBlob) inputImages.push(prevBlob);
    } else if (isStartingOrMarkStep && hasUserPhotoRef && userPhotoBlob) {
      // Step 1 & Step 2: place the user's exact uploaded photo FIRST so the starting/marking
      // object IS the user's real box/object, NOT a generic random cardboard sheet!
      inputImages.push(userPhotoBlob);
      if (stepNum === 2 && prevBlob) {
        inputImages.push(prevBlob);
      }
      if (targetBlob) {
        inputImages.push(targetBlob);
      }
    } else {
      if (stepNum >= 2 && prevBlob) {
        inputImages.push(prevBlob);
      }
      if (targetBlob) {
        inputImages.push(targetBlob);
      }
    }

    let result: ImageResult | null = null;
    let qaRetries = 0;
    let qaFailureNote = "";
    const deadlineMs = Date.now() + 54000;

    // 1 initial generation + at most 1 QA-guided regeneration (never 3 slow loops)
    for (let attempt = 1; attempt <= 2; attempt++) {
      const remaining = deadlineMs - Date.now();
      if (remaining < 8000 && result) break;

      const userRefPrefix =
        isStartingOrMarkStep && hasUserPhotoRef
          ? `STRICT VISUAL REFERENCE: Start directly from the attached user reference photo (Image 1). Redraw THAT EXACT uploaded object preserving its exact box silhouette, flap layout, hinge side, fold lines, proportions, and material color in crisp flat 2D editorial line-art — NOT a generic random cardboard sheet!${mechanicsNote} `
          : mechanicsNote
            ? `${mechanicsNote} `
            : "";
      const learningBlock = formatLearningPromptBlock(bottleSpec, body.learnedRules);
      const finalPrompt =
        userRefPrefix +
        buildStepDeltaEditPrompt({
          stepNum,
          totalSteps,
          cardType: body.card_type,
          title: body.title,
          instruction: body.instruction,
          rawPrompt: body.prompt,
          targetItems: body.target_items,
          bottleSpec,
          geometrySpec: body.geometrySpec,
          hasPrevStepImage: Boolean(stepNum >= 2 && prevBlob),
          hasTargetSketch: Boolean(targetBlob),
          qaRetryFeedback: qaFailureNote || undefined,
        }) +
        learningBlock;

      try {
        result = await generateOrEditImageWithVertex({
          prompt: finalPrompt,
          mode: "sketch",
          width: 896,
          height: 672,
          imageSize: "1K",
          guidance: 5.0,
          inputImages,
          timeoutMs: Math.min(28000, Math.max(12000, remaining)),
        });
      } catch (retryErr) {
        if (result) {
          console.warn(
            `[generate-step-image] Step ${stepNum} QA retry failed, keeping previous valid image:`,
            retryErr instanceof Error ? retryErr.message : String(retryErr)
          );
          break;
        }
        throw retryErr;
      }

      if (attempt < 2 && deadlineMs - Date.now() > 14000) {
        const critique = await critiqueGeneratedImage({
          imageDataUrl: result.imageDataUrl,
          previousStepDataUrl: stepNum >= 2 ? body.previous_step_image : undefined,
          conceptSketchDataUrl: targetFinalDataUrl,
          userUploadedImageDataUrl:
            isStartingOrMarkStep && hasUserPhotoRef ? body.userUploadedImage : undefined,
          openingMechanism: body.structuralMechanics?.openingMechanism,
          geometrySpec: body.geometrySpec,
          expectedAction:
            body.instruction || body.title || `Step ${stepNum}`,
          expectedFeatures: body.instruction || body.prompt,
          materialSpec: bottleSpec,
          mode: "step",
          stepNumber: stepNum,
          totalSteps,
          cardType: body.card_type,
        });

        if (!critique.pass) {
          qaRetries += 1;
          qaFailureNote = [critique.failureReason, critique.fixInstruction]
            .filter(Boolean)
            .join(" — ");
          console.warn(
            `[generate-step-image] Step ${stepNum} QA attempt ${attempt} rejected:`,
            qaFailureNote.slice(0, 180)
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
      success: true,
      step_number: stepNum,
      imageUrl: result.imageDataUrl,
      provider: result.provider,
      model: result.model,
      chainedFromPrevious: Boolean(stepNum >= 2 && prevBlob),
      referencedTargetSketch: Boolean(isFinalStep && targetBlob),
      qaRetries,
    });
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const statusCode =
      err instanceof ImageProviderError ? err.statusCode : 502;
    const errMeta = err as {
      finishReason?: string | null;
      blockReason?: string | null;
    };
    const msg = err instanceof Error ? err.message : String(err);
    console.error(
      "[step-image-failure]",
      JSON.stringify({
        step: stepForLog,
        statusCode,
        finishReason: errMeta?.finishReason ?? null,
        blockReason: errMeta?.blockReason ?? null,
        durationMs,
        message: msg.slice(0, 240),
      })
    );
    if (err instanceof ImageProviderError) {
      return NextResponse.json(
        {
          success: false,
          code: err.code,
          error: sanitizeClientImageError(err.message),
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "Preview temporarily unavailable — tap Retry.",
      },
      { status: 502 }
    );
  }
}
