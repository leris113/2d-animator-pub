import { BrushPreset, Point } from '../types/animation';
import { hexToHsv, hexToRgb, hsvToHex } from './canvasUtils';

export interface BrushRenderOptions {
  color: string;
  size: number;
  opacity: number;
  preset: BrushPreset;
  hardness?: number;
  spacing?: number;
  jitter?: number;
  isEraser?: boolean;
  eraserHardness?: number;
}

/**
 * Deterministic hash-based pseudo-random number in [0, 1) so live stroke
 * previews on the overlay canvas never flicker during pointer movement.
 */
function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

interface SampledStep {
  x: number;
  y: number;
  angle: number;
  pressure: number;
  dist: number;
  t: number; // normalized [0, 1] along stroke
  index: number;
}

function getTotalStrokeLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

/**
 * Samples evenly spaced stamps along a polyline for stamp/particle/pattern brushes.
 */
function sampleStrokeSteps(points: Point[], stepPx: number): SampledStep[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [
      {
        x: points[0].x,
        y: points[0].y,
        angle: 0,
        pressure: points[0].pressure ?? 0.7,
        dist: 0,
        t: 0.5,
        index: 0,
      },
    ];
  }

  const totalLen = Math.max(1, getTotalStrokeLength(points));
  const safeStep = Math.max(1.2, stepPx);
  const steps: SampledStep[] = [];

  let accum = 0;
  let traveled = 0;
  let stampIdx = 0;

  // Always emit start stamp
  const initAngle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
  steps.push({
    x: points[0].x,
    y: points[0].y,
    angle: initAngle,
    pressure: points[0].pressure ?? 0.7,
    dist: 0,
    t: 0,
    index: stampIdx++,
  });

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 0.001) continue;

    const angle = Math.atan2(dy, dx);
    let pos = safeStep - accum;

    while (pos <= segLen) {
      const ratio = pos / segLen;
      const x = p0.x + dx * ratio;
      const y = p0.y + dy * ratio;
      const d = traveled + pos;
      const p0p = p0.pressure ?? 0.7;
      const p1p = p1.pressure ?? 0.7;
      steps.push({
        x,
        y,
        angle,
        pressure: p0p + (p1p - p0p) * ratio,
        dist: d,
        t: Math.min(1, d / totalLen),
        index: stampIdx++,
      });
      pos += safeStep;
    }

    accum = segLen - (pos - safeStep);
    traveled += segLen;
  }

  return steps;
}

function drawSmoothCurvePath(ctx: CanvasRenderingContext2D, points: Point[]): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    ctx.lineTo(points[0].x + 0.01, points[0].y + 0.01);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) * 0.5;
    const my = (points[i].y + points[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

const SPRINKLE_PALETTE = [
  '#F05438',
  '#E9C46A',
  '#2A9D8F',
  '#3A86FF',
  '#FF6B9D',
  '#8338EC',
  '#FFFFFF',
];

export function renderFlipaClipBrushStroke(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  options: BrushRenderOptions
): void {
  if (points.length === 0) return;

  const {
    color,
    size,
    opacity,
    preset,
    hardness = 0.85,
    spacing = 0.2,
    jitter = 0.2,
    isEraser = false,
    eraserHardness = 1,
  } = options;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Eraser handling
  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    if (eraserHardness < 0.95) {
      ctx.shadowColor = 'rgba(0,0,0,1)';
      ctx.shadowBlur = Math.max(1, (1 - eraserHardness) * size * 0.65);
    }
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
    ctx.lineWidth = Math.max(1, size);
    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, Math.max(1, size * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawSmoothCurvePath(ctx, points);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const [r, g, b] = hexToRgb(color);

  switch (preset) {
    // 1. PEN (default solid clean line)
    case 'pen': {
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      if (hardness < 0.95) {
        ctx.shadowColor = color;
        ctx.shadowBlur = (1 - hardness) * size * 0.35;
      }
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, Math.max(0.75, size * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        const hasPressure = points.some(
          (p) => p.pressure !== undefined && Math.abs(p.pressure - 0.5) > 0.08
        );
        if (hasPressure) {
          for (let i = 1; i < points.length; i++) {
            const pr = ((points[i - 1].pressure ?? 0.65) + (points[i].pressure ?? 0.65)) * 0.5;
            ctx.lineWidth = Math.max(1, size * (0.4 + pr * 0.85));
            ctx.beginPath();
            ctx.moveTo(points[i - 1].x, points[i - 1].y);
            ctx.lineTo(points[i].x, points[i].y);
            ctx.stroke();
          }
        } else {
          ctx.lineWidth = Math.max(1, size);
          drawSmoothCurvePath(ctx, points);
          ctx.stroke();
        }
      }
      break;
    }

    // 2. PEN SOFT (gentle feathered smooth linework)
    case 'pen_soft': {
      ctx.globalAlpha = opacity * 0.92;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.max(1.5, size * (0.45 + (1 - hardness) * 0.55));
      ctx.lineWidth = Math.max(1, size * 0.82);
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, Math.max(1, size * 0.41), 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawSmoothCurvePath(ctx, points);
        ctx.stroke();
      }
      break;
    }

    // 3. PEN CHOPPY (bold fragmented edgy lines)
    case 'pen_choppy': {
      const steps = sampleStrokeSteps(points, Math.max(2.5, size * Math.max(0.25, spacing)));
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      for (const st of steps) {
        const j = 0.4 + jitter;
        const ox = (seededRand(st.index * 3.1 + 1) - 0.5) * size * 0.7 * j;
        const oy = (seededRand(st.index * 7.3 + 2) - 0.5) * size * 0.7 * j;
        const w = Math.max(1.5, size * (0.45 + seededRand(st.index * 5.7) * 0.75));
        const h = Math.max(1.5, size * (0.25 + seededRand(st.index * 9.1) * 0.65));
        const rot = st.angle + (seededRand(st.index * 11.3) - 0.5) * 1.4;
        if (seededRand(st.index * 13.7) < 0.16) continue; // deliberate gaps
        ctx.save();
        ctx.globalAlpha = opacity * (0.65 + seededRand(st.index * 4.3) * 0.35);
        ctx.translate(st.x + ox, st.y + oy);
        ctx.rotate(rot);
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
      }
      break;
    }

    // 4. ROUGH PEN (textured hand-drawn rough edge pen)
    case 'rough_pen': {
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * Math.max(0.14, spacing * 0.6)));
      for (const st of steps) {
        const blobs = 3;
        for (let k = 0; k < blobs; k++) {
          const seed = st.index * 17 + k * 5.3;
          const spread = size * (0.25 + jitter * 0.45);
          const ox = (seededRand(seed) - 0.5) * spread;
          const oy = (seededRand(seed + 9.2) - 0.5) * spread;
          const rad = Math.max(0.8, size * (0.28 + seededRand(seed + 3.7) * 0.32));
          ctx.fillStyle = `rgba(${r},${g},${b},${opacity * (0.6 + seededRand(seed + 1.4) * 0.4)})`;
          ctx.beginPath();
          ctx.arc(st.x + ox, st.y + oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    // 5. SKETCH (multi-strand preliminary sketchy lines)
    case 'sketch': {
      const strands = 3;
      for (let s = 0; s < strands; s++) {
        ctx.save();
        ctx.globalAlpha = opacity * (s === 0 ? 0.72 : 0.36);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, size * (s === 0 ? 0.55 : 0.35));
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
          const pt = points[i];
          const jx = (seededRand(i * 7.1 + s * 31) - 0.5) * size * (0.65 + jitter);
          const jy = (seededRand(i * 11.7 + s * 47) - 0.5) * size * (0.65 + jitter);
          if (i === 0) ctx.moveTo(pt.x + jx, pt.y + jy);
          else ctx.lineTo(pt.x + jx, pt.y + jy);
        }
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    // 6, 7, 8, 9. PENCIL, PENCIL 6B, PENCIL H, PENCIL HB
    case 'pencil':
    case 'pencil_6b':
    case 'pencil_h':
    case 'pencil_hb': {
      const profile =
        preset === 'pencil_6b'
          ? { alphaMult: 1.0, grainFloor: 0.52, widthScale: 0.62, clusters: 3 }
          : preset === 'pencil_h'
            ? { alphaMult: 0.58, grainFloor: 0.38, widthScale: 0.4, clusters: 1 }
            : preset === 'pencil_hb'
              ? { alphaMult: 0.84, grainFloor: 0.45, widthScale: 0.5, clusters: 2 }
              : { alphaMult: 0.78, grainFloor: 0.42, widthScale: 0.52, clusters: 2 };

      const steps = sampleStrokeSteps(points, Math.max(1, size * Math.max(0.14, spacing * 0.7)));
      for (const st of steps) {
        for (let c = 0; c < profile.clusters; c++) {
          const seed = st.index * 13.3 + c * 29.1;
          const jSpread = size * (0.18 + jitter * 0.5);
          const ox = c === 0 ? 0 : (seededRand(seed) - 0.5) * jSpread;
          const oy = c === 0 ? 0 : (seededRand(seed + 4.1) - 0.5) * jSpread;
          const grain =
            profile.grainFloor +
            seededRand(Math.floor(st.x) * 3.1 + Math.floor(st.y) * 7.7 + c) *
              (1 - profile.grainFloor);
          const rad = Math.max(
            0.65,
            size * profile.widthScale * (0.55 + st.pressure * 0.55)
          );
          ctx.fillStyle = `rgba(${r},${g},${b},${opacity * profile.alphaMult * grain})`;
          ctx.beginPath();
          ctx.arc(st.x + ox, st.y + oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    // 10. CRAYON (heavy waxy paper tooth)
    case 'crayon': {
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * Math.max(0.16, spacing)));
      for (const st of steps) {
        const specks = Math.max(5, Math.round(size * 0.45));
        for (let k = 0; k < specks; k++) {
          const seed = st.index * 19.7 + k * 7.3;
          const ang = seededRand(seed) * Math.PI * 2;
          const dist = Math.sqrt(seededRand(seed + 2.1)) * size * (0.48 + jitter * 0.35);
          const px = st.x + Math.cos(ang) * dist;
          const py = st.y + Math.sin(ang) * dist;
          // Paper tooth holes
          const paperTooth = seededRand(Math.floor(px * 0.65) * 19 + Math.floor(py * 0.65) * 37);
          if (paperTooth < 0.36) continue;
          const rad = Math.max(0.9, size * 0.14 * (0.6 + seededRand(seed + 5.5)));
          ctx.fillStyle = `rgba(${r},${g},${b},${opacity * (0.55 + paperTooth * 0.45)})`;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    // 11. GRAIN (organic film/paper grain pen)
    case 'grain': {
      const steps = sampleStrokeSteps(points, Math.max(1.2, size * Math.max(0.16, spacing)));
      for (const st of steps) {
        const count = Math.max(6, Math.round(size * 0.6));
        for (let k = 0; k < count; k++) {
          const seed = st.index * 23.1 + k * 11.3;
          const ang = seededRand(seed) * Math.PI * 2;
          const radDist = Math.pow(seededRand(seed + 1.9), 0.7) * size * (0.5 + jitter * 0.3);
          const px = st.x + Math.cos(ang) * radDist;
          const py = st.y + Math.sin(ang) * radDist;
          const dotR = Math.max(0.6, size * 0.085);
          ctx.fillStyle = `rgba(${r},${g},${b},${opacity * (0.25 + seededRand(seed + 6.7) * 0.55)})`;
          ctx.beginPath();
          ctx.arc(px, py, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    // 12 & 13. AIRBRUSH & AIRBRUSH (DARKER)
    case 'airbrush':
    case 'airbrush_darker': {
      const isDarker = preset === 'airbrush_darker';
      const steps = sampleStrokeSteps(points, Math.max(2, size * Math.max(0.15, spacing)));
      const stampAlpha = isDarker
        ? Math.min(0.45, opacity * 0.36)
        : Math.min(0.24, opacity * 0.18);
      const radius = Math.max(4, size * 0.85);
      const midStop = Math.max(0.05, Math.min(0.7, hardness * 0.65));

      for (const st of steps) {
        const grad = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, radius);
        grad.addColorStop(0, `rgba(${r},${g},${b},${stampAlpha})`);
        grad.addColorStop(midStop, `rgba(${r},${g},${b},${stampAlpha * (isDarker ? 0.65 : 0.45)})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(st.x, st.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 14. BRUSH (rounded stroke that fades in, solidifies, and fades out at ends)
    case 'brush': {
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * 0.14));
      for (const st of steps) {
        // Taper & fade at start (0..0.18) and end (0.82..1.0)
        const fadeIn = Math.min(1, st.t / 0.18);
        const fadeOut = Math.min(1, (1 - st.t) / 0.18);
        const envelope = steps.length < 4 ? 1 : Math.min(fadeIn, fadeOut);
        const rad = Math.max(1, size * 0.5 * (0.35 + 0.65 * envelope));
        const alpha = opacity * (0.22 + 0.78 * envelope);
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 15. HIGHLIGHTER (square-shaped semi-transparent marker)
    case 'highlighter': {
      ctx.globalAlpha = Math.min(0.55, opacity * 0.65);
      ctx.fillStyle = color;
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * 0.1));
      const side = Math.max(4, size);
      for (const st of steps) {
        ctx.fillRect(st.x - side * 0.5, st.y - side * 0.5, side, side);
      }
      break;
    }

    // 16. PIXEL (crisp grid-snapped square pixel blocks)
    case 'pixel': {
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      const cell = Math.max(2, Math.round(size));
      const drawn = new Set<string>();
      const steps = sampleStrokeSteps(points, Math.max(1, cell * 0.35));
      for (const st of steps) {
        const gx = Math.floor(st.x / cell) * cell;
        const gy = Math.floor(st.y / cell) * cell;
        const key = `${gx},${gy}`;
        if (!drawn.has(key)) {
          drawn.add(key);
          ctx.fillRect(gx, gy, cell, cell);
        }
      }
      break;
    }

    // 17. INK (dynamic flowing variable-width tapered brush dipped in ink)
    case 'ink': {
      const steps = sampleStrokeSteps(points, Math.max(1.2, size * 0.1));
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity;
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        const prev = i > 0 ? steps[i - 1] : st;
        const speed = Math.hypot(st.x - prev.x, st.y - prev.y);
        const taper =
          steps.length < 4
            ? 1
            : Math.min(1, st.t / 0.12) * Math.min(1, (1 - st.t) / 0.14);
        const dynamicScale = Math.max(0.32, Math.min(1.2, 1.05 - speed * 0.015));
        const rad = Math.max(0.8, size * 0.5 * (0.28 + 0.72 * taper) * dynamicScale);
        ctx.beginPath();
        ctx.arc(st.x, st.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 18. CALLIGRAPHY (angled 40° chisel nib producing elegant thick & thin strokes)
    case 'calligraphy': {
      const steps = sampleStrokeSteps(points, Math.max(1, size * 0.08));
      const nibAngle = -Math.PI / 4; // 45 deg chisel nib
      const nibLen = Math.max(4, size);
      const nibThick = Math.max(1.5, size * 0.22);
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity;
      for (const st of steps) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(nibAngle);
        ctx.beginPath();
        ctx.ellipse(0, 0, nibLen * 0.55, nibThick * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    // 19. SPRAY (splatters & spray-paint speckles)
    case 'spray': {
      const steps = sampleStrokeSteps(points, Math.max(2, size * Math.max(0.18, spacing)));
      const droplets = Math.max(10, Math.round(size * 0.75));
      for (const st of steps) {
        for (let k = 0; k < droplets; k++) {
          const seed = st.index * 31.7 + k * 13.1;
          const ang = seededRand(seed) * Math.PI * 2;
          const dist = Math.pow(seededRand(seed + 4.3), 0.75) * size * (0.65 + jitter * 0.55);
          const px = st.x + Math.cos(ang) * dist;
          const py = st.y + Math.sin(ang) * dist;
          const rad = Math.max(0.6, seededRand(seed + 8.9) * Math.max(1.5, size * 0.085));
          ctx.fillStyle = `rgba(${r},${g},${b},${opacity * (0.35 + seededRand(seed + 2.7) * 0.65)})`;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    // 20. STIPPLE (pen-and-ink stippled dot shading)
    case 'stipple': {
      const steps = sampleStrokeSteps(points, Math.max(3, size * Math.max(0.25, spacing)));
      const dotCount = Math.max(4, Math.round(size * 0.35));
      for (const st of steps) {
        for (let k = 0; k < dotCount; k++) {
          const seed = st.index * 41.3 + k * 9.7;
          const ang = seededRand(seed) * Math.PI * 2;
          const dist = Math.sqrt(seededRand(seed + 3.1)) * size * (0.48 + jitter * 0.4);
          const px = st.x + Math.cos(ang) * dist;
          const py = st.y + Math.sin(ang) * dist;
          const dotR = Math.max(0.9, size * 0.065 * (0.7 + seededRand(seed + 6.1) * 0.6));
          ctx.fillStyle = `rgba(${r},${g},${b},${opacity})`;
          ctx.beginPath();
          ctx.arc(px, py, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    // 21, 22, 23. HALFTONE, HALFTONE RIGHT HATCH, HALFTONE LEFT HATCH
    case 'halftone':
    case 'halftone_right_hatch':
    case 'halftone_left_hatch': {
      const cell = Math.max(5, Math.round(size * 0.24));
      const radiusBrush = Math.max(4, size * 0.55);
      const visited = new Set<string>();
      const steps = sampleStrokeSteps(points, Math.max(2, cell * 0.6));
      ctx.fillStyle = color;

      for (const st of steps) {
        const minGx = Math.floor((st.x - radiusBrush) / cell);
        const maxGx = Math.ceil((st.x + radiusBrush) / cell);
        const minGy = Math.floor((st.y - radiusBrush) / cell);
        const maxGy = Math.ceil((st.y + radiusBrush) / cell);

        for (let gy = minGy; gy <= maxGy; gy++) {
          for (let gx = minGx; gx <= maxGx; gx++) {
            const cx = gx * cell + (gy % 2 === 0 ? 0 : cell * 0.5);
            const cy = gy * cell;
            const d = Math.hypot(cx - st.x, cy - st.y);
            if (d > radiusBrush) continue;

            if (preset === 'halftone_right_hatch') {
              // Keep dots aligned along right-leaning 45 deg diagonals
              if (Math.abs((gx + gy) % 2) !== 0) continue;
            } else if (preset === 'halftone_left_hatch') {
              // Keep dots aligned along left-leaning -45 deg diagonals
              if (Math.abs((gx - gy) % 2) !== 0) continue;
            }

            const key = `${gx},${gy}`;
            if (visited.has(key)) continue;
            visited.add(key);

            const falloff = Math.max(0.25, 1 - (d / radiusBrush) * 0.55);
            const dotR = Math.max(1, cell * 0.34 * falloff);
            ctx.globalAlpha = opacity * falloff;
            ctx.beginPath();
            ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      break;
    }

    // 24. GRADIENT (smooth multi-hue / luminous gradient ribbon)
    case 'gradient': {
      const baseHsv = hexToHsv(color);
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * 0.12));
      for (const st of steps) {
        const hueShift = (baseHsv.h + st.t * 160) % 360;
        const sat = Math.max(0.55, baseHsv.s);
        const val = Math.max(0.65, baseHsv.v);
        const stepHex = hexToRgb(hsvToHex(hueShift, sat, val));
        const rad = Math.max(2, size * 0.52);
        const grad = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, rad);
        grad.addColorStop(0, `rgba(${stepHex[0]},${stepHex[1]},${stepHex[2]},${opacity * 0.45})`);
        grad.addColorStop(1, `rgba(${stepHex[0]},${stepHex[1]},${stepHex[2]},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(st.x, st.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 25. MOSAIC (varied-tint mosaic square tiles)
    case 'mosaic': {
      const tile = Math.max(5, Math.round(size * 0.38));
      const drawn = new Set<string>();
      const baseHsv = hexToHsv(color);
      const steps = sampleStrokeSteps(points, Math.max(2, tile * 0.5));
      for (const st of steps) {
        const gx = Math.floor(st.x / tile) * tile;
        const gy = Math.floor(st.y / tile) * tile;
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const tx = gx + ox * tile;
            const ty = gy + oy * tile;
            if (Math.hypot(tx + tile * 0.5 - st.x, ty + tile * 0.5 - st.y) > size * 0.65) {
              continue;
            }
            const key = `${tx},${ty}`;
            if (drawn.has(key)) continue;
            drawn.add(key);

            const rnd = seededRand(tx * 17.3 + ty * 31.9);
            const tileColor = hsvToHex(
              (baseHsv.h + (rnd - 0.5) * 28 + 360) % 360,
              Math.max(0.1, Math.min(1, baseHsv.s + (rnd - 0.5) * 0.2)),
              Math.max(0.15, Math.min(1, baseHsv.v * (0.72 + rnd * 0.35)))
            );
            ctx.globalAlpha = opacity;
            ctx.fillStyle = tileColor;
            ctx.fillRect(tx + 0.5, ty + 0.5, tile - 1, tile - 1);
          }
        }
      }
      break;
    }

    // 26. SPARKLES (twinkling 4-point star bursts & shimmer specks)
    case 'sparkles': {
      const steps = sampleStrokeSteps(points, Math.max(8, size * Math.max(0.55, spacing)));
      ctx.fillStyle = color;
      for (const st of steps) {
        const seed = st.index * 19.3;
        const sx = st.x + (seededRand(seed) - 0.5) * size * (0.9 + jitter);
        const sy = st.y + (seededRand(seed + 4.1) - 0.5) * size * (0.9 + jitter);
        const starR = Math.max(4, size * (0.32 + seededRand(seed + 7.2) * 0.42));
        const innerR = starR * 0.24;

        ctx.save();
        ctx.globalAlpha = opacity * (0.75 + seededRand(seed + 2.3) * 0.25);
        ctx.translate(sx, sy);
        ctx.rotate((seededRand(seed + 9.4) - 0.5) * 0.45);
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const rad = p % 2 === 0 ? starR : innerR;
          const a = (p * Math.PI) / 4;
          if (p === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();

        // Companion tiny dot twinkle
        ctx.beginPath();
        ctx.arc(starR * 0.85, -starR * 0.65, Math.max(1, starR * 0.14), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    // 27. LEAVES (organic pointed leaves oriented along stroke)
    case 'leaves': {
      const steps = sampleStrokeSteps(points, Math.max(8, size * Math.max(0.55, spacing)));
      const baseHsv = hexToHsv(color);
      for (const st of steps) {
        const seed = st.index * 27.1;
        const side = st.index % 2 === 0 ? 1 : -1;
        const lx = st.x + (seededRand(seed) - 0.5) * size * (0.5 + jitter * 0.7);
        const ly = st.y + (seededRand(seed + 3.7) - 0.5) * size * (0.5 + jitter * 0.7);
        const leafLen = Math.max(6, size * (0.5 + seededRand(seed + 6.1) * 0.45));
        const leafW = leafLen * 0.45;
        const rot = st.angle + side * (0.55 + seededRand(seed + 8.3) * 0.55);

        const tone = hsvToHex(
          (baseHsv.h + (seededRand(seed + 1.1) - 0.5) * 20 + 360) % 360,
          baseHsv.s,
          Math.max(0.2, Math.min(1, baseHsv.v * (0.8 + seededRand(seed + 2.2) * 0.3)))
        );

        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(leafLen * 0.5, -leafW, leafLen, 0);
        ctx.quadraticCurveTo(leafLen * 0.5, leafW, 0, 0);
        ctx.fill();

        // Subtle center vein
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = Math.max(0.8, leafLen * 0.06);
        ctx.beginPath();
        ctx.moveTo(leafLen * 0.12, 0);
        ctx.lineTo(leafLen * 0.82, 0);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    // 28. HAIR (silky parallel multi-strand hair curves)
    case 'hair': {
      const strands = 6;
      for (let s = 0; s < strands; s++) {
        const offsetNorm = (s / (strands - 1) - 0.5) * size * 0.85;
        ctx.save();
        ctx.globalAlpha = opacity * (0.35 + seededRand(s * 17.3) * 0.5);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(0.75, size * 0.075);
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
          const pt = points[i];
          const prev = i > 0 ? points[i - 1] : pt;
          const next = i < points.length - 1 ? points[i + 1] : pt;
          const ang = Math.atan2(next.y - prev.y, next.x - prev.x) + Math.PI / 2;
          const wave = Math.sin(i * 0.35 + s * 1.1) * size * 0.08 * (0.4 + jitter);
          const px = pt.x + Math.cos(ang) * (offsetNorm + wave);
          const py = pt.y + Math.sin(ang) * (offsetNorm + wave);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    // 29. FUR (fanning bristle tufts along stroke)
    case 'fur': {
      const steps = sampleStrokeSteps(points, Math.max(3, size * Math.max(0.22, spacing)));
      ctx.strokeStyle = color;
      for (const st of steps) {
        const tufts = 4;
        for (let k = 0; k < tufts; k++) {
          const seed = st.index * 29.3 + k * 7.7;
          const side = k % 2 === 0 ? 1 : -1;
          const hairAng = st.angle + side * (0.7 + seededRand(seed) * 0.8);
          const len = Math.max(4, size * (0.45 + seededRand(seed + 2.1) * 0.55));
          const sx = st.x + (seededRand(seed + 4.3) - 0.5) * size * 0.35;
          const sy = st.y + (seededRand(seed + 5.9) - 0.5) * size * 0.35;
          ctx.save();
          ctx.globalAlpha = opacity * (0.55 + seededRand(seed + 8.1) * 0.45);
          ctx.lineWidth = Math.max(0.9, size * 0.09);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(hairAng) * len, sy + Math.sin(hairAng) * len);
          ctx.stroke();
          ctx.restore();
        }
      }
      break;
    }

    // 30. 3D BRUSH (glossy shaded spherical tube)
    case '3d_brush': {
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * 0.12));
      const rad = Math.max(3, size * 0.58);
      const darkR = Math.round(r * 0.38);
      const darkG = Math.round(g * 0.38);
      const darkB = Math.round(b * 0.38);
      const lightR = Math.min(255, Math.round(r + (255 - r) * 0.72));
      const lightG = Math.min(255, Math.round(g + (255 - g) * 0.72));
      const lightB = Math.min(255, Math.round(b + (255 - b) * 0.72));

      ctx.globalAlpha = opacity;
      for (const st of steps) {
        const grad = ctx.createRadialGradient(
          st.x - rad * 0.32,
          st.y - rad * 0.32,
          rad * 0.08,
          st.x,
          st.y,
          rad
        );
        grad.addColorStop(0, `rgb(${lightR},${lightG},${lightB})`);
        grad.addColorStop(0.52, `rgb(${r},${g},${b})`);
        grad.addColorStop(1, `rgb(${darkR},${darkG},${darkB})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(st.x, st.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 31. 3D CANDY CANE (red & white striped glossy 3D tube)
    case '3d_candy_cane': {
      const steps = sampleStrokeSteps(points, Math.max(1.5, size * 0.12));
      const rad = Math.max(4, size * 0.58);
      const stripePeriod = Math.max(14, size * 1.1);
      ctx.globalAlpha = opacity;
      for (const st of steps) {
        const phase = (st.dist % stripePeriod) / stripePeriod;
        const isRed = phase < 0.5;
        const base: [number, number, number] = isRed ? [225, 38, 48] : [248, 249, 251];
        const dark: [number, number, number] = isRed ? [125, 16, 24] : [182, 188, 198];
        const grad = ctx.createRadialGradient(
          st.x - rad * 0.3,
          st.y - rad * 0.3,
          rad * 0.08,
          st.x,
          st.y,
          rad
        );
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.48, `rgb(${base[0]},${base[1]},${base[2]})`);
        grad.addColorStop(1, `rgb(${dark[0]},${dark[1]},${dark[2]})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(st.x, st.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 32. GRUNGE (weathered distressed splatter & scratch stamp)
    case 'grunge': {
      const steps = sampleStrokeSteps(points, Math.max(4, size * Math.max(0.32, spacing)));
      for (const st of steps) {
        const fragments = 9;
        for (let k = 0; k < fragments; k++) {
          const seed = st.index * 37.9 + k * 14.3;
          const ang = seededRand(seed) * Math.PI * 2;
          const dist = seededRand(seed + 1.5) * size * (0.65 + jitter * 0.5);
          const px = st.x + Math.cos(ang) * dist;
          const py = st.y + Math.sin(ang) * dist;
          const fw = Math.max(1.5, size * (0.1 + seededRand(seed + 3.2) * 0.35));
          const fh = Math.max(1, size * (0.06 + seededRand(seed + 5.7) * 0.2));
          ctx.save();
          ctx.globalAlpha = opacity * (0.3 + seededRand(seed + 7.1) * 0.65);
          ctx.translate(px, py);
          ctx.rotate(seededRand(seed + 9.9) * Math.PI);
          ctx.fillStyle = color;
          ctx.fillRect(-fw * 0.5, -fh * 0.5, fw, fh);
          ctx.restore();
        }
      }
      break;
    }

    // 33. SPRINKLES (colorful dessert pill sprinkles)
    case 'sprinkles': {
      const steps = sampleStrokeSteps(points, Math.max(7, size * Math.max(0.5, spacing)));
      for (const st of steps) {
        const count = 2;
        for (let k = 0; k < count; k++) {
          const seed = st.index * 33.3 + k * 19.7;
          const sx = st.x + (seededRand(seed) - 0.5) * size * (0.85 + jitter * 0.6);
          const sy = st.y + (seededRand(seed + 2.5) - 0.5) * size * (0.85 + jitter * 0.6);
          const pillLen = Math.max(5, size * 0.36);
          const pillThick = Math.max(2.2, size * 0.14);
          const rot = seededRand(seed + 6.4) * Math.PI;
          const col =
            SPRINKLE_PALETTE[
              Math.floor(seededRand(seed + 8.8) * SPRINKLE_PALETTE.length)
            ];

          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.strokeStyle = col;
          ctx.lineWidth = pillThick;
          ctx.lineCap = 'round';
          ctx.translate(sx, sy);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.moveTo(-pillLen * 0.5, 0);
          ctx.lineTo(pillLen * 0.5, 0);
          ctx.stroke();
          ctx.restore();
        }
      }
      break;
    }

    // 34. DOTS (even circular dot pattern along stroke)
    case 'dots': {
      const steps = sampleStrokeSteps(points, Math.max(6, size * Math.max(0.95, spacing)));
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity;
      const rad = Math.max(1.5, size * 0.42);
      for (const st of steps) {
        ctx.beginPath();
        ctx.arc(st.x, st.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    // 35. SQUARES (even square pattern along stroke)
    case 'squares': {
      const steps = sampleStrokeSteps(points, Math.max(6, size * Math.max(1.0, spacing)));
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity;
      const side = Math.max(3, size * 0.8);
      for (const st of steps) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.angle);
        ctx.fillRect(-side * 0.5, -side * 0.5, side, side);
        ctx.restore();
      }
      break;
    }

    // 36. DASH (crisp linear dashed segments)
    case 'dash': {
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, size);
      ctx.lineCap = 'round';
      const dashLen = Math.max(8, size * 2.2);
      const gapLen = Math.max(6, size * Math.max(1.2, spacing));
      ctx.setLineDash([dashLen, gapLen]);
      drawSmoothCurvePath(ctx, points);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    // 37. GEAR (mechanical cogwheel stamps)
    case 'gear': {
      const steps = sampleStrokeSteps(points, Math.max(10, size * Math.max(0.85, spacing)));
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      for (const st of steps) {
        const outerR = Math.max(5, size * 0.52);
        const innerR = outerR * 0.72;
        const holeR = outerR * 0.28;
        const teeth = 8;
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.translate(st.x, st.y);
        ctx.rotate(st.index * 0.35 + st.angle);
        ctx.beginPath();
        for (let t = 0; t < teeth * 2; t++) {
          const rad = t % 2 === 0 ? outerR : innerR;
          const a = (t * Math.PI) / teeth;
          if (t === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        // Cut out center axle hole
        ctx.moveTo(holeR, 0);
        ctx.arc(0, 0, holeR, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
        ctx.restore();
      }
      break;
    }

    // 38. HEARTBEAT (rhythmic ECG pulse wave along stroke)
    case 'heartbeat': {
      const steps = sampleStrokeSteps(points, Math.max(2.5, size * 0.25));
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, size * 0.18);
      const amp = Math.max(6, size * 0.75);
      const cyclePx = Math.max(28, size * 2.4);

      ctx.beginPath();
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        const p = (st.dist % cyclePx) / cyclePx;
        let offset = 0;
        // Classic P-Q-R-S-T ECG waveform
        if (p > 0.15 && p < 0.26) offset = -amp * 0.22 * Math.sin(((p - 0.15) / 0.11) * Math.PI);
        else if (p >= 0.34 && p < 0.4) offset = amp * 0.28;
        else if (p >= 0.4 && p < 0.48) offset = -amp;
        else if (p >= 0.48 && p < 0.56) offset = amp * 0.45;
        else if (p >= 0.65 && p < 0.8) offset = -amp * 0.28 * Math.sin(((p - 0.65) / 0.15) * Math.PI);

        const normAng = st.angle + Math.PI / 2;
        const px = st.x + Math.cos(normAng) * offset;
        const py = st.y + Math.sin(normAng) * offset;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }

    // 39. SAW (rugged serrated sawtooth edge)
    case 'saw': {
      const steps = sampleStrokeSteps(points, Math.max(3, size * Math.max(0.32, spacing * 0.7)));
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1.5, size * 0.18);
      ctx.beginPath();
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        const normAng = st.angle + Math.PI / 2;
        const tooth = i % 2 === 0 ? size * 0.52 : -size * 0.42;
        const px = st.x + Math.cos(normAng) * tooth;
        const py = st.y + Math.sin(normAng) * tooth;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }

    // 40. STATIC (crackling electric jitter & chaotic arcs)
    case 'static': {
      const steps = sampleStrokeSteps(points, Math.max(3, size * Math.max(0.28, spacing)));
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.2, size * 0.14);

      // Main crackling bolt
      ctx.beginPath();
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        const amp = size * (0.45 + jitter * 0.65);
        const normAng = st.angle + Math.PI / 2;
        const disp = (seededRand(st.index * 17.3 + 5.1) - 0.5) * 2 * amp;
        const px = st.x + Math.cos(normAng) * disp;
        const py = st.y + Math.sin(normAng) * disp;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Secondary spark branches
      ctx.lineWidth = Math.max(0.8, size * 0.09);
      for (let i = 0; i < steps.length; i += 3) {
        const st = steps[i];
        const ang = st.angle + (seededRand(st.index * 23.7) - 0.5) * 2.4;
        const len = size * (0.4 + seededRand(st.index * 9.3) * 0.7);
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x + Math.cos(ang) * len, st.y + Math.sin(ang) * len);
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

const previewCache = new Map<string, string>();

/**
 * Generates an authentic mini stroke thumbnail for any of the 40 brushes
 * using the exact same rendering engine as the live canvas.
 */
export function getBrushPreviewDataUrl(preset: BrushPreset): string {
  const cached = previewCache.get(preset);
  if (cached) return cached;

  const w = 136;
  const h = 34;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Smooth S-curve across the preview strip
  const pts: Point[] = [];
  const count = 24;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = 12 + t * (w - 24);
    const y = h * 0.5 + Math.sin(t * Math.PI * 2) * 7.5;
    const pressure = 0.35 + Math.sin(t * Math.PI) * 0.55;
    pts.push({ x, y, pressure });
  }

  const previewSize =
    preset === 'airbrush' ||
    preset === 'airbrush_darker' ||
    preset === 'spray' ||
    preset === 'halftone' ||
    preset === 'halftone_right_hatch' ||
    preset === 'halftone_left_hatch'
      ? 18
      : preset === 'pixel'
        ? 6
        : preset === 'pencil_h'
          ? 3.5
          : preset === 'pen' || preset === 'dash'
            ? 5
            : 11;

  renderFlipaClipBrushStroke(ctx, pts, {
    color: '#EEF0F4',
    size: previewSize,
    opacity: preset === 'highlighter' ? 0.55 : 0.95,
    preset,
    hardness: 0.75,
    spacing: preset === 'dots' || preset === 'squares' ? 1.3 : 0.25,
    jitter: 0.3,
  });

  const url = canvas.toDataURL('image/png');
  previewCache.set(preset, url);
  return url;
}
