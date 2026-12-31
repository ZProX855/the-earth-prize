import { GoogleAuth } from "google-auth-library";
import {
  type ImageGenerationInput,
  type ImageProvider,
  ImageProviderError,
  type ImageResult,
} from "@/lib/imageProviders/cloudflareFlux2";

/**
 * Primary Vertex AI Image Model aligned with configured `GCP_LOCATION`
 * (defaults to `gemini-2.5-flash-image` in `us-central1` so regional billing and availability stay consistent).
 */
export const VERTEX_DEFAULT_IMAGE_MODEL = "gemini-2.5-flash-image";

interface ServiceAccountCreds {
  client_email?: string;
  private_key?: string;
  project_id?: string;
  [key: string]: unknown;
}

let cachedAuth: { keyHash: string; auth: GoogleAuth } | null = null;

/**
 * Sanitizes ANY upstream provider, model, or billing error so raw internal model IDs,
 * billing notices, or API stack details NEVER leak to client UI banners.
 */
export function sanitizeClientImageError(raw?: string): string {
  const msg = (raw || "").trim();
  if (/timed\s*out|deadline|504|aborted/i.test(msg)) {
    return "Preview took too long — tap Retry.";
  }
  if (/429|quota|exhausted|rate\s*limit|busy|503/i.test(msg)) {
    return "Preview service is temporarily busy — tap Retry.";
  }
  return "Preview temporarily unavailable — tap Retry.";
}

function parseServiceAccount(raw: string): ServiceAccountCreds {
  const parsed = JSON.parse(raw) as ServiceAccountCreds;
  if (typeof parsed.private_key === "string") {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  if (!parsed.client_email || !parsed.private_key) {
    throw new ImageProviderError(
      "Preview temporarily unavailable — tap Retry.",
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
      "Preview temporarily unavailable — tap Retry.",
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

/**
 * Softens overly harsh/long negative constraint blocks when an attempt returns empty `inlineData`
 * so the model focuses clearly on drawing the single clean product instead of responding text-only.
 */
function buildAttemptPrompt(prompt: string, attempt: number): string {
  if (attempt === 1) return prompt;

  const withoutStrictNegatives = prompt
    .replace(/STRICTLY NO[^.]*\./gi, "")
    .replace(/NEVER[^.]*\./gi, "")
    .replace(/\bNO\s+[a-z0-9\s/-]{3,35}(?:,|(?=\.))/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (attempt === 2) {
    return `Generate a clean 4:3 image now: ${withoutStrictNegatives}. Clean solid background, zero text or labels.`;
  }

  // Attempt 3: ultra-concise fallback phrasing keeping only core subject & visual style
  const coreSlice = withoutStrictNegatives.slice(0, 260).trim();
  return `Clean minimalist 4:3 studio illustration of ${coreSlice}. Solid light background, no text.`;
}

function buildRegionalVertexUrl(
  projectId: string,
  location: string,
  model: string
): string {
  const encodedProject = encodeURIComponent(projectId);
  const encodedLoc = encodeURIComponent(location);
  const encodedModel = encodeURIComponent(model);
  if (location === "global") {
    return `https://aiplatform.googleapis.com/v1beta1/projects/${encodedProject}/locations/global/publishers/google/models/${encodedModel}:generateContent`;
  }
  return `https://${location}-aiplatform.googleapis.com/v1/projects/${encodedProject}/locations/${encodedLoc}/publishers/google/models/${encodedModel}:generateContent`;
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
  const configuredModel =
    process.env.VERTEX_IMAGE_MODEL?.trim() || VERTEX_DEFAULT_IMAGE_MODEL;

  return {
    name: "vertex-ai",
    modelId: configuredModel,

    async generateOrEditImage(input: ImageGenerationInput): Promise<ImageResult> {
      if (!isNanoBananaEnabled()) {
        console.error("[vertex-ai] Nano Banana disabled via ENABLE_NANO_BANANA=false");
        throw new ImageProviderError(
          "Preview temporarily unavailable — tap Retry.",
          "MISSING_CREDENTIALS",
          503
        );
      }

      const projectId = process.env.GCP_PROJECT_ID?.trim() || "";
      const location = process.env.GCP_LOCATION?.trim() || "us-central1";
      const rawCreds = process.env.GCP_SERVICE_ACCOUNT_JSON?.trim() || "";

      if (!projectId || !rawCreds) {
        console.error("[vertex-ai] Missing GCP_PROJECT_ID or GCP_SERVICE_ACCOUNT_JSON");
        throw new ImageProviderError(
          "Preview temporarily unavailable — tap Retry.",
          "MISSING_CREDENTIALS",
          503
        );
      }

      const width = input.width ?? 1024;
      const height = input.height ?? 768;
      const aspectRatio = aspectRatioFromSize(width, height);
      const baseTimeoutMs = Math.max(22000, input.timeoutMs ?? 24000);
      const accessToken = await getVertexAccessToken(rawCreds);
      const hasInputImages =
        Array.isArray(input.inputImages) && input.inputImages.length > 0;

      // Stay strictly within configured GCP_LOCATION (do NOT jump to unintended unbilled/global regions)
      const endpointUrl = buildRegionalVertexUrl(
        projectId,
        location,
        configuredModel
      );

      let lastInternalReason = "";
      let sawQuota = false;
      let sawTimeout = false;

      // Retry up to 2 extra times (3 attempts total) when a response returns empty inlineData or transient error
      for (let attempt = 1; attempt <= 3; attempt++) {
        const attemptTimeout = Math.min(34000, baseTimeoutMs + (attempt - 1) * 4000);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), attemptTimeout);

        const attemptPrompt = buildAttemptPrompt(input.prompt, attempt);
        const parts: Array<
          | { text: string }
          | { inlineData: { mimeType: string; data: string } }
        > = [{ text: attemptPrompt }];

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

        try {
          const res = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig: {
                // Force IMAGE modality cleanly so model never replies text-only with empty inlineData
                responseModalities: ["IMAGE"],
                imageConfig: { aspectRatio },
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
                model: configuredModel,
                width,
                height,
              };
            }

            lastInternalReason = `${configuredModel} (${location}) returned empty inlineData on attempt ${attempt}.`;
            console.error(`[vertex-ai] ${lastInternalReason}`);
            continue;
          }

          const errJson = (await res
            .json()
            .catch(() => null)) as VertexGenerateContentResponse | null;
          lastInternalReason =
            errJson?.error?.message || `Vertex AI HTTP ${res.status}`;
          console.error(
            `[vertex-ai] ${configuredModel} (${location}) failed HTTP ${res.status} on attempt ${attempt}:`,
            lastInternalReason
          );

          if (res.status === 429) sawQuota = true;
          // Do not retry hard 401/403 permission/billing errors
          if (res.status === 401 || res.status === 403) {
            break;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            sawTimeout = true;
            lastInternalReason = `Vertex AI (${location}) aborted after ${attemptTimeout}ms on attempt ${attempt}`;
            console.error(`[vertex-ai] ${lastInternalReason}`);
          } else {
            lastInternalReason =
              err instanceof Error ? err.message : String(err);
            console.error(
              `[vertex-ai] Network/runtime error (${location}) attempt ${attempt}:`,
              lastInternalReason
            );
          }
        } finally {
          clearTimeout(timer);
        }
      }

      const clientSafeMessage = sanitizeClientImageError(
        sawTimeout
          ? "timed out"
          : sawQuota
            ? "quota 429"
            : lastInternalReason
      );
      throw new ImageProviderError(
        clientSafeMessage,
        sawQuota ? "QUOTA_EXHAUSTED" : sawTimeout ? "TIMEOUT" : "UPSTREAM_ERROR",
        sawQuota ? 429 : sawTimeout ? 504 : 502
      );
    },
  };
}

export function generateOrEditImageWithVertex(
  input: ImageGenerationInput
): Promise<ImageResult> {
  return createVertexNanoBananaProvider().generateOrEditImage(input);
}
