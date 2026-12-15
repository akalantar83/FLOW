/**
 * Motion Choreography & Physics System — کیان (FLOW)
 * Pure, deterministic calculations for spring transitions, bounded stagger
 * budgets (<= 200ms routine feedback), RTL directional workspace vectors,
 * and interactive pointer spotlight / tilt math.
 */

export type WorkspaceStageId = "reader" | "editorial" | "visual_flow" | "graph";

const STAGE_ORDER: Record<WorkspaceStageId, number> = {
  reader: 0,
  editorial: 1,
  visual_flow: 2,
  graph: 3,
};

/** Snappy, zero-overshoot spring for shared-layout active pills & tabs (settles ~160ms). */
export const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 540,
  damping: 40,
  mass: 0.65,
};

/** Tactile micro-interaction spring for buttons, stars, and icon toggles. */
export const SPRING_TACTILE = {
  type: "spring" as const,
  stiffness: 620,
  damping: 32,
  mass: 0.5,
};

/** Smooth editorial surface entrance (modals, sheets, panels). */
export const SPRING_PANEL = {
  type: "spring" as const,
  stiffness: 440,
  damping: 36,
  mass: 0.75,
};

/** Apple/Linear exponential ease-out curve for compositor opacity/transform transitions. */
export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Computes a bounded stagger delay (in seconds) so large feeds never block
 * visibility or exceed the 180ms perceptual responsiveness budget.
 */
export function computeBoundedStagger(
  index: number,
  stepSec = 0.02,
  maxItems = 8,
  reducedMotion = false,
): number {
  if (reducedMotion || index <= 0) return 0;
  const clamped = Math.min(Math.max(0, Math.floor(index)), maxItems);
  return Number((clamped * stepSec).toFixed(4));
}

/**
 * Computes the horizontal entry offset (px) for RTL workspace stage transitions.
 * In RTL (`dir="rtl"`), moving to a higher-index tab (further left visually)
 * enters from the left (-x) and exits to the right (+x).
 */
export function computeRtlStageDelta(
  prevStage: WorkspaceStageId,
  nextStage: WorkspaceStageId,
  distancePx = 18,
  reducedMotion = false,
): { enterX: number; exitX: number; direction: -1 | 0 | 1 } {
  if (reducedMotion || prevStage === nextStage) {
    return { enterX: 0, exitX: 0, direction: 0 };
  }
  const prevIdx = STAGE_ORDER[prevStage] ?? 0;
  const nextIdx = STAGE_ORDER[nextStage] ?? 0;
  // Moving forward in RTL tab bar (right -> left): new stage enters slightly from left (-distancePx)
  const direction: -1 | 1 = nextIdx > prevIdx ? 1 : -1;
  return {
    enterX: direction === 1 ? -distancePx : distancePx,
    exitX: direction === 1 ? distancePx : -distancePx,
    direction,
  };
}

/**
 * Computes normalized spotlight percentages (0..100) and subtle 3D perspective
 * tilt angles (-maxDeg..+maxDeg) from pointer coordinates inside a card rect.
 */
export function computeCardPointerKinematics(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxDeg = 2.5,
): { spotX: number; spotY: number; rotateX: number; rotateY: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { spotX: 50, spotY: 50, rotateX: 0, rotateY: 0 };
  }
  const nx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  const ny = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
  const rotateY = Number(((nx - 0.5) * 2 * maxDeg).toFixed(2));
  const rotateX = Number(((0.5 - ny) * 2 * maxDeg).toFixed(2));
  return {
    spotX: Math.round(nx * 100),
    spotY: Math.round(ny * 100),
    rotateX,
    rotateY,
  };
}

/**
 * Formats reading progress (0..100) into a GPU-composited scaleX factor (0..1).
 */
export function progressToScaleX(progressPct: number): number {
  if (!Number.isFinite(progressPct)) return 0;
  return Number(Math.min(1, Math.max(0, progressPct / 100)).toFixed(4));
}

/**
 * Determines natural reading direction ("rtl" | "ltr") for bilingual Persian +
 * International feeds so English headlines/paragraphs never suffer inverted
 * punctuation or backwards ellipses inside the RTL workspace shell.
 */
export function detectTextDir(text: string | null | undefined): "rtl" | "ltr" {
  const s = String(text ?? "").trim();
  if (!s) return "rtl";
  const rtlChars = (s.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const ltrChars = (s.match(/[A-Za-z\u00C0-\u024F\u0370-\u04FF]/g) || []).length;
  return ltrChars > rtlChars ? "ltr" : "rtl";
}
