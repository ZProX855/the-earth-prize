import { GoogleGenAI, type Part } from "@google/genai";
import { cleanBase64, parseModelJson } from "@/lib/gemini";

export interface ImageCritiqueInput {
  imageDataUrl: string;
  previousStepDataUrl?: string;
  conceptSketchDataUrl?: string;
  userUploadedImageDataUrl?: string;
  openingMechanism?: string;
  geometrySpec?: string;
  expectedAction: string;
  expectedFeatures?: string;
  materialSpec?: string;
  mode: "sketch" | "realistic" | "step";
  stepNumber?: number;
  totalSteps?: number;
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

  const isIntermediateStep =
    input.mode === "step" &&
    input.cardType !== "final" &&
    typeof input.stepNumber === "number" &&
    typeof input.totalSteps === "number" &&
    input.stepNumber < input.totalSteps;

  if (
    isIntermediateStep &&
    input.conceptSketchDataUrl &&
    input.imageDataUrl === input.conceptSketchDataUrl
  ) {
    return {
      pass: false,
      checked: true,
      failureReason:
        "Intermediate step accidentally copied the already-assembled final preview image.",
      fixInstruction:
        "SHOW IN-PROGRESS RAW PARTS ONLY — NOT THE ASSEMBLED FINAL BUILD.",
    };
  }

  const prevImg =
    input.previousStepDataUrl && input.previousStepDataUrl.startsWith("data:")
      ? splitDataUrl(input.previousStepDataUrl)
      : null;

  const targetSketchImg =
    input.conceptSketchDataUrl && input.conceptSketchDataUrl.startsWith("data:")
      ? splitDataUrl(input.conceptSketchDataUrl)
      : null;

  const userPhotoImg =
    input.userUploadedImageDataUrl && input.userUploadedImageDataUrl.startsWith("data:")
      ? splitDataUrl(input.userUploadedImageDataUrl)
      : null;

  const hasComparison = Boolean(prevImg && (input.stepNumber ?? 1) >= 2);
  const hasTargetSketch = Boolean(targetSketchImg);
  const hasUserPhoto = Boolean(userPhotoImg);
  let nextIdx = 2;
  const prevIdx = hasComparison ? nextIdx++ : -1;
  const targetIdx = hasTargetSketch ? nextIdx++ : -1;
  const userPhotoIdx = hasUserPhoto ? nextIdx++ : -1;

  const isFlatLineArtMode = input.mode === "sketch" || input.mode === "step";

  const isFinalStepCheck =
    input.mode === "step" &&
    (input.cardType === "final" ||
      (typeof input.stepNumber === "number" &&
        typeof input.totalSteps === "number" &&
        input.stepNumber >= input.totalSteps));

  const systemInstruction = `Strict Visual QA & Style Inspector for Circular Blueprint Studio.
Inspect IMAGE 1 (the newly generated ${input.mode === "realistic" ? "studio photograph" : input.mode === "step" ? `Step ${input.stepNumber ?? ""} illustration` : "editorial 2D line-art sketch"}).
${hasComparison ? `IMAGE ${prevIdx} is the previous step (Step N-1) for step-to-step incremental continuity comparison.` : ""}
${hasTargetSketch ? `IMAGE ${targetIdx} is the ALREADY-ASSEMBLED final target preview (targetFinalReference).` : ""}
${hasUserPhoto ? `IMAGE ${userPhotoIdx} is the USER'S EXACT UPLOADED SOURCE PHOTO (userUploadedImage).` : ""}
${input.openingMechanism ? `USER-CONFIRMED OPENING MECHANISM: "${input.openingMechanism}".` : ""}
${input.geometrySpec ? `LOCKED BUILD GEOMETRY SPEC: ${input.geometrySpec}` : ""}
Verify ALL gates strictly:
${hasUserPhoto ? `- CRITICAL USER-PHOTO REFERENCE FIDELITY GATE: Compare IMAGE 1 directly against the user's actual uploaded object in IMAGE ${userPhotoIdx}. REJECT IMMEDIATELY if IMAGE 1 swaps to a completely different box/object type, loses its hinged/folding flaps, ignores its real silhouette/proportions, OR contradicts the user's confirmed openingMechanism${input.openingMechanism ? ` ("${input.openingMechanism}")` : ""}!` : ""}
${isIntermediateStep && hasTargetSketch ? `- CRITICAL INTERMEDIATE STEP GATE (Step ${input.stepNumber} of ${input.totalSteps}): REJECT IMMEDIATELY if IMAGE 1 looks identical or nearly identical to the already-assembled final build shown in IMAGE ${targetIdx}! Set fixInstruction strictly to "SHOW IN-PROGRESS RAW PARTS ONLY — NOT THE ASSEMBLED FINAL BUILD".` : ""}
${isFinalStepCheck && hasTargetSketch ? `- CRITICAL FINAL-STEP PARITY GATE: IMAGE 1 MUST match the completed assembled build in IMAGE ${targetIdx} 1-to-1 with ALL major parts attached (e.g., if IMAGE ${targetIdx} has a vented top deck, upper tray, lid, or divider grid, REJECT IMMEDIATELY if IMAGE 1 is missing it or only shows an incomplete base frame!).` : ""}
${isFlatLineArtMode ? `0) STRICT 2D LINE-ART STYLE LOCK (CRITICAL): IMAGE 1 MUST be a crisp flat 2D technical line-art illustration with uniform dark ink outlines and flat vector-style fills on a clean light #FAFDFC background. REJECT IMMEDIATELY if IMAGE 1 looks like a photorealistic camera photograph, shiny realistic 3D plastic render, or bare empty product photo!` : ""}
1) MANDATORY STRUCTURAL FEATURE & PROP PRESENCE: Based on "${input.expectedAction}"${input.expectedFeatures ? ` ("${input.expectedFeatures}")` : ""}, IMAGE 1 MUST VISIBLY depict the exact engineered cut/modification AND props:
   - REJECT IMMEDIATELY if the main tray/bottle/box looks empty or unmodified without the promised cuts, tabs, memo cards, binder clips, rubber bands, stacked twin tray, notched dividers, drain holes, or sprouts!
   - If notched divider strips / slotted dividers / pocket flaps are promised: interlocking divider strips OR folded divider tabs MUST visibly divide the tray interior — REJECT immediately if it only shows an empty undivided tray!
   - If memo/note card + corner tabs + binder clips are promised: corner rim slots, an upright folded note card, and clips/pins MUST be visibly drawn!
   - If U-shaped cable slots, rim notches, or corner slots are promised: U-shaped cutouts MUST visibly interrupt the tray rim!
   - If drainage holes or air vents are promised: perforations/slots MUST be visibly pierced!
   ${input.cardType === "measure_mark" || input.stepNumber === 2 ? "- Marking step: IMAGE 1 MUST visibly show drawn guide/mark lines on the uncut material and NO scissors." : ""}
   ${input.cardType === "cut_prep" ? "- Cutting step: IMAGE 1 MUST visibly show separated/cut parts or slots/holes matching the final concept cut pattern — NOT intact uncut sheets and NOT messy spirals." : ""}
   ${input.cardType === "assembly" ? "- Assembly step: IMAGE 1 MUST visibly show parts joining/interlocking cleanly together." : ""}
2) STEP-TO-STEP CONTINUITY, TAB/SLOT PARITY & NO HALLUCINATED HARDWARE:
   ${hasComparison ? "- REJECT if IMAGE 1 morphs the cut geometry (e.g., straight vertical slits turning into diagonal spiral ribbons, closed containers turning into open baskets) compared to IMAGE 2 or the target concept sketch." : ""}
   - PAIRED PIECE & TAB/SLOT PARITY: For paired cardboard parts (e.g., bookends base plates, left/right side supports), REJECT if paired pieces look unequal in size or if tabs/slots/notches change shape or count between Step 3 (cut pieces), Step 4 (assembled base frame), and IMAGE ${targetIdx}.
   - GLASS BOTTLE SILHOUETTE LOCK: If materialSpec specifies a narrow-neck square/rectangular glass bottle, REJECT IMMEDIATELY if IMAGE 1 morphs it into a wide-mouth mason jar or round canning jar!
   - REJECT immediately if IMAGE 1 introduces unmentioned wire hooks, central metal rods, axles, or extra unrequested parts.
2) REFERENCE SILHOUETTE & SMOOTH-WALL FIDELITY: Match "${input.materialSpec || "the specified material"}". If a black thermoformed plastic food tray is used: it MUST have thin ~1–1.5 mm walls, SMOOTH flat sloped outer walls (REJECT if vertical ribs/fluting appear on outer sides!), rounded corners, outward flared top rim/lip, and embossed square waffle-grid interior floor. REJECT thick brick walls or sharp 90-degree wooden/cardboard crate corners.
3) REAL-WORLD SCALE REALISM: Check proportions against physical dimensions in materialSpec (e.g. ~8.8 x 11.2 x 2.5 cm). Secondary props (coins ~2.5 cm, paper clips ~3 cm, SD cards ~2.4x3.2 cm, USB cables, microgreen sprouts) MUST look accurately sized relative to the tray — REJECT microscopic doll-house props or giant props.
4) ZERO DEFECTS & ZERO TEXT: Reject immediately if IMAGE 1 contains baked-in text, numbers, "cm" labels, part callout tags like "TRAY 1" or "BOTTLE 1", dimension arrows, dashed measurement callout labels, floating leaves/scraps, stray random green/beige blocks, giant melted glue blobs, upside-down fused objects, or background clutter.
5) NO STEP DUPLICATION: ${hasComparison ? "Reject if IMAGE 1 looks nearly identical / unchanged compared to IMAGE 2 (Step N-1)." : "Check that all parts look structurally coherent and grounded."}
6) PHYSICAL CONSERVATION & TOPOLOGICAL HONESTY: Reject immediately if hollow cut cylinder rings suddenly morph into solid flat molded industrial discs/flanges or central hubs, OR if a single-bottle build shows impossible extra bottle necks/caps/bases that didn't exist in the source material.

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

  if (targetSketchImg) {
    parts.push({
      inlineData: {
        mimeType: targetSketchImg.mimeType,
        data: targetSketchImg.data,
      },
    });
  }

  if (userPhotoImg) {
    parts.push({
      inlineData: {
        mimeType: userPhotoImg.mimeType,
        data: userPhotoImg.data,
      },
    });
  }

  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: { timeout: 8500 },
  });

  // Single fast QA pass on gemini-3.8-flash to eliminate multi-model blocking overhead
  try {
    const res = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        maxOutputTokens: 180,
        temperature: 0.1,
      },
    });
    if (res.text?.trim()) {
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
    }
  } catch {
    // Fail open cleanly if QA times out
  }

  return { pass: true, checked: false };
}
