export const MUAPI_NANO_BANANA_MODEL = "nano-banana-3";
export const MUAPI_SUBMIT_URL = "https://api.muapi.ai/api/v1/nano-banana-3";
export const MUAPI_POLL_BASE = "https://api.muapi.ai/api/v1/predictions";

export interface MuapiStepImageInput {
  prompt: string;
  aspectRatio?: "4:3" | "1:1" | "16:9" | "3:4";
  pollIntervalMs?: number;
  timeoutMs?: number;
}

export interface MuapiStepImageResult {
  imageUrl: string;
  requestId: string;
  model: string;
  aspectRatio: string;
}

export class MuapiError extends Error {
  readonly code:
    | "MISSING_KEY"
    | "AUTH_FAILED"
    | "QUOTA_EXHAUSTED"
    | "TIMEOUT"
    | "PREDICTION_FAILED"
    | "INVALID_RESPONSE"
    | "UPSTREAM_ERROR";
  readonly statusCode: number;

  constructor(
    message: string,
    code: MuapiError["code"],
    statusCode = 502
  ) {
    super(message);
    this.name = "MuapiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface MuapiSubmitResponse {
  request_id?: string;
  id?: string;
  status?: string;
  outputs?: string[];
  output?: string;
  image_url?: string;
  error?: string;
  detail?: string;
}

interface MuapiPollResponse {
  id?: string;
  request_id?: string;
  status?: string;
  outputs?: string[];
  output?: string | string[];
  image_url?: string;
  error?: string;
  detail?: string;
}

function extractImageUrl(
  payload: MuapiSubmitResponse | MuapiPollResponse
): string | null {
  if (Array.isArray(payload.outputs) && typeof payload.outputs[0] === "string") {
    return payload.outputs[0].trim();
  }
  if (typeof payload.output === "string" && payload.output.trim()) {
    return payload.output.trim();
  }
  if (Array.isArray(payload.output) && typeof payload.output[0] === "string") {
    return payload.output[0].trim();
  }
  if (typeof payload.image_url === "string" && payload.image_url.trim()) {
    return payload.image_url.trim();
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isMuapiConfigured(): boolean {
  return Boolean(process.env.MUAPI_KEY?.trim());
}

/**
 * Guarantees every step's visual prompt strictly enforces the approved
 * editorial catalog line-art DNA, exact cm cut callout rules, and no-rope rule.
 */
export function ensureStepVisualPromptDNA(params: {
  rawPrompt?: string;
  title?: string;
  instruction?: string;
  cardType?: string;
  cutCm?: number;
}): string {
  const baseAction = (
    params.rawPrompt?.trim() ||
    params.instruction?.trim() ||
    params.title?.trim() ||
    "upcycling preparation step"
  ).trim();

  const hasDna = /#114B5F/i.test(baseAction) && /#FAFDFC/i.test(baseAction);
  const isCutStep =
    params.cardType === "cut_prep" ||
    params.cardType === "trim_straw" ||
    params.cardType === "trim_punch" ||
    /\bcut\b|\btrim\b|\bslice\b/i.test(`${params.title ?? ""} ${params.instruction ?? ""}`);

  const cutLabel =
    typeof params.cutCm === "number" && Number.isFinite(params.cutCm) && params.cutCm > 0
      ? `${params.cutCm} cm`
      : "measured cm";

  const cutClause = isCutStep
    ? ` The cut line marked clearly with a dashed line and labeled with '${cutLabel}', cutting the target section, with clearly visible parts to keep and parts to discard, in precise isometric line-art style.`
    : "";

  const jointClause =
    " No ropes or cords for binding unless specified as a flat cardboard joint or cap screw.";

  if (hasDna) {
    return `${baseAction}${/dashed line/i.test(baseAction) ? "" : cutClause}${/no ropes/i.test(baseAction) ? "" : jointClause}`;
  }

  return `Minimalist editorial catalog line-art illustration of ${baseAction}, clean uniform #114B5F dark-teal strokes, subtle #119DA4 teal, #49974E botanical green, and #E8D8C3 kraft flat accents on a crisp #FAFDFC warm-white background, isometric 3/4 view, zero text, zero logos, 4:3 composition.${cutClause}${jointClause}`;
}

export async function generateStepImageWithMuapi(
  input: MuapiStepImageInput
): Promise<MuapiStepImageResult> {
  const apiKey = process.env.MUAPI_KEY?.trim();
  if (!apiKey) {
    throw new MuapiError(
      "MUAPI_KEY is not configured on the server yet.",
      "MISSING_KEY",
      503
    );
  }

  const aspectRatio = input.aspectRatio ?? "4:3";
  const pollIntervalMs = input.pollIntervalMs ?? 2000;
  const timeoutMs = input.timeoutMs ?? 48000;
  const deadline = Date.now() + timeoutMs;

  // 1. Submit prediction job
  const submitRes = await fetch(MUAPI_SUBMIT_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: input.prompt,
      aspect_ratio: aspectRatio,
    }),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => "");
    if (submitRes.status === 401 || submitRes.status === 403) {
      throw new MuapiError(
        "Muapi authentication failed. Please verify MUAPI_KEY.",
        "AUTH_FAILED",
        502
      );
    }
    if (submitRes.status === 429 || /quota|limit|credit/i.test(errText)) {
      throw new MuapiError(
        "Muapi generation limit reached. Please retry shortly.",
        "QUOTA_EXHAUSTED",
        429
      );
    }
    throw new MuapiError(
      `Muapi request failed (HTTP ${submitRes.status}).`,
      "UPSTREAM_ERROR",
      502
    );
  }

  const submitData = (await submitRes.json()) as MuapiSubmitResponse;

  // Support immediate synchronous image return if provider responds directly
  const immediateUrl = extractImageUrl(submitData);
  const requestId = (submitData.request_id || submitData.id || "").trim();
  if (immediateUrl) {
    return {
      imageUrl: immediateUrl,
      requestId: requestId || "sync",
      model: MUAPI_NANO_BANANA_MODEL,
      aspectRatio,
    };
  }

  if (!requestId) {
    throw new MuapiError(
      "Muapi did not return a prediction request_id.",
      "INVALID_RESPONSE",
      502
    );
  }

  // 2. Poll every 2 seconds until status is succeeded / completed
  const pollUrl = `${MUAPI_POLL_BASE}/${encodeURIComponent(requestId)}/result`;
  while (Date.now() < deadline) {
    await sleep(pollIntervalMs);
    if (Date.now() >= deadline) break;

    const pollRes = await fetch(pollUrl, {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
      },
      cache: "no-store",
    });

    if (!pollRes.ok) {
      if (pollRes.status === 429) {
        continue;
      }
      throw new MuapiError(
        `Muapi polling failed (HTTP ${pollRes.status}).`,
        "UPSTREAM_ERROR",
        502
      );
    }

    const pollData = (await pollRes.json()) as MuapiPollResponse;
    const status = (pollData.status || "").toLowerCase();
    const resultUrl = extractImageUrl(pollData);

    if (
      (status === "succeeded" || status === "completed" || status === "success") &&
      resultUrl
    ) {
      return {
        imageUrl: resultUrl,
        requestId,
        model: MUAPI_NANO_BANANA_MODEL,
        aspectRatio,
      };
    }

    if (status === "failed" || status === "error" || status === "canceled") {
      throw new MuapiError(
        pollData.error || pollData.detail || "Muapi step illustration failed.",
        "PREDICTION_FAILED",
        502
      );
    }
  }

  throw new MuapiError(
    "Step illustration generation timed out. Tap Regenerate Step to retry.",
    "TIMEOUT",
    504
  );
}
