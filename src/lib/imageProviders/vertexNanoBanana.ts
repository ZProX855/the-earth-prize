import { GoogleAuth } from "google-auth-library";
import {
  type ImageGenerationInput,
  type ImageProvider,
  ImageProviderError,
  type ImageResult,
} from "@/lib/imageProviders/cloudflareFlux2";

/**
 * Primary Model: Gemini Nano Banana 3 (`gemini-nano-banana-3`) on Vertex AI `locations/global`.
 * Runs strictly on the global endpoint via `v1beta1`.
 */
export const VERTEX_PRIMARY_IMAGE_MODEL = "gemini-nano-banana-3";
const VERTEX_SECONDARY_IMAGE_MODEL = "gemini-2.5-flash-image";

interface ServiceAccountCreds {
  client_email?: string;
  private_key?: string;
  project_id?: string;
  [key: string]: unknown;
}

let cachedAuth: { keyHash: string; auth: GoogleAuth } | null = null;

function parseServiceAccount(raw: string): ServiceAccountCreds {
  const parsed = JSON.parse(raw) as ServiceAccountCreds;
  if (typeof parsed.private_key === "string") {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  if (!parsed.client_email || !parsed.private_key) {
    throw new ImageProviderError(
      "Vertex AI service account configuration is incomplete.",
      "AUTH_FAILED",
      503
    );
  }
  return parsed;
}

async function getVertexAccessToken(rawJson: string): Promise<string> {
  const keyHash = `${rawJson.length}:${rawJson.slice(0, 24)}:${rawJson.slice(-24)}`;
  if (!cachedAuth || cachedAuth.keyHash !== keyHash) {
    const credentials = parseServiceAccount(rawJson);
    cachedAuth = {
      keyHash,
      auth: new GoogleAuth({
        credentials,
        scopes: ["https://www.googleapis.com/auth/cloud-platform"],
      }),
    };
  }
  const client = await cachedAuth.auth.getClient();
  const tokenRes = await client.getAccessToken();
  const token =
    typeof tokenRes === "string" ? tokenRes : tokenRes?.token ?? "";
  if (!token) {
    throw new ImageProviderError(
      "Could not obtain Vertex AI access token.",
      "AUTH_FAILED",
      502
    );
  }
  return token;
}

function aspectRatioFromSize(width: number, height: number): string {
  const ratio = width / Math.max(1, height);
  if (Math.abs(ratio - 4 / 3) < 0.08) return "4:3";
  if (Math.abs(ratio - 16 / 9) < 0.1) return "16:9";
  if (Math.abs(ratio - 3 / 4) < 0.08) return "3:4";
  if (Math.abs(ratio - 9 / 16) < 0.1) return "9:16";
  return "1:1";
}

function detectMimeFromBase64(base64: string): string {
  const head = base64.slice(0, 12);
  if (head.startsWith("iVBOR")) return "image/png";
  if (head.startsWith("/9j/")) return "image/jpeg";
  if (head.startsWith("UklGR")) return "image/webp";
  return "image/png";
}

interface VertexGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
      }>;
    };
  }>;
  error?: { code?: number; message?: string; status?: string };
}

export function isNanoBananaEnabled(): boolean {
  return process.env.ENABLE_NANO_BANANA !== "false";
}

export function isVertexConfigured(): boolean {
  if (!isNanoBananaEnabled()) return false;
  return Boolean(
    process.env.GCP_SERVICE_ACCOUNT_JSON?.trim() &&
      process.env.GCP_PROJECT_ID?.trim()
  );
}

export function createVertexNanoBananaProvider(): ImageProvider {
  return {
    name: "vertex-ai",
    modelId: VERTEX_PRIMARY_IMAGE_MODEL,

    async generateOrEditImage(input: ImageGenerationInput): Promise<ImageResult> {
      if (!isNanoBananaEnabled()) {
        throw new ImageProviderError(
          "Nano Banana 3 is paused (ENABLE_NANO_BANANA=false).",
          "MISSING_CREDENTIALS",
          503
        );
      }

      const projectId = process.env.GCP_PROJECT_ID?.trim() || "";
      const regionalLocation = process.env.GCP_LOCATION?.trim() || "us-central1";
      const rawCreds = process.env.GCP_SERVICE_ACCOUNT_JSON?.trim() || "";

      if (!projectId || !rawCreds) {
        throw new ImageProviderError(
          "Vertex AI credentials are not configured.",
          "MISSING_CREDENTIALS",
          503
        );
      }

      const width = input.width ?? 1024;
      const height = input.height ?? 768;
      const aspectRatio = aspectRatioFromSize(width, height);
      const timeoutMs = input.timeoutMs ?? 20000;
      const accessToken = await getVertexAccessToken(rawCreds);
      const hasInputImages =
        Array.isArray(input.inputImages) && input.inputImages.length > 0;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [{ text: input.prompt }];

      if (hasInputImages) {
        for (const refImg of (input.inputImages ?? []).slice(0, 4)) {
          parts.push({
            inlineData: {
              mimeType: refImg.mimeType || "image/webp",
              data: Buffer.from(refImg.data).toString("base64"),
            },
          });
        }
      }

      // Strictly target Nano Banana 3 on `locations/global` (`v1beta1`) first;
      // fall back to `gemini-2.5-flash-image` only if Nano Banana 3 throws a hard error.
      const targets = [
        {
          model: VERTEX_PRIMARY_IMAGE_MODEL,
          url: `https://aiplatform.googleapis.com/v1beta1/projects/${encodeURIComponent(projectId)}/locations/global/publishers/google/models/${VERTEX_PRIMARY_IMAGE_MODEL}:generateContent`,
        },
        {
          model: VERTEX_SECONDARY_IMAGE_MODEL,
          url: `https://${regionalLocation === "global" ? "" : `${regionalLocation}-`}aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(regionalLocation)}/publishers/google/models/${VERTEX_SECONDARY_IMAGE_MODEL}:generateContent`,
        },
      ];

      try {
        let lastErrorMsg = "";
        for (const target of targets) {
          if (controller.signal.aborted) break;

          const res = await fetch(target.url, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig: {
                responseModalities: ["IMAGE", "TEXT"],
                imageConfig:
                  target.model === VERTEX_PRIMARY_IMAGE_MODEL && input.imageSize
                    ? {
                        aspectRatio,
                        imageSize: input.imageSize,
                      }
                    : {
                        aspectRatio,
                      },
              },
            }),
          });

          if (res.ok) {
            const payload = (await res.json()) as VertexGenerateContentResponse;
            const imgPart = payload.candidates?.[0]?.content?.parts?.find(
              (p) =>
                typeof p.inlineData?.data === "string" &&
                p.inlineData.data.length > 0
            );
            if (imgPart?.inlineData?.data) {
              const base64 = imgPart.inlineData.data.trim();
              const mimeType =
                imgPart.inlineData.mimeType || detectMimeFromBase64(base64);
              return {
                imageDataUrl: `data:${mimeType};base64,${base64}`,
                base64,
                mimeType,
                provider: "vertex-ai",
                model: target.model,
                width,
                height,
              };
            }
            lastErrorMsg = `${target.model} returned no image data.`;
          } else {
            const errJson = (await res
              .json()
              .catch(() => null)) as VertexGenerateContentResponse | null;
            lastErrorMsg =
              errJson?.error?.message || `Vertex AI HTTP ${res.status}.`;
            console.warn(
              `[vertex-ai] ${target.model} failed (${res.status}):`,
              lastErrorMsg.slice(0, 140)
            );
            if (res.status === 401) {
              throw new ImageProviderError(lastErrorMsg, "AUTH_FAILED", 502);
            }
            if (res.status === 403 && target.model !== VERTEX_PRIMARY_IMAGE_MODEL) {
              throw new ImageProviderError(lastErrorMsg, "AUTH_FAILED", 502);
            }
          }
        }

        throw new ImageProviderError(
          lastErrorMsg || "Vertex AI visual generation failed.",
          /quota|exhausted|429/i.test(lastErrorMsg)
            ? "QUOTA_EXHAUSTED"
            : "UPSTREAM_ERROR",
          /quota|exhausted|429/i.test(lastErrorMsg) ? 429 : 502
        );
      } catch (err) {
        if (err instanceof ImageProviderError) throw err;
        if (err instanceof DOMException && err.name === "AbortError") {
          throw new ImageProviderError(
            "Image generation timed out. Tap Retry.",
            "TIMEOUT",
            504
          );
        }
        throw new ImageProviderError(
          err instanceof Error
            ? err.message
            : "Vertex AI visual generation failed.",
          "UPSTREAM_ERROR",
          502
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function generateOrEditImageWithVertex(
  input: ImageGenerationInput
): Promise<ImageResult> {
  return createVertexNanoBananaProvider().generateOrEditImage(input);
}
