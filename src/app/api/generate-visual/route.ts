import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

interface GenerateVisualRequest {
  prompt?: string;
  projectTitle?: string;
  style?: "concept" | "finish";
}

function pickStudioFallback(prompt: string, title: string): string {
  const combined = `${prompt} ${title}`.toLowerCase();
  if (/lamp|lantern|glass|light|sconce/.test(combined)) {
    return "/images/market-glass-lamp.jpg";
  }
  if (/vase|reed|diffuser|flower|stem/.test(combined)) {
    return "/images/market-glass-vases.jpg";
  }
  if (/stand|laptop|tablet|cradle|tray|box|kraft/.test(combined)) {
    return "/images/market-kraft-stand.jpg";
  }
  if (/tote|bag|denim|pocket|wall/.test(combined)) {
    return "/images/market-denim-tote.jpg";
  }
  if (/basket|woven|planter|pot/.test(combined)) {
    return "/images/market-woven-baskets.jpg";
  }
  return "/images/market-denim-organizer.jpg";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateVisualRequest;
    const rawPrompt = body.prompt?.trim() || "";
    const projectTitle = body.projectTitle?.trim() || "Upcycled Studio Piece";
    const style = body.style === "finish" ? "finish" : "concept";

    const fallbackUrl = pickStudioFallback(rawPrompt, projectTitle);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey || !rawPrompt) {
      return NextResponse.json({
        imageDataUrl: fallbackUrl,
        isFallback: true,
      });
    }

    const styledPrompt = [
      rawPrompt,
      style === "finish"
        ? "Show the completed functional DIY project after applying high-end decorative finishes: cleanly trimmed edges wrapped in matte kraft paper, braided jute twine, or minimalist muted-teal linen accents. Looks like a boutique studio design piece, NEVER like raw trash."
        : "Minimalist studio product photography on a soft cool off-white (#F4F8F7) pedestal, natural diffused daylight, crisp soft shadow, no text, no watermarks.",
    ].join(" ");

    const ai = new GoogleGenAI({ apiKey });
    const candidateModels = [
      "gemini-nano-banana-2.1",
      "gemini-3.1-flash-lite-image",
    ];

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          config: {
            responseModalities: ["IMAGE", "TEXT"],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: styledPrompt }],
            },
          ],
        });

        const parts = response.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            const mime = part.inlineData.mimeType || "image/png";
            return NextResponse.json({
              imageDataUrl: `data:${mime};base64,${part.inlineData.data}`,
              isFallback: false,
            });
          }
        }
      } catch {
        // Try next candidate or studio fallback gracefully
      }
    }

    return NextResponse.json({
      imageDataUrl: fallbackUrl,
      isFallback: true,
    });
  } catch {
    return NextResponse.json({
      imageDataUrl: "/images/market-denim-organizer.jpg",
      isFallback: true,
    });
  }
}
