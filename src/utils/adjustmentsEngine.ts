/**
 * Real-time 2D Canvas Image Adjustments & Pixel Filter Engine for FlipDesk.
 * All operations preserve layer alpha transparency so animated character layers
 * stay crisp over backgrounds and 2.5D multiplane stacks.
 */
import {
  AdjustmentId,
  AdjustmentParams,
  GradientMapPresetId,
  LiquifyMode,
} from '../types/animation';

export interface AdjustmentMenuItem {
  id: AdjustmentId;
  label: string;
  group: 'Color' | 'Blur' | 'Effects' | 'Warp & Stamp';
  description: string;
}

export const ADJUSTMENT_MENU_ITEMS: AdjustmentMenuItem[] = [
  // Color
  {
    id: 'hsb',
    label: 'Hue, Saturation, Brightness',
    group: 'Color',
    description: 'Shift hue, color vibrancy, and overall luminance',
  },
  {
    id: 'color-balance',
    label: 'Color Balance',
    group: 'Color',
    description: 'Tint shadows and midtones across RGB / CMY axes',
  },
  {
    id: 'curves',
    label: 'Curves',
    group: 'Color',
    description: 'Sculpt shadows, midtones, highlights, and contrast',
  },
  {
    id: 'gradient-map',
    label: 'Gradient Map',
    group: 'Color',
    description: 'Remap tonal values onto curated duotone studio palettes',
  },
  // Blur
  {
    id: 'gaussian-blur',
    label: 'Gaussian Blur',
    group: 'Blur',
    description: 'Smooth optical defocus across the active layer',
  },
  {
    id: 'motion-blur',
    label: 'Motion Blur',
    group: 'Blur',
    description: 'Directional speed streaks along any angle',
  },
  {
    id: 'perspective-blur',
    label: 'Perspective Blur',
    group: 'Blur',
    description: 'Radial zoom blur radiating from a focal point',
  },
  // Effects
  {
    id: 'noise',
    label: 'Noise',
    group: 'Effects',
    description: 'Film grain texture in monochrome or color',
  },
  {
    id: 'sharpen',
    label: 'Sharpen',
    group: 'Effects',
    description: 'Crisp edge micro-contrast enhancement',
  },
  {
    id: 'bloom',
    label: 'Bloom',
    group: 'Effects',
    description: 'Soft luminous halation around bright highlights',
  },
  {
    id: 'glitch',
    label: 'Glitch',
    group: 'Effects',
    description: 'Scanline slice offsets and RGB channel displacement',
  },
  {
    id: 'halftone',
    label: 'Halftone',
    group: 'Effects',
    description: 'Classic comic & print dot-screen pattern',
  },
  {
    id: 'chromatic-aberration',
    label: 'Chromatic Aberration',
    group: 'Effects',
    description: 'Optical red/cyan prism fringe split',
  },
  // Warp & Stamp
  {
    id: 'liquify',
    label: 'Liquify',
    group: 'Warp & Stamp',
    description: 'Push, twirl, pinch, or expand artwork directly on canvas',
  },
  {
    id: 'clone',
    label: 'Clone Offset',
    group: 'Warp & Stamp',
    description: 'Duplicate and offset active artwork for echo or stamp FX',
  },
];

export const GRADIENT_MAP_PRESETS: Record<
  GradientMapPresetId,
  { label: string; stops: [number, number, number][] }
> = {
  sunset: {
    label: 'Warm Sunset',
    stops: [
      [26, 20, 44],
      [186, 62, 54],
      [246, 178, 92],
      [255, 241, 208],
    ],
  },
  noir: {
    label: 'Ink Noir',
    stops: [
      [14, 15, 20],
      [62, 68, 82],
      [168, 176, 190],
      [244, 246, 250],
    ],
  },
  sepia: {
    label: 'Vintage Cel',
    stops: [
      [34, 24, 18],
      [118, 82, 54],
      [204, 168, 126],
      [249, 236, 214],
    ],
  },
  'teal-amber': {
    label: 'Teal & Amber',
    stops: [
      [14, 42, 54],
      [42, 132, 134],
      [226, 158, 82],
      [255, 236, 196],
    ],
  },
  'rose-slate': {
    label: 'Pastel Rose',
    stops: [
      [36, 38, 52],
      [136, 98, 126],
      [216, 152, 166],
      [250, 232, 236],
    ],
  },
  'neon-dusk': {
    label: 'Dusk Violet',
    stops: [
      [22, 18, 46],
      [94, 56, 158],
      [224, 96, 128],
      [252, 214, 172],
    ],
  },
};

export function createDefaultAdjustmentParams(): AdjustmentParams {
  return {
    hue: 0,
    saturation: 0,
    brightness: 0,
    redCyan: 0,
    greenMagenta: 0,
    blueYellow: 0,
    shadows: 0,
    midtones: 0,
    highlights: 0,
    contrast: 0,
    gradientPreset: 'sunset',
    gradientIntensity: 85,
    blurRadius: 6,
    motionDistance: 16,
    motionAngle: 0,
    perspectiveStrength: 18,
    perspectiveCenterX: 50,
    perspectiveCenterY: 50,
    noiseAmount: 24,
    noiseMonochrome: true,
    sharpenAmount: 45,
    bloomThreshold: 55,
    bloomRadius: 12,
    bloomIntensity: 55,
    glitchShift: 18,
    glitchRgb: 8,
    glitchDensity: 35,
    halftoneSize: 7,
    halftoneAngle: 30,
    halftoneContrast: 60,
    chromaOffset: 8,
    chromaAngle: 0,
    liquifyMode: 'push',
    liquifySize: 72,
    liquifyStrength: 55,
    cloneOffsetX: 36,
    cloneOffsetY: 18,
    cloneOpacity: 65,
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [clampByte(r * 255), clampByte(g * 255), clampByte(b * 255)];
}

/**
 * Evaluates the Curves LUT (0..255) for both rendering and SVG curve preview.
 */
export function buildCurvesLut(params: AdjustmentParams): Uint8Array {
  const lut = new Uint8Array(256);
  const s = params.shadows / 100; // -0.5..0.5
  const m = params.midtones / 100;
  const h = params.highlights / 100;
  const cFactor = (100 + params.contrast * 1.4) / 100;

  for (let i = 0; i < 256; i++) {
    let x = i / 255;
    // Smooth tone-zone weights
    const wShadow = Math.pow(1 - x, 2);
    const wMid = 4 * x * (1 - x);
    const wHigh = Math.pow(x, 2);
    x = x + s * 0.45 * wShadow + m * 0.45 * wMid + h * 0.45 * wHigh;
    // S-curve contrast around midpoint 0.5
    x = (x - 0.5) * cFactor + 0.5;
    lut[i] = clampByte(x * 255);
  }
  return lut;
}

/**
 * Applies a single interactive Liquify brush warp dab directly onto a canvas.
 */
export function applyLiquifyDab(
  canvas: HTMLCanvasElement,
  opts: {
    mode: LiquifyMode;
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    size: number;
    strength: number; // 0.1..1
  }
): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const r = Math.max(8, Math.round(opts.size / 2));

  const x0 = Math.max(0, Math.floor(opts.x - r - 2));
  const y0 = Math.max(0, Math.floor(opts.y - r - 2));
  const x1 = Math.min(w, Math.ceil(opts.x + r + 2));
  const y1 = Math.min(h, Math.ceil(opts.y + r + 2));
  const bw = x1 - x0;
  const bh = y1 - y0;
  if (bw <= 1 || bh <= 1) return;

  const srcImg = ctx.getImageData(x0, y0, bw, bh);
  const src = srcImg.data;
  const outImg = ctx.createImageData(bw, bh);
  const dst = outImg.data;
  dst.set(src);

  const dxMove = opts.x - opts.prevX;
  const dyMove = opts.y - opts.prevY;
  const str = Math.max(0.05, Math.min(1, opts.strength));

  for (let py = 0; py < bh; py++) {
    const wy = y0 + py;
    const ry = wy - opts.y;
    for (let px = 0; px < bw; px++) {
      const wx = x0 + px;
      const rx = wx - opts.x;
      const dist = Math.hypot(rx, ry);
      if (dist >= r) continue;

      const falloff = Math.pow(1 - dist / r, 1.8);
      let sx = px;
      let sy = py;

      if (opts.mode === 'push') {
        sx = px - dxMove * falloff * (0.45 + str * 0.55);
        sy = py - dyMove * falloff * (0.45 + str * 0.55);
      } else if (opts.mode === 'twirl') {
        const angle = falloff * str * 0.55;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        sx = opts.x - x0 + rx * cos - ry * sin;
        sy = opts.y - y0 + rx * sin + ry * cos;
      } else if (opts.mode === 'pinch') {
        const scale = 1 + falloff * str * 0.35;
        sx = opts.x - x0 + rx * scale;
        sy = opts.y - y0 + ry * scale;
      } else if (opts.mode === 'expand') {
        const scale = Math.max(0.25, 1 - falloff * str * 0.35);
        sx = opts.x - x0 + rx * scale;
        sy = opts.y - y0 + ry * scale;
      }

      // Bilinear sampling inside patch
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      const fx = sx - ix;
      const fy = sy - iy;
      const cx0 = Math.max(0, Math.min(bw - 1, ix));
      const cy0 = Math.max(0, Math.min(bh - 1, iy));
      const cx1 = Math.max(0, Math.min(bw - 1, ix + 1));
      const cy1 = Math.max(0, Math.min(bh - 1, iy + 1));

      const i00 = (cy0 * bw + cx0) * 4;
      const i10 = (cy0 * bw + cx1) * 4;
      const i01 = (cy1 * bw + cx0) * 4;
      const i11 = (cy1 * bw + cx1) * 4;
      const di = (py * bw + px) * 4;

      for (let c = 0; c < 4; c++) {
        const top = src[i00 + c] * (1 - fx) + src[i10 + c] * fx;
        const bot = src[i01 + c] * (1 - fx) + src[i11 + c] * fx;
        dst[di + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }

  ctx.putImageData(outImg, x0, y0);
}

/**
 * Renders the selected adjustment from `source` canvas into `target` canvas.
 * Leaves `source` completely untouched so adjustments are non-destructive until Apply.
 */
export function renderAdjustmentToCanvas(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  id: AdjustmentId,
  params: AdjustmentParams
): void {
  const w = source.width;
  const h = source.height;
  if (target.width !== w) target.width = w;
  if (target.height !== h) target.height = h;
  const tctx = target.getContext('2d', { willReadFrequently: true });
  const sctx = source.getContext('2d', { willReadFrequently: true });
  if (!tctx || !sctx) return;

  tctx.clearRect(0, 0, w, h);

  // Liquify is interactive stroke-driven; just mirror source initially
  if (id === 'liquify') {
    tctx.drawImage(source, 0, 0);
    return;
  }

  // Clone Offset: original + offset ghost/duplicate layer
  if (id === 'clone') {
    tctx.drawImage(source, 0, 0);
    tctx.save();
    tctx.globalAlpha = Math.max(0.05, Math.min(1, params.cloneOpacity / 100));
    tctx.drawImage(source, params.cloneOffsetX, params.cloneOffsetY);
    tctx.restore();
    return;
  }

  // Gaussian Blur via GPU-accelerated Canvas2D filter
  if (id === 'gaussian-blur') {
    tctx.save();
    tctx.filter = params.blurRadius > 0 ? `blur(${params.blurRadius}px)` : 'none';
    tctx.drawImage(source, 0, 0);
    tctx.restore();
    return;
  }

  // Motion Blur: multi-sample directional accumulation
  if (id === 'motion-blur') {
    const dist = params.motionDistance;
    if (dist <= 0.5) {
      tctx.drawImage(source, 0, 0);
      return;
    }
    const rad = (params.motionAngle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const steps = Math.min(20, Math.max(6, Math.round(dist / 2.2)));
    const alphaPerStep = 1 / steps;
    tctx.save();
    for (let i = 0; i < steps; i++) {
      const t = (i / (steps - 1)) - 0.5;
      tctx.globalAlpha = i === 0 ? alphaPerStep * 1.4 : alphaPerStep * 1.1;
      tctx.drawImage(source, dx * dist * t, dy * dist * t);
    }
    tctx.restore();
    return;
  }

  // Perspective (Radial Zoom) Blur
  if (id === 'perspective-blur') {
    const strength = params.perspectiveStrength;
    if (strength <= 0.5) {
      tctx.drawImage(source, 0, 0);
      return;
    }
    const cx = (params.perspectiveCenterX / 100) * w;
    const cy = (params.perspectiveCenterY / 100) * h;
    const steps = 12;
    const maxScaleDelta = (strength / 100) * 0.22;
    tctx.save();
    for (let i = 0; i < steps; i++) {
      const f = i / (steps - 1);
      const sc = 1 + (f - 0.5) * maxScaleDelta;
      tctx.save();
      tctx.globalAlpha = i === 0 ? 0.28 : 0.16;
      tctx.translate(cx, cy);
      tctx.scale(sc, sc);
      tctx.translate(-cx, -cy);
      tctx.drawImage(source, 0, 0);
      tctx.restore();
    }
    tctx.restore();
    return;
  }

  // Bloom: extract bright highlights -> blur -> screen blend onto original
  if (id === 'bloom') {
    tctx.drawImage(source, 0, 0);
    if (params.bloomIntensity <= 0) return;

    const hiCanvas = document.createElement('canvas');
    hiCanvas.width = w;
    hiCanvas.height = h;
    const hctx = hiCanvas.getContext('2d', { willReadFrequently: true })!;
    const srcImg = sctx.getImageData(0, 0, w, h);
    const hiImg = hctx.createImageData(w, h);
    const sd = srcImg.data;
    const hd = hiImg.data;
    const thresh = (params.bloomThreshold / 100) * 255;

    for (let i = 0; i < sd.length; i += 4) {
      const a = sd[i + 3];
      if (a === 0) continue;
      const lum = 0.299 * sd[i] + 0.587 * sd[i + 1] + 0.114 * sd[i + 2];
      if (lum > thresh) {
        const boost = Math.min(1, (lum - thresh) / Math.max(1, 255 - thresh));
        hd[i] = sd[i];
        hd[i + 1] = sd[i + 1];
        hd[i + 2] = sd[i + 2];
        hd[i + 3] = Math.round(a * boost);
      }
    }
    hctx.putImageData(hiImg, 0, 0);

    tctx.save();
    tctx.globalCompositeOperation = 'screen';
    tctx.globalAlpha = Math.min(1, params.bloomIntensity / 75);
    tctx.filter = `blur(${params.bloomRadius}px)`;
    tctx.drawImage(hiCanvas, 0, 0);
    tctx.restore();
    return;
  }

  // Pixel-level adjustments
  const imgData = sctx.getImageData(0, 0, w, h);
  const src = imgData.data;

  if (id === 'hsb') {
    const hShift = params.hue / 360;
    const sShift = params.saturation / 100;
    const bShift = params.brightness / 100;

    for (let i = 0; i < src.length; i += 4) {
      if (src[i + 3] === 0) continue;
      let [hh, ss, ll] = rgbToHsl(src[i], src[i + 1], src[i + 2]);
      hh = (hh + hShift + 1) % 1;
      ss = Math.max(0, Math.min(1, ss + (sShift >= 0 ? sShift * (1 - ss) : sShift * ss)));
      ll = Math.max(0, Math.min(1, ll + bShift * 0.5));
      const [nr, ng, nb] = hslToRgb(hh, ss, ll);
      src[i] = nr;
      src[i + 1] = ng;
      src[i + 2] = nb;
    }
    tctx.putImageData(imgData, 0, 0);
    return;
  }

  if (id === 'color-balance') {
    const rAdd = params.redCyan * 1.1;
    const gAdd = params.greenMagenta * 1.1;
    const bAdd = params.blueYellow * 1.1;

    for (let i = 0; i < src.length; i += 4) {
      if (src[i + 3] === 0) continue;
      src[i] = clampByte(src[i] + rAdd);
      src[i + 1] = clampByte(src[i + 1] + gAdd);
      src[i + 2] = clampByte(src[i + 2] + bAdd);
    }
    tctx.putImageData(imgData, 0, 0);
    return;
  }

  if (id === 'curves') {
    const lut = buildCurvesLut(params);
    for (let i = 0; i < src.length; i += 4) {
      if (src[i + 3] === 0) continue;
      src[i] = lut[src[i]];
      src[i + 1] = lut[src[i + 1]];
      src[i + 2] = lut[src[i + 2]];
    }
    tctx.putImageData(imgData, 0, 0);
    return;
  }

  if (id === 'gradient-map') {
    const preset = GRADIENT_MAP_PRESETS[params.gradientPreset] || GRADIENT_MAP_PRESETS.sunset;
    const stops = preset.stops;
    const mix = params.gradientIntensity / 100;
    const lastIdx = stops.length - 1;

    for (let i = 0; i < src.length; i += 4) {
      if (src[i + 3] === 0) continue;
      const lum = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
      const pos = lum * lastIdx;
      const idx = Math.min(lastIdx - 1, Math.floor(pos));
      const frac = pos - idx;
      const c0 = stops[idx];
      const c1 = stops[idx + 1];
      const gr = c0[0] + (c1[0] - c0[0]) * frac;
      const gg = c0[1] + (c1[1] - c0[1]) * frac;
      const gb = c0[2] + (c1[2] - c0[2]) * frac;
      src[i] = clampByte(src[i] * (1 - mix) + gr * mix);
      src[i + 1] = clampByte(src[i + 1] * (1 - mix) + gg * mix);
      src[i + 2] = clampByte(src[i + 2] * (1 - mix) + gb * mix);
    }
    tctx.putImageData(imgData, 0, 0);
    return;
  }

  if (id === 'noise') {
    const amp = params.noiseAmount * 1.4;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < src.length; i += 4) {
      if (src[i + 3] === 0) continue;
      if (params.noiseMonochrome) {
        const n = (rand() - 0.5) * amp;
        src[i] = clampByte(src[i] + n);
        src[i + 1] = clampByte(src[i + 1] + n);
        src[i + 2] = clampByte(src[i + 2] + n);
      } else {
        src[i] = clampByte(src[i] + (rand() - 0.5) * amp);
        src[i + 1] = clampByte(src[i + 1] + (rand() - 0.5) * amp);
        src[i + 2] = clampByte(src[i + 2] + (rand() - 0.5) * amp);
      }
    }
    tctx.putImageData(imgData, 0, 0);
    return;
  }

  if (id === 'sharpen') {
    const k = (params.sharpenAmount / 100) * 1.6;
    const out = tctx.createImageData(w, h);
    const dst = out.data;
    dst.set(src);

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        if (src[idx + 3] === 0) continue;
        const up = idx - w * 4;
        const dn = idx + w * 4;
        const lt = idx - 4;
        const rt = idx + 4;
        for (let c = 0; c < 3; c++) {
          const avg = (src[up + c] + src[dn + c] + src[lt + c] + src[rt + c]) * 0.25;
          dst[idx + c] = clampByte(src[idx + c] + (src[idx + c] - avg) * k * 2.5);
        }
      }
    }
    tctx.putImageData(out, 0, 0);
    return;
  }

  if (id === 'chromatic-aberration') {
    const rad = (params.chromaAngle * Math.PI) / 180;
    const ox = Math.round(Math.cos(rad) * params.chromaOffset);
    const oy = Math.round(Math.sin(rad) * params.chromaOffset);
    const out = tctx.createImageData(w, h);
    const dst = out.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const rx = Math.max(0, Math.min(w - 1, x + ox));
        const ry = Math.max(0, Math.min(h - 1, y + oy));
        const bx = Math.max(0, Math.min(w - 1, x - ox));
        const by = Math.max(0, Math.min(h - 1, y - oy));
        const rIdx = (ry * w + rx) * 4;
        const bIdx = (by * w + bx) * 4;

        const aMax = Math.max(src[idx + 3], src[rIdx + 3], src[bIdx + 3]);
        if (aMax === 0) continue;
        dst[idx] = src[rIdx];
        dst[idx + 1] = src[idx + 1];
        dst[idx + 2] = src[bIdx + 2];
        dst[idx + 3] = aMax;
      }
    }
    tctx.putImageData(out, 0, 0);
    return;
  }

  if (id === 'glitch') {
    const out = tctx.createImageData(w, h);
    const dst = out.data;
    const rgbOff = Math.round(params.glitchRgb);
    const maxShift = Math.round(params.glitchShift);
    const density = params.glitchDensity / 100;

    // Deterministic per-band offsets
    const bandH = Math.max(4, Math.round(28 - density * 20));
    const numBands = Math.ceil(h / bandH);
    const bandShift = new Int32Array(numBands);
    for (let b = 0; b < numBands; b++) {
      const hash = Math.sin(b * 127.1 + 311.7) * 43758.5453;
      const frac = hash - Math.floor(hash);
      bandShift[b] =
        frac < density * 0.72
          ? Math.round((Math.sin(b * 43.3) * 0.9) * maxShift)
          : 0;
    }

    for (let y = 0; y < h; y++) {
      const shift = bandShift[Math.floor(y / bandH)] || 0;
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const sx = Math.max(0, Math.min(w - 1, x + shift));
        const rx = Math.max(0, Math.min(w - 1, sx + rgbOff));
        const bx = Math.max(0, Math.min(w - 1, sx - rgbOff));
        const gIdx = (y * w + sx) * 4;
        const rIdx = (y * w + rx) * 4;
        const bIdx = (y * w + bx) * 4;
        const aMax = Math.max(src[gIdx + 3], src[rIdx + 3], src[bIdx + 3]);
        if (aMax === 0) continue;
        dst[idx] = src[rIdx];
        dst[idx + 1] = src[gIdx + 1];
        dst[idx + 2] = src[bIdx + 2];
        dst[idx + 3] = aMax;
      }
    }
    tctx.putImageData(out, 0, 0);
    return;
  }

  if (id === 'halftone') {
    const cell = Math.max(3, Math.round(params.halftoneSize));
    const rad = (params.halftoneAngle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const contrastMix = 0.35 + (params.halftoneContrast / 100) * 0.65;

    tctx.clearRect(0, 0, w, h);
    // Sample grid cells and draw crisp proportional dots preserving original hue & alpha
    const diag = Math.hypot(w, h);
    const cx = w / 2;
    const cy = h / 2;

    for (let gy = -diag / 2; gy <= diag / 2; gy += cell) {
      for (let gx = -diag / 2; gx <= diag / 2; gx += cell) {
        const px = Math.round(cx + gx * cos - gy * sin);
        const py = Math.round(cy + gx * sin + gy * cos);
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        const idx = (py * w + px) * 4;
        const a = src[idx + 3];
        if (a < 18) continue;

        const r = src[idx];
        const g = src[idx + 1];
        const b = src[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const darkness = 1 - lum;
        const dotR = (cell * 0.54) * (0.25 + darkness * 0.85 * contrastMix);
        if (dotR < 0.6) continue;

        tctx.fillStyle = `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
        tctx.beginPath();
        tctx.arc(px, py, dotR, 0, Math.PI * 2);
        tctx.fill();
      }
    }
    return;
  }

  tctx.putImageData(imgData, 0, 0);
}
