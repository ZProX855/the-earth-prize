import { NextResponse } from "next/server";
import {
  ensureStepVisualPromptDNA,
  generateStepImageWithMuapi,
  MuapiError,
} from "@/lib/imageProviders/muapiNanoBanana";

export const maxDuration = 60;

interface GenerateStepImageBody {
  prompt?: string;
  aspect_ratio?: "4:3" | "1:1" | "16:9" | "3:4";
  step_number?: number;
  title?: string;
  instruction?: string;
  card_type?: string;
  keep_cm?: number;
  discard_cm?: number;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateStepImageBody;
    const cutCm =
      typeof body.keep_cm === "number" && body.keep_cm > 0
        ? body.keep_cm
        : typeof body.discard_cm === "number" && body.discard_cm > 0
          ? body.discard_cm
          : undefined;

    const finalPrompt = ensureStepVisualPromptDNA({
      rawPrompt: body.prompt,
      title: body.title,
      instruction: body.instruction,
      cardType: body.card_type,
      cutCm,
    });

    const result = await generateStepImageWithMuapi({
      prompt: finalPrompt,
      aspectRatio: body.aspect_ratio ?? "4:3",
      pollIntervalMs: 2000,
      timeoutMs: 48000,
    });

    return NextResponse.json({
      success: true,
      step_number: body.step_number,
      imageUrl: result.imageUrl,
      requestId: result.requestId,
      model: result.model,
      aspectRatio: result.aspectRatio,
      prompt: finalPrompt,
    });
  } catch (err) {
    if (err instanceof MuapiError) {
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
        error: "Could not generate step illustration right now.",
      },
      { status: 502 }
    );
  }
}
