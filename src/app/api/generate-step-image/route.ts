import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { hasSketchAsset } from "@/lib/conceptAssetManifest";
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
  ensureStepVisualPromptDNA,
  isSinglePartPrepStep,
  ZERO_TEXT_RULE,
} from "@/lib/styleReferences";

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
  /** Optional data URL for Step N-1's generated illustration (current progress) */
  previous_step_image?: string;
  /** Optional data URL or local path for the target concept's sketch (final outcome) */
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
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug || !hasSketchAsset(cleanSlug)) return null;
  const filename = `${cleanSlug}.webp`;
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
    const cutCm =
      typeof body.keep_cm === "number" && body.keep_cm > 0
        ? body.keep_cm
        : typeof body.discard_cm === "number" && body.discard_cm > 0
          ? body.discard_cm
          : undefined;

    const baseDnaPrompt = ensureStepVisualPromptDNA({
      rawPrompt: body.prompt,
      title: body.title,
      instruction: body.instruction,
      cardType: body.card_type,
      cutCm,
    });

    const isIsolatedPrepStep = isSinglePartPrepStep(
      body.card_type,
      body.title,
      body.instruction
    );

    const inputImages: InputImageBlob[] = [];
    const prevBlob = body.previous_step_image
      ? parseDataUrl(body.previous_step_image)
      : null;
    const targetBlob = await resolveSketchReference(
      body.slug || "",
      body.target_sketch_image,
      req.url
    );

    const partsList =
      Array.isArray(body.target_items) && body.target_items.length > 0
        ? ` Active parts: ${body.target_items.join(", ")}.`
        : "";

    let chainingPrefix = "";
    if (isIsolatedPrepStep) {
      // CRITICAL FIX: For Step 2 (Mark), Step 3 (Cut), and single-part prep/punch/trim steps,
      // DO NOT attach the finished multi-part wall organizer or assembly as a layout reference —
      // that caused scissors cutting inside finished multi-part organizers!
      chainingPrefix = `Show ONLY ONE single isolated bottle, cardboard piece, or straw being marked, cut, or punched by itself. NEVER draw the finished multi-part organizer, wall rack, or other assembled units beside it. ${ZERO_TEXT_RULE}`;
    } else if (stepNum === 1 && targetBlob) {
      inputImages.push(targetBlob);
      chainingPrefix =
        `REFERENCE IMAGE 1 is the target finished concept sketch. Draw Step 1 (starting inventory): lay out ONLY the uncut raw waste items needed to build that exact object, arranged neatly side by side with exact matching bottle shapes, cap colors, straw bends, and kraft cardboard style. Match its clean #114B5F editorial line-art style exactly. ${ZERO_TEXT_RULE}`;
    } else if (stepNum >= 2 && prevBlob && targetBlob) {
      inputImages.push(prevBlob, targetBlob);
      chainingPrefix = `REFERENCE IMAGE 1 is the current progress from Step ${stepNum - 1}. REFERENCE IMAGE 2 is the target finished concept sketch. Show ONLY the new incremental action for Step ${stepNum} of ${totalSteps} ("${body.title || ""}"), strictly keeping the EXACT same item count, bottle shapes, cap colors, and line-art style from Reference Image 1 as it progresses accurately toward Reference Image 2. ${ZERO_TEXT_RULE}`;
    } else if (prevBlob) {
      inputImages.push(prevBlob);
      chainingPrefix = `REFERENCE IMAGE 1 is the current progress from Step ${stepNum - 1}. Apply ONLY Step ${stepNum}'s action ("${body.title || ""}") while preserving the exact same bottle counts, raw material shapes, colors, and clean #114B5F isometric line-art style. ${ZERO_TEXT_RULE}`;
    } else if (targetBlob) {
      inputImages.push(targetBlob);
      chainingPrefix = `REFERENCE IMAGE 1 is the target finished concept sketch. Draw Step ${stepNum} of ${totalSteps} ("${body.title || ""}") matching its exact bottle shapes, count, cap colors, and clean #114B5F isometric line-art style. ${ZERO_TEXT_RULE}`;
    }

    const specClause = body.materialVisualSpec?.trim()
      ? ` Raw materials from user's photo: ${body.materialVisualSpec.trim()}.`
      : "";

    const finalPrompt = chainingPrefix
      ? `${chainingPrefix}${partsList}${specClause}\n\n${baseDnaPrompt}`
      : `${baseDnaPrompt}${partsList}${specClause}`;

    const genInput = {
      prompt: finalPrompt,
      mode: "sketch" as const,
      width: 1024,
      height: 768,
      guidance: 5.0,
      inputImages,
    };

    // Primary: Google Cloud Vertex AI ($300 credits, 15s hard cap) -> Silent Fallback: Cloudflare Flux-2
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
      chainedFromPrevious: Boolean(prevBlob),
      referencedTargetSketch: Boolean(targetBlob),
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
