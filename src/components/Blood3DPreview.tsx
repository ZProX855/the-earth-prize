"use client";

import { Box, Loader2, RefreshCw, Terminal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { GeminiGradientLoader } from "@/components/GeminiGradientLoader";
import type { CompileBloodSceneInput } from "@/lib/renderers/blood3D";

interface Blood3DPreviewProps extends CompileBloodSceneInput {
  className?: string;
}

type BloodWorkerMode =
  | "blood-http-worker"
  | "blood-worker-unreachable"
  | "blood-worker-unconfigured";

export function Blood3DPreview({
  className = "",
  ...sceneInput
}: Blood3DPreviewProps) {
  const [phase, setPhase] = useState<"checking" | "rendering" | "ready" | "offline">("checking");
  const [workerMode, setWorkerMode] = useState<BloodWorkerMode>(
    "blood-worker-unconfigured"
  );
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [workerImage, setWorkerImage] = useState<string | null>(null);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const checkAndRenderBlood = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("checking");
    setWorkerError(null);
    setWorkerImage(null);
    setModelUrl(null);

    // 1. Fast 5-second health check BEFORE starting a full render spinner
    const healthTimer = window.setTimeout(() => controller.abort(), 5500);
    try {
      const healthRes = await fetch("/api/render-blood-3d", {
        method: "GET",
        signal: controller.signal,
      });
      window.clearTimeout(healthTimer);

      const health = (await healthRes.json().catch(() => ({}))) as {
        workerConnected?: boolean;
        mode?: BloodWorkerMode;
        error?: string;
      };

      if (!healthRes.ok || !health.workerConnected) {
        setWorkerMode(health.mode || "blood-worker-unreachable");
        setWorkerError(
          health.error ||
            (health.mode === "blood-worker-unconfigured"
              ? "BLOOD_API_URL is not configured yet."
              : "Blood 3D worker is sleeping or offline.")
        );
        setPhase("offline");
        return;
      }
    } catch (err) {
      window.clearTimeout(healthTimer);
      if (abortRef.current !== controller) return;
      setWorkerMode("blood-worker-unreachable");
      setWorkerError(
        err instanceof Error && err.name === "AbortError"
          ? "Worker health check timed out after 5s."
          : "Blood 3D worker is sleeping or unreachable."
      );
      setPhase("offline");
      return;
    }

    if (abortRef.current !== controller) return;

    // 2. Worker is awake — proceed with POST /render (25s backend + 27s client cap)
    setPhase("rendering");
    const renderTimer = window.setTimeout(() => controller.abort(), 27000);
    try {
      const res = await fetch("/api/render-blood-3d", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          title: sceneInput.title,
          visualArchetype: sceneInput.visualArchetype,
          usedMaterials: sceneInput.usedMaterials,
          materialVisualSpec: sceneInput.materialVisualSpec,
          geometryInstruction: sceneInput.geometryInstruction,
          referenceSketchImage: sceneInput.referenceSketchImage,
          stepCardType: sceneInput.stepCardType,
          targetItems: sceneInput.targetItems,
          keepCm: sceneInput.keepCm,
        }),
      });
      window.clearTimeout(renderTimer);

      const data = (await res.json().catch(() => ({}))) as {
        mode?: BloodWorkerMode;
        workerConnected?: boolean;
        imageDataUrl?: string;
        modelUrl?: string;
        error?: string;
      };

      if (data.workerConnected && (data.imageDataUrl || data.modelUrl)) {
        setWorkerMode("blood-http-worker");
        setWorkerImage(data.imageDataUrl || null);
        setModelUrl(data.modelUrl || null);
        setPhase("ready");
      } else {
        setWorkerMode(data.mode || "blood-worker-unreachable");
        setWorkerError(data.error || "Could not render Blood 3D frame.");
        setPhase("offline");
      }
    } catch (err) {
      window.clearTimeout(renderTimer);
      if (abortRef.current !== controller) return;
      setWorkerMode("blood-worker-unreachable");
      setWorkerError(
        err instanceof Error && err.name === "AbortError"
          ? "3D render timed out."
          : "Blood 3D worker connection failed."
      );
      setPhase("offline");
    }
  }, [
    sceneInput.title,
    sceneInput.visualArchetype,
    sceneInput.usedMaterials,
    sceneInput.materialVisualSpec,
    sceneInput.geometryInstruction,
    sceneInput.referenceSketchImage,
    sceneInput.stepCardType,
    sceneInput.targetItems,
    sceneInput.keepCm,
  ]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void checkAndRenderBlood();
    });
    return () => {
      window.cancelAnimationFrame(id);
      abortRef.current?.abort();
    };
  }, [checkAndRenderBlood]);

  if (phase === "checking") {
    return (
      <div
        data-blood-3d="true"
        className={`relative z-20 flex h-full w-full flex-col items-center justify-center rounded-2xl bg-[#FAFDFC] p-4 text-center ${className}`}
      >
        <Loader2 size={20} className="mb-2 animate-spin text-[#119DA4]" />
        <p className="text-xs font-bold text-[#114B5F]">
          Checking Blood 3D worker…
        </p>
        <p className="mt-0.5 text-[10px] text-[#4A6068]">5s fast health check</p>
      </div>
    );
  }

  if (phase === "rendering") {
    return (
      <div
        className={`relative z-20 h-full w-full overflow-hidden rounded-2xl ${className}`}
      >
        <GeminiGradientLoader />
      </div>
    );
  }

  if (phase === "ready" && workerImage) {
    return (
      <div
        data-blood-3d="true"
        data-worker-connected="true"
        className={`relative z-20 h-full w-full overflow-hidden rounded-2xl bg-[#F4F7F6] ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={workerImage}
          alt={sceneInput.title || "Blood 3D render"}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  if (phase === "ready" && modelUrl) {
    const isGltf = /\.gltf(\?|$)/i.test(modelUrl);
    return (
      <div
        data-blood-3d="true"
        data-worker-connected="true"
        className={`relative z-20 flex h-full w-full flex-col items-center justify-center rounded-2xl bg-[#F4F7F6] p-4 text-center ${className}`}
      >
        <Box size={24} className="mb-2 text-[#119DA4]" />
        <p className="text-xs font-bold text-[#114B5F]">Blood 3D Model Ready</p>
        <a
          href={modelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 rounded-full bg-[#114B5F] px-3.5 py-1.5 text-[11px] font-bold text-[#C9FFE2]"
        >
          Open 3D Asset ({isGltf ? ".gltf" : ".glb"})
        </a>
      </div>
    );
  }

  const isUnreachable = workerMode === "blood-worker-unreachable";

  // Clean non-overlapping status card with 1-click Retry
  return (
    <div
      data-blood-3d="true"
      data-worker-connected="false"
      className={`relative z-20 flex h-full w-full flex-col justify-between gap-2 rounded-2xl bg-[#FAFDFC] p-4 text-start ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C9FFE2] text-[#114B5F]">
            <Terminal size={15} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#114B5F]">
              {isUnreachable
                ? "Blood 3D Worker Sleeping"
                : "Blood 3D Worker Offline"}
            </p>
            <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#4A6068]">
              {workerError ||
                (isUnreachable
                  ? "Container failed health check — tap Retry to wake."
                  : "Set BLOOD_API_URL to your Back4app Blood worker.")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void checkAndRenderBlood()}
          aria-label="Retry Blood 3D worker"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE6E4] bg-white px-3 py-1.5 text-[10px] font-bold text-[#114B5F] shadow-sm transition hover:border-[#119DA4] hover:bg-[#F4F8F7]"
        >
          <RefreshCw size={11} className="text-[#119DA4]" />
          <span>Retry</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#DCE6E4] bg-white p-2.5 text-[10px] leading-relaxed text-[#4A6068]">
        {isUnreachable ? (
          <span>
            Free containers sleep after idle periods. Tapping{" "}
            <strong className="text-[#114B5F]">Retry</strong> wakes the worker
            or use <strong className="text-[#114B5F]">2D Sketch</strong>{" "}
            anytime.
          </span>
        ) : (
          <span>
            Deploy{" "}
            <code className="rounded bg-[#F4F8F7] px-1 py-0.5 font-mono text-[#114B5F]">
              blood-worker/Dockerfile
            </code>{" "}
            and set{" "}
            <code className="rounded bg-[#F4F8F7] px-1 py-0.5 font-mono text-[#119DA4]">
              BLOOD_API_URL
            </code>
            .
          </span>
        )}
      </div>
    </div>
  );
}
