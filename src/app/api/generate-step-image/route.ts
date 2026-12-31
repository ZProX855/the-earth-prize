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
import { buildStepDeltaEditPrompt } from "@/lib/skills/circularEngineeringSkill";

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
  /** Target concept's sketch used to align the final step cleanly */
  target_sketch_image?: string;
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
    const totalSteps = Math.max(stepNum, Math.round(Number(body.total_steps) || 6));
    const isFinalStep = body.card_type === "final" || stepNum >= totalSteps;

    const bottleSpec =
      body.materialVisualSpec?.trim() ||
      "standard 600ml clear PET bottle with horizontal ribs and screw cap";

    const prevBlob = body.previous_step_image
      ? parseDataUrl(body.previous_step_image)
      : null;
    // Always resolve the locked concept sketch for ALL steps 1..N so cuts align strictly toward the final concept
    const targetBlob = await resolveSketchReference(
      body.slug || "",
      body.target_sketch_image,
      req.url
    );

    const inputImages: InputImageBlob[] = [];
    if (stepNum >= 2 && prevBlob) {
      inputImages.push(prevBlob);
    }
    if (targetBlob) {
      inputImages.push(targetBlob);
    }

    let result: ImageResult | null = null;
    let qaRetries = 0;
    let qaFailureNote = "";
    const deadlineMs = Date.now() + 54000;

    // 1 initial generation + at most 1 QA-guided regeneration (never 3 slow loops)
    for (let attempt = 1; attempt <= 2; attempt++) {
      const remaining = deadlineMs - Date.now();
      if (remaining < 8000 && result) break;

      const finalPrompt = buildStepDeltaEditPrompt({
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
      });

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
          conceptSketchDataUrl: body.target_sketch_image,
          geometrySpec: body.geometrySpec,
          expectedAction:
            body.instruction || body.title || `Step ${stepNum}`,
          expectedFeatures: body.instruction || body.prompt,
          materialSpec: bottleSpec,
          mode: "step",
          stepNumber: stepNum,
          cardType: body.card_type,
        });

        if (!critique.pass) {
          qaRetries += 1;
          qaFailureNote = [critique.failureReason, critique.fixInstruction]
            .filter(Boolean)
            .join(" — ");
          console.warn(
            `[generate-step-image] Step ${stepNum} QA attempt ${attempt} rejected:`,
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
    console.error(
      "[generate-step-image] error:",
      err instanceof Error ? err.message : String(err)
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
