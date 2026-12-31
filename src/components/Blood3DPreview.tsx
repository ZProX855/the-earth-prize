"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BLOOD_MATERIAL_PALETTE,
  type Blood3DPrimitive,
  compileBloodSceneSpec,
  type CompileBloodSceneInput,
} from "@/lib/renderers/blood3D";

interface Blood3DPreviewProps extends CompileBloodSceneInput {
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function projectPoint(
  p: Vec3,
  yaw: number,
  pitch: number,
  cx: number,
  cy: number,
  scale: number
): { x: number; y: number; depth: number } {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const rx = p.x * cosY - p.z * sinY;
  const rz = p.x * sinY + p.z * cosY;

  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const ry = p.y * cosP - rz * sinP;
  const dz = p.y * sinP + rz * cosP;

  return {
    x: cx + rx * scale,
    y: cy - ry * scale,
    depth: dz,
  };
}

function rotateLocal(p: Vec3, rx = 0, ry = 0, rz = 0): Vec3 {
  let { x, y, z } = p;
  if (rx) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    const ny = y * c - z * s;
    const nz = y * s + z * c;
    y = ny;
    z = nz;
  }
  if (ry) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const nx = x * c + z * s;
    const nz = -x * s + z * c;
    x = nx;
    z = nz;
  }
  if (rz) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    const nx = x * c - y * s;
    const ny = x * s + y * c;
    x = nx;
    y = ny;
  }
  return { x, y, z };
}

interface RenderQuad {
  pts: Array<{ x: number; y: number }>;
  depth: number;
  fill: string;
  stroke: string;
  alpha: number;
  lineWidth: number;
}

function appendBoxOrTrayQuads(
  prim: Blood3DPrimitive,
  yaw: number,
  pitch: number,
  cx: number,
  cy: number,
  scale: number,
  out: RenderQuad[]
) {
  const mat = BLOOD_MATERIAL_PALETTE[prim.material];
  const hw = prim.w / 2;
  const hh = prim.h / 2;
  const hd = prim.d / 2;

  const cornersLocal: Vec3[] = [
    { x: -hw, y: -hh, z: -hd },
    { x: hw, y: -hh, z: -hd },
    { x: hw, y: hh, z: -hd },
    { x: -hw, y: hh, z: -hd },
    { x: -hw, y: -hh, z: hd },
    { x: hw, y: -hh, z: hd },
    { x: hw, y: hh, z: hd },
    { x: -hw, y: hh, z: hd },
  ];

  const projected = cornersLocal.map((c) => {
    const r = rotateLocal(c, prim.rotX, prim.rotY, prim.rotZ);
    return projectPoint(
      { x: prim.x + r.x, y: prim.y + r.y, z: prim.z + r.z },
      yaw,
      pitch,
      cx,
      cy,
      scale
    );
  });

  const faces: Array<{ idx: number[]; fill: string }> = [
    { idx: [0, 1, 2, 3], fill: mat.sideHex }, // back
    { idx: [4, 5, 6, 7], fill: mat.baseHex }, // front
    { idx: [0, 4, 7, 3], fill: mat.sideHex }, // left
    { idx: [1, 5, 6, 2], fill: mat.baseHex }, // right
    { idx: [3, 2, 6, 7], fill: prim.hollow ? mat.sideHex : mat.topHex }, // top (darker inner recess if hollow)
    { idx: [0, 1, 5, 4], fill: mat.sideHex }, // bottom
  ];

  for (const f of faces) {
    const pts = f.idx.map((i) => projected[i]);
    const avgDepth = pts.reduce((s, p) => s + p.depth, 0) / pts.length;
    out.push({
      pts: pts.map((p) => ({ x: p.x, y: p.y })),
      depth: avgDepth,
      fill: f.fill,
      stroke: mat.strokeHex,
      alpha: mat.opacity,
      lineWidth: 1.4,
    });
  }
}

function appendCylinderOrConeQuads(
  prim: Blood3DPrimitive,
  yaw: number,
  pitch: number,
  cx: number,
  cy: number,
  scale: number,
  out: RenderQuad[]
) {
  const mat = BLOOD_MATERIAL_PALETTE[prim.material];
  const segments = 16;
  const rx = prim.w / 2;
  const rz = prim.d / 2;
  const hy = prim.h / 2;
  const topScale = prim.shape === "cone" ? 0.36 : 1;

  const bottomRing: Array<{ x: number; y: number; depth: number }> = [];
  const topRing: Array<{ x: number; y: number; depth: number }> = [];

  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const bLocal = rotateLocal(
      { x: Math.cos(a) * rx, y: -hy, z: Math.sin(a) * rz },
      prim.rotX,
      prim.rotY,
      prim.rotZ
    );
    const tLocal = rotateLocal(
      { x: Math.cos(a) * rx * topScale, y: hy, z: Math.sin(a) * rz * topScale },
      prim.rotX,
      prim.rotY,
      prim.rotZ
    );
    bottomRing.push(
      projectPoint(
        { x: prim.x + bLocal.x, y: prim.y + bLocal.y, z: prim.z + bLocal.z },
        yaw,
        pitch,
        cx,
        cy,
        scale
      )
    );
    topRing.push(
      projectPoint(
        { x: prim.x + tLocal.x, y: prim.y + tLocal.y, z: prim.z + tLocal.z },
        yaw,
        pitch,
        cx,
        cy,
        scale
      )
    );
  }

  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    const pts = [bottomRing[i], bottomRing[next], topRing[next], topRing[i]];
    const avgDepth = pts.reduce((s, p) => s + p.depth, 0) / 4;
    const shadeRight = Math.cos((i / segments) * Math.PI * 2) > 0;
    out.push({
      pts: pts.map((p) => ({ x: p.x, y: p.y })),
      depth: avgDepth,
      fill: shadeRight ? mat.baseHex : mat.sideHex,
      stroke: mat.opacity < 0.9 ? "rgba(17,75,95,0.22)" : "rgba(17,75,95,0.32)",
      alpha: mat.opacity,
      lineWidth: 0.75,
    });
  }

  // Top cap face (shaded deeper inside if open-top hollow cup)
  const topDepth = topRing.reduce((s, p) => s + p.depth, 0) / segments;
  out.push({
    pts: topRing.map((p) => ({ x: p.x, y: p.y })),
    depth: topDepth + 0.05,
    fill: prim.hollow ? mat.sideHex : mat.topHex,
    stroke: mat.strokeHex,
    alpha: prim.hollow ? 0.65 : mat.opacity,
    lineWidth: 1.35,
  });

  // Subtle horizontal PET bottle ribs for geometric fidelity
  if (prim.ribbed && prim.h > 4.5) {
    const ribLevels = [-0.25, 0, 0.25];
    for (const frac of ribLevels) {
      const ry = frac * prim.h;
      const ribPts: Array<{ x: number; y: number; depth: number }> = [];
      for (let i = 0; i <= segments; i++) {
        const a = ((i % segments) / segments) * Math.PI * 2;
        const pLoc = rotateLocal(
          { x: Math.cos(a) * rx * 1.01, y: ry, z: Math.sin(a) * rz * 1.01 },
          prim.rotX,
          prim.rotY,
          prim.rotZ
        );
        ribPts.push(
          projectPoint(
            { x: prim.x + pLoc.x, y: prim.y + pLoc.y, z: prim.z + pLoc.z },
            yaw,
            pitch,
            cx,
            cy,
            scale
          )
        );
      }
      const ribDepth = ribPts.reduce((s, p) => s + p.depth, 0) / ribPts.length;
      out.push({
        pts: ribPts.map((p) => ({ x: p.x, y: p.y })),
        depth: ribDepth + 0.08,
        fill: "transparent",
        stroke: "rgba(17,75,95,0.45)",
        alpha: 0.7,
        lineWidth: 1.1,
      });
    }
  }
}

export function Blood3DPreview({
  className = "",
  ...sceneInput
}: Blood3DPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.58);
  const [pitch, setPitch] = useState(0.42);
  const draggingRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const [workerConnected, setWorkerConnected] = useState(false);
  const [workerImage, setWorkerImage] = useState<string | null>(null);

  const sceneSpec = useMemo(
    () =>
      compileBloodSceneSpec({
        title: sceneInput.title,
        visualArchetype: sceneInput.visualArchetype,
        usedMaterials: sceneInput.usedMaterials,
        materialVisualSpec: sceneInput.materialVisualSpec,
        geometryInstruction: sceneInput.geometryInstruction,
        stepCardType: sceneInput.stepCardType,
        targetItems: sceneInput.targetItems,
        keepCm: sceneInput.keepCm,
      }),
    [
      sceneInput.title,
      sceneInput.visualArchetype,
      sceneInput.usedMaterials,
      sceneInput.materialVisualSpec,
      sceneInput.geometryInstruction,
      sceneInput.stepCardType,
      sceneInput.targetItems,
      sceneInput.keepCm,
    ]
  );

  // Optional check against `/api/render-blood-3d` if user runs local Blood HTTP worker (`BLOOD_API_URL`)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/render-blood-3d", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: sceneInput.title,
        visualArchetype: sceneInput.visualArchetype,
        usedMaterials: sceneInput.usedMaterials,
        materialVisualSpec: sceneInput.materialVisualSpec,
        geometryInstruction: sceneInput.geometryInstruction,
        stepCardType: sceneInput.stepCardType,
        targetItems: sceneInput.targetItems,
        keepCm: sceneInput.keepCm,
      }),
    })
      .then((r) => r.json())
      .then((res: { workerConnected?: boolean; imageDataUrl?: string }) => {
        if (cancelled) return;
        setWorkerConnected(Boolean(res.workerConnected));
        if (res.imageDataUrl) setWorkerImage(res.imageDataUrl);
      })
      .catch(() => {
        // Silent client 3D fallback when worker is not running
      });

    return () => {
      cancelled = true;
    };
  }, [
    sceneInput.title,
    sceneInput.visualArchetype,
    sceneInput.usedMaterials,
    sceneInput.materialVisualSpec,
    sceneInput.geometryInstruction,
    sceneInput.stepCardType,
    sceneInput.targetItems,
    sceneInput.keepCm,
  ]);

  useEffect(() => {
    if (workerImage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 400;
    const height = canvas.clientHeight || 300;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Crisp minimalist Scandinavian studio backdrop (#F4F7F6 wall + subtle #FAFDFC tabletop)
    ctx.fillStyle = "#F4F7F6";
    ctx.fillRect(0, 0, width, height);

    const tableY = height * 0.64;
    const tableGrad = ctx.createLinearGradient(0, tableY, 0, height);
    tableGrad.addColorStop(0, "#FAFDFC");
    tableGrad.addColorStop(1, "#EDF3F1");
    ctx.fillStyle = tableGrad;
    ctx.fillRect(0, tableY, width, height - tableY);

    ctx.strokeStyle = "rgba(17,75,95,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, tableY);
    ctx.lineTo(width, tableY);
    ctx.stroke();

    // Auto-scale bounding box of scene primitives
    const cx = width * 0.5;
    const cy = height * 0.68;
    const scale = Math.min(width, height) / 23;

    // Soft Scandinavian ambient floor contact shadow
    ctx.save();
    ctx.fillStyle = "rgba(17, 75, 95, 0.11)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy + 8, width * 0.23, height * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const quads: RenderQuad[] = [];
    for (const prim of sceneSpec.primitives) {
      if (prim.shape === "box" || prim.shape === "tray") {
        appendBoxOrTrayQuads(prim, yaw, pitch, cx, cy, scale, quads);
      } else {
        appendCylinderOrConeQuads(prim, yaw, pitch, cx, cy, scale, quads);
      }
    }

    // Painter's depth sort (back-to-front)
    quads.sort((a, b) => a.depth - b.depth);

    for (const q of quads) {
      if (q.pts.length < 2) continue;
      ctx.save();
      ctx.globalAlpha = q.alpha;
      ctx.beginPath();
      ctx.moveTo(q.pts[0].x, q.pts[0].y);
      for (let i = 1; i < q.pts.length; i++) {
        ctx.lineTo(q.pts[i].x, q.pts[i].y);
      }
      if (q.fill !== "transparent") {
        ctx.closePath();
        ctx.fillStyle = q.fill;
        ctx.fill();
      }
      ctx.strokeStyle = q.stroke;
      ctx.lineWidth = q.lineWidth;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();
    }
  }, [sceneSpec, yaw, pitch, workerImage]);

  if (workerImage) {
    return (
      <div className={`relative h-full w-full overflow-hidden rounded-2xl bg-[#F4F7F6] ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={workerImage}
          alt={sceneInput.title || "Blood 3D render"}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      data-blood-3d="true"
      data-worker-connected={workerConnected ? "true" : "false"}
      className={`relative h-full w-full select-none overflow-hidden rounded-2xl bg-[#F4F7F6] ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - draggingRef.current.x;
        const dy = e.clientY - draggingRef.current.y;
        setYaw(draggingRef.current.yaw + dx * 0.012);
        setPitch(
          Math.max(0.12, Math.min(1.15, draggingRef.current.pitch + dy * 0.008))
        );
      }}
      onPointerUp={() => {
        draggingRef.current = null;
      }}
      onPointerCancel={() => {
        draggingRef.current = null;
      }}
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setYaw(0.58);
          setPitch(0.42);
        }}
        aria-label="Reset 3D camera"
        className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6E4] bg-white/95 text-[#114B5F] shadow-sm transition-transform hover:scale-105"
      >
        <RotateCcw size={13} />
      </button>
    </div>
  );
}
