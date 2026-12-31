import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { resolveLocalAssetSlug } from "@/lib/conceptAssetManifest";
import {
  cleanBase64,
  generateStructuredJsonWithFailover,
  type ImageInput,
  parseModelJson,
} from "@/lib/gemini";

export const maxDuration = 60;

interface VerifyBuildRequestBody {
  proofImageBase64?: string;
  mimeType?: string;
  conceptTitle?: string;
  conceptDescription?: string;
  conceptSlug?: string;
  targetFinalReference?: string;
  detectedMaterials?: string[];
  language?: "en" | "ar";
}

function parseDataUrl(url: string): { mimeType: string; data: string } | null {
  const m = url.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], data: m[2] };
}

function resolveReferencePart(
  slug?: string,
  refUrl?: string
): { mimeType: string; data: string } | null {
  if (slug) {
    const matched = resolveLocalAssetSlug(slug, "sketch");
    if (matched) {
      try {
        const diskPath = path.join(
          process.cwd(),
          "public",
          "images",
          "concepts",
          "sketch",
          `${matched}.webp`
        );
        if (fs.existsSync(diskPath)) {
          const buf = fs.readFileSync(diskPath);
          return { mimeType: "image/webp", data: buf.toString("base64") };
        }
      } catch {
        // Ignore missing disk asset
      }
    }
  }
  if (refUrl && refUrl.startsWith("data:image/")) {
    return parseDataUrl(refUrl);
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as VerifyBuildRequestBody;
    const language = body.language === "ar" ? "ar" : "en";
    const proofRaw = body.proofImageBase64?.trim();

    if (!proofRaw) {
      return NextResponse.json(
        {
          error:
            language === "ar"
              ? "يرجى إرفاق صورة للقطعة المكتملة أولاً."
              : "Please attach a photo of your finished build first.",
        },
        { status: 400 }
      );
    }

    const conceptTitle = body.conceptTitle?.trim() || "Upcycled Build";
    const conceptDescription = body.conceptDescription?.trim() || "";
    const detectedMaterials = Array.isArray(body.detectedMaterials)
      ? body.detectedMaterials.filter((m): m is string => typeof m === "string" && m.trim().length > 0)
      : [];

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      return NextResponse.json(
        {
          error:
            language === "ar"
              ? "خدمة التحقق غير مهيأة حالياً. يرجى المحاولة لاحقاً."
              : "Build verification is temporarily unavailable. Please try again later.",
        },
        { status: 503 }
      );
    }

    const proofMime =
      parseDataUrl(proofRaw)?.mimeType || body.mimeType || "image/jpeg";
    const proofData = cleanBase64(proofRaw);

    const refPart = resolveReferencePart(
      body.conceptSlug,
      body.targetFinalReference
    );

    const langRule =
      language === "ar"
        ? "Write 'reason' and 'feedback' in clear, friendly Modern Standard Arabic."
        : "Write 'reason' and 'feedback' in clear, friendly Grade 6–8 English.";

    const systemInstruction = `You are a fair, sharp DIY Build Verifier & Anti-Cheat Inspector. ${langRule}
Inspect IMAGE 1 (the user's proof photo)${refPart ? " and compare its general idea against IMAGE 2 (the target blueprint sketch reference)." : "."}

Evaluate TWO mandatory gates:
1) FUNCTIONAL & CONCEPT MATCH (NOT strict pixel matching):
   - Planned Build: "${conceptTitle}"
   - Description: "${conceptDescription}"
   - Expected Material Family: ${detectedMaterials.length > 0 ? detectedMaterials.join(", ") : "recycled household material"}
   - Be encouraging about natural DIY imperfections, color differences, tape/glue marks, or creative personal tweaks.
   - Approve (` + "`verified: true`" + `) ONLY if IMAGE 1 clearly represents a real-world object serving the SAME core purpose, idea, and material family (reject unrelated objects, raw uncut trash, empty table, selfies, pets, etc.).

2) AUTHENTICITY / ANTI-AI & ANTI-SCREEN CHECK:
   - Set ` + "`isLikelyAiOrScreen: true`" + ` if IMAGE 1 shows ANY strong sign of cheating:
     * Photographing a phone/tablet/laptop/monitor screen displaying the app's preview sketch, a web page, or a stock photo (moiré lines, pixels, device bezel, flat backlit screen glare).
     * Obvious AI-generated / 3D-render / illustration look (overly synthetic flawless studio lighting, garbled textures, impossible geometry/physics, floating parts, flat vector line-art, or identical match to IMAGE 2).
   - Real home photos (phone camera grain, normal desk/floor/hand/room clutter, natural shadows, slight crooked cuts) MUST have ` + "`isLikelyAiOrScreen: false`" + `.

Return STRICT JSON ONLY:
{
  "verified": boolean,
  "isLikelyAiOrScreen": boolean,
  "confidence": number,
  "reason": string,
  "feedback": string
}`;

    const userText = `Verify whether IMAGE 1 is a genuine, real-world physical DIY build matching "${conceptTitle}"${refPart ? " (IMAGE 2 is the reference blueprint sketch)." : "."}`;

    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [
      { text: userText },
      { inlineData: { mimeType: proofMime, data: proofData } },
    ];
    if (refPart) {
      parts.push({
        text: "IMAGE 2 (Target blueprint sketch reference — compare concept/purpose only; REJECT if IMAGE 1 is a photo of this screen or an exact digital copy):",
      });
      parts.push({
        inlineData: { mimeType: refPart.mimeType, data: refPart.data },
      });
    }

    const imagesForFailover: ImageInput[] = [
      { base64: proofData, mimeType: proofMime },
    ];

    const { text } = await generateStructuredJsonWithFailover({
      geminiKey,
      systemInstruction,
      userText,
      images: imagesForFailover,
      parts,
      maxOutputTokens: 700,
      temperature: 0.2,
    });

    interface RawVerifyPayload {
      verified?: boolean;
      isLikelyAiOrScreen?: boolean;
      confidence?: number;
      reason?: string;
      feedback?: string;
    }

    const parsed = parseModelJson<RawVerifyPayload>(text);
    const isLikelyAiOrScreen = Boolean(parsed.isLikelyAiOrScreen);
    const verified = Boolean(parsed.verified) && !isLikelyAiOrScreen;
    const rawConfidence = Number(parsed.confidence);
    const confidence = Number.isFinite(rawConfidence)
      ? Math.max(0, Math.min(1, rawConfidence > 1 ? rawConfidence / 100 : rawConfidence))
      : 0.5;

    const reason =
      parsed.reason?.trim() ||
      (verified
        ? language === "ar"
          ? "تطابق جيد مع الفكرة المطلوبة وصورة حقيقية واضحة."
          : "Matches the planned build and appears to be a real-world photo."
        : isLikelyAiOrScreen
          ? language === "ar"
            ? "يبدو أن الصورة مولّدة أو ملتقطة من شاشة."
            : "The photo appears to be digitally generated or photographed from a screen."
          : language === "ar"
            ? "العنصر في الصورة لا يطابق المشروع المطلوب."
            : "The object in the photo does not match this project yet.");

    const feedback =
      parsed.feedback?.trim() ||
      (verified
        ? language === "ar"
          ? "عمل رائع! استمتع بقطعتك الجديدة."
          : "Great craftsmanship! Enjoy your newly earned +100 points."
        : isLikelyAiOrScreen
          ? language === "ar"
            ? "يرجى تصوير القطعة الحقيقية التي صنعتها بإضاءة المنزل العادية."
            : "Please take a real phone photo of your physical DIY build on a table or in your hand."
          : language === "ar"
            ? "تأكد من إظهار القطعة المكتملة بوضوح ثم أعد المحاولة."
            : "Make sure your finished build is clearly visible and try taking another photo.");

    return NextResponse.json({
      verified,
      isLikelyAiOrScreen,
      confidence,
      reason,
      feedback,
    });
  } catch (err) {
    console.error(
      "[verify-build] server error:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      {
        error: "Verification is temporarily unavailable. Please tap Verify again.",
      },
      { status: 502 }
    );
  }
}
