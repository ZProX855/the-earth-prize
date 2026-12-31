import type { StepCardType, VisualArchetype } from "@/types/studio";

/**
 * Experimental Blood (https://github.com/anomalyco/blood) 3D Engine Adapter.
 *
 * Technical compatibility note:
 * - `anomalyco/blood` is a compiled systems programming language (`blood` / `bloodc`,
 *   default branch `dev`) with built-in graphics packages (`pkg/shader` WGSL/CPU rasterizer,
 *   `pkg/materials` OpenPBR 1.0 material recipes, `pkg/gpu`, `pkg/ui`, `pkg/http`).
 * - Because Vercel Serverless (Node.js) does not bundle the native `blood` compiler toolchain
 *   or `wasm-ld`, server-side Blood binary execution runs via an external/local HTTP worker
 *   configured with `BLOOD_API_URL` (optional `BLOOD_API_KEY`).
 * - When `BLOOD_API_URL` is unset, `compileBloodSceneSpec` compiles a pure, deterministic
 *   Scandinavian 3D scene specification (Zero text/arrows, OpenPBR-inspired colors/roughness,
 *   strictly limited to `usedMaterials` and `materialVisualSpec`) rendered interactively on the
 *   client in 60fps 3D Canvas without spending any cloud GPU/Vertex credits.
 */

export type BloodPbrRecipe =
  | "ClearPetPlastic"
  | "CorrugatedKraft"
  | "MatteBlackTray"
  | "CobaltCapHdpe"
  | "BotanicalSoil"
  | "SageAccent"
  | "BrushedTin"
  | "ClearGlass"
  | "WovenLinen";

export interface BloodMaterialPreset {
  recipe: BloodPbrRecipe;
  baseHex: string;
  topHex: string;
  sideHex: string;
  strokeHex: string;
  opacity: number;
  roughness: number;
}

export interface Blood3DPrimitive {
  id: string;
  shape: "box" | "cylinder" | "cone" | "tray" | "tube" | "ring";
  /** Center position in studio coordinates (X right, Y up, Z depth toward viewer), units ~ cm */
  x: number;
  y: number;
  z: number;
  /** Dimensions in cm-like normalized scale */
  w: number;
  h: number;
  d: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  hollow?: boolean;
  ribbed?: boolean;
  material: BloodPbrRecipe;
}

export interface BloodSceneSpec {
  engine: "anomalyco/blood";
  studioStyle: "scandinavian_minimalist";
  backgroundHex: "#F4F7F6";
  usedMaterials: string[];
  materialVisualSpec: string;
  primitives: Blood3DPrimitive[];
}

export interface CompileBloodSceneInput {
  title?: string;
  visualArchetype?: VisualArchetype;
  usedMaterials?: string[];
  materialVisualSpec?: string;
  geometryInstruction?: string;
  referenceSketchImage?: string;
  stepCardType?: StepCardType;
  targetItems?: string[];
  keepCm?: number;
}

export const BLOOD_MATERIAL_PALETTE: Record<BloodPbrRecipe, BloodMaterialPreset> = {
  ClearPetPlastic: {
    recipe: "ClearPetPlastic",
    baseHex: "#D5F0EC",
    topHex: "#ECFAF8",
    sideHex: "#BCE4DE",
    strokeHex: "#114B5F",
    opacity: 0.78,
    roughness: 0.14,
  },
  CorrugatedKraft: {
    recipe: "CorrugatedKraft",
    baseHex: "#DEC49E",
    topHex: "#EBD6B7",
    sideHex: "#C7A97E",
    strokeHex: "#114B5F",
    opacity: 1,
    roughness: 0.85,
  },
  MatteBlackTray: {
    recipe: "MatteBlackTray",
    baseHex: "#242A30",
    topHex: "#313942",
    sideHex: "#181D22",
    strokeHex: "#0F1418",
    opacity: 1,
    roughness: 0.62,
  },
  CobaltCapHdpe: {
    recipe: "CobaltCapHdpe",
    baseHex: "#2563EB",
    topHex: "#3B82F6",
    sideHex: "#1D4ED8",
    strokeHex: "#114B5F",
    opacity: 1,
    roughness: 0.42,
  },
  BotanicalSoil: {
    recipe: "BotanicalSoil",
    baseHex: "#49974E",
    topHex: "#62B468",
    sideHex: "#3A7C3E",
    strokeHex: "#114B5F",
    opacity: 1,
    roughness: 0.88,
  },
  SageAccent: {
    recipe: "SageAccent",
    baseHex: "#119DA4",
    topHex: "#26B9C0",
    sideHex: "#0D7F85",
    strokeHex: "#114B5F",
    opacity: 1,
    roughness: 0.5,
  },
  BrushedTin: {
    recipe: "BrushedTin",
    baseHex: "#CFD8DC",
    topHex: "#E5ECEF",
    sideHex: "#AEB9BF",
    strokeHex: "#114B5F",
    opacity: 1,
    roughness: 0.28,
  },
  ClearGlass: {
    recipe: "ClearGlass",
    baseHex: "#E1F4F2",
    topHex: "#F2FBFB",
    sideHex: "#C7E8E4",
    strokeHex: "#114B5F",
    opacity: 0.72,
    roughness: 0.08,
  },
  WovenLinen: {
    recipe: "WovenLinen",
    baseHex: "#E5DDD0",
    topHex: "#F2ECE2",
    sideHex: "#CCC0AE",
    strokeHex: "#114B5F",
    opacity: 1,
    roughness: 0.92,
  },
};

function inferTrayMaterial(specBlob: string): BloodPbrRecipe {
  if (/black|dark|charcoal/i.test(specBlob)) return "MatteBlackTray";
  if (/kraft|cardboard/i.test(specBlob)) return "CorrugatedKraft";
  return "MatteBlackTray";
}

function inferPrimaryMaterial(
  archetype: VisualArchetype | undefined,
  specBlob: string
): BloodPbrRecipe {
  if (archetype === "food_tray_organizer" || /tray|takeout|meal\s*prep|clamshell/i.test(specBlob)) {
    return inferTrayMaterial(specBlob);
  }
  if (archetype === "cloth_upcycle" || /cloth|fabric|textile|denim|linen/i.test(specBlob)) {
    return "WovenLinen";
  }
  if (/tin|can\b|metal|aluminum/i.test(specBlob)) {
    return "BrushedTin";
  }
  if (/jar|glass/i.test(specBlob)) {
    return "ClearGlass";
  }
  if (archetype?.startsWith("cardboard_") || (!/bottle|pet/i.test(specBlob) && /cardboard|kraft|box/i.test(specBlob))) {
    return "CorrugatedKraft";
  }
  return "ClearPetPlastic";
}

/**
 * Compiles strictly `usedMaterials` and `materialVisualSpec` into a clean,
 * clutter-free Scandinavian 3D primitive scene (zero leftover trash, zero text/labels).
 */
export function compileBloodSceneSpec(
  input: CompileBloodSceneInput
): BloodSceneSpec {
  const usedList = (input.usedMaterials ?? [])
    .map((m) => m.trim())
    .filter(Boolean);
  const specText =
    input.materialVisualSpec?.trim() ||
    usedList.join(", ") ||
    "upcycled material";
  const specBlob = `${specText} ${input.title || ""} ${input.geometryInstruction || ""}`.toLowerCase();
  const archetype = input.visualArchetype;
  const primaryMat = inferPrimaryMaterial(archetype, specBlob);

  const primitives: Blood3DPrimitive[] = [];

  // Step 1 Inventory View: lay out only intact starting raw material cleanly
  if (input.stepCardType === "inventory") {
    if (primaryMat === "MatteBlackTray" || archetype === "food_tray_organizer") {
      primitives.push({
        id: "tray-raw",
        shape: "tray",
        x: 0,
        y: 1.8,
        z: 0,
        w: 15,
        h: 3.6,
        d: 10.5,
        hollow: true,
        material: "MatteBlackTray",
      });
    } else if (primaryMat === "CorrugatedKraft") {
      primitives.push({
        id: "kraft-sheet-raw",
        shape: "box",
        x: 0,
        y: 0.7,
        z: 0,
        w: 14,
        h: 1.2,
        d: 10,
        material: "CorrugatedKraft",
      });
    } else if (primaryMat === "WovenLinen") {
      primitives.push({
        id: "cloth-raw",
        shape: "box",
        x: 0,
        y: 0.6,
        z: 0,
        w: 13,
        h: 1.0,
        d: 9.5,
        material: "WovenLinen",
      });
    } else {
      primitives.push(
        {
          id: "bottle-raw-body",
          shape: "cylinder",
          x: 0,
          y: 6.2,
          z: 0,
          w: 6.0,
          h: 12.4,
          d: 6.0,
          ribbed: primaryMat === "ClearPetPlastic",
          material: primaryMat,
        },
        {
          id: "bottle-raw-shoulder",
          shape: "cone",
          x: 0,
          y: 13.5,
          z: 0,
          w: 6.0,
          h: 2.4,
          d: 6.0,
          material: primaryMat,
        },
        {
          id: "bottle-raw-cap",
          shape: "cylinder",
          x: 0,
          y: 15.2,
          z: 0,
          w: 2.5,
          h: 1.3,
          d: 2.5,
          material: "CobaltCapHdpe",
        }
      );
    }

    return {
      engine: "anomalyco/blood",
      studioStyle: "scandinavian_minimalist",
      backgroundHex: "#F4F7F6",
      usedMaterials: usedList,
      materialVisualSpec: specText,
      primitives,
    };
  }

  // Step 2 / Step 3 Isolated Single-Part Prep (Mark or Cut): single clean unit only
  if (
    input.stepCardType === "measure_mark" ||
    input.stepCardType === "cut_prep" ||
    input.stepCardType === "punch_hole"
  ) {
    if (primaryMat === "MatteBlackTray" || archetype === "food_tray_organizer") {
      primitives.push(
        {
          id: "tray-prep",
          shape: "tray",
          x: 0,
          y: 1.8,
          z: 0,
          w: 15,
          h: 3.6,
          d: 10.5,
          hollow: true,
          material: "MatteBlackTray",
        },
        {
          id: "tray-prep-divider",
          shape: "box",
          x: 0,
          y: 2.0,
          z: 0,
          w: 0.5,
          h: 3.2,
          d: 9.6,
          material: "SageAccent",
        }
      );
    } else if (primaryMat === "CorrugatedKraft") {
      primitives.push({
        id: "kraft-prep",
        shape: "box",
        x: 0,
        y: 1.2,
        z: 0,
        w: 13.5,
        h: 1.8,
        d: 9.5,
        material: "CorrugatedKraft",
      });
    } else {
      const lowerH =
        input.keepCm && input.keepCm > 3 && input.keepCm < 16
          ? input.keepCm * 0.65
          : 7.5;
      primitives.push({
        id: "prep-lower",
        shape: "cylinder",
        x: 0,
        y: lowerH / 2,
        z: 0,
        w: 6.2,
        h: lowerH,
        d: 6.2,
        hollow: input.stepCardType === "cut_prep",
        ribbed: primaryMat === "ClearPetPlastic",
        material: primaryMat,
      });
      if (input.stepCardType === "cut_prep") {
        primitives.push({
          id: "prep-upper-lifted",
          shape: "cone",
          x: 0,
          y: lowerH + 3.6,
          z: 0,
          w: 6.2,
          h: 3.0,
          d: 6.2,
          material: primaryMat,
        });
      } else {
        primitives.push({
          id: "prep-mark-ring",
          shape: "ring",
          x: 0,
          y: lowerH,
          z: 0,
          w: 6.45,
          h: 0.35,
          d: 6.45,
          material: "SageAccent",
        });
      }
    }

    return {
      engine: "anomalyco/blood",
      studioStyle: "scandinavian_minimalist",
      backgroundHex: "#F4F7F6",
      usedMaterials: usedList,
      materialVisualSpec: specText,
      primitives,
    };
  }

  // Concept / Final / Assembly 3D Geometry strictly matched to archetype + usedMaterials
  switch (archetype) {
    case "food_tray_organizer": {
      primitives.push(
        {
          id: "tray-outer",
          shape: "tray",
          x: 0,
          y: 2.0,
          z: 0,
          w: 15.5,
          h: 4.0,
          d: 10.8,
          hollow: true,
          material: primaryMat,
        },
        {
          id: "tray-divider-v",
          shape: "box",
          x: -2.2,
          y: 2.2,
          z: 0,
          w: 0.55,
          h: 3.5,
          d: 9.8,
          material: /cardboard|kraft/i.test(specBlob) ? "CorrugatedKraft" : "WovenLinen",
        },
        {
          id: "tray-divider-h",
          shape: "box",
          x: 2.4,
          y: 2.2,
          z: 0,
          w: 8.6,
          h: 3.5,
          d: 0.55,
          material: /cardboard|kraft/i.test(specBlob) ? "CorrugatedKraft" : "WovenLinen",
        }
      );
      if (/herb|seed|plant|micro|sprout/i.test(specBlob)) {
        primitives.push({
          id: "tray-greens",
          shape: "box",
          x: 0,
          y: 3.1,
          z: 0,
          w: 13.6,
          h: 1.6,
          d: 9.0,
          material: "BotanicalSoil",
        });
      }
      break;
    }

    case "cardboard_phone_stand": {
      primitives.push(
        {
          id: "stand-base",
          shape: "box",
          x: 0,
          y: 0.5,
          z: 0,
          w: 11,
          h: 1.0,
          d: 9,
          material: "CorrugatedKraft",
        },
        {
          id: "stand-left-leg",
          shape: "box",
          x: -2.4,
          y: 6.0,
          z: 0,
          w: 1.0,
          h: 11.2,
          d: 7.4,
          rotZ: 0.24,
          material: "CorrugatedKraft",
        },
        {
          id: "stand-right-leg",
          shape: "box",
          x: 2.4,
          y: 6.0,
          z: 0,
          w: 1.0,
          h: 11.2,
          d: 7.4,
          rotZ: -0.24,
          material: "CorrugatedKraft",
        },
        {
          id: "stand-saddle",
          shape: "cylinder",
          x: 0,
          y: 11.3,
          z: 0,
          w: 3.0,
          h: 7.8,
          d: 3.0,
          rotX: Math.PI / 2,
          material: "WovenLinen",
        }
      );
      break;
    }

    case "cardboard_cable_box": {
      primitives.push(
        {
          id: "cable-body",
          shape: "box",
          x: 0,
          y: 3.2,
          z: 0,
          w: 15,
          h: 6.4,
          d: 9.6,
          hollow: true,
          material: "CorrugatedKraft",
        },
        {
          id: "cable-lid",
          shape: "box",
          x: 0,
          y: 6.8,
          z: 0,
          w: 15.6,
          h: 0.9,
          d: 10.2,
          material: "WovenLinen",
        },
        {
          id: "cable-cord-1",
          shape: "tube",
          x: 8.4,
          y: 2.1,
          z: -1.8,
          w: 2.6,
          h: 0.65,
          d: 0.65,
          material: "SageAccent",
        },
        {
          id: "cable-cord-2",
          shape: "tube",
          x: 8.4,
          y: 2.1,
          z: 1.8,
          w: 2.6,
          h: 0.65,
          d: 0.65,
          material: "CobaltCapHdpe",
        }
      );
      break;
    }

    case "cardboard_magazine_holder": {
      primitives.push(
        {
          id: "mag-base",
          shape: "box",
          x: 0,
          y: 0.45,
          z: 0,
          w: 7.5,
          h: 0.9,
          d: 13.0,
          material: "CorrugatedKraft",
        },
        {
          id: "mag-back",
          shape: "box",
          x: 0,
          y: 7.2,
          z: -6.0,
          w: 7.5,
          h: 13.6,
          d: 0.9,
          material: "CorrugatedKraft",
        },
        {
          id: "mag-side-l",
          shape: "box",
          x: -3.4,
          y: 5.8,
          z: 0,
          w: 0.85,
          h: 10.6,
          d: 12.6,
          material: "CorrugatedKraft",
        },
        {
          id: "mag-side-r",
          shape: "box",
          x: 3.4,
          y: 5.8,
          z: 0,
          w: 0.85,
          h: 10.6,
          d: 12.6,
          material: "CorrugatedKraft",
        },
        {
          id: "mag-spine",
          shape: "box",
          x: 0,
          y: 6.8,
          z: -1.4,
          w: 2.4,
          h: 12.0,
          d: 7.2,
          material: "WovenLinen",
        }
      );
      break;
    }

    case "cardboard_mail_pocket": {
      primitives.push(
        {
          id: "mail-back",
          shape: "box",
          x: 0,
          y: 7.5,
          z: -1.8,
          w: 12.6,
          h: 15.0,
          d: 0.8,
          material: "CorrugatedKraft",
        },
        {
          id: "mail-pocket",
          shape: "box",
          x: 0,
          y: 4.5,
          z: 0.4,
          w: 12.6,
          h: 8.6,
          d: 3.2,
          material: "CorrugatedKraft",
        },
        {
          id: "mail-envelope",
          shape: "box",
          x: -1.0,
          y: 8.8,
          z: 0.5,
          w: 8.2,
          h: 5.8,
          d: 0.45,
          material: "WovenLinen",
        }
      );
      break;
    }

    case "cardboard_desk_tray":
    case "drawer_divider": {
      primitives.push(
        {
          id: "desk-tray-base",
          shape: "tray",
          x: 0,
          y: 1.8,
          z: 0,
          w: 15.0,
          h: 3.6,
          d: 10.5,
          hollow: true,
          material: "CorrugatedKraft",
        },
        {
          id: "desk-div-1",
          shape: "box",
          x: -2.5,
          y: 2.1,
          z: 0,
          w: 0.55,
          h: 3.2,
          d: 9.8,
          material: "WovenLinen",
        },
        {
          id: "desk-div-2",
          shape: "box",
          x: 2.5,
          y: 2.1,
          z: 0,
          w: 0.55,
          h: 3.2,
          d: 9.8,
          material: "WovenLinen",
        }
      );
      break;
    }

    case "cardboard_acoustic_amplifier": {
      primitives.push(
        {
          id: "horn-base",
          shape: "box",
          x: 0,
          y: 3.6,
          z: 0,
          w: 14.0,
          h: 6.2,
          d: 6.8,
          material: "CorrugatedKraft",
        },
        {
          id: "horn-cone-l",
          shape: "cone",
          x: -6.5,
          y: 3.8,
          z: 0.8,
          w: 5.5,
          h: 5.4,
          d: 5.5,
          rotZ: Math.PI / 2,
          material: "CorrugatedKraft",
        },
        {
          id: "horn-cone-r",
          shape: "cone",
          x: 6.5,
          y: 3.8,
          z: 0.8,
          w: 5.5,
          h: 5.4,
          d: 5.5,
          rotZ: -Math.PI / 2,
          material: "CorrugatedKraft",
        }
      );
      break;
    }

    case "self_watering_planter": {
      primitives.push(
        {
          id: "planter-base",
          shape: "cylinder",
          x: 0,
          y: 4.0,
          z: 0,
          w: 7.2,
          h: 8.0,
          d: 7.2,
          hollow: true,
          ribbed: true,
          material: primaryMat,
        },
        {
          id: "planter-jute",
          shape: "ring",
          x: 0,
          y: 2.2,
          z: 0,
          w: 7.35,
          h: 1.8,
          d: 7.35,
          material: "WovenLinen",
        },
        {
          id: "planter-funnel",
          shape: "cone",
          x: 0,
          y: 8.5,
          z: 0,
          w: 7.1,
          h: 4.2,
          d: 7.1,
          rotX: Math.PI,
          material: primaryMat,
        },
        {
          id: "planter-cap",
          shape: "cylinder",
          x: 0,
          y: 5.6,
          z: 0,
          w: 2.4,
          h: 1.2,
          d: 2.4,
          material: "CobaltCapHdpe",
        },
        {
          id: "planter-herb",
          shape: "cylinder",
          x: 0,
          y: 11.4,
          z: 0,
          w: 5.4,
          h: 2.6,
          d: 5.4,
          material: "BotanicalSoil",
        }
      );
      break;
    }

    case "vertical_planter": {
      const hasCardboardBack = /cardboard|kraft|board|rack|wall/i.test(specBlob);
      if (hasCardboardBack) {
        primitives.push({
          id: "wall-board",
          shape: "box",
          x: 0,
          y: 7.8,
          z: -2.6,
          w: 13.6,
          h: 15.2,
          d: 0.85,
          material: "CorrugatedKraft",
        });
      }
      primitives.push(
        {
          id: "pod-bottom-l",
          shape: "cylinder",
          x: -3.3,
          y: 3.6,
          z: 0.8,
          w: 4.8,
          h: 5.2,
          d: 4.8,
          hollow: true,
          ribbed: true,
          material: primaryMat,
        },
        {
          id: "pod-bottom-r",
          shape: "cylinder",
          x: 3.3,
          y: 3.6,
          z: 0.8,
          w: 4.8,
          h: 5.2,
          d: 4.8,
          hollow: true,
          ribbed: true,
          material: primaryMat,
        },
        {
          id: "pod-top-center",
          shape: "cylinder",
          x: 0,
          y: 10.6,
          z: 0.8,
          w: 4.8,
          h: 5.2,
          d: 4.8,
          hollow: true,
          ribbed: true,
          material: primaryMat,
        }
      );
      break;
    }

    case "bird_feeder": {
      primitives.push(
        {
          id: "feeder-body",
          shape: "cylinder",
          x: 0,
          y: 6.2,
          z: 0,
          w: 6.2,
          h: 12.2,
          d: 6.2,
          ribbed: true,
          material: primaryMat,
        },
        {
          id: "feeder-shoulder",
          shape: "cone",
          x: 0,
          y: 13.4,
          z: 0,
          w: 6.2,
          h: 2.3,
          d: 6.2,
          material: primaryMat,
        },
        {
          id: "feeder-cap",
          shape: "cylinder",
          x: 0,
          y: 15.0,
          z: 0,
          w: 2.5,
          h: 1.2,
          d: 2.5,
          material: "CobaltCapHdpe",
        },
        {
          id: "feeder-rim",
          shape: "ring",
          x: 0,
          y: 1.8,
          z: 0,
          w: 6.35,
          h: 1.8,
          d: 6.35,
          material: "SageAccent",
        },
        {
          id: "feeder-perch",
          shape: "tube",
          x: 0,
          y: 2.4,
          z: 0,
          w: 11.4,
          h: 0.6,
          d: 0.6,
          material: "CobaltCapHdpe",
        }
      );
      break;
    }

    case "cap_mosaic": {
      const capOffsets = [
        [-3.2, -2.0],
        [0, -2.0],
        [3.2, -2.0],
        [-3.2, 2.0],
        [0, 2.0],
        [3.2, 2.0],
      ];
      primitives.push({
        id: "mosaic-base",
        shape: "tray",
        x: 0,
        y: 0.9,
        z: 0,
        w: 11.6,
        h: 1.8,
        d: 8.6,
        hollow: true,
        material: "CorrugatedKraft",
      });
      capOffsets.forEach(([cx, cz], idx) => {
        primitives.push({
          id: `mosaic-cap-${idx}`,
          shape: "cylinder",
          x: cx,
          y: 1.9,
          z: cz,
          w: 2.4,
          h: 0.9,
          d: 2.4,
          material: idx % 2 === 0 ? "CobaltCapHdpe" : "SageAccent",
        });
      });
      break;
    }

    case "cloth_upcycle": {
      primitives.push(
        {
          id: "cloth-body",
          shape: "box",
          x: 0,
          y: 1.2,
          z: 0,
          w: 12.6,
          h: 2.2,
          d: 9.2,
          material: "WovenLinen",
        },
        {
          id: "cloth-accent",
          shape: "box",
          x: 0,
          y: 2.4,
          z: 0,
          w: 10.2,
          h: 0.6,
          d: 7.4,
          material: "BotanicalSoil",
        }
      );
      break;
    }

    case "lamp_diffuser": {
      primitives.push(
        {
          id: "lamp-base",
          shape: "cylinder",
          x: 0,
          y: 1.0,
          z: 0,
          w: 6.4,
          h: 2.0,
          d: 6.4,
          material: "CorrugatedKraft",
        },
        {
          id: "lamp-shade",
          shape: "cylinder",
          x: 0,
          y: 6.6,
          z: 0,
          w: 7.4,
          h: 9.4,
          d: 7.4,
          hollow: true,
          ribbed: true,
          material: primaryMat,
        }
      );
      break;
    }

    default: {
      // Clean open-top cup / caddy matching exact primary material (NEVER closed bottle)
      primitives.push(
        {
          id: "cup-main",
          shape: "cylinder",
          x: 0,
          y: 4.5,
          z: 0,
          w: 6.8,
          h: 9.0,
          d: 6.8,
          hollow: true,
          ribbed: primaryMat === "ClearPetPlastic" || primaryMat === "BrushedTin",
          material: primaryMat,
        },
        {
          id: "cup-trim",
          shape: "ring",
          x: 0,
          y: 2.6,
          z: 0,
          w: 7.0,
          h: 2.0,
          d: 7.0,
          material: "WovenLinen",
        }
      );
      break;
    }
  }

  return {
    engine: "anomalyco/blood",
    studioStyle: "scandinavian_minimalist",
    backgroundHex: "#F4F7F6",
    usedMaterials: usedList,
    materialVisualSpec: specText,
    primitives,
  };
}

export interface BloodHealthResult {
  ok: boolean;
  workerConnected: boolean;
  mode:
    | "blood-http-worker"
    | "blood-worker-unreachable"
    | "blood-worker-unconfigured";
  error?: string;
}

/**
 * Fast 5-second health check against `${BLOOD_API_URL}/health`
 * so sleeping Back4app free-tier containers fail fast cleanly before showing a heavy loader.
 */
export async function checkBloodWorkerHealth(): Promise<BloodHealthResult> {
  const bloodUrl = process.env.BLOOD_API_URL?.trim().replace(/\/+$/, "");
  if (!bloodUrl) {
    return {
      ok: false,
      workerConnected: false,
      mode: "blood-worker-unconfigured",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const apiKey = process.env.BLOOD_API_KEY?.trim();
    const res = await fetch(`${bloodUrl}/health`, {
      method: "GET",
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
      signal: controller.signal,
    });
    if (res.ok) {
      return {
        ok: true,
        workerConnected: true,
        mode: "blood-http-worker",
      };
    }
    return {
      ok: false,
      workerConnected: false,
      mode: "blood-worker-unreachable",
      error: `Worker health returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      workerConnected: false,
      mode: "blood-worker-unreachable",
      error:
        err instanceof Error && err.name === "AbortError"
          ? "Worker health check timed out after 5s (container sleeping)."
          : err instanceof Error
            ? err.message
            : "Blood 3D worker unreachable.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface BloodRenderResult {
  ok: boolean;
  provider: "anomalyco/blood";
  mode:
    | "blood-http-worker"
    | "blood-worker-unreachable"
    | "blood-worker-unconfigured";
  workerConnected: boolean;
  sceneSpec: BloodSceneSpec;
  imageDataUrl?: string;
  modelUrl?: string;
  error?: string;
}

/**
 * Server-side adapter for `anomalyco/blood` (`blood-worker/server.blood`).
 * If `BLOOD_API_URL` is configured (Back4app / external Blood HTTP worker),
 * dispatches `{ usedMaterials, materialVisualSpec, geometryInstruction, sceneSpec,
 * referenceSketchImage, style: "scandinavian_studio", bakeText: false }` to `POST ${BLOOD_API_URL}/render`
 * with a 25s timeout to absorb free-tier cold starts.
 * Otherwise returns `workerConnected: false` cleanly so the UI shows a retryable status card
 * instead of fake primitive boxes.
 */
export async function renderWithBloodWorker(
  input: CompileBloodSceneInput
): Promise<BloodRenderResult> {
  const sceneSpec = compileBloodSceneSpec(input);
  const bloodUrl = process.env.BLOOD_API_URL?.trim().replace(/\/+$/, "");

  if (!bloodUrl) {
    return {
      ok: true,
      provider: "anomalyco/blood",
      mode: "blood-worker-unconfigured",
      workerConnected: false,
      sceneSpec,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  let lastError = "Blood 3D worker is waking up or unreachable.";

  try {
    const apiKey = process.env.BLOOD_API_KEY?.trim();
    const res = await fetch(`${bloodUrl}/render`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      signal: controller.signal,
      body: JSON.stringify({
        style: "scandinavian_studio",
        bakeText: false,
        usedMaterials: sceneSpec.usedMaterials,
        materialVisualSpec: sceneSpec.materialVisualSpec,
        geometryInstruction: input.geometryInstruction || "",
        referenceSketchImage: input.referenceSketchImage || undefined,
        sceneSpec,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      imageDataUrl?: string;
      imageUrl?: string;
      modelUrl?: string;
      glbUrl?: string;
      gltfUrl?: string;
      error?: string;
      detail?: string;
      message?: string;
      sceneSpec?: BloodSceneSpec;
    };

    const resolvedImage = data.imageDataUrl || data.imageUrl;
    const resolvedModel = data.modelUrl || data.glbUrl || data.gltfUrl;

    if (res.ok && data.ok !== false && (resolvedImage || resolvedModel)) {
      return {
        ok: true,
        provider: "anomalyco/blood",
        mode: "blood-http-worker",
        workerConnected: true,
        sceneSpec: data.sceneSpec || sceneSpec,
        imageDataUrl: resolvedImage,
        modelUrl: resolvedModel,
      };
    }

    lastError =
      data.error ||
      data.detail ||
      data.message ||
      `Blood 3D worker responded with HTTP ${res.status}.`;
  } catch (err) {
    lastError =
      err instanceof Error && err.name === "AbortError"
        ? "Blood 3D worker timed out after 25s (cold start in progress)."
        : err instanceof Error
          ? err.message
          : String(err);
    console.warn("[blood3D] BLOOD_API_URL unreachable:", lastError);
  } finally {
    clearTimeout(timer);
  }

  return {
    ok: false,
    provider: "anomalyco/blood",
    mode: "blood-worker-unreachable",
    workerConnected: false,
    sceneSpec,
    error: lastError,
  };
}
