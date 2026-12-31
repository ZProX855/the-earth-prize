"use client";

import { Box, RefreshCw, Terminal } from "lucide-react";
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
  const [loading, setLoading] = useState(true);
  const [workerConnected, setWorkerConnected] = useState(false);
  const [workerMode, setWorkerMode] = useState<BloodWorkerMode>(
    "blood-worker-unconfigured"
  );
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [workerImage, setWorkerImage] = useState<string | null>(null);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const checkBloodWorker = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 28000);

    setLoading(true);
    setWorkerError(null);

    fetch("/api/render-blood-3d", {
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
    })
      .then((r) => r.json())
      .then(
        (res: {
          mode?: BloodWorkerMode;
          workerConnected?: boolean;
          imageDataUrl?: string;
          modelUrl?: string;
          error?: string;
        }) => {
          const connected = Boolean(res.workerConnected);
          setWorkerConnected(connected);
          setWorkerMode(
            res.mode ||
              (connected ? "blood-http-worker" : "blood-worker-unreachable")
          );
          setWorkerImage(res.imageDataUrl || null);
          setModelUrl(res.modelUrl || null);
          setWorkerError(res.error || null);
        }
      )
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") {
          setWorkerMode("blood-worker-unreachable");
          setWorkerError("Blood 3D worker wake-up timed out. Tap Retry.");
        } else {
          setWorkerMode("blood-worker-unreachable");
          setWorkerError("Unable to reach Blood 3D worker.");
        }
        setWorkerConnected(false);
        setWorkerImage(null);
        setModelUrl(null);
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (abortRef.current === controller) {
          setLoading(false);
        }
      });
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
      checkBloodWorker();
    });
    return () => {
      window.cancelAnimationFrame(id);
      abortRef.current?.abort();
    };
  }, [checkBloodWorker]);

  if (loading) {
    return (
      <div
        className={`relative h-full w-full overflow-hidden rounded-2xl ${className}`}
      >
        <GeminiGradientLoader />
      </div>
    );
  }

  if (workerConnected && workerImage) {
    return (
      <div
        data-blood-3d="true"
        data-worker-connected="true"
        className={`relative h-full w-full overflow-hidden rounded-2xl bg-[#F4F7F6] ${className}`}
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

  if (workerConnected && modelUrl) {
    const isGltf = /\.gltf(\?|$)/i.test(modelUrl);
    return (
      <div
        data-blood-3d="true"
        data-worker-connected="true"
        className={`relative flex h-full w-full flex-col items-center justify-center rounded-2xl bg-[#F4F7F6] p-4 text-center ${className}`}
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

  // Retryable status card (never reverts to fake primitive boxes when worker is asleep/unconfigured)
  return (
    <div
      data-blood-3d="true"
      data-worker-connected="false"
      className={`flex h-full w-full flex-col justify-between rounded-2xl bg-[#FAFDFC] p-4 text-start ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C9FFE2] text-[#114B5F]">
            <Terminal size={15} />
          </div>
          <div>
            <p className="text-xs font-bold text-[#114B5F]">
              {isUnreachable
                ? "Blood 3D Worker Waking Up"
                : "Blood 3D Worker Offline"}
            </p>
            <p className="text-[10px] text-[#4A6068]">
              {workerError ||
                (isUnreachable
                  ? "Back4app container may be cold-starting — tap Retry"
                  : "Set BLOOD_API_URL to your Back4app Blood worker")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={checkBloodWorker}
          aria-label="Retry Blood 3D worker"
          className="inline-flex items-center gap-1 rounded-full border border-[#DCE6E4] bg-white px-2.5 py-1 text-[10px] font-bold text-[#114B5F] transition hover:bg-[#F4F8F7]"
        >
          <RefreshCw size={11} />
          Retry
        </button>
      </div>

      <div className="space-y-1.5 rounded-xl border border-[#DCE6E4] bg-white p-2.5 text-[10px] text-[#114B5F]">
        {isUnreachable ? (
          <p className="font-medium text-[#4A6068]">
            Waiting for <code className="font-mono text-[#119DA4]">POST /render</code>{" "}
            from your Back4app worker. Free containers sleep when idle and
            usually wake within 15–25s.
          </p>
        ) : (
          <>
            <p className="font-semibold">
              1. Deploy{" "}
              <code className="rounded bg-[#F4F8F7] px-1.5 py-0.5 font-mono text-[10px] text-[#114B5F]">
                blood-worker/Dockerfile
              </code>{" "}
              on Back4app
            </p>
            <p className="font-semibold">
              2. Set Vercel{" "}
              <code className="rounded bg-[#F4F8F7] px-1.5 py-0.5 font-mono text-[10px] text-[#119DA4]">
                BLOOD_API_URL
              </code>{" "}
              to your worker URL
            </p>
          </>
        )}
      </div>
    </div>
  );
}
