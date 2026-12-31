import { GoogleGenAI, type Part } from "@google/genai";
import { cleanBase64, parseModelJson } from "@/lib/gemini";

export interface ImageCritiqueInput {
  imageDataUrl: string;
  previousStepDataUrl?: string;
  expectedAction: string;
  materialSpec?: string;
  mode: "sketch" | "realistic" | "step";
  stepNumber?: number;
  cardType?: string;
}

export interface ImageCritiqueResult {
  pass: boolean;
  checked: boolean;
  failureReason?: string;
  fixInstruction?: string;
}

function splitDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
  if (!match?.[2]) return null;
  return {
    mimeType: match[1] || "image/png",
    data: cleanBase64(match[2]),
  };
}

/**
 * Vision Self-Critique QA Check:
 * Verifies every Nano Banana 3 output reflects the intended action, contains ZERO baked text/numbers/
 * arrows/floating clutter, maintains consistent silhouette/count, and isn't an unchanged copy of Step N-1.
 */
export async function critiqueGeneratedImage(
  input: ImageCritiqueInput
): Promise<ImageCritiqueResult> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const candidateImg = splitDataUrl(input.imageDataUrl);
  if (!geminiKey || !candidateImg) {
    return { pass: true, checked: false };
  }

  // Fast byte-equality duplicate guard before calling Vision
  if (
    input.previousStepDataUrl &&
    input.imageDataUrl === input.previousStepDataUrl
  ) {
    return {
      pass: false,
      checked: true,
      failureReason: "Generated image is identical to Step N-1.",
      fixInstruction: `Visibly transform the geometry to clearly depict ONLY: ${input.expectedAction}`,
    };
  }

  const prevImg =
    input.previousStepDataUrl && input.previousStepDataUrl.startsWith("data:")
      ? splitDataUrl(input.previousStepDataUrl)
      : null;

  const hasComparison = Boolean(prevImg && (input.stepNumber ?? 1) >= 2);

  const systemInstruction = `Strict Visual QA & Physical Scale Inspector for Circular Blueprint Studio.
Inspect IMAGE 1 (the newly generated ${input.mode === "realistic" ? "studio photograph" : input.mode === "step" ? `Step ${input.stepNumber ?? ""} illustration` : "editorial 2D sketch"}).
${hasComparison ? "IMAGE 2 is the previous step (Step N-1) for duplicate/continuity comparison." : ""}
Verify ALL 4 gates strictly:
1) ACTION FIDELITY: Does IMAGE 1 clearly depict "${input.expectedAction}" using ONLY "${input.materialSpec || "the specified material"}"?
   ${input.cardType === "measure_mark" || input.stepNumber === 2 ? "- Because this is the Marking step, IMAGE 1 MUST visibly show drawn guide/mark lines on the uncut material and NO scissors." : ""}
   ${input.cardType === "cut_prep" ? "- Because this is the Cutting step, IMAGE 1 MUST visibly show separated/cut parts or slots/holes — NOT intact uncut sheets." : ""}
   ${input.cardType === "assembly" ? "- Because this is the Assembly step, IMAGE 1 MUST visibly show parts joining/interlocking together." : ""}
2) SILHOUETTE & THIN-WALL FIDELITY: If materialSpec describes a thin-walled thermoformed black plastic tray (rounded corners, flared outward top rim/lip, waffle/grid-embossed floor), REJECT if IMAGE 1 draws thick brick-like walls, sharp 90-degree wooden/cardboard crate corners, or unauthorized 4-compartment grid walls.
3) REAL-WORLD SCALE REALISM: Check proportions against the physical dimensions in materialSpec (e.g. ~8.8 x 11.2 x 2.5 cm). REJECT if real-world items are shrunk to absurd doll-house miniature scale (e.g., a tiny miniature terracotta pot surrounded by 40–50 tiny pebbles inside a small 11 cm tray!). Contents MUST match true human/object scale.
4) ZERO DEFECTS & ZERO TEXT: Reject immediately if IMAGE 1 contains baked-in text, numbers, "cm" labels, part callout tags like "TRAY 1" or "BOTTLE 1", dimension arrows, dashed measurement callout labels, floating leaves/scraps, stray random green/beige blocks, giant melted glue blobs, upside-down fused objects, or background clutter.
5) NO STEP DUPLICATION: ${hasComparison ? "Reject if IMAGE 1 looks nearly identical / unchanged compared to IMAGE 2 (Step N-1)." : "Check that all parts look structurally coherent and grounded."}

Return STRICT JSON ONLY:
{
  "pass": boolean,
  "failureReason": string,
  "fixInstruction": string
}`;

  const parts: Part[] = [
    {
      text: `Evaluate IMAGE 1 against QA criteria for "${input.expectedAction}".`,
    },
    {
      inlineData: {
        mimeType: candidateImg.mimeType,
        data: candidateImg.data,
      },
    },
  ];

  if (prevImg) {
    parts.push({
      inlineData: {
        mimeType: prevImg.mimeType,
        data: prevImg.data,
      },
    });
  }

  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: { timeout: 12000 },
  });

  const models = ["gemini-3.8-flash", "gemini-3.1-flash-lite"];
  for (const model of models) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          maxOutputTokens: 280,
          temperature: 0.1,
        },
      });
      if (!res.text?.trim()) continue;
      const parsed = parseModelJson<{
        pass?: boolean;
        failureReason?: string;
        fixInstruction?: string;
      }>(res.text);
      return {
        pass: parsed.pass !== false,
        checked: true,
        failureReason: parsed.failureReason?.trim() || undefined,
        fixInstruction: parsed.fixInstruction?.trim() || undefined,
      };
    } catch {
      // Try next fast QA model or fail open cleanly
    }
  }

  return { pass: true, checked: false };
}
