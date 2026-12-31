"use client";

import { Box, RefreshCw, Terminal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { GeminiGradientLoader } from "@/components/GeminiGradientLoader";
import type { CompileBloodSceneInput } from "@/lib/renderers/blood3D";

interface Blood3DPreviewProps extends CompileBloodSceneInput {
  className?: string;
}

export function Blood3DPreview({
  className = "",
  ...sceneInput
}: Blood3DPreviewProps) {
  const [loading, setLoading] = useState(true);
  const [workerConnected, setWorkerConnected] = useState(false);
  const [workerImage, setWorkerImage] = useState<string | null>(null);
  const [modelUrl, setModelUrl] = useState<string | null>(null);

  const checkBloodWorker = useCallback(() => {
    setLoading(true);
    fetch("/api/render-blood-3d", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
          workerConnected?: boolean;
          imageDataUrl?: string;
          modelUrl?: string;
        }) => {
          setWorkerConnected(Boolean(res.workerConnected));
          setWorkerImage(res.imageDataUrl || null);
          setModelUrl(res.modelUrl || null);
        }
      )
      .catch(() => {
        setWorkerConnected(false);
        setWorkerImage(null);
        setModelUrl(null);
      })
      .finally(() => {
        setLoading(false);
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
    return () => window.cancelAnimationFrame(id);
  }, [checkBloodWorker]);

  if (loading) {
    return (
      <div className={`relative h-full w-full overflow-hidden rounded-2xl ${className}`}>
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
          Open 3D Asset (.glb)
        </a>
      </div>
    );
  }

  // Clean, minimal setup card (ZERO ugly primitive boxes when Blood worker is not connected)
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
              Blood 3D Worker Offline
            </p>
            <p className="text-[10px] text-[#4A6068]">
              Connect your local Blood engine for real 3D output
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={checkBloodWorker}
          aria-label="Check Blood 3D worker"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#DCE6E4] bg-white text-[#114B5F]"
        >
          <RefreshCw size={12} />
        </button>
      </div>

      <div className="space-y-1.5 rounded-xl border border-[#DCE6E4] bg-white p-2.5 text-[10px] text-[#114B5F]">
        <p className="font-semibold">
          1. Run worker:{" "}
          <code className="rounded bg-[#F4F8F7] px-1.5 py-0.5 font-mono text-[10px] text-[#114B5F]">
            blood run blood-worker/server.blood
          </code>
        </p>
        <p className="font-semibold">
          2. Expose &amp; set Vercel{" "}
          <code className="rounded bg-[#F4F8F7] px-1.5 py-0.5 font-mono text-[10px] text-[#119DA4]">
            BLOOD_API_URL
          </code>{" "}
          via{" "}
          <code className="rounded bg-[#F4F8F7] px-1.5 py-0.5 font-mono text-[10px]">
            npx cloudflared tunnel --url http://localhost:8080
          </code>
        </p>
      </div>
    </div>
  );
}
