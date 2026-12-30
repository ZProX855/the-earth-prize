import { GoogleAuth } from "google-auth-library";
import {
  type ImageGenerationInput,
  type ImageProvider,
  ImageProviderError,
  type ImageResult,
} from "@/lib/imageProviders/cloudflareFlux2";

export const VERTEX_PRIMARY_IMAGE_MODEL = "gemini-2.5-flash-image";
const VERTEX_FALLBACK_IMAGEN_MODEL = "imagen-3.0-generate-002";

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

function vertexHost(location: string): string {
  return location === "global"
    ? "https://aiplatform.googleapis.com"
    : `https://${location}-aiplatform.googleapis.com`;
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

interface VertexImagenResponse {
  predictions?: Array<{
    bytesBase64Encoded?: string;
    mimeType?: string;
  }>;
  error?: { code?: number; message?: string; status?: string };
}

export function isVertexConfigured(): boolean {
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
      const projectId = process.env.GCP_PROJECT_ID?.trim() || "";
      const location = process.env.GCP_LOCATION?.trim() || "us-central1";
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
      const timeoutMs = input.timeoutMs ?? 15000;
      const accessToken = await getVertexAccessToken(rawCreds);
      const hasInputImages =
        Array.isArray(input.inputImages) && input.inputImages.length > 0;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        // 1. Primary: Gemini 2.5 Flash Image on Vertex AI (supports both text-to-image & inline editing)
        const geminiModels = [VERTEX_PRIMARY_IMAGE_MODEL];
        let lastErrorMsg = "";

        for (const model of geminiModels) {
          const endpoint = `${vertexHost(location)}/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${model}:generateContent`;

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

          const res = await fetch(endpoint, {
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
                imageConfig: {
                  aspectRatio,
                },
              },
            }),
          });

          if (res.ok) {
            const payload = (await res.json()) as VertexGenerateContentResponse;
            const imgPart = payload.candidates?.[0]?.content?.parts?.find(
              (p) => typeof p.inlineData?.data === "string" && p.inlineData.data.length > 0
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
                model,
                width,
                height,
              };
            }
            lastErrorMsg = "Vertex AI returned no image part.";
          } else {
            const errJson = (await res
              .json()
              .catch(() => null)) as VertexGenerateContentResponse | null;
            lastErrorMsg =
              errJson?.error?.message || `Vertex AI HTTP ${res.status}.`;
            if (res.status === 401 || res.status === 403) {
              throw new ImageProviderError(
                lastErrorMsg,
                "AUTH_FAILED",
                502
              );
            }
          }
        }

        // 2. Fallback for pure text-to-image: Imagen 3 on Vertex AI (skip if timeout already aborted!)
        if (!hasInputImages && !controller.signal.aborted) {
          const imagenEndpoint = `${vertexHost(location)}/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${VERTEX_FALLBACK_IMAGEN_MODEL}:predict`;
          const res = await fetch(imagenEndpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            signal: controller.signal,
            body: JSON.stringify({
              instances: [{ prompt: input.prompt }],
              parameters: {
                sampleCount: 1,
                aspectRatio,
              },
            }),
          });

          if (res.ok) {
            const payload = (await res.json()) as VertexImagenResponse;
            const pred = payload.predictions?.[0];
            if (pred?.bytesBase64Encoded) {
              const base64 = pred.bytesBase64Encoded.trim();
              const mimeType = pred.mimeType || detectMimeFromBase64(base64);
              return {
                imageDataUrl: `data:${mimeType};base64,${base64}`,
                base64,
                mimeType,
                provider: "vertex-ai",
                model: VERTEX_FALLBACK_IMAGEN_MODEL,
                width,
                height,
              };
            }
          } else {
            const errJson = (await res
              .json()
              .catch(() => null)) as VertexImagenResponse | null;
            lastErrorMsg =
              errJson?.error?.message || `Vertex Imagen HTTP ${res.status}.`;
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
            "Vertex AI visual generation timed out.",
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
