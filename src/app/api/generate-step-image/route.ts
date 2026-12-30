import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { resolveLocalAssetSlug } from "@/lib/conceptAssetManifest";
import {
  generateOrEditImage as generateOrEditImageCloudflare,
  ImageProviderError,
  type InputImageBlob,
} from "@/lib/imageProviders/cloudflareFlux2";
import {
  generateOrEditImageWithVertex,
  isVertexConfigured,
} from "@/lib/imageProviders/vertexNanoBanana";
import { buildStepDeltaEditPrompt } from "@/lib/skills/circularEngineeringSkill";

export const maxDuration = 60;

interface GenerateStepImageBody {
  slug?: string;
  prompt?: string;
  materialVisualSpec?: string;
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
    const targetBlob = isFinalStep
      ? await resolveSketchReference(
          body.slug || "",
          body.target_sketch_image,
          req.url
        )
      : null;

    // DELTA IMAGE-TO-IMAGE CHAIN:
    // - Step 1: Pure isolated intact raw materials (ZERO premature features / NO targetBlob)
    // - Step N (2 <= N < totalSteps): Reference ONLY Step N-1 (`prevBlob`) so bottle silhouette,
    //   ridges, base, and camera angle stay locked while applying ONLY Step N's single delta!
    // - Final Step: Align cleanly from Step N-1 (`prevBlob`) toward the approved target `sketchImage` (`targetBlob`).
    const inputImages: InputImageBlob[] = [];
    if (stepNum >= 2 && prevBlob) {
      inputImages.push(prevBlob);
    }
    if (isFinalStep && targetBlob) {
      inputImages.push(targetBlob);
    }

    const finalPrompt = buildStepDeltaEditPrompt({
      stepNum,
      totalSteps,
      cardType: body.card_type,
      title: body.title,
      instruction: body.instruction,
      rawPrompt: body.prompt,
      targetItems: body.target_items,
      bottleSpec,
      hasPrevStepImage: Boolean(stepNum >= 2 && prevBlob),
      hasTargetSketch: Boolean(isFinalStep && targetBlob),
    });

    const genInput = {
      prompt: finalPrompt,
      mode: "sketch" as const,
      width: 896,
      height: 672,
      imageSize: "1K" as const,
      guidance: 5.0,
      inputImages,
    };

    // Primary: Google Cloud Vertex AI ($300 credits) -> Silent Fallback: Cloudflare Flux-2
    let result;
    if (isVertexConfigured()) {
      try {
        result = await generateOrEditImageWithVertex({
          ...genInput,
          timeoutMs: 19000,
        });
      } catch (err) {
        console.warn(
          "[generate-step-image] Vertex AI failed, falling back silently to Cloudflare Flux-2:",
          err instanceof Error ? err.message.slice(0, 160) : String(err)
        );
      }
    }

    if (!result) {
      result = await generateOrEditImageCloudflare({
        ...genInput,
        timeoutMs: 16000,
      });
    }

    return NextResponse.json({
      success: true,
      step_number: stepNum,
      imageUrl: result.imageDataUrl,
      provider: result.provider,
      model: result.model,
      chainedFromPrevious: Boolean(stepNum >= 2 && prevBlob),
      referencedTargetSketch: Boolean(isFinalStep && targetBlob),
    });
  } catch (err) {
    if (err instanceof ImageProviderError) {
      return NextResponse.json(
        {
          success: false,
          code: err.code,
          error: err.message,
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "Could not generate this step illustration right now. Please tap Regenerate Step.",
      },
      { status: 502 }
    );
  }
}
