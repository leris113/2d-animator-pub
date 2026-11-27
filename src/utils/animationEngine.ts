import {
  AnimationFrame,
  CameraTrack,
  EasingType,
  LayerKeyframe,
  LinkedSwatch,
  Point,
  SceneLight,
  SymbolDefinition,
  SymbolInstance,
  VectorStroke,
} from '../types/animation';
import { hexToRgb, rgbToHex } from './canvasUtils';

export interface EvaluatedLayerTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export interface EvaluatedCamera {
  x: number;
  y: number;
  zoom: number;
  rotation: number;
}

export interface EvaluatedMultiplaneLayer {
  /** Parallax-adjusted camera pan X */
  camX: number;
  /** Parallax-adjusted camera pan Y */
  camY: number;
  /** Parallax-adjusted camera zoom */
  camZoom: number;
  /** Camera rotation (deg) */
  camRotation: number;
  /** Depth-of-Field blur radius in px */
  blurPx: number;
  /** Parallax speed multiplier (0.15 Sky .. 1.0 Mid .. 2.0 FG) */
  parallaxFactor: number;
}

export interface EvaluatedLight {
  x: number;
  y: number;
  color: string;
  intensity: number;
  radius: number;
  angle: number;
  coneAngle: number;
}

export interface ExposureSlot {
  celIndex: number;
  frame: AnimationFrame;
  startTimelineFrame: number;
  hold: number;
}

/**
 * Evaluates standard easing curves for t in [0, 1].
 */
export function applyEasing(t: number, easing: EasingType): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'easeIn':
      return x * x * x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'linear':
    default:
      return x;
  }
}

/**
 * Computes timeline exposure spans from frames + their hold durations.
 */
export function buildExposureMap(frames: AnimationFrame[]): {
  slots: ExposureSlot[];
  totalExposureFrames: number;
} {
  const slots: ExposureSlot[] = [];
  let cursor = 0;
  for (let i = 0; i < frames.length; i++) {
    const hold = Math.max(1, Math.round(frames[i].hold ?? 1));
    slots.push({
      celIndex: i,
      frame: frames[i],
      startTimelineFrame: cursor,
      hold,
    });
    cursor += hold;
  }
  return { slots, totalExposureFrames: Math.max(1, cursor) };
}

/**
 * Maps a global exposure timeline frame (0..totalExposureFrames-1) to its drawing cel index.
 */
export function resolveTimelineFrameToCel(
  frames: AnimationFrame[],
  timelineFrame: number
): { celIndex: number; startTimelineFrame: number; hold: number } {
  let cursor = 0;
  for (let i = 0; i < frames.length; i++) {
    const hold = Math.max(1, Math.round(frames[i].hold ?? 1));
    if (timelineFrame < cursor + hold) {
      return { celIndex: i, startTimelineFrame: cursor, hold };
    }
    cursor += hold;
  }
  const lastIdx = Math.max(0, frames.length - 1);
  const lastHold = Math.max(1, Math.round(frames[lastIdx]?.hold ?? 1));
  return {
    celIndex: lastIdx,
    startTimelineFrame: Math.max(0, cursor - lastHold),
    hold: lastHold,
  };
}

/**
 * Maps a cel index to its starting exposure frame on the timeline.
 */
export function getCelStartTimelineFrame(
  frames: AnimationFrame[],
  celIndex: number
): number {
  let cursor = 0;
  const limit = Math.min(celIndex, frames.length);
  for (let i = 0; i < limit; i++) {
    cursor += Math.max(1, Math.round(frames[i].hold ?? 1));
  }
  return cursor;
}

/**
 * Interpolates a layer's Position, Scale, Rotation, and Opacity at a given timeline frame.
 */
export function evaluateLayerTransform(
  keyframes: LayerKeyframe[] | undefined,
  baseOpacity: number,
  timelineFrame: number
): EvaluatedLayerTransform {
  if (!keyframes || keyframes.length === 0) {
    return { x: 0, y: 0, scale: 1, rotation: 0, opacity: baseOpacity };
  }

  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);

  if (timelineFrame <= sorted[0].frame) {
    const k = sorted[0];
    return {
      x: k.x,
      y: k.y,
      scale: k.scale,
      rotation: k.rotation,
      opacity: k.opacity * baseOpacity,
    };
  }

  const last = sorted[sorted.length - 1];
  if (timelineFrame >= last.frame) {
    return {
      x: last.x,
      y: last.y,
      scale: last.scale,
      rotation: last.rotation,
      opacity: last.opacity * baseOpacity,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (timelineFrame >= a.frame && timelineFrame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const rawT = (timelineFrame - a.frame) / span;
      const t = applyEasing(rawT, a.easing);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        scale: a.scale + (b.scale - a.scale) * t,
        rotation: a.rotation + (b.rotation - a.rotation) * t,
        opacity: (a.opacity + (b.opacity - a.opacity) * t) * baseOpacity,
      };
    }
  }

  return { x: 0, y: 0, scale: 1, rotation: 0, opacity: baseOpacity };
}

/**
 * Interpolates the global Camera Layer at a given timeline frame.
 */
export function evaluateCameraTransform(
  camera: CameraTrack | undefined,
  timelineFrame: number
): EvaluatedCamera {
  if (!camera || !camera.enabled || camera.keyframes.length === 0) {
    return { x: 0, y: 0, zoom: 1, rotation: 0 };
  }

  const sorted = [...camera.keyframes].sort((a, b) => a.frame - b.frame);

  if (timelineFrame <= sorted[0].frame) {
    const k = sorted[0];
    return { x: k.x, y: k.y, zoom: k.zoom, rotation: k.rotation };
  }

  const last = sorted[sorted.length - 1];
  if (timelineFrame >= last.frame) {
    return { x: last.x, y: last.y, zoom: last.zoom, rotation: last.rotation };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (timelineFrame >= a.frame && timelineFrame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const rawT = (timelineFrame - a.frame) / span;
      const t = applyEasing(rawT, a.easing);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        zoom: a.zoom + (b.zoom - a.zoom) * t,
        rotation: a.rotation + (b.rotation - a.rotation) * t,
      };
    }
  }

  return { x: 0, y: 0, zoom: 1, rotation: 0 };
}

/**
 * Calculates 2.5D Multiplane parallax offset, depth zoom scaling, and Depth-of-Field blur
 * for a specific layer's Z-depth (-100 Sky .. 0 Midground .. +100 Foreground).
 */
export function evaluateLayerMultiplane(
  camera: CameraTrack | undefined,
  evaluatedCam: EvaluatedCamera,
  zDepth = 0
): EvaluatedMultiplaneLayer {
  const multiplaneOn = camera?.enabled && camera.multiplaneEnabled !== false;
  if (!multiplaneOn) {
    return {
      camX: camera?.enabled ? evaluatedCam.x : 0,
      camY: camera?.enabled ? evaluatedCam.y : 0,
      camZoom: camera?.enabled ? evaluatedCam.zoom : 1,
      camRotation: camera?.enabled ? evaluatedCam.rotation : 0,
      blurPx: 0,
      parallaxFactor: 1,
    };
  }

  const clampedZ = Math.max(-100, Math.min(100, zDepth));
  // Distant layers (-80 sky) move slowly (0.2x), midground (0) moves 1x, foreground (+50) moves 1.5x
  const parallaxFactor = Math.max(0.15, 1 + clampedZ / 100);
  const camZoom = Math.max(0.25, 1 + (evaluatedCam.zoom - 1) * parallaxFactor);

  const focusDepth = camera?.focusDepth ?? 0;
  const dofStrength = camera?.dofStrength ?? 0;
  const depthDelta = Math.abs(clampedZ - focusDepth);
  const blurPx =
    dofStrength > 0
      ? Number(Math.min(18, (depthDelta / 100) * dofStrength).toFixed(2))
      : 0;

  return {
    camX: evaluatedCam.x * parallaxFactor,
    camY: evaluatedCam.y * parallaxFactor,
    camZoom,
    camRotation: evaluatedCam.rotation * Math.min(1.15, Math.max(0.35, parallaxFactor)),
    blurPx,
    parallaxFactor,
  };
}

/**
 * Evaluates a dynamic 2D light's position, color, intensity, radius, and beam angles
 * at a given timeline frame, supporting animated light keyframes & flickering.
 */
export function evaluateLightAtFrame(
  light: SceneLight,
  timelineFrame: number
): EvaluatedLight {
  const kfs = light.keyframes;
  if (!kfs || kfs.length === 0) {
    return {
      x: light.x,
      y: light.y,
      color: light.color,
      intensity: light.intensity,
      radius: light.radius,
      angle: light.angle,
      coneAngle: light.coneAngle,
    };
  }

  const sorted = [...kfs].sort((a, b) => a.frame - b.frame);
  if (timelineFrame <= sorted[0].frame) {
    const k = sorted[0];
    return {
      x: k.x,
      y: k.y,
      color: k.color,
      intensity: k.intensity,
      radius: k.radius,
      angle: k.angle,
      coneAngle: k.coneAngle,
    };
  }
  const last = sorted[sorted.length - 1];
  if (timelineFrame >= last.frame) {
    return {
      x: last.x,
      y: last.y,
      color: last.color,
      intensity: last.intensity,
      radius: last.radius,
      angle: last.angle,
      coneAngle: last.coneAngle,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (timelineFrame >= a.frame && timelineFrame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const t = applyEasing((timelineFrame - a.frame) / span, a.easing);
      const [ar, ag, ab] = hexToRgb(a.color);
      const [br, bg, bb] = hexToRgb(b.color);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        color: rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t),
        intensity: a.intensity + (b.intensity - a.intensity) * t,
        radius: a.radius + (b.radius - a.radius) * t,
        angle: a.angle + (b.angle - a.angle) * t,
        coneAngle: a.coneAngle + (b.coneAngle - a.coneAngle) * t,
      };
    }
  }

  return {
    x: light.x,
    y: light.y,
    color: light.color,
    intensity: light.intensity,
    radius: light.radius,
    angle: light.angle,
    coneAngle: light.coneAngle,
  };
}

/**
 * Resolves which local frame of a Reusable Symbol should play at a given main timeline frame.
 */
export function evaluateSymbolFrameIndex(
  instance: SymbolInstance,
  symbol: SymbolDefinition,
  timelineFrame: number
): number {
  const count = symbol.frames.length;
  if (count <= 1) return 0;

  const elapsed = Math.max(0, timelineFrame - instance.startFrame) + instance.frameOffset;

  if (instance.loopMode === 'once') {
    return Math.min(count - 1, Math.max(0, elapsed));
  }

  if (instance.loopMode === 'pingpong') {
    const period = Math.max(1, (count - 1) * 2);
    const pos = ((elapsed % period) + period) % period;
    return pos < count ? pos : period - pos;
  }

  // Standard infinite loop
  return ((elapsed % count) + count) % count;
}

/**
 * Resolves a vector stroke's live color through Linked Swatches if bound.
 */
export function resolveStrokeColor(
  stroke: VectorStroke,
  linkedSwatches?: LinkedSwatch[]
): string {
  if (stroke.swatchId && linkedSwatches) {
    const found = linkedSwatches.find((s) => s.id === stroke.swatchId);
    if (found) return found.hex;
  }
  return stroke.color;
}

/**
 * Simplifies dense raw pointer samples into clean, editable control points
 * (Ramer-Douglas-Peucker style) so post-draw node editing feels responsive and intuitive.
 */
export function simplifyPointsForNodes(points: Point[], tolerance = 3.2): Point[] {
  if (points.length <= 3) return points.map((p) => ({ ...p }));

  const sqTol = tolerance * tolerance;

  const sqSegDist = (p: Point, a: Point, b: Point): number => {
    let x = a.x;
    let y = a.y;
    let dx = b.x - x;
    let dy = b.y - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b.x;
        y = b.y;
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p.x - x;
    dy = p.y - y;
    return dx * dx + dy * dy;
  };

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let maxDist = 0;
    let maxIdx = 0;
    for (let i = first + 1; i < last; i++) {
      const d = sqSegDist(points[i], points[first], points[last]);
      if (d > maxDist) {
        maxDist = d;
        maxIdx = i;
      }
    }
    if (maxDist > sqTol && maxIdx > 0) {
      keep[maxIdx] = 1;
      stack.push([first, maxIdx], [maxIdx, last]);
    }
  }

  const result: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) result.push({ ...points[i] });
  }
  return result;
}
