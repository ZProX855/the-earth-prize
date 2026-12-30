import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const TARGET_URL = process.env.QA_URL || "http://127.0.0.1:3000";
const QA_SAMPLE = process.env.QA_SAMPLE || "";
const OUT_DIR = path.resolve(process.cwd(), "qa-screenshots");

const GENERIC_LABEL_REGEX = /\b(Top Detail|Base Unit)\b|^\s*Assembly\s*$/i;
const PLANTER_LEAK_REGEX = /\b(wick|potting\s*soil|water\s*reservoir)\b|THREAD WICK/i;
const CARDBOARD_IMPOSSIBLE_REGEX =
  /\b(water|liquid|hydro|planter|soil|basin|reservoir|cylinder|bottle|plastic\s*cap|straw|wick)\b/i;

function resolveExecutablePath() {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.endsWith(".png") || f.endsWith(".json")) {
      fs.unlinkSync(path.join(OUT_DIR, f));
    }
  }

  const executablePath = resolveExecutablePath();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  const report = {
    targetUrl: TARGET_URL,
    timestamp: new Date().toISOString(),
    concepts: [],
    steps: [],
    issues: [],
  };

  try {
    await page.goto(TARGET_URL, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForTimeout(500);

    // Dismiss onboarding reliably once React hydration attaches listeners
    const getStarted = page.getByRole("button", { name: /Get Started/i });
    const guestBtn = page.getByRole("button", { name: /Continue as Guest/i });
    const toToolsBtn = page.getByRole("button", { name: /Tools & Build Goal/i });

    for (let attempt = 0; attempt < 10; attempt++) {
      if (await toToolsBtn.isVisible().catch(() => false)) break;
      if (await guestBtn.isVisible().catch(() => false)) {
        await guestBtn.click().catch(() => {});
        await page.waitForTimeout(500);
        continue;
      }
      if (await getStarted.isVisible().catch(() => false)) {
        await getStarted.click().catch(() => {});
        await page.waitForTimeout(600);
        continue;
      }
      await page.waitForTimeout(500);
    }

    // Wait for Step 1 to appear, optionally select QA_SAMPLE (e.g. "Kraft Box"), then move to Step 2
    await toToolsBtn.waitFor({ state: "visible", timeout: 15000 });
    if (QA_SAMPLE) {
      const sampleBtn = page.getByRole("button", {
        name: new RegExp(QA_SAMPLE, "i"),
      });
      if (await sampleBtn.first().isVisible().catch(() => false)) {
        await sampleBtn.first().click();
        await page.waitForTimeout(250);
      }
    }
    await toToolsBtn.scrollIntoViewIfNeeded();
    await toToolsBtn.click();

    // Trigger Step 2 -> Step 3 -> Step 4 (3 Concepts Deck)
    const exploreBtn = page.getByRole("button", { name: /Explore 3 Ideas/i });
    await exploreBtn.waitFor({ state: "visible", timeout: 10000 });
    await exploreBtn.scrollIntoViewIfNeeded();
    await exploreBtn.click();

    // Wait up to 65s for 3 Concept Cards to render
    const genBlueprintBtn = page.getByRole("button", { name: /Generate Blueprint/i });
    await genBlueprintBtn.waitFor({ state: "visible", timeout: 65000 });
    await page.waitForTimeout(450);

    // Inspect all 3 concepts (either loaded sketch .webp OR sleek architectural fallback card)
    for (let cIdx = 0; cIdx < 3; cIdx++) {
      await page
        .locator('[data-concept-preview="true"]')
        .first()
        .waitFor({ state: "visible", timeout: 5000 })
        .catch(() => {});
      await page.waitForTimeout(350);

      const cardMeta = await page.evaluate(() => {
        const heading = document.querySelector("h3");
        const box = document.querySelector('[data-concept-preview="true"]');
        const img = box?.querySelector("img");
        const fallback = box?.querySelector('[data-architectural-fallback="true"], [data-gemini-loader="true"]');
        const nav = document.querySelector('nav[aria-label="Primary navigation"]');
        const imgRect = img?.getBoundingClientRect();
        const fallbackRect = fallback?.getBoundingClientRect();
        const hasLoadedImg = Boolean(
          img && img.complete && img.naturalWidth > 100 && imgRect && imgRect.height > 100
        );
        const hasBrokenImg = Boolean(img && (!img.complete || img.naturalWidth === 0));
        const hasFallback = Boolean(fallback && fallbackRect && fallbackRect.height > 100);
        return {
          title: heading?.textContent?.trim() || "",
          hasDiagram: hasLoadedImg || hasFallback,
          hasBrokenImg,
          diagramSrc: img?.getAttribute("src") || (hasFallback ? "architectural-card" : ""),
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
          hasNav: Boolean(nav),
        };
      });

      report.concepts.push({ index: cIdx + 1, ...cardMeta });
      await page.screenshot({
        path: path.join(OUT_DIR, `step-concept-0${cIdx + 1}.png`),
        fullPage: false,
      });

      if (cardMeta.hasBrokenImg) {
        report.issues.push(
          `Concept ${cIdx + 1}: broken image (${cardMeta.diagramSrc}).`
        );
      }
      if (!cardMeta.hasDiagram) {
        report.issues.push(
          `Concept ${cIdx + 1}: missing sketch preview or architectural fallback card.`
        );
      }
      if (/kraft/i.test(QA_SAMPLE) && CARDBOARD_IMPOSSIBLE_REGEX.test(cardMeta.title)) {
        report.issues.push(
          `Concept ${cIdx + 1}: impossible cardboard concept title "${cardMeta.title}".`
        );
      }
      if (cardMeta.overflowX) {
        report.issues.push(`Concept ${cIdx + 1}: horizontal overflow detected.`);
      }

      if (cIdx < 2) {
        const nextConceptBtn = page.getByRole("button", { name: "Next concept" });
        if (await nextConceptBtn.isEnabled()) {
          await nextConceptBtn.click();
          await page.waitForTimeout(650);
        }
      }
    }

    // Check duplicate concept titles
    const distinctTitles = new Set(
      report.concepts.map((c) => c.title.toLowerCase()).filter(Boolean)
    );
    if (distinctTitles.size < report.concepts.length) {
      report.issues.push(
        `Duplicate concept titles detected: ${report.concepts.map((c) => c.title).join(" | ")}`
      );
    }

    // Click "Generate Blueprint" on active concept (3rd or whichever is selected)
    await genBlueprintBtn.click();

    // Wait up to 65s for Step 4 Blueprint Carousel
    const stepPills = page.locator('button[aria-label^="View step "]');
    await stepPills.first().waitFor({ state: "visible", timeout: 65000 });
    await page.waitForTimeout(450);

    const totalSteps = await stepPills.count();
    const chosenTitle =
      (await page.locator("h2").first().textContent().catch(() => ""))?.trim() || "";
    const isPlanterTitle = /planter|herb|hydro|plant|propagat/i.test(chosenTitle);

    for (let i = 0; i < totalSteps; i++) {
      await stepPills.nth(i).click();
      await page.waitForTimeout(750);

      // Measure everything cleanly while settled at top of step, then check bottom scroll clearance against fixed BottomNav
      const stepCheck = await page.evaluate(
        ({ stepNum, isPlanter, genericRegexSrc, planterRegexSrc }) => {
          const genericRe = new RegExp(genericRegexSrc, "i");
          const planterRe = new RegExp(planterRegexSrc, "i");

          const heading = document.querySelector("h3")?.textContent?.trim() || "";
          const badge = document.body.innerText.match(
            /STEP \d+ \/ \d+/i
          )?.[0] || "";
          const svg = document.querySelector('svg[aria-label^="Technical illustration:"]');
          const svgRect = svg?.getBoundingClientRect();

          const svgTexts = svg
            ? Array.from(svg.querySelectorAll("text"))
                .map((n) => n.textContent?.trim() || "")
                .filter(Boolean)
            : [];

          const genericHits = svgTexts.filter((txt) => genericRe.test(txt));
          const cardText = document.body.innerText || "";
          const planterLeakHits = !isPlanter
            ? [...svgTexts, heading, ...cardText.split("\n").filter((l) => l.includes("THREAD WICK"))]
                .filter((t) => planterRe.test(t))
            : [];

          // Check overflowing text elements inside main viewport
          const overflowEls = [];
          for (const el of Array.from(document.querySelectorAll("h2, h3, span, p"))) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const cs = getComputedStyle(el);
            if (cs.overflowX === "auto" || cs.overflowX === "scroll") continue;
            if (el.scrollWidth > el.clientWidth + 6 && cs.textOverflow !== "ellipsis") {
              overflowEls.push(el.textContent?.trim().slice(0, 40) || "el");
            }
          }

          // Scroll to absolute bottom to verify fixed BottomNav never traps the lowest CTA
          window.scrollTo(0, document.documentElement.scrollHeight);
          const nav = document.querySelector('nav[aria-label="Primary navigation"]');
          const navRect = nav?.getBoundingClientRect();
          let navOverlapsInteractive = false;
          const lowestAction = Array.from(document.querySelectorAll("button")).find((b) =>
            /Scan another waste photo|I Built This|Save Blueprint/i.test(b.textContent || "")
          );
          if (lowestAction && navRect) {
            const btnRect = lowestAction.getBoundingClientRect();
            navOverlapsInteractive = btnRect.bottom > navRect.top + 4;
          }
          window.scrollTo(0, 0);

          return {
            step: stepNum,
            badge,
            title: heading,
            hasDiagram: Boolean(svgRect && svgRect.width > 120 && svgRect.height > 120),
            svgLabels: svgTexts,
            genericHits,
            planterLeakHits,
            overflowCount: overflowEls.length,
            overflowSamples: overflowEls.slice(0, 3),
            navPresent: Boolean(navRect && navRect.height > 40),
            navOverlapsInteractive,
            docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
          };
        },
        {
          stepNum: i + 1,
          isPlanter: isPlanterTitle,
          genericRegexSrc: GENERIC_LABEL_REGEX.source,
          planterRegexSrc: PLANTER_LEAK_REGEX.source,
        }
      );

      report.steps.push(stepCheck);

      await page.evaluate(() => {
        const fig = document.querySelector('svg[aria-label^="Technical illustration:"]');
        fig?.closest(".rounded-3xl")?.scrollIntoView({ block: "start" });
      });
      await page.waitForTimeout(150);
      const padded = String(i + 1).padStart(2, "0");
      await page.screenshot({
        path: path.join(OUT_DIR, `step-${padded}.png`),
        fullPage: false,
      });

      if (!stepCheck.hasDiagram) {
        report.issues.push(`Step ${i + 1}: missing or collapsed technical diagram.`);
      }
      if (stepCheck.genericHits.length > 0) {
        report.issues.push(
          `Step ${i + 1}: generic label(s) found: ${stepCheck.genericHits.join(", ")}`
        );
      }
      if (stepCheck.planterLeakHits.length > 0) {
        report.issues.push(
          `Step ${i + 1}: planter terms leaked into "${chosenTitle}": ${stepCheck.planterLeakHits.join(", ")}`
        );
      }
      if (stepCheck.navOverlapsInteractive || !stepCheck.navPresent) {
        report.issues.push(`Step ${i + 1}: BottomNav overlap or missing nav bar.`);
      }
      if (stepCheck.docOverflowX) {
        report.issues.push(`Step ${i + 1}: horizontal page overflow detected.`);
      }
    }
  } catch (err) {
    await page
      .screenshot({ path: path.join(OUT_DIR, "debug-crash.png"), fullPage: true })
      .catch(() => {});
    throw err;
  } finally {
    await browser.close();
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "qa-report.json"),
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("=== QA REPORT SUMMARY ===");
  console.log("Concepts checked:", report.concepts.length);
  console.log("Blueprint steps checked:", report.steps.length);
  console.log("Issues found:", report.issues.length);
  if (report.issues.length > 0) {
    console.error("ISSUES:", report.issues);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("QA agent crashed:", err);
  process.exit(1);
});
