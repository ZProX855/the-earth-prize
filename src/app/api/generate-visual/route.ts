import { InferenceClient } from "@huggingface/inference";
import { NextResponse } from "next/server";
import type { DetectedWasteItem, VisualArchetype } from "@/types/studio";

export const maxDuration = 60;

interface GenerateVisualRequest {
  prompt?: string;
  projectTitle?: string;
  visualArchetype?: VisualArchetype;
  itemsDetected?: DetectedWasteItem[];
  style?: "concept" | "finish";
}

function buildTailoredStudioPrompt(req: GenerateVisualRequest): string {
  const title = req.projectTitle?.trim() || "Upcycled Studio Piece";
  const materialsList =
    Array.isArray(req.itemsDetected) && req.itemsDetected.length > 0
      ? req.itemsDetected
          .map((i) => `${i.quantity ?? 1} ${i.label} (${i.material})`)
          .join(", ")
      : "recycled PET bottle and natural craft accents";

  switch (req.visualArchetype) {
    case "self_watering_planter":
      return `Photorealistic studio product photo of "${title}": a DIY self-watering herb planter crafted from a clear ribbed PET plastic bottle wrapped neatly in natural braided jute twine and matte linen ribbon, vibrant green basil herb growing in dark soil with white pebbles on top funnel, straw wick dipping straight through bottle cap into clear water reservoir below, soft diffused daylight on a clean cool off-white pedestal, ultra sharp, no text, no watermarks.`;
    case "desk_caddy":
      return `Photorealistic studio product photo of "${title}": a modular desktop stationery organizer crafted from cleanly trimmed ribbed PET bottles wrapped in matte kraft paper, muted teal washi trim and jute cord, nestled inside an upcycled kraft board tray holding pens and highlighters, soft diffused daylight on a clean neutral studio desk, no text.`;
    case "cap_mosaic":
      return `Photorealistic overhead studio product photo of "${title}": a bespoke geometric mosaic coaster tray assembled on recycled kraft board arranged cleanly with blue and teal plastic bottle caps sealed with natural matte varnish, soft daylight on a clean neutral stone surface, no text.`;
    case "cable_spool":
      return `Photorealistic studio product photo of "${title}": a minimalist travel cable organizer spool crafted from two trimmed ribbed bottle collars joined around a matte kraft cylinder core with a neatly coiled teal USB-C charging cable wrapped around it, clean neutral surface, soft studio lighting, no text.`;
    case "drawer_divider":
      return `Photorealistic isometric studio product photo of "${title}": an upcycled kraft cardboard organizer tray neatly partitioned with cleanly trimmed bottle-base compartments wrapped in crisp cream linen paper, storing desk essentials, soft studio daylight on clean off-white table, no text.`;
    case "vertical_planter":
      return `Photorealistic editorial studio photo of "${title}": a sleek two-tier vertical botanical bottle planter crafted from ribbed PET bottles wrapped in matte sage linen cuffs suspended cleanly on braided jute cords, holding lush trailing green herbs against a pale plaster wall, soft daylight, no text.`;
    case "garden_spinner":
    case "kinetic_mobile":
      return `Photorealistic outdoor balcony studio product photo of "${title}": a sculptural kinetic wind spinner crafted from a clear ribbed PET bottle sliced into uniform curved 1.5 cm wind-catching blades accented in muted teal trim, balanced vertically on a slim pivot straw and blue balance cap, soft natural breeze daylight on a clean stone terrace background, no text.`;
    case "bird_feeder":
      return `Photorealistic studio product photo of "${title}": a refined minimalist outdoor gravity bird feeder crafted from a clear ribbed PET bottle wrapped at the collar in natural twine and muted teal weather tape, clean perch dowel, seed tray base filled with seeds, soft daylight against neutral stone, no text.`;
    case "lamp_diffuser":
      return `Photorealistic studio product photo of "${title}": an architectural minimalist bedside table lamp crafted from a ribbed recycled PET bottle diffuser shade resting on a warm kraft-wrapped base glowing softly with warm 2700K LED light on a cool off-white pedestal, no text.`;
    case "cardboard_desk_tray":
    case "cardboard_phone_stand":
    case "cardboard_mail_pocket":
    case "cardboard_magazine_holder":
    case "cardboard_cable_box":
    case "cardboard_acoustic_amplifier":
      return `Photorealistic studio product photo of "${title}": a crisp architectural upcycled organizer crafted cleanly from folded corrugated kraft cardboard panels edged with muted teal linen trim, clean geometric lines, soft studio daylight on a neutral pedestal, zero plastic, no text.`;
    default:
      return `Photorealistic studio product photography of "${title}", a finished DIY upcycled design object handcrafted from ${materialsList} neatly styled with matte kraft paper, natural jute twine, and muted-teal linen trim on a clean neutral studio pedestal in soft natural daylight, ultra-clean commercial craft look, no text, no watermarks. ${req.prompt || ""}`;
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateVisualRequest;
    const hfToken = process.env.HF_TOKEN?.trim();

    if (!hfToken) {
      return NextResponse.json(
        {
          fallback: true,
          error: "HF_TOKEN is not configured yet.",
          visualArchetype: body.visualArchetype ?? "desk_caddy",
        },
        { status: 200 }
      );
    }

    const prompt = buildTailoredStudioPrompt(body);
    const client = new InferenceClient(hfToken);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 38000);

    const candidates: Array<{ model: string; steps: number }> = [
      { model: "black-forest-labs/FLUX.1-schnell", steps: 4 },
      { model: "stabilityai/stable-diffusion-3-medium-diffusers", steps: 20 },
    ];

    const errors: string[] = [];
    try {
      for (const candidate of candidates) {
        try {
          const dataUrl = await client.textToImage(
            {
              model: candidate.model,
              inputs: prompt,
              parameters: {
                width: 768,
                height: 576,
                num_inference_steps: candidate.steps,
              },
            },
            {
              outputType: "dataUrl",
              signal: controller.signal,
            }
          );

          if (dataUrl && dataUrl.startsWith("data:")) {
            return NextResponse.json({
              fallback: false,
              imageDataUrl: dataUrl,
              modelUsed: candidate.model,
              visualArchetype: body.visualArchetype ?? "desk_caddy",
            });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`${candidate.model}: ${msg}`);
          console.warn(`[generate-visual] ${candidate.model} failed ->`, msg);
        }
      }

      return NextResponse.json(
        {
          fallback: true,
          error: errors[0] || "Image generation rate-limited. Showing custom blueprint preview.",
          visualArchetype: body.visualArchetype ?? "desk_caddy",
        },
        { status: 200 }
      );
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return NextResponse.json(
      {
        fallback: true,
        error: isAbort
          ? "Finish preview timed out. Showing custom blueprint preview."
          : err instanceof Error
            ? err.message
            : "Could not render finish photo.",
      },
      { status: 200 }
    );
  }
}
