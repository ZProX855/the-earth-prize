import type { VisualMode } from "@/lib/styleReferences";

export const CLOUDFLARE_FLUX2_MODEL_ID = "@cf/black-forest-labs/flux-2-klein-4b";

export interface InputImageBlob {
  data: Uint8Array;
  mimeType: string;
  filename?: string;
}

export interface ImageGenerationInput {
  prompt: string;
  mode?: VisualMode;
  width?: number;
  height?: number;
  imageSize?: "1K" | "2K";
  guidance?: number;
  seed?: number;
  inputImages?: InputImageBlob[];
  timeoutMs?: number;
}

export interface ImageResult {
  imageDataUrl: string;
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
  width: number;
  height: number;
}

export interface ImageProvider {
  readonly name: string;
  readonly modelId: string;
  generateOrEditImage(input: ImageGenerationInput): Promise<ImageResult>;
}

export class ImageProviderError extends Error {
  readonly code:
    | "MISSING_CREDENTIALS"
    | "QUOTA_EXHAUSTED"
    | "AUTH_FAILED"
    | "TIMEOUT"
    | "INVALID_RESPONSE"
    | "UPSTREAM_ERROR";
  readonly statusCode: number;

  constructor(
    message: string,
    code: ImageProviderError["code"],
    statusCode = 502
  ) {
    super(message);
    this.name = "ImageProviderError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function detectMimeFromBase64(base64: string): string {
  const head = base64.slice(0, 12);
  if (head.startsWith("iVBOR")) return "image/png";
  if (head.startsWith("/9j/")) return "image/jpeg";
  if (head.startsWith("UklGR")) return "image/webp";
  return "image/png";
}

function sanitizeBase64(raw: string): string {
  const commaIdx = raw.indexOf(",");
  return (commaIdx !== -1 ? raw.slice(commaIdx + 1) : raw).trim();
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

interface CloudflareAiJsonResponse {
  success?: boolean;
  result?: { image?: string } | string;
  data?: { image?: string };
  image?: string;
  errors?: Array<{ code?: number; message?: string }>;
}

export function createCloudflareFlux2Provider(options?: {
  accountId?: string;
  apiToken?: string;
}): ImageProvider {
  const accountId = (
    options?.accountId ??
    process.env.CLOUDFLARE_ACCOUNT_ID ??
    ""
  ).trim();
  const apiToken = (
    options?.apiToken ??
    process.env.CLOUDFLARE_API_TOKEN ??
    ""
  ).trim();

  return {
    name: "cloudflare-workers-ai",
    modelId: CLOUDFLARE_FLUX2_MODEL_ID,

    async generateOrEditImage(input: ImageGenerationInput): Promise<ImageResult> {
      if (!accountId || !apiToken) {
        throw new ImageProviderError(
          "Visual studio credentials are not configured on the server yet.",
          "MISSING_CREDENTIALS",
          503
        );
      }

      const width = input.width ?? 1024;
      const height = input.height ?? 768;
      const timeoutMs = input.timeoutMs ?? 52000;
      const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${CLOUDFLARE_FLUX2_MODEL_ID}`;

      const formData = new FormData();
      formData.append("prompt", input.prompt);
      formData.append("width", String(width));
      formData.append("height", String(height));

      const guidanceVal =
        typeof input.guidance === "number" && Number.isFinite(input.guidance)
          ? input.guidance
          : 5.0;
      formData.append("guidance", String(guidanceVal));

      if (typeof input.seed === "number" && Number.isFinite(input.seed)) {
        formData.append("seed", String(Math.round(input.seed)));
      }

      const refs = (input.inputImages ?? []).slice(0, 4);
      refs.forEach((img, idx) => {
        const blob = new Blob([toArrayBuffer(img.data)], {
          type: img.mimeType || "image/webp",
        });
        const ext = img.mimeType?.includes("png")
          ? "png"
          : img.mimeType?.includes("jpeg") || img.mimeType?.includes("jpg")
            ? "jpg"
            : "webp";
        formData.append(
          `input_image_${idx}`,
          blob,
          img.filename || `reference-${idx}.${ext}`
        );
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
          },
          body: formData,
          signal: controller.signal,
        });

        const contentType = response.headers.get("content-type") || "";

        if (!response.ok) {
          let errMessage = `Image service returned HTTP ${response.status}.`;
          if (contentType.includes("application/json")) {
            const errJson = (await response
              .json()
              .catch(() => null)) as CloudflareAiJsonResponse | null;
            const firstErr = errJson?.errors?.[0]?.message;
            if (firstErr) {
              errMessage = firstErr;
            }
          }

          if (response.status === 401 || response.status === 403) {
            throw new ImageProviderError(
              "Image generation authentication failed. Please verify server API token permissions.",
              "AUTH_FAILED",
              502
            );
          }
          if (
            response.status === 429 ||
            /quota|limit|exhausted|neuron|capacity/i.test(errMessage)
          ) {
            throw new ImageProviderError(
              "Free visual generation quota is temporarily reached. Please try again later.",
              "QUOTA_EXHAUSTED",
              429
            );
          }
          throw new ImageProviderError(errMessage, "UPSTREAM_ERROR", 502);
        }

        // Support both JSON base64 response and raw binary image fallback
        let base64 = "";
        let mimeType = "image/png";

        if (contentType.includes("application/json")) {
          const payload = (await response.json()) as CloudflareAiJsonResponse;
          if (payload.success === false) {
            const msg =
              payload.errors?.[0]?.message || "Visual generation request failed.";
            throw new ImageProviderError(msg, "UPSTREAM_ERROR", 502);
          }
          const rawImage =
            (typeof payload.result === "object" && payload.result?.image) ||
            (typeof payload.result === "string" && payload.result) ||
            payload.data?.image ||
            payload.image ||
            "";
          if (!rawImage) {
            throw new ImageProviderError(
              "Visual service returned an empty image payload.",
              "INVALID_RESPONSE",
              502
            );
          }
          base64 = sanitizeBase64(rawImage);
          mimeType = detectMimeFromBase64(base64);
        } else if (contentType.startsWith("image/")) {
          const buf = Buffer.from(await response.arrayBuffer());
          base64 = buf.toString("base64");
          mimeType = contentType.split(";")[0] || detectMimeFromBase64(base64);
        } else {
          throw new ImageProviderError(
            "Unexpected response format from visual generation service.",
            "INVALID_RESPONSE",
            502
          );
        }

        return {
          imageDataUrl: `data:${mimeType};base64,${base64}`,
          base64,
          mimeType,
          provider: "cloudflare-workers-ai",
          model: CLOUDFLARE_FLUX2_MODEL_ID,
          width,
          height,
        };
      } catch (err) {
        if (err instanceof ImageProviderError) throw err;
        if (err instanceof DOMException && err.name === "AbortError") {
          throw new ImageProviderError(
            "Visual generation timed out. Please tap Retry.",
            "TIMEOUT",
            504
          );
        }
        throw new ImageProviderError(
          err instanceof Error
            ? err.message
            : "Could not complete visual generation.",
          "UPSTREAM_ERROR",
          502
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Default modular export — swap the provider factory here to change models
 * without touching `/api/generate-visual` or any frontend component.
 */
export function generateOrEditImage(
  input: ImageGenerationInput
): Promise<ImageResult> {
  return createCloudflareFlux2Provider().generateOrEditImage(input);
}
