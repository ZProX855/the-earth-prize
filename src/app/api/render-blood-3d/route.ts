import { NextResponse } from "next/server";
import {
  renderWithBloodWorker,
  type CompileBloodSceneInput,
} from "@/lib/renderers/blood3D";

export const maxDuration = 35;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CompileBloodSceneInput;
    const result = await renderWithBloodWorker(body);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not prepare 3D Blood preview.",
      },
      { status: 400 }
    );
  }
}
