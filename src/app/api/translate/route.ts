import { NextResponse } from "next/server";
import {
  generateStructuredJsonWithFailover,
  parseModelJson,
} from "@/lib/gemini";

export const maxDuration = 30;

interface TranslateRequestBody {
  targetLang?: "en" | "ar";
  texts?: unknown;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as TranslateRequestBody;
    const targetLang: "en" | "ar" = body.targetLang === "ar" ? "ar" : "en";
    const rawTexts = Array.isArray(body.texts) ? body.texts : [];

    const texts = rawTexts
      .filter((item): item is string => typeof item === "string")
      .map((s) => s.trim().slice(0, 600))
      .slice(0, 40);

    if (texts.length === 0) {
      return NextResponse.json({ translations: [] });
    }

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      return NextResponse.json({ translations: texts, fallback: true });
    }

    const targetName =
      targetLang === "ar"
        ? "natural, crisp Modern Standard Arabic (suitable for a modern eco-design app in Egypt & MENA)"
        : "clean, natural, concise English";

    const systemInstruction = `You are a professional bilingual UI translator for "Scrapie", an upcycling & sustainable design studio in Egypt & MENA.
Translate every string in the input JSON array into ${targetName}.
STRICT RULES:
- Return JSON ONLY: { "translations": string[] } with the EXACT SAME array length and exact 1-to-1 order.
- Preserve numbers, measurements (cm, g, kg, km, min), currencies (EGP), and technical acronyms (CO₂, PET, HDPE, LED, FSC, USB-C, SD).
- Keep place names natural (e.g. "Zamalek, Cairo" <-> "الزمالك، القاهرة", "Maadi, Cairo" <-> "المعادي، القاهرة", "Alexandria" <-> "الإسكندرية", "New Cairo" <-> "القاهرة الجديدة", "Sheikh Zayed" <-> "الشيخ زايد").
- If a string is already in the target language, keep it unchanged (lightly polished only if needed).
- Do NOT add explanations, quotes, markdown, or extra array items.`;

    const userText = JSON.stringify({ texts });
    const { text } = await generateStructuredJsonWithFailover({
      geminiKey,
      systemInstruction,
      userText,
      parts: [{ text: userText }],
      maxOutputTokens: 2048,
      temperature: 0.15,
    });

    const parsed = parseModelJson<{ translations?: unknown }>(text);
    const out = Array.isArray(parsed.translations) ? parsed.translations : [];

    const normalized = texts.map((orig, idx) => {
      const candidate = out[idx];
      return typeof candidate === "string" && candidate.trim().length > 0
        ? candidate.trim()
        : orig;
    });

    return NextResponse.json({ translations: normalized, fallback: false });
  } catch (err) {
    console.warn(
      "[api/translate] fallback due to error:",
      err instanceof Error ? err.message : String(err)
    );
    return NextResponse.json({ translations: [], fallback: true }, { status: 200 });
  }
}
